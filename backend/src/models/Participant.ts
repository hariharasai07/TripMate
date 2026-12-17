import mongoose, { Schema, type Document } from 'mongoose';

export interface IParticipant extends Document {
  tripId: mongoose.Types.ObjectId;
  name: string;
  normalizedName: string;
  isAdminParticipant: boolean;
  displayOrder: number;
  createdAt: Date;
}

const participantSchema = new Schema<IParticipant>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    isAdminParticipant: { type: Boolean, default: false },
    displayOrder: { type: Number, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

participantSchema.index({ tripId: 1, normalizedName: 1 }, { unique: true });

export const Participant = mongoose.model<IParticipant>('Participant', participantSchema);
