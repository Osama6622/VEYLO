import mongoose from 'mongoose';

const reactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetType: { type: String, enum: ['post', 'comment', 'story', 'reel', 'message'], required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    type: {
      type: String,
      enum: ['like', 'love', 'insightful', 'celebrate', 'support', 'curious'],
      default: 'like',
    },
  },
  { timestamps: true }
);

reactionSchema.index({ user: 1, targetType: 1, targetId: 1 }, { unique: true });

export const Reaction = mongoose.model('Reaction', reactionSchema);
