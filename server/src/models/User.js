import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9_.-]{3,30}$/,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phoneNumber: { type: String, trim: true, default: '' },
    phoneVerified: { type: Boolean, default: false },
    countryCode: { type: String, uppercase: true, trim: true, default: 'US' },
    passwordHash: { type: String, required: true, select: false },

    role: {
      type: String,
      enum: ['guest', 'unverified', 'verified', 'creator', 'business', 'moderator', 'admin'],
      default: 'unverified',
      index: true,
    },
    accountType: {
      type: String,
      enum: ['personal', 'creator', 'business', 'organization'],
      default: 'personal',
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'banned', 'deleted'],
      default: 'active',
      index: true,
    },

    // VEYLO Human ID metadata (NO raw ID images, NO raw national ID numbers, NO biometrics)
    isVerifiedHuman: { type: Boolean, default: false, index: true },
    verificationStatus: {
      type: String,
      enum: ['not_started', 'pending', 'approved', 'rejected', 'duplicate_review', 'disputed'],
      default: 'not_started',
      index: true,
    },
    identityHash: { type: String, default: undefined, select: false },
    verifiedAt: { type: Date, default: null },
    privacyConsentAcceptedAt: { type: Date, default: null },
    privacyConsentVersion: { type: String, default: '2026-01' },

    // Profile fields
    avatarUrl: { type: String, default: '' },
    coverUrl: { type: String, default: '' },
    bio: { type: String, maxlength: 500, default: '' },
    location: { type: String, maxlength: 100, default: '' },
    website: { type: String, maxlength: 200, default: '' },
    interests: [{ type: String, lowercase: true, trim: true }],
    pinnedPostId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
    profileTheme: { type: String, default: 'indigo' },

    // Privacy & Social Graph counters
    isPrivate: { type: Boolean, default: false },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    invitesCount: { type: Number, default: 0 },
    stats: {
      followersCount: { type: Number, default: 0 },
      followingCount: { type: Number, default: 0 },
      postsCount: { type: Number, default: 0 },
    },

    // Contribution Reputation (optional, never social credit score)
    reputation: {
      enabled: { type: Boolean, default: true },
      score: { type: Number, default: 0 },
      helpfulAnswers: { type: Number, default: 0 },
      citedSources: { type: Number, default: 0 },
      constructiveContributions: { type: Number, default: 0 },
    },

    // Security & E2EE
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, select: false, default: '' },
    e2eePublicKey: { type: String, default: '' },
    lastSeenAt: { type: Date, default: Date.now },
    isOnline: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Database-enforced 1:1 uniqueness: One verified real-world identity = One account
userSchema.index(
  { identityHash: 1 },
  {
    unique: true,
    partialFilterExpression: { identityHash: { $type: 'string' } },
  }
);
userSchema.index({ fullName: 'text', username: 'text', bio: 'text' });

export const User = mongoose.model('User', userSchema);
