const request = require('supertest');
const { createApp } = require('../../src/app');
const { closePool, query } = require('../../src/db/pool');
const { processQueue } = require('../../src/services/smsWorker');
const { getAdapter } = require('../../src/sms');
const { describeDb, PHONES, PASSWORD, login, bearer, newReporter } = require('../helpers');

describeDb('auth (integration)', () => {
  const app = createApp();
  afterAll(closePool);

  test('signs in with phone and password in any common format', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ phone: '0920000101', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({
      role: 'county_authority',
      county: 'Twic East',
      phone: '+211920000101',
    });
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  test('wrong password gives one generic message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ phone: PHONES.state, password: 'wrong-password' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('The phone number or password is not correct.');
    await query('UPDATE users SET failed_logins = 0');
  });

  test('validation errors are 422 with a readable message', async () => {
    const res = await request(app).post('/api/auth/login').send({ phone: 'abc', password: '' });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('validation_error');
  });

  test('five failed sign-ins lock the account (NFR15)', async () => {
    const { phone } = await newReporter(app, '81');
    for (let i = 0; i < 4; i += 1) {
      const r = await request(app).post('/api/auth/login').send({ phone, password: 'nope-nope' });
      expect(r.status).toBe(401);
    }
    const fifth = await request(app).post('/api/auth/login').send({ phone, password: 'nope-nope' });
    expect(fifth.status).toBe(423);
    const right = await request(app)
      .post('/api/auth/login')
      .send({ phone, password: 'password123' });
    expect(right.status).toBe(423);
  });

  test('registration creates a reporter and refuses a second account for the same phone', async () => {
    const { phone, user } = await newReporter(app, '82');
    expect(user).toMatchObject({ role: 'reporter', county: 'Twic East', homePayam: 'Kongor' });
    const again = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Someone', phone, countyId: 1, password: 'password123', acceptTerms: true });
    expect(again.status).toBe(409);
    const noTerms = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Someone',
        phone: '+211929999990',
        countyId: 1,
        password: 'password123',
        acceptTerms: false,
      });
    expect(noTerms.status).toBe(422);
  });

  test('every response renews the session token; logout ends the session', async () => {
    const token = await login(app, PHONES.county2);
    const me = await request(app).get('/api/auth/me').set(bearer(token));
    expect(me.status).toBe(200);
    expect(me.headers['x-session-token']).toBeTruthy();
    expect((await request(app).post('/api/auth/logout').set(bearer(token))).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(bearer(token))).status).toBe(401);
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  test('password reset by SMS code (FR24)', async () => {
    const { phone } = await newReporter(app, '83');
    const ask = await request(app).post('/api/auth/password-reset').send({ phone });
    expect(ask.status).toBe(200);
    await processQueue();
    const sms = getAdapter()
      .outbox.filter((m) => m.to === phone)
      .pop();
    expect(sms.message).toMatch(/one-time code is \d{6}/);
    const otp = sms.message.match(/(\d{6})/)[1];

    const bad = await request(app)
      .post('/api/auth/password-reset')
      .send({ phone, code: '000000', newPassword: 'newpassword1' });
    expect(bad.status).toBe(422);
    const ok = await request(app)
      .post('/api/auth/password-reset')
      .send({ phone, code: otp, newPassword: 'newpassword1' });
    expect(ok.status).toBe(200);
    expect(
      (await request(app).post('/api/auth/login').send({ phone, password: 'newpassword1' })).status
    ).toBe(200);
    const reuse = await request(app)
      .post('/api/auth/password-reset')
      .send({ phone, code: otp, newPassword: 'another123' });
    expect(reuse.status).toBe(422);
  });

  test('unknown numbers get the same reset answer (no account discovery)', async () => {
    const res = await request(app)
      .post('/api/auth/password-reset')
      .send({ phone: '+211929999999' });
    expect(res.status).toBe(200);
    expect(res.body.devCode).toBeUndefined();
  });

  test('demo accounts list one account per role', async () => {
    const res = await request(app).get('/api/auth/demo-accounts');
    expect(res.body.enabled).toBe(true);
    const roles = new Set(res.body.accounts.map((a) => a.role));
    expect(roles).toEqual(new Set(['reporter', 'county_authority', 'state_admin']));
  });
});
