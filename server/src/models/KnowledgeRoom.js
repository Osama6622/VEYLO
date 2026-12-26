import mongoose from 'mongoose';

const knowledgeRoomSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    topic: { type: String, required: true, index: true },
    description: { type: String, maxlength: 1000, default: '' },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    experts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    membersCount: { type: Number, default: 1 },
    contributionsCount: { type: Number, default: 0 },
    tags: [{ type: String, lowercase: true }],
  },
  { timestamps: true }
);

knowledgeRoomSchema.index({ title: 'text', description: 'text', topic: 'text' });

export const KnowledgeRoom = mongoose.model('KnowledgeRoom', knowledgeRoomSchema);
