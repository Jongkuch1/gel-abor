const express = require('express');
const { z } = require('zod');
const { query } = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { notFound } = require('../middleware/errors');
const { displayName, maskPhone, decryptPhone } = require('../lib/phone');
const { audit } = require('../services/audit');

function createRouter() {
  const router = express.Router();
  router.use(requireAuth);

  // Reporters with masked numbers: county sees its own county, state sees all.
  router.get('/', requireRole('county_authority', 'state_admin'), async (req, res) => {
    const params = [];
    let where = 'u.role_id = 1';
    if (req.user.role === 'county_authority') {
      params.push(req.user.county_id);
      where += ` AND u.county_id = $1`;
    }
    const { rows } = await query(
      `SELECT u.id, u.name, u.phone_last3, u.home_payam, u.created_at, u.is_active, c.name AS county,
              count(r.id)::int AS report_count, max(r.created_at) AS last_report_at,
              (u.password_hash IS NOT NULL) AS has_web_account
         FROM users u
         LEFT JOIN counties c ON c.id = u.county_id
         LEFT JOIN reports r ON r.reporter_id = u.id
        WHERE ${where}
        GROUP BY u.id, c.name
        ORDER BY count(r.id) DESC, u.created_at`,
      params
    );
    res.json({
      reporters: rows.map((r) => ({
        id: r.id,
        name: displayName(r.name, r.phone_last3),
        phone: maskPhone(r.phone_last3),
        payam: r.home_payam,
        county: r.county,
        reportCount: r.report_count,
        lastReportAt: r.last_report_at,
        joinedAt: r.created_at,
        webAccount: r.has_web_account,
        active: r.is_active,
      })),
    });
  });

  // Reveal a full number with a reason (county authority only, own county, logged). US-C8.
  router.post(
    '/:id/reveal',
    requireRole('county_authority'),
    validate(
      z.object({
        reason: z.string().trim().min(5, 'Give a reason for seeing this number.').max(200),
      })
    ),
    async (req, res) => {
      const { rows } = await query(
        'SELECT id, phone_encrypted, county_id FROM users WHERE id::text = $1 AND role_id = 1',
        [req.params.id]
      );
      const u = rows[0];
      if (!u || u.county_id !== req.user.county_id) throw notFound('Reporter not found');
      await audit(null, {
        userId: req.user.id,
        action: 'phone_reveal',
        targetType: 'user',
        targetId: u.id,
        detail: { reason: req.body.reason },
      });
      res.json({ phone: decryptPhone(u.phone_encrypted) });
    }
  );

  return router;
}

module.exports = { createRouter };
