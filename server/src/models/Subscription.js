import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tier: {
      type: String,
      enum: ['free', 'premium', 'creator_pro', 'business'],
      default: 'free',
    },
    creatorTarget: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: ['active', 'cancelled', 'past_due', 'trialing'], default: 'active' },
    priceMonthly: { type: Number, default: 0 },
    currency: { type: String, default: 'USD' },
    provider: { type: String, default: 'mock' },
    providerCustomerId: { type: String, default: '' },
    providerSubscriptionId: { type: String, default: '' },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    currentPeriodEnd: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
