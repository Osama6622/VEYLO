import express from 'express';
import {
  BusinessPage,
  MarketplaceListing,
  Post,
  Subscription,
  User,
} from '../../models/index.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { SUBSCRIPTION_TIERS, paymentService } from '../../services/payment.service.js';

const router = express.Router();

// --- BUSINESS PAGES ---
router.get(
  '/businesses',
  optionalAuth,
  asyncHandler(async (_req, res) => {
    const pages = await BusinessPage.find()
      .sort({ followersCount: -1, createdAt: -1 })
      .limit(30)
      .populate('owner', 'fullName username isVerifiedHuman');
    res.json({ success: true, data: pages });
  })
);

router.post(
  '/businesses',
  authenticate,
  asyncHandler(async (req, res) => {
    const { name, handle, category, description = '', website = '', email = '', location = '' } = req.body || {};
    if (!name || !handle || !category) {
      throw new ApiError(400, 'Business name, handle, and category are required', 'INVALID_BUSINESS');
    }
    const page = await BusinessPage.create({
      name,
      handle: handle.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
      category,
      description,
      website,
      email,
      location,
      owner: req.user._id,
      admins: [req.user._id],
      isVerifiedBusiness: req.user.isVerifiedHuman,
    });
    res.status(201).json({ success: true, data: page });
  })
);

router.post(
  '/businesses/:id/follow',
  authenticate,
  asyncHandler(async (req, res) => {
    const page = await BusinessPage.findById(req.params.id);
    if (!page) throw new ApiError(404, 'Business page not found', 'NOT_FOUND');
    const following = page.followers.some((id) => String(id) === String(req.user._id));
    if (following) {
      page.followers = page.followers.filter((id) => String(id) !== String(req.user._id));
    } else {
      page.followers.push(req.user._id);
    }
    page.followersCount = page.followers.length;
    await page.save();
    res.json({ success: true, data: { following: !following, followersCount: page.followersCount } });
  })
);

// --- VEYLO MARKETPLACE ---
router.get(
  '/marketplace',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const query = { status: 'active' };
    if (req.query.category && req.query.category !== 'All') query.category = req.query.category;
    const listings = await MarketplaceListing.find(query)
      .sort({ createdAt: -1 })
      .limit(40)
      .populate('seller', 'fullName username avatarUrl isVerifiedHuman');
    res.json({ success: true, data: listings });
  })
);

router.post(
  '/marketplace',
  authenticate,
  asyncHandler(async (req, res) => {
    const { title, description, price, currency = 'USD', category, condition = 'new', location = '', images = [] } =
      req.body || {};
    if (!title || !description || price === undefined || !category) {
      throw new ApiError(400, 'Title, description, price, and category are required', 'INVALID_LISTING');
    }
    const listing = await MarketplaceListing.create({
      seller: req.user._id,
      title,
      description,
      price: Number(price),
      currency,
      category,
      condition,
      location,
      images,
      verifiedSeller: req.user.isVerifiedHuman,
    });
    const populated = await MarketplaceListing.findById(listing._id).populate(
      'seller',
      'fullName username avatarUrl isVerifiedHuman'
    );
    res.status(201).json({ success: true, data: populated });
  })
);

router.patch(
  '/marketplace/:id/status',
  authenticate,
  asyncHandler(async (req, res) => {
    const listing = await MarketplaceListing.findOne({ _id: req.params.id, seller: req.user._id });
    if (!listing) throw new ApiError(404, 'Listing not found', 'NOT_FOUND');
    listing.status = req.body.status || 'sold';
    await listing.save();
    res.json({ success: true, data: listing });
  })
);

// --- CREATOR TRANSPARENCY DASHBOARD ---
router.get(
  '/creator/dashboard',
  authenticate,
  asyncHandler(async (req, res) => {
    const posts = await Post.find({ author: req.user._id, isDeleted: false }).sort({ createdAt: -1 }).limit(30);
    const totalViews = posts.reduce((acc, p) => acc + (p.stats?.viewsCount || 0), 0);
    const totalLikes = posts.reduce((acc, p) => acc + (p.stats?.likesCount || 0), 0);
    const totalComments = posts.reduce((acc, p) => acc + (p.stats?.commentsCount || 0), 0);
    const totalReposts = posts.reduce((acc, p) => acc + (p.stats?.repostsCount || 0), 0);
    const engagementRate = totalViews > 0 ? Number((((totalLikes + totalComments + totalReposts) / totalViews) * 100).toFixed(2)) : 0;

    const subscribers = await Subscription.find({ creatorTarget: req.user._id, status: 'active' });
    const monthlyRevenue = subscribers.reduce((acc, s) => acc + (s.priceMonthly || 0), 0);

    res.json({
      success: true,
      data: {
        summary: {
          followers: req.user.stats?.followersCount || 0,
          postsCount: posts.length,
          totalViews,
          totalLikes,
          totalComments,
          totalReposts,
          engagementRate,
          subscribersCount: subscribers.length,
          monthlyRevenue,
          reputation: req.user.reputation,
        },
        topPosts: [...posts].sort((a, b) => (b.stats?.likesCount || 0) - (a.stats?.likesCount || 0)).slice(0, 5),
      },
    });
  })
);

// --- MONETIZATION & SUBSCRIPTIONS ---
router.get('/subscriptions/tiers', (_req, res) => {
  res.json({ success: true, data: SUBSCRIPTION_TIERS });
});

router.post(
  '/subscriptions/subscribe',
  authenticate,
  asyncHandler(async (req, res) => {
    const { tierId } = req.body || {};
    const checkout = await paymentService.createCheckoutSession({
      userId: req.user._id,
      tierId,
    });

    const sub = await Subscription.findOneAndUpdate(
      { user: req.user._id, creatorTarget: null },
      {
        tier: checkout.tier.id,
        status: 'active',
        priceMonthly: checkout.tier.priceMonthly,
        currency: checkout.tier.currency,
        provider: checkout.provider,
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      { new: true, upsert: true }
    );

    if (tierId === 'creator_pro' && req.user.role === 'verified') {
      await User.findByIdAndUpdate(req.user._id, { role: 'creator', accountType: 'creator' });
    } else if (tierId === 'business' && req.user.role === 'verified') {
      await User.findByIdAndUpdate(req.user._id, { role: 'business', accountType: 'business' });
    }

    res.json({ success: true, data: { subscription: sub, checkout } });
  })
);

export default router;
