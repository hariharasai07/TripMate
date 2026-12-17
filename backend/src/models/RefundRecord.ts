import mongoose, { Schema, type Document } from 'mongoose';

export interface IRefundRecord extends Document {
  tripId: mongoose.Types.ObjectId;
  transactionId: mongoose.Types.ObjectId;
  expenseTransactionId: mongoose.Types.ObjectId;
  originalPaymentId: mongoose.Types.ObjectId;
  amountPaise: number;
  receivedById: mongoose.Types.ObjectId;
  paymentMethod: 'CASH' | 'UPI';
  refundDate: Date;
  allocationAdjustments: Array<{ participantId: mongoose.Types.ObjectId; amountPaise: number }>;
  status: 'ACTIVE' | 'VOIDED';
}

const refundRecordSchema = new Schema<IRefundRecord>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    expenseTransactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    originalPaymentId: { type: Schema.Types.ObjectId, ref: 'PaymentRecord', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    receivedById: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    paymentMethod: { type: String, enum: ['CASH', 'UPI'], required: true },
    refundDate: { type: Date, required: true },
    allocationAdjustments: [
      {
        participantId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
        amountPaise: { type: Number, required: true, min: 0 },
      },
    ],
    status: { type: String, enum: ['ACTIVE', 'VOIDED'], default: 'ACTIVE' },
  },
  { timestamps: true }
);

export const RefundRecord = mongoose.model<IRefundRecord>('RefundRecord', refundRecordSchema);
