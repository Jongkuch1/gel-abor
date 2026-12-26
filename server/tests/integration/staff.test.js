const request = require('supertest');
const { createApp } = require('../../src/app');
const { closePool, query } = require('../../src/db/pool');
const { describeDb, PHONES, login, bearer } = require('../helpers');

describeDb('users and roles (UC6, TC26)', () => {
  const app = createApp();
  let state;
  let county;
  beforeAll(async () => {
    state = await login(app, PHONES.state);
    county = await login(app, PHONES.county);
  });
  afterAll(closePool);

  test('a county authority needs a county; a state administrator cannot have one', async () => {
    const a = await request(app)
      .post('/api/users')
      .set(bearer(state))
      .send({ name: 'No County', phone: '+211966000001', role: 'county_authority' });
    expect(a.status).toBe(422);
    expect(a.body.error).toBe('county_required');
    const b = await request(app)
      .post('/api/users')
      .set(bearer(state))
      .send({ name: 'With County', phone: '+211966000002', role: 'state_admin', countyId: 1 });
    expect(b.status).toBe(422);
    expect(b.body.error).toBe('county_not_allowed');
  });

  test('creating a user sends a one-time code by SMS and is audited', async () => {
    const res = await request(app)
      .post('/api/users')
      .set(bearer(state))
      .send({ name: 'Mary Ajak', phone: '+211966000003', role: 'county_authority', countyId: 3 });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      role: 'county_authority',
      county: 'Duk',
      phone: '••• ••• 003',
      hasPassword: false,
    });
    const sms = await query(`SELECT template FROM sms_messages WHERE user_id = $1`, [
      res.body.user.id,
    ]);
    expect(sms.rows.map((r) => r.template)).toEqual(['T8']);
    const audit = await request(app).get('/api/audit?action=user_create').set(bearer(state));
    expect(audit.body.entries[0].targetId).toBe(res.body.user.id);
  });

  test('deactivating a user ends their sessions at once', async () => {
    const created = await request(app)
      .post('/api/users')
      .set(bearer(state))
      .send({
        name: 'Temp Officer',
        phone: '+211966000004',
        role: 'county_authority',
        countyId: 1,
        password: 'password123',
      });
    const token = await login(app, '+211966000004', 'password123');
    expect((await request(app).get('/api/stats').set(bearer(token))).status).toBe(200);
    const off = await request(app)
      .patch(`/api/users/${created.body.user.id}`)
      .set(bearer(state))
      .send({ active: false });
    expect(off.status).toBe(200);
    expect((await request(app).get('/api/stats').set(bearer(token))).status).toBe(401);
    const roleChange = await request(app)
      .patch(`/api/users/${created.body.user.id}`)
      .set(bearer(state))
      .send({ role: 'state_admin' });
    expect(roleChange.body.user).toMatchObject({ role: 'state_admin', countyId: null });
  });

  test('the state administrator cannot deactivate their own account', async () => {
    const me = await request(app).get('/api/auth/me').set(bearer(state));
    const res = await request(app)
      .patch(`/api/users/${me.body.user.id}`)
      .set(bearer(state))
      .send({ active: false });
    expect(res.status).toBe(422);
  });

  test('the audit log is insert-only', async () => {
    await expect(query('DELETE FROM audit_log')).rejects.toThrow(/insert-only/);
  });

  test('stats, map, trends and situation report respect scope', async () => {
    const s = await request(app).get('/api/stats').set(bearer(county));
    expect(s.status).toBe(200);
    expect(s.body).toEqual(
      expect.objectContaining({
        today: expect.any(Object),
        awaiting: expect.any(Object),
        targetMinutes: 60,
      })
    );
    expect(s.body.counties).toBeUndefined();
    const ss = await request(app).get('/api/stats').set(bearer(state));
    expect(ss.body.counties.map((c) => c.name)).toEqual(
      expect.arrayContaining(['Twic East', 'Bor South', 'Duk', 'Akobo'])
    );
    expect(ss.body.liveCounties).toEqual(['Twic East']);

    const map = await request(app).get('/api/map').set(bearer(county));
    expect(map.body.type).toBe('FeatureCollection');
    expect(map.body.features.length).toBeGreaterThan(0);
    expect(
      map.body.features.every(
        (f) => f.properties.county === 'Twic East' && f.properties.status !== 'Rejected'
      )
    ).toBe(true);
    expect(map.body.payams.map((p) => p.name)).toEqual([
      'Ajuong',
      'Kongor',
      'Lith',
      'Nyuak',
      'Pakeer',
      'Pawuoi',
    ]);

    const trends = await request(app).get('/api/trends?days=7').set(bearer(county));
    expect(trends.body.days).toHaveLength(7);
    expect(trends.body.days[6].total).toBeGreaterThan(0);

    const sit = await request(app).post('/api/sitreps').set(bearer(county)).send({});
    expect(sit.status).toBe(200);
    expect(sit.body.text).toMatch(/^GEL ABOR SITUATION REPORT\nTwic East County, Jonglei State/);
    expect(sit.body.text).not.toMatch(/\+211|•••/);
  });

  test('health is detailed for the state and there is a public liveness check', async () => {
    expect((await request(app).get('/api/health/live')).body).toEqual({ ok: true });
    const h = await request(app).get('/api/health').set(bearer(state));
    expect(h.body.services.map((s) => s.key)).toEqual(['database', 'api', 'queue', 'gateway', 'voice']);
    // Tests run on the simulator, so no calls can come in and the page must say so.
    expect(h.body.services.find((s) => s.key === 'voice').status).toBe('Not connected');
  });

  test('public county list for the registration form', async () => {
    const res = await request(app).get('/api/counties');
    expect(res.body.counties.find((c) => c.name === 'Twic East').payams).toEqual([
      'Ajuong',
      'Kongor',
      'Lith',
      'Nyuak',
      'Pakeer',
      'Pawuoi',
    ]);
  });
});
