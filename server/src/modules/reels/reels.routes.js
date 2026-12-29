import express from 'express';
import fs from 'fs/promises';
import { Reel, ReelSave, Reaction, Comment, Report } from '../../models/index.js';
import { getReelSafetyPolicy } from '../../models/PlatformPolicy.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { upload } from '../../middleware/upload.middleware.js';
import { mediaService } from '../../services/media.service.js';
import { moderateReelContent } from '../../services/ai.service.js';
import { enqueueMediaProcessing } from '../../jobs/media.queue.js';

const router = express.Router();

// GET /api/v1/reels
router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit || 15), 30);
    const reels = await Reel.find({
      isDeleted: false,
      moderationStatus: { $nin: ['pending_review', 'rejected'] },
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role')
      .lean();

    if (req.user && reels.length > 0) {
      const reelIds = reels.map((r) => r._id);
      const [likes, saves] = await Promise.all([
        Reaction.find({
          user: req.user._id,
          targetType: 'reel',
          targetId: { $in: reelIds },
        })
          .select('targetId')
          .lean(),
        ReelSave.find({
          user: req.user._id,
          reel: { $in: reelIds },
        })
          .select('reel')
          .lean(),
      ]);
      const likedSet = new Set(likes.map((l) => String(l.targetId)));
      const savedSet = new Set(saves.map((s) => String(s.reel)));
      for (const r of reels) {
        r.viewerLiked = likedSet.has(String(r._id));
        r.viewerSaved = savedSet.has(String(r._id));
      }
    }

    res.json({ success: true, data: reels });
  })
);

// POST /api/v1/reels
router.post(
  '/',
  authenticate,
  upload.single('video'),
  asyncHandler(async (req, res) => {
    const hashtags = (String(req.body.caption || '').match(/#([\p{L}\p{N}_]+)/gu) || []).map((t) =>
      t.slice(1).toLowerCase()
    );

    const policy = await getReelSafetyPolicy();
    const mod = await moderateReelContent({
      caption: req.body.caption || '',
      hashtags,
      audioTitle: req.body.audioTitle || '',
      filename: req.file?.originalname || '',
      policy,
    });

    if (mod.decision === 'block') {
      if (req.file?.path) {
        await fs.unlink(req.file.path).catch(() => {});
      }
      throw new ApiError(422, mod.reason, 'REEL_CONTENT_POLICY_VIOLATION');
    }

    let videoUrl = req.body.videoUrl || '';
    if (req.file) {
      const processed = await mediaService.processUpload(req.file);
      videoUrl = processed.url;
    }
    if (!videoUrl) {
      throw new ApiError(400, 'Video file or URL is required for a Reel', 'VIDEO_REQUIRED');
    }

    const moderationStatus = mod.decision === 'review' ? 'pending_review' : 'approved';

    const reel = await Reel.create({
      author: req.user._id,
      videoUrl,
      coverUrl: req.body.coverUrl || '',
      caption: req.body.caption || '',
      audioTitle: req.body.audioTitle || 'Original Audio',
      hashtags,
      durationSeconds: Number(req.body.durationSeconds || 15),
      trimStart: Number(req.body.trimStart || 0),
      trimEnd: Number(req.body.trimEnd || 15),
      allowRemix: req.body.allowRemix !== 'false',
      processingStatus: 'queued',
      moderationStatus,
      moderationReason: mod.reason || '',
      moderationCategories: mod.categories || [],
    });

    if (moderationStatus === 'pending_review') {
      await Report.create({
        reporter: req.user._id,
        targetType: 'reel',
        targetId: reel._id,
        reason: 'prohibited_item',
        status: 'in_review',
        details: `[Reel Safety Policy - ${mod.provider}] ${mod.reason}`,
      });
    }

    // Background transcoding / thumbnail / Vision frame screening job (non-blocking)
    await enqueueMediaProcessing({ entityType: 'reel', entityId: String(reel._id) });

    const populated = await Reel.findById(reel._id).populate(
      'author',
      'fullName username avatarUrl isVerifiedHuman role'
    );
    res.status(201).json({
      success: true,
      data: populated,
      moderation: {
        status: reel.moderationStatus,
        reason: reel.moderationReason,
      },
    });
  })
);

// POST /api/v1/reels/:reelId/like
router.post(
  '/:reelId/like',
  authenticate,
  asyncHandler(async (req, res) => {
    const existing = await Reaction.findOne({
      user: req.user._id,
      targetType: 'reel',
      targetId: req.params.reelId,
    });
    if (existing) {
      await existing.deleteOne();
      const updated = await Reel.findByIdAndUpdate(
        req.params.reelId,
        { $inc: { 'stats.likesCount': -1 } },
        { new: true }
      );
      if (updated && updated.stats.likesCount < 0) {
        updated.stats.likesCount = 0;
        await updated.save();
      }
      return res.json({ success: true, data: { liked: false, likesCount: updated?.stats?.likesCount ?? 0 } });
    }
    await Reaction.create({
      user: req.user._id,
      targetType: 'reel',
      targetId: req.params.reelId,
      type: 'like',
    });
    const updated = await Reel.findByIdAndUpdate(
      req.params.reelId,
      { $inc: { 'stats.likesCount': 1 } },
      { new: true }
    );
    res.json({ success: true, data: { liked: true, likesCount: updated?.stats?.likesCount ?? 1 } });
  })
);

// GET /api/v1/reels/:reelId/comments
router.get(
  '/:reelId/comments',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const comments = await Comment.find({ reel: req.params.reelId, isDeleted: false })
      .sort({ createdAt: 1 })
      .limit(100)
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role');
    res.json({ success: true, data: comments });
  })
);

// POST /api/v1/reels/:reelId/comments
router.post(
  '/:reelId/comments',
  authenticate,
  asyncHandler(async (req, res) => {
    const content = String(req.body?.content || '').trim();
    if (!content) {
      throw new ApiError(400, 'Comment content is required', 'EMPTY_COMMENT');
    }
    const reel = await Reel.findOne({ _id: req.params.reelId, isDeleted: false });
    if (!reel) {
      throw new ApiError(404, 'Reel not found', 'REEL_NOT_FOUND');
    }
    const comment = await Comment.create({
      reel: reel._id,
      author: req.user._id,
      content,
    });
    await Reel.findByIdAndUpdate(reel._id, { $inc: { 'stats.commentsCount': 1 } });
    const populated = await Comment.findById(comment._id).populate(
      'author',
      'fullName username avatarUrl isVerifiedHuman role'
    );
    res.status(201).json({ success: true, data: populated });
  })
);

// POST /api/v1/reels/:reelId/save
router.post(
  '/:reelId/save',
  authenticate,
  asyncHandler(async (req, res) => {
    const reel = await Reel.findOne({ _id: req.params.reelId, isDeleted: false });
    if (!reel) {
      throw new ApiError(404, 'Reel not found', 'REEL_NOT_FOUND');
    }
    const existing = await ReelSave.findOne({ user: req.user._id, reel: reel._id });
    if (existing) {
      await existing.deleteOne();
      const savesCount = Math.max(0, (reel.stats?.savesCount || 0) - 1);
      await Reel.findByIdAndUpdate(reel._id, { 'stats.savesCount': savesCount });
      return res.json({ success: true, data: { saved: false, savesCount } });
    }
    await ReelSave.create({ user: req.user._id, reel: reel._id });
    const updated = await Reel.findByIdAndUpdate(
      reel._id,
      { $inc: { 'stats.savesCount': 1 } },
      { new: true }
    );
    res.json({ success: true, data: { saved: true, savesCount: updated?.stats?.savesCount ?? 1 } });
  })
);

// POST /api/v1/reels/:reelId/share
router.post(
  '/:reelId/share',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const updated = await Reel.findByIdAndUpdate(
      req.params.reelId,
      { $inc: { 'stats.sharesCount': 1 } },
      { new: true }
    );
    if (!updated) {
      throw new ApiError(404, 'Reel not found', 'REEL_NOT_FOUND');
    }
    res.json({ success: true, data: { sharesCount: updated.stats?.sharesCount ?? 1 } });
  })
);

export default router;
