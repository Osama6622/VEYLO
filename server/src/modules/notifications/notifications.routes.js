import express from 'express';
import { env } from '../../config/env.js';
import { Notification, PushSubscription } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { deliveryService } from '../../services/notification-delivery.service.js';

const router = express.Router();

// GET /api/v1/notifications
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const category = req.query.category;
    const query = { recipient: req.user._id };
    if (category && category !== 'all') query.type = category;

    const [items, unreadCount] = await Promise.all([
      Notification.find(query)
        .sort({ createdAt: -1 })
        .limit(60)
        .populate('actor', 'fullName username avatarUrl isVerifiedHuman'),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
    ]);

    res.json({ success: true, data: { items, unreadCount } });
  })
);

// GET /api/v1/notifications/push/vapid-key
router.get(
  '/push/vapid-key',
  authenticate,
  (_req, res) => {
    res.json({
      success: true,
      data: {
        provider: env.delivery.push.provider,
        enabled: env.delivery.push.provider === 'webpush' && Boolean(env.delivery.push.vapidPublicKey),
        publicKey: env.delivery.push.vapidPublicKey || '',
      },
    });
  }
);

// POST /api/v1/notifications/push/subscribe
router.post(
  '/push/subscribe',
  authenticate,
  asyncHandler(async (req, res) => {
    const { endpoint, keys = {} } = req.body || {};
    if (!endpoint || typeof endpoint !== 'string') {
      throw new ApiError(400, 'Push subscription endpoint is required', 'INVALID_SUBSCRIPTION');
    }
    const sub = await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        user: req.user._id,
        endpoint,
        keys: { p256dh: String(keys.p256dh || ''), auth: String(keys.auth || '') },
        userAgent: req.headers['user-agent'] || '',
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.status(201).json({ success: true, data: { id: sub._id, endpoint: sub.endpoint } });
  })
);

// DELETE /api/v1/notifications/push/subscribe
router.delete(
  '/push/subscribe',
  authenticate,
  asyncHandler(async (req, res) => {
    const endpoint = req.body?.endpoint || req.query?.endpoint;
    if (endpoint) {
      await PushSubscription.deleteOne({ user: req.user._id, endpoint: String(endpoint) });
    } else {
      await PushSubscription.deleteMany({ user: req.user._id });
    }
    res.json({ success: true });
  })
);

// POST /api/v1/notifications/push/test
router.post(
  '/push/test',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await deliveryService.sendPush({
      userId: req.user._id,
      title: 'VEYLO Browser Push Active',
      body: 'Real-time notifications are working cleanly.',
      link: '/notifications',
    });
    res.json({ success: true, data: result });
  })
);

// PATCH /api/v1/notifications/:id/read
router.patch(
  '/:id/read',
  authenticate,
  asyncHandler(async (req, res) => {
    await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { isRead: true }
    );
    res.json({ success: true });
  })
);

// POST /api/v1/notifications/read-all
router.post(
  '/read-all',
  authenticate,
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ recipient: req.user._id, isRead: false }, { isRead: true });
    res.json({ success: true });
  })
);

// DELETE /api/v1/notifications/:id
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    await Notification.findOneAndDelete({ _id: req.params.id, recipient: req.user._id });
    res.json({ success: true });
  })
);

export default router;
