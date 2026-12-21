const rateLimit = require('express-rate-limit');
const config = require('../config');

function authLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.authRateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'rate_limited',
      message: 'Too many attempts. Wait a few minutes and try again.',
    },
  });
}

/** Code lookups: 10 a minute per account, then refused for a minute (use case UC5, 3c). */
function codeLookupLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: config.codeLookupLimitPerMin,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => `user:${req.user.id}`,
    message: {
      error: 'rate_limited',
      message: 'Too many code checks. Wait one minute and try again.',
    },
  });
}

/** Public receipt checks (QR code page): limited per IP because no one is signed in. */
function publicVerifyLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: config.codeLookupLimitPerMin,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'rate_limited',
      message: 'Too many code checks. Wait one minute and try again.',
    },
  });
}

module.exports = { authLimiter, codeLookupLimiter, publicVerifyLimiter };
