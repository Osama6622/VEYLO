import mongoose from 'mongoose';

const userSettingsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },

    // Appearance & Universal Language
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
    language: { type: String, enum: ['en', 'ar'], default: 'en' },
    onboardingCompleted: { type: Boolean, default: false },
    autoTranslatePosts: { type: Boolean, default: false },
    autoTranslateComments: { type: Boolean, default: false },
    autoTranslateMessages: { type: Boolean, default: false },

    // My Feed, My Rules
    feedRules: {
      defaultFeed: {
        type: String,
        enum: ['for_you', 'following', 'friends', 'latest', 'trending', 'interests', 'communities'],
        default: 'for_you',
      },
      chronologicalOnly: { type: Boolean, default: false },
      disablePersonalizedRecommendations: { type: Boolean, default: false },
      recommendationIntensity: { type: Number, min: 0, max: 100, default: 70 },
      hiddenTopics: [{ type: String, lowercase: true, trim: true }],
      preferredTopics: [{ type: String, lowercase: true, trim: true }],
    },

    // Digital Wellbeing
    wellbeing: {
      dailyLimitMinutes: { type: Number, default: 0 }, // 0 = disabled
      breakReminderMinutes: { type: Number, default: 30 },
      quietHoursEnabled: { type: Boolean, default: false },
      quietHoursStart: { type: String, default: '22:00' },
      quietHoursEnd: { type: String, default: '07:00' },
      hideEngagementCounters: { type: Boolean, default: false },
      disableInfiniteScroll: { type: Boolean, default: false },
      dailyUsageMinutes: { type: Number, default: 0 },
      usageDate: { type: String, default: () => new Date().toISOString().slice(0, 10) },
    },

    // Privacy Controls
    privacy: {
      whoCanFollow: { type: String, enum: ['everyone', 'verified_only', 'approval'], default: 'everyone' },
      whoCanMessage: { type: String, enum: ['everyone', 'followers', 'mutuals', 'nobody'], default: 'everyone' },
      whoCanTag: { type: String, enum: ['everyone', 'followers', 'nobody'], default: 'everyone' },
      whoCanMention: { type: String, enum: ['everyone', 'followers', 'nobody'], default: 'everyone' },
      showOnlineStatus: { type: Boolean, default: true },
      showReadReceipts: { type: Boolean, default: true },
      allowLocationDiscovery: { type: Boolean, default: false },
      safeSearch: { type: Boolean, default: true },
    },

    // Notification Preferences
    notifications: {
      likes: { type: Boolean, default: true },
      comments: { type: Boolean, default: true },
      replies: { type: Boolean, default: true },
      follows: { type: Boolean, default: true },
      mentions: { type: Boolean, default: true },
      reposts: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      groups: { type: Boolean, default: true },
      events: { type: Boolean, default: true },
      business: { type: Boolean, default: true },
      emailEnabled: { type: Boolean, default: true },
      pushEnabled: { type: Boolean, default: true },
    },

    // Blocked / Muted / Restricted relations stored via dedicated arrays with bounded checks or separate collections
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    mutedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    restrictedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

export const UserSettings = mongoose.model('UserSettings', userSettingsSchema);
