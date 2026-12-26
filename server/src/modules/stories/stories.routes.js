import express from 'express';
import { Story, StoryView, Follow } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { upload } from '../../middleware/upload.middleware.js';
import { mediaService } from '../../services/media.service.js';

const router = express.Router();

// GET /api/v1/stories — Active stories (not expired) + highlights
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const following = await Follow.find({ follower: req.user._id, status: 'active' }).select('following');
    const authorIds = [req.user._id, ...following.map((f) => f.following)];

    const stories = await Story.find({
      $or: [
        { author: { $in: authorIds }, expiresAt: { $gt: new Date() } },
        { privacy: 'public', expiresAt: { $gt: new Date() } },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(60)
      .populate('author', 'fullName username avatarUrl isVerifiedHuman');

    res.json({ success: true, data: stories });
  })
);

// POST /api/v1/stories
router.post(
  '/',
  authenticate,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    let mediaUrl = req.body.mediaUrl || '';
    let mediaKind = req.body.mediaKind || 'text';
    if (req.file) {
      const processed = await mediaService.processUpload(req.file);
      mediaUrl = processed.url;
      mediaKind = processed.kind === 'video' ? 'video' : 'image';
    }
    const story = await Story.create({
      author: req.user._id,
      mediaKind,
      mediaUrl,
      caption: req.body.caption || '',
      backgroundColor: req.body.backgroundColor || '#4F46E5',
      privacy: req.body.privacy || 'followers',
      isHighlight: Boolean(req.body.isHighlight),
      highlightTitle: req.body.highlightTitle || '',
    });
    const populated = await Story.findById(story._id).populate(
      'author',
      'fullName username avatarUrl isVerifiedHuman'
    );
    res.status(201).json({ success: true, data: populated });
  })
);

// POST /api/v1/stories/:storyId/view
router.post(
  '/:storyId/view',
  authenticate,
  asyncHandler(async (req, res) => {
    const story = await Story.findById(req.params.storyId);
    if (!story) throw new ApiError(404, 'Story not found', 'STORY_NOT_FOUND');

    const existing = await StoryView.findOne({ story: story._id, viewer: req.user._id });
    if (!existing) {
      await StoryView.create({
        story: story._id,
        viewer: req.user._id,
        reaction: req.body?.reaction || '',
      });
      await Story.findByIdAndUpdate(story._id, { $inc: { viewsCount: 1 } });
    } else if (req.body?.reaction) {
      existing.reaction = req.body.reaction;
      await existing.save();
    }
    res.json({ success: true });
  })
);

// GET /api/v1/stories/:storyId/viewers
router.get(
  '/:storyId/viewers',
  authenticate,
  asyncHandler(async (req, res) => {
    const story = await Story.findById(req.params.storyId);
    if (!story) throw new ApiError(404, 'Story not found', 'STORY_NOT_FOUND');
    if (String(story.author) !== String(req.user._id)) {
      throw new ApiError(403, 'Only story author can view viewer list', 'FORBIDDEN');
    }
    const views = await StoryView.find({ story: story._id })
      .sort({ createdAt: -1 })
      .populate('viewer', 'fullName username avatarUrl isVerifiedHuman');
    res.json({ success: true, data: views });
  })
);

export default router;
