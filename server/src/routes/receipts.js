const express = require('express');
const { z } = require('zod');
const config = require('../config');
const { query } = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { codeLookupLimiter, publicVerifyLimiter } = require('../middleware/rateLimits');
const { HttpError, notFound } = require('../middleware/errors');
const { normaliseCode, validateCode, formatCode } = require('../lib/verificationCode');
const { AID } = require('../lib/smsTemplates');
const { getReportForUser, toReportDto, REPORT_SELECT } = require('../services/reportService');
const { audit } = require('../services/audit');

/** Masks a name for the public page: "Nyandeng Akech" -> "Nyandeng A." */
function maskName(name) {
  return String(name || 'Reporter')
    .trim()
    .split(/\s+/)
    .map((w, i) => (i ? `${w[0]}.` : w))
    .join(' ');
}

function createRouter() {
  const router = express.Router();

  // Public check behind the QR code on every receipt. No sign-in; shows only a few details.
  router.get('/verify/:code', publicVerifyLimiter(), async (req, res) => {
    const code = normaliseCode(req.params.code);
    const check = validateCode(code);
    if (!check.ok) return res.json({ match: false });
    const { rows } = await query(`${REPORT_SELECT} WHERE rc.verification_code = $1`, [code]);
    const row = rows[0];
    if (!row) return res.json({ match: false });
    await query('UPDATE receipts SET lookup_count = lookup_count + 1 WHERE report_id = $1', [row.id]);
    return res.json({
      match: true,
      code: formatCode(code),
      report: {
        id: row.id,
        createdAt: row.created_at,
        county: row.county_name,
        place: row.place_text || row.payam,
        reporter: maskName(row.reporter_name),
        status: row.status,
      },
    });
  });

  router.use(requireAuth);

  router.get('/:reportId', async (req, res) => {
    const row = await getReportForUser(req.params.reportId, req.user);
    if (!row || !row.verification_code) throw notFound('Receipt not found');
    const report = toReportDto(row, req.user);
    res.json({
      receipt: {
        code: formatCode(row.verification_code),
        issuedAt: row.receipt_issued_at,
        report,
        shortcode: config.sms.shortcode,
        statusCommand: `STATUS ${row.id}`,
        aidStatement: AID,
      },
    });
  });

  router.post(
    '/check',
    requireRole('county_authority', 'state_admin'),
    codeLookupLimiter(),
    validate(
      z.object({ code: z.string().trim().min(1, 'Type the code from the receipt.').max(20) })
    ),
    async (req, res) => {
      const code = normaliseCode(req.body.code);
      const check = validateCode(code);
      if (!check.ok) {
        throw new HttpError(
          422,
          check.reason === 'forbidden_characters'
            ? 'Codes never use 0, 1, I, L or O. Check the letters and try again.'
            : 'A code has 8 letters and numbers, like HS3Y-ZB3V.',
          'invalid_code'
        );
      }
      const { rows } = await query(`${REPORT_SELECT} WHERE rc.verification_code = $1`, [code]);
      const row = rows[0];
      await audit(null, {
        userId: req.user.id,
        action: 'code_lookup',
        targetType: 'receipt',
        targetId: row ? row.id : 'none',
        detail: { found: Boolean(row) },
      });
      if (!row) {
        return res.json({
          match: false,
          message: 'No report has that code. Check the letters and try again.',
        });
      }
      await query('UPDATE receipts SET lookup_count = lookup_count + 1 WHERE report_id = $1', [
        row.id,
      ]);
      const inScope = req.user.role === 'state_admin' || row.county_id === req.user.county_id;
      if (!inScope) {
        return res.json({
          match: true,
          inScope: false,
          code: formatCode(code),
          county: row.county_name,
          message: `This code is valid. It belongs to a report in ${row.county_name} County.`,
        });
      }
      return res.json({
        match: true,
        inScope: true,
        code: formatCode(code),
        report: toReportDto(row, req.user),
      });
    }
  );

  return router;
}

module.exports = { createRouter };
