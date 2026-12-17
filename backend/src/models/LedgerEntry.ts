import mongoose, { Schema, type Document } from 'mongoose';

export interface ILedgerEntry extends Document {
  tripId: mongoose.Types.ObjectId;
  transactionId: mongoose.Types.ObjectId;
  accountType: string;
  participantId?: mongoose.Types.ObjectId | null;
  debitPaise: number;
  creditPaise: number;
  createdAt: Date;
}

const ledgerEntrySchema = new Schema<ILedgerEntry>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
    accountType: { type: String, required: true },
    participantId: { type: Schema.Types.ObjectId, ref: 'Participant', default: null },
    debitPaise: { type: Number, default: 0, min: 0 },
    creditPaise: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const LedgerEntry = mongoose.model<ILedgerEntry>('LedgerEntry', ledgerEntrySchema);
