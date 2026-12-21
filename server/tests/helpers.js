const request = require('supertest');
const config = require('../src/config');

const hasDb = Boolean(config.databaseUrl);
/** describe() when a test database is configured, describe.skip() otherwise. */
const describeDb = hasDb ? describe : describe.skip;

const PASSWORD = 'GelAbor2026';
const PHONES = {
  reporter: '+211920000001', // Nyandeng, Twic East
  county: '+211920000101', // Akol, Twic East
  county2: '+211920000102', // Rebecca, Twic East
  borOfficer: '+211920000103', // Bor South (test county)
  state: '+211920000201',
};

async function login(app, phone, password = PASSWORD) {
  const res = await request(app).post('/api/auth/login').send({ phone, password });
  if (res.status !== 200)
    throw new Error(`Login failed for ${phone}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token;
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const secret = `secret=${encodeURIComponent('test-webhook-secret')}`;

module.exports = { hasDb, describeDb, PASSWORD, PHONES, login, bearer, secret };

let phoneCounter = 0;
/** Registers a new web reporter in Twic East (county id 1) and returns { token, user, phone }. */
async function newReporter(app, prefix = '91') {
  phoneCounter += 1;
  const phone = `+2119${prefix}${String(process.pid % 1000).padStart(3, '0')}${String(phoneCounter).padStart(3, '0')}`;
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Test Reporter',
      phone,
      countyId: 1,
      password: 'password123',
      acceptTerms: true,
      homePayam: 'Kongor',
    });
  if (res.status !== 201)
    throw new Error(`Register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.token, user: res.body.user, phone };
}

/** Creates a typed web report as `token`. */
async function createTextReport(app, token, over = {}) {
  const res = await request(app)
    .post('/api/reports')
    .set(bearer(token))
    .field('payam', over.payam || 'Kongor')
    .field('severity', over.severity || 'High')
    .field('description', over.description || 'Water near homes by the school');
  if (res.status !== 201)
    throw new Error(`Create failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.report;
}

module.exports.newReporter = newReporter;
module.exports.createTextReport = createTextReport;
