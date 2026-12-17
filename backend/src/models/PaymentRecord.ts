import mongoose, { Schema, type Document } from 'mongoose';

export interface IPaymentRecord extends Document {
  tripId: mongoose.Types.ObjectId;
  expenseTransactionId: mongoose.Types.ObjectId;
  billPaymentTransactionId?: mongoose.Types.ObjectId | null;
  payerId: mongoose.Types.ObjectId;
  amountPaise: number;
  moneySource: 'COMMON_FUND' | 'PERSONAL_MONEY';
  paymentMethod: 'CASH' | 'UPI';
  paymentDate: Date;
  refundedAmountPaise: number;
  status: 'ACTIVE' | 'VOIDED';
}

const paymentRecordSchema = new Schema<IPaymentRecord>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    expenseTransactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    billPaymentTransactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', default: null },
    payerId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    moneySource: { type: String, enum: ['COMMON_FUND', 'PERSONAL_MONEY'], required: true },
    paymentMethod: { type: String, enum: ['CASH', 'UPI'], required: true },
    paymentDate: { type: Date, required: true },
    refundedAmountPaise: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['ACTIVE', 'VOIDED'], default: 'ACTIVE' },
  },
  { timestamps: true }
);

export const PaymentRecord = mongoose.model<IPaymentRecord>('PaymentRecord', paymentRecordSchema);
