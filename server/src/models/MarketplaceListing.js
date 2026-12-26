import mongoose from 'mongoose';

const marketplaceListingSchema = new mongoose.Schema(
  {
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessPage: { type: mongoose.Schema.Types.ObjectId, ref: 'BusinessPage', default: null },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, required: true, maxlength: 3000 },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'USD', uppercase: true },
    category: { type: String, required: true, index: true },
    condition: { type: String, enum: ['new', 'like_new', 'good', 'fair'], default: 'new' },
    images: [{ type: String }],
    location: { type: String, default: '' },
    inventoryCount: { type: Number, default: 1, min: 0 },
    status: {
      type: String,
      enum: ['active', 'sold', 'paused', 'removed'],
      default: 'active',
      index: true,
    },
    savedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    verifiedSeller: { type: Boolean, default: false },
  },
  { timestamps: true }
);

marketplaceListingSchema.index({ title: 'text', description: 'text', category: 'text' });

export const MarketplaceListing = mongoose.model('MarketplaceListing', marketplaceListingSchema);
