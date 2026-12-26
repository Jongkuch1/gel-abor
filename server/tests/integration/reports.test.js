const request = require('supertest');
const crypto = require('crypto');
const { createApp } = require('../../src/app');
const { closePool, query } = require('../../src/db/pool');
const { describeDb, PHONES, login, bearer, newReporter, createTextReport } = require('../helpers');

describeDb('report creation -> receipt -> verify -> SMS (integration)', () => {
  const app = createApp();
  let county;
  let county2;
  let state;
  let rep;

  beforeAll(async () => {
    county = await login(app, PHONES.county);
    county2 = await login(app, PHONES.county2);
    state = await login(app, PHONES.state);
    rep = await newReporter(app, '71');
  });
  afterAll(closePool);

  const smsFor = async (reportId) =>
    (
      await query(
        `SELECT template, body, gateway_status FROM sms_messages WHERE report_id = $1 AND direction = 'out' AND template <> 'T10' ORDER BY id`,
        [reportId]
      )
    ).rows;

  const alertsFor = async (reportId) =>
    (
      await query(
        `SELECT m.body, ro.name AS role, u.phone_last3 AS last3
           FROM sms_messages m JOIN users u ON u.id = m.user_id JOIN roles ro ON ro.id = u.role_id
          WHERE m.report_id = $1 AND m.template = 'T10' ORDER BY u.phone_last3`,
        [reportId]
      )
    ).rows;

  test('a new report texts every active officer in its county, without naming the reporter', async () => {
    const r = await createTextReport(app, rep.token);
    const alerts = await alertsFor(r.id);
    expect(alerts.map((a) => a.last3)).toEqual(['101', '102']);
    expect(alerts[0].body).toBe(
      `Gel Abor: New flood report ${r.id}. Kongor, Twic East County. Severity: High. Sign in to check it.`
    );
  });

  test('an officer who files a report is not texted about it, and a colleague is', async () => {
    const r = await createTextReport(app, county);
    expect((await alertsFor(r.id)).map((a) => a.last3)).toEqual(['102']);
  });

  test('a county with no active officer alerts the state instead', async () => {
    const r2 = await newReporter(app, '72');
    await query(
      `UPDATE users SET county_id = (SELECT id FROM counties WHERE name = 'Akobo') WHERE id = $1`,
      [r2.user.id]
    );
    const res = await request(app)
      .post('/api/reports')
      .set(bearer(r2.token))
      .field('payam', 'Walgak')
      .field('severity', 'High')
      .field('description', 'Water near homes');
    expect(res.body.alerted).toBe('state');
    const roles = (await alertsFor(res.body.report.id)).map((a) => a.role);
    expect(roles.length).toBeGreaterThan(0);
    expect(new Set(roles)).toEqual(new Set(['state_admin']));
  });

  describe('GPS position', () => {
    const send = async (gps) => {
      const { token } = await newReporter(app, '73');
      const q = request(app)
        .post('/api/reports')
        .set(bearer(token))
        .field('payam', 'Kongor')
        .field('severity', 'High')
        .field('description', 'Water near homes');
      for (const [k, v] of Object.entries(gps)) q.field(k, String(v));
      return q;
    };

    test('a phone fix is stored exactly and marked as GPS', async () => {
      const res = await send({ lat: 7.17012, lng: 31.40034, accuracy: 18.4 });
      expect(res.status).toBe(201);
      expect(res.body.report).toMatchObject({ locationSource: 'gps', locationAccuracyM: 18 });
      expect(Number(res.body.report.lat)).toBeCloseTo(7.17012, 5);
      expect(Number(res.body.report.lng)).toBeCloseTo(31.40034, 5);
    });

    test.each([
      ['no position', {}],
      ['outside South Sudan', { lat: -1.95, lng: 30.06, accuracy: 10 }],
      ['far too loose', { lat: 7.17, lng: 31.4, accuracy: 40000 }],
      ['only half a position', { lat: 7.17 }],
      ['not a number', { lat: 'x', lng: 'y' }],
    ])('%s still saves the report, at the payam', async (_name, gps) => {
      const res = await send(gps);
      expect(res.status).toBe(201);
      expect(res.body.report).toMatchObject({ locationSource: 'payam', locationAccuracyM: null });
      expect(Math.abs(Number(res.body.report.lat) - 7.1805)).toBeLessThan(0.02);
    });
  });

  test('a typed web report gets a number, a receipt with a code and a queued T1 SMS', async () => {
    const res = await request(app)
      .post('/api/reports')
      .set(bearer(rep.token))
      .field('payam', 'Kongor')
      .field('placeText', 'Near the market')
      .field('severity', 'Severe')
      .field('description', 'Water has entered homes near the market');
    expect(res.status).toBe(201);
    const r = res.body.report;
    expect(r.id).toMatch(/^GA-\d+$/);
    expect(r).toMatchObject({
      status: 'Awaiting',
      channel: 'web',
      county: 'Twic East',
      payam: 'Kongor',
      severity: 'Severe',
    });
    expect(r.code).toMatch(
      /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/
    );
    expect(res.body.smsBody).toBe(
      `Gel Abor: Report ${r.id} received by Twic East County. Code ${r.code}. Keep it to check your report. A receipt is not a promise of aid.`
    );

    const receipt = await request(app).get(`/api/receipts/${r.id}`).set(bearer(rep.token));
    expect(receipt.status).toBe(200);
    expect(receipt.body.receipt).toMatchObject({
      code: r.code,
      statusCommand: `STATUS ${r.id}`,
      aidStatement: 'A receipt is not a promise of aid.',
    });

    const sms = await smsFor(r.id);
    expect(sms).toHaveLength(1);
    expect(sms[0]).toMatchObject({ template: 'T1', gateway_status: 'queued' });

    const history = await request(app).get(`/api/reports/${r.id}/history`).set(bearer(rep.token));
    expect(history.body.history).toEqual([
      expect.objectContaining({ from: null, to: 'Awaiting', actor: 'System' }),
    ]);
  });

  test('validation: content and severity are required (TC12)', async () => {
    const empty = await request(app)
      .post('/api/reports')
      .set(bearer(rep.token))
      .field('severity', 'High');
    expect(empty.status).toBe(422);
    expect(empty.body.message).toBe('Record a voice note or type a few words first.');
    const noSev = await request(app)
      .post('/api/reports')
      .set(bearer(rep.token))
      .field('description', 'water');
    expect(noSev.status).toBe(422);
    expect(noSev.body.message).toBe('Choose how serious it is.');
    const badPayam = await request(app)
      .post('/api/reports')
      .set(bearer(rep.token))
      .field('severity', 'High')
      .field('payam', 'Makuach')
      .field('description', 'water');
    expect(badPayam.status).toBe(422);
  });

  test('a voice note upload is stored and served through an expiring link', async () => {
    const audio = Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYEC', 'base64');
    const res = await request(app)
      .post('/api/reports')
      .set(bearer(rep.token))
      .field('payam', 'Lith')
      .field('severity', 'Moderate')
      .field('audioSeconds', '12')
      .attach('audio', audio, { filename: 'note.webm', contentType: 'audio/webm' });
    expect(res.status).toBe(201);
    expect(res.body.report).toMatchObject({ hasAudio: true, audioSeconds: 12 });
    const link = await request(app)
      .get(`/api/reports/${res.body.report.id}/media/audio`)
      .set(bearer(county));
    expect(link.status).toBe(200);
    const file = await request(app).get(link.body.url);
    expect(file.status).toBe(200);
    expect(Buffer.compare(file.body, audio)).toBe(0);
    const forged = await request(app).get(link.body.url.replace(/token=.*/, 'token=abc'));
    expect(forged.status).toBe(403);
  });

  test('the same device reference creates one report only (offline resend)', async () => {
    const deviceRef = crypto.randomUUID();
    const send = () =>
      request(app)
        .post('/api/reports')
        .set(bearer(rep.token))
        .field('severity', 'Low')
        .field('description', 'Saved offline, sent twice')
        .field('deviceRef', deviceRef);
    const first = await send();
    const second = await send();
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.duplicate).toBe(true);
    expect(second.body.report.id).toBe(first.body.report.id);
  });

  test('verify -> help sent -> resolved, each stored with an SMS (TC19)', async () => {
    const r = await createTextReport(app, rep.token);
    const v = await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Verified', from: 'Awaiting' });
    expect(v.status).toBe(200);
    expect(v.body.report.status).toBe('Verified');
    expect(v.body.actions).toEqual(['Help sent', 'Resolved']);
    await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Help sent' })
      .expect(200);
    await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Resolved' })
      .expect(200);

    const sms = await smsFor(r.id);
    expect(sms.map((m) => m.template)).toEqual(['T1', 'T2', 'T4', 'T5']);
    expect(sms[1].body).toContain('was verified by the county');
    const h = await request(app).get(`/api/reports/${r.id}`).set(bearer(rep.token));
    expect(h.body.history.map((x) => x.to)).toEqual([
      'Awaiting',
      'Verified',
      'Help sent',
      'Resolved',
    ]);
    expect(h.body.history[1].actor).toBe('Akol M.');
    expect(h.body.actions).toEqual([]);
  });

  test('invalid transitions are refused and send no SMS (TC21)', async () => {
    const r = await createTextReport(app, rep.token);
    const skip = await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Help sent' });
    expect(skip.status).toBe(422);
    expect(skip.body.error).toBe('invalid_transition');
    expect((await smsFor(r.id)).map((m) => m.template)).toEqual(['T1']);
  });

  test('rejection needs a reason, then sends T3 with the helpline (TC20)', async () => {
    const r = await createTextReport(app, rep.token);
    const noReason = await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Rejected' });
    expect(noReason.status).toBe(422);
    const ok = await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Rejected', reason: 'duplicate' });
    expect(ok.status).toBe(200);
    const sms = await smsFor(r.id);
    expect(sms[1].template).toBe('T3');
    expect(sms[1].body).toContain('could not be verified');
    const again = await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Verified' });
    expect(again.status).toBe(422);
    expect(again.body.error).toBe('final_status');
  });

  test('Verified to Resolved needs a note', async () => {
    const r = await createTextReport(app, rep.token);
    await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Verified' })
      .expect(200);
    expect(
      (
        await request(app)
          .post(`/api/reports/${r.id}/status`)
          .set(bearer(county))
          .send({ to: 'Resolved' })
      ).status
    ).toBe(422);
    await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Resolved', note: 'Water went down overnight' })
      .expect(200);
  });

  test('a stale status from a second officer is refused with 409', async () => {
    const r = await createTextReport(app, rep.token);
    await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county))
      .send({ to: 'Verified', from: 'Awaiting' })
      .expect(200);
    const late = await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(county2))
      .send({ to: 'Rejected', from: 'Awaiting', reason: 'duplicate' });
    expect(late.status).toBe(409);
  });

  test('separation of duty: an officer cannot verify a report they submitted (TC22)', async () => {
    const res = await request(app)
      .post('/api/reports')
      .set(bearer(county))
      .field('severity', 'High')
      .field('description', 'Reported for a family without a phone');
    expect(res.status).toBe(201);
    expect(res.body.report.onBehalf).toBe(true);
    const own = await request(app)
      .post(`/api/reports/${res.body.report.id}/status`)
      .set(bearer(county))
      .send({ to: 'Verified' });
    expect(own.status).toBe(403);
    expect(own.body.error).toBe('separation_of_duty');
    await request(app)
      .post(`/api/reports/${res.body.report.id}/status`)
      .set(bearer(county2))
      .send({ to: 'Verified' })
      .expect(200);
  });

  test('state fallback: refused for a live county, allowed and audited for a test county (TC24)', async () => {
    const r = await createTextReport(app, rep.token);
    const live = await request(app)
      .post(`/api/reports/${r.id}/status`)
      .set(bearer(state))
      .send({ to: 'Verified' });
    expect(live.status).toBe(403);
    const test = await request(app)
      .post('/api/reports/GA-2210/status')
      .set(bearer(state))
      .send({ to: 'Verified' });
    expect(test.status).toBe(200);
    const { rows } = await query(
      `SELECT detail FROM audit_log WHERE action = 'fallback_status_change' AND target_id = 'GA-2210'`
    );
    expect(rows[0].detail).toMatchObject({ from: 'Awaiting', to: 'Verified', county: 'Bor South' });
  });

  test('more than 10 reports an hour from one number are held without SMS', async () => {
    const r2 = await newReporter(app, '72');
    let last;
    for (let i = 0; i < 11; i += 1)
      last = await createTextReport(app, r2.token, { description: `report ${i}` });
    expect(last.heldForReview).toBe(true);
    expect(await smsFor(last.id)).toHaveLength(0);
  });
});
