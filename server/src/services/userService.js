const bcrypt = require('bcryptjs');
const { query } = require('../db/pool');
const { normalisePhone, encryptPhone, hashPhone, last3 } = require('../lib/phone');

const ROLE_IDS = { reporter: 1, county_authority: 2, state_admin: 3 };
const ROLE_NAMES = { 1: 'reporter', 2: 'county_authority', 3: 'state_admin' };

const USER_SELECT = `
  SELECT u.*, ro.name AS role, c.name AS county_name, c.payams AS county_payams, c.status AS county_status
    FROM users u
    JOIN roles ro ON ro.id = u.role_id
    LEFT JOIN counties c ON c.id = u.county_id`;

async function findUserById(id) {
  const { rows } = await query(`${USER_SELECT} WHERE u.id = $1`, [id]);
  return rows[0] || null;
}

async function findUserByPhone(phone) {
  const p = normalisePhone(phone);
  if (!p) return null;
  const { rows } = await query(`${USER_SELECT} WHERE u.phone_hash = $1`, [hashPhone(p)]);
  return rows[0] || null;
}

/** Finds a user by their Google account ID (the token's `sub` claim). */
async function findUserByGoogleId(googleId) {
  if (!googleId) return null;
  const { rows } = await query(`${USER_SELECT} WHERE u.google_id = $1`, [googleId]);
  return rows[0] || null;
}

async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

/** Inserts a user. Throws a pg 23505 error if the phone (or Google account) is already registered. */
async function insertUser(
  db,
  {
    role,
    countyId = null,
    name = null,
    phone,
    password = null,
    language = 'en',
    homePayam = null,
    googleId = null,
    email = null,
  }
) {
  const p = normalisePhone(phone);
  if (!p) throw Object.assign(new Error('Invalid phone number'), { status: 422 });
  const { rows } = await (db || { query }).query(
    `INSERT INTO users (role_id, county_id, name, home_payam, phone_encrypted, phone_hash, phone_last3, password_hash, language, google_id, email)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      ROLE_IDS[role],
      countyId,
      name,
      homePayam,
      encryptPhone(p),
      hashPhone(p),
      last3(p),
      password ? await hashPassword(password) : null,
      language,
      googleId,
      email,
    ]
  );
  return rows[0].id;
}

async function countyByName(name) {
  const { rows } = await query('SELECT * FROM counties WHERE lower(name) = lower($1)', [name]);
  return rows[0] || null;
}

/**
 * Finds the reporter behind an SMS, USSD or voice number, creating a phone-only reporter
 * in the default county when the number is new.
 */
async function findOrCreatePhoneReporter(phone, defaultCountyName) {
  const p = normalisePhone(phone);
  if (!p) throw Object.assign(new Error('Invalid phone number'), { status: 422 });
  const existing = await findUserByPhone(p);
  if (existing) return existing;
  const county = await countyByName(defaultCountyName);
  await query(
    `INSERT INTO users (role_id, county_id, phone_encrypted, phone_hash, phone_last3)
     VALUES (1, $1, $2, $3, $4) ON CONFLICT (phone_hash) DO NOTHING`,
    [county ? county.id : null, encryptPhone(p), hashPhone(p), last3(p)]
  );
  return findUserByPhone(p);
}

module.exports = {
  ROLE_IDS,
  ROLE_NAMES,
  USER_SELECT,
  findUserById,
  findUserByPhone,
  findUserByGoogleId,
  hashPassword,
  insertUser,
  countyByName,
  findOrCreatePhoneReporter,
};
