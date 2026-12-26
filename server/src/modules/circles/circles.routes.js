import express from 'express';
import { Circle, CircleMember, Post } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';

const router = express.Router();

// GET /api/v1/circles — Owned circles + circles the user belongs to
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const owned = await Circle.find({ owner: req.user._id }).sort({ createdAt: -1 });
    const memberships = await CircleMember.find({ member: req.user._id }).populate({
      path: 'circle',
      populate: { path: 'owner', select: 'fullName username avatarUrl isVerifiedHuman' },
    });

    // Attach member lists for owned circles
    const ownedWithMembers = await Promise.all(
      owned.map(async (c) => {
        const members = await CircleMember.find({ circle: c._id }).populate(
          'member',
          'fullName username avatarUrl isVerifiedHuman'
        );
        return { ...c.toObject(), members: members.map((m) => m.member) };
      })
    );

    res.json({
      success: true,
      data: {
        owned: ownedWithMembers,
        joined: memberships.filter((m) => m.circle).map((m) => m.circle),
      },
    });
  })
);

// POST /api/v1/circles
router.post(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { name, description = '', color = '#4F46E5', icon = 'people' } = req.body || {};
    if (!name || !name.trim()) throw new ApiError(400, 'Circle name is required', 'NAME_REQUIRED');
    const circle = await Circle.create({
      owner: req.user._id,
      name: name.trim(),
      description,
      color,
      icon,
    });
    res.status(201).json({ success: true, data: circle });
  })
);

// PATCH /api/v1/circles/:circleId
router.patch(
  '/:circleId',
  authenticate,
  asyncHandler(async (req, res) => {
    const circle = await Circle.findOneAndUpdate(
      { _id: req.params.circleId, owner: req.user._id },
      {
        ...(req.body.name ? { name: req.body.name.trim() } : {}),
        ...(req.body.description !== undefined ? { description: req.body.description } : {}),
        ...(req.body.color ? { color: req.body.color } : {}),
      },
      { new: true }
    );
    if (!circle) throw new ApiError(404, 'Circle not found', 'CIRCLE_NOT_FOUND');
    res.json({ success: true, data: circle });
  })
);

// POST /api/v1/circles/:circleId/members
router.post(
  '/:circleId/members',
  authenticate,
  asyncHandler(async (req, res) => {
    const circle = await Circle.findOne({ _id: req.params.circleId, owner: req.user._id });
    if (!circle) throw new ApiError(404, 'Circle not found', 'CIRCLE_NOT_FOUND');
    const { userId } = req.body || {};
    if (!userId) throw new ApiError(400, 'userId is required', 'USER_REQUIRED');

    await CircleMember.findOneAndUpdate(
      { circle: circle._id, member: userId },
      { circle: circle._id, member: userId, addedBy: req.user._id },
      { upsert: true }
    );
    circle.membersCount = await CircleMember.countDocuments({ circle: circle._id });
    await circle.save();
    res.json({ success: true, data: circle });
  })
);

// DELETE /api/v1/circles/:circleId/members/:userId (Remove or leave)
router.delete(
  '/:circleId/members/:userId',
  authenticate,
  asyncHandler(async (req, res) => {
    const circle = await Circle.findById(req.params.circleId);
    if (!circle) throw new ApiError(404, 'Circle not found', 'CIRCLE_NOT_FOUND');
    const isOwner = String(circle.owner) === String(req.user._id);
    const isSelf = String(req.params.userId) === String(req.user._id);
    if (!isOwner && !isSelf) throw new ApiError(403, 'Not authorized', 'FORBIDDEN');

    await CircleMember.deleteOne({ circle: circle._id, member: req.params.userId });
    circle.membersCount = await CircleMember.countDocuments({ circle: circle._id });
    await circle.save();
    res.json({ success: true, data: circle });
  })
);

// GET /api/v1/circles/:circleId/posts
router.get(
  '/:circleId/posts',
  authenticate,
  asyncHandler(async (req, res) => {
    const circle = await Circle.findById(req.params.circleId);
    if (!circle) throw new ApiError(404, 'Circle not found', 'CIRCLE_NOT_FOUND');
    const isOwner = String(circle.owner) === String(req.user._id);
    const isMember = await CircleMember.exists({ circle: circle._id, member: req.user._id });
    if (!isOwner && !isMember) throw new ApiError(403, 'Not a member of this circle', 'FORBIDDEN');

    const posts = await Post.find({ circle: circle._id, isDeleted: false })
      .sort({ createdAt: -1 })
      .populate('author', 'fullName username avatarUrl isVerifiedHuman')
      .populate('media');
    res.json({ success: true, data: posts });
  })
);

export default router;
