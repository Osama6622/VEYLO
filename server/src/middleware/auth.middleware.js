import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, AuditLog } from '../models/index.js';
import { ApiError } from './error.middleware.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  if (req.cookies?.veylo_access) {
    return req.cookies.veylo_access;
  }
  return null;
}

export async function authenticate(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new ApiError(401, 'Authentication required', 'UNAUTHORIZED'));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtAccessSecret);
    } catch {
      return next(new ApiError(401, 'Invalid or expired access token', 'TOKEN_INVALID'));
    }

    const user = await User.findById(payload.sub);
    if (!user || user.status === 'deleted') {
      return next(new ApiError(401, 'Account not found or deleted', 'ACCOUNT_DELETED'));
    }
    if (user.status === 'banned' || user.status === 'suspended') {
      return next(
        new ApiError(403, `Account is currently ${user.status}`, 'ACCOUNT_RESTRICTED')
      );
    }

    req.user = user;
    req.sessionId = payload.sid || null;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.jwtAccessSecret);
    const user = await User.findById(payload.sub);
    if (user && user.status === 'active') {
      req.user = user;
      req.sessionId = payload.sid || null;
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required', 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'Insufficient permissions for this action', 'FORBIDDEN'));
    }
    next();
  };
}

export function requireVerifiedHuman(req, _res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required', 'UNAUTHORIZED'));
  }
  if (!req.user.isVerifiedHuman && !['admin', 'moderator'].includes(req.user.role)) {
    return next(
      new ApiError(
        403,
        'VEYLO Human ID verification is required to perform this action',
        'HUMAN_ID_REQUIRED'
      )
    );
  }
  next();
}

export async function recordAudit(req, { action, targetType, targetId = '', metadata = {} }) {
  if (!req.user) return null;
  return AuditLog.create({
    actor: req.user._id,
    actorRole: req.user.role,
    action,
    targetType,
    targetId: String(targetId || ''),
    metadata,
    ipAddress: req.ip || '',
  });
}
