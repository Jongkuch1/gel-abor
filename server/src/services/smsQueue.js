/*
 * Outbound SMS queue held in the sms_messages table (proposal section 3.6.8).
 * Messages are written inside the same transaction as the change that caused them,
 * then sent by the worker (services/smsWorker.js).
 */
const { encryptPhone, last3 } = require('../lib/phone');
const { render, MAX_ATTEMPTS } = require('../lib/smsTemplates');

/**
 * Queues one outbound message.
 * db: a pg client or pool. phone: E.164 number. template: T1..T10. values: template values.
 */
async function enqueueSms(db, { phone, template, values, reportId = null, userId = null, body }) {
  const text = body || render(template, values);
  const { rows } = await db.query(
    `INSERT INTO sms_messages
       (report_id, user_id, direction, template, phone_encrypted, phone_last3, body, gateway_status,
        max_attempts, next_attempt_at)
     VALUES ($1, $2, 'out', $3, $4, $5, $6, 'queued', $7, now())
     RETURNING id, body`,
    [
      reportId,
      userId,
      template,
      encryptPhone(phone),
      last3(phone),
      text,
      MAX_ATTEMPTS[template] || 6,
    ]
  );
  return rows[0];
}

/** Stores an inbound message. Returns null if the gateway id was already processed (NFR5). */
async function recordInbound(
  db,
  { gatewayMessageId, phone, text, userId = null, reportId = null, status = 'received' }
) {
  const { rows } = await db.query(
    `INSERT INTO sms_messages
       (report_id, user_id, direction, phone_encrypted, phone_last3, body, gateway_message_id, gateway_status, attempts)
     VALUES ($1, $2, 'in', $3, $4, $5, $6, $7, 0)
     ON CONFLICT (gateway_message_id) DO NOTHING
     RETURNING id`,
    [
      reportId,
      userId,
      encryptPhone(phone),
      last3(phone),
      String(text).slice(0, 480),
      gatewayMessageId,
      status,
    ]
  );
  return rows[0] || null;
}

module.exports = { enqueueSms, recordInbound };
