import mongoose from 'mongoose';

const knowledgeContributionSchema = new mongoose.Schema(
  {
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'KnowledgeRoom', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['question', 'answer', 'guide', 'discussion'], default: 'question' },
    parentQuestion: { type: mongoose.Schema.Types.ObjectId, ref: 'KnowledgeContribution', default: null },
    title: { type: String, maxlength: 200, default: '' },
    content: { type: String, required: true, maxlength: 8000 },
    sources: [{ title: String, url: String }],
    votesCount: { type: Number, default: 0 },
    upvoters: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    isAcceptedAnswer: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const KnowledgeContribution = mongoose.model(
  'KnowledgeContribution',
  knowledgeContributionSchema
);
