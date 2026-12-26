import express from 'express';
import {
  User,
  UserSettings,
  Post,
  Comment,
  Bookmark,
  Circle,
  Session,
  Report,
  Follow,
} from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';

const router = express.Router();

// GET /api/v1/privacy/export (GDPR / PDPL Data Portability Export)
router.get(
  '/export',
  authenticate,
  asyncHandler(async (req, res) => {
    const [profile, settings, posts, comments, bookmarks, circles, following] = await Promise.all([
      User.findById(req.user._id).select('-passwordHash -identityHash -twoFactorSecret'),
      UserSettings.findOne({ user: req.user._id }),
      Post.find({ author: req.user._id }).limit(500),
      Comment.find({ author: req.user._id }).limit(500),
      Bookmark.find({ user: req.user._id }).limit(500),
      Circle.find({ owner: req.user._id }),
      Follow.find({ follower: req.user._id }).populate('following', 'username fullName'),
    ]);

    res.json({
      success: true,
      data: {
        exportedAt: new Date().toISOString(),
        compliance: ['GDPR', 'PDPL'],
        profile,
        settings,
        posts,
        comments,
        bookmarks,
        circles,
        following,
      },
    });
  })
);

// DELETE /api/v1/privacy/account — Soft-delete & anonymize PII + revoke all sessions
router.delete(
  '/account',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id);
    if (!user) throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');

    user.status = 'deleted';
    user.deletedAt = new Date();
    user.fullName = 'Deleted VEYLO User';
    user.bio = '';
    user.phoneNumber = '';
    user.avatarUrl = '';
    user.coverUrl = '';
    await user.save();

    await Session.updateMany({ user: user._id }, { isRevoked: true, revokedReason: 'account_deleted' });

    res.json({
      success: true,
      message: 'Your account has been scheduled for deletion and all sessions have been revoked.',
    });
  })
);

// POST /api/v1/privacy/reports — Submit user/content/context report
router.post(
  '/reports',
  authenticate,
  asyncHandler(async (req, res) => {
    const { targetType, targetId, reason, details = '' } = req.body || {};
    if (!targetType || !targetId || !reason) {
      throw new ApiError(400, 'targetType, targetId, and reason are required', 'INVALID_REPORT');
    }
    const report = await Report.create({
      reporter: req.user._id,
      targetType,
      targetId,
      reason,
      details,
    });
    res.status(201).json({ success: true, data: report });
  })
);

// GET /api/v1/privacy/blocked-muted
router.get(
  '/blocked-muted',
  authenticate,
  asyncHandler(async (req, res) => {
    const settings = await UserSettings.findOne({ user: req.user._id })
      .populate('blockedUsers', 'fullName username avatarUrl')
      .populate('mutedUsers', 'fullName username avatarUrl')
      .populate('restrictedUsers', 'fullName username avatarUrl');
    res.json({
      success: true,
      data: {
        blockedUsers: settings?.blockedUsers || [],
        mutedUsers: settings?.mutedUsers || [],
        restrictedUsers: settings?.restrictedUsers || [],
      },
    });
  })
);

export default router;
