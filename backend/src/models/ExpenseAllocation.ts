import mongoose, { Schema, type Document } from 'mongoose';

export interface IExpenseAllocation extends Document {
  tripId: mongoose.Types.ObjectId;
  expenseTransactionId: mongoose.Types.ObjectId;
  participantId: mongoose.Types.ObjectId;
  allocatedAmountPaise: number;
  baseFoodAmountPaise?: number;
  extraChargePaise?: number;
  refundedAmountPaise: number;
  createdAt: Date;
}

const expenseAllocationSchema = new Schema<IExpenseAllocation>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    expenseTransactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    participantId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    allocatedAmountPaise: { type: Number, required: true, min: 0 },
    baseFoodAmountPaise: { type: Number, default: 0 },
    extraChargePaise: { type: Number, default: 0 },
    refundedAmountPaise: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const ExpenseAllocation = mongoose.model<IExpenseAllocation>('ExpenseAllocation', expenseAllocationSchema);
