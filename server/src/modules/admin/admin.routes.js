import express from 'express';
import {
  User,
  IdentityVerification,
  Post,
  Comment,
  Reel,
  Message,
  Group,
  BusinessPage,
  MarketplaceListing,
  Report,
  ModerationAction,
  Subscription,
  PayoutRequest,
  Notification,
  AuditLog,
} from '../../models/index.js';
import { authenticate, requireRoles, recordAudit } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { getFeatureFlags, setFeatureFlag } from '../../config/featureFlags.js';
import { getDatabaseHealth } from '../../config/database.js';
import { getRedisHealth } from '../../config/redis.js';
import { getProvidersStatus } from '../../config/env.js';
import { getReelSafetyPolicy, updateReelSafetyPolicy } from '../../models/PlatformPolicy.js';

const router = express.Router();

// Every admin route requires authentication + admin/moderator role
router.use(authenticate, requireRoles('admin', 'moderator'));

// GET /api/v1/admin/overview
router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [
      totalUsers,
      verifiedUsers,
      newRegistrations24h,
      totalPosts,
      totalReels,
      totalMessages,
      activeGroups,
      openReports,
      pendingVerifications,
      duplicateReviews,
      activeSubscriptions,
    ] = await Promise.all([
      User.countDocuments({ status: { $ne: 'deleted' } }),
      User.countDocuments({ isVerifiedHuman: true, status: 'active' }),
      User.countDocuments({ createdAt: { $gte: dayAgo } }),
      Post.countDocuments({ isDeleted: false }),
      Reel.countDocuments({ isDeleted: false }),
      Message.countDocuments({ isDeleted: false }),
      Group.countDocuments({ isArchived: false }),
      Report.countDocuments({ status: { $in: ['open', 'in_review'] } }),
      IdentityVerification.countDocuments({ status: 'pending' }),
      IdentityVerification.countDocuments({ status: { $in: ['duplicate_review', 'disputed'] } }),
      Subscription.countDocuments({ status: 'active', tier: { $ne: 'free' } }),
    ]);

    res.json({
      success: true,
      data: {
        kpis: {
          totalUsers,
          verifiedUsers,
          newRegistrations24h,
          totalPosts,
          totalReels,
          totalMessages,
          activeGroups,
          openReports,
          pendingVerifications,
          duplicateReviews,
          activeSubscriptions,
        },
        health: {
          database: getDatabaseHealth(),
          redis: getRedisHealth(),
          uptimeSeconds: Math.floor(process.uptime()),
        },
        providers: getProvidersStatus(),
      },
    });
  })
);

// GET /api/v1/admin/users
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const query = {};
    if (req.query.role) query.role = req.query.role;
    if (req.query.status) query.status = req.query.status;
    if (req.query.q) {
      const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ fullName: rx }, { username: rx }, { email: rx }];
    }
    const users = await User.find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .select('-passwordHash -identityHash -twoFactorSecret');
    res.json({ success: true, data: users });
  })
);

// PATCH /api/v1/admin/users/:userId — Suspend, ban, restore, change role (admin only for role changes)
router.patch(
  '/users/:userId',
  asyncHandler(async (req, res) => {
    const { status, role, reason = '' } = req.body || {};
    if (role && req.user.role !== 'admin') {
      throw new ApiError(403, 'Only administrators may modify user roles', 'ADMIN_ONLY');
    }

    const updates = {};
    if (status) updates.status = status;
    if (role) updates.role = role;

    const target = await User.findByIdAndUpdate(req.params.userId, updates, { new: true }).select(
      '-passwordHash -identityHash -twoFactorSecret'
    );
    if (!target) throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');

    await recordAudit(req, {
      action: 'admin_update_user',
      targetType: 'user',
      targetId: target._id,
      metadata: { status, role, reason },
    });

    res.json({ success: true, data: target });
  })
);

// GET /api/v1/admin/identities — Never expose identityHash or sensitive PII
router.get(
  '/identities',
  asyncHandler(async (req, res) => {
    const query = {};
    if (req.query.status && req.query.status !== 'all') query.status = req.query.status;
    const records = await IdentityVerification.find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .select('-identityHash')
      .populate('user', 'fullName username email countryCode verificationStatus isVerifiedHuman')
      .populate('duplicateOfUser', 'fullName username');
    res.json({ success: true, data: records });
  })
);

// PATCH /api/v1/admin/identities/:id/review
router.patch(
  '/identities/:id/review',
  asyncHandler(async (req, res) => {
    const { decision, notes = '' } = req.body || {};
    if (!['approved', 'rejected'].includes(decision)) {
      throw new ApiError(400, 'Decision must be approved or rejected', 'INVALID_DECISION');
    }

    const record = await IdentityVerification.findById(req.params.id);
    if (!record) throw new ApiError(404, 'Verification record not found', 'NOT_FOUND');

    record.status = decision;
    record.reviewNotes = notes;
    record.reviewedBy = req.user._id;
    record.reviewedAt = new Date();
    await record.save();

    if (decision === 'approved') {
      await User.findByIdAndUpdate(record.user, {
        isVerifiedHuman: true,
        verificationStatus: 'approved',
        verifiedAt: new Date(),
        role: 'verified',
      });
    } else {
      await User.findByIdAndUpdate(record.user, {
        verificationStatus: 'rejected',
      });
    }

    await ModerationAction.create({
      moderator: req.user._id,
      targetType: 'identity',
      targetId: record._id,
      action: decision === 'approved' ? 'approve_identity' : 'reject_identity',
      reason: notes,
    });

    await recordAudit(req, {
      action: `identity_${decision}`,
      targetType: 'identity_verification',
      targetId: record._id,
      metadata: { notes },
    });

    res.json({ success: true, data: { id: record._id, status: record.status } });
  })
);

// GET /api/v1/admin/reports
router.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const query = req.query.status ? { status: req.query.status } : {};
    const reports = await Report.find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('reporter', 'fullName username')
      .populate('reviewedBy', 'fullName username');
    res.json({ success: true, data: reports });
  })
);

// PATCH /api/v1/admin/reports/:id
router.patch(
  '/reports/:id',
  asyncHandler(async (req, res) => {
    const { status = 'resolved', action = 'dismiss', resolutionNote = '' } = req.body || {};
    const report = await Report.findByIdAndUpdate(
      req.params.id,
      { status, reviewedBy: req.user._id, resolutionNote },
      { new: true }
    );
    if (!report) throw new ApiError(404, 'Report not found', 'NOT_FOUND');

    if (action === 'remove_content') {
      if (report.targetType === 'post') await Post.findByIdAndUpdate(report.targetId, { isDeleted: true });
      if (report.targetType === 'comment') await Comment.findByIdAndUpdate(report.targetId, { isDeleted: true });
      if (report.targetType === 'listing') await MarketplaceListing.findByIdAndUpdate(report.targetId, { status: 'removed' });
    }

    await ModerationAction.create({
      moderator: req.user._id,
      targetType: report.targetType,
      targetId: report.targetId,
      report: report._id,
      action,
      reason: resolutionNote,
    });

    await recordAudit(req, {
      action: 'resolve_report',
      targetType: 'report',
      targetId: report._id,
      metadata: { status, action, resolutionNote },
    });

    res.json({ success: true, data: report });
  })
);

// GET /api/v1/admin/content (Posts, Comments, Groups, Businesses, Marketplace, Subscriptions)
router.get(
  '/content/:resource',
  asyncHandler(async (req, res) => {
    const { resource } = req.params;
    let data = [];
    if (resource === 'posts') {
      data = await Post.find({ isDeleted: false }).sort({ createdAt: -1 }).limit(60).populate('author', 'fullName username');
    } else if (resource === 'comments') {
      data = await Comment.find({ isDeleted: false }).sort({ createdAt: -1 }).limit(60).populate('author', 'fullName username');
    } else if (resource === 'groups') {
      data = await Group.find().sort({ createdAt: -1 }).limit(60).populate('creator', 'fullName username');
    } else if (resource === 'businesses') {
      data = await BusinessPage.find().sort({ createdAt: -1 }).limit(60).populate('owner', 'fullName username');
    } else if (resource === 'marketplace') {
      data = await MarketplaceListing.find().sort({ createdAt: -1 }).limit(60).populate('seller', 'fullName username');
    } else if (resource === 'subscriptions') {
      data = await Subscription.find().sort({ createdAt: -1 }).limit(60).populate('user', 'fullName username email');
    } else if (resource === 'reels') {
      data = await Reel.find({ isDeleted: false })
        .sort({ createdAt: -1 })
        .limit(80)
        .populate('author', 'fullName username isVerifiedHuman');
      const rank = { pending_review: 0, approved: 1, rejected: 2 };
      data.sort((a, b) => (rank[a.moderationStatus] ?? 1) - (rank[b.moderationStatus] ?? 1));
    } else {
      throw new ApiError(400, 'Unknown content resource', 'INVALID_RESOURCE');
    }
    res.json({ success: true, data });
  })
);

// PATCH /api/v1/admin/reels/:reelId/moderate
router.patch(
  '/reels/:reelId/moderate',
  asyncHandler(async (req, res) => {
    const { decision, notes = '' } = req.body || {};
    if (!['approved', 'rejected'].includes(decision)) {
      throw new ApiError(400, 'Decision must be approved or rejected', 'INVALID_DECISION');
    }

    const reel = await Reel.findById(req.params.reelId);
    if (!reel) throw new ApiError(404, 'Reel not found', 'REEL_NOT_FOUND');

    reel.moderationStatus = decision;
    reel.moderationReason = notes || reel.moderationReason || '';
    reel.moderatedBy = req.user._id;
    if (decision === 'rejected') {
      reel.isDeleted = true;
    }
    await reel.save();

    await ModerationAction.create({
      moderator: req.user._id,
      targetType: 'reel',
      targetId: reel._id,
      action: decision === 'approved' ? 'approve_reel' : 'remove_content',
      reason: notes || reel.moderationReason || '',
    });

    await recordAudit(req, {
      action: `reel_${decision}`,
      targetType: 'reel',
      targetId: reel._id,
      metadata: { notes },
    });

    res.json({ success: true, data: reel });
  })
);

// GET & PATCH /api/v1/admin/settings/reel-policy
router.get(
  '/settings/reel-policy',
  asyncHandler(async (_req, res) => {
    const policy = await getReelSafetyPolicy();
    res.json({ success: true, data: policy });
  })
);

router.patch(
  '/settings/reel-policy',
  requireRoles('admin'),
  asyncHandler(async (req, res) => {
    const policy = await updateReelSafetyPolicy(req.body || {}, req.user._id);
    await recordAudit(req, {
      action: 'update_reel_safety_policy',
      targetType: 'platform_settings',
      targetId: 'reel_safety',
      metadata: {
        blockNudityAndPorn: policy.blockNudityAndPorn,
        blockDanceContent: policy.blockDanceContent,
        enforcementMode: policy.enforcementMode,
        requireManualReviewAll: policy.requireManualReviewAll,
        customBlockedKeywordsCount: policy.customBlockedKeywords.length,
      },
    });
    res.json({ success: true, data: policy });
  })
);

// GET & PATCH /api/v1/admin/settings/flags
router.get('/settings/flags', (_req, res) => {
  res.json({ success: true, data: getFeatureFlags() });
});

router.patch(
  '/settings/flags',
  requireRoles('admin'),
  asyncHandler(async (req, res) => {
    const { flag, enabled } = req.body || {};
    const flags = setFeatureFlag(flag, enabled);
    await recordAudit(req, {
      action: 'toggle_feature_flag',
      targetType: 'platform_settings',
      targetId: flag,
      metadata: { enabled },
    });
    res.json({ success: true, data: flags });
  })
);

// GET /api/v1/admin/payouts — Creator payout queue
router.get(
  '/payouts',
  asyncHandler(async (_req, res) => {
    const payouts = await PayoutRequest.find()
      .sort({ createdAt: -1 })
      .limit(80)
      .populate('creator', 'fullName username email isVerifiedHuman');
    res.json({ success: true, data: payouts });
  })
);

// PATCH /api/v1/admin/payouts/:id — Approve, mark paid, or reject a payout request
router.patch(
  '/payouts/:id',
  requireRoles('admin'),
  asyncHandler(async (req, res) => {
    const { action, reviewNotes = '' } = req.body || {};
    const statusMap = {
      approve: 'approved',
      mark_paid: 'paid',
      reject: 'rejected',
    };
    const nextStatus = statusMap[action];
    if (!nextStatus) {
      throw new ApiError(400, 'Invalid payout action (approve | mark_paid | reject)', 'INVALID_ACTION');
    }

    const payout = await PayoutRequest.findById(req.params.id);
    if (!payout) throw new ApiError(404, 'Payout request not found', 'NOT_FOUND');

    payout.status = nextStatus;
    payout.reviewedBy = req.user._id;
    payout.reviewNotes = String(reviewNotes || '').slice(0, 300);
    if (nextStatus === 'paid') {
      payout.paidAt = new Date();
    }
    await payout.save();

    await recordAudit(req, {
      action: `admin.payout_${action}`,
      targetType: 'payout_request',
      targetId: String(payout._id),
      metadata: {
        creatorId: String(payout.creator),
        amount: payout.amount,
        currency: payout.currency,
        nextStatus,
      },
    });

    await Notification.create({
      recipient: payout.creator,
      actor: req.user._id,
      type: 'system',
      title: `Payout request ${nextStatus.replace('_', ' ')}`,
      body: `${payout.amount} ${payout.currency} • ${payout.destinationLabel}`,
      link: '/creator',
    });

    res.json({ success: true, data: payout });
  })
);

// GET /api/v1/admin/audit-logs
router.get(
  '/audit-logs',
  asyncHandler(async (_req, res) => {
    const logs = await AuditLog.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('actor', 'fullName username role');
    res.json({ success: true, data: logs });
  })
);

export default router;
