const crypto = require('crypto');
const config = require('../config');

/** Webhooks are accepted only with the shared secret (?secret=... or X-Webhook-Secret). */
function requireWebhookSecret(req, res, next) {
  const expected = config.webhookSecret;
  if (!expected) {
    if (config.isProduction) return res.status(503).send('Webhook secret not configured');
    return next();
  }
  const given = String(req.query.secret || req.get('x-webhook-secret') || '');
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).send('Invalid webhook secret');
  }
  return next();
}

module.exports = { requireWebhookSecret };
