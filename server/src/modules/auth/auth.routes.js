import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import speakeasy from 'speakeasy';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { User, UserSettings, Session, Subscription } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { deliveryService } from '../../services/notification-delivery.service.js';

const router = express.Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  username: z
    .string()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, _, ., -'),
  email: z.string().email(),
  phoneNumber: z.string().max(30).optional().default(''),
  countryCode: z.string().min(2).max(3).default('US'),
  password: z.string().min(8).max(128),
  accountType: z.enum(['personal', 'creator', 'business', 'organization']).optional().default('personal'),
  privacyConsentAccepted: z.boolean().refine((v) => v === true, 'You must accept privacy & verification notices'),
});

const loginSchema = z.object({
  identifier: z.string().min(2), // email or username
  password: z.string().min(1),
  totpCode: z.string().optional(),
});

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueAccessToken(user, sessionId) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, verified: user.isVerifiedHuman, sid: String(sessionId) },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  );
}

function issueRefreshToken(user, familyId) {
  return jwt.sign(
    { sub: String(user._id), fid: familyId, jti: uuidv4() },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );
}

function setRefreshCookie(res, refreshToken) {
  res.cookie('veylo_refresh', refreshToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: `${env.apiPrefix}/auth`,
  });
}

function serializeUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phoneNumber: user.phoneNumber,
    countryCode: user.countryCode,
    role: user.role,
    accountType: user.accountType,
    status: user.status,
    isVerifiedHuman: user.isVerifiedHuman,
    verificationStatus: user.verificationStatus,
    verifiedAt: user.verifiedAt,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    bio: user.bio,
    location: user.location,
    website: user.website,
    interests: user.interests,
    isPrivate: user.isPrivate,
    stats: user.stats,
    reputation: user.reputation,
    twoFactorEnabled: user.twoFactorEnabled,
    createdAt: user.createdAt,
  };
}

// POST /api/v1/auth/register
router.post(
  '/register',
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { fullName, username, email, phoneNumber, countryCode, password, accountType } = req.body;
    const normalizedEmail = email.toLowerCase();
    const normalizedUsername = username.toLowerCase();

    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
    });
    if (existing) {
      throw new ApiError(409, 'Email or username is already registered', 'USER_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      fullName,
      username: normalizedUsername,
      email: normalizedEmail,
      phoneNumber,
      countryCode: countryCode.toUpperCase(),
      passwordHash,
      accountType,
      role: 'unverified',
      verificationStatus: 'not_started',
      privacyConsentAcceptedAt: new Date(),
      privacyConsentVersion: '2026-01',
    });

    await UserSettings.create({ user: user._id });
    await Subscription.create({ user: user._id, tier: 'free', status: 'active' });

    const familyId = uuidv4();
    const refreshToken = issueRefreshToken(user, familyId);
    const session = await Session.create({
      user: user._id,
      refreshTokenHash: hashToken(refreshToken),
      familyId,
      userAgent: req.headers['user-agent'] || '',
      ipAddress: req.ip || '',
      deviceLabel: (req.headers['user-agent'] || 'Web Browser').slice(0, 60),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const accessToken = issueAccessToken(user, session._id);
    setRefreshCookie(res, refreshToken);

    res.status(201).json({
      success: true,
      data: {
        user: serializeUser(user),
        accessToken,
        refreshToken,
        nextStep: 'human_id_verification',
      },
    });
  })
);

// POST /api/v1/auth/login
router.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { identifier, password, totpCode } = req.body;
    const query = identifier.includes('@')
      ? { email: identifier.toLowerCase() }
      : { username: identifier.toLowerCase() };

    const user = await User.findOne(query).select('+passwordHash +twoFactorSecret');
    if (!user) {
      throw new ApiError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
    }
    if (user.status === 'deleted') {
      throw new ApiError(401, 'This account has been deleted', 'ACCOUNT_DELETED');
    }
    if (user.status === 'banned' || user.status === 'suspended') {
      throw new ApiError(403, `Account is ${user.status}`, 'ACCOUNT_RESTRICTED');
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      throw new ApiError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
    }

    if (user.twoFactorEnabled) {
      if (!totpCode) {
        return res.status(200).json({
          success: true,
          data: { requiresTwoFactor: true },
        });
      }
      const verified = speakeasy.totp.verify({
        secret: user.twoFactorSecret,
        encoding: 'base32',
        token: totpCode,
        window: 1,
      });
      if (!verified) {
        throw new ApiError(401, 'Invalid 2FA verification code', 'INVALID_2FA');
      }
    }

    user.lastSeenAt = new Date();
    await user.save();

    const familyId = uuidv4();
    const refreshToken = issueRefreshToken(user, familyId);
    const session = await Session.create({
      user: user._id,
      refreshTokenHash: hashToken(refreshToken),
      familyId,
      userAgent: req.headers['user-agent'] || '',
      ipAddress: req.ip || '',
      deviceLabel: (req.headers['user-agent'] || 'Web Browser').slice(0, 60),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const accessToken = issueAccessToken(user, session._id);
    setRefreshCookie(res, refreshToken);

    res.json({
      success: true,
      data: {
        user: serializeUser(user),
        accessToken,
        refreshToken,
      },
    });
  })
);

// POST /api/v1/auth/refresh (Secure refresh token rotation with reuse detection)
router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const incomingToken = req.cookies?.veylo_refresh || req.body?.refreshToken;
    if (!incomingToken) {
      throw new ApiError(401, 'Refresh token required', 'REFRESH_MISSING');
    }

    let payload;
    try {
      payload = jwt.verify(incomingToken, env.jwtRefreshSecret);
    } catch {
      throw new ApiError(401, 'Invalid or expired refresh token', 'REFRESH_INVALID');
    }

    const tokenHash = hashToken(incomingToken);
    const existingSession = await Session.findOne({ refreshTokenHash: tokenHash });

    if (!existingSession || existingSession.isRevoked) {
      // Token reuse detected — revoke entire session family!
      if (payload.fid) {
        await Session.updateMany(
          { familyId: payload.fid },
          { isRevoked: true, revokedReason: 'refresh_token_reuse_detected' }
        );
      }
      throw new ApiError(401, 'Refresh token revoked or reused; please log in again', 'REFRESH_REUSED');
    }

    const user = await User.findById(existingSession.user);
    if (!user || user.status !== 'active') {
      throw new ApiError(401, 'Account unavailable', 'ACCOUNT_UNAVAILABLE');
    }

    // Rotate: revoke old session and issue a new one in the same family
    existingSession.isRevoked = true;
    existingSession.revokedReason = 'rotated';
    await existingSession.save();

    const newRefreshToken = issueRefreshToken(user, existingSession.familyId);
    const newSession = await Session.create({
      user: user._id,
      refreshTokenHash: hashToken(newRefreshToken),
      familyId: existingSession.familyId,
      userAgent: req.headers['user-agent'] || existingSession.userAgent,
      ipAddress: req.ip || existingSession.ipAddress,
      deviceLabel: existingSession.deviceLabel,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const accessToken = issueAccessToken(user, newSession._id);
    setRefreshCookie(res, newRefreshToken);

    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken: newRefreshToken,
        user: serializeUser(user),
      },
    });
  })
);

// POST /api/v1/auth/logout
router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.sessionId) {
      await Session.findByIdAndUpdate(req.sessionId, {
        isRevoked: true,
        revokedReason: 'user_logout',
      });
    }
    res.clearCookie('veylo_refresh', { path: `${env.apiPrefix}/auth` });
    res.json({ success: true, message: 'Logged out successfully' });
  })
);

// GET /api/v1/auth/me
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const settings = await UserSettings.findOne({ user: req.user._id });
    const subscription = await Subscription.findOne({ user: req.user._id, status: 'active' });
    res.json({
      success: true,
      data: {
        user: serializeUser(req.user),
        settings,
        subscription,
      },
    });
  })
);

// GET /api/v1/auth/sessions
router.get(
  '/sessions',
  authenticate,
  asyncHandler(async (req, res) => {
    const sessions = await Session.find({ user: req.user._id, isRevoked: false })
      .sort({ lastUsedAt: -1 })
      .select('-refreshTokenHash');
    res.json({ success: true, data: sessions });
  })
);

// DELETE /api/v1/auth/sessions/:sessionId
router.delete(
  '/sessions/:sessionId',
  authenticate,
  asyncHandler(async (req, res) => {
    await Session.findOneAndUpdate(
      { _id: req.params.sessionId, user: req.user._id },
      { isRevoked: true, revokedReason: 'revoked_by_user' }
    );
    res.json({ success: true, message: 'Session revoked' });
  })
);

// POST /api/v1/auth/forgot-password
router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const email = String(req.body?.email || '').toLowerCase();
    const user = await User.findOne({ email, status: 'active' });
    let devResetToken = null;
    if (user) {
      const token = jwt.sign({ sub: String(user._id), purpose: 'password_reset' }, env.jwtAccessSecret, {
        expiresIn: '30m',
      });
      if (!env.isProd) devResetToken = token;
      await deliveryService.sendEmail({
        to: user.email,
        subject: 'VEYLO Password Reset',
        text: `Use this link to reset your password: ${env.clientUrl}/reset-password?token=${token}`,
      });
    }
    res.json({
      success: true,
      message: 'If an active account exists for that email, a reset link has been sent.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  })
);

// POST /api/v1/auth/reset-password
router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body || {};
    if (!token || !newPassword || newPassword.length < 8) {
      throw new ApiError(400, 'Valid reset token and password (min 8 chars) required', 'INVALID_RESET');
    }
    let payload;
    try {
      payload = jwt.verify(token, env.jwtAccessSecret);
      if (payload.purpose !== 'password_reset') throw new Error('Wrong purpose');
    } catch {
      throw new ApiError(400, 'Invalid or expired reset token', 'TOKEN_INVALID');
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await User.findByIdAndUpdate(payload.sub, { passwordHash });
    await Session.updateMany({ user: payload.sub }, { isRevoked: true, revokedReason: 'password_reset' });
    res.json({ success: true, message: 'Password updated and all active sessions revoked.' });
  })
);

// POST /api/v1/auth/2fa/setup
router.post(
  '/2fa/setup',
  authenticate,
  asyncHandler(async (req, res) => {
    const secret = speakeasy.generateSecret({ name: `VEYLO (@${req.user.username})` });
    await User.findByIdAndUpdate(req.user._id, { twoFactorSecret: secret.base32 });
    res.json({
      success: true,
      data: {
        base32: secret.base32,
        otpauthUrl: secret.otpauth_url,
      },
    });
  })
);

// POST /api/v1/auth/2fa/enable
router.post(
  '/2fa/enable',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select('+twoFactorSecret');
    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: String(req.body?.code || ''),
      window: 1,
    });
    if (!verified) throw new ApiError(400, 'Invalid verification code', 'INVALID_2FA');
    user.twoFactorEnabled = true;
    await user.save();
    res.json({ success: true, message: 'Two-factor authentication enabled' });
  })
);

// POST /api/v1/auth/2fa/disable
router.post(
  '/2fa/disable',
  authenticate,
  asyncHandler(async (req, res) => {
    await User.findByIdAndUpdate(req.user._id, { twoFactorEnabled: false, twoFactorSecret: '' });
    res.json({ success: true, message: 'Two-factor authentication disabled' });
  })
);

export default router;
