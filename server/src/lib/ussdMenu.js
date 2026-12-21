/*
 * USSD menu (proposal Appendix H). Africa's Talking sends the whole path of answers in `text`,
 * joined by "*", so the menu is a pure function of that path. Nothing is saved until the
 * reporter chooses Send on the summary screen.
 */
const { SEVERITIES, SEVERITY_DESCRIPTIONS } = require('./severity');

const INVALID = 'Choose a number from the list.';

function screens(payams) {
  return {
    U1: 'Gel Abor flood report.\n1 Report a flood\n2 Check a report\n3 Help',
    U2: `Where is the flooding?\n${payams.map((p, i) => `${i + 1} ${p}`).join('\n')}\n${payams.length + 1} Not sure`,
    U3: `How serious?\n${SEVERITIES.map((s, i) => `${i + 1} ${SEVERITY_DESCRIPTIONS[s]}`).join('\n')}`,
    U4: 'Type the place, for example near the school. Send 0 to skip',
    U7: 'Type your report number or code',
  };
}

function helpText({ voiceNumber, helpline }) {
  return `To report by voice in Dinka, call ${voiceNumber}. For help, call ${helpline}.`;
}

/**
 * Returns { end, message, action } where action is
 *   { type: 'create', payam, severity, place } | { type: 'status', ref } | undefined.
 * The caller fills in the final message for create and status actions.
 */
function ussdStep({ text, payams, voiceNumber, helpline }) {
  const S = screens(payams);
  const inputs = text === undefined || text === null || text === '' ? [] : String(text).split('*');
  let screen = 'U1';
  let invalid = 0;
  const data = {};

  const fail = () => {
    invalid += 1;
    return invalid >= 2;
  };

  for (const raw of inputs) {
    const v = raw.trim();
    let next = null;
    if (screen === 'U1') {
      if (v === '1') next = 'U2';
      else if (v === '2') next = 'U7';
      else if (v === '3') return { end: true, message: helpText({ voiceNumber, helpline }) };
    } else if (screen === 'U2') {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= payams.length + 1) {
        data.payam = n <= payams.length ? payams[n - 1] : 'not given';
        next = 'U3';
      }
    } else if (screen === 'U3') {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= 4) {
        data.severity = SEVERITIES[n - 1];
        next = 'U4';
      }
    } else if (screen === 'U4') {
      if (v) {
        data.place = v === '0' ? null : v.slice(0, 120);
        next = 'U5';
      }
    } else if (screen === 'U5') {
      if (v === '1') return { end: true, message: null, action: { type: 'create', ...data } };
      if (v === '2') return { end: true, message: 'Report cancelled. Nothing was sent.' };
    } else if (screen === 'U7') {
      if (v) return { end: true, message: null, action: { type: 'status', ref: v } };
    }

    if (next) {
      screen = next;
      invalid = 0;
    } else if (fail()) {
      return { end: true, message: helpText({ voiceNumber, helpline }) };
    }
  }

  const body =
    screen === 'U5'
      ? `Send report?\n${data.payam === 'not given' ? 'Place not sure' : data.payam}, ${data.severity}${
          data.place ? `, ${data.place}` : ''
        }\n1 Send\n2 Cancel`
      : S[screen];
  return { end: false, message: invalid ? `${INVALID}\n${body}` : body };
}

module.exports = { ussdStep, helpText };
