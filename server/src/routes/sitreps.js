const express = require('express');
const { z } = require('zod');
const { query } = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { HttpError } = require('../middleware/errors');
const { REPORT_SELECT, toReportDto } = require('../services/reportService');
const { buildSitrep } = require('../lib/sitrep');
const { median } = require('../lib/time');

function createRouter() {
  const router = express.Router();
  router.use(requireAuth, requireRole('county_authority', 'state_admin'));

  router.post(
    '/',
    validate(
      z.object({
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
        countyId: z.coerce.number().int().positive().optional(),
      })
    ),
    async (req, res) => {
      const to = req.body.to || new Date();
      const from = req.body.from || new Date(to.getTime() - 24 * 3600 * 1000);
      if (from >= to)
        throw new HttpError(422, 'The start of the period must be before the end.', 'bad_period');
      const countyId =
        req.user.role === 'county_authority' ? req.user.county_id : req.body.countyId || null;

      const params = [from, to];
      let where = 'r.created_at BETWEEN $1 AND $2';
      let countyName = 'All Jonglei counties';
      if (countyId) {
        params.push(countyId);
        where += ' AND r.county_id = $3';
        const c = (await query('SELECT name FROM counties WHERE id = $1', [countyId])).rows[0];
        if (!c) throw new HttpError(422, 'Unknown county', 'invalid_county');
        countyName = `${c.name} County`;
      }
      const { rows } = await query(
        `${REPORT_SELECT} WHERE ${where} ORDER BY r.created_at DESC`,
        params
      );
      const reports = rows.map((r) => toReportDto(r, req.user));
      const minutes = rows
        .filter((r) => r.decided_at && r.status !== 'Rejected')
        .map((r) => (new Date(r.decided_at) - new Date(r.created_at)) / 60000);
      const med = median(minutes);
      const text = buildSitrep(reports, {
        countyName,
        from,
        to,
        generatedAt: new Date(),
        medianMinutes: med == null ? null : Math.round(med),
      });
      res.json({ text, from, to, county: countyName, reportCount: reports.length });
    }
  );

  return router;
}

module.exports = { createRouter };
