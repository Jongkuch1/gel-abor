/*
 * Authentication and access (proposal section 3.6.1, module 1).
 * Tokens are JWTs signed with JWT_SECRET. Each authenticated response carries a renewed token
 * in the X-Session-Token header, so JWT_EXPIRES_IN works as an idle timeout (NFR15).
 * Every request re-checks that the user is active and that the token version matches, so
 * logout and deactivation end sessions at once.
 */
const jwt = require('jsonwebtoken');
const config = require('../config');
const { findUserById } = require('../services/userService');
const { HttpError } = require('./errors');

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, tv: user.token_version }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

async function requireAuth(req, res, next) {
  try {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new HttpError(401, 'Please sign in.', 'unauthenticated');
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      throw new HttpError(401, 'Your session has ended. Please sign in again.', 'session_expired');
    }
    const user = await findUserById(payload.sub);
    if (!user || !user.is_active || user.token_version !== payload.tv) {
      throw new HttpError(401, 'Your session has ended. Please sign in again.', 'session_expired');
    }
    req.user = user;
    res.set('X-Session-Token', signToken(user));
    next();
  } catch (err) {
    next(err);
  }
}

/** Allows only the listed roles. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, 'Your role cannot do this.', 'forbidden'));
    }
    return next();
  };
}

module.exports = { signToken, requireAuth, requireRole };
