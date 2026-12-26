/* State-only system routes: health, audit log, SMS retry. Plus reporter SMS history and CSV export. */
const express = require('express');
const { z } = require('zod');
const config = require('../config');
const { query } = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { getAdapter } = require('../sms');
const { audit, systemEvent } = require('../services/audit');
const { displayName, maskPhone } = require('../lib/phone');
const { scopeCondition, REPORT_SELECT, toReportDto } = require('../services/reportService');
const smsWorker = require('../services/smsWorker');

const startedAt = Date.now();

function healthRouter() {
  const router = express.Router();

  // Public liveness check for load balancers and the Docker health check.
  router.get('/live', (req, res) => res.json({ ok: true }));

  router.get('/', requireAuth, requireRole('state_admin'), async (req, res) => {
    const services = [];
    const t0 = process.hrtime.bigint();
    let dbOk = true;
    let dbMs = null;
    try {
      const d0 = process.hrtime.bigint();
      await query('SELECT 1');
      dbMs = Number(process.hrtime.bigint() - d0) / 1e6;
    } catch {
      dbOk = false;
    }
    services.push({
      key: 'database',
      name: 'Database',
      status: dbOk ? 'Healthy' : 'Degraded',
      note: dbOk ? `Query answered in ${dbMs.toFixed(1)} ms` : 'Database did not answer',
    });

    let queue = { stuck: 0, waiting: 0, held: 0 };
    let sms = { retrying: 0, undeliverable: 0, delivered: 0, queued: 0 };
    if (dbOk) {
      const q = await query(
        `SELECT count(*) FILTER (WHERE gateway_status = 'queued' AND next_attempt_at < now() - interval '5 minutes')::int AS stuck,
                count(*) FILTER (WHERE gateway_status = 'queued')::int AS waiting,
                count(*) FILTER (WHERE gateway_status = 'failed')::int AS retrying,
                count(*) FILTER (WHERE gateway_status = 'undeliverable' AND queued_at > now() - interval '24 hours')::int AS undeliverable,
                count(*) FILTER (WHERE gateway_status = 'delivered' AND queued_at > now() - interval '24 hours')::int AS delivered
           FROM sms_messages WHERE direction = 'out'`
      );
      const held = await query(
        `SELECT count(*)::int AS n FROM reports WHERE held_for_review AND status = 'Awaiting'`
      );
      queue = { stuck: q.rows[0].stuck, waiting: q.rows[0].waiting, held: held.rows[0].n };
      sms = { ...q.rows[0] };
    }
    const apiMs = Number(process.hrtime.bigint() - t0) / 1e6;
    services.push({
      key: 'api',
      name: 'API',
      status: 'Healthy',
      note: `Response ${Math.round(apiMs)} ms, up ${Math.round((Date.now() - startedAt) / 60000)} min`,
    });
    services.push({
      key: 'queue',
      name: 'Report queue',
      status: queue.stuck ? 'Degraded' : 'Healthy',
      note: `${queue.stuck} jobs stuck, ${queue.waiting} waiting${queue.held ? `, ${queue.held} reports held for review` : ''}`,
    });
    const live = getAdapter().name === 'africastalking';
    const gatewayName = live ? "SMS gateway (Africa's Talking)" : 'SMS gateway (simulator)';
    const degraded = sms.retrying > 0 || sms.undeliverable > 0;
    services.push({
      key: 'gateway',
      name: gatewayName,
      status: degraded ? 'Degraded' : live ? 'Healthy' : 'Not connected',
      note: degraded
        ? `${sms.retrying} messages retrying, ${sms.undeliverable} undeliverable in 24 h`
        : live
          ? `All messages delivered (${sms.delivered} in 24 h)`
          : 'Test simulator: messages are logged, not sent to phones',
    });

    // The gateway has no "is the line up" check, so voice is judged by the calls that reach us.
    let calls = { total: 0, reported: 0 };
    if (dbOk) {
      calls = (
        await query(
          `SELECT count(*)::int AS total, count(report_id)::int AS reported
             FROM voice_sessions WHERE updated_at > now() - interval '24 hours'`
        )
      ).rows[0];
    }
    services.push({
      key: 'voice',
      name: 'Voice line',
      status: !live ? 'Not connected' : calls.total ? 'Healthy' : 'Not confirmed',
      note: !live
        ? 'No voice provider is set up, so calls cannot come in'
        : calls.total
          ? `${calls.total} calls in 24 h, ${calls.reported} became reports`
          : 'No calls in 24 h. Make a test call to confirm the line works',
    });
    const events = dbOk
      ? (
          await query(
            'SELECT id, service, level, message, created_at FROM system_events ORDER BY created_at DESC LIMIT 20'
          )
        ).rows
      : [];
    res.json({
      checkedAt: new Date(),
      services,
      sms,
      events,
      provider: getAdapter().name,
      refreshSeconds: 30,
    });
  });

  return router;
}

function adminRouter() {
  const router = express.Router();
  router.use(requireAuth);

  router.get(
    '/audit',
    requireRole('state_admin'),
    validate(
      z.object({
        action: z.string().max(30).optional(),
        limit: z.coerce.number().int().min(1).max(500).default(100),
      }),
      'query'
    ),
    async (req, res) => {
      const params = [req.validQuery.limit];
      let where = 'TRUE';
      if (req.validQuery.action) {
        params.push(req.validQuery.action);
        where = 'a.action = $2';
      }
      const { rows } = await query(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.detail, a.created_at, u.name, ro.name AS role
           FROM audit_log a JOIN users u ON u.id = a.user_id JOIN roles ro ON ro.id = u.role_id
          WHERE ${where} ORDER BY a.created_at DESC LIMIT $1`,
        params
      );
      res.json({
        entries: rows.map((r) => ({
          id: r.id,
          action: r.action,
          targetType: r.target_type,
          targetId: r.target_id,
          detail: r.detail,
          at: r.created_at,
          user: displayName(r.name),
          role: r.role,
        })),
      });
    }
  );

  router.post('/sms/retry', requireRole('state_admin'), async (req, res) => {
    const { rowCount } = await query(
      `UPDATE sms_messages
          SET gateway_status = 'queued', next_attempt_at = now(), max_attempts = GREATEST(max_attempts, attempts + 1)
        WHERE direction = 'out' AND gateway_status IN ('failed', 'undeliverable') AND queued_at > now() - interval '24 hours'`
    );
    await audit(null, {
      userId: req.user.id,
      action: 'sms_retry',
      targetType: 'sms',
      targetId: 'failed',
      detail: { count: rowCount },
    });
    await systemEvent(
      'SMS gateway',
      `${rowCount} failed messages requeued by the state administrator`
    );
    let result = null;
    if (config.isTest || req.query.now === 'true') result = await smsWorker.processQueue();
    else smsWorker.kick();
    res.json({ requeued: rowCount, result });
  });

  router.get('/sms/mine', async (req, res) => {
    const { rows } = await query(
      `SELECT id, report_id, template, body, gateway_status, queued_at, sent_at, delivered_at
         FROM sms_messages WHERE user_id = $1 AND direction = 'out' AND template IS DISTINCT FROM 'T8'
        ORDER BY queued_at DESC LIMIT 100`,
      [req.user.id]
    );
    res.json({
      messages: rows.map((m) => ({
        id: m.id,
        reportId: m.report_id,
        template: m.template,
        body: m.body,
        status: m.gateway_status,
        at: m.sent_at || m.queued_at,
      })),
    });
  });

  // Inbound messages that could not be read, kept for county review (FR22).
  router.get('/sms/review', requireRole('county_authority', 'state_admin'), async (req, res) => {
    const params = [];
    let where = `m.direction = 'in' AND m.gateway_status = 'needs_review'`;
    if (req.user.role === 'county_authority') {
      params.push(req.user.county_id);
      where += ' AND u.county_id = $1';
    }
    const { rows } = await query(
      `SELECT m.id, m.body, m.queued_at, m.phone_last3, u.name
         FROM sms_messages m LEFT JOIN users u ON u.id = m.user_id
        WHERE ${where} ORDER BY m.queued_at DESC LIMIT 50`,
      params
    );
    res.json({
      messages: rows.map((m) => ({
        id: m.id,
        body: m.body,
        at: m.queued_at,
        from: displayName(m.name, m.phone_last3),
        phone: maskPhone(m.phone_last3),
      })),
    });
  });

  router.get(
    '/exports/reports.csv',
    requireRole('county_authority', 'state_admin'),
    async (req, res) => {
      const params = [];
      const where = scopeCondition(req.user, params);
      const { rows } = await query(
        `${REPORT_SELECT} WHERE ${where} ORDER BY r.created_at DESC`,
        params
      );
      const cols = [
        'id',
        'county',
        'payam',
        'placeText',
        'severity',
        'channel',
        'status',
        'createdAt',
        'decidedAt',
        'description',
      ];
      const esc = (v) => {
        if (v == null) return '';
        const s = v instanceof Date ? v.toISOString() : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [cols.join(',')];
      for (const row of rows) {
        const d = toReportDto(row, req.user);
        lines.push(cols.map((c) => esc(d[c])).join(','));
      }
      await audit(null, {
        userId: req.user.id,
        action: 'export',
        targetType: 'reports',
        targetId: 'csv',
        detail: { rows: rows.length },
      });
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', 'attachment; filename="gel-abor-reports.csv"');
      res.send(`${lines.join('\n')}\n`);
    }
  );

  router.get('/counties', async (req, res) => {
    const { rows } = await query(
      'SELECT id, name, payams, status, centre_lat, centre_lng FROM counties ORDER BY name'
    );
    res.json({ counties: rows });
  });

  return router;
}

module.exports = { healthRouter, adminRouter };
