import mongoose, { Schema, type Document } from 'mongoose';

export type TripStatus = 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'ARCHIVED' | 'DELETED';

export interface ITrip extends Document {
  adminId: mongoose.Types.ObjectId;
  tripName: string;
  startDate: Date;
  endDate: Date;
  status: TripStatus;
  previousStatus?: TripStatus | null;
  participantsLocked: boolean;
  deletedAt?: Date | null;
  nextTxnSequence: number;
  createdAt: Date;
  updatedAt: Date;
}

const tripSchema = new Schema<ITrip>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'Admin', required: true, index: true },
    tripName: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['PLANNING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'ARCHIVED', 'DELETED'],
      default: 'ACTIVE',
    },
    previousStatus: {
      type: String,
      enum: ['PLANNING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'ARCHIVED', null],
      default: null,
    },
    participantsLocked: { type: Boolean, default: true, required: true },
    deletedAt: { type: Date, default: null },
    nextTxnSequence: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export const Trip = mongoose.model<ITrip>('Trip', tripSchema);
