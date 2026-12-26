import mongoose from 'mongoose';

const circleMemberSchema = new mongoose.Schema(
  {
    circle: { type: mongoose.Schema.Types.ObjectId, ref: 'Circle', required: true, index: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

circleMemberSchema.index({ circle: 1, member: 1 }, { unique: true });

export const CircleMember = mongoose.model('CircleMember', circleMemberSchema);
