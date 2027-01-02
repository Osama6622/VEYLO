import express from 'express';
import { Conversation, Message, Notification } from '../../models/index.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { asyncHandler, ApiError } from '../../middleware/error.middleware.js';
import { upload } from '../../middleware/upload.middleware.js';
import { mediaService } from '../../services/media.service.js';
import { isBlockedBetween } from '../users/users.routes.js';
import { translateText } from '../../services/ai.service.js';
import { buildIceServersConfig } from '../../services/webrtc.service.js';

const router = express.Router();

function populateMessage(query) {
  return query
    .populate('sender', 'fullName username avatarUrl isVerifiedHuman')
    .populate({
      path: 'replyTo',
      select: 'content kind mediaUrl isEncrypted sender isDeleted',
      populate: { path: 'sender', select: 'fullName username' },
    });
}

function emitToParticipants(io, participants, event, payload) {
  if (!io) return;
  for (const pId of participants || []) {
    io.to(`user:${pId}`).emit(event, payload);
  }
}

// GET /api/v1/messaging/ice-servers — Dynamic WebRTC STUN/TURN config with ephemeral auth
router.get(
  '/ice-servers',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: buildIceServersConfig(req.user._id),
    });
  })
);

// GET /api/v1/messaging/unread-count
router.get(
  '/unread-count',
  authenticate,
  asyncHandler(async (req, res) => {
    const convos = await Conversation.find({ participants: req.user._id }).select('_id');
    const convoIds = convos.map((c) => c._id);
    const totalUnread =
      convoIds.length > 0
        ? await Message.countDocuments({
            conversation: { $in: convoIds },
            isDeleted: false,
            sender: { $ne: req.user._id },
            readBy: { $ne: req.user._id },
          })
        : 0;
    res.json({ success: true, data: { totalUnread } });
  })
);

// GET /api/v1/messaging/search?q= — Server-side search (strictly excludes E2EE ciphertexts)
router.get(
  '/search',
  authenticate,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.json({ success: true, data: { messages: [] } });
    }
    const convos = await Conversation.find({ participants: req.user._id }).select('_id');
    const convoIds = convos.map((c) => c._id);
    if (convoIds.length === 0) {
      return res.json({ success: true, data: { messages: [] } });
    }
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const messages = await Message.find({
      conversation: { $in: convoIds },
      isEncrypted: false,
      isDeleted: false,
      content: regex,
    })
      .sort({ createdAt: -1 })
      .limit(25)
      .populate('sender', 'fullName username avatarUrl isVerifiedHuman');

    res.json({ success: true, data: { messages } });
  })
);

// GET /api/v1/messaging/conversations
router.get(
  '/conversations',
  authenticate,
  asyncHandler(async (req, res) => {
    const conversations = await Conversation.find({ participants: req.user._id })
      .sort({ lastMessageAt: -1 })
      .populate('participants', 'fullName username avatarUrl isVerifiedHuman isOnline lastSeenAt e2eePublicKey')
      .populate('lastMessage');

    const enriched = await Promise.all(
      conversations.map(async (c) => {
        const unreadCount = await Message.countDocuments({
          conversation: c._id,
          isDeleted: false,
          sender: { $ne: req.user._id },
          readBy: { $ne: req.user._id },
        });
        return { ...c.toObject(), unreadCount };
      })
    );

    res.json({ success: true, data: enriched });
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
      })
        .populate('participants', 'fullName username avatarUrl isVerifiedHuman isOnline lastSeenAt e2eePublicKey')
        .populate('lastMessage');
      if (existing) {
        return res.json({ success: true, data: { ...existing.toObject(), unreadCount: 0 } });
      }
    }

    const convo = await Conversation.create({
      type: uniqueIds.length > 2 ? 'group' : type,
      name: String(name || '').trim().slice(0, 100),
      participants: uniqueIds,
      admins: [req.user._id],
      isEncrypted: Boolean(isEncrypted),
      disappearingSeconds: Math.max(0, Number(disappearingSeconds || 0)),
    });

    const populated = await Conversation.findById(convo._id).populate(
      'participants',
      'fullName username avatarUrl isVerifiedHuman isOnline lastSeenAt e2eePublicKey'
    );
    const payload = { ...populated.toObject(), unreadCount: 0 };
    emitToParticipants(req.app.get('io'), convo.participants, 'conversation:new', payload);
    res.status(201).json({ success: true, data: payload });
  })
);

// PATCH /api/v1/messaging/conversations/:id — Update name, E2EE toggle, disappearing timer
router.patch(
  '/conversations/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const convo = await Conversation.findOne({
      _id: req.params.id,
      participants: req.user._id,
    });
    if (!convo) throw new ApiError(403, 'Not a participant in this conversation', 'FORBIDDEN');

    if (typeof req.body?.isEncrypted === 'boolean') {
      convo.isEncrypted = req.body.isEncrypted;
    }
    if (req.body?.disappearingSeconds !== undefined) {
      convo.disappearingSeconds = Math.max(0, Number(req.body.disappearingSeconds || 0));
    }
    if (req.body?.name !== undefined) {
      convo.name = String(req.body.name || '').trim().slice(0, 100);
    }
    await convo.save();

    const populated = await Conversation.findById(convo._id)
      .populate('participants', 'fullName username avatarUrl isVerifiedHuman isOnline lastSeenAt e2eePublicKey')
      .populate('lastMessage');
    emitToParticipants(req.app.get('io'), convo.participants, 'conversation:updated', populated);

    res.json({ success: true, data: populated });
  })
);

// POST /api/v1/messaging/upload — Upload image/video/file/voice note attachment for chat
router.post(
  '/upload',
  authenticate,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const media = await mediaService.processUpload(req.file);
    if (!media) {
      throw new ApiError(400, 'File is required', 'FILE_REQUIRED');
    }
    const kind =
      req.body?.isVoice === 'true' || media.kind === 'audio' ? 'voice' : media.kind;
    res.status(201).json({
      success: true,
      data: { ...media, kind },
    });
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

    const messages = await populateMessage(
      Message.find({
        conversation: convo._id,
        isDeleted: false,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      })
        .sort({ createdAt: 1 })
        .limit(100)
    );

    // Mark unread messages as read and notify participants
    const updateRes = await Message.updateMany(
      { conversation: convo._id, readBy: { $ne: req.user._id } },
      { $addToSet: { readBy: req.user._id } }
    );

    const io = req.app.get('io');
    if (io && (updateRes.modifiedCount || 0) > 0) {
      emitToParticipants(io, convo.participants, 'messages:read', {
        conversationId: String(convo._id),
        readerId: String(req.user._id),
      });
    }

    const viewerId = String(req.user._id);
    const enrichedMessages = messages.map((m) => {
      const obj = m.toObject();
      const readSet = new Set((obj.readBy || []).map(String));
      readSet.add(viewerId);
      return { ...obj, readBy: [...readSet] };
    });

    res.json({ success: true, data: enrichedMessages });
  })
);

// POST /api/v1/messaging/conversations/:id/read
router.post(
  '/conversations/:id/read',
  authenticate,
  asyncHandler(async (req, res) => {
    const convo = await Conversation.findOne({
      _id: req.params.id,
      participants: req.user._id,
    });
    if (!convo) throw new ApiError(403, 'Not a participant in this conversation', 'FORBIDDEN');

    await Message.updateMany(
      { conversation: convo._id, readBy: { $ne: req.user._id } },
      { $addToSet: { readBy: req.user._id } }
    );

    emitToParticipants(req.app.get('io'), convo.participants, 'messages:read', {
      conversationId: String(convo._id),
      readerId: String(req.user._id),
    });

    res.json({ success: true });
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
      replyTo: replyTo || null,
      readBy: [req.user._id],
      expiresAt,
    });

    convo.lastMessage = message._id;
    convo.lastMessageAt = new Date();
    await convo.save();

    const populated = await populateMessage(Message.findById(message._id));

    // Emit over Socket.IO to every participant's personal room for live thread & badge updates
    const io = req.app.get('io');
    emitToParticipants(io, convo.participants, 'message:new', populated);

    // Notify other participants
    for (const pId of convo.participants) {
      if (String(pId) !== String(req.user._id)) {
        const notif = await Notification.create({
          recipient: pId,
          actor: req.user._id,
          type: 'message',
          title: `New message from ${req.user.fullName}`,
          body: isEncrypted ? 'Encrypted message' : content.slice(0, 80) || mediaUrl,
          link: `/messages?conversation=${convo._id}`,
        });
        if (io) {
          io.to(`user:${pId}`).emit('notification:new', notif);
        }
      }
    }

    res.status(201).json({ success: true, data: populated });
  })
);

// POST /api/v1/messaging/messages/:messageId/react — Toggle emoji reaction on message
router.post(
  '/messages/:messageId/react',
  authenticate,
  asyncHandler(async (req, res) => {
    const emoji = String(req.body?.emoji || '').trim();
    if (!emoji || emoji.length > 16) {
      throw new ApiError(400, 'Valid emoji reaction is required', 'INVALID_REACTION');
    }

    const msg = await Message.findById(req.params.messageId);
    if (!msg || msg.isDeleted) {
      throw new ApiError(404, 'Message not found', 'MESSAGE_NOT_FOUND');
    }

    const convo = await Conversation.findOne({
      _id: msg.conversation,
      participants: req.user._id,
    });
    if (!convo) throw new ApiError(403, 'Not a participant in this conversation', 'FORBIDDEN');

    const userId = String(req.user._id);
    const existingIdx = (msg.reactions || []).findIndex((r) => String(r.user) === userId);
    if (existingIdx !== -1) {
      if (msg.reactions[existingIdx].emoji === emoji) {
        msg.reactions.splice(existingIdx, 1);
      } else {
        msg.reactions[existingIdx].emoji = emoji;
      }
    } else {
      msg.reactions.push({ user: req.user._id, emoji });
    }
    await msg.save();

    const populated = await populateMessage(Message.findById(msg._id));
    emitToParticipants(req.app.get('io'), convo.participants, 'message:updated', populated);

    res.json({ success: true, data: populated });
  })
);

// PATCH /api/v1/messaging/messages/:messageId — Edit own message (supports E2EE ciphertext)
router.patch(
  '/messages/:messageId',
  authenticate,
  asyncHandler(async (req, res) => {
    const msg = await Message.findOne({
      _id: req.params.messageId,
      sender: req.user._id,
      isDeleted: false,
    });
    if (!msg) throw new ApiError(404, 'Message not found or not yours', 'FORBIDDEN');

    const convo = await Conversation.findById(msg.conversation);
    if (!convo) throw new ApiError(404, 'Conversation not found', 'NOT_FOUND');

    if (req.body?.isEncrypted) {
      const ciphertext = String(req.body?.ciphertext || '');
      const iv = String(req.body?.iv || '');
      if (!ciphertext || !iv) {
        throw new ApiError(400, 'Encrypted ciphertext and iv are required', 'EMPTY_MESSAGE');
      }
      msg.content = '';
      msg.isEncrypted = true;
      msg.ciphertext = ciphertext;
      msg.iv = iv;
    } else {
      const nextContent = String(req.body?.content || '').trim();
      if (!nextContent) {
        throw new ApiError(400, 'Message content cannot be empty', 'EMPTY_MESSAGE');
      }
      msg.content = nextContent;
      msg.isEncrypted = false;
      msg.ciphertext = '';
      msg.iv = '';
    }
    msg.isEdited = true;
    await msg.save();

    const populated = await populateMessage(Message.findById(msg._id));
    emitToParticipants(req.app.get('io'), convo.participants, 'message:updated', populated);

    res.json({ success: true, data: populated });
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
    msg.iv = '';
    await msg.save();

    const convo = await Conversation.findById(msg.conversation);
    if (convo) {
      emitToParticipants(req.app.get('io'), convo.participants, 'message:deleted', {
        messageId: String(msg._id),
        conversationId: String(msg.conversation),
      });
    }

    res.json({ success: true });
  })
);

export default router;
