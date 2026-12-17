import mongoose, { Schema, type Document } from 'mongoose';

export interface IFundTransferRecord extends Document {
  tripId: mongoose.Types.ObjectId;
  transactionId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  receiverId: mongoose.Types.ObjectId;
  amountPaise: number;
  paymentMethod: 'CASH' | 'UPI';
  transferDate: Date;
  status: 'ACTIVE' | 'VOIDED';
}

const fundTransferRecordSchema = new Schema<IFundTransferRecord>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    receiverId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    paymentMethod: { type: String, enum: ['CASH', 'UPI'], required: true },
    transferDate: { type: Date, required: true },
    status: { type: String, enum: ['ACTIVE', 'VOIDED'], default: 'ACTIVE' },
  },
  { timestamps: true }
);

export const FundTransferRecord = mongoose.model<IFundTransferRecord>('FundTransferRecord', fundTransferRecordSchema);
