const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const config = require('../config');
const { query } = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { HttpError, notFound } = require('../middleware/errors');
const { allowedNext, REJECT_REASONS, STATUSES } = require('../lib/lifecycle');
const { SEVERITIES } = require('../lib/severity');
const { decryptPhone } = require('../lib/phone');
const {
  REPORT_SELECT,
  toReportDto,
  scopeCondition,
  getReportForUser,
  createReport,
  changeStatus,
  getHistory,
} = require('../services/reportService');

const SEVERITY_ORDER = `CASE r.severity WHEN 'Severe' THEN 0 WHEN 'High' THEN 1 WHEN 'Moderate' THEN 2 WHEN 'Low' THEN 3 ELSE 4 END`;

function makeUpload() {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(config.uploadDir, file.fieldname === 'audio' ? 'audio' : 'photos');
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = (
        path.extname(file.originalname || '') || (file.fieldname === 'audio' ? '.webm' : '.jpg')
      )
        .toLowerCase()
        .replace(/[^.a-z0-9]/g, '');
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  });
  return multer({
    storage,
    limits: { fileSize: config.maxAudioMb * 1024 * 1024, files: 2 },
    fileFilter: (req, file, cb) => {
      const ok =
        file.fieldname === 'audio'
          ? /^(audio\/|video\/webm)/.test(file.mimetype)
          : file.fieldname === 'photo' && /^image\//.test(file.mimetype);
      cb(ok ? null : new HttpError(422, 'Unsupported file type.', 'bad_file'), ok);
    },
  }).fields([
    { name: 'audio', maxCount: 1 },
    { name: 'photo', maxCount: 1 },
  ]);
}

// Rough box around South Sudan, and the loosest GPS fix still better than a payam centre.
const inSouthSudan = (lat, lng) => lat >= 3.4 && lat <= 12.3 && lng >= 23.4 && lng <= 36;
const MAX_ACCURACY_M = 5000;

/**
 * GPS position sent with a report, or {} when it is missing or unusable. A bad position never
 * blocks the report: it falls back to the payam.
 */
function gpsFrom({ lat, lng, accuracy }) {
  if (lat == null || lng == null || !inSouthSudan(lat, lng)) return {};
  if (accuracy != null && accuracy > MAX_ACCURACY_M) return {};
  return { lat, lng, accuracy };
}

const createSchema = z.object({
  payam: z.string().trim().max(40).optional(),
  placeText: z.string().trim().max(120).optional(),
  severity: z.enum(SEVERITIES, { errorMap: () => ({ message: 'Choose how serious it is.' }) }),
  description: z.string().trim().max(1000).optional(),
  deviceRef: z.string().uuid().optional(),
  lat: z.coerce.number().optional().catch(undefined),
  lng: z.coerce.number().optional().catch(undefined),
  accuracy: z.coerce.number().min(0).optional().catch(undefined),
  // Same cap as a phone call recording (config.voice.maxSeconds / VOICE_MAX_SECONDS): the web
  // and app recorder enforces it client-side too, but the server never trusts that alone.
  audioSeconds: z.coerce.number().int().min(0).max(config.voice.maxSeconds).optional(),
});

const statusSchema = z.object({
  to: z.enum(STATUSES),
  from: z.enum(STATUSES).optional(),
  reason: z.enum(REJECT_REASONS).optional(),
  note: z.string().trim().max(1000).optional(),
});

const listSchema = z.object({
  status: z.enum(STATUSES).optional(),
  severity: z.enum([...SEVERITIES, 'not_given']).optional(),
  countyId: z.coerce.number().int().positive().optional(),
  channel: z.enum(['voice', 'sms', 'ussd', 'web']).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  q: z.string().trim().max(60).optional(),
  sort: z.enum(['time', 'severity']).default('time'),
  limit: z.coerce.number().int().min(1).max(500).default(200),
  offset: z.coerce.number().int().min(0).default(0),
});

/** What the viewer may do next with this report (the server checks again on submit). */
function actionsFor(row, user) {
  if (user.id === row.reporter_id) return [];
  if (user.role === 'county_authority' && user.county_id === row.county_id)
    return allowedNext(row.status);
  if (user.role === 'state_admin' && row.county_status !== 'live') return allowedNext(row.status);
  return [];
}

function removeUploaded(files) {
  for (const list of Object.values(files || {}))
    for (const f of list) fs.promises.unlink(f.path).catch(() => {});
}

function signMediaToken(reportId, kind) {
  return jwt.sign({ rid: reportId, kind }, config.jwtSecret, { expiresIn: '10m' });
}

function createRouter() {
  const router = express.Router();
  const upload = makeUpload();

  router.use(requireAuth);

  router.post('/', requireRole('reporter', 'county_authority'), upload, async (req, res) => {
    const files = req.files || {};
    try {
      const body = createSchema.parse(req.body || {});
      const audio = files.audio && files.audio[0];
      const photo = files.photo && files.photo[0];
      if (!audio && !(body.description && body.description.length >= 2)) {
        throw new HttpError(
          422,
          'Record a voice note or type a few words first.',
          'content_required'
        );
      }
      if (!req.user.county_id) throw new HttpError(422, 'Your account has no county.', 'no_county');
      const payams = req.user.county_payams || [];
      if (body.payam && body.payam !== 'not given' && !payams.includes(body.payam)) {
        throw new HttpError(422, 'Choose a place from the list.', 'invalid_payam');
      }
      const result = await createReport({
        reporterId: req.user.id,
        reporterPhone: decryptPhone(req.user.phone_encrypted),
        onBehalf: req.user.role === 'county_authority',
        countyId: req.user.county_id,
        payam: body.payam || req.user.home_payam || 'not given',
        placeText: body.placeText,
        severity: body.severity,
        channel: 'web',
        description: body.description,
        audioKey: audio ? path.relative(config.uploadDir, audio.path) : null,
        audioSeconds: audio ? body.audioSeconds || null : null,
        photoKey: photo ? path.relative(config.uploadDir, photo.path) : null,
        deviceRef: body.deviceRef,
        ...gpsFrom(body),
      });
      if (result.duplicate) removeUploaded(files);
      res.status(result.duplicate ? 200 : 201).json({
        report: toReportDto(result.report, req.user),
        duplicate: result.duplicate,
        smsBody: result.smsBody,
        alerted: result.alerted,
      });
    } catch (err) {
      removeUploaded(files);
      throw err;
    }
  });

  router.get('/mine', requireRole('reporter', 'county_authority'), async (req, res) => {
    const { rows } = await query(
      `${REPORT_SELECT} WHERE r.reporter_id = $1 ORDER BY r.created_at DESC`,
      [req.user.id]
    );
    res.json({ reports: rows.map((r) => toReportDto(r, req.user)) });
  });

  router.get(
    '/',
    requireRole('county_authority', 'state_admin'),
    validate(listSchema, 'query'),
    async (req, res) => {
      const f = req.validQuery;
      const params = [];
      const where = [scopeCondition(req.user, params)];
      const add = (sql, v) => {
        params.push(v);
        where.push(sql.replace('?', `$${params.length}`));
      };
      if (f.countyId && req.user.role === 'state_admin') add('r.county_id = ?', f.countyId);
      if (f.severity) add('r.severity = ?', f.severity);
      if (f.channel) add('r.channel = ?', f.channel);
      if (f.from) add('r.created_at >= ?', f.from);
      if (f.to) add('r.created_at <= ?', f.to);
      if (f.q)
        add(
          `(r.id ILIKE ? OR r.place_text ILIKE $${params.length + 1} OR r.payam ILIKE $${params.length + 1})`,
          `%${f.q}%`
        );

      const countRes = await query(
        `SELECT r.status, count(*)::int AS n FROM reports r WHERE ${where.join(' AND ')} GROUP BY r.status`,
        params
      );
      const counts = { All: 0 };
      for (const s of STATUSES) counts[s] = 0;
      for (const row of countRes.rows) {
        counts[row.status] = row.n;
        counts.All += row.n;
      }

      if (f.status) add('r.status = ?', f.status);
      const order =
        f.sort === 'severity' ? `${SEVERITY_ORDER}, r.created_at DESC` : 'r.created_at DESC';
      params.push(f.limit, f.offset);
      const { rows } = await query(
        `${REPORT_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      res.json({ reports: rows.map((r) => toReportDto(r, req.user)), counts });
    }
  );

  router.get('/:id', async (req, res) => {
    const row = await getReportForUser(req.params.id, req.user);
    if (!row) throw notFound('Report not found');
    res.json({
      report: toReportDto(row, req.user),
      history: await getHistory(row.id),
      actions: actionsFor(row, req.user),
    });
  });

  router.get('/:id/history', async (req, res) => {
    const row = await getReportForUser(req.params.id, req.user);
    if (!row) throw notFound('Report not found');
    res.json({ history: await getHistory(row.id) });
  });

  router.post(
    '/:id/status',
    requireRole('county_authority', 'state_admin'),
    validate(statusSchema),
    async (req, res) => {
      const row = await changeStatus(req.params.id, req.user, {
        to: req.body.to,
        expectedFrom: req.body.from,
        reason: req.body.reason,
        note: req.body.note,
      });
      res.json({
        report: toReportDto(row, req.user),
        history: await getHistory(row.id),
        actions: actionsFor(row, req.user),
      });
    }
  );

  // Returns a link to the voice note or photo that expires after ten minutes.
  router.get('/:id/media/:kind', async (req, res) => {
    const kind = req.params.kind;
    if (!['audio', 'photo'].includes(kind)) throw notFound();
    const row = await getReportForUser(req.params.id, req.user);
    if (!row) throw notFound('Report not found');
    const has = kind === 'audio' ? row.audio_key || row.audio_url : row.photo_key;
    if (!has)
      throw notFound(
        kind === 'audio' ? 'This report has no voice note.' : 'This report has no photo.'
      );
    const token = signMediaToken(row.id, kind);
    res.json({
      url: `/api/media/${kind}/${encodeURIComponent(row.id)}?token=${token}`,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
  });

  router.get('/:id/nearby', requireRole('county_authority', 'state_admin'), async (req, res) => {
    const row = await getReportForUser(req.params.id, req.user);
    if (!row) throw notFound('Report not found');
    const { rows } = await query(
      `${REPORT_SELECT}
        WHERE r.county_id = $1 AND r.payam = $2 AND r.id <> $3
          AND r.created_at BETWEEN $4::timestamptz - interval '24 hours' AND $4::timestamptz + interval '24 hours'
        ORDER BY r.created_at DESC LIMIT 20`,
      [row.county_id, row.payam, row.id, row.created_at]
    );
    res.json({ reports: rows.map((r) => toReportDto(r, req.user)) });
  });

  return router;
}

/** Public media route: the signed token is the permission. */
function createMediaRouter() {
  const router = express.Router();
  router.get('/:kind/:id', async (req, res) => {
    let payload;
    try {
      payload = jwt.verify(String(req.query.token || ''), config.jwtSecret);
    } catch {
      throw new HttpError(403, 'This link has expired.', 'link_expired');
    }
    if (payload.rid !== req.params.id || payload.kind !== req.params.kind)
      throw new HttpError(403, 'Invalid link.', 'forbidden');
    const { rows } = await query(
      'SELECT audio_key, audio_url, photo_key FROM reports WHERE id = $1',
      [payload.rid]
    );
    const r = rows[0];
    if (!r) throw notFound();
    if (payload.kind === 'audio' && !r.audio_key && r.audio_url) return res.redirect(r.audio_url);
    const key = payload.kind === 'audio' ? r.audio_key : r.photo_key;
    if (!key) throw notFound();
    const file = path.resolve(config.uploadDir, key);
    if (!file.startsWith(config.uploadDir + path.sep) || !fs.existsSync(file))
      throw notFound('File not found');
    res.set('Cache-Control', 'private, max-age=600');
    return res.sendFile(file);
  });
  return router;
}

module.exports = { createRouter, createMediaRouter, actionsFor };
