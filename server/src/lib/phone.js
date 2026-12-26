/*
 * Phone number handling: normalisation to E.164, encryption at rest (AES-256-GCM),
 * a keyed hash for lookups and masking for display (proposal Table 3.17, NFR7).
 */
const crypto = require('crypto');
const config = require('../config');

/** "+211 92 000 0001", "0920000001", "211920000001" -> "+211920000001". Returns null if invalid. */
function normalisePhone(input) {
  if (input == null) return null;
  let p = String(input).replace(/[\s\-().]/g, '');
  if (p.startsWith('00')) p = `+${p.slice(2)}`;
  else if (/^0\d{9}$/.test(p))
    p = `+211${p.slice(1)}`; // local South Sudan format
  else if (/^211\d{9}$/.test(p)) p = `+${p}`;
  else if (/^9\d{8}$/.test(p)) p = `+211${p}`;
  return /^\+\d{9,15}$/.test(p) ? p : null;
}

function key() {
  const raw = config.phoneEncryptionKey;
  // Some hosts generate secrets as base64, so 32 bytes in base64 work as well as 64 hex characters.
  const k = Buffer.from(raw, /^[0-9a-f]{64}$/i.test(raw) ? 'hex' : 'base64');
  if (k.length !== 32)
    throw new Error('PHONE_ENCRYPTION_KEY must be 32 bytes: 64 hex characters, or base64');
  return k;
}

/** Returns a Buffer: 12-byte IV | 16-byte tag | ciphertext. */
function encryptPhone(phone) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(phone, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]);
}

function decryptPhone(buf) {
  const b = Buffer.from(buf);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  decipher.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([decipher.update(b.subarray(28)), decipher.final()]).toString('utf8');
}

function hashPhone(phone) {
  return crypto.createHmac('sha256', config.phoneHashKey).update(phone).digest('hex');
}

function last3(phone) {
  return phone.slice(-3);
}

/** Masked display, for example "••• ••• 001". */
function maskPhone(lastThree) {
  return lastThree ? `••• ••• ${lastThree}` : '••• ••• •••';
}

/** "Nyandeng Akech" -> "Nyandeng A." Falls back to the masked number. */
function displayName(name, lastThree) {
  if (!name) return maskPhone(lastThree);
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

module.exports = {
  normalisePhone,
  encryptPhone,
  decryptPhone,
  hashPhone,
  last3,
  maskPhone,
  displayName,
};
