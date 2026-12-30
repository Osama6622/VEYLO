import express from 'express';
import {
  User,
  Post,
  Reel,
  Hashtag,
  Group,
  KnowledgeRoom,
  BusinessPage,
  MarketplaceListing,
} from '../../models/index.js';
import { optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../../middleware/error.middleware.js';

const router = express.Router();

// GET /api/v1/explore
router.get(
  '/',
  optionalAuth,
  asyncHandler(async (_req, res) => {
    const [trendingTags, suggestedUsers, popularGroups, knowledgeRooms, trendingPosts, reels] =
      await Promise.all([
        Hashtag.find().sort({ recentCount: -1, postsCount: -1 }).limit(12),
        User.find({ status: 'active' })
          .sort({ isVerifiedHuman: -1, 'stats.followersCount': -1 })
          .limit(8)
          .select('fullName username avatarUrl bio isVerifiedHuman role stats'),
        Group.find({ privacy: 'public', isArchived: false }).sort({ membersCount: -1 }).limit(6),
        KnowledgeRoom.find().sort({ contributionsCount: -1 }).limit(6),
        Post.find({ visibility: 'public', isDeleted: false })
          .sort({ 'stats.likesCount': -1, createdAt: -1 })
          .limit(10)
          .populate('author', 'fullName username avatarUrl isVerifiedHuman role reputation')
          .populate('media'),
        Reel.find({ isDeleted: false })
          .sort({ 'stats.likesCount': -1 })
          .limit(6)
          .populate('author', 'fullName username avatarUrl isVerifiedHuman'),
      ]);

    res.json({
      success: true,
      data: {
        trendingTags,
        suggestedUsers,
        popularGroups,
        knowledgeRooms,
        trendingPosts,
        reels,
      },
    });
  })
);

// GET /api/v1/explore/search?q=&type=all|people|posts|reels|hashtags|groups|knowledge|business|marketplace
router.get(
  '/search',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const type = String(req.query.type || 'all');
    if (!q) {
      return res.json({
        success: true,
        data: {
          people: [],
          posts: [],
          reels: [],
          hashtags: [],
          groups: [],
          knowledge: [],
          business: [],
          marketplace: [],
        },
      });
    }

    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const run = (t) => type === 'all' || type === t;

    const [people, posts, reels, hashtags, groups, knowledge, business, marketplace] =
      await Promise.all([
        run('people')
          ? User.find({ status: 'active', $or: [{ fullName: regex }, { username: regex }, { bio: regex }] })
              .limit(15)
              .select('fullName username avatarUrl bio isVerifiedHuman role stats')
          : [],
        run('posts')
          ? Post.find({
              visibility: 'public',
              isDeleted: false,
              $or: [{ content: regex }, { articleTitle: regex }, { hashtags: regex }],
            })
              .sort({ createdAt: -1 })
              .limit(15)
              .populate('author', 'fullName username avatarUrl isVerifiedHuman')
              .populate('media')
          : [],
        run('reels')
          ? Reel.find({ isDeleted: false, $or: [{ caption: regex }, { hashtags: regex }] })
              .limit(10)
              .populate('author', 'fullName username avatarUrl isVerifiedHuman')
          : [],
        run('hashtags') ? Hashtag.find({ tag: regex }).sort({ postsCount: -1 }).limit(12) : [],
        run('groups')
          ? Group.find({ privacy: 'public', $or: [{ name: regex }, { description: regex }] }).limit(12)
          : [],
        run('knowledge')
          ? KnowledgeRoom.find({ $or: [{ title: regex }, { topic: regex }, { description: regex }] }).limit(12)
          : [],
        run('business')
          ? BusinessPage.find({ $or: [{ name: regex }, { category: regex }, { description: regex }] }).limit(12)
          : [],
        run('marketplace')
          ? MarketplaceListing.find({
              status: 'active',
              $or: [{ title: regex }, { description: regex }, { category: regex }],
            })
              .limit(15)
              .populate('seller', 'fullName username isVerifiedHuman')
          : [],
      ]);

    res.json({
      success: true,
      data: { people, posts, reels, hashtags, groups, knowledge, business, marketplace },
    });
  })
);

// GET /api/v1/explore/suggest?type=mention|hashtag&q=
router.get(
  '/suggest',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const type = String(req.query.type || 'mention').toLowerCase();
    const q = String(req.query.q || '').trim().replace(/^[@#]/, '');
    const regex = q
      ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
      : null;

    if (type === 'hashtag') {
      const filter = regex ? { tag: regex } : {};
      const tags = await Hashtag.find(filter)
        .sort({ recentCount: -1, postsCount: -1 })
        .limit(6)
        .select('tag postsCount recentCount');
      return res.json({ success: true, data: tags });
    }

    const userFilter = {
      status: 'active',
      ...(regex ? { $or: [{ username: regex }, { fullName: regex }] } : {}),
    };
    const users = await User.find(userFilter)
      .sort({ isVerifiedHuman: -1, 'stats.followersCount': -1 })
      .limit(6)
      .select('fullName username avatarUrl isVerifiedHuman');
    res.json({ success: true, data: users });
  })
);

export default router;
