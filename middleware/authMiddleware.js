/**
 * JWT auth middleware.
 *
 * Extracts a Bearer token from the Authorization header, verifies it,
 * and attaches a minimal user object to `req.user`. Use `requireRole`
 * to gate routes by role.
 */

'use strict';

const ApiError = require('../utils/ApiError');
const {verifyToken} = require('../utils/jwt');

const protect = (req, _res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'Authentication required'));
  }

  try {
    const decoded = verifyToken(token);
    req.user = {
      id: decoded.id,
      role: decoded.role,
      facilityId: decoded.facilityId ?? null,
    };
    return next();
  } catch (_err) {
    return next(new ApiError(401, 'Invalid or expired token'));
  }
};

const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required'));
  if (roles.length && !roles.includes(req.user.role)) {
    return next(new ApiError(403, 'Forbidden'));
  }
  return next();
};

module.exports = {protect, requireRole};
