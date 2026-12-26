import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { logger } from '../config/logger.js';

export function initSockets(io) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || '';
      if (!token) return next(new Error('Unauthorized'));
      const payload = jwt.verify(token, env.jwtAccessSecret);
      socket.userId = payload.sub;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.userId;
    socket.join(`user:${userId}`);
    await User.findByIdAndUpdate(userId, { isOnline: true, lastSeenAt: new Date() }).catch(() => {});
    io.emit('presence:update', { userId, isOnline: true });

    socket.on('conversation:join', (convoId) => {
      socket.join(`convo:${convoId}`);
    });

    socket.on('typing:start', ({ conversationId }) => {
      socket.to(`convo:${conversationId}`).emit('typing:start', { conversationId, userId });
    });

    socket.on('typing:stop', ({ conversationId }) => {
      socket.to(`convo:${conversationId}`).emit('typing:stop', { conversationId, userId });
    });

    // WebRTC Voice/Video/Group Call Signaling
    socket.on('call:offer', ({ toUserId, offer, callType }) => {
      io.to(`user:${toUserId}`).emit('call:offer', { fromUserId: userId, offer, callType });
    });

    socket.on('call:answer', ({ toUserId, answer }) => {
      io.to(`user:${toUserId}`).emit('call:answer', { fromUserId: userId, answer });
    });

    socket.on('call:ice-candidate', ({ toUserId, candidate }) => {
      io.to(`user:${toUserId}`).emit('call:ice-candidate', { fromUserId: userId, candidate });
    });

    socket.on('call:end', ({ toUserId }) => {
      io.to(`user:${toUserId}`).emit('call:end', { fromUserId: userId });
    });

    socket.on('disconnect', async () => {
      await User.findByIdAndUpdate(userId, { isOnline: false, lastSeenAt: new Date() }).catch(() => {});
      io.emit('presence:update', { userId, isOnline: false });
      logger.debug({ userId }, 'Socket disconnected');
    });
  });
}
