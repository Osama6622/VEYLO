import express from 'express';
import { KnowledgeRoom, KnowledgeContribution, User } from '../../models/index.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';

const router = express.Router();

// GET /api/v1/knowledge
router.get(
  '/',
  optionalAuth,
  asyncHandler(async (_req, res) => {
    const rooms = await KnowledgeRoom.find()
      .sort({ contributionsCount: -1, createdAt: -1 })
      .limit(30)
      .populate('creator', 'fullName username isVerifiedHuman')
      .populate('experts', 'fullName username avatarUrl isVerifiedHuman');
    res.json({ success: true, data: rooms });
  })
);

// POST /api/v1/knowledge
router.post(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { title, topic, description = '', tags = [] } = req.body || {};
    if (!title || !topic) throw new ApiError(400, 'Title and topic are required', 'INVALID_ROOM');
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now().toString(36).slice(-4)}`;
    const room = await KnowledgeRoom.create({
      title,
      slug,
      topic,
      description,
      tags,
      creator: req.user._id,
      experts: [req.user._id],
    });
    res.status(201).json({ success: true, data: room });
  })
);

// GET /api/v1/knowledge/:roomId/contributions
router.get(
  '/:roomId/contributions',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const room = await KnowledgeRoom.findById(req.params.roomId).populate(
      'experts',
      'fullName username avatarUrl isVerifiedHuman reputation'
    );
    if (!room) throw new ApiError(404, 'Knowledge Room not found', 'ROOM_NOT_FOUND');

    const contributions = await KnowledgeContribution.find({ room: room._id })
      .sort({ isAcceptedAnswer: -1, votesCount: -1, createdAt: -1 })
      .populate('author', 'fullName username avatarUrl isVerifiedHuman reputation');
    res.json({ success: true, data: { room, contributions } });
  })
);

// POST /api/v1/knowledge/:roomId/contributions
router.post(
  '/:roomId/contributions',
  authenticate,
  asyncHandler(async (req, res) => {
    const { kind = 'question', title = '', content, parentQuestion = null, sources = [] } = req.body || {};
    if (!content) throw new ApiError(400, 'Contribution content is required', 'CONTENT_REQUIRED');

    const contribution = await KnowledgeContribution.create({
      room: req.params.roomId,
      author: req.user._id,
      kind,
      title,
      content,
      parentQuestion,
      sources,
    });

    await KnowledgeRoom.findByIdAndUpdate(req.params.roomId, { $inc: { contributionsCount: 1 } });

    const repBoost = sources.length > 0 ? 8 : 3;
    await User.findByIdAndUpdate(req.user._id, {
      $inc: {
        'reputation.constructiveContributions': 1,
        'reputation.citedSources': sources.length > 0 ? 1 : 0,
        'reputation.score': repBoost,
      },
    });

    const populated = await KnowledgeContribution.findById(contribution._id).populate(
      'author',
      'fullName username avatarUrl isVerifiedHuman reputation'
    );
    res.status(201).json({ success: true, data: populated });
  })
);

// POST /api/v1/knowledge/contributions/:id/vote
router.post(
  '/contributions/:id/vote',
  authenticate,
  asyncHandler(async (req, res) => {
    const item = await KnowledgeContribution.findById(req.params.id);
    if (!item) throw new ApiError(404, 'Contribution not found', 'NOT_FOUND');

    const already = item.upvoters.some((u) => String(u) === String(req.user._id));
    if (already) {
      item.upvoters = item.upvoters.filter((u) => String(u) !== String(req.user._id));
      item.votesCount = Math.max(0, item.votesCount - 1);
    } else {
      item.upvoters.push(req.user._id);
      item.votesCount += 1;
      await User.findByIdAndUpdate(item.author, {
        $inc: { 'reputation.helpfulAnswers': 1, 'reputation.score': 5 },
      });
    }
    await item.save();
    res.json({ success: true, data: item });
  })
);

// POST /api/v1/knowledge/contributions/:id/accept
router.post(
  '/contributions/:id/accept',
  authenticate,
  asyncHandler(async (req, res) => {
    const item = await KnowledgeContribution.findByIdAndUpdate(
      req.params.id,
      { isAcceptedAnswer: true },
      { new: true }
    );
    if (!item) throw new ApiError(404, 'Contribution not found', 'NOT_FOUND');
    await User.findByIdAndUpdate(item.author, {
      $inc: { 'reputation.helpfulAnswers': 1, 'reputation.score': 15 },
    });
    res.json({ success: true, data: item });
  })
);

export default router;
