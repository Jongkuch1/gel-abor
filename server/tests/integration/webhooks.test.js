const request = require('supertest');
const { createApp } = require('../../src/app');
const { closePool, query } = require('../../src/db/pool');
const { hashPhone } = require('../../src/lib/phone');
const { describeDb, secret } = require('../helpers');

const reportsFrom = async (phone) =>
  (
    await query(
      `SELECT r.* FROM reports r JOIN users u ON u.id = r.reporter_id WHERE u.phone_hash = $1 ORDER BY r.created_at`,
      [hashPhone(phone)]
    )
  ).rows;
const outbound = async (phone) =>
  (
    await query(
      `SELECT m.template, m.body FROM sms_messages m JOIN users u ON u.id = m.user_id
        WHERE u.phone_hash = $1 AND m.direction = 'out' ORDER BY m.id`,
      [hashPhone(phone)]
    )
  ).rows;

describeDb('gateway webhooks (integration)', () => {
  const app = createApp();
  afterAll(closePool);

  describe('inbound SMS', () => {
    const phone = '+211955000001';
    const sms = (id, text, from = phone) =>
      request(app)
        .post(`/api/webhooks/sms?${secret}`)
        .type('form')
        .send({ id, from, to: '8080', text, date: '2026-12-13 10:00:00' });

    test('webhooks without the shared secret are refused', async () => {
      const res = await request(app)
        .post('/api/webhooks/sms')
        .type('form')
        .send({ id: 'x', from: phone, text: 'FLOOD Kongor 3' });
      expect(res.status).toBe(401);
    });

    test('"REPORT <place> <severity> <text>" creates a report and queues T1 (TC05)', async () => {
      const res = await sms('ATXid_1', 'REPORT Kongor 3 water near homes by the school');
      expect(res.status).toBe(200);
      const reports = await reportsFrom(phone);
      expect(reports).toHaveLength(1);
      expect(reports[0]).toMatchObject({
        channel: 'sms',
        payam: 'Kongor',
        severity: 'High',
        status: 'Awaiting',
      });
      expect(reports[0].description_text).toBe('water near homes by the school');
      const out = await outbound(phone);
      expect(out[0].template).toBe('T1');
      expect(out[0].body).toContain(`Report ${reports[0].id} received by Twic East County`);
    });

    test('a repeated delivery of the same message creates nothing (TC08)', async () => {
      const res = await sms('ATXid_1', 'REPORT Kongor 3 water near homes by the school');
      expect(res.text).toBe('Duplicate ignored');
      expect(await reportsFrom(phone)).toHaveLength(1);
    });

    test('FLOOD with a payam prefix and a severity word (TC06)', async () => {
      await sms('ATXid_2', 'flood pak severe homes flooded');
      const reports = await reportsFrom(phone);
      expect(reports[1]).toMatchObject({ payam: 'Pakeer', severity: 'Severe' });
    });

    test('STATUS GA-number replies with T6; another phone gets "not found"', async () => {
      const [first] = await reportsFrom(phone);
      await sms('ATXid_3', `STATUS ${first.id}`);
      const out = await outbound(phone);
      expect(out[out.length - 1].template).toBe('T6');
      expect(out[out.length - 1].body).toMatch(
        new RegExp(`Report ${first.id} is awaiting verification since`)
      );

      const other = '+211955000002';
      await sms('ATXid_4', `STATUS ${first.id}`, other);
      const o = await outbound(other);
      expect(o[0].body).toBe(
        'Gel Abor: We have no report with that number or code from this phone.'
      );
    });

    test('an unreadable message is kept for review and answered with T7 (TC07)', async () => {
      await sms('ATXid_5', 'water is coming');
      const kept = await query(
        `SELECT gateway_status FROM sms_messages WHERE gateway_message_id = 'ATXid_5'`
      );
      expect(kept.rows[0].gateway_status).toBe('needs_review');
      const out = await outbound(phone);
      expect(out[out.length - 1].template).toBe('T7');
    });
  });

  describe('USSD', () => {
    const phone = '+211955000010';
    const step = (sessionId, text) =>
      request(app)
        .post(`/api/webhooks/ussd?${secret}`)
        .type('form')
        .send({ sessionId, serviceCode: '*384*123#', phoneNumber: phone, text });

    test('full menu creates one report (TC09)', async () => {
      expect((await step('S1', '')).text).toMatch(/^CON Gel Abor flood report\./);
      expect((await step('S1', '1')).text).toContain('CON Where is the flooding?');
      expect((await step('S1', '1*5*2*near the school')).text).toBe(
        'CON Send report?\nPakeer, Moderate, near the school\n1 Send\n2 Cancel'
      );
      const done = await step('S1', '1*5*2*near the school*1');
      expect(done.text).toMatch(
        /^END Report GA-\d+ sent to Twic East County\. Your code will come by SMS\. This is not a promise of aid\.$/
      );
      const replay = await step('S1', '1*5*2*near the school*1');
      expect(replay.text).toBe(done.text);
      const reports = await reportsFrom(phone);
      expect(reports).toHaveLength(1);
      expect(reports[0]).toMatchObject({
        channel: 'ussd',
        payam: 'Pakeer',
        severity: 'Moderate',
        place_text: 'near the school',
      });
      expect((await outbound(phone))[0].template).toBe('T1');
    });

    test('cancel saves nothing (TC10)', async () => {
      const res = await step('S2', '1*1*1*0*2');
      expect(res.text).toBe('END Report cancelled. Nothing was sent.');
      expect(await reportsFrom(phone)).toHaveLength(1);
    });

    test('check a report by number', async () => {
      const [r] = await reportsFrom(phone);
      const res = await step('S3', `2*${r.id}`);
      expect(res.text).toMatch(new RegExp(`^END ${r.id}: awaiting verification on`));
    });
  });

  describe('voice (IVR)', () => {
    const phone = '+211955000020';
    const call = (sessionId, body = {}, q = '') =>
      request(app)
        .post(`/api/webhooks/voice?${secret}${q}`)
        .type('form')
        .send({ sessionId, callerNumber: phone, isActive: '1', ...body });

    test('greeting, payam, severity, recording, send (TC01, TC04)', async () => {
      const start = await call('V-1');
      expect(start.headers['content-type']).toMatch(/xml/);
      expect(start.text).toContain('<GetDigits');
      expect(start.text).toContain('Welcome to Gel Abor');
      expect((await call('V-1', { dtmfDigits: '1' })).text).toContain(
        'Where is the flooding? Ajuong 1, Kongor 2'
      );
      expect((await call('V-1', { dtmfDigits: '2' })).text).toContain('How serious is it?');
      const rec = await call('V-1', { dtmfDigits: '3' });
      expect(rec.text).toContain('<Record finishOnKey="#" maxLength="120"');
      const after = await call('V-1', { recordingUrl: 'https://example.org/rec/V-1.mp3' });
      expect(after.text).toContain('To send, press 1');
      const sent = await call('V-1', { dtmfDigits: '1' });
      expect(sent.text).toContain('Your report has gone to the Twic East County Authority');
      await call('V-1', { dtmfDigits: '1' });
      await call('V-1', { isActive: '0', durationInSeconds: '45' });

      const reports = await reportsFrom(phone);
      expect(reports).toHaveLength(1);
      expect(reports[0]).toMatchObject({
        channel: 'voice',
        payam: 'Kongor',
        severity: 'High',
        audio_url: 'https://example.org/rec/V-1.mp3',
      });
      expect((await outbound(phone))[0].template).toBe('T1');
    });

    test('no key at the payam menu repeats once, then "not given" (TC03)', async () => {
      await call('V-2');
      await call('V-2', { dtmfDigits: '1' });
      const repeat = await call('V-2', {}, '&noinput=1');
      expect(repeat.text).toContain('Where is the flooding?');
      const next = await call('V-2', {}, '&noinput=1');
      expect(next.text).toContain('How serious is it?');
      const s = await query(`SELECT payam FROM voice_sessions WHERE session_id = 'V-2'`);
      expect(s.rows[0].payam).toBe('not given');
    });

    test('hanging up after recording still creates the report (TC02)', async () => {
      await call('V-3');
      await call('V-3', { dtmfDigits: '1' });
      await call('V-3', { dtmfDigits: '5' });
      await call('V-3', { dtmfDigits: '4' });
      await call('V-3', { isActive: '0', recordingUrl: 'https://example.org/rec/V-3.mp3' });
      const reports = await reportsFrom(phone);
      expect(reports).toHaveLength(2);
      expect(reports[1]).toMatchObject({ payam: 'Pakeer', severity: 'Severe' });
    });

    test('hanging up before recording creates nothing and is logged', async () => {
      await call('V-4');
      await call('V-4', { isActive: '0' });
      expect(await reportsFrom(phone)).toHaveLength(2);
      const s = await query(`SELECT outcome FROM voice_sessions WHERE session_id = 'V-4'`);
      expect(s.rows[0].outcome).toBe('abandoned');
    });
  });

  describe('delivery reports', () => {
    test('a Success report marks the message delivered', async () => {
      const { rows } = await query(
        `INSERT INTO sms_messages (direction, template, phone_encrypted, phone_last3, body, gateway_message_id, gateway_status, attempts, first_attempt_at, sent_at)
         SELECT 'out', 'T7', phone_encrypted, phone_last3, 'x', 'ATX-DLR-1', 'sent', 1, now(), now() FROM users LIMIT 1 RETURNING id`
      );
      await request(app)
        .post(`/api/webhooks/delivery?${secret}`)
        .type('form')
        .send({ id: 'ATX-DLR-1', status: 'Success' })
        .expect(200);
      const m = await query('SELECT gateway_status, delivered_at FROM sms_messages WHERE id = $1', [
        rows[0].id,
      ]);
      expect(m.rows[0].gateway_status).toBe('delivered');
      expect(m.rows[0].delivered_at).not.toBeNull();
    });
  });
});
