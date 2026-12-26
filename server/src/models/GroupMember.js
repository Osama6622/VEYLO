import mongoose from 'mongoose';

const groupMemberSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['member', 'moderator', 'admin'], default: 'member' },
    status: { type: String, enum: ['active', 'pending', 'invited', 'banned'], default: 'active', index: true },
  },
  { timestamps: true }
);

groupMemberSchema.index({ group: 1, user: 1 }, { unique: true });

export const GroupMember = mongoose.model('GroupMember', groupMemberSchema);
