import mongoose, { Schema, type Document } from 'mongoose';

export type AuditAction =
  | 'CREATE'
  | 'EDIT'
  | 'VOID'
  | 'REVERSE'
  | 'SETTLE'
  | 'ARCHIVE'
  | 'DELETE_TEAM'
  | 'RESTORE_TEAM';

export interface IAuditLog extends Document {
  tripId: mongoose.Types.ObjectId;
  transactionId?: mongoose.Types.ObjectId | null;
  action: AuditAction;
  previousData?: unknown;
  updatedData?: unknown;
  performedBy: mongoose.Types.ObjectId;
  reason?: string;
  timestamp: Date;
}

const auditLogSchema = new Schema<IAuditLog>({
  tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
  transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', default: null, index: true },
  action: {
    type: String,
    enum: ['CREATE', 'EDIT', 'VOID', 'REVERSE', 'SETTLE', 'ARCHIVE', 'DELETE_TEAM', 'RESTORE_TEAM'],
    required: true,
  },
  previousData: { type: Schema.Types.Mixed, default: null },
  updatedData: { type: Schema.Types.Mixed, default: null },
  performedBy: { type: Schema.Types.ObjectId, ref: 'Admin', required: true },
  reason: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now },
});

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
