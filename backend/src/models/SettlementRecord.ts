import mongoose, { Schema, type Document } from 'mongoose';

export interface ISettlementRecord extends Document {
  tripId: mongoose.Types.ObjectId;
  transactionId: mongoose.Types.ObjectId;
  payerId: mongoose.Types.ObjectId;
  receiverId: mongoose.Types.ObjectId;
  amountPaise: number;
  settlementType: 'GROUP_SETTLEMENT' | 'PERSONAL_LOAN_SETTLEMENT' | 'SELF_RETAIN';
  moneySource: 'COMMON_FUND' | 'PERSONAL_MONEY';
  paymentMethod: 'CASH' | 'UPI';
  settlementDate: Date;
  loanId?: mongoose.Types.ObjectId | null;
  status: 'COMPLETED' | 'VOIDED';
}

const settlementRecordSchema = new Schema<ISettlementRecord>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    payerId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    receiverId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    settlementType: {
      type: String,
      enum: ['GROUP_SETTLEMENT', 'PERSONAL_LOAN_SETTLEMENT', 'SELF_RETAIN'],
      required: true,
    },
    moneySource: { type: String, enum: ['COMMON_FUND', 'PERSONAL_MONEY'], required: true },
    paymentMethod: { type: String, enum: ['CASH', 'UPI'], required: true },
    settlementDate: { type: Date, required: true },
    loanId: { type: Schema.Types.ObjectId, ref: 'LoanRecord', default: null },
    status: { type: String, enum: ['COMPLETED', 'VOIDED'], default: 'COMPLETED' },
  },
  { timestamps: true }
);

export const SettlementRecord = mongoose.model<ISettlementRecord>('SettlementRecord', settlementRecordSchema);
