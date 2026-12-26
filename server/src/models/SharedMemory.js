import mongoose from 'mongoose';

const sharedMemoryItemSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    caption: { type: String, maxlength: 500, default: '' },
    mediaUrl: { type: String, required: true },
    mediaKind: { type: String, enum: ['image', 'video'], default: 'image' },
    capturedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const sharedMemorySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, maxlength: 600, default: '' },
    eventDate: { type: Date, default: Date.now },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    contributors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    privacy: { type: String, enum: ['private', 'contributors', 'circle', 'public'], default: 'contributors' },
    items: [sharedMemoryItemSchema],
  },
  { timestamps: true }
);

export const SharedMemory = mongoose.model('SharedMemory', sharedMemorySchema);
