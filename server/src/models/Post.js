import mongoose from 'mongoose';

const pollOptionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true, maxlength: 120 },
    votesCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const contextNoteSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    summary: { type: String, required: true, maxlength: 800 },
    sources: [{ type: String }],
    helpfulVotes: { type: Number, default: 0 },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const postSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'carousel', 'article', 'poll', 'question', 'voice', 'link', 'collaborative'],
      default: 'text',
      index: true,
    },
    content: { type: String, maxlength: 10000, default: '' },
    articleTitle: { type: String, maxlength: 200, default: '' },
    language: { type: String, default: 'en' },
    media: [{ type: mongoose.Schema.Types.ObjectId, ref: 'PostMedia' }],
    hashtags: [{ type: String, lowercase: true, trim: true, index: true }],
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    collaborators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

    linkPreview: {
      url: String,
      title: String,
      description: String,
      image: String,
    },
    location: {
      name: String,
      countryCode: String,
    },
    poll: {
      question: String,
      options: [pollOptionSchema],
      expiresAt: Date,
      voterIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    },

    // Repost / Quote repost
    repostOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
    isQuoteRepost: { type: Boolean, default: false },

    // Visibility & VEYLO Circles / Groups
    visibility: {
      type: String,
      enum: ['public', 'followers', 'friends', 'circle', 'group', 'private'],
      default: 'public',
      index: true,
    },
    circle: { type: mongoose.Schema.Types.ObjectId, ref: 'Circle', default: null, index: true },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null, index: true },
    replyRestriction: {
      type: String,
      enum: ['everyone', 'followers', 'mentioned', 'nobody'],
      default: 'everyone',
    },

    // Sponsored / Creator disclosure
    isSponsored: { type: Boolean, default: false },
    sponsorLabel: { type: String, default: '' },

    // Context Before Sharing + Edit History
    contextNotes: [contextNoteSchema],
    editHistory: [
      {
        previousContent: String,
        editedAt: { type: Date, default: Date.now },
      },
    ],
    isEdited: { type: Boolean, default: false },

    stats: {
      likesCount: { type: Number, default: 0 },
      commentsCount: { type: Number, default: 0 },
      repostsCount: { type: Number, default: 0 },
      bookmarksCount: { type: Number, default: 0 },
      viewsCount: { type: Number, default: 0 },
    },

    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

postSchema.index({ createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index(
  { content: 'text', articleTitle: 'text' },
  { default_language: 'none', language_override: 'textSearchLanguage' }
);

export const Post = mongoose.model('Post', postSchema);
