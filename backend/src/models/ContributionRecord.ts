import mongoose, { Schema, type Document } from 'mongoose';

export interface IContributionRecord extends Document {
  tripId: mongoose.Types.ObjectId;
  transactionId: mongoose.Types.ObjectId;
  contributorId: mongoose.Types.ObjectId;
  receivedById: mongoose.Types.ObjectId;
  amountPaise: number;
  paymentMethod: 'CASH' | 'UPI';
  date: Date;
  status: 'ACTIVE' | 'VOIDED';
}

const contributionRecordSchema = new Schema<IContributionRecord>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    contributorId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    receivedById: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    paymentMethod: { type: String, enum: ['CASH', 'UPI'], required: true },
    date: { type: Date, required: true },
    status: { type: String, enum: ['ACTIVE', 'VOIDED'], default: 'ACTIVE' },
  },
  { timestamps: true }
);

export const ContributionRecord = mongoose.model<IContributionRecord>('ContributionRecord', contributionRecordSchema);
