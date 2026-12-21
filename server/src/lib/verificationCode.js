/*
 * Verification codes (proposal section 3.6.4).
 * Eight characters from a 31-character alphabet that leaves out 0, 1, I, L and O,
 * drawn with a cryptographically secure generator and shown as XXXX-XXXX.
 */
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;
const FORBIDDEN = /[01ILO]/;

/** Returns 8 random characters from ALPHABET without modulo bias. */
function generateCode(randomBytes = crypto.randomBytes) {
  let out = '';
  // 31 * 8 = 248, so bytes 248..255 are rejected to keep every character equally likely.
  while (out.length < CODE_LENGTH) {
    const buf = randomBytes(16);
    for (const b of buf) {
      if (b < 248) out += ALPHABET[b % 31];
      if (out.length === CODE_LENGTH) break;
    }
  }
  return out;
}

/** "hs3yzb3v", "HS3Y ZB3V", "hs3y-zb3v" -> "HS3YZB3V". */
function normaliseCode(input) {
  return String(input || '')
    .toUpperCase()
    .replace(/[\s-]/g, '');
}

/** Checks a normalised code. Returns { ok, reason }. */
function validateCode(code) {
  if (code.length !== CODE_LENGTH) return { ok: false, reason: 'length' };
  if (FORBIDDEN.test(code)) return { ok: false, reason: 'forbidden_characters' };
  if (!CODE_PATTERN.test(code)) return { ok: false, reason: 'invalid_characters' };
  return { ok: true };
}

/** "HS3YZB3V" -> "HS3Y-ZB3V". */
function formatCode(code) {
  const c = normaliseCode(code);
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

/**
 * Generates a code and stores it via `insert(code)`. When the unique index rejects it
 * (Postgres error 23505), draws again, up to maxTries.
 */
async function createUniqueCode(insert, { generate = generateCode, maxTries = 5 } = {}) {
  for (let i = 0; i < maxTries; i += 1) {
    const code = generate();
    try {
      return await insert(code);
    } catch (err) {
      if (
        err &&
        err.code === '23505' &&
        /verification_code/.test(err.constraint || err.detail || '')
      )
        continue;
      throw err;
    }
  }
  throw new Error('Could not generate a unique verification code');
}

module.exports = {
  ALPHABET,
  CODE_LENGTH,
  generateCode,
  normaliseCode,
  validateCode,
  formatCode,
  createUniqueCode,
};
