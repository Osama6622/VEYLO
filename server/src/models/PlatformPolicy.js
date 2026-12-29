import mongoose from 'mongoose';

const platformPolicySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    blockNudityAndPorn: { type: Boolean, default: true },
    blockDanceContent: { type: Boolean, default: true },
    enforcementMode: {
      type: String,
      enum: ['block', 'review'],
      default: 'block',
    },
    requireManualReviewAll: { type: Boolean, default: false },
    customBlockedKeywords: [{ type: String, lowercase: true, trim: true }],
    visionModerationThreshold: { type: Number, default: 0.7, min: 0.1, max: 0.99 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const PlatformPolicy = mongoose.model('PlatformPolicy', platformPolicySchema);

export const DEFAULT_REEL_SAFETY_POLICY = {
  key: 'reel_safety',
  blockNudityAndPorn: true,
  blockDanceContent: true,
  enforcementMode: 'block',
  requireManualReviewAll: false,
  customBlockedKeywords: [],
  visionModerationThreshold: 0.7,
};

export async function getReelSafetyPolicy() {
  const doc = await PlatformPolicy.findOne({ key: 'reel_safety' }).lean();
  if (!doc) return { ...DEFAULT_REEL_SAFETY_POLICY };
  return {
    ...DEFAULT_REEL_SAFETY_POLICY,
    ...doc,
    customBlockedKeywords: Array.isArray(doc.customBlockedKeywords) ? doc.customBlockedKeywords : [],
  };
}

export async function updateReelSafetyPolicy(updates = {}, actorId = null) {
  const clean = {};
  if (typeof updates.blockNudityAndPorn === 'boolean') {
    clean.blockNudityAndPorn = updates.blockNudityAndPorn;
  }
  if (typeof updates.blockDanceContent === 'boolean') {
    clean.blockDanceContent = updates.blockDanceContent;
  }
  if (['block', 'review'].includes(updates.enforcementMode)) {
    clean.enforcementMode = updates.enforcementMode;
  }
  if (typeof updates.requireManualReviewAll === 'boolean') {
    clean.requireManualReviewAll = updates.requireManualReviewAll;
  }
  if (Array.isArray(updates.customBlockedKeywords)) {
    clean.customBlockedKeywords = [
      ...new Set(
        updates.customBlockedKeywords
          .map((k) => String(k || '').trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 200)
      ),
    ];
  }
  if (updates.visionModerationThreshold !== undefined) {
    const val = Number(updates.visionModerationThreshold);
    if (!Number.isNaN(val)) {
      clean.visionModerationThreshold = Math.min(0.99, Math.max(0.1, val));
    }
  }
  if (actorId) clean.updatedBy = actorId;

  const doc = await PlatformPolicy.findOneAndUpdate(
    { key: 'reel_safety' },
    { $set: clean, $setOnInsert: { key: 'reel_safety' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  return {
    ...DEFAULT_REEL_SAFETY_POLICY,
    ...doc,
  };
}
