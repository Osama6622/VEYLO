import express from 'express';
import { UserSettings } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../../middleware/error.middleware.js';

const router = express.Router();

// GET /api/v1/wellbeing
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    let settings = await UserSettings.findOne({ user: req.user._id });
    if (!settings) settings = await UserSettings.create({ user: req.user._id });

    const today = new Date().toISOString().slice(0, 10);
    if (settings.wellbeing.usageDate !== today) {
      settings.wellbeing.usageDate = today;
      settings.wellbeing.dailyUsageMinutes = 0;
      await settings.save();
    }

    res.json({
      success: true,
      data: {
        wellbeing: settings.wellbeing,
        feedRules: settings.feedRules,
      },
    });
  })
);

// POST /api/v1/wellbeing/heartbeat — Log active usage minutes
router.post(
  '/heartbeat',
  authenticate,
  asyncHandler(async (req, res) => {
    const minutes = Math.min(Math.max(Number(req.body?.minutes || 1), 1), 15);
    const today = new Date().toISOString().slice(0, 10);
    let settings = await UserSettings.findOne({ user: req.user._id });
    if (!settings) settings = await UserSettings.create({ user: req.user._id });

    if (settings.wellbeing.usageDate !== today) {
      settings.wellbeing.usageDate = today;
      settings.wellbeing.dailyUsageMinutes = minutes;
    } else {
      settings.wellbeing.dailyUsageMinutes += minutes;
    }
    await settings.save();

    const limitReached =
      settings.wellbeing.dailyLimitMinutes > 0 &&
      settings.wellbeing.dailyUsageMinutes >= settings.wellbeing.dailyLimitMinutes;
    const breakReminderMinutes = Number(settings.wellbeing.breakReminderMinutes || 0);
    const breakDue =
      breakReminderMinutes > 0 &&
      settings.wellbeing.dailyUsageMinutes > 0 &&
      settings.wellbeing.dailyUsageMinutes % breakReminderMinutes === 0;

    res.json({
      success: true,
      data: {
        dailyUsageMinutes: settings.wellbeing.dailyUsageMinutes,
        dailyLimitMinutes: settings.wellbeing.dailyLimitMinutes,
        breakReminderMinutes,
        limitReached,
        breakDue,
      },
    });
  })
);

// PATCH /api/v1/wellbeing
router.patch(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    let settings = await UserSettings.findOne({ user: req.user._id });
    if (!settings) settings = await UserSettings.create({ user: req.user._id });

    settings.wellbeing = { ...settings.wellbeing.toObject(), ...(req.body.wellbeing || req.body) };
    if (req.body.chronologicalOnly !== undefined) {
      settings.feedRules.chronologicalOnly = Boolean(req.body.chronologicalOnly);
    }
    await settings.save();
    res.json({ success: true, data: settings.wellbeing });
  })
);

export default router;
