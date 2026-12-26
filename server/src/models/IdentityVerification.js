import mongoose from 'mongoose';

const identityVerificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: ['sumsub'], default: 'sumsub' },
    providerApplicantId: { type: String, required: true, index: true },
    countryCode: { type: String, uppercase: true, required: true },
    documentType: { type: String, default: '' }, // Metadata only (e.g., NATIONAL_ID, IQAMA, EMIRATES_ID, PASSPORT)
    status: {
      type: String,
      enum: ['not_started', 'pending', 'approved', 'rejected', 'duplicate_review', 'disputed'],
      default: 'pending',
      index: true,
    },
    // Privacy-preserving irreversible HMAC-SHA256 digest (NEVER raw ID number or biometric data)
    identityHash: { type: String, default: undefined },
    duplicateOfUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    livenessPassed: { type: Boolean, default: false },
    documentAuthentic: { type: Boolean, default: false },
    attemptCount: { type: Number, default: 1 },
    reviewNotes: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    disputeReason: { type: String, default: '' },
    disputedAt: { type: Date, default: null },
    consentAcceptedAt: { type: Date, required: true },
    consentVersion: { type: String, default: '2026-01' },
    retentionExpiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

// Enforce at database level that only ONE approved verification record can hold a given identityHash
identityVerificationSchema.index(
  { identityHash: 1 },
  {
    unique: true,
    partialFilterExpression: {
      identityHash: { $type: 'string' },
      status: 'approved',
    },
  }
);

export const IdentityVerification = mongoose.model(
  'IdentityVerification',
  identityVerificationSchema
);
