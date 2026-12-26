import mongoose from 'mongoose';

const circleSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, maxlength: 240, default: '' },
    color: { type: String, default: '#4F46E5' },
    icon: { type: String, default: 'people' },
    membersCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

circleSchema.index({ owner: 1, name: 1 }, { unique: true });

export const Circle = mongoose.model('Circle', circleSchema);
