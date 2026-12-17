import type { TripFinancialSummary } from '../utils/financialEngine';

export type TripStatus = 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'ARCHIVED' | 'DELETED';

export interface TripListItem {
  id: string;
  tripName: string;
  startDate: string;
  endDate: string;
  status: TripStatus;
  previousStatus?: TripStatus | null;
  participantsLocked: boolean;
  deletedAt?: string | null;
  participantCount: number;
  totalContributionsPaise: number;
  totalExpensesPaise: number;
  remainingCommonFundPaise: number;
  totalPendingBillsPaise: number;
  totalOutstandingPersonalLoansPaise: number;
  isSettled: boolean;
}

export interface TransactionRecord {
  _id: string;
  tripId: string;
  txnCode: string;
  transactionType: string;
  amountPaise: number;
  purpose: string;
  notes?: string;
  transactionDate: string;
  referenceId?: string | null;
  status: 'ACTIVE' | 'REVERSED' | 'VOIDED';
  idempotencyKey: string;
  version: number;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  isOfflinePending?: boolean;
}

export interface TripBundle {
  trip: {
    id: string;
    tripName: string;
    startDate: string;
    endDate: string;
    status: TripStatus;
    previousStatus?: TripStatus | null;
    participantsLocked: boolean;
    deletedAt?: string | null;
  };
  summary: TripFinancialSummary;
  recentTransactions: TransactionRecord[];
  allTransactions?: TransactionRecord[];
}

export type SyncOpType =
  | 'CONTRIBUTION'
  | 'EXPENSE'
  | 'BILL_PAYMENT'
  | 'LOAN'
  | 'REPAYMENT'
  | 'FUND_TRANSFER'
  | 'REFUND'
  | 'SETTLEMENT'
  | 'EDIT_TRANSACTION'
  | 'REVERSE_TRANSACTION';

export type SyncStatus = 'PENDING' | 'SYNCING' | 'SYNCED' | 'FAILED' | 'CONFLICT';

export interface OfflineSyncOperation {
  operationId: string;
  idempotencyKey: string;
  operationType: SyncOpType;
  tripId: string;
  payload: Record<string, unknown>;
  localCreatedAt: string;
  syncStatus: SyncStatus;
  retryCount: number;
  lastError: string | null;
  serverData?: unknown;
}
