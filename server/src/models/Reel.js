import mongoose from 'mongoose';

const reelSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    videoUrl: { type: String, required: true },
    coverUrl: { type: String, default: '' },
    caption: { type: String, maxlength: 1000, default: '' },
    audioTitle: { type: String, maxlength: 120, default: 'Original Audio' },
    hashtags: [{ type: String, lowercase: true, trim: true, index: true }],
    durationSeconds: { type: Number, default: 15 },
    trimStart: { type: Number, default: 0 },
    trimEnd: { type: Number, default: 15 },
    remixOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Reel', default: null },
    allowRemix: { type: Boolean, default: true },
    processingStatus: {
      type: String,
      enum: ['queued', 'processing', 'ready', 'failed'],
      default: 'ready',
    },
    moderationStatus: {
      type: String,
      enum: ['approved', 'pending_review', 'rejected'],
      default: 'approved',
      index: true,
    },
    moderationReason: { type: String, maxlength: 500, default: '' },
    moderationCategories: [{ type: String }],
    moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    stats: {
      viewsCount: { type: Number, default: 0 },
      likesCount: { type: Number, default: 0 },
      commentsCount: { type: Number, default: 0 },
      sharesCount: { type: Number, default: 0 },
      savesCount: { type: Number, default: 0 },
    },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

reelSchema.index({ createdAt: -1 });

export const Reel = mongoose.model('Reel', reelSchema);

const reelSaveSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reel: { type: mongoose.Schema.Types.ObjectId, ref: 'Reel', required: true, index: true },
  },
  { timestamps: true }
);

reelSaveSchema.index({ user: 1, reel: 1 }, { unique: true });

export const ReelSave = mongoose.model('ReelSave', reelSaveSchema);
