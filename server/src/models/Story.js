import mongoose from 'mongoose';

const storySchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mediaKind: { type: String, enum: ['image', 'video', 'text'], default: 'image' },
    mediaUrl: { type: String, default: '' },
    caption: { type: String, maxlength: 500, default: '' },
    backgroundColor: { type: String, default: '#4F46E5' },
    privacy: { type: String, enum: ['public', 'followers', 'close_friends'], default: 'followers' },
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    isHighlight: { type: Boolean, default: false },
    highlightTitle: { type: String, maxlength: 50, default: '' },
    viewsCount: { type: Number, default: 0 },
    reactionsCount: { type: Number, default: 0 },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
      index: true,
    },
  },
  { timestamps: true }
);

export const Story = mongoose.model('Story', storySchema);
