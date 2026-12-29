import mongoose from 'mongoose';

const moderationActionSchema = new mongoose.Schema(
  {
    moderator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetType: { type: String, required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    report: { type: mongoose.Schema.Types.ObjectId, ref: 'Report', default: null },
    action: {
      type: String,
      enum: [
        'warn',
        'remove_content',
        'suspend_user',
        'ban_user',
        'restore',
        'approve_identity',
        'reject_identity',
        'approve_reel',
        'reject_reel',
        'dismiss',
      ],
      required: true,
    },
    reason: { type: String, maxlength: 1000, default: '' },
  },
  { timestamps: true }
);

export const ModerationAction = mongoose.model('ModerationAction', moderationActionSchema);
