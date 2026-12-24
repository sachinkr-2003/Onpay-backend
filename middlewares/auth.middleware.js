const ApiError = require('../utils/ApiError');
const { verifyToken } = require('../services/token.service');
const { findUserById } = require('../models/store.model');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return next(new ApiError(401, 'Authorization token is missing'));
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = verifyToken(token);
    const user = findUserById(decoded.sub);
    if (!user) {
      return next(new ApiError(401, 'User associated with token no longer exists'));
    }
    if (user.isBlocked) {
      return next(new ApiError(403, 'Account is suspended. Contact support.'));
    }
    req.user = user;
    return next();
  } catch (err) {
    return next(new ApiError(401, 'Invalid or expired authorization token'));
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Unauthorized'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'Forbidden: insufficient permissions'));
    }
    return next();
  };
}

module.exports = {
  authenticate,
  authorizeRoles,
};
