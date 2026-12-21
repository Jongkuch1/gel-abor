const { query } = require('../db/pool');

/** Writes an audit entry. `detail` must never contain a full phone number. */
async function audit(db, { userId, action, targetType, targetId, detail = {} }) {
  await (db || { query }).query(
    `INSERT INTO audit_log (user_id, action, target_type, target_id, detail) VALUES ($1, $2, $3, $4, $5)`,
    [userId, action, targetType, String(targetId), detail]
  );
}

async function systemEvent(service, message, level = 'info') {
  try {
    await query('INSERT INTO system_events (service, level, message) VALUES ($1, $2, $3)', [
      service,
      level,
      message,
    ]);
  } catch {
    // Never let event logging break the caller.
  }
}

module.exports = { audit, systemEvent };
