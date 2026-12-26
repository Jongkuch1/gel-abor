/*
 * Voice call flow (proposal Table 3.14). Africa's Talking calls this webhook at the start of
 * the call, after each keypad choice, after the recording and when the call ends. State between
 * callbacks is kept in voice_sessions. Prompts are played from VOICE_PROMPT_BASE_URL (recorded in
 * Dinka) when set, otherwise read in English by text-to-speech.
 */
const config = require('../config');
const { query } = require('../db/pool');
const { getAdapter } = require('../sms');
const { normalisePhone, encryptPhone, hashPhone } = require('../lib/phone');
const { SEVERITIES } = require('../lib/severity');
const { STATUS_WORD } = require('../lib/smsTemplates');
const { findOrCreatePhoneReporter } = require('../services/userService');
const { createReport } = require('../services/reportService');
const { systemEvent } = require('../services/audit');

const GLOSS = {
  V1: 'Welcome to Gel Abor. This call is recorded so the county can hear your report. To report a flood, press 1. To hear the status of your last report, press 2.',
  V2: (payams) =>
    `Where is the flooding? ${payams.map((p, i) => `${p} ${i + 1}`).join(', ')}, not sure ${payams.length + 1}.${payams.length + 1 > 9 ? ' Then press hash.' : ''}`,
  V3: 'How serious is it? Water on roads or fields 1, paths cut or crops at risk 2, water near homes 3, homes flooded and people at risk 4.',
  V4: 'After the tone, say where you are and what you see. You have two minutes. Press hash when you finish.',
  V5: 'To send, press 1. To record again, press 2.',
  V6: (county) =>
    `Thank you. Your report has gone to the ${county} County Authority. An SMS will bring your report number and code. This is not a promise of aid.`,
  V8: 'We did not hear a choice. Please call again or send an SMS.',
};

function prompt(id, text) {
  if (config.voice.promptBaseUrl)
    return { play: `${config.voice.promptBaseUrl}/${id.toLowerCase()}.mp3` };
  return { say: text };
}

function callbackUrl(extra = '') {
  const secret = config.webhookSecret ? `secret=${encodeURIComponent(config.webhookSecret)}` : '';
  const q = [secret, extra].filter(Boolean).join('&');
  return `${config.publicBaseUrl}/api/webhooks/voice${q ? `?${q}` : ''}`;
}

function ask(id, text, numDigits = 1) {
  return [
    { getDigits: { prompt: prompt(id, text), numDigits, timeout: 10, callbackUrl: callbackUrl() } },
    // GetDigits falls through on timeout; the redirect tells us no key was pressed.
    { redirect: callbackUrl('noinput=1') },
  ];
}

/** "Not sure" is one more choice after the payams, so a county with nine needs two digits. */
function askPayam(payams) {
  return ask('V2', GLOSS.V2(payams), payams.length + 1 > 9 ? 2 : 1);
}

function record() {
  return [
    {
      record: {
        prompt: prompt('V4', GLOSS.V4),
        maxLength: config.voice.maxSeconds,
        callbackUrl: callbackUrl(),
      },
    },
  ];
}

async function saveSession(s) {
  await query(
    `UPDATE voice_sessions SET step = $2, retries = $3, rerecorded = $4, payam = $5, severity = $6,
            recording_url = $7, report_id = $8, outcome = $9, updated_at = now()
      WHERE session_id = $1`,
    [
      s.session_id,
      s.step,
      s.retries,
      s.rerecorded,
      s.payam,
      s.severity,
      s.recording_url,
      s.report_id,
      s.outcome,
    ]
  );
}

async function finishReport(s, phone, durationSeconds) {
  if (s.report_id) return s.report_id;
  const user = await findOrCreatePhoneReporter(phone, config.sms.defaultCounty);
  const { report } = await createReport({
    reporterId: user.id,
    reporterPhone: phone,
    countyId: user.county_id,
    payam: s.payam || 'not given',
    severity: s.severity || 'not_given',
    channel: 'voice',
    audioUrl: s.recording_url,
    // Clamped defensively to the same cap given to the gateway's Record action
    // (config.voice.maxSeconds, below) in case a gateway ever over-reports duration.
    audioSeconds: durationSeconds ? Math.min(Number(durationSeconds) || 0, config.voice.maxSeconds) : null,
    gatewayRef: `voice:${s.session_id}`,
  });
  s.report_id = report.id;
  s.outcome = 'report_created';
  return report.id;
}

function createVoiceHandler() {
  return async (req, res) => {
    const adapter = getAdapter();
    const b = req.body || {};
    const sessionId = b.sessionId;
    const phone = normalisePhone(b.callerNumber || b.phoneNumber);
    if (!sessionId || !phone) return res.status(400).send('Missing session or caller');
    const xml = (actions) => res.type('application/xml').send(adapter.voiceResponse(actions));

    await query(
      `INSERT INTO voice_sessions (session_id, phone_encrypted, phone_hash) VALUES ($1, $2, $3)
       ON CONFLICT (session_id) DO NOTHING`,
      [sessionId, encryptPhone(phone), hashPhone(phone)]
    );
    const s = (await query('SELECT * FROM voice_sessions WHERE session_id = $1', [sessionId]))
      .rows[0];
    if (b.recordingUrl && !s.recording_url) s.recording_url = String(b.recordingUrl);

    // Call ended.
    if (String(b.isActive) === '0') {
      if (s.recording_url && !s.report_id) {
        await finishReport(s, phone, b.durationInSeconds);
      } else if (!s.report_id && !s.outcome) {
        s.outcome = 'abandoned';
        await systemEvent('Voice', `Call ${sessionId} ended before a recording was made`);
      }
      await saveSession(s);
      return res.status(200).send('OK');
    }

    if (s.report_id) {
      // Repeated final webhook: the report already exists (TC04).
      return xml([{ say: 'Your report has been received. Goodbye.' }]);
    }

    const user = await findOrCreatePhoneReporter(phone, config.sms.defaultCounty);
    const county = (
      await query('SELECT name, payams FROM counties WHERE id = $1', [user.county_id])
    ).rows[0] || {
      name: config.sms.defaultCounty,
      payams: [],
    };
    const digits =
      b.dtmfDigits !== undefined && b.dtmfDigits !== ''
        ? String(b.dtmfDigits).replace('#', '')
        : null;
    const noInput = req.query.noinput === '1' || digits === null;
    let actions;

    const advanceOrRepeat = (onRepeatLimit) => {
      if (s.retries < 1) {
        s.retries += 1;
        return null;
      }
      s.retries = 0;
      return onRepeatLimit();
    };

    if (s.step === 'V1') {
      // First callback of the call: play the greeting and wait for 1 or 2.
      s.step = 'V1a';
      actions = ask('V1', GLOSS.V1);
    }

    if (!actions) {
      switch (s.step) {
        case 'V1a': {
          if (digits === '1') {
            s.step = 'V2';
            s.retries = 0;
            actions = askPayam(county.payams);
          } else if (digits === '2') {
            const { rows } = await query(
              `SELECT r.id, r.status FROM reports r WHERE r.reporter_id = $1 ORDER BY r.created_at DESC LIMIT 1`,
              [user.id]
            );
            const r = rows[0];
            s.outcome = 'status_checked';
            actions = [
              {
                say: r
                  ? `Your report ${r.id.replace('GA-', 'G A ')} is ${STATUS_WORD[r.status] || r.status}.`
                  : 'We have no report from this number.',
              },
            ];
          } else {
            actions =
              advanceOrRepeat(() => {
                s.outcome = 'no_input';
                return [prompt('V8', GLOSS.V8)];
              }) || ask('V1', GLOSS.V1);
          }
          break;
        }
        case 'V2': {
          const n = Number(digits);
          if (!noInput && Number.isInteger(n) && n >= 1 && n <= county.payams.length + 1) {
            s.payam = n <= county.payams.length ? county.payams[n - 1] : 'not given';
            s.step = 'V3';
            s.retries = 0;
            actions = ask('V3', GLOSS.V3);
          } else {
            actions =
              advanceOrRepeat(() => {
                s.payam = 'not given';
                s.step = 'V3';
                return ask('V3', GLOSS.V3);
              }) || askPayam(county.payams);
          }
          break;
        }
        case 'V3': {
          const n = Number(digits);
          if (!noInput && Number.isInteger(n) && n >= 1 && n <= 4) {
            s.severity = SEVERITIES[n - 1];
            s.step = 'V4';
            s.retries = 0;
            actions = record();
          } else {
            actions =
              advanceOrRepeat(() => {
                s.severity = 'not_given';
                s.step = 'V4';
                return record();
              }) || ask('V3', GLOSS.V3);
          }
          break;
        }
        case 'V4': {
          if (s.recording_url) {
            s.step = 'V5';
            s.retries = 0;
            actions = ask('V5', GLOSS.V5);
          } else {
            s.outcome = 'no_recording';
            actions = [prompt('V8', GLOSS.V8)];
          }
          break;
        }
        case 'V5': {
          if (digits === '2' && !s.rerecorded) {
            s.rerecorded = true;
            s.recording_url = null;
            s.step = 'V4';
            actions = record();
          } else {
            await finishReport(s, phone, b.durationInSeconds);
            s.step = 'V6';
            actions = [prompt('V6', GLOSS.V6(county.name))];
          }
          break;
        }
        default:
          actions = [{ say: 'Thank you for calling Gel Abor. Goodbye.' }];
      }
    }

    await saveSession(s);
    return xml(actions);
  };
}

module.exports = { createVoiceHandler, GLOSS };
