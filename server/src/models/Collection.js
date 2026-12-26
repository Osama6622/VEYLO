import mongoose from 'mongoose';

const collectionSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, maxlength: 300, default: '' },
    isPublic: { type: Boolean, default: false },
    isSharedMemory: { type: Boolean, default: false },
    contributors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    itemsCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Collection = mongoose.model('Collection', collectionSchema);
