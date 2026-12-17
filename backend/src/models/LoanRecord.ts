import mongoose, { Schema, type Document } from 'mongoose';

export interface ILoanRecord extends Document {
  tripId: mongoose.Types.ObjectId;
  transactionId: mongoose.Types.ObjectId;
  loanType: 'PERSONAL_LOAN' | 'FUND_ADVANCE';
  lenderId?: mongoose.Types.ObjectId | null;
  custodianId?: mongoose.Types.ObjectId | null;
  borrowerId: mongoose.Types.ObjectId;
  principalPaise: number;
  purpose: string;
  paymentMethod: 'CASH' | 'UPI';
  loanDate: Date;
  status: 'OPEN' | 'PARTIAL' | 'REPAID' | 'VOIDED';
}

const loanRecordSchema = new Schema<ILoanRecord>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    loanType: { type: String, enum: ['PERSONAL_LOAN', 'FUND_ADVANCE'], required: true },
    lenderId: { type: Schema.Types.ObjectId, ref: 'Participant', default: null },
    custodianId: { type: Schema.Types.ObjectId, ref: 'Participant', default: null },
    borrowerId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    principalPaise: { type: Number, required: true, min: 1 },
    purpose: { type: String, default: '', trim: true },
    paymentMethod: { type: String, enum: ['CASH', 'UPI'], required: true },
    loanDate: { type: Date, required: true },
    status: { type: String, enum: ['OPEN', 'PARTIAL', 'REPAID', 'VOIDED'], default: 'OPEN' },
  },
  { timestamps: true }
);

export const LoanRecord = mongoose.model<ILoanRecord>('LoanRecord', loanRecordSchema);
