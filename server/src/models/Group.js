import mongoose from 'mongoose';

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, maxlength: 1000, default: '' },
    category: { type: String, default: 'General', index: true },
    coverUrl: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    privacy: { type: String, enum: ['public', 'private'], default: 'public', index: true },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rules: [{ title: String, description: String }],
    pinnedAnnouncement: { type: String, maxlength: 600, default: '' },
    membersCount: { type: Number, default: 1 },
    postsCount: { type: Number, default: 0 },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

groupSchema.index({ name: 'text', description: 'text', category: 'text' });

export const Group = mongoose.model('Group', groupSchema);
