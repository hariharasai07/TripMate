import mongoose, { Schema, type Document } from 'mongoose';

export interface IRepaymentRecord extends Document {
  tripId: mongoose.Types.ObjectId;
  transactionId: mongoose.Types.ObjectId;
  loanId: mongoose.Types.ObjectId;
  amountPaise: number;
  paymentMethod: 'CASH' | 'UPI';
  receivedById: mongoose.Types.ObjectId;
  repaymentDate: Date;
  status: 'ACTIVE' | 'VOIDED';
}

const repaymentRecordSchema = new Schema<IRepaymentRecord>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    loanId: { type: Schema.Types.ObjectId, ref: 'LoanRecord', required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1 },
    paymentMethod: { type: String, enum: ['CASH', 'UPI'], required: true },
    receivedById: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    repaymentDate: { type: Date, required: true },
    status: { type: String, enum: ['ACTIVE', 'VOIDED'], default: 'ACTIVE' },
  },
  { timestamps: true }
);

export const RepaymentRecord = mongoose.model<IRepaymentRecord>('RepaymentRecord', repaymentRecordSchema);
