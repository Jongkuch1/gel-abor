const request = require('supertest');
const { createApp } = require('../../src/app');
const { closePool, query } = require('../../src/db/pool');
const { describeDb, PHONES, login, bearer } = require('../helpers');

describeDb('receipt code lookup (UC5, TC17, TC18)', () => {
  const app = createApp();
  let county;
  let state;
  let code1042;
  let code2210;

  beforeAll(async () => {
    county = await login(app, PHONES.county);
    state = await login(app, PHONES.state);
    const { rows } = await query(
      `SELECT report_id, verification_code FROM receipts WHERE report_id IN ('GA-1042', 'GA-2210')`
    );
    code1042 = rows.find((r) => r.report_id === 'GA-1042').verification_code;
    code2210 = rows.find((r) => r.report_id === 'GA-2210').verification_code;
  });
  afterAll(closePool);

  test('public QR check needs no sign-in and shows only a few details', async () => {
    const res = await request(app).get(`/api/receipts/verify/${code1042}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ match: true, report: { id: 'GA-1042', county: 'Twic East', reporter: 'Nyandeng A.' } });
    expect(JSON.stringify(res.body)).not.toMatch(/phone|description|lat/);
    const miss = await request(app).get('/api/receipts/verify/ZZZZ2222');
    expect(miss.body).toEqual({ match: false });
  });

  test('accepts lower case without the hyphen and returns the report with a masked reporter', async () => {
    const res = await request(app)
      .post('/api/receipts/check')
      .set(bearer(county))
      .send({ code: code1042.toLowerCase() });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      match: true,
      inScope: true,
      code: `${code1042.slice(0, 4)}-${code1042.slice(4)}`,
    });
    expect(res.body.report).toMatchObject({ id: 'GA-1042', county: 'Twic East', place: 'Kongor' });
    expect(res.body.report.reporter).toEqual(
      expect.objectContaining({ name: 'Nyandeng A.', phone: '••• ••• 001' })
    );
    const { rows } = await query(`SELECT lookup_count FROM receipts WHERE report_id = 'GA-1042'`);
    expect(rows[0].lookup_count).toBeGreaterThanOrEqual(1);
    const audit = await query(
      `SELECT * FROM audit_log WHERE action = 'code_lookup' AND target_id = 'GA-1042'`
    );
    expect(audit.rows.length).toBeGreaterThanOrEqual(1);
  });

  test('unknown code: "No match"', async () => {
    const res = await request(app)
      .post('/api/receipts/check')
      .set(bearer(county))
      .send({ code: 'ZZZZ-ZZZZ' });
    expect(res.body).toEqual({
      match: false,
      message: 'No report has that code. Check the letters and try again.',
    });
  });

  test('codes with 0, 1, I, L or O are explained', async () => {
    const res = await request(app)
      .post('/api/receipts/check')
      .set(bearer(county))
      .send({ code: 'HS3Y-ZB30' });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/never use 0, 1, I, L or O/);
  });

  test('a code from another county only confirms it is valid and where it belongs', async () => {
    const res = await request(app)
      .post('/api/receipts/check')
      .set(bearer(county))
      .send({ code: code2210 });
    expect(res.body).toMatchObject({ match: true, inScope: false, county: 'Bor South' });
    expect(res.body.report).toBeUndefined();
    const s = await request(app)
      .post('/api/receipts/check')
      .set(bearer(state))
      .send({ code: code2210 });
    expect(s.body.report.id).toBe('GA-2210');
  });

  test('the eleventh lookup in a minute is refused', async () => {
    const rebecca = await login(app, PHONES.county2);
    for (let i = 0; i < 10; i += 1) {
      const r = await request(app)
        .post('/api/receipts/check')
        .set(bearer(rebecca))
        .send({ code: 'ZZZZZZZZ' });
      expect(r.status).toBe(200);
    }
    const eleventh = await request(app)
      .post('/api/receipts/check')
      .set(bearer(rebecca))
      .send({ code: 'ZZZZZZZZ' });
    expect(eleventh.status).toBe(429);
    // Other accounts are not affected.
    expect(
      (await request(app).post('/api/receipts/check').set(bearer(state)).send({ code: 'ZZZZZZZZ' }))
        .status
    ).toBe(200);
  });
});
