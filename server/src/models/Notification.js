import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    type: {
      type: String,
      enum: [
        'like',
        'comment',
        'reply',
        'follow',
        'mention',
        'repost',
        'message',
        'group_invite',
        'event',
        'business',
        'identity',
        'security',
        'system',
      ],
      required: true,
      index: true,
    },
    title: { type: String, required: true, maxlength: 160 },
    body: { type: String, maxlength: 500, default: '' },
    link: { type: String, default: '' },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
