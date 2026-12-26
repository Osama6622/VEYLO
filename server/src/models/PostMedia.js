import mongoose from 'mongoose';

const postMediaSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null, index: true },
    kind: { type: String, enum: ['image', 'video', 'audio', 'file'], required: true },
    url: { type: String, required: true },
    thumbnailUrl: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    altText: { type: String, maxlength: 300, default: '' },
    durationSeconds: { type: Number, default: 0 },
    processingStatus: { type: String, enum: ['queued', 'processing', 'ready', 'failed'], default: 'ready' },
    provider: { type: String, default: 'local' },
  },
  { timestamps: true }
);

export const PostMedia = mongoose.model('PostMedia', postMediaSchema);
