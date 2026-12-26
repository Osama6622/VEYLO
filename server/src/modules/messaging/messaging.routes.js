import express from 'express';
import { Conversation, Message, Notification } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { isBlockedBetween } from '../users/users.routes.js';
import { translateText } from '../../services/ai.service.js';

const router = express.Router();

// GET /api/v1/messaging/conversations
router.get(
  '/conversations',
  authenticate,
  asyncHandler(async (req, res) => {
    const conversations = await Conversation.find({ participants: req.user._id })
      .sort({ lastMessageAt: -1 })
      .populate('participants', 'fullName username avatarUrl isVerifiedHuman isOnline lastSeenAt e2eePublicKey')
      .populate('lastMessage');
    res.json({ success: true, data: conversations });
  })
);

// POST /api/v1/messaging/conversations — Create or fetch direct/group conversation
router.post(
  '/conversations',
  authenticate,
  asyncHandler(async (req, res) => {
    const { participantIds = [], type = 'direct', name = '', isEncrypted = true, disappearingSeconds = 0 } =
      req.body || {};

    const uniqueIds = [...new Set([String(req.user._id), ...participantIds.map(String)])];
    if (uniqueIds.length < 2) {
      throw new ApiError(400, 'At least one other participant is required', 'PARTICIPANTS_REQUIRED');
    }

    if (type === 'direct' && uniqueIds.length === 2) {
      const otherId = uniqueIds.find((id) => id !== String(req.user._id));
      if (await isBlockedBetween(req.user._id, otherId)) {
        throw new ApiError(403, 'Cannot message a blocked user', 'USER_BLOCKED');
      }
      const existing = await Conversation.findOne({
        type: 'direct',
        participants: { $all: uniqueIds, $size: 2 },
      }).populate('participants', 'fullName username avatarUrl isVerifiedHuman isOnline lastSeenAt e2eePublicKey');
      if (existing) return res.json({ success: true, data: existing });
    }

    const convo = await Conversation.create({
      type: uniqueIds.length > 2 ? 'group' : type,
      name,
      participants: uniqueIds,
      admins: [req.user._id],
      isEncrypted: Boolean(isEncrypted),
      disappearingSeconds: Number(disappearingSeconds || 0),
    });

    const populated = await Conversation.findById(convo._id).populate(
      'participants',
      'fullName username avatarUrl isVerifiedHuman isOnline lastSeenAt e2eePublicKey'
    );
    res.status(201).json({ success: true, data: populated });
  })
);

// GET /api/v1/messaging/conversations/:id/messages
router.get(
  '/conversations/:id/messages',
  authenticate,
  asyncHandler(async (req, res) => {
    const convo = await Conversation.findOne({
      _id: req.params.id,
      participants: req.user._id,
    });
    if (!convo) throw new ApiError(403, 'Not a participant in this conversation', 'FORBIDDEN');

    const messages = await Message.find({
      conversation: convo._id,
      isDeleted: false,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    })
      .sort({ createdAt: 1 })
      .limit(100)
      .populate('sender', 'fullName username avatarUrl isVerifiedHuman');

    // Mark unread messages as read
    await Message.updateMany(
      { conversation: convo._id, readBy: { $ne: req.user._id } },
      { $addToSet: { readBy: req.user._id } }
    );

    res.json({ success: true, data: messages });
  })
);

// POST /api/v1/messaging/conversations/:id/messages
router.post(
  '/conversations/:id/messages',
  authenticate,
  asyncHandler(async (req, res) => {
    const convo = await Conversation.findOne({
      _id: req.params.id,
      participants: req.user._id,
    });
    if (!convo) throw new ApiError(403, 'Not a participant in this conversation', 'FORBIDDEN');

    if (convo.type === 'direct') {
      const other = convo.participants.find((p) => String(p) !== String(req.user._id));
      if (other && (await isBlockedBetween(req.user._id, other))) {
        throw new ApiError(403, 'Cannot message a blocked user', 'USER_BLOCKED');
      }
    }

    const { content = '', kind = 'text', mediaUrl = '', isEncrypted = false, ciphertext = '', iv = '', replyTo = null } =
      req.body || {};

    if (!content && !ciphertext && !mediaUrl) {
      throw new ApiError(400, 'Message content or media is required', 'EMPTY_MESSAGE');
    }

    const expiresAt =
      convo.disappearingSeconds > 0 ? new Date(Date.now() + convo.disappearingSeconds * 1000) : null;

    const message = await Message.create({
      conversation: convo._id,
      sender: req.user._id,
      kind,
      content: isEncrypted ? '' : content,
      isEncrypted: Boolean(isEncrypted),
      ciphertext,
      iv,
      mediaUrl,
      replyTo,
      readBy: [req.user._id],
      expiresAt,
    });

    convo.lastMessage = message._id;
    convo.lastMessageAt = new Date();
    await convo.save();

    const populated = await Message.findById(message._id).populate(
      'sender',
      'fullName username avatarUrl isVerifiedHuman'
    );

    // Emit over Socket.IO if available
    const io = req.app.get('io');
    if (io) {
      io.to(`convo:${convo._id}`).emit('message:new', populated);
    }

    // Notify other participants
    for (const pId of convo.participants) {
      if (String(pId) !== String(req.user._id)) {
        await Notification.create({
          recipient: pId,
          actor: req.user._id,
          type: 'message',
          title: `New message from ${req.user.fullName}`,
          body: isEncrypted ? 'Encrypted message' : content.slice(0, 80),
          link: '/messages',
        });
      }
    }

    res.status(201).json({ success: true, data: populated });
  })
);

// POST /api/v1/messaging/messages/:messageId/translate
router.post(
  '/messages/:messageId/translate',
  authenticate,
  asyncHandler(async (req, res) => {
    const msg = await Message.findById(req.params.messageId);
    if (!msg) throw new ApiError(404, 'Message not found', 'MESSAGE_NOT_FOUND');
    if (msg.isEncrypted) {
      throw new ApiError(
        400,
        'End-to-end encrypted messages cannot be translated server-side',
        'E2EE_UNSUPPORTED'
      );
    }
    const result = await translateText({
      text: msg.content,
      targetLang: req.body?.targetLang || 'en',
    });
    res.json({ success: true, data: result });
  })
);

// DELETE /api/v1/messaging/messages/:messageId
router.delete(
  '/messages/:messageId',
  authenticate,
  asyncHandler(async (req, res) => {
    const msg = await Message.findOne({ _id: req.params.messageId, sender: req.user._id });
    if (!msg) throw new ApiError(404, 'Message not found or not yours', 'FORBIDDEN');
    msg.isDeleted = true;
    msg.content = '';
    msg.ciphertext = '';
    await msg.save();
    res.json({ success: true });
  })
);

export default router;
