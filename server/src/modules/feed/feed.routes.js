import express from 'express';
import {
  Post,
  Follow,
  UserSettings,
  CircleMember,
  GroupMember,
  Reaction,
  Bookmark,
} from '../../models/index.js';
import { optionalAuth, authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../../middleware/error.middleware.js';

const router = express.Router();

// GET /api/v1/feed?type=for_you|following|friends|latest|trending|interests|communities&cursor=&limit=15
router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const feedType = String(req.query.type || 'for_you');
    const limit = Math.min(Number(req.query.limit || 15), 50);
    const cursor = req.query.cursor ? new Date(req.query.cursor) : null;

    let settings = null;
    let blockedIds = [];
    let mutedIds = [];
    let hiddenTopics = [];
    let followingIds = [];
    let friendIds = [];
    let myCircleIds = [];
    let myGroupIds = [];

    if (req.user) {
      settings = await UserSettings.findOne({ user: req.user._id });
      blockedIds = settings?.blockedUsers || [];
      mutedIds = settings?.mutedUsers || [];
      hiddenTopics = settings?.feedRules?.hiddenTopics || [];

      const follows = await Follow.find({ follower: req.user._id, status: 'active' }).select('following');
      followingIds = follows.map((f) => f.following);

      const reverseFollows = await Follow.find({
        follower: { $in: followingIds },
        following: req.user._id,
        status: 'active',
      }).select('follower');
      friendIds = reverseFollows.map((f) => f.follower);

      const circleDocs = await CircleMember.find({ member: req.user._id }).select('circle');
      myCircleIds = circleDocs.map((c) => c.circle);

      const groupDocs = await GroupMember.find({ user: req.user._id, status: 'active' }).select('group');
      myGroupIds = groupDocs.map((g) => g.group);
    }

    const excludedAuthors = [...blockedIds, ...mutedIds];
    const query = {
      isDeleted: false,
      ...(excludedAuthors.length > 0 ? { author: { $nin: excludedAuthors } } : {}),
      ...(hiddenTopics.length > 0 ? { hashtags: { $nin: hiddenTopics } } : {}),
      ...(cursor ? { createdAt: { $lt: cursor } } : {}),
    };

    // Enforce visibility privacy strictly so private/circle posts never leak
    const visibilityOr = [{ visibility: 'public' }];
    if (req.user) {
      visibilityOr.push({ author: req.user._id });
      visibilityOr.push({ visibility: 'followers', author: { $in: followingIds } });
      visibilityOr.push({ visibility: 'friends', author: { $in: friendIds } });
      if (myCircleIds.length > 0) {
        visibilityOr.push({ visibility: 'circle', circle: { $in: myCircleIds } });
      }
      if (myGroupIds.length > 0) {
        visibilityOr.push({ visibility: 'group', group: { $in: myGroupIds } });
      }
    }
    query.$or = visibilityOr;

    let sort = { createdAt: -1 };
    const chronologicalOnly = Boolean(settings?.feedRules?.chronologicalOnly);

    if (feedType === 'following' && req.user) {
      query.author = { $in: [...followingIds, req.user._id], $nin: excludedAuthors };
    } else if (feedType === 'friends' && req.user) {
      query.author = { $in: [...friendIds, req.user._id], $nin: excludedAuthors };
    } else if (feedType === 'communities' && req.user) {
      query.group = { $in: myGroupIds };
    } else if (feedType === 'interests') {
      const interests = [
        ...(req.user?.interests || []),
        ...(settings?.feedRules?.preferredTopics || []),
      ];
      if (interests.length > 0) {
        query.hashtags = { $in: interests, $nin: hiddenTopics };
      }
    } else if (feedType === 'trending' && !chronologicalOnly) {
      sort = { 'stats.likesCount': -1, 'stats.commentsCount': -1, createdAt: -1 };
    }

    const posts = await Post.find(query)
      .sort(sort)
      .limit(limit + 1)
      .populate('author', 'fullName username avatarUrl isVerifiedHuman role accountType reputation')
      .populate('media')
      .populate('circle', 'name color')
      .populate('group', 'name slug')
      .populate('contextNotes.author', 'fullName username isVerifiedHuman')
      .populate({
        path: 'repostOf',
        populate: { path: 'author', select: 'fullName username avatarUrl isVerifiedHuman' },
      });

    const hasMore = posts.length > limit;
    const items = hasMore ? posts.slice(0, limit) : posts;
    const nextCursor = hasMore ? items[items.length - 1].createdAt.toISOString() : null;

    // Attach viewer reaction/bookmark flags
    let reactedMap = new Map();
    let bookmarkedSet = new Set();
    if (req.user && items.length > 0) {
      const postIds = items.map((p) => p._id);
      const [reactions, bookmarks] = await Promise.all([
        Reaction.find({ user: req.user._id, targetType: 'post', targetId: { $in: postIds } }),
        Bookmark.find({ user: req.user._id, post: { $in: postIds } }),
      ]);
      reactions.forEach((r) => reactedMap.set(String(r.targetId), r.type));
      bookmarks.forEach((b) => bookmarkedSet.add(String(b.post)));
    }

    const enriched = items.map((p) => ({
      ...p.toObject(),
      viewerReaction: reactedMap.get(String(p._id)) || null,
      viewerBookmarked: bookmarkedSet.has(String(p._id)),
    }));

    res.json({
      success: true,
      data: {
        feedType,
        chronologicalOnly,
        items: enriched,
        nextCursor,
        hasMore,
      },
    });
  })
);

// POST /api/v1/feed/rules/reset (My Feed, My Rules reset)
router.post(
  '/rules/reset',
  authenticate,
  asyncHandler(async (req, res) => {
    const settings = await UserSettings.findOneAndUpdate(
      { user: req.user._id },
      {
        feedRules: {
          defaultFeed: 'for_you',
          chronologicalOnly: false,
          disablePersonalizedRecommendations: false,
          recommendationIntensity: 70,
          hiddenTopics: [],
          preferredTopics: [],
        },
      },
      { new: true, upsert: true }
    );
    res.json({ success: true, data: settings.feedRules });
  })
);

export default router;
