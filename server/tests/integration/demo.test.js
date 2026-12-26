const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const config = require('../../src/config');
const { createApp } = require('../../src/app');
const { query, closePool } = require('../../src/db/pool');
const { resetIfDue } = require('../../src/services/demo');
const { describeDb, PHONES, login, bearer, newReporter } = require('../helpers');

afterAll(closePool);

describe('serving the built web app', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gelabor-client-'));
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<title>app</title>');
  fs.writeFileSync(path.join(dir, 'assets', 'a.js'), '1');
  const app = createApp({ clientDir: dir });
  afterAll(() => fs.rmSync(dir, { recursive: true }));

  test('page addresses open the app, API routes and missing assets do not', async () => {
    for (const url of ['/', '/county/queue/GA-1042']) {
      const page = await request(app).get(url);
      expect(page.status).toBe(200);
      expect(page.text).toContain('<title>app</title>');
    }
    const api = await request(app).get('/api/nope');
    expect(api.status).toBe(401); // unknown API routes ask for a sign-in first, and never return the page
    expect(api.text).not.toContain('<title>');
    expect((await request(app).get('/assets/a.js')).status).toBe(200);
    expect((await request(app).get('/assets/old.js')).status).toBe(404);
  });

  test('the headers allow the map and fonts, and hide only the demo from search engines', async () => {
    const res = await request(app).get('/');
    expect(res.headers['content-security-policy']).toContain('https://tile.openstreetmap.org');
    expect(res.headers['content-security-policy']).toContain('https://fonts.gstatic.com');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['x-robots-tag']).toBeUndefined();
  });
});

describeDb('demo mode', () => {
  let app;
  beforeAll(() => {
    config.demoMode = true;
    app = createApp();
  });
  afterAll(() => {
    config.demoMode = false;
  });

  test('asks search engines not to list the site', async () => {
    const res = await request(app).get('/api/health/live');
    expect(res.headers['x-robots-tag']).toMatch(/noindex/);
  });

  test('visitors cannot break the shared accounts for each other', async () => {
    for (let i = 0; i < 6; i += 1) {
      const bad = await request(app)
        .post('/api/auth/login')
        .send({ phone: PHONES.county, password: 'wrong' });
      expect(bad.status).toBe(401);
    }
    const first = await login(app, PHONES.county);
    const second = await login(app, PHONES.county);
    await request(app).post('/api/auth/logout').set(bearer(first));
    expect((await request(app).get('/api/auth/me').set(bearer(second))).status).toBe(200);

    const codes = () => query('SELECT count(*) AS n FROM one_time_codes');
    const before = (await codes()).rows[0].n;
    const reset = await request(app)
      .post('/api/auth/password-reset')
      .send({ phone: PHONES.reporter });
    expect(reset.status).toBe(200);
    expect((await codes()).rows[0].n).toBe(before);
  });

  test('the state office can edit a user it added, but not a shared account', async () => {
    const state = await login(app, PHONES.state);
    const { body } = await request(app).get('/api/users?includeReporters=true').set(bearer(state));
    const shared = body.users.find((u) => u.role === 'county_authority');
    const blocked = await request(app)
      .patch(`/api/users/${shared.id}`)
      .set(bearer(state))
      .send({ active: false });
    expect(blocked.status).toBe(403);

    const visitor = await newReporter(app, '95');
    const ok = await request(app)
      .patch(`/api/users/${visitor.user.id}`)
      .set(bearer(state))
      .send({ active: false });
    expect(ok.status).toBe(200);
  });

  test('sample data is reloaded once a day and clears what visitors added', async () => {
    const visitor = await newReporter(app, '96');
    const left = () => query('SELECT 1 FROM users WHERE id = $1', [visitor.user.id]);

    expect(await resetIfDue()).toBe(true);
    expect((await left()).rows).toHaveLength(0);
    expect(await resetIfDue()).toBe(false);

    await query("UPDATE system_events SET created_at = now() - interval '25 hours'");
    expect(await resetIfDue()).toBe(true);
  });

  test('never reloads sample data when demo mode is off', async () => {
    config.demoMode = false;
    await expect(resetIfDue()).rejects.toThrow('DEMO_MODE');
    config.demoMode = true;
  });
});
