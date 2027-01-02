import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema(
  {
    payer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    kind: {
      type: String,
      enum: ['platform_subscription', 'creator_subscription', 'creator_tip', 'payout'],
      required: true,
      index: true,
    },
    grossAmount: { type: Number, required: true, min: 0 },
    platformFee: { type: Number, default: 0, min: 0 },
    netAmount: { type: Number, required: true, min: 0 },
    currency: {
      type: String,
      enum: ['USD', 'SAR', 'AED', 'EGP', 'EUR', 'GBP'],
      default: 'USD',
    },
    provider: {
      type: String,
      enum: ['mock', 'stripe', 'moyasar', 'tap'],
      default: 'mock',
    },
    providerReference: { type: String, default: undefined },
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'refunded'],
      default: 'completed',
      index: true,
    },
    message: { type: String, maxlength: 240, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

transactionSchema.index(
  { providerReference: 1 },
  {
    unique: true,
    partialFilterExpression: { providerReference: { $type: 'string' } },
  }
);
transactionSchema.index({ recipient: 1, createdAt: -1 });

export const Transaction = mongoose.model('Transaction', transactionSchema);
