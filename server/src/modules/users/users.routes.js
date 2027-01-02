import express from 'express';
import {
  User,
  UserSettings,
  Follow,
  FriendRequest,
  Post,
  Reaction,
  Notification,
} from '../../models/index.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { upload } from '../../middleware/upload.middleware.js';
import { mediaService } from '../../services/media.service.js';

const router = express.Router();

export async function isBlockedBetween(userAId, userBId) {
  if (!userAId || !userBId) return false;
  const settings = await UserSettings.find({
    user: { $in: [userAId, userBId] },
  }).select('user blockedUsers');
  for (const s of settings) {
    const other = String(s.user) === String(userAId) ? String(userBId) : String(userAId);
    if ((s.blockedUsers || []).some((id) => String(id) === other)) {
      return true;
    }
  }
  return false;
}

export async function canViewProfile(viewer, targetUser) {
  if (!targetUser || targetUser.status === 'deleted') return false;
  if (viewer && String(viewer._id) === String(targetUser._id)) return true;
  if (viewer && ['admin', 'moderator'].includes(viewer.role)) return true;
  if (viewer && (await isBlockedBetween(viewer._id, targetUser._id))) return false;
  if (!targetUser.isPrivate) return true;
  if (!viewer) return false;
  const follow = await Follow.findOne({
    follower: viewer._id,
    following: targetUser._id,
    status: 'active',
  });
  return Boolean(follow);
}

// GET /api/v1/users/me/settings
router.get(
  '/me/settings',
  authenticate,
  asyncHandler(async (req, res) => {
    let settings = await UserSettings.findOne({ user: req.user._id });
    if (!settings) {
      settings = await UserSettings.create({ user: req.user._id });
    }
    res.json({ success: true, data: settings });
  })
);

// PATCH /api/v1/users/me/settings
router.patch(
  '/me/settings',
  authenticate,
  asyncHandler(async (req, res) => {
    const allowedTop = [
      'theme',
      'language',
      'onboardingCompleted',
      'autoTranslatePosts',
      'autoTranslateComments',
      'autoTranslateMessages',
      'feedRules',
      'wellbeing',
      'privacy',
      'notifications',
    ];
    let settings = await UserSettings.findOne({ user: req.user._id });
    if (!settings) settings = await UserSettings.create({ user: req.user._id });

    for (const key of allowedTop) {
      if (req.body[key] !== undefined) {
        if (typeof req.body[key] === 'object' && !Array.isArray(req.body[key]) && settings[key]) {
          settings[key] = { ...settings[key].toObject(), ...req.body[key] };
        } else {
          settings[key] = req.body[key];
        }
      }
    }
    await settings.save();
    res.json({ success: true, data: settings });
  })
);

// PATCH /api/v1/users/me/profile
router.patch(
  '/me/profile',
  authenticate,
  asyncHandler(async (req, res) => {
    const allowed = [
      'fullName',
      'bio',
      'location',
      'website',
      'interests',
      'isPrivate',
      'accountType',
      'profileTheme',
      'avatarUrl',
      'coverUrl',
      'e2eePublicKey',
    ];
    const updates = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }
    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true });
    res.json({ success: true, data: user });
  })
);

// POST /api/v1/users/me/avatar
router.post(
  '/me/avatar',
  authenticate,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const media = await mediaService.processUpload(req.file);
    if (!media) throw new ApiError(400, 'File is required', 'FILE_REQUIRED');
    const field = req.query.type === 'cover' ? 'coverUrl' : 'avatarUrl';
    const user = await User.findByIdAndUpdate(req.user._id, { [field]: media.url }, { new: true });
    res.json({ success: true, data: { [field]: media.url, user } });
  })
);

// GET /api/v1/users/suggested
router.get(
  '/suggested',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const excludeIds = [];
    if (req.user) {
      excludeIds.push(req.user._id);
      const following = await Follow.find({ follower: req.user._id }).select('following');
      excludeIds.push(...following.map((f) => f.following));
    }
    const users = await User.find({
      _id: { $nin: excludeIds },
      status: 'active',
    })
      .sort({ isVerifiedHuman: -1, 'stats.followersCount': -1 })
      .limit(12)
      .select('fullName username avatarUrl bio isVerifiedHuman role accountType stats interests');

    res.json({ success: true, data: users });
  })
);

// GET /api/v1/users/invite/:username — Public safe inviter metadata for /join/:username
router.get(
  '/invite/:username',
  asyncHandler(async (req, res) => {
    const username = String(req.params.username || '').trim().toLowerCase();
    const inviter = await User.findOne({ username, status: 'active' }).select(
      'fullName username avatarUrl bio isVerifiedHuman invitesCount accountType isPrivate'
    );
    if (!inviter) {
      throw new ApiError(404, 'Invite link not found', 'INVITE_NOT_FOUND');
    }
    res.json({
      success: true,
      data: {
        fullName: inviter.fullName,
        username: inviter.username,
        avatarUrl: inviter.avatarUrl || '',
        bio: inviter.isPrivate ? '' : inviter.bio || '',
        isVerifiedHuman: Boolean(inviter.isVerifiedHuman),
        invitesCount: inviter.invitesCount || 0,
        accountType: inviter.accountType || 'personal',
      },
    });
  })
);

// GET /api/v1/users/:username — Full user profile with privacy enforcement
router.get(
  '/:username',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const target = await User.findOne({
      username: req.params.username.toLowerCase(),
      status: { $ne: 'deleted' },
    }).select('-passwordHash -identityHash -twoFactorSecret');

    if (!target) {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }

    if (req.user && (await isBlockedBetween(req.user._id, target._id))) {
      throw new ApiError(403, 'You cannot view this profile', 'USER_BLOCKED');
    }

    const canView = await canViewProfile(req.user, target);

    let isFollowing = false;
    let followPending = false;
    let mutualCount = 0;

    if (req.user && String(req.user._id) !== String(target._id)) {
      const followDoc = await Follow.findOne({ follower: req.user._id, following: target._id });
      isFollowing = followDoc?.status === 'active';
      followPending = followDoc?.status === 'pending';

      const myFollowing = await Follow.find({ follower: req.user._id, status: 'active' }).select('following');
      const targetFollowers = await Follow.find({ following: target._id, status: 'active' }).select('follower');
      const targetSet = new Set(targetFollowers.map((f) => String(f.follower)));
      mutualCount = myFollowing.filter((f) => targetSet.has(String(f.following))).length;
    }

    if (!canView) {
      return res.json({
        success: true,
        data: {
          profile: {
            _id: target._id,
            fullName: target.fullName,
            username: target.username,
            avatarUrl: target.avatarUrl,
            isVerifiedHuman: target.isVerifiedHuman,
            isPrivate: true,
            stats: target.stats,
          },
          restricted: true,
          isFollowing,
          followPending,
          mutualCount,
          posts: [],
        },
      });
    }

    const posts = await Post.find({
      author: target._id,
      isDeleted: false,
      visibility: { $in: ['public', 'followers'] },
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role')
      .populate('media');

    res.json({
      success: true,
      data: {
        profile: target,
        restricted: false,
        isFollowing,
        followPending,
        mutualCount,
        posts,
      },
    });
  })
);

// GET /api/v1/users/:username/posts (Strict privacy check for private profiles)
router.get(
  '/:username/posts',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const target = await User.findOne({
      username: req.params.username.toLowerCase(),
      status: { $ne: 'deleted' },
    });
    if (!target) throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');

    const allowed = await canViewProfile(req.user, target);
    if (!allowed) {
      throw new ApiError(403, 'This profile is private', 'PRIVATE_PROFILE');
    }

    const tab = req.query.tab || 'posts';
    let posts = [];
    if (tab === 'likes') {
      const likes = await Reaction.find({ user: target._id, targetType: 'post' })
        .sort({ createdAt: -1 })
        .limit(25);
      posts = await Post.find({ _id: { $in: likes.map((l) => l.targetId) }, isDeleted: false })
        .populate('author', 'fullName username avatarUrl isVerifiedHuman role')
        .populate('media');
    } else if (tab === 'media') {
      posts = await Post.find({
        author: target._id,
        isDeleted: false,
        type: { $in: ['image', 'video', 'carousel'] },
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .populate('author', 'fullName username avatarUrl isVerifiedHuman role')
        .populate('media');
    } else {
      posts = await Post.find({ author: target._id, isDeleted: false })
        .sort({ createdAt: -1 })
        .limit(30)
        .populate('author', 'fullName username avatarUrl isVerifiedHuman role')
        .populate('media');
    }

    res.json({ success: true, data: posts });
  })
);

// POST /api/v1/users/:userId/follow
router.post(
  '/:userId/follow',
  authenticate,
  asyncHandler(async (req, res) => {
    if (String(req.user._id) === String(req.params.userId)) {
      throw new ApiError(400, 'You cannot follow yourself', 'INVALID_FOLLOW');
    }
    const target = await User.findById(req.params.userId);
    if (!target || target.status !== 'active') {
      throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    }
    if (await isBlockedBetween(req.user._id, target._id)) {
      throw new ApiError(403, 'Cannot interact with a blocked user', 'USER_BLOCKED');
    }

    const existing = await Follow.findOne({ follower: req.user._id, following: target._id });
    if (existing) {
      await existing.deleteOne();
      if (existing.status === 'active') {
        await User.findByIdAndUpdate(req.user._id, { $inc: { 'stats.followingCount': -1 } });
        await User.findByIdAndUpdate(target._id, { $inc: { 'stats.followersCount': -1 } });
      }
      return res.json({ success: true, data: { following: false, status: 'unfollowed' } });
    }

    const status = target.isPrivate ? 'pending' : 'active';
    await Follow.create({ follower: req.user._id, following: target._id, status });

    if (status === 'active') {
      await User.findByIdAndUpdate(req.user._id, { $inc: { 'stats.followingCount': 1 } });
      await User.findByIdAndUpdate(target._id, { $inc: { 'stats.followersCount': 1 } });
    }

    const notif = await Notification.create({
      recipient: target._id,
      actor: req.user._id,
      type: 'follow',
      title:
        status === 'pending'
          ? `${req.user.fullName} requested to follow you`
          : `${req.user.fullName} started following you`,
      link: `/profile/${req.user.username}`,
    });
    req.app.get('io')?.to(`user:${target._id}`).emit('notification:new', notif);

    res.json({ success: true, data: { following: status === 'active', status } });
  })
);

// GET /api/v1/users/:username/followers
router.get(
  '/:username/followers',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const target = await User.findOne({ username: req.params.username.toLowerCase() });
    if (!target) throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    if (!(await canViewProfile(req.user, target))) {
      throw new ApiError(403, 'This profile is private', 'PRIVATE_PROFILE');
    }
    const docs = await Follow.find({ following: target._id, status: 'active' })
      .populate('follower', 'fullName username avatarUrl bio isVerifiedHuman role')
      .limit(100);
    res.json({ success: true, data: docs.map((d) => d.follower) });
  })
);

// GET /api/v1/users/:username/following
router.get(
  '/:username/following',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const target = await User.findOne({ username: req.params.username.toLowerCase() });
    if (!target) throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
    if (!(await canViewProfile(req.user, target))) {
      throw new ApiError(403, 'This profile is private', 'PRIVATE_PROFILE');
    }
    const docs = await Follow.find({ follower: target._id, status: 'active' })
      .populate('following', 'fullName username avatarUrl bio isVerifiedHuman role')
      .limit(100);
    res.json({ success: true, data: docs.map((d) => d.following) });
  })
);

// GET /api/v1/users/me/friends (Mutual connections + friend requests)
router.get(
  '/me/friends',
  authenticate,
  asyncHandler(async (req, res) => {
    const following = await Follow.find({ follower: req.user._id, status: 'active' }).select('following');
    const followingIds = following.map((f) => f.following);
    const mutuals = await Follow.find({
      follower: { $in: followingIds },
      following: req.user._id,
      status: 'active',
    }).populate('follower', 'fullName username avatarUrl bio isVerifiedHuman isOnline');

    const pendingRequests = await FriendRequest.find({
      recipient: req.user._id,
      status: 'pending',
    }).populate('sender', 'fullName username avatarUrl isVerifiedHuman');

    res.json({
      success: true,
      data: {
        friends: mutuals.map((m) => m.follower),
        pendingRequests,
      },
    });
  })
);

// POST /api/v1/users/:userId/block
router.post(
  '/:userId/block',
  authenticate,
  asyncHandler(async (req, res) => {
    const targetId = req.params.userId;
    const settings =
      (await UserSettings.findOne({ user: req.user._id })) ||
      (await UserSettings.create({ user: req.user._id }));

    const exists = settings.blockedUsers.some((id) => String(id) === String(targetId));
    if (exists) {
      settings.blockedUsers = settings.blockedUsers.filter((id) => String(id) !== String(targetId));
      await settings.save();
      return res.json({ success: true, data: { blocked: false } });
    }

    settings.blockedUsers.push(targetId);
    await settings.save();

    // Remove mutual follow relations on block
    await Follow.deleteMany({
      $or: [
        { follower: req.user._id, following: targetId },
        { follower: targetId, following: req.user._id },
      ],
    });

    res.json({ success: true, data: { blocked: true } });
  })
);

// POST /api/v1/users/me/onboarding — Save first-run 3-step onboarding selections
router.post(
  '/me/onboarding',
  authenticate,
  asyncHandler(async (req, res) => {
    const {
      interests = [],
      followUserIds = [],
      defaultFeed = 'for_you',
      chronologicalOnly = false,
    } = req.body || {};

    const cleanInterests = [
      ...new Set(
        (Array.isArray(interests) ? interests : [])
          .map((t) => String(t || '').trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 20)
      ),
    ];

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { interests: cleanInterests },
      { new: true }
    );

    const uniqueFollowIds = [
      ...new Set(
        (Array.isArray(followUserIds) ? followUserIds : [])
          .map((id) => String(id || '').trim())
          .filter((id) => id && id !== String(req.user._id))
          .slice(0, 15)
      ),
    ];

    for (const targetId of uniqueFollowIds) {
      const target = await User.findOne({ _id: targetId, status: 'active' }).select('_id isPrivate');
      if (!target) continue;
      const existing = await Follow.findOne({ follower: req.user._id, following: target._id });
      if (existing) continue;
      const status = target.isPrivate ? 'pending' : 'active';
      await Follow.create({ follower: req.user._id, following: target._id, status });
      if (status === 'active') {
        await User.findByIdAndUpdate(req.user._id, { $inc: { 'stats.followingCount': 1 } });
        await User.findByIdAndUpdate(target._id, { $inc: { 'stats.followersCount': 1 } });
      }
    }

    const allowedFeeds = ['for_you', 'following', 'friends', 'latest', 'trending', 'interests', 'communities'];
    const resolvedFeed = allowedFeeds.includes(defaultFeed) ? defaultFeed : 'for_you';

    let settings = await UserSettings.findOne({ user: req.user._id });
    if (!settings) settings = await UserSettings.create({ user: req.user._id });
    settings.onboardingCompleted = true;
    settings.feedRules = {
      ...settings.feedRules.toObject(),
      defaultFeed: resolvedFeed,
      chronologicalOnly: Boolean(chronologicalOnly),
      preferredTopics: cleanInterests,
    };
    await settings.save();

    res.json({ success: true, data: { user, settings } });
  })
);

// POST /api/v1/users/:userId/mute
router.post(
  '/:userId/mute',
  authenticate,
  asyncHandler(async (req, res) => {
    const targetId = req.params.userId;
    const settings =
      (await UserSettings.findOne({ user: req.user._id })) ||
      (await UserSettings.create({ user: req.user._id }));

    const exists = settings.mutedUsers.some((id) => String(id) === String(targetId));
    settings.mutedUsers = exists
      ? settings.mutedUsers.filter((id) => String(id) !== String(targetId))
      : [...settings.mutedUsers, targetId];
    await settings.save();
    res.json({ success: true, data: { muted: !exists } });
  })
);

export default router;
