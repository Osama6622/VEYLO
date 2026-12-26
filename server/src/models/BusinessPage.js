import mongoose from 'mongoose';

const businessPageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    handle: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: { type: String, required: true, index: true },
    description: { type: String, maxlength: 1500, default: '' },
    logoUrl: { type: String, default: '' },
    coverUrl: { type: String, default: '' },
    website: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    location: { type: String, default: '' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    followersCount: { type: Number, default: 0 },
    isVerifiedBusiness: { type: Boolean, default: false },
    analytics: {
      pageViews: { type: Number, default: 0 },
      postReach: { type: Number, default: 0 },
      inquiriesCount: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

businessPageSchema.index({ name: 'text', description: 'text', category: 'text' });

export const BusinessPage = mongoose.model('BusinessPage', businessPageSchema);
