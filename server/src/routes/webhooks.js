/*
 * Gateway webhooks (proposal Table 3.13): inbound SMS, USSD steps, voice call steps and
 * delivery reports. Mounted at /api/webhooks. Accepted only with the shared secret.
 * Every inbound message or session carries the gateway identifier, and a repeat does nothing (NFR5).
 */
const express = require('express');
const crypto = require('crypto');
const config = require('../config');
const { query, withTransaction } = require('../db/pool');
const { requireWebhookSecret } = require('../middleware/webhookAuth');
const { getAdapter } = require('../sms');
const { normalisePhone } = require('../lib/phone');
const { parseInboundText, parseReference } = require('../lib/smsParser');
const { matchPayam } = require('../lib/severity');
const { ussdStep } = require('../lib/ussdMenu');
const { render, NOT_FOUND_REPLY, STATUS_WORD } = require('../lib/smsTemplates');
const { shortDate } = require('../lib/time');
const { formatCode } = require('../lib/verificationCode');
const { findOrCreatePhoneReporter } = require('../services/userService');
const { createReport } = require('../services/reportService');
const { enqueueSms, recordInbound } = require('../services/smsQueue');
const { nextAttemptAt } = require('../services/smsWorker');
const smsWorker = require('../services/smsWorker');
const { createVoiceHandler } = require('./voice');

/** Finds the sender's report by number or code. Only reports linked to the sender count. */
async function findSendersReport(userId, ref) {
  const parsed = typeof ref === 'string' ? parseReference(ref) : ref;
  if (!parsed) return null;
  const { rows } = await query(
    `SELECT r.id, r.status, rc.verification_code,
            (SELECT max(changed_at) FROM status_changes sc WHERE sc.report_id = r.id) AS since
       FROM reports r JOIN receipts rc ON rc.report_id = r.id
      WHERE r.reporter_id = $1 AND ${parsed.reportId ? 'r.id = $2' : 'rc.verification_code = $2'}`,
    [userId, parsed.reportId || parsed.code]
  );
  return rows[0] || null;
}

function statusReply(report) {
  return render('T6', {
    reportId: report.id,
    status: report.status,
    date: shortDate(report.since),
    code: report.verification_code,
  });
}

async function countyOf(user) {
  const { rows } = await query('SELECT * FROM counties WHERE id = $1', [user.county_id]);
  return rows[0];
}

function createRouter() {
  const router = express.Router();
  router.use(express.urlencoded({ extended: false }));
  router.use(requireWebhookSecret);

  // ---------- Inbound SMS ----------
  router.post('/sms', async (req, res) => {
    const adapter = getAdapter();
    const msg = adapter.parseInboundSms(req.body);
    const phone = normalisePhone(msg.from);
    if (!phone || !msg.text) return res.status(400).send('Missing sender or text');
    const gatewayId =
      msg.id ||
      `hash:${crypto
        .createHash('sha256')
        .update(`${phone}|${msg.text}|${msg.date || ''}`)
        .digest('hex')
        .slice(0, 40)}`;

    const user = await findOrCreatePhoneReporter(phone, config.sms.defaultCounty);
    const parsed = parseInboundText(msg.text);
    const inbound = await recordInbound(
      { query },
      {
        gatewayMessageId: gatewayId,
        phone,
        text: msg.text,
        userId: user.id,
        status: parsed.type === 'unknown' ? 'needs_review' : 'received',
      }
    );
    if (!inbound) return res.status(200).send('Duplicate ignored');

    if (parsed.type === 'report') {
      const county = await countyOf(user);
      const payams = county ? county.payams : [];
      const placeText = parsed.placeTokens.join(' ');
      const payam = matchPayam(placeText, payams) || matchPayam(parsed.placeTokens[0], payams);
      const { report } = await createReport({
        reporterId: user.id,
        reporterPhone: phone,
        countyId: user.county_id,
        payam: payam || 'not given',
        placeText: payam ? null : placeText,
        severity: parsed.severity || 'not_given',
        channel: 'sms',
        description: parsed.description || null,
        gatewayRef: `sms:${gatewayId}`,
      });
      await query('UPDATE sms_messages SET report_id = $2 WHERE id = $1', [inbound.id, report.id]);
      return res.status(200).send(`Report ${report.id} created`);
    }

    if (parsed.type === 'status') {
      const report = await findSendersReport(user.id, parsed);
      await enqueueSms(
        { query },
        {
          phone,
          template: 'T6',
          body: report ? statusReply(report) : NOT_FOUND_REPLY,
          reportId: report ? report.id : null,
          userId: user.id,
        }
      );
      smsWorker.kick();
      return res.status(200).send('Status reply queued');
    }

    await enqueueSms({ query }, { phone, template: 'T7', userId: user.id });
    smsWorker.kick();
    return res.status(200).send('Format help queued');
  });

  // ---------- USSD ----------
  router.post('/ussd', async (req, res) => {
    const adapter = getAdapter();
    const { sessionId, phoneNumber, text } = req.body || {};
    const phone = normalisePhone(phoneNumber);
    res.type('text/plain');
    if (!sessionId || !phone)
      return res.status(400).send(adapter.ussdResponse('Invalid request', { end: true }));

    // A repeated final step for a session that already created a report returns the same answer.
    const existing = await query(
      `SELECT r.id, c.name AS county FROM reports r JOIN counties c ON c.id = r.county_id WHERE r.gateway_ref = $1`,
      [`ussd:${sessionId}`]
    );
    if (existing.rows[0]) {
      const e = existing.rows[0];
      return res.send(
        adapter.ussdResponse(
          `Report ${e.id} sent to ${e.county} County. Your code will come by SMS. This is not a promise of aid.`,
          { end: true }
        )
      );
    }

    const user = await findOrCreatePhoneReporter(phone, config.sms.defaultCounty);
    const county = await countyOf(user);
    const step = ussdStep({
      text,
      payams: county ? county.payams : [],
      voiceNumber: config.sms.voiceNumber,
      helpline: config.sms.helpline,
    });

    if (step.action && step.action.type === 'create') {
      const { report } = await createReport({
        reporterId: user.id,
        reporterPhone: phone,
        countyId: user.county_id,
        payam: step.action.payam,
        placeText: step.action.place,
        severity: step.action.severity,
        channel: 'ussd',
        gatewayRef: `ussd:${sessionId}`,
      });
      return res.send(
        adapter.ussdResponse(
          `Report ${report.id} sent to ${report.county_name} County. Your code will come by SMS. This is not a promise of aid.`,
          { end: true }
        )
      );
    }
    if (step.action && step.action.type === 'status') {
      const report = await findSendersReport(user.id, step.action.ref);
      const message = report
        ? `${report.id}: ${STATUS_WORD[report.status] || report.status} on ${shortDate(report.since)}. Code ${formatCode(report.verification_code)}.`
        : 'Not found.';
      return res.send(adapter.ussdResponse(message, { end: true }));
    }
    return res.send(adapter.ussdResponse(step.message, { end: step.end }));
  });

  // ---------- Voice (IVR) ----------
  router.post('/voice', createVoiceHandler());

  // ---------- Delivery reports ----------
  router.post('/delivery', async (req, res) => {
    const dr = getAdapter().parseDeliveryReport(req.body);
    if (!dr.gatewayMessageId) return res.status(400).send('Missing id');
    await withTransaction(async (db) => {
      const { rows } = await db.query(
        `SELECT id, attempts, max_attempts, first_attempt_at, gateway_status FROM sms_messages
          WHERE gateway_message_id = $1 FOR UPDATE`,
        [dr.gatewayMessageId]
      );
      const m = rows[0];
      if (!m || m.gateway_status === 'delivered') return;
      if (dr.status === 'delivered') {
        await db.query(
          `UPDATE sms_messages SET gateway_status = 'delivered', delivered_at = now() WHERE id = $1`,
          [m.id]
        );
      } else if (dr.status === 'failed') {
        const next = nextAttemptAt(m.first_attempt_at || new Date(), m.attempts, m.max_attempts);
        await db.query(
          `UPDATE sms_messages SET gateway_status = $2, next_attempt_at = $3, last_error = $4 WHERE id = $1`,
          [m.id, next ? 'failed' : 'undeliverable', next, dr.reason || 'Delivery failed']
        );
      }
    });
    res.status(200).send('OK');
  });

  return router;
}

module.exports = { createRouter, findSendersReport };
