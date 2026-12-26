import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, maxlength: 2000, default: '' },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null },
    coverUrl: { type: String, default: '' },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, default: null },
    location: { type: String, default: 'Online' },
    isOnline: { type: Boolean, default: true },
    isPaid: { type: Boolean, default: false },
    ticketPrice: { type: Number, default: 0 },
    currency: { type: String, default: 'USD' },
    attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    attendeesCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Event = mongoose.model('Event', eventSchema);
