import express from 'express';
import { Reel, Reaction } from '../../models/index.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { upload } from '../../middleware/upload.middleware.js';
import { mediaService } from '../../services/media.service.js';
import { enqueueMediaProcessing } from '../../jobs/media.queue.js';

const router = express.Router();

// GET /api/v1/reels
router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit || 15), 30);
    const reels = await Reel.find({ isDeleted: false })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role');
    res.json({ success: true, data: reels });
  })
);

// POST /api/v1/reels
router.post(
  '/',
  authenticate,
  upload.single('video'),
  asyncHandler(async (req, res) => {
    let videoUrl = req.body.videoUrl || '';
    if (req.file) {
      const processed = await mediaService.processUpload(req.file);
      videoUrl = processed.url;
    }
    if (!videoUrl) {
      throw new ApiError(400, 'Video file or URL is required for a Reel', 'VIDEO_REQUIRED');
    }

    const hashtags = (String(req.body.caption || '').match(/#([\p{L}\p{N}_]+)/gu) || []).map((t) =>
      t.slice(1).toLowerCase()
    );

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
    });

    // Background transcoding / thumbnail job (non-blocking)
    await enqueueMediaProcessing({ entityType: 'reel', entityId: String(reel._id) });

    const populated = await Reel.findById(reel._id).populate(
      'author',
      'fullName username avatarUrl isVerifiedHuman role'
    );
    res.status(201).json({ success: true, data: populated });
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
      await Reel.findByIdAndUpdate(req.params.reelId, { $inc: { 'stats.likesCount': -1 } });
      return res.json({ success: true, data: { liked: false } });
    }
    await Reaction.create({
      user: req.user._id,
      targetType: 'reel',
      targetId: req.params.reelId,
      type: 'like',
    });
    await Reel.findByIdAndUpdate(req.params.reelId, { $inc: { 'stats.likesCount': 1 } });
    res.json({ success: true, data: { liked: true } });
  })
);

export default router;
