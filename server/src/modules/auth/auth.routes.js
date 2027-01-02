import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import speakeasy from 'speakeasy';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { cache } from '../../config/redis.js';
import { User, UserSettings, Session, Subscription, Follow, Notification } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { deliveryService, sendSecurityAlert } from '../../services/notification-delivery.service.js';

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
  inviteCode: z.string().max(40).optional().default(''),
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
    phoneVerified: Boolean(user.phoneVerified),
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
    invitesCount: user.invitesCount || 0,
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
    const { fullName, username, email, phoneNumber, countryCode, password, accountType, inviteCode } = req.body;
    const normalizedEmail = email.toLowerCase();
    const normalizedUsername = username.toLowerCase();

    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
    });
    if (existing) {
      throw new ApiError(409, 'Email or username is already registered', 'USER_EXISTS');
    }

    const cleanedInvite = typeof inviteCode === 'string' ? inviteCode.trim().toLowerCase() : '';
    let inviter = null;
    if (cleanedInvite && cleanedInvite !== normalizedUsername) {
      inviter = await User.findOne({ username: cleanedInvite, status: 'active' });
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
      invitedBy: inviter ? inviter._id : null,
      privacyConsentAcceptedAt: new Date(),
      privacyConsentVersion: '2026-01',
    });

    await UserSettings.create({ user: user._id });
    await Subscription.create({ user: user._id, tier: 'free', status: 'active' });

    if (inviter) {
      await User.updateOne({ _id: inviter._id }, { $inc: { invitesCount: 1 } });
      if (!inviter.isPrivate) {
        const followExists = await Follow.findOne({ follower: user._id, following: inviter._id });
        if (!followExists) {
          await Follow.create({ follower: user._id, following: inviter._id, status: 'active' });
          await Promise.all([
            User.updateOne({ _id: inviter._id }, { $inc: { 'stats.followersCount': 1 } }),
            User.updateOne({ _id: user._id }, { $inc: { 'stats.followingCount': 1 } }),
          ]);
        }
      }
      const inviteNotif = await Notification.create({
        recipient: inviter._id,
        actor: user._id,
        type: 'follow',
        title: `${user.fullName} joined VEYLO using your invite link`,
        body: `@${user.username} accepted your circle invitation.`,
        link: `/profile/${user.username}`,
      });
      const io = req.app.get('io');
      if (io) {
        io.to(`user:${inviter._id}`).emit('notification:new', {
          ...inviteNotif.toObject(),
          actor: {
            _id: user._id,
            fullName: user.fullName,
            username: user.username,
            avatarUrl: user.avatarUrl,
          },
        });
      }
    }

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

    deliveryService
      .sendEmail({
        to: user.email,
        subject: 'Welcome to VEYLO — Connect. Share. Belong.',
        text: `Hi ${user.fullName}, welcome to VEYLO! Complete VEYLO Human ID verification to unlock your verified badge.`,
        ctaUrl: `${env.clientUrl}/verify-identity`,
      })
      .catch(() => {});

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

    const currentUA = req.headers['user-agent'] || '';
    const priorSessionsCount = await Session.countDocuments({ user: user._id });
    const knownDevice = priorSessionsCount > 0
      ? await Session.findOne({ user: user._id, userAgent: currentUA }).select('_id')
      : null;

    const familyId = uuidv4();
    const refreshToken = issueRefreshToken(user, familyId);
    const session = await Session.create({
      user: user._id,
      refreshTokenHash: hashToken(refreshToken),
      familyId,
      userAgent: currentUA,
      ipAddress: req.ip || '',
      deviceLabel: (currentUA || 'Web Browser').slice(0, 60),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    if (priorSessionsCount > 0 && !knownDevice) {
      await sendSecurityAlert({
        user,
        io: req.app.get('io'),
        eventType: 'new_device_login',
        title: 'New sign-in detected on your VEYLO account',
        body: `Device: ${session.deviceLabel} · IP: ${req.ip || 'unknown'}. If this was not you, revoke this session immediately.`,
        link: '/settings/security',
      }).catch(() => {});
    }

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
    const updatedUser = await User.findByIdAndUpdate(payload.sub, { passwordHash }, { new: true });
    await Session.updateMany({ user: payload.sub }, { isRevoked: true, revokedReason: 'password_reset' });
    if (updatedUser) {
      await sendSecurityAlert({
        user: updatedUser,
        io: req.app.get('io'),
        eventType: 'password_reset',
        title: 'Your VEYLO password was reset',
        body: 'All active sessions have been signed out for your protection. Contact support if you did not make this change.',
        link: '/settings/security',
      }).catch(() => {});
    }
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
    await sendSecurityAlert({
      user,
      io: req.app.get('io'),
      eventType: '2fa_enabled',
      title: 'Two-factor authentication enabled',
      body: '2FA (TOTP) is now active on your VEYLO account.',
      link: '/settings/security',
    }).catch(() => {});
    res.json({ success: true, message: 'Two-factor authentication enabled' });
  })
);

// POST /api/v1/auth/2fa/disable
router.post(
  '/2fa/disable',
  authenticate,
  asyncHandler(async (req, res) => {
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { twoFactorEnabled: false, twoFactorSecret: '' },
      { new: true }
    );
    if (updatedUser) {
      await sendSecurityAlert({
        user: updatedUser,
        io: req.app.get('io'),
        eventType: '2fa_disabled',
        title: 'Two-factor authentication disabled',
        body: '2FA was turned off on your VEYLO account. If you did not do this, change your password immediately.',
        link: '/settings/security',
      }).catch(() => {});
    }
    res.json({ success: true, message: 'Two-factor authentication disabled' });
  })
);

// POST /api/v1/auth/phone/request-otp — Request SMS 6-digit OTP verification code
router.post(
  '/phone/request-otp',
  authenticate,
  asyncHandler(async (req, res) => {
    const phoneNumber = String(req.body?.phoneNumber || req.user.phoneNumber || '').trim();
    if (phoneNumber.length < 7 || phoneNumber.length > 20) {
      throw new ApiError(400, 'Please enter a valid phone number', 'INVALID_PHONE');
    }

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = hashToken(code);
    await cache.set(
      `otp:phone:${req.user._id}`,
      { codeHash, phoneNumber, attempts: 0 },
      600
    );

    await deliveryService.sendSms({
      to: phoneNumber,
      message: `Your VEYLO verification code is ${code}. It expires in 10 minutes.`,
    });

    res.json({
      success: true,
      data: {
        sent: true,
        phoneNumber,
        ...(!env.isProd ? { devOtp: code } : {}),
      },
    });
  })
);

// POST /api/v1/auth/phone/verify-otp — Verify SMS OTP with 5-attempt lockout
router.post(
  '/phone/verify-otp',
  authenticate,
  asyncHandler(async (req, res) => {
    const submitted = String(req.body?.code || '').trim();
    if (!/^\d{6}$/.test(submitted)) {
      throw new ApiError(400, 'Please enter the 6-digit verification code', 'INVALID_OTP_FORMAT');
    }

    const cacheKey = `otp:phone:${req.user._id}`;
    const record = await cache.get(cacheKey);
    if (!record) {
      throw new ApiError(400, 'Verification code expired or not requested', 'OTP_EXPIRED');
    }
    if ((record.attempts || 0) >= 5) {
      await cache.del(cacheKey);
      throw new ApiError(429, 'Too many failed attempts; please request a new code', 'OTP_LOCKED');
    }

    const providedHash = hashToken(submitted);
    const matches =
      providedHash.length === record.codeHash.length &&
      crypto.timingSafeEqual(Buffer.from(providedHash, 'utf8'), Buffer.from(record.codeHash, 'utf8'));

    if (!matches) {
      await cache.set(cacheKey, { ...record, attempts: (record.attempts || 0) + 1 }, 600);
      throw new ApiError(400, 'Incorrect verification code', 'INVALID_OTP');
    }

    await cache.del(cacheKey);
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { phoneNumber: record.phoneNumber, phoneVerified: true },
      { new: true }
    );

    if (updatedUser) {
      await sendSecurityAlert({
        user: updatedUser,
        io: req.app.get('io'),
        eventType: 'phone_verified',
        title: 'Phone number verified',
        body: `Your phone number (${record.phoneNumber}) is now verified for VEYLO security recovery.`,
        link: '/settings/security',
      }).catch(() => {});
    }

    res.json({
      success: true,
      data: {
        phoneVerified: true,
        phoneNumber: record.phoneNumber,
      },
    });
  })
);

export default router;
