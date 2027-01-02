import mongoose from 'mongoose';

const payoutRequestSchema = new mongoose.Schema(
  {
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 10 },
    currency: {
      type: String,
      enum: ['USD', 'SAR', 'AED', 'EGP', 'EUR', 'GBP'],
      default: 'USD',
    },
    method: {
      type: String,
      enum: ['stripe_connect', 'bank_iban', 'mena_wallet'],
      default: 'bank_iban',
    },
    destinationLabel: { type: String, required: true, trim: true, maxlength: 120 },
    status: {
      type: String,
      enum: ['pending', 'approved', 'paid', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewNotes: { type: String, maxlength: 300, default: '' },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

payoutRequestSchema.index({ creator: 1, createdAt: -1 });

export const PayoutRequest = mongoose.model('PayoutRequest', payoutRequestSchema);
