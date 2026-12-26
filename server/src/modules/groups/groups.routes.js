import express from 'express';
import { Group, GroupMember, Post, Event } from '../../models/index.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';

const router = express.Router();

// GET /api/v1/groups
router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const query = { isArchived: false };
    if (req.query.category) query.category = req.query.category;
    const groups = await Group.find(query)
      .sort({ membersCount: -1, createdAt: -1 })
      .limit(40)
      .populate('creator', 'fullName username isVerifiedHuman');
    res.json({ success: true, data: groups });
  })
);

// POST /api/v1/groups
router.post(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { name, description = '', category = 'General', privacy = 'public', rules = [] } = req.body || {};
    if (!name || !name.trim()) throw new ApiError(400, 'Group name is required', 'NAME_REQUIRED');
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now().toString(36).slice(-4)}`;

    const group = await Group.create({
      name: name.trim(),
      slug,
      description,
      category,
      privacy,
      creator: req.user._id,
      rules,
      membersCount: 1,
    });
    await GroupMember.create({
      group: group._id,
      user: req.user._id,
      role: 'admin',
      status: 'active',
    });
    res.status(201).json({ success: true, data: group });
  })
);

// GET /api/v1/groups/:slugOrId
router.get(
  '/:slugOrId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const param = req.params.slugOrId;
    const group = await Group.findOne(
      param.match(/^[a-f\d]{24}$/i) ? { _id: param } : { slug: param }
    ).populate('creator', 'fullName username avatarUrl isVerifiedHuman');
    if (!group) throw new ApiError(404, 'Group not found', 'GROUP_NOT_FOUND');

    let membership = null;
    if (req.user) {
      membership = await GroupMember.findOne({ group: group._id, user: req.user._id });
    }

    const canViewContent = group.privacy === 'public' || membership?.status === 'active';
    const [posts, members, events] = canViewContent
      ? await Promise.all([
          Post.find({ group: group._id, isDeleted: false })
            .sort({ createdAt: -1 })
            .limit(30)
            .populate('author', 'fullName username avatarUrl isVerifiedHuman')
            .populate('media'),
          GroupMember.find({ group: group._id, status: 'active' })
            .limit(30)
            .populate('user', 'fullName username avatarUrl isVerifiedHuman'),
          Event.find({ group: group._id }).sort({ startsAt: 1 }).limit(10),
        ])
      : [[], [], []];

    res.json({
      success: true,
      data: { group, membership, canViewContent, posts, members, events },
    });
  })
);

// POST /api/v1/groups/:groupId/join
router.post(
  '/:groupId/join',
  authenticate,
  asyncHandler(async (req, res) => {
    const group = await Group.findById(req.params.groupId);
    if (!group) throw new ApiError(404, 'Group not found', 'GROUP_NOT_FOUND');

    const existing = await GroupMember.findOne({ group: group._id, user: req.user._id });
    if (existing) {
      await existing.deleteOne();
      group.membersCount = await GroupMember.countDocuments({ group: group._id, status: 'active' });
      await group.save();
      return res.json({ success: true, data: { joined: false, status: 'left' } });
    }

    const status = group.privacy === 'private' ? 'pending' : 'active';
    await GroupMember.create({ group: group._id, user: req.user._id, role: 'member', status });
    group.membersCount = await GroupMember.countDocuments({ group: group._id, status: 'active' });
    await group.save();
    res.json({ success: true, data: { joined: status === 'active', status } });
  })
);

export default router;
