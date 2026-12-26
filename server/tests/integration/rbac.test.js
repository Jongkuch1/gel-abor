const request = require('supertest');
const { createApp } = require('../../src/app');
const { closePool, query } = require('../../src/db/pool');
const { describeDb, PHONES, login, bearer } = require('../helpers');

describeDb('role-based access with county scope (NFR6, TC23)', () => {
  const app = createApp();
  let reporter;
  let county;
  let state;

  beforeAll(async () => {
    reporter = await login(app, PHONES.reporter);
    county = await login(app, PHONES.county);
    state = await login(app, PHONES.state);
  });
  afterAll(closePool);

  test('signed-out requests are refused', async () => {
    for (const path of [
      '/api/reports',
      '/api/reports/mine',
      '/api/stats',
      '/api/users',
      '/api/health',
      '/api/receipts/GA-1042',
    ]) {
      expect((await request(app).get(path)).status).toBe(401);
    }
  });

  test('a reporter sees only their own reports', async () => {
    const mine = await request(app).get('/api/reports/mine').set(bearer(reporter));
    expect(mine.status).toBe(200);
    const ids = mine.body.reports.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['GA-1042', 'GA-1018', 'GA-0987']));
    expect(mine.body.reports.every((r) => r.isMine)).toBe(true);
    expect((await request(app).get('/api/reports').set(bearer(reporter))).status).toBe(403);
    expect((await request(app).get('/api/reports/GA-1041').set(bearer(reporter))).status).toBe(404);
    expect((await request(app).get('/api/receipts/GA-1041').set(bearer(reporter))).status).toBe(
      404
    );
    expect((await request(app).get('/api/reports/GA-1042').set(bearer(reporter))).status).toBe(200);
  });

  test('a county authority sees only its county, and other counties are "not found"', async () => {
    const list = await request(app).get('/api/reports').set(bearer(county));
    expect(list.status).toBe(200);
    expect(list.body.reports.length).toBeGreaterThan(0);
    expect(list.body.reports.every((r) => r.county === 'Twic East')).toBe(true);
    // countyId filter cannot widen the scope.
    const widened = await request(app).get('/api/reports?countyId=2').set(bearer(county));
    expect(widened.body.reports.every((r) => r.county === 'Twic East')).toBe(true);

    for (const path of [
      '/api/reports/GA-2210',
      '/api/reports/GA-2210/history',
      '/api/reports/GA-2210/media/audio',
      '/api/receipts/GA-2210',
    ]) {
      const res = await request(app).get(path).set(bearer(county));
      expect(res.status).toBe(404);
    }
    const change = await request(app)
      .post('/api/reports/GA-2210/status')
      .set(bearer(county))
      .send({ to: 'Verified' });
    expect(change.status).toBe(404);
    const { rows } = await query(
      `SELECT count(*)::int AS n FROM audit_log WHERE action = 'out_of_scope_attempt' AND target_id = 'GA-2210'`
    );
    expect(rows[0].n).toBeGreaterThanOrEqual(5);
  });

  test('the state administrator sees every county', async () => {
    const list = await request(app).get('/api/reports').set(bearer(state));
    const counties = new Set(list.body.reports.map((r) => r.county));
    expect(counties.size).toBeGreaterThanOrEqual(5);
    expect(list.body.counts.All).toBe(list.body.reports.length);
    const filtered = await request(app).get('/api/reports?countyId=2').set(bearer(state));
    expect(filtered.body.reports.every((r) => r.county === 'Bor South')).toBe(true);
  });

  test('phone numbers are masked in every report response', async () => {
    const list = await request(app).get('/api/reports').set(bearer(state));
    const text = JSON.stringify(list.body);
    expect(text).not.toMatch(/\+2119/);
    expect(list.body.reports[0].reporter.phone).toMatch(/^••• ••• \d{3}$/);
  });

  test('state-only routes refuse other roles', async () => {
    for (const path of ['/api/users', '/api/health', '/api/audit']) {
      expect((await request(app).get(path).set(bearer(county))).status).toBe(403);
      expect((await request(app).get(path).set(bearer(reporter))).status).toBe(403);
      expect((await request(app).get(path).set(bearer(state))).status).toBe(200);
    }
    expect((await request(app).post('/api/sms/retry').set(bearer(county))).status).toBe(403);
  });

  test('reporters cannot use staff routes', async () => {
    for (const path of [
      '/api/stats',
      '/api/map',
      '/api/trends',
      '/api/reporters',
      '/api/exports/reports.csv',
    ]) {
      expect((await request(app).get(path).set(bearer(reporter))).status).toBe(403);
    }
    expect(
      (
        await request(app)
          .post('/api/receipts/check')
          .set(bearer(reporter))
          .send({ code: 'HS3YZB3V' })
      ).status
    ).toBe(403);
  });

  test('the state sees the worst current flooding per county, without rejected reports', async () => {
    const { body } = await request(app).get('/api/stats').set(bearer(state));
    const by = Object.fromEntries(body.counties.map((c) => [c.name, c]));
    expect(by.Fangak).toMatchObject({ floodReports: 1, worst: 'Severe' });
    expect(by.Duk).toMatchObject({ floodReports: 1, worst: 'Moderate' });
    // Ayod's only report was rejected as a duplicate: it counts as received, not as flooding.
    expect(by.Ayod).toMatchObject({ reportsToday: 1, floodReports: 0, worst: null });
  });

  test('only a county authority can reveal a number, with a reason, and it is logged (TC25)', async () => {
    const list = await request(app).get('/api/reporters').set(bearer(county));
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toMatch(/\+2119/);
    const target = list.body.reporters.find((r) => r.name === 'Garang M.');
    expect(
      (
        await request(app)
          .post(`/api/reporters/${target.id}/reveal`)
          .set(bearer(state))
          .send({ reason: 'checking' })
      ).status
    ).toBe(403);
    expect(
      (await request(app).post(`/api/reporters/${target.id}/reveal`).set(bearer(county)).send({}))
        .status
    ).toBe(422);
    const ok = await request(app)
      .post(`/api/reporters/${target.id}/reveal`)
      .set(bearer(county))
      .send({ reason: 'Call to confirm the dyke break' });
    expect(ok.status).toBe(200);
    expect(ok.body.phone).toBe('+211920000002');
    const { rows } = await query(
      `SELECT detail FROM audit_log WHERE action = 'phone_reveal' AND target_id = $1`,
      [target.id]
    );
    expect(rows[0].detail.reason).toBe('Call to confirm the dyke break');
    expect(JSON.stringify(rows[0].detail)).not.toContain('+211');
    // A reporter from another county is not found.
    const state2 = await request(app).get('/api/reporters').set(bearer(state));
    const other = state2.body.reporters.find((r) => r.county === 'Bor South');
    expect(
      (
        await request(app)
          .post(`/api/reporters/${other.id}/reveal`)
          .set(bearer(county))
          .send({ reason: 'checking it' })
      ).status
    ).toBe(404);
  });

  test('CSV export has no phone numbers and is logged', async () => {
    const res = await request(app).get('/api/exports/reports.csv').set(bearer(county));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.text.split('\n')[0]).toBe(
      'id,county,payam,placeText,severity,channel,status,createdAt,decidedAt,description'
    );
    expect(res.text).not.toMatch(/\+211|•••/);
    const { rows } = await query(
      `SELECT count(*)::int AS n FROM audit_log WHERE action = 'export'`
    );
    expect(rows[0].n).toBeGreaterThan(0);
  });
});
