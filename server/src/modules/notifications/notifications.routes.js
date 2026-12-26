import express from 'express';
import { Notification } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../../middleware/error.middleware.js';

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
