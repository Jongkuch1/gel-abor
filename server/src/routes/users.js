const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { query, withTransaction } = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { HttpError, notFound } = require('../middleware/errors');
const { normalisePhone, maskPhone } = require('../lib/phone');
const { insertUser, ROLE_IDS } = require('../services/userService');
const { enqueueSms } = require('../services/smsQueue');
const { audit } = require('../services/audit');
const { isSharedDemoUser } = require('../services/demo');
const smsWorker = require('../services/smsWorker');

const ROLES = ['reporter', 'county_authority', 'state_admin'];

/** Role and county rule (use case UC6, TC26). */
function checkRoleCounty(role, countyId) {
  if (role === 'county_authority' && !countyId) {
    throw new HttpError(422, 'A county authority needs a county.', 'county_required');
  }
  if (role === 'state_admin' && countyId) {
    throw new HttpError(422, 'A state administrator cannot have a county.', 'county_not_allowed');
  }
}

function userRow(u) {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    countyId: u.county_id,
    county: u.county_name,
    phone: maskPhone(u.phone_last3),
    active: u.is_active,
    countyStatus: u.county_status,
    createdAt: u.created_at,
    hasPassword: Boolean(u.password_hash),
  };
}

const LIST_SQL = `
  SELECT u.id, u.name, u.county_id, u.phone_last3, u.is_active, u.created_at, u.password_hash, u.phone_hash,
         ro.name AS role, c.name AS county_name, c.status AS county_status
    FROM users u JOIN roles ro ON ro.id = u.role_id LEFT JOIN counties c ON c.id = u.county_id`;

function createRouter() {
  const router = express.Router();
  router.use(requireAuth, requireRole('state_admin'));

  router.get(
    '/',
    validate(
      z.object({
        role: z.enum(ROLES).optional(),
        includeReporters: z.enum(['true', 'false']).default('false'),
      }),
      'query'
    ),
    async (req, res) => {
      const f = req.validQuery;
      const params = [];
      let where = 'TRUE';
      if (f.role) {
        params.push(ROLE_IDS[f.role]);
        where = 'u.role_id = $1';
      } else if (f.includeReporters !== 'true') {
        where = '(u.role_id <> 1 OR u.password_hash IS NOT NULL)';
      }
      const { rows } = await query(
        `${LIST_SQL} WHERE ${where} ORDER BY u.role_id DESC, c.name NULLS FIRST, u.name`,
        params
      );
      res.json({ users: rows.map(userRow) });
    }
  );

  router.post(
    '/',
    validate(
      z.object({
        name: z.string().trim().min(2, 'Enter a name.').max(100),
        phone: z
          .string()
          .refine((v) => normalisePhone(v) !== null, 'Enter a phone number like +211 92 000 0000.'),
        role: z.enum(ROLES),
        countyId: z.coerce.number().int().positive().nullable().optional(),
        password: z.string().min(8).max(100).optional(),
      })
    ),
    async (req, res) => {
      const b = req.body;
      checkRoleCounty(b.role, b.countyId);
      if (b.role === 'reporter' && !b.countyId)
        throw new HttpError(422, 'A reporter needs a home county.', 'county_required');
      const phone = normalisePhone(b.phone);
      const id = await withTransaction(async (db) => {
        let newId;
        try {
          newId = await insertUser(db, {
            role: b.role,
            countyId: b.countyId || null,
            name: b.name,
            phone,
            password: b.password,
          });
        } catch (err) {
          if (err.code === '23505')
            throw new HttpError(409, 'This phone number already has an account.', 'phone_taken');
          throw err;
        }
        if (!b.password) {
          // First sign-in: send a one-time code; the user sets a password with it (FR24).
          const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
          await db.query(
            `INSERT INTO one_time_codes (user_id, code_hash, purpose, expires_at)
             VALUES ($1, $2, 'signin', now() + interval '10 minutes')`,
            [newId, crypto.createHash('sha256').update(otp).digest('hex')]
          );
          await enqueueSms(db, { phone, template: 'T8', values: { otp }, userId: newId });
        }
        await audit(db, {
          userId: req.user.id,
          action: 'user_create',
          targetType: 'user',
          targetId: newId,
          detail: { role: b.role, countyId: b.countyId || null },
        });
        return newId;
      });
      smsWorker.kick();
      const { rows } = await query(`${LIST_SQL} WHERE u.id = $1`, [id]);
      res.status(201).json({ user: userRow(rows[0]) });
    }
  );

  router.patch(
    '/:id',
    validate(
      z
        .object({
          name: z.string().trim().min(2).max(100).optional(),
          role: z.enum(ROLES).optional(),
          countyId: z.coerce.number().int().positive().nullable().optional(),
          active: z.boolean().optional(),
        })
        .refine((v) => Object.keys(v).length > 0, 'Nothing to change.')
    ),
    async (req, res) => {
      const { rows } = await query(`${LIST_SQL} WHERE u.id::text = $1`, [req.params.id]);
      const u = rows[0];
      if (!u) throw notFound('User not found');
      if (isSharedDemoUser(u)) {
        throw new HttpError(
          403,
          'The shared demo accounts cannot be changed on this demo site. Add a user of your own to try this.',
          'demo_account'
        );
      }
      if (
        u.id === req.user.id &&
        (req.body.active === false || (req.body.role && req.body.role !== 'state_admin'))
      ) {
        throw new HttpError(
          422,
          'You cannot deactivate or demote your own account.',
          'self_change'
        );
      }
      const role = req.body.role || u.role;
      const countyId =
        req.body.countyId !== undefined
          ? req.body.countyId
          : role === 'state_admin'
            ? null
            : u.county_id;
      checkRoleCounty(role, countyId);
      const active = req.body.active !== undefined ? req.body.active : u.is_active;
      await withTransaction(async (db) => {
        await db.query(
          `UPDATE users SET name = COALESCE($2, name), role_id = $3, county_id = $4, is_active = $5,
                  token_version = token_version + CASE WHEN $5 = false OR $3 <> role_id THEN 1 ELSE 0 END
            WHERE id = $1`,
          [u.id, req.body.name || null, ROLE_IDS[role], countyId, active]
        );
        await audit(db, {
          userId: req.user.id,
          action:
            active === u.is_active ? 'role_change' : active ? 'user_activate' : 'user_deactivate',
          targetType: 'user',
          targetId: u.id,
          detail: {
            old: { role: u.role, countyId: u.county_id, active: u.is_active },
            new: { role, countyId, active },
          },
        });
      });
      const after = await query(`${LIST_SQL} WHERE u.id = $1`, [u.id]);
      res.json({ user: userRow(after.rows[0]) });
    }
  );

  return router;
}

module.exports = { createRouter, checkRoleCounty };
