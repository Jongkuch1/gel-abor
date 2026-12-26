/*
 * Report service (proposal section 3.6.1, module 2): turns input from every channel into one
 * internal format, creates the receipt and code, and applies the status workflow. A status
 * change and its SMS are written in one transaction.
 */
const { query, withTransaction } = require('../db/pool');
const { createUniqueCode, formatCode } = require('../lib/verificationCode');
const { checkTransition, TEMPLATE_FOR_STATUS, TransitionError } = require('../lib/lifecycle');
const { decryptPhone, displayName, maskPhone } = require('../lib/phone');
const { enqueueSms } = require('./smsQueue');
const { audit } = require('./audit');
const smsWorker = require('./smsWorker');
const config = require('../config');

const MAX_REPORTS_PER_HOUR = 10;

const REPORT_SELECT = `
  SELECT r.*, c.name AS county_name, c.status AS county_status,
         u.name AS reporter_name, u.phone_last3 AS reporter_last3,
         rc.verification_code, rc.issued_at AS receipt_issued_at,
         (SELECT sc.changed_at FROM status_changes sc
           WHERE sc.report_id = r.id AND sc.to_status IN ('Verified', 'Rejected')
           ORDER BY sc.changed_at LIMIT 1) AS decided_at
    FROM reports r
    JOIN counties c ON c.id = r.county_id
    JOIN users u ON u.id = r.reporter_id
    LEFT JOIN receipts rc ON rc.report_id = r.id`;

/** Converts a row from REPORT_SELECT into the API shape. Phone numbers are always masked. */
function toReportDto(row, viewer) {
  return {
    id: row.id,
    countyId: row.county_id,
    county: row.county_name,
    countyStatus: row.county_status,
    payam: row.payam,
    placeText: row.place_text,
    place: row.place_text || (row.payam === 'not given' ? 'Place not given' : row.payam),
    lat: row.lat,
    lng: row.lng,
    locationSource: row.location_source,
    locationAccuracyM: row.location_accuracy_m,
    severity: row.severity,
    channel: row.channel,
    description: row.description_text,
    hasAudio: Boolean(row.audio_key || row.audio_url),
    audioSeconds: row.audio_seconds,
    hasPhoto: Boolean(row.photo_key),
    status: row.status,
    heldForReview: row.held_for_review,
    onBehalf: row.on_behalf,
    createdAt: row.created_at,
    decidedAt: row.decided_at || null,
    code: row.verification_code ? formatCode(row.verification_code) : null,
    reporter: {
      id: row.reporter_id,
      name: displayName(row.reporter_name, row.reporter_last3),
      phone: maskPhone(row.reporter_last3),
    },
    isMine: viewer ? viewer.id === row.reporter_id : false,
  };
}

/** SQL condition limiting reports to what `user` may see. Pushes params. */
function scopeCondition(user, params) {
  if (user.role === 'reporter') {
    params.push(user.id);
    return `r.reporter_id = $${params.length}`;
  }
  if (user.role === 'county_authority') {
    params.push(user.county_id);
    return `r.county_id = $${params.length}`;
  }
  return 'TRUE';
}

/**
 * Loads one report if `user` may see it. Returns null otherwise, so the API can answer
 * "not found" without confirming that the report exists. Attempts outside scope are audited.
 */
async function getReportForUser(id, user) {
  const { rows } = await query(`${REPORT_SELECT} WHERE r.id = $1`, [String(id).toUpperCase()]);
  const row = rows[0];
  if (!row) return null;
  const allowed =
    user.role === 'state_admin' ||
    (user.role === 'county_authority' && row.county_id === user.county_id) ||
    (user.role === 'reporter' && row.reporter_id === user.id);
  if (!allowed) {
    if (user.role !== 'reporter') {
      await audit(null, {
        userId: user.id,
        action: 'out_of_scope_attempt',
        targetType: 'report',
        targetId: row.id,
      });
    }
    return null;
  }
  return row;
}

/**
 * Texts the staff who must act on a new report: the county's active officers or, when the
 * county has none, the state administrators. The person who sent the report is left out.
 * Returns who was told: 'county', 'state' or null.
 */
async function alertStaff(db, { reportId, county, payam, severity, senderId }) {
  const { rows } = await db.query(
    `SELECT u.id, u.phone_encrypted, ro.name AS role
       FROM users u JOIN roles ro ON ro.id = u.role_id
      WHERE u.is_active AND u.id <> $2
        AND ((ro.name = 'county_authority' AND u.county_id = $1) OR ro.name = 'state_admin')`,
    [county.id, senderId]
  );
  const officers = rows.filter((u) => u.role === 'county_authority');
  const staff = officers.length ? officers : rows;
  for (const u of staff) {
    await enqueueSms(db, {
      phone: decryptPhone(u.phone_encrypted),
      template: 'T10',
      values: { reportId, payam, county: county.name, severity },
      reportId,
      userId: u.id,
    });
  }
  if (!staff.length) return null;
  return officers.length ? 'county' : 'state';
}

function pointFor(county, payam) {
  const p = county.payam_points && county.payam_points[payam];
  if (p)
    return { lat: p[0] + (Math.random() - 0.5) * 0.02, lng: p[1] + (Math.random() - 0.5) * 0.02 };
  if (county.centre_lat != null) {
    return {
      lat: county.centre_lat + (Math.random() - 0.5) * 0.05,
      lng: county.centre_lng + (Math.random() - 0.5) * 0.05,
    };
  }
  return { lat: null, lng: null };
}

/**
 * Creates a report on any channel. Returns { report (row), duplicate, smsBody, alerted }.
 * input: { reporterId, reporterPhone, countyId, payam, placeText, severity, channel, description,
 *          audioKey, audioUrl, audioSeconds, photoKey, gatewayRef, deviceRef, onBehalf, lat, lng, accuracy }
 */
async function createReport(input) {
  const result = await withTransaction(async (db) => {
    const ref = input.gatewayRef || input.deviceRef;
    if (ref) {
      const existing = await db.query(
        `SELECT id FROM reports WHERE ${input.gatewayRef ? 'gateway_ref' : 'device_ref'} = $1`,
        [ref]
      );
      if (existing.rows[0]) return { id: existing.rows[0].id, duplicate: true };
    }

    const county = (await db.query('SELECT * FROM counties WHERE id = $1', [input.countyId]))
      .rows[0];
    if (!county) throw new TransitionError('invalid_county', 'Unknown county', 422);

    const recent = await db.query(
      `SELECT count(*)::int AS n FROM reports WHERE reporter_id = $1 AND created_at > now() - interval '1 hour'`,
      [input.reporterId]
    );
    const held = recent.rows[0].n >= MAX_REPORTS_PER_HOUR;

    const payam = input.payam && county.payams.includes(input.payam) ? input.payam : 'not given';
    const hasGps = input.lat != null && input.lng != null;
    const point = hasGps ? { lat: input.lat, lng: input.lng } : pointFor(county, payam);

    const inserted = await db.query(
      `INSERT INTO reports
         (reporter_id, on_behalf, county_id, payam, place_text, lat, lng, severity, channel, description_text,
          audio_key, audio_url, audio_seconds, photo_key, held_for_review, gateway_ref, device_ref,
          location_source, location_accuracy_m)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [
        input.reporterId,
        Boolean(input.onBehalf),
        county.id,
        payam,
        input.placeText ? String(input.placeText).slice(0, 120) : null,
        point.lat,
        point.lng,
        input.severity || 'not_given',
        input.channel,
        input.description ? String(input.description).slice(0, 1000) : null,
        input.audioKey || null,
        input.audioUrl || null,
        input.audioSeconds || null,
        input.photoKey || null,
        held,
        input.gatewayRef || null,
        input.deviceRef || null,
        hasGps ? 'gps' : 'payam',
        hasGps && input.accuracy != null ? Math.round(input.accuracy) : null,
      ]
    );
    if (!inserted.rows[0]) {
      // Another request with the same reference won the race.
      const again = await db.query(
        'SELECT id FROM reports WHERE gateway_ref = $1 OR device_ref::text = $1',
        [ref]
      );
      if (again.rows[0]) return { id: again.rows[0].id, duplicate: true };
      throw new Error('Report could not be stored');
    }
    const id = inserted.rows[0].id;

    await db.query(
      `INSERT INTO status_changes (report_id, actor_id, from_status, to_status) VALUES ($1, NULL, NULL, 'Awaiting')`,
      [id]
    );

    const code = await createUniqueCode(async (candidate) => {
      await db.query('SAVEPOINT receipt_code');
      try {
        await db.query('INSERT INTO receipts (report_id, verification_code) VALUES ($1, $2)', [
          id,
          candidate,
        ]);
        await db.query('RELEASE SAVEPOINT receipt_code');
        return candidate;
      } catch (err) {
        await db.query('ROLLBACK TO SAVEPOINT receipt_code');
        throw err;
      }
    });

    let smsBody = null;
    if (!held && input.reporterPhone) {
      const sms = await enqueueSms(db, {
        phone: input.reporterPhone,
        template: 'T1',
        values: { reportId: id, county: county.name, code },
        reportId: id,
        userId: input.reporterId,
      });
      smsBody = sms.body;
    }
    // A held report waits for an officer in the queue; no SMS goes out for it.
    const alerted = held
      ? null
      : await alertStaff(db, {
          reportId: id,
          county,
          payam,
          severity: input.severity,
          senderId: input.reporterId,
        });
    return { id, duplicate: false, smsBody, alerted };
  });

  const { rows } = await query(`${REPORT_SELECT} WHERE r.id = $1`, [result.id]);
  if (!result.duplicate) smsWorker.kick();
  return {
    report: rows[0],
    duplicate: result.duplicate,
    smsBody: result.smsBody || null,
    alerted: result.alerted || null,
  };
}

/** Applies a status change for `actor` (Table 3.12). Returns the updated report row. */
async function changeStatus(reportId, actor, input) {
  try {
    await applyStatusChange(reportId, actor, input);
  } catch (err) {
    if (err.outOfScope) {
      // Logged outside the rolled-back transaction.
      await audit(null, {
        userId: actor.id,
        action: 'out_of_scope_attempt',
        targetType: 'report',
        targetId: err.outOfScope,
      });
    }
    throw err;
  }
  smsWorker.kick();
  const { rows } = await query(`${REPORT_SELECT} WHERE r.id = $1`, [
    String(reportId).toUpperCase(),
  ]);
  return rows[0];
}

async function applyStatusChange(reportId, actor, input) {
  await withTransaction(async (db) => {
    const { rows } = await db.query(
      `SELECT r.*, c.status AS county_status, c.name AS county_name, u.phone_encrypted, rc.verification_code
         FROM reports r
         JOIN counties c ON c.id = r.county_id
         JOIN users u ON u.id = r.reporter_id
         LEFT JOIN receipts rc ON rc.report_id = r.id
        WHERE r.id = $1
        FOR UPDATE OF r`,
      [String(reportId).toUpperCase()]
    );
    const report = rows[0];
    if (!report) throw new TransitionError('not_found', 'Report not found', 404);
    if (actor.role === 'county_authority' && report.county_id !== actor.county_id) {
      throw Object.assign(new TransitionError('not_found', 'Report not found', 404), {
        outOfScope: report.id,
      });
    }

    const { fallback } = checkTransition(report, actor, input);

    await db.query('UPDATE reports SET status = $2 WHERE id = $1', [report.id, input.to]);
    await db.query(
      `INSERT INTO status_changes (report_id, actor_id, from_status, to_status, reason, note)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [report.id, actor.id, report.status, input.to, input.reason || null, input.note || null]
    );
    await enqueueSms(db, {
      phone: decryptPhone(report.phone_encrypted),
      template: TEMPLATE_FOR_STATUS[input.to],
      values: {
        reportId: report.id,
        code: report.verification_code,
        helpline: config.sms.helpline,
      },
      reportId: report.id,
      userId: report.reporter_id,
    });
    if (fallback) {
      await audit(db, {
        userId: actor.id,
        action: 'fallback_status_change',
        targetType: 'report',
        targetId: report.id,
        detail: { from: report.status, to: input.to, county: report.county_name },
      });
    }
  });
}

async function getHistory(reportId) {
  const { rows } = await query(
    `SELECT sc.id, sc.from_status, sc.to_status, sc.reason, sc.note, sc.changed_at, u.name AS actor_name, ro.name AS actor_role
       FROM status_changes sc
       LEFT JOIN users u ON u.id = sc.actor_id
       LEFT JOIN roles ro ON ro.id = u.role_id
      WHERE sc.report_id = $1
      ORDER BY sc.changed_at, sc.id`,
    [reportId]
  );
  return rows.map((r) => ({
    id: r.id,
    from: r.from_status,
    to: r.to_status,
    reason: r.reason,
    note: r.note,
    at: r.changed_at,
    actor: r.actor_name ? displayName(r.actor_name) : 'System',
    actorRole: r.actor_role || null,
  }));
}

module.exports = {
  REPORT_SELECT,
  MAX_REPORTS_PER_HOUR,
  toReportDto,
  scopeCondition,
  getReportForUser,
  createReport,
  changeStatus,
  getHistory,
};
