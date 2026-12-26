/* Stats, map and trends for the county and state dashboards (scope applied on the server). */
const express = require('express');
const { z } = require('zod');
const config = require('../config');
const { query } = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { scopeCondition } = require('../services/reportService');

const VERIFY_MINUTES = `
  SELECT r.id, r.county_id, EXTRACT(EPOCH FROM (min(sc.changed_at) - r.created_at)) / 60 AS minutes
    FROM reports r JOIN status_changes sc ON sc.report_id = r.id AND sc.to_status = 'Verified'
   GROUP BY r.id`;

// What counts as current flooding on the state map: the last 24 hours, without rejected reports.
const FLOOD_24H = `r.created_at > now() - interval '24 hours' AND r.status <> 'Rejected'`;
const SEVERITY_RANK = `CASE r.severity WHEN 'Severe' THEN 0 WHEN 'High' THEN 1 WHEN 'Moderate' THEN 2 WHEN 'Low' THEN 3 ELSE 4 END`;

function createRouter() {
  const router = express.Router();
  // Guard each route, not the whole router: this router is mounted on /api, so router.use would
  // also block later routers (for example GET /api/sms/mine for reporters).
  const staff = [requireAuth, requireRole('county_authority', 'state_admin')];

  router.get('/stats', ...staff, async (req, res) => {
    const params = [];
    const scope = scopeCondition(req.user, params);
    const today = await query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE r.channel = 'voice' OR r.audio_key IS NOT NULL)::int AS voice,
              count(*) FILTER (WHERE r.status = 'Rejected')::int AS rejected
         FROM reports r WHERE ${scope} AND r.created_at > now() - interval '24 hours'`,
      params
    );
    const awaiting = await query(
      `SELECT count(*)::int AS n, min(r.created_at) AS oldest,
              count(*) FILTER (WHERE r.created_at < now() - interval '1 hour')::int AS over_hour
         FROM reports r WHERE ${scope} AND r.status = 'Awaiting'`,
      params
    );
    const decided = await query(
      `SELECT count(*) FILTER (WHERE sc.to_status = 'Verified')::int AS verified,
              count(*) FILTER (WHERE sc.to_status = 'Rejected')::int AS rejected
         FROM status_changes sc JOIN reports r ON r.id = sc.report_id
        WHERE ${scope} AND sc.changed_at > now() - interval '24 hours'`,
      params
    );
    const med = await query(
      `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY v.minutes) AS median
         FROM (${VERIFY_MINUTES}) v JOIN reports r ON r.id = v.id
        WHERE ${scope} AND r.created_at > now() - interval '30 days'`,
      params
    );
    const t = today.rows[0];
    const body = {
      today: { total: t.total, voice: t.voice, text: t.total - t.voice },
      awaiting: {
        count: awaiting.rows[0].n,
        oldestAt: awaiting.rows[0].oldest,
        overOneHour: awaiting.rows[0].over_hour,
      },
      decidedToday: decided.rows[0],
      medianMinutesToVerify: med.rows[0].median == null ? null : Math.round(med.rows[0].median),
      targetMinutes: 60,
    };

    if (req.user.role === 'state_admin') {
      const counties = await query(
        `SELECT c.id, c.name, c.status,
                count(r.id) FILTER (WHERE r.created_at > now() - interval '24 hours')::int AS today,
                count(r.id) FILTER (WHERE r.status = 'Awaiting')::int AS awaiting,
                min(r.created_at) FILTER (WHERE r.status = 'Awaiting') AS oldest,
                count(r.id) FILTER (WHERE ${FLOOD_24H})::int AS flood_reports,
                (array_agg(r.severity ORDER BY ${SEVERITY_RANK}) FILTER (WHERE ${FLOOD_24H}))[1] AS worst,
                (SELECT round(percentile_cont(0.5) WITHIN GROUP (ORDER BY v.minutes)::numeric)
                   FROM (${VERIFY_MINUTES}) v WHERE v.county_id = c.id) AS median
           FROM counties c LEFT JOIN reports r ON r.county_id = c.id
          GROUP BY c.id ORDER BY (c.status = 'live') DESC, count(r.id) DESC, c.name`
      );
      body.counties = counties.rows.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        reportsToday: c.today,
        awaiting: c.awaiting,
        oldestAwaitingAt: c.oldest,
        floodReports: c.flood_reports,
        worst: c.worst,
        medianMinutesToVerify: c.median == null ? null : Number(c.median),
      }));
      body.countiesReporting = body.counties.filter((c) => c.reportsToday > 0).length;
      body.countiesTotal = body.counties.length;
      body.liveCounties = body.counties.filter((c) => c.status === 'live').map((c) => c.name);
    }
    res.json(body);
  });

  router.get(
    '/map',
    ...staff,
    validate(
      z.object({
        range: z.enum(['24h', '7d', '30d']).default('24h'),
        includeRejected: z.enum(['true', 'false']).default('false'),
        countyId: z.coerce.number().int().positive().optional(),
      }),
      'query'
    ),
    async (req, res) => {
      const f = req.validQuery;
      const params = [];
      const where = [scopeCondition(req.user, params), 'r.lat IS NOT NULL'];
      const hours = { '24h': 24, '7d': 168, '30d': 720 }[f.range];
      where.push(`r.created_at > now() - interval '${hours} hours'`);
      if (f.includeRejected !== 'true') where.push(`r.status <> 'Rejected'`);
      if (f.countyId && req.user.role === 'state_admin') {
        params.push(f.countyId);
        where.push(`r.county_id = $${params.length}`);
      }
      const { rows } = await query(
        `SELECT r.id, r.lat, r.lng, r.severity, r.status, r.payam, r.place_text, r.channel, r.created_at, r.location_source, c.name AS county
           FROM reports r JOIN counties c ON c.id = r.county_id
          WHERE ${where.join(' AND ')} ORDER BY r.created_at DESC`,
        params
      );
      let center = [7.6, 31.6];
      let zoom = 7;
      const countyId = req.user.role === 'county_authority' ? req.user.county_id : f.countyId;
      const payamsWithReports = new Set(rows.map((r) => r.payam));
      let payams = [];
      if (countyId) {
        const c = (
          await query(
            'SELECT centre_lat, centre_lng, payams, payam_points FROM counties WHERE id = $1',
            [countyId]
          )
        ).rows[0];
        if (c && c.centre_lat != null) {
          center = [c.centre_lat, c.centre_lng];
          zoom = 9;
        }
        const points = (c && c.payam_points) || {};
        payams = ((c && c.payams) || [])
          .filter((name) => points[name])
          .map((name) => ({
            name,
            lat: points[name][0],
            lng: points[name][1],
            hasReports: payamsWithReports.has(name),
          }));
      }
      res.json({
        type: 'FeatureCollection',
        center,
        zoom,
        payams,
        features: rows.map((r) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [r.lng, r.lat] },
          properties: {
            id: r.id,
            severity: r.severity,
            status: r.status,
            place: r.place_text || r.payam,
            county: r.county,
            channel: r.channel,
            locationSource: r.location_source,
            createdAt: r.created_at,
          },
        })),
      });
    }
  );

  router.get(
    '/trends',
    ...staff,
    validate(z.object({ days: z.coerce.number().int().min(1).max(90).default(7) }), 'query'),
    async (req, res) => {
      const params = [config.timezone, req.validQuery.days];
      const scope = scopeCondition(req.user, params);
      const { rows } = await query(
        `WITH days AS (
           SELECT generate_series((now() AT TIME ZONE $1)::date - ($2::int - 1), (now() AT TIME ZONE $1)::date, interval '1 day')::date AS day
         )
         SELECT d.day,
                count(r.id) FILTER (WHERE r.severity = 'Severe')::int AS severe,
                count(r.id) FILTER (WHERE r.severity = 'High')::int AS high,
                count(r.id) FILTER (WHERE r.severity = 'Moderate')::int AS moderate,
                count(r.id) FILTER (WHERE r.severity = 'Low')::int AS low,
                count(r.id) FILTER (WHERE r.severity = 'not_given')::int AS not_given,
                count(r.id) FILTER (WHERE r.channel = 'voice')::int AS voice,
                count(r.id) FILTER (WHERE r.channel = 'sms')::int AS sms,
                count(r.id) FILTER (WHERE r.channel = 'ussd')::int AS ussd,
                count(r.id) FILTER (WHERE r.channel = 'web' AND r.audio_key IS NOT NULL)::int AS web_voice,
                count(r.id) FILTER (WHERE r.channel = 'web' AND r.audio_key IS NULL)::int AS web_text,
                count(r.id)::int AS total
           FROM days d
           LEFT JOIN reports r ON (r.created_at AT TIME ZONE $1)::date = d.day AND ${scope}
          GROUP BY d.day ORDER BY d.day`,
        params
      );
      res.json({
        timezone: config.timezone,
        days: rows.map((r) => ({
          date:
            r.day instanceof Date ? r.day.toISOString().slice(0, 10) : String(r.day).slice(0, 10),
          bySeverity: {
            Severe: r.severe,
            High: r.high,
            Moderate: r.moderate,
            Low: r.low,
            not_given: r.not_given,
          },
          byChannel: {
            voice: r.voice,
            sms: r.sms,
            ussd: r.ussd,
            webVoice: r.web_voice,
            webText: r.web_text,
          },
          total: r.total,
        })),
      });
    }
  );

  return router;
}

module.exports = { createRouter };
