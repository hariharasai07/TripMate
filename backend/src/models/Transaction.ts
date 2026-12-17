import mongoose, { Schema, type Document } from 'mongoose';

export type TransactionType =
  | 'EXPENSE'
  | 'CONTRIBUTION'
  | 'PERSONAL_LOAN'
  | 'FUND_ADVANCE'
  | 'LOAN_REPAYMENT'
  | 'ADVANCE_REPAYMENT'
  | 'FUND_TRANSFER'
  | 'REFUND'
  | 'BILL_PAYMENT'
  | 'GROUP_SETTLEMENT'
  | 'CONTRIBUTION_RETURN'
  | 'REVERSAL';

export type TransactionStatus = 'ACTIVE' | 'REVERSED' | 'VOIDED';

export interface ITransaction extends Document {
  tripId: mongoose.Types.ObjectId;
  txnCode: string;
  transactionType: TransactionType;
  amountPaise: number;
  purpose: string;
  notes?: string;
  transactionDate: Date;
  referenceId?: mongoose.Types.ObjectId | null;
  status: TransactionStatus;
  idempotencyKey: string;
  version: number;
  metadata?: Record<string, unknown>;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    txnCode: { type: String, required: true },
    transactionType: {
      type: String,
      enum: [
        'EXPENSE',
        'CONTRIBUTION',
        'PERSONAL_LOAN',
        'FUND_ADVANCE',
        'LOAN_REPAYMENT',
        'ADVANCE_REPAYMENT',
        'FUND_TRANSFER',
        'REFUND',
        'BILL_PAYMENT',
        'GROUP_SETTLEMENT',
        'CONTRIBUTION_RETURN',
        'REVERSAL',
      ],
      required: true,
    },
    amountPaise: { type: Number, required: true, min: 1 },
    purpose: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true },
    transactionDate: { type: Date, required: true },
    referenceId: { type: Schema.Types.ObjectId, ref: 'Transaction', default: null },
    status: { type: String, enum: ['ACTIVE', 'REVERSED', 'VOIDED'], default: 'ACTIVE' },
    idempotencyKey: { type: String, required: true, unique: true },
    version: { type: Number, default: 1 },
    metadata: { type: Schema.Types.Mixed, default: {} },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Admin', required: true },
  },
  { timestamps: true }
);

transactionSchema.index({ tripId: 1, transactionDate: -1 });

export const Transaction = mongoose.model<ITransaction>('Transaction', transactionSchema);
