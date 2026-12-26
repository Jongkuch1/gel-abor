const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const { z } = require('zod');
const config = require('../config');
const { query, withTransaction } = require('../db/pool');
const { validate } = require('../middleware/validate');
const { requireAuth, signToken } = require('../middleware/auth');
const { isSharedDemoUser } = require('../services/demo');
const { authLimiter } = require('../middleware/rateLimits');
const { HttpError } = require('../middleware/errors');
const {
  findUserByPhone,
  findUserById,
  findUserByGoogleId,
  insertUser,
  hashPassword,
} = require('../services/userService');
const { normalisePhone, decryptPhone } = require('../lib/phone');
const { enqueueSms } = require('../services/smsQueue');
const smsWorker = require('../services/smsWorker');

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const GOOGLE_SIGNUP_PURPOSE = 'google_signup';
const GOOGLE_SIGNUP_TTL = '10m';

// Non-null only when GOOGLE_CLIENT_ID is set: verifying a Google ID token needs it as the audience.
const googleClient = config.googleClientId ? new OAuth2Client(config.googleClientId) : null;

const phoneField = z
  .string({ required_error: 'Enter your phone number.' })
  .trim()
  .min(1, 'Enter your phone number.')
  .refine((v) => normalisePhone(v) !== null, 'Enter a phone number like +211 92 000 0000.');
const passwordField = z.string().min(8, 'Use at least 8 characters for the password.').max(100);

function userDto(u) {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    countyId: u.county_id,
    county: u.county_name || null,
    countyStatus: u.county_status || null,
    countyPayams: u.county_payams || [],
    homePayam: u.home_payam,
    phone: decryptPhone(u.phone_encrypted),
    email: u.email || null,
    hasGoogle: Boolean(u.google_id),
    language: u.language,
  };
}

function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function createRouter() {
  const router = express.Router();
  const limiter = authLimiter();

  router.post(
    '/login',
    limiter,
    validate(z.object({ phone: phoneField, password: z.string().min(1, 'Enter your password.') })),
    async (req, res) => {
      const user = await findUserByPhone(req.body.phone);
      const invalid = new HttpError(
        401,
        'The phone number or password is not correct.',
        'invalid_credentials'
      );
      if (!user || !user.password_hash || !user.is_active) throw invalid;
      if (user.locked_until && new Date(user.locked_until) > new Date()) {
        throw new HttpError(
          423,
          `Too many failed sign-ins. Try again after ${LOCK_MINUTES} minutes.`,
          'locked'
        );
      }
      const ok = await bcrypt.compare(req.body.password, user.password_hash);
      if (!ok) {
        // Visitors share these accounts, so one person's typing mistakes must not lock out the rest.
        if (isSharedDemoUser(user)) throw invalid;
        const failed = user.failed_logins + 1;
        if (failed >= MAX_FAILED_LOGINS) {
          await query(
            `UPDATE users SET failed_logins = 0, locked_until = now() + interval '${LOCK_MINUTES} minutes' WHERE id = $1`,
            [user.id]
          );
          throw new HttpError(
            423,
            `Too many failed sign-ins. Try again after ${LOCK_MINUTES} minutes.`,
            'locked'
          );
        }
        await query('UPDATE users SET failed_logins = $2 WHERE id = $1', [user.id, failed]);
        throw invalid;
      }
      await query('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1', [
        user.id,
      ]);
      res.json({ token: signToken(user), user: userDto(user) });
    }
  );

  router.post(
    '/register',
    limiter,
    validate(
      z.object({
        name: z.string().trim().min(2, 'Enter your name.').max(100),
        phone: phoneField,
        countyId: z.coerce.number().int().positive('Choose your county.'),
        homePayam: z.string().trim().max(40).optional().nullable(),
        // Optional when googleSignupToken proves a verified Google account: that account is
        // then the sign-in method, so no password is required.
        password: passwordField.optional(),
        googleSignupToken: z.string().optional(),
        acceptTerms: z.literal(true, {
          errorMap: () => ({ message: 'Accept the privacy terms to continue.' }),
        }),
        language: z.enum(['en', 'ar']).default('en'),
      })
    ),
    async (req, res) => {
      const b = req.body;
      let googleId = null;
      let email = null;
      if (b.googleSignupToken) {
        let payload;
        try {
          payload = jwt.verify(b.googleSignupToken, config.jwtSecret);
        } catch {
          payload = null;
        }
        if (!payload || payload.purpose !== GOOGLE_SIGNUP_PURPOSE) {
          throw new HttpError(
            422,
            'Your Google sign-in has expired. Continue with Google again.',
            'google_token_expired'
          );
        }
        googleId = payload.googleId;
        email = payload.email || null;
      }
      if (!b.password && !googleId) {
        throw new HttpError(422, 'Enter a password.', 'validation_error');
      }
      const county = (await query('SELECT * FROM counties WHERE id = $1', [b.countyId])).rows[0];
      if (!county) throw new HttpError(422, 'Choose your county.', 'invalid_county');
      const homePayam = b.homePayam && county.payams.includes(b.homePayam) ? b.homePayam : null;
      let id;
      try {
        id = await insertUser(null, {
          role: 'reporter',
          countyId: county.id,
          name: b.name,
          phone: b.phone,
          password: b.password || null,
          language: b.language,
          homePayam,
          googleId,
          email,
        });
      } catch (err) {
        if (err.code === '23505') {
          const message =
            err.constraint === 'users_google_id_key'
              ? 'That Google account is already linked to another sign-in. Sign in instead.'
              : 'This phone number already has an account. Sign in instead.';
          throw new HttpError(409, message, 'account_taken');
        }
        throw err;
      }
      const user = await findUserById(id);
      res.status(201).json({ token: signToken(user), user: userDto(user) });
    }
  );

  // Verifies a Google ID token (from Google Identity Services on the client) and either signs
  // the matching account in, or hands back a short-lived token for /register to finish signup.
  router.post(
    '/google',
    limiter,
    validate(z.object({ idToken: z.string().min(10, 'Missing Google credential.') })),
    async (req, res) => {
      if (!googleClient) {
        // Not a server fault (errorHandler masks and logs every 5xx as one): the operator just
        // has not set GOOGLE_CLIENT_ID yet. The client only reaches here if its own
        // VITE_GOOGLE_CLIENT_ID is set, so this means the two are out of step.
        throw new HttpError(
          400,
          'Google sign-in is not set up on this server yet.',
          'google_not_configured'
        );
      }
      let payload;
      try {
        const ticket = await googleClient.verifyIdToken({
          idToken: req.body.idToken,
          audience: config.googleClientId,
        });
        payload = ticket.getPayload();
      } catch {
        throw new HttpError(
          401,
          'We could not confirm that Google sign-in. Please try again.',
          'invalid_google_token'
        );
      }
      if (!payload || !payload.sub || !payload.email_verified) {
        throw new HttpError(
          401,
          'We could not confirm that Google sign-in. Please try again.',
          'invalid_google_token'
        );
      }
      const existing = await findUserByGoogleId(payload.sub);
      if (existing) {
        if (!existing.is_active) {
          throw new HttpError(403, 'This account is deactivated.', 'account_disabled');
        }
        return res.json({ token: signToken(existing), user: userDto(existing) });
      }
      const signupToken = jwt.sign(
        {
          purpose: GOOGLE_SIGNUP_PURPOSE,
          googleId: payload.sub,
          email: payload.email,
          name: payload.name || '',
        },
        config.jwtSecret,
        { expiresIn: GOOGLE_SIGNUP_TTL }
      );
      return res.json({
        needsRegistration: true,
        signup: { token: signupToken, name: payload.name || '', email: payload.email },
      });
    }
  );

  router.post('/logout', requireAuth, async (req, res) => {
    // Signing out ends every session of an account. Demo accounts are shared, so leave the others in.
    if (!isSharedDemoUser(req.user))
      await query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [
        req.user.id,
      ]);
    res.removeHeader('X-Session-Token');
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: userDto(req.user) });
  });

  router.patch(
    '/me',
    requireAuth,
    validate(z.object({ language: z.enum(['en', 'ar']) })),
    async (req, res) => {
      await query('UPDATE users SET language = $2 WHERE id = $1', [req.user.id, req.body.language]);
      res.json({ user: userDto(await findUserById(req.user.id)) });
    }
  );

  // Request a code: { phone }. Set a new password: { phone, code, newPassword }.
  router.post(
    '/password-reset',
    limiter,
    validate(
      z.object({
        phone: phoneField,
        code: z
          .string()
          .trim()
          .regex(/^\d{6}$/, 'The code has 6 digits.')
          .optional(),
        newPassword: passwordField.optional(),
      })
    ),
    async (req, res) => {
      const { phone, code, newPassword } = req.body;
      const found = await findUserByPhone(phone);
      // Nobody can take over a shared demo account: it is treated like an unknown number.
      const user = isSharedDemoUser(found) ? null : found;

      if (!code) {
        const reply = {
          ok: true,
          message: 'If this number has an account, a code is on its way by SMS.',
        };
        if (user && user.is_active && user.role) {
          const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
          await withTransaction(async (db) => {
            await db.query(
              'UPDATE one_time_codes SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
              [user.id]
            );
            await db.query(
              `INSERT INTO one_time_codes (user_id, code_hash, purpose, expires_at)
               VALUES ($1, $2, 'reset', now() + interval '10 minutes')`,
              [user.id, hashCode(otp)]
            );
            await enqueueSms(db, {
              phone: normalisePhone(phone),
              template: 'T8',
              values: { otp },
              userId: user.id,
            });
          });
          smsWorker.kick();
          if (config.env === 'development' && config.sms.provider === 'console')
            reply.devCode = otp;
        }
        return res.json(reply);
      }

      if (!newPassword) throw new HttpError(422, 'Enter a new password.', 'validation_error');
      const invalid = new HttpError(
        422,
        'The code is wrong or has expired. Ask for a new one.',
        'invalid_code'
      );
      if (!user) throw invalid;
      const { rows } = await query(
        `SELECT * FROM one_time_codes WHERE user_id = $1 AND used_at IS NULL AND expires_at > now()
          ORDER BY created_at DESC LIMIT 1`,
        [user.id]
      );
      const otpRow = rows[0];
      if (!otpRow || otpRow.attempts >= 5) throw invalid;
      if (otpRow.code_hash !== hashCode(code)) {
        await query('UPDATE one_time_codes SET attempts = attempts + 1 WHERE id = $1', [otpRow.id]);
        throw invalid;
      }
      await withTransaction(async (db) => {
        await db.query('UPDATE one_time_codes SET used_at = now() WHERE id = $1', [otpRow.id]);
        await db.query(
          `UPDATE users SET password_hash = $2, failed_logins = 0, locked_until = NULL, token_version = token_version + 1
            WHERE id = $1`,
          [user.id, await hashPassword(newPassword)]
        );
      });
      return res.json({ ok: true, message: 'Password changed. You can sign in now.' });
    }
  );

  router.get('/demo-accounts', (req, res) => {
    if (!config.demoAccounts) return res.json({ enabled: false, accounts: [] });
    const { DEMO_PASSWORD, DEMO_ACCOUNTS } = require('../../db/seedData');
    return res.json({
      enabled: true,
      accounts: DEMO_ACCOUNTS.map((a) => ({ ...a, password: DEMO_PASSWORD })),
    });
  });

  return router;
}

module.exports = { createRouter, userDto };
