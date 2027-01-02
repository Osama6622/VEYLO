import express from 'express';
import {
  BusinessPage,
  MarketplaceListing,
  Post,
  Subscription,
  Transaction,
  PayoutRequest,
  Notification,
  User,
} from '../../models/index.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { env, getProvidersStatus } from '../../config/env.js';
import { isBlockedBetween } from '../users/users.routes.js';
import {
  SUBSCRIPTION_TIERS,
  CREATOR_FAN_PRICE_USD,
  SUPPORTED_CURRENCIES,
  calculateSplit,
  verifyPaymentWebhookSignature,
  paymentService,
} from '../../services/payment.service.js';

const router = express.Router();

async function computeCreatorFinancials(creatorId) {
  const [transactions, payouts] = await Promise.all([
    Transaction.find({
      recipient: creatorId,
      status: 'completed',
      kind: { $in: ['creator_tip', 'creator_subscription'] },
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('payer', 'fullName username avatarUrl'),
    PayoutRequest.find({ creator: creatorId }).sort({ createdAt: -1 }).limit(30),
  ]);

  const totalGrossEarned = Number(
    transactions.reduce((acc, tx) => acc + (tx.grossAmount || 0), 0).toFixed(2)
  );
  const totalPlatformFees = Number(
    transactions.reduce((acc, tx) => acc + (tx.platformFee || 0), 0).toFixed(2)
  );
  const totalNetEarned = Number(
    transactions.reduce((acc, tx) => acc + (tx.netAmount || 0), 0).toFixed(2)
  );
  const tipsCount = transactions.filter((tx) => tx.kind === 'creator_tip').length;

  const totalPaidOut = Number(
    payouts
      .filter((p) => p.status === 'paid')
      .reduce((acc, p) => acc + (p.amount || 0), 0)
      .toFixed(2)
  );
  const pendingPayouts = Number(
    payouts
      .filter((p) => ['pending', 'approved'].includes(p.status))
      .reduce((acc, p) => acc + (p.amount || 0), 0)
      .toFixed(2)
  );
  const availableBalance = Number(
    Math.max(0, totalNetEarned - totalPaidOut - pendingPayouts).toFixed(2)
  );

  return {
    totalGrossEarned,
    totalPlatformFees,
    totalNetEarned,
    totalPaidOut,
    pendingPayouts,
    availableBalance,
    tipsCount,
    platformFeeRate: env.payments.platformFeeRate,
    recentTransactions: transactions.slice(0, 20),
    payoutRequests: payouts,
  };
}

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

    const [subscribers, financials] = await Promise.all([
      Subscription.find({ creatorTarget: req.user._id, status: 'active' }),
      computeCreatorFinancials(req.user._id),
    ]);
    const monthlyRevenue = Number(
      subscribers.reduce((acc, s) => acc + (s.priceMonthly || 0), 0).toFixed(2)
    );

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
          availableBalance: financials.availableBalance,
          reputation: req.user.reputation,
        },
        earnings: {
          totalGrossEarned: financials.totalGrossEarned,
          totalPlatformFees: financials.totalPlatformFees,
          totalNetEarned: financials.totalNetEarned,
          totalPaidOut: financials.totalPaidOut,
          pendingPayouts: financials.pendingPayouts,
          availableBalance: financials.availableBalance,
          tipsCount: financials.tipsCount,
          platformFeeRate: financials.platformFeeRate,
        },
        recentTransactions: financials.recentTransactions,
        payoutRequests: financials.payoutRequests,
        paymentProvider: getProvidersStatus().payments,
        topPosts: [...posts].sort((a, b) => (b.stats?.likesCount || 0) - (a.stats?.likesCount || 0)).slice(0, 5),
      },
    });
  })
);

// --- CREATOR TIPS ---
router.post(
  '/creators/:creatorId/tip',
  authenticate,
  asyncHandler(async (req, res) => {
    const creatorId = req.params.creatorId;
    if (String(creatorId) === String(req.user._id)) {
      throw new ApiError(400, 'You cannot tip your own account', 'SELF_TIP_FORBIDDEN');
    }
    const creator = await User.findById(creatorId);
    if (!creator || creator.status !== 'active') {
      throw new ApiError(404, 'Creator not found', 'CREATOR_NOT_FOUND');
    }
    if (await isBlockedBetween(req.user._id, creator._id)) {
      throw new ApiError(403, 'Interaction blocked between users', 'USER_BLOCKED');
    }

    const amount = Number(req.body?.amount);
    const currency = String(req.body?.currency || 'USD').toUpperCase();
    const message = String(req.body?.message || '').trim().slice(0, 240);

    if (!Number.isFinite(amount) || amount < 1 || amount > 500) {
      throw new ApiError(400, 'Tip amount must be between 1 and 500', 'INVALID_TIP_AMOUNT');
    }
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
      throw new ApiError(400, 'Unsupported currency', 'INVALID_CURRENCY');
    }

    const split = calculateSplit(amount);
    const checkout = await paymentService.createCheckoutSession({
      userId: req.user._id,
      amount: split.grossAmount,
      currency,
      kind: 'creator_tip',
      description: `Support ${creator.fullName} on VEYLO`,
      metadata: {
        recipientId: String(creator._id),
        message,
      },
      successUrl: `${env.clientUrl}/profile/${creator.username}?tip=success`,
      cancelUrl: `${env.clientUrl}/profile/${creator.username}?tip=cancelled`,
    });

    let transaction = null;
    if (checkout.activatedImmediately) {
      transaction = await Transaction.create({
        payer: req.user._id,
        recipient: creator._id,
        kind: 'creator_tip',
        grossAmount: split.grossAmount,
        platformFee: split.platformFee,
        netAmount: split.netAmount,
        currency,
        provider: checkout.provider,
        providerReference: checkout.sessionId,
        status: 'completed',
        message,
      });

      const notif = await Notification.create({
        recipient: creator._id,
        actor: req.user._id,
        type: 'system',
        title: `${req.user.fullName} supported you with ${split.grossAmount} ${currency}`,
        body: message || `Net creator earnings: ${split.netAmount} ${currency}`,
        link: '/creator',
      });
      const io = req.app.get('io');
      if (io) {
        io.to(`user:${creator._id}`).emit('notification:new', {
          ...notif.toObject(),
          actor: { _id: req.user._id, fullName: req.user.fullName, username: req.user.username },
        });
      }
    }

    res.status(201).json({
      success: true,
      data: {
        transaction,
        checkout,
        split,
      },
    });
  })
);

// --- CREATOR PAYOUTS ---
router.get(
  '/creator/payouts',
  authenticate,
  asyncHandler(async (req, res) => {
    const financials = await computeCreatorFinancials(req.user._id);
    res.json({
      success: true,
      data: {
        availableBalance: financials.availableBalance,
        pendingPayouts: financials.pendingPayouts,
        totalPaidOut: financials.totalPaidOut,
        payoutRequests: financials.payoutRequests,
      },
    });
  })
);

router.post(
  '/creator/payouts',
  authenticate,
  asyncHandler(async (req, res) => {
    const amount = Number(req.body?.amount);
    const currency = String(req.body?.currency || 'USD').toUpperCase();
    const method = String(req.body?.method || 'bank_iban');
    const destinationLabel = String(req.body?.destinationLabel || '').trim();

    if (!Number.isFinite(amount) || amount < 10) {
      throw new ApiError(400, 'Minimum payout amount is 10', 'INVALID_PAYOUT_AMOUNT');
    }
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
      throw new ApiError(400, 'Unsupported currency', 'INVALID_CURRENCY');
    }
    if (!['stripe_connect', 'bank_iban', 'mena_wallet'].includes(method)) {
      throw new ApiError(400, 'Invalid payout method', 'INVALID_PAYOUT_METHOD');
    }
    if (destinationLabel.length < 4) {
      throw new ApiError(400, 'Destination account label is required', 'INVALID_DESTINATION');
    }

    const financials = await computeCreatorFinancials(req.user._id);
    if (amount > financials.availableBalance) {
      throw new ApiError(
        400,
        `Requested amount exceeds available balance (${financials.availableBalance})`,
        'INSUFFICIENT_BALANCE'
      );
    }

    const payout = await PayoutRequest.create({
      creator: req.user._id,
      amount: Number(amount.toFixed(2)),
      currency,
      method,
      destinationLabel: destinationLabel.slice(0, 120),
      status: 'pending',
    });

    res.status(201).json({ success: true, data: payout });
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
    const { tierId, creatorId = null } = req.body || {};

    // Fan subscription to a specific creator
    if (creatorId) {
      if (String(creatorId) === String(req.user._id)) {
        throw new ApiError(400, 'You cannot subscribe to yourself', 'SELF_SUBSCRIBE_FORBIDDEN');
      }
      const creator = await User.findById(creatorId);
      if (!creator || creator.status !== 'active') {
        throw new ApiError(404, 'Creator not found', 'CREATOR_NOT_FOUND');
      }
      if (await isBlockedBetween(req.user._id, creator._id)) {
        throw new ApiError(403, 'Interaction blocked between users', 'USER_BLOCKED');
      }

      const split = calculateSplit(CREATOR_FAN_PRICE_USD);
      const checkout = await paymentService.createCheckoutSession({
        userId: req.user._id,
        amount: CREATOR_FAN_PRICE_USD,
        currency: 'USD',
        kind: 'creator_subscription',
        description: `Monthly Fan Subscription to ${creator.fullName}`,
        metadata: { recipientId: String(creator._id) },
      });

      let sub = null;
      if (checkout.activatedImmediately) {
        sub = await Subscription.findOneAndUpdate(
          { user: req.user._id, creatorTarget: creator._id },
          {
            tier: 'creator_pro',
            status: 'active',
            cancelAtPeriodEnd: false,
            priceMonthly: CREATOR_FAN_PRICE_USD,
            currency: 'USD',
            provider: checkout.provider,
            providerSubscriptionId: checkout.sessionId,
            currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
          { new: true, upsert: true }
        );

        await Transaction.create({
          payer: req.user._id,
          recipient: creator._id,
          kind: 'creator_subscription',
          grossAmount: split.grossAmount,
          platformFee: split.platformFee,
          netAmount: split.netAmount,
          currency: 'USD',
          provider: checkout.provider,
          providerReference: checkout.sessionId,
          status: 'completed',
          message: `Monthly subscription to @${creator.username}`,
        });

        await Notification.create({
          recipient: creator._id,
          actor: req.user._id,
          type: 'system',
          title: `${req.user.fullName} subscribed to your creator channel!`,
          body: `Monthly fan tier ($${CREATOR_FAN_PRICE_USD}) • Net $${split.netAmount}`,
          link: '/creator',
        });
      }

      return res.json({ success: true, data: { subscription: sub, checkout, split } });
    }

    // Platform subscription tier
    const checkout = await paymentService.createCheckoutSession({
      userId: req.user._id,
      tierId,
      kind: 'platform_subscription',
    });

    let sub = null;
    if (checkout.activatedImmediately) {
      sub = await Subscription.findOneAndUpdate(
        { user: req.user._id, creatorTarget: null },
        {
          tier: checkout.tier.id,
          status: 'active',
          cancelAtPeriodEnd: false,
          priceMonthly: checkout.tier.priceMonthly,
          currency: checkout.tier.currency,
          provider: checkout.provider,
          providerSubscriptionId: checkout.sessionId,
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
        { new: true, upsert: true }
      );

      if (checkout.tier.priceMonthly > 0) {
        await Transaction.create({
          payer: req.user._id,
          recipient: null,
          kind: 'platform_subscription',
          grossAmount: checkout.tier.priceMonthly,
          platformFee: checkout.tier.priceMonthly,
          netAmount: 0,
          currency: checkout.tier.currency,
          provider: checkout.provider,
          providerReference: checkout.sessionId,
          status: 'completed',
          message: `Plan: ${checkout.tier.name}`,
        });
      }

      if (tierId === 'creator_pro' && req.user.role === 'verified') {
        await User.findByIdAndUpdate(req.user._id, { role: 'creator', accountType: 'creator' });
      } else if (tierId === 'business' && req.user.role === 'verified') {
        await User.findByIdAndUpdate(req.user._id, { role: 'business', accountType: 'business' });
      }
    }

    res.json({ success: true, data: { subscription: sub, checkout } });
  })
);

router.post(
  '/subscriptions/cancel',
  authenticate,
  asyncHandler(async (req, res) => {
    const creatorId = req.body?.creatorId || null;
    const immediate = Boolean(req.body?.immediate);
    const query = { user: req.user._id, creatorTarget: creatorId };
    const sub = await Subscription.findOne(query);
    if (!sub) {
      throw new ApiError(404, 'Subscription not found', 'SUBSCRIPTION_NOT_FOUND');
    }

    sub.cancelAtPeriodEnd = !immediate;
    if (immediate) {
      sub.status = 'cancelled';
    }
    await sub.save();
    res.json({ success: true, data: sub });
  })
);

// --- SIGNED PAYMENT WEBHOOK (Stripe / Moyasar / Tap) ---
router.post(
  '/webhooks/payments',
  asyncHandler(async (req, res) => {
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const isValid = verifyPaymentWebhookSignature({ rawBody, headers: req.headers });
    if (!isValid) {
      throw new ApiError(401, 'Invalid payment webhook signature', 'INVALID_PAYMENT_SIGNATURE');
    }

    const event = req.body || {};
    const type = event.type || '';
    const obj = event.data?.object || event.data || event;
    const providerReference = String(obj.id || event.id || '').trim();

    if (
      ['checkout.session.completed', 'payment.succeeded', 'invoice.paid'].includes(type) &&
      providerReference
    ) {
      const existing = await Transaction.findOne({ providerReference });
      if (existing) {
        return res.json({ received: true, duplicate: true, transactionId: existing._id });
      }

      const meta = obj.metadata || {};
      const payerId = meta.userId || null;
      const recipientId = meta.recipientId || null;
      const kind = meta.kind || (recipientId ? 'creator_tip' : 'platform_subscription');
      const grossAmount = Number(
        obj.amount_total !== undefined
          ? obj.amount_total / 100
          : obj.amount !== undefined
            ? Number(obj.amount)
            : 0
      );
      const currency = String(obj.currency || 'USD').toUpperCase();
      const provider = ['stripe', 'moyasar', 'tap'].includes(meta.provider)
        ? meta.provider
        : req.headers['stripe-signature']
          ? 'stripe'
          : 'mock';

      if (payerId && grossAmount > 0) {
        const split = recipientId
          ? calculateSplit(grossAmount)
          : { grossAmount, platformFee: grossAmount, netAmount: 0 };

        const tx = await Transaction.create({
          payer: payerId,
          recipient: recipientId || null,
          kind,
          grossAmount: split.grossAmount,
          platformFee: split.platformFee,
          netAmount: split.netAmount,
          currency: SUPPORTED_CURRENCIES.includes(currency) ? currency : 'USD',
          provider,
          providerReference,
          status: 'completed',
          message: String(meta.message || '').slice(0, 240),
        });

        return res.json({ received: true, settled: true, transactionId: tx._id });
      }
    }

    res.json({ received: true, ignored: true });
  })
);

export default router;
