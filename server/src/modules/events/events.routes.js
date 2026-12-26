import express from 'express';
import { Event, SharedMemory } from '../../models/index.js';
import { authenticate, optionalAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';

const router = express.Router();

// GET /api/v1/events
router.get(
  '/',
  optionalAuth,
  asyncHandler(async (_req, res) => {
    const events = await Event.find()
      .sort({ startsAt: 1 })
      .limit(40)
      .populate('organizer', 'fullName username avatarUrl isVerifiedHuman')
      .populate('group', 'name slug');
    res.json({ success: true, data: events });
  })
);

// POST /api/v1/events
router.post(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { title, description = '', startsAt, location = 'Online', isOnline = true, isPaid = false, ticketPrice = 0, groupId = null } =
      req.body || {};
    if (!title || !startsAt) throw new ApiError(400, 'Title and start date are required', 'INVALID_EVENT');
    const event = await Event.create({
      title,
      description,
      startsAt: new Date(startsAt),
      location,
      isOnline: Boolean(isOnline),
      isPaid: Boolean(isPaid),
      ticketPrice: Number(ticketPrice || 0),
      organizer: req.user._id,
      group: groupId,
      attendees: [req.user._id],
      attendeesCount: 1,
    });
    res.status(201).json({ success: true, data: event });
  })
);

// POST /api/v1/events/:eventId/rsvp
router.post(
  '/:eventId/rsvp',
  authenticate,
  asyncHandler(async (req, res) => {
    const event = await Event.findById(req.params.eventId);
    if (!event) throw new ApiError(404, 'Event not found', 'EVENT_NOT_FOUND');
    const attending = event.attendees.some((id) => String(id) === String(req.user._id));
    if (attending) {
      event.attendees = event.attendees.filter((id) => String(id) !== String(req.user._id));
    } else {
      event.attendees.push(req.user._id);
    }
    event.attendeesCount = event.attendees.length;
    await event.save();
    res.json({ success: true, data: { attending: !attending, attendeesCount: event.attendeesCount } });
  })
);

// SHARED MEMORIES (Signature VEYLO Feature #8)
router.get(
  '/memories/list',
  authenticate,
  asyncHandler(async (req, res) => {
    const memories = await SharedMemory.find({
      $or: [{ creator: req.user._id }, { contributors: req.user._id }, { privacy: 'public' }],
    })
      .sort({ eventDate: -1 })
      .populate('creator', 'fullName username avatarUrl isVerifiedHuman')
      .populate('contributors', 'fullName username avatarUrl')
      .populate('items.author', 'fullName username avatarUrl');
    res.json({ success: true, data: memories });
  })
);

router.post(
  '/memories',
  authenticate,
  asyncHandler(async (req, res) => {
    const { title, description = '', eventDate, privacy = 'contributors', contributors = [] } = req.body || {};
    if (!title) throw new ApiError(400, 'Memory title is required', 'INVALID_MEMORY');
    const memory = await SharedMemory.create({
      title,
      description,
      eventDate: eventDate ? new Date(eventDate) : new Date(),
      privacy,
      creator: req.user._id,
      contributors: [...new Set([req.user._id, ...contributors])],
      items: [],
    });
    res.status(201).json({ success: true, data: memory });
  })
);

router.post(
  '/memories/:memoryId/items',
  authenticate,
  asyncHandler(async (req, res) => {
    const memory = await SharedMemory.findById(req.params.memoryId);
    if (!memory) throw new ApiError(404, 'Shared memory not found', 'NOT_FOUND');
    const allowed =
      String(memory.creator) === String(req.user._id) ||
      memory.contributors.some((c) => String(c) === String(req.user._id));
    if (!allowed) throw new ApiError(403, 'Not a contributor to this memory', 'FORBIDDEN');

    memory.items.push({
      author: req.user._id,
      caption: req.body.caption || '',
      mediaUrl: req.body.mediaUrl || 'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=800',
      mediaKind: req.body.mediaKind || 'image',
    });
    await memory.save();
    res.status(201).json({ success: true, data: memory });
  })
);

export default router;
