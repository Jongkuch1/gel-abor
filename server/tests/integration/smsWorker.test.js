const request = require('supertest');
const { createApp } = require('../../src/app');
const { closePool, query } = require('../../src/db/pool');
const { processQueue } = require('../../src/services/smsWorker');
const { enqueueSms } = require('../../src/services/smsQueue');
const { ConsoleSmsAdapter } = require('../../src/sms/consoleAdapter');
const { setAdapter } = require('../../src/sms');
const { describeDb, PHONES, login, bearer } = require('../helpers');

describeDb('SMS queue and retry worker (NFR4, TC27)', () => {
  const app = createApp();
  const adapter = new ConsoleSmsAdapter({ quiet: true });
  let state;

  beforeAll(async () => {
    setAdapter(adapter);
    state = await login(app, PHONES.state);
    // Start from a clean queue so earlier tests do not interfere.
    await query(
      `UPDATE sms_messages SET gateway_status = 'delivered', next_attempt_at = NULL WHERE direction = 'out' AND gateway_status IN ('queued', 'failed')`
    );
  });
  afterAll(closePool);

  const due = (id) => query(`UPDATE sms_messages SET next_attempt_at = now() WHERE id = $1`, [id]);
  const get = async (id) => (await query('SELECT * FROM sms_messages WHERE id = $1', [id])).rows[0];

  test('a queued message is sent and marked delivered', async () => {
    const m = await enqueueSms({ query }, { phone: '+211920000001', template: 'T7' });
    const result = await processQueue({ adapter });
    expect(result.sent).toBeGreaterThanOrEqual(1);
    const row = await get(m.id);
    expect(row).toMatchObject({ gateway_status: 'delivered', attempts: 1 });
    expect(adapter.outbox.pop().message).toBe(row.body);
  });

  test('failures follow 2 min, 10 min, 1 h, 6 h, 24 h, then undeliverable; health shows Degraded', async () => {
    adapter.setAlwaysFail(true);
    const m = await enqueueSms(
      { query },
      { phone: '+211920000001', template: 'T2', values: { reportId: 'GA-1', code: 'AAAAAAAA' } }
    );
    const offsets = [];
    for (let i = 1; i <= 6; i += 1) {
      await processQueue({ adapter });
      const row = await get(m.id);
      expect(row.attempts).toBe(i);
      if (i < 6) {
        expect(row.gateway_status).toBe('failed');
        offsets.push(
          Math.round((new Date(row.next_attempt_at) - new Date(row.first_attempt_at)) / 60000)
        );
        await due(m.id);
      } else {
        expect(row.gateway_status).toBe('undeliverable');
        expect(row.next_attempt_at).toBeNull();
      }
    }
    expect(offsets).toEqual([2, 10, 60, 360, 1440]);

    const health = await request(app).get('/api/health').set(bearer(state));
    const gw = health.body.services.find((s) => s.key === 'gateway');
    expect(gw.status).toBe('Degraded');
    expect(health.body.events[0].message).toMatch(/undeliverable after 6 attempts/);
  });

  test('state retry requeues failed messages and never resends delivered ones (US-S5)', async () => {
    adapter.setAlwaysFail(false);
    const before = adapter.outbox.length;
    const res = await request(app).post('/api/sms/retry').set(bearer(state));
    expect(res.status).toBe(200);
    expect(res.body.requeued).toBeGreaterThanOrEqual(1);
    expect(res.body.result.sent).toBe(res.body.requeued);
    expect(adapter.outbox.length - before).toBe(res.body.requeued);
    const again = await request(app).post('/api/sms/retry').set(bearer(state));
    expect(again.body.requeued).toBe(0);
    const health = await request(app).get('/api/health').set(bearer(state));
    // Nothing left failing, but the simulator never counts as a working gateway.
    expect(health.body.services.find((s) => s.key === 'gateway').status).toBe('Not connected');
  });

  test('T8 one-time codes are never retried', async () => {
    adapter.failNext(1);
    const m = await enqueueSms(
      { query },
      { phone: '+211920000001', template: 'T8', values: { otp: '123456' } }
    );
    await processQueue({ adapter });
    expect((await get(m.id)).gateway_status).toBe('undeliverable');
  });
});
