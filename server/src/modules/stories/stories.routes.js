import express from 'express';
import { Story, StoryView, Follow, Conversation, Message, Notification } from '../../models/index.js';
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

// POST /api/v1/stories/:storyId/view — Record view and optional quick emoji reaction
router.post(
  '/:storyId/view',
  authenticate,
  asyncHandler(async (req, res) => {
    const story = await Story.findById(req.params.storyId);
    if (!story) throw new ApiError(404, 'Story not found', 'STORY_NOT_FOUND');

    const reaction = String(req.body?.reaction || '').trim().slice(0, 12);
    let addedReaction = false;

    const existing = await StoryView.findOne({ story: story._id, viewer: req.user._id });
    if (!existing) {
      await StoryView.create({
        story: story._id,
        viewer: req.user._id,
        reaction,
      });
      const inc = { viewsCount: 1 };
      if (reaction) {
        inc.reactionsCount = 1;
        addedReaction = true;
      }
      await Story.findByIdAndUpdate(story._id, { $inc: inc });
    } else if (reaction) {
      if (!existing.reaction) {
        await Story.findByIdAndUpdate(story._id, { $inc: { reactionsCount: 1 } });
        addedReaction = true;
      }
      existing.reaction = reaction;
      await existing.save();
    }

    if (addedReaction && String(story.author) !== String(req.user._id)) {
      const notif = await Notification.create({
        recipient: story.author,
        actor: req.user._id,
        type: 'like',
        title: `${req.user.fullName} reacted ${reaction} to your story`,
        body: story.caption ? story.caption.slice(0, 80) : '',
        link: '/stories',
      });
      req.app.get('io')?.to(`user:${story.author}`).emit('notification:new', notif);
    }

    res.json({ success: true, data: { viewed: true, reaction } });
  })
);

// POST /api/v1/stories/:storyId/reply — Send inline Story Reply as a Direct Message
router.post(
  '/:storyId/reply',
  authenticate,
  asyncHandler(async (req, res) => {
    const content = String(req.body?.content || '').trim();
    if (!content) {
      throw new ApiError(400, 'Reply message cannot be empty', 'EMPTY_REPLY');
    }

    const story = await Story.findById(req.params.storyId);
    if (!story) throw new ApiError(404, 'Story not found', 'STORY_NOT_FOUND');

    let convo = await Conversation.findOne({
      type: 'direct',
      participants: { $all: [req.user._id, story.author], $size: 2 },
    });
    if (!convo) {
      convo = await Conversation.create({
        type: 'direct',
        participants: [req.user._id, story.author],
        admins: [req.user._id],
      });
    }

    const formatted = story.caption
      ? `[Story] "${story.caption.slice(0, 40)}" — ${content}`
      : `[Story reply] ${content}`;

    const msg = await Message.create({
      conversation: convo._id,
      sender: req.user._id,
      kind: 'text',
      content: formatted,
      readBy: [req.user._id],
    });

    await Conversation.findByIdAndUpdate(convo._id, {
      lastMessage: msg._id,
      lastMessageAt: new Date(),
    });

    const populatedMsg = await Message.findById(msg._id).populate(
      'sender',
      'fullName username avatarUrl isVerifiedHuman'
    );

    if (String(story.author) !== String(req.user._id)) {
      const notif = await Notification.create({
        recipient: story.author,
        actor: req.user._id,
        type: 'message',
        title: `${req.user.fullName} replied to your story`,
        body: content.slice(0, 100),
        link: `/messages?conversation=${convo._id}`,
      });
      const io = req.app.get('io');
      io?.to(`user:${story.author}`).emit('message:new', populatedMsg);
      io?.to(`user:${story.author}`).emit('notification:new', notif);
    }

    res.status(201).json({
      success: true,
      data: {
        conversationId: convo._id,
        message: populatedMsg,
      },
    });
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
