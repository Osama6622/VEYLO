import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema(
  {
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetType: {
      type: String,
      enum: ['user', 'post', 'comment', 'message', 'group', 'listing', 'business', 'context_note', 'reel', 'story'],
      required: true,
      index: true,
    },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    reason: {
      type: String,
      enum: [
        'spam',
        'harassment',
        'hate_speech',
        'misleading_context',
        'impersonation',
        'prohibited_item',
        'fraud',
        'violence',
        'privacy_violation',
        'other',
      ],
      required: true,
    },
    details: { type: String, maxlength: 1500, default: '' },
    status: {
      type: String,
      enum: ['open', 'in_review', 'resolved', 'dismissed'],
      default: 'open',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolutionNote: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Report = mongoose.model('Report', reportSchema);
