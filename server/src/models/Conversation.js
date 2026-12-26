import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['direct', 'group'], default: 'direct' },
    name: { type: String, trim: true, maxlength: 100, default: '' },
    avatarUrl: { type: String, default: '' },
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }],
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    isEncrypted: { type: Boolean, default: true },
    disappearingSeconds: { type: Number, default: 0 },
    isRequest: { type: Boolean, default: false },
    lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    lastMessageAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export const Conversation = mongoose.model('Conversation', conversationSchema);
