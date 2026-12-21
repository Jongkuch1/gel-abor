/*
 * SMS retry worker (proposal section 3.6.8, NFR4).
 * First attempt as soon as possible, then retries 2 min, 10 min, 1 h, 6 h and 24 h after the
 * first attempt. After the last retry the message is marked undeliverable. A delivered message
 * is never resent.
 */
const config = require('../config');
const { query, getPool } = require('../db/pool');
const { decryptPhone } = require('../lib/phone');
const { getAdapter } = require('../sms');
const { systemEvent } = require('./audit');

const RETRY_SCHEDULE_MS = [2 * 60e3, 10 * 60e3, 60 * 60e3, 6 * 3600e3, 24 * 3600e3];

/**
 * When should attempt number `attemptsMade + 1` happen?
 * Returns a Date, or null when no retry is left.
 */
function nextAttemptAt(firstAttemptAt, attemptsMade, maxAttempts) {
  if (attemptsMade >= maxAttempts) return null;
  const offset = RETRY_SCHEDULE_MS[attemptsMade - 1];
  if (offset === undefined) return null;
  return new Date(new Date(firstAttemptAt).getTime() + offset);
}

/** Claims due messages with SKIP LOCKED so two workers never send the same message. */
async function claimDue(limit) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, phone_encrypted, body, attempts, max_attempts, first_attempt_at, template
         FROM sms_messages
        WHERE direction = 'out' AND gateway_status IN ('queued', 'failed')
          AND next_attempt_at IS NOT NULL AND next_attempt_at <= now()
        ORDER BY next_attempt_at
        LIMIT $1
        FOR UPDATE SKIP LOCKED`,
      [limit]
    );
    if (rows.length) {
      await client.query(
        `UPDATE sms_messages SET next_attempt_at = now() + interval '5 minutes' WHERE id = ANY($1::bigint[])`,
        [rows.map((r) => r.id)]
      );
    }
    await client.query('COMMIT');
    return rows;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function sendOne(msg, adapter) {
  const attempts = msg.attempts + 1;
  const first = msg.first_attempt_at || new Date();
  let res;
  try {
    res = await adapter.sendSms(decryptPhone(msg.phone_encrypted), msg.body);
  } catch (err) {
    const next = nextAttemptAt(first, attempts, msg.max_attempts);
    await query(
      `UPDATE sms_messages
          SET gateway_status = $2, attempts = $3, first_attempt_at = $4, next_attempt_at = $5, last_error = $6
        WHERE id = $1`,
      [
        msg.id,
        next ? 'failed' : 'undeliverable',
        attempts,
        first,
        next,
        String(err.message).slice(0, 300),
      ]
    );
    await systemEvent(
      'SMS gateway',
      next
        ? `Message ${msg.id} (${msg.template || 'reply'}) failed on attempt ${attempts}, retrying`
        : `Message ${msg.id} (${msg.template || 'reply'}) undeliverable after ${attempts} attempts`,
      next ? 'warn' : 'error'
    );
    return next ? 'retrying' : 'undeliverable';
  }
  // The gateway accepted the message: record it. A database error here must not cause a resend.
  const delivered = res.status === 'delivered';
  await query(
    `UPDATE sms_messages
        SET gateway_status = $2, gateway_message_id = COALESCE($3, gateway_message_id), attempts = $4,
            first_attempt_at = $5, sent_at = now(), delivered_at = $6, next_attempt_at = NULL, last_error = NULL
      WHERE id = $1`,
    [
      msg.id,
      delivered ? 'delivered' : 'sent',
      res.gatewayMessageId || null,
      attempts,
      first,
      delivered ? new Date() : null,
    ]
  );
  return 'sent';
}

/** Marks sent messages with no delivery report after the timeout as failed attempts. */
async function expireUnconfirmed() {
  const minutes = config.sms.deliveryTimeoutMin;
  if (!minutes) return 0;
  const { rows } = await query(
    `SELECT id, attempts, max_attempts, first_attempt_at FROM sms_messages
      WHERE direction = 'out' AND gateway_status = 'sent' AND sent_at < now() - ($1 || ' minutes')::interval`,
    [String(minutes)]
  );
  for (const m of rows) {
    const next = nextAttemptAt(m.first_attempt_at, m.attempts, m.max_attempts);
    await query(
      `UPDATE sms_messages SET gateway_status = $2, next_attempt_at = $3, last_error = 'No delivery report' WHERE id = $1`,
      [m.id, next ? 'failed' : 'undeliverable', next]
    );
  }
  return rows.length;
}

/** Processes everything due now. Returns counts. */
async function processQueue({ limit = 50, adapter = getAdapter() } = {}) {
  await expireUnconfirmed();
  const due = await claimDue(limit);
  const result = { sent: 0, retrying: 0, undeliverable: 0 };
  for (const msg of due) {
    result[await sendOne(msg, adapter)] += 1;
  }
  return result;
}

let timer = null;
let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    await processQueue();
  } catch (err) {
    console.error('[sms-worker]', err.message);
  } finally {
    running = false;
  }
}

function startWorker(intervalMs = config.sms.workerIntervalMs) {
  if (timer) return;
  timer = setInterval(tick, intervalMs);
  timer.unref();
  setImmediate(tick);
}

function stopWorker() {
  if (timer) clearInterval(timer);
  timer = null;
}

/** Asks the inline worker to send right away (after a report or status change). */
function kick() {
  if (timer) setImmediate(tick);
}

module.exports = { RETRY_SCHEDULE_MS, nextAttemptAt, processQueue, startWorker, stopWorker, kick };
