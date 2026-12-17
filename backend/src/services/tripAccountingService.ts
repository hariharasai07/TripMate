import mongoose from 'mongoose';
import { Trip, type ITrip } from '../models/Trip.js';
import { Participant } from '../models/Participant.js';
import { Transaction, type ITransaction } from '../models/Transaction.js';
import { ExpenseAllocation } from '../models/ExpenseAllocation.js';
import { PaymentRecord } from '../models/PaymentRecord.js';
import { ContributionRecord } from '../models/ContributionRecord.js';
import { LoanRecord } from '../models/LoanRecord.js';
import { RepaymentRecord } from '../models/RepaymentRecord.js';
import { FundTransferRecord } from '../models/FundTransferRecord.js';
import { RefundRecord } from '../models/RefundRecord.js';
import { SettlementRecord } from '../models/SettlementRecord.js';
import { LedgerEntry } from '../models/LedgerEntry.js';
import { AuditLog } from '../models/AuditLog.js';
import { AppError } from '../middleware/authentication.js';
import {
  allocateProportionallyPaise,
  computeTripFinancialSummary,
  splitEquallyPaise,
  type EngineExpense,
  type MoneySource,
  type PaymentMethod,
  type SplitMethod,
  type TripFinancialInput,
  type TripFinancialSummary,
} from '../utils/financialEngine.js';

export async function assertAdminTrip(tripId: string, adminId: string): Promise<ITrip> {
  if (!mongoose.Types.ObjectId.isValid(tripId)) {
    throw new AppError('Invalid trip ID', 400, 'INVALID_ID');
  }
  const trip = await Trip.findOne({ _id: tripId, adminId });
  if (!trip) {
    throw new AppError('Trip not found', 404, 'NOT_FOUND');
  }
  return trip;
}

export async function assertTripWritable(trip: ITrip): Promise<void> {
  if (trip.status === 'DELETED') {
    throw new AppError('Cannot modify a deleted trip. Restore it first.', 400, 'TRIP_DELETED');
  }
  if (trip.status === 'ARCHIVED') {
    throw new AppError('Cannot modify an archived trip', 400, 'TRIP_ARCHIVED');
  }
}

export async function getNextTxnCode(tripId: string): Promise<string> {
  const updated = await Trip.findByIdAndUpdate(
    tripId,
    { $inc: { nextTxnSequence: 1 } },
    { new: false }
  );
  const seq = updated?.nextTxnSequence ?? 1;
  return `TXN-${String(seq).padStart(4, '0')}`;
}

export async function loadTripFinancialBundle(tripId: string): Promise<{
  input: TripFinancialInput;
  summary: TripFinancialSummary;
  transactions: ITransaction[];
}> {
  const [
    participants,
    transactions,
    contributions,
    allocations,
    payments,
    loans,
    repayments,
    fundTransfers,
    refunds,
    settlements,
  ] = await Promise.all([
    Participant.find({ tripId }).sort({ displayOrder: 1 }).lean(),
    Transaction.find({ tripId }).sort({ transactionDate: -1, createdAt: -1 }).lean(),
    ContributionRecord.find({ tripId, status: 'ACTIVE' }).lean(),
    ExpenseAllocation.find({ tripId }).lean(),
    PaymentRecord.find({ tripId, status: 'ACTIVE' }).lean(),
    LoanRecord.find({ tripId, status: { $ne: 'VOIDED' } }).lean(),
    RepaymentRecord.find({ tripId, status: 'ACTIVE' }).lean(),
    FundTransferRecord.find({ tripId, status: 'ACTIVE' }).lean(),
    RefundRecord.find({ tripId, status: 'ACTIVE' }).lean(),
    SettlementRecord.find({ tripId, status: 'COMPLETED' }).lean(),
  ]);

  const activeTxnIds = new Set(
    transactions.filter((t) => t.status === 'ACTIVE').map((t) => t._id.toString())
  );

  const allocsByExp = new Map<string, typeof allocations>();
  for (const a of allocations) {
    const k = a.expenseTransactionId.toString();
    const list = allocsByExp.get(k) ?? [];
    list.push(a);
    allocsByExp.set(k, list);
  }

  const paymentsByExp = new Map<string, typeof payments>();
  for (const p of payments) {
    const k = p.expenseTransactionId.toString();
    const list = paymentsByExp.get(k) ?? [];
    list.push(p);
    paymentsByExp.set(k, list);
  }

  const engineExpenses: EngineExpense[] = transactions
    .filter((t) => t.transactionType === 'EXPENSE' && t.status === 'ACTIVE')
    .map((t) => {
      const id = t._id.toString();
      const meta = (t.metadata ?? {}) as Record<string, unknown>;
      return {
        id,
        transactionId: id,
        txnCode: t.txnCode,
        purpose: t.purpose,
        totalAmountPaise: t.amountPaise,
        splitMethod: (meta.splitMethod as SplitMethod) ?? 'EQUAL',
        date: t.transactionDate.toISOString(),
        restaurantName: meta.restaurantName as string | undefined,
        extraChargesPaise: meta.extraChargesPaise as number | undefined,
        allocations: (allocsByExp.get(id) ?? []).map((a) => ({
          participantId: a.participantId.toString(),
          allocatedAmountPaise: a.allocatedAmountPaise,
          baseFoodAmountPaise: a.baseFoodAmountPaise ?? 0,
          extraChargePaise: a.extraChargePaise ?? 0,
        })),
        payments: (paymentsByExp.get(id) ?? []).map((p) => ({
          id: p._id.toString(),
          payerId: p.payerId.toString(),
          amountPaise: p.amountPaise,
          moneySource: p.moneySource,
          paymentMethod: p.paymentMethod,
          paymentDate: p.paymentDate.toISOString(),
        })),
      };
    });

  const input: TripFinancialInput = {
    participants: participants.map((p) => ({
      id: p._id.toString(),
      name: p.name,
      isAdminParticipant: p.isAdminParticipant,
      displayOrder: p.displayOrder,
    })),
    contributions: contributions
      .filter((c) => activeTxnIds.has(c.transactionId.toString()))
      .map((c) => ({
        id: c._id.toString(),
        transactionId: c.transactionId.toString(),
        contributorId: c.contributorId.toString(),
        receivedById: c.receivedById.toString(),
        amountPaise: c.amountPaise,
        paymentMethod: c.paymentMethod,
        date: c.date.toISOString(),
      })),
    expenses: engineExpenses,
    loans: loans
      .filter((l) => activeTxnIds.has(l.transactionId.toString()))
      .map((l) => ({
        id: l._id.toString(),
        transactionId: l.transactionId.toString(),
        loanType: l.loanType,
        lenderId: l.lenderId?.toString() ?? null,
        custodianId: l.custodianId?.toString() ?? null,
        borrowerId: l.borrowerId.toString(),
        principalPaise: l.principalPaise,
        purpose: l.purpose,
        paymentMethod: l.paymentMethod,
        loanDate: l.loanDate.toISOString(),
      })),
    repayments: repayments
      .filter((r) => activeTxnIds.has(r.transactionId.toString()))
      .map((r) => ({
        id: r._id.toString(),
        transactionId: r.transactionId.toString(),
        loanId: r.loanId.toString(),
        amountPaise: r.amountPaise,
        paymentMethod: r.paymentMethod,
        receivedById: r.receivedById.toString(),
        repaymentDate: r.repaymentDate.toISOString(),
      })),
    fundTransfers: fundTransfers
      .filter((ft) => activeTxnIds.has(ft.transactionId.toString()))
      .map((ft) => ({
        id: ft._id.toString(),
        transactionId: ft.transactionId.toString(),
        senderId: ft.senderId.toString(),
        receiverId: ft.receiverId.toString(),
        amountPaise: ft.amountPaise,
        paymentMethod: ft.paymentMethod,
        transferDate: ft.transferDate.toISOString(),
      })),
    refunds: refunds
      .filter((rf) => activeTxnIds.has(rf.transactionId.toString()))
      .map((rf) => ({
        id: rf._id.toString(),
        transactionId: rf.transactionId.toString(),
        expenseId: rf.expenseTransactionId.toString(),
        originalPaymentId: rf.originalPaymentId.toString(),
        amountPaise: rf.amountPaise,
        receivedById: rf.receivedById.toString(),
        paymentMethod: rf.paymentMethod,
        refundDate: rf.refundDate.toISOString(),
        allocationAdjustments: rf.allocationAdjustments.map((adj) => ({
          participantId: adj.participantId.toString(),
          amountPaise: adj.amountPaise,
        })),
      })),
    settlements: settlements
      .filter((st) => activeTxnIds.has(st.transactionId.toString()))
      .map((st) => ({
        id: st._id.toString(),
        transactionId: st.transactionId.toString(),
        payerId: st.payerId.toString(),
        receiverId: st.receiverId.toString(),
        amountPaise: st.amountPaise,
        settlementType: st.settlementType,
        moneySource: st.moneySource,
        paymentMethod: st.paymentMethod,
        settlementDate: st.settlementDate.toISOString(),
        loanId: st.loanId?.toString() ?? null,
      })),
  };

  const summary = computeTripFinancialSummary(input);
  return { input, summary, transactions: transactions as unknown as ITransaction[] };
}

async function checkIdempotency(idempotencyKey: string): Promise<ITransaction | null> {
  return Transaction.findOne({ idempotencyKey });
}

function validatePositivePaise(amountPaise: number, label = 'Amount'): void {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new AppError(`${label} must be greater than zero (in integer paise)`, 400, 'INVALID_AMOUNT');
  }
}

export interface ContributionInput {
  tripId: string;
  adminId: string;
  contributorId: string;
  receivedById: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  date: Date;
  notes?: string;
  idempotencyKey: string;
}

export async function recordContribution(dto: ContributionInput) {
  const existing = await checkIdempotency(dto.idempotencyKey);
  if (existing) return { transaction: existing, deduplicated: true };

  const trip = await assertAdminTrip(dto.tripId, dto.adminId);
  await assertTripWritable(trip);
  validatePositivePaise(dto.amountPaise, 'Contribution amount');

  const participants = await Participant.find({ tripId: trip._id });
  const ids = new Set(participants.map((p) => p._id.toString()));
  if (!ids.has(dto.contributorId) || !ids.has(dto.receivedById)) {
    throw new AppError('Invalid participant reference', 400, 'INVALID_PARTICIPANT');
  }

  const txnCode = await getNextTxnCode(trip._id.toString());
  const contributor = participants.find((p) => p._id.toString() === dto.contributorId);
  const receiver = participants.find((p) => p._id.toString() === dto.receivedById);

  const transaction = await Transaction.create({
    tripId: trip._id,
    txnCode,
    transactionType: 'CONTRIBUTION',
    amountPaise: dto.amountPaise,
    purpose: `Contribution by ${contributor?.name ?? 'Participant'}`,
    notes: dto.notes ?? '',
    transactionDate: dto.date,
    status: 'ACTIVE',
    idempotencyKey: dto.idempotencyKey,
    metadata: {
      contributorId: dto.contributorId,
      receivedById: dto.receivedById,
      paymentMethod: dto.paymentMethod,
      contributorName: contributor?.name,
      receiverName: receiver?.name,
    },
    createdBy: dto.adminId,
  });

  await ContributionRecord.create({
    tripId: trip._id,
    transactionId: transaction._id,
    contributorId: dto.contributorId,
    receivedById: dto.receivedById,
    amountPaise: dto.amountPaise,
    paymentMethod: dto.paymentMethod,
    date: dto.date,
  });

  await LedgerEntry.insertMany([
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'COMMON_FUND_CUSTODY',
      participantId: dto.receivedById,
      debitPaise: dto.amountPaise,
      creditPaise: 0,
    },
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'PARTICIPANT_CONTRIBUTION',
      participantId: dto.contributorId,
      debitPaise: 0,
      creditPaise: dto.amountPaise,
    },
  ]);

  await AuditLog.create({
    tripId: trip._id,
    transactionId: transaction._id,
    action: 'CREATE',
    updatedData: transaction.toObject(),
    performedBy: dto.adminId,
  });

  return { transaction, deduplicated: false };
}

export interface ExpenseInput {
  tripId: string;
  adminId: string;
  amountPaise: number;
  purpose: string;
  date: Date;
  notes?: string;
  splitMethod: SplitMethod;
  beneficiaryIds: string[];
  individualAllocations?: Array<{ participantId: string; amountPaise: number }>;
  restaurantName?: string;
  extraChargesPaise?: number;
  payments: Array<{
    payerId: string;
    amountPaise: number;
    moneySource: MoneySource;
    paymentMethod: PaymentMethod;
    paymentDate?: Date;
  }>;
  allowPendingBill?: boolean;
  idempotencyKey: string;
}

export async function recordExpense(dto: ExpenseInput) {
  const existing = await checkIdempotency(dto.idempotencyKey);
  if (existing) return { transaction: existing, deduplicated: true };

  const trip = await assertAdminTrip(dto.tripId, dto.adminId);
  await assertTripWritable(trip);
  validatePositivePaise(dto.amountPaise, 'Expense amount');
  if (!dto.purpose.trim()) {
    throw new AppError('Expense purpose is required', 400, 'INVALID_PURPOSE');
  }
  if (!dto.beneficiaryIds || dto.beneficiaryIds.length === 0) {
    throw new AppError('At least one beneficiary is required', 400, 'NO_BENEFICIARIES');
  }

  const participants = await Participant.find({ tripId: trip._id }).sort({ displayOrder: 1 });
  const participantMap = new Map(participants.map((p) => [p._id.toString(), p]));
  const uniqueBeneficiaries = Array.from(new Set(dto.beneficiaryIds));
  for (const pid of uniqueBeneficiaries) {
    if (!participantMap.has(pid)) {
      throw new AppError('Invalid beneficiary participant', 400, 'INVALID_PARTICIPANT');
    }
  }

  // Order beneficiaries by displayOrder for deterministic rounding
  const orderedBeneficiaryIds = participants
    .filter((p) => uniqueBeneficiaries.includes(p._id.toString()))
    .map((p) => p._id.toString());

  let allocations: Array<{
    participantId: string;
    allocatedAmountPaise: number;
    baseFoodAmountPaise?: number;
    extraChargePaise?: number;
  }> = [];

  if (dto.splitMethod === 'EQUAL') {
    allocations = splitEquallyPaise(dto.amountPaise, orderedBeneficiaryIds).map((s) => ({
      participantId: s.participantId,
      allocatedAmountPaise: s.amountPaise,
    }));
  } else if (dto.splitMethod === 'INDIVIDUAL') {
    const items = dto.individualAllocations ?? [];
    let sum = 0;
    for (const item of items) {
      if (!participantMap.has(item.participantId)) {
        throw new AppError('Invalid participant in individual split', 400, 'INVALID_PARTICIPANT');
      }
      if (!Number.isInteger(item.amountPaise) || item.amountPaise < 0) {
        throw new AppError('Individual share must be a non-negative integer', 400, 'INVALID_AMOUNT');
      }
      sum += item.amountPaise;
    }
    if (sum !== dto.amountPaise) {
      throw new AppError(
        'Sum of individual amounts must equal the total expense amount',
        400,
        'ALLOCATION_MISMATCH'
      );
    }
    allocations = items
      .filter((i) => i.amountPaise > 0)
      .map((i) => ({ participantId: i.participantId, allocatedAmountPaise: i.amountPaise }));
    if (allocations.length === 0) {
      throw new AppError('At least one participant must have a non-zero share', 400, 'NO_BENEFICIARIES');
    }
  } else if (dto.splitMethod === 'RESTAURANT') {
    const items = dto.individualAllocations ?? [];
    const extraPaise = dto.extraChargesPaise ?? 0;
    if (!Number.isInteger(extraPaise) || extraPaise < 0) {
      throw new AppError('Extra charges must be non-negative integer paise', 400, 'INVALID_AMOUNT');
    }
    const foodBeneficiaries = items.filter((i) => i.amountPaise > 0);
    if (foodBeneficiaries.length === 0) {
      throw new AppError('Enter individual food amounts for at least one participant', 400, 'NO_BENEFICIARIES');
    }
    const foodSum = foodBeneficiaries.reduce((s, i) => s + i.amountPaise, 0);
    if (foodSum + extraPaise !== dto.amountPaise) {
      throw new AppError(
        'Food subtotal plus tax/extra charges must equal total bill amount',
        400,
        'ALLOCATION_MISMATCH'
      );
    }
    const orderedFoodIds = participants
      .filter((p) => foodBeneficiaries.some((f) => f.participantId === p._id.toString()))
      .map((p) => p._id.toString());
    const extraSplits = splitEquallyPaise(extraPaise, orderedFoodIds);
    const extraMap = new Map(extraSplits.map((e) => [e.participantId, e.amountPaise]));
    allocations = foodBeneficiaries.map((f) => {
      const extra = extraMap.get(f.participantId) ?? 0;
      return {
        participantId: f.participantId,
        allocatedAmountPaise: f.amountPaise + extra,
        baseFoodAmountPaise: f.amountPaise,
        extraChargePaise: extra,
      };
    });
  }

  // Validate payments against total amount and common fund custody
  const totalPaidPaise = dto.payments.reduce((s, p) => s + p.amountPaise, 0);
  if (totalPaidPaise > dto.amountPaise) {
    throw new AppError('Total paid cannot exceed total expense amount', 400, 'OVERPAYMENT');
  }
  if (!dto.allowPendingBill && totalPaidPaise !== dto.amountPaise) {
    throw new AppError(
      'Total payment must equal expense amount unless marked as Pending / Partially Paid Bill',
      400,
      'PAYMENT_MISMATCH'
    );
  }
  for (const pay of dto.payments) {
    if (!participantMap.has(pay.payerId)) {
      throw new AppError('Invalid payer participant', 400, 'INVALID_PARTICIPANT');
    }
    validatePositivePaise(pay.amountPaise, 'Payment amount');
  }

  const { summary } = await loadTripFinancialBundle(trip._id.toString());
  const custodyByParticipant = new Map(
    summary.participants.map((p) => [p.participantId, p.commonMoneyHeldPaise])
  );
  // Check common fund sufficiency per payer
  const commonFundSpentByPayer = new Map<string, number>();
  for (const pay of dto.payments) {
    if (pay.moneySource === 'COMMON_FUND') {
      commonFundSpentByPayer.set(
        pay.payerId,
        (commonFundSpentByPayer.get(pay.payerId) ?? 0) + pay.amountPaise
      );
    }
  }
  for (const [payerId, spend] of commonFundSpentByPayer.entries()) {
    const held = custodyByParticipant.get(payerId) ?? 0;
    if (spend > held) {
      const name = participantMap.get(payerId)?.name ?? 'Payer';
      throw new AppError(
        `Insufficient common fund held by ${name}. Available: Rs.${(held / 100).toFixed(2)}`,
        400,
        'INSUFFICIENT_COMMON_FUND'
      );
    }
  }

  const txnCode = await getNextTxnCode(trip._id.toString());
  const transaction = await Transaction.create({
    tripId: trip._id,
    txnCode,
    transactionType: 'EXPENSE',
    amountPaise: dto.amountPaise,
    purpose: dto.purpose.trim(),
    notes: dto.notes ?? '',
    transactionDate: dto.date,
    status: 'ACTIVE',
    idempotencyKey: dto.idempotencyKey,
    metadata: {
      splitMethod: dto.splitMethod,
      restaurantName: dto.restaurantName ?? '',
      extraChargesPaise: dto.extraChargesPaise ?? 0,
      beneficiaryIds: allocations.map((a) => a.participantId),
    },
    createdBy: dto.adminId,
  });

  await ExpenseAllocation.insertMany(
    allocations.map((a) => ({
      tripId: trip._id,
      expenseTransactionId: transaction._id,
      participantId: a.participantId,
      allocatedAmountPaise: a.allocatedAmountPaise,
      baseFoodAmountPaise: a.baseFoodAmountPaise ?? 0,
      extraChargePaise: a.extraChargePaise ?? 0,
      refundedAmountPaise: 0,
    }))
  );

  if (dto.payments.length > 0) {
    await PaymentRecord.insertMany(
      dto.payments.map((p) => ({
        tripId: trip._id,
        expenseTransactionId: transaction._id,
        payerId: p.payerId,
        amountPaise: p.amountPaise,
        moneySource: p.moneySource,
        paymentMethod: p.paymentMethod,
        paymentDate: p.paymentDate ?? dto.date,
        refundedAmountPaise: 0,
        status: 'ACTIVE',
      }))
    );
  }

  const ledgerDocs = [
    ...allocations.map((a) => ({
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'EXPENSE_ALLOCATION',
      participantId: a.participantId,
      debitPaise: a.allocatedAmountPaise,
      creditPaise: 0,
    })),
    ...dto.payments.map((p) => ({
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: p.moneySource === 'COMMON_FUND' ? 'COMMON_FUND_CUSTODY' : 'PERSONAL_PAYMENT_CREDIT',
      participantId: p.payerId,
      debitPaise: 0,
      creditPaise: p.amountPaise,
    })),
  ];
  if (dto.amountPaise - totalPaidPaise > 0) {
    ledgerDocs.push({
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'PENDING_BILL_LIABILITY',
      participantId: null as unknown as string,
      debitPaise: 0,
      creditPaise: dto.amountPaise - totalPaidPaise,
    });
  }
  await LedgerEntry.insertMany(ledgerDocs);

  await AuditLog.create({
    tripId: trip._id,
    transactionId: transaction._id,
    action: 'CREATE',
    updatedData: { transaction: transaction.toObject(), allocations, payments: dto.payments },
    performedBy: dto.adminId,
  });

  return { transaction, deduplicated: false };
}

export async function recordBillPayment(dto: {
  expenseTransactionId: string;
  adminId: string;
  payerId: string;
  amountPaise: number;
  moneySource: MoneySource;
  paymentMethod: PaymentMethod;
  date: Date;
  idempotencyKey: string;
}) {
  const existing = await checkIdempotency(dto.idempotencyKey);
  if (existing) return { transaction: existing, deduplicated: true };

  validatePositivePaise(dto.amountPaise, 'Bill payment amount');
  const expenseTxn = await Transaction.findById(dto.expenseTransactionId);
  if (!expenseTxn || expenseTxn.transactionType !== 'EXPENSE' || expenseTxn.status !== 'ACTIVE') {
    throw new AppError('Active expense bill not found', 404, 'NOT_FOUND');
  }

  const trip = await assertAdminTrip(expenseTxn.tripId.toString(), dto.adminId);
  await assertTripWritable(trip);

  const { summary } = await loadTripFinancialBundle(trip._id.toString());
  const expenseSummary = summary.expenses.find((e) => e.id === expenseTxn._id.toString());
  if (!expenseSummary) {
    throw new AppError('Expense summary not found', 404, 'NOT_FOUND');
  }
  if (dto.amountPaise > expenseSummary.pendingPaise) {
    throw new AppError(
      `Payment exceeds pending bill amount (Rs.${(expenseSummary.pendingPaise / 100).toFixed(2)})`,
      400,
      'EXCEEDS_PENDING_BILL'
    );
  }

  const payer = summary.participants.find((p) => p.participantId === dto.payerId);
  if (!payer) {
    throw new AppError('Invalid payer participant', 400, 'INVALID_PARTICIPANT');
  }
  if (dto.moneySource === 'COMMON_FUND' && dto.amountPaise > payer.commonMoneyHeldPaise) {
    throw new AppError(
      `Insufficient common fund held by ${payer.name}`,
      400,
      'INSUFFICIENT_COMMON_FUND'
    );
  }

  const txnCode = await getNextTxnCode(trip._id.toString());
  const transaction = await Transaction.create({
    tripId: trip._id,
    txnCode,
    transactionType: 'BILL_PAYMENT',
    amountPaise: dto.amountPaise,
    purpose: `Bill payment for ${expenseTxn.purpose}`,
    transactionDate: dto.date,
    referenceId: expenseTxn._id,
    status: 'ACTIVE',
    idempotencyKey: dto.idempotencyKey,
    metadata: {
      expenseTransactionId: expenseTxn._id.toString(),
      payerId: dto.payerId,
      moneySource: dto.moneySource,
      paymentMethod: dto.paymentMethod,
    },
    createdBy: dto.adminId,
  });

  await PaymentRecord.create({
    tripId: trip._id,
    expenseTransactionId: expenseTxn._id,
    billPaymentTransactionId: transaction._id,
    payerId: dto.payerId,
    amountPaise: dto.amountPaise,
    moneySource: dto.moneySource,
    paymentMethod: dto.paymentMethod,
    paymentDate: dto.date,
    refundedAmountPaise: 0,
    status: 'ACTIVE',
  });

  await LedgerEntry.insertMany([
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'PENDING_BILL_LIABILITY',
      participantId: null,
      debitPaise: dto.amountPaise,
      creditPaise: 0,
    },
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType:
        dto.moneySource === 'COMMON_FUND' ? 'COMMON_FUND_CUSTODY' : 'PERSONAL_PAYMENT_CREDIT',
      participantId: dto.payerId,
      debitPaise: 0,
      creditPaise: dto.amountPaise,
    },
  ]);

  await AuditLog.create({
    tripId: trip._id,
    transactionId: transaction._id,
    action: 'CREATE',
    updatedData: transaction.toObject(),
    performedBy: dto.adminId,
  });

  return { transaction, deduplicated: false };
}

export async function recordLoan(dto: {
  tripId: string;
  adminId: string;
  loanType: 'PERSONAL_LOAN' | 'FUND_ADVANCE';
  lenderId?: string | null;
  custodianId?: string | null;
  borrowerId: string;
  amountPaise: number;
  purpose: string;
  paymentMethod: PaymentMethod;
  date: Date;
  idempotencyKey: string;
}) {
  const existing = await checkIdempotency(dto.idempotencyKey);
  if (existing) return { transaction: existing, deduplicated: true };

  const trip = await assertAdminTrip(dto.tripId, dto.adminId);
  await assertTripWritable(trip);
  validatePositivePaise(dto.amountPaise, 'Loan amount');

  const { summary } = await loadTripFinancialBundle(trip._id.toString());
  const pMap = new Map(summary.participants.map((p) => [p.participantId, p]));
  if (!pMap.has(dto.borrowerId)) {
    throw new AppError('Invalid borrower', 400, 'INVALID_PARTICIPANT');
  }

  if (dto.loanType === 'PERSONAL_LOAN') {
    if (!dto.lenderId || !pMap.has(dto.lenderId)) {
      throw new AppError('Valid lender is required', 400, 'INVALID_PARTICIPANT');
    }
    if (dto.lenderId === dto.borrowerId) {
      throw new AppError('Lender and borrower cannot be the same participant', 400, 'SAME_PARTICIPANT');
    }
  } else {
    if (!dto.custodianId || !pMap.has(dto.custodianId)) {
      throw new AppError('Valid common fund custodian is required', 400, 'INVALID_PARTICIPANT');
    }
    const custodian = pMap.get(dto.custodianId)!;
    if (dto.amountPaise > custodian.commonMoneyHeldPaise) {
      throw new AppError(
        `Insufficient common fund held by ${custodian.name}`,
        400,
        'INSUFFICIENT_COMMON_FUND'
      );
    }
  }

  const txnCode = await getNextTxnCode(trip._id.toString());
  const borrowerName = pMap.get(dto.borrowerId)?.name ?? '';
  const lenderName = dto.lenderId ? pMap.get(dto.lenderId)?.name : 'Common Fund';

  const transaction = await Transaction.create({
    tripId: trip._id,
    txnCode,
    transactionType: dto.loanType,
    amountPaise: dto.amountPaise,
    purpose: dto.purpose.trim() || `${lenderName} -> ${borrowerName}`,
    transactionDate: dto.date,
    status: 'ACTIVE',
    idempotencyKey: dto.idempotencyKey,
    metadata: {
      loanType: dto.loanType,
      lenderId: dto.lenderId ?? null,
      custodianId: dto.custodianId ?? null,
      borrowerId: dto.borrowerId,
      paymentMethod: dto.paymentMethod,
    },
    createdBy: dto.adminId,
  });

  const loan = await LoanRecord.create({
    tripId: trip._id,
    transactionId: transaction._id,
    loanType: dto.loanType,
    lenderId: dto.loanType === 'PERSONAL_LOAN' ? dto.lenderId : null,
    custodianId: dto.loanType === 'FUND_ADVANCE' ? dto.custodianId : null,
    borrowerId: dto.borrowerId,
    principalPaise: dto.amountPaise,
    purpose: dto.purpose.trim(),
    paymentMethod: dto.paymentMethod,
    loanDate: dto.date,
    status: 'OPEN',
  });

  await LedgerEntry.insertMany([
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: dto.loanType === 'PERSONAL_LOAN' ? 'PERSONAL_LOAN_PAYABLE' : 'FUND_ADVANCE_RECEIVABLE',
      participantId: dto.borrowerId,
      debitPaise: dto.amountPaise,
      creditPaise: 0,
    },
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: dto.loanType === 'PERSONAL_LOAN' ? 'PERSONAL_LOAN_RECEIVABLE' : 'COMMON_FUND_CUSTODY',
      participantId: dto.loanType === 'PERSONAL_LOAN' ? dto.lenderId : dto.custodianId,
      debitPaise: 0,
      creditPaise: dto.amountPaise,
    },
  ]);

  await AuditLog.create({
    tripId: trip._id,
    transactionId: transaction._id,
    action: 'CREATE',
    updatedData: loan.toObject(),
    performedBy: dto.adminId,
  });

  return { transaction, loan, deduplicated: false };
}

export async function recordRepayment(dto: {
  loanId: string;
  adminId: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  receivedById?: string;
  date: Date;
  idempotencyKey: string;
}) {
  const existing = await checkIdempotency(dto.idempotencyKey);
  if (existing) return { transaction: existing, deduplicated: true };

  validatePositivePaise(dto.amountPaise, 'Repayment amount');
  const loanDoc = await LoanRecord.findById(dto.loanId);
  if (!loanDoc || loanDoc.status === 'VOIDED') {
    throw new AppError('Loan record not found', 404, 'NOT_FOUND');
  }

  const trip = await assertAdminTrip(loanDoc.tripId.toString(), dto.adminId);
  await assertTripWritable(trip);

  const { summary } = await loadTripFinancialBundle(trip._id.toString());
  const loanSummary = summary.loans.find((l) => l.id === loanDoc._id.toString());
  if (!loanSummary) {
    throw new AppError('Loan summary not found', 404, 'NOT_FOUND');
  }
  if (dto.amountPaise > loanSummary.pendingPaise) {
    throw new AppError(
      `Repayment cannot exceed pending loan amount (Rs.${(loanSummary.pendingPaise / 100).toFixed(2)})`,
      400,
      'EXCEEDS_LOAN_BALANCE'
    );
  }

  const receiverId =
    loanDoc.loanType === 'PERSONAL_LOAN'
      ? loanDoc.lenderId!.toString()
      : dto.receivedById ?? loanDoc.custodianId!.toString();

  const pIds = new Set(summary.participants.map((p) => p.participantId));
  if (!pIds.has(receiverId)) {
    throw new AppError('Invalid receiver participant', 400, 'INVALID_PARTICIPANT');
  }

  const txnCode = await getNextTxnCode(trip._id.toString());
  const borrowerName = summary.participants.find((p) => p.participantId === loanSummary.borrowerId)?.name ?? '';
  const receiverName = summary.participants.find((p) => p.participantId === receiverId)?.name ?? '';

  const transaction = await Transaction.create({
    tripId: trip._id,
    txnCode,
    transactionType: loanDoc.loanType === 'PERSONAL_LOAN' ? 'LOAN_REPAYMENT' : 'ADVANCE_REPAYMENT',
    amountPaise: dto.amountPaise,
    purpose: `Repayment: ${borrowerName} to ${receiverName}`,
    transactionDate: dto.date,
    referenceId: loanDoc.transactionId,
    status: 'ACTIVE',
    idempotencyKey: dto.idempotencyKey,
    metadata: {
      loanId: loanDoc._id.toString(),
      receivedById: receiverId,
      paymentMethod: dto.paymentMethod,
    },
    createdBy: dto.adminId,
  });

  await RepaymentRecord.create({
    tripId: trip._id,
    transactionId: transaction._id,
    loanId: loanDoc._id,
    amountPaise: dto.amountPaise,
    paymentMethod: dto.paymentMethod,
    receivedById: receiverId,
    repaymentDate: dto.date,
  });

  const newPending = loanSummary.pendingPaise - dto.amountPaise;
  loanDoc.status = newPending === 0 ? 'REPAID' : 'PARTIAL';
  await loanDoc.save();

  await LedgerEntry.insertMany([
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType:
        loanDoc.loanType === 'PERSONAL_LOAN' ? 'PERSONAL_LOAN_RECEIVABLE' : 'COMMON_FUND_CUSTODY',
      participantId: receiverId,
      debitPaise: dto.amountPaise,
      creditPaise: 0,
    },
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType:
        loanDoc.loanType === 'PERSONAL_LOAN' ? 'PERSONAL_LOAN_PAYABLE' : 'FUND_ADVANCE_RECEIVABLE',
      participantId: loanDoc.borrowerId,
      debitPaise: 0,
      creditPaise: dto.amountPaise,
    },
  ]);

  await AuditLog.create({
    tripId: trip._id,
    transactionId: transaction._id,
    action: 'CREATE',
    updatedData: transaction.toObject(),
    performedBy: dto.adminId,
  });

  return { transaction, deduplicated: false };
}

export async function recordFundTransfer(dto: {
  tripId: string;
  adminId: string;
  senderId: string;
  receiverId: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  date: Date;
  idempotencyKey: string;
}) {
  const existing = await checkIdempotency(dto.idempotencyKey);
  if (existing) return { transaction: existing, deduplicated: true };

  const trip = await assertAdminTrip(dto.tripId, dto.adminId);
  await assertTripWritable(trip);
  validatePositivePaise(dto.amountPaise, 'Transfer amount');

  if (dto.senderId === dto.receiverId) {
    throw new AppError('Sender and receiver cannot be the same participant', 400, 'SAME_PARTICIPANT');
  }

  const { summary } = await loadTripFinancialBundle(trip._id.toString());
  const sender = summary.participants.find((p) => p.participantId === dto.senderId);
  const receiver = summary.participants.find((p) => p.participantId === dto.receiverId);
  if (!sender || !receiver) {
    throw new AppError('Invalid sender or receiver participant', 400, 'INVALID_PARTICIPANT');
  }
  if (dto.amountPaise > sender.commonMoneyHeldPaise) {
    throw new AppError(
      `Transfer amount exceeds available common fund held by ${sender.name} (Rs.${(sender.commonMoneyHeldPaise / 100).toFixed(2)})`,
      400,
      'INSUFFICIENT_COMMON_FUND'
    );
  }

  const txnCode = await getNextTxnCode(trip._id.toString());
  const transaction = await Transaction.create({
    tripId: trip._id,
    txnCode,
    transactionType: 'FUND_TRANSFER',
    amountPaise: dto.amountPaise,
    purpose: `${sender.name} to ${receiver.name}`,
    transactionDate: dto.date,
    status: 'ACTIVE',
    idempotencyKey: dto.idempotencyKey,
    metadata: {
      senderId: dto.senderId,
      receiverId: dto.receiverId,
      paymentMethod: dto.paymentMethod,
    },
    createdBy: dto.adminId,
  });

  await FundTransferRecord.create({
    tripId: trip._id,
    transactionId: transaction._id,
    senderId: dto.senderId,
    receiverId: dto.receiverId,
    amountPaise: dto.amountPaise,
    paymentMethod: dto.paymentMethod,
    transferDate: dto.date,
  });

  await LedgerEntry.insertMany([
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'COMMON_FUND_CUSTODY',
      participantId: dto.receiverId,
      debitPaise: dto.amountPaise,
      creditPaise: 0,
    },
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'COMMON_FUND_CUSTODY',
      participantId: dto.senderId,
      debitPaise: 0,
      creditPaise: dto.amountPaise,
    },
  ]);

  await AuditLog.create({
    tripId: trip._id,
    transactionId: transaction._id,
    action: 'CREATE',
    updatedData: transaction.toObject(),
    performedBy: dto.adminId,
  });

  return { transaction, deduplicated: false };
}

export async function recordRefund(dto: {
  tripId: string;
  adminId: string;
  expenseTransactionId: string;
  originalPaymentId: string;
  amountPaise: number;
  receivedById: string;
  paymentMethod: PaymentMethod;
  date: Date;
  allocationAdjustments?: Array<{ participantId: string; amountPaise: number }>;
  idempotencyKey: string;
}) {
  const existing = await checkIdempotency(dto.idempotencyKey);
  if (existing) return { transaction: existing, deduplicated: true };

  const trip = await assertAdminTrip(dto.tripId, dto.adminId);
  await assertTripWritable(trip);
  validatePositivePaise(dto.amountPaise, 'Refund amount');

  const { summary } = await loadTripFinancialBundle(trip._id.toString());
  const expense = summary.expenses.find((e) => e.id === dto.expenseTransactionId);
  if (!expense) {
    throw new AppError('Original expense not found', 404, 'NOT_FOUND');
  }
  const payment = expense.payments.find((p) => p.id === dto.originalPaymentId);
  if (!payment) {
    throw new AppError('Original payment record not found for this expense', 404, 'NOT_FOUND');
  }
  if (dto.amountPaise > payment.refundableRemainingPaise) {
    throw new AppError(
      `Refund exceeds refundable payment balance (Rs.${(payment.refundableRemainingPaise / 100).toFixed(2)})`,
      400,
      'EXCEEDS_REFUNDABLE'
    );
  }
  if (!summary.participants.some((p) => p.participantId === dto.receivedById)) {
    throw new AppError('Invalid receiver participant', 400, 'INVALID_PARTICIPANT');
  }

  let adjustments: Array<{ participantId: string; amountPaise: number }>;
  if (dto.allocationAdjustments && dto.allocationAdjustments.length > 0) {
    const sumAdj = dto.allocationAdjustments.reduce((s, a) => s + a.amountPaise, 0);
    if (sumAdj !== dto.amountPaise) {
      throw new AppError('Refund share adjustments must sum to refund amount', 400, 'ALLOCATION_MISMATCH');
    }
    const allocMap = new Map(expense.allocations.map((a) => [a.participantId, a.netSharePaise]));
    for (const adj of dto.allocationAdjustments) {
      const remainingShare = allocMap.get(adj.participantId) ?? 0;
      if (adj.amountPaise < 0 || adj.amountPaise > remainingShare) {
        throw new AppError(
          'Participant refund adjustment cannot exceed their remaining net expense share',
          400,
          'INVALID_REFUND_ALLOCATION'
        );
      }
    }
    adjustments = dto.allocationAdjustments.filter((a) => a.amountPaise > 0);
  } else if (expense.splitMethod === 'EQUAL') {
    const eligible = expense.allocations.filter((a) => a.netSharePaise > 0).map((a) => a.participantId);
    adjustments = splitEquallyPaise(dto.amountPaise, eligible);
  } else {
    adjustments = allocateProportionallyPaise(
      dto.amountPaise,
      expense.allocations.map((a) => ({
        participantId: a.participantId,
        weightPaise: a.netSharePaise,
      }))
    ).filter((a) => a.amountPaise > 0);
  }

  const txnCode = await getNextTxnCode(trip._id.toString());
  const transaction = await Transaction.create({
    tripId: trip._id,
    txnCode,
    transactionType: 'REFUND',
    amountPaise: dto.amountPaise,
    purpose: `Refund: ${expense.purpose}`,
    transactionDate: dto.date,
    referenceId: dto.expenseTransactionId,
    status: 'ACTIVE',
    idempotencyKey: dto.idempotencyKey,
    metadata: {
      expenseTransactionId: dto.expenseTransactionId,
      originalPaymentId: dto.originalPaymentId,
      receivedById: dto.receivedById,
      paymentMethod: dto.paymentMethod,
    },
    createdBy: dto.adminId,
  });

  await RefundRecord.create({
    tripId: trip._id,
    transactionId: transaction._id,
    expenseTransactionId: dto.expenseTransactionId,
    originalPaymentId: dto.originalPaymentId,
    amountPaise: dto.amountPaise,
    receivedById: dto.receivedById,
    paymentMethod: dto.paymentMethod,
    refundDate: dto.date,
    allocationAdjustments: adjustments,
  });

  await LedgerEntry.insertMany([
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType:
        payment.moneySource === 'COMMON_FUND' ? 'COMMON_FUND_CUSTODY' : 'PERSONAL_PAYMENT_CREDIT',
      participantId: payment.moneySource === 'COMMON_FUND' ? dto.receivedById : payment.payerId,
      debitPaise: dto.amountPaise,
      creditPaise: 0,
    },
    ...adjustments.map((adj) => ({
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'EXPENSE_ALLOCATION',
      participantId: adj.participantId,
      debitPaise: 0,
      creditPaise: adj.amountPaise,
    })),
  ]);

  await AuditLog.create({
    tripId: trip._id,
    transactionId: transaction._id,
    action: 'CREATE',
    updatedData: transaction.toObject(),
    performedBy: dto.adminId,
  });

  return { transaction, deduplicated: false };
}

export async function recordSettlement(dto: {
  tripId: string;
  adminId: string;
  settlementType: 'GROUP_SETTLEMENT' | 'PERSONAL_LOAN_SETTLEMENT' | 'SELF_RETAIN';
  payerId: string;
  receiverId: string;
  amountPaise: number;
  moneySource: MoneySource;
  paymentMethod: PaymentMethod;
  date: Date;
  loanId?: string;
  idempotencyKey: string;
}) {
  const existing = await checkIdempotency(dto.idempotencyKey);
  if (existing) return { transaction: existing, deduplicated: true };

  const trip = await assertAdminTrip(dto.tripId, dto.adminId);
  await assertTripWritable(trip);
  validatePositivePaise(dto.amountPaise, 'Settlement amount');

  const { summary } = await loadTripFinancialBundle(trip._id.toString());
  const pMap = new Map(summary.participants.map((p) => [p.participantId, p]));
  const payer = pMap.get(dto.payerId);
  const receiver = pMap.get(dto.receiverId);
  if (!payer || !receiver) {
    throw new AppError('Invalid settlement participant', 400, 'INVALID_PARTICIPANT');
  }

  if (dto.settlementType === 'PERSONAL_LOAN_SETTLEMENT') {
    if (!dto.loanId) {
      throw new AppError('Loan ID is required for personal loan settlement', 400, 'MISSING_LOAN_ID');
    }
    const loan = summary.loans.find((l) => l.id === dto.loanId && l.loanType === 'PERSONAL_LOAN');
    if (!loan || dto.amountPaise > loan.pendingPaise) {
      throw new AppError('Settlement exceeds pending loan balance', 400, 'EXCEEDS_LOAN_BALANCE');
    }
  } else if (dto.moneySource === 'COMMON_FUND') {
    if (dto.amountPaise > payer.commonMoneyHeldPaise) {
      throw new AppError(
        `Insufficient common fund held by ${payer.name}`,
        400,
        'INSUFFICIENT_COMMON_FUND'
      );
    }
    if (dto.amountPaise > receiver.netGroupBalancePaise) {
      throw new AppError(
        `Settlement exceeds ${receiver.name}'s receivable group balance`,
        400,
        'EXCEEDS_GROUP_BALANCE'
      );
    }
  } else {
    if (dto.payerId === dto.receiverId) {
      throw new AppError('Payer and receiver cannot be same for direct personal settlement', 400, 'SAME_PARTICIPANT');
    }
    if (dto.amountPaise > Math.max(0, -payer.netGroupBalancePaise)) {
      throw new AppError(
        `Settlement exceeds ${payer.name}'s payable group balance`,
        400,
        'EXCEEDS_GROUP_BALANCE'
      );
    }
  }

  const txnCode = await getNextTxnCode(trip._id.toString());
  const label =
    dto.settlementType === 'SELF_RETAIN'
      ? `${payer.name} retains common fund`
      : `Settlement: ${payer.name} to ${receiver.name}`;

  const transaction = await Transaction.create({
    tripId: trip._id,
    txnCode,
    transactionType: 'GROUP_SETTLEMENT',
    amountPaise: dto.amountPaise,
    purpose: label,
    transactionDate: dto.date,
    status: 'ACTIVE',
    idempotencyKey: dto.idempotencyKey,
    metadata: {
      settlementType: dto.settlementType,
      payerId: dto.payerId,
      receiverId: dto.receiverId,
      moneySource: dto.moneySource,
      paymentMethod: dto.paymentMethod,
      loanId: dto.loanId ?? null,
    },
    createdBy: dto.adminId,
  });

  await SettlementRecord.create({
    tripId: trip._id,
    transactionId: transaction._id,
    payerId: dto.payerId,
    receiverId: dto.receiverId,
    amountPaise: dto.amountPaise,
    settlementType: dto.settlementType,
    moneySource: dto.moneySource,
    paymentMethod: dto.paymentMethod,
    settlementDate: dto.date,
    loanId: dto.loanId ?? null,
    status: 'COMPLETED',
  });

  if (dto.settlementType === 'PERSONAL_LOAN_SETTLEMENT' && dto.loanId) {
    const loanDoc = await LoanRecord.findById(dto.loanId);
    const loanSum = summary.loans.find((l) => l.id === dto.loanId);
    if (loanDoc && loanSum) {
      const rem = loanSum.pendingPaise - dto.amountPaise;
      loanDoc.status = rem === 0 ? 'REPAID' : 'PARTIAL';
      await loanDoc.save();
    }
  }

  await LedgerEntry.insertMany([
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: 'SETTLEMENT_RECEIPT',
      participantId: dto.receiverId,
      debitPaise: dto.amountPaise,
      creditPaise: 0,
    },
    {
      tripId: trip._id,
      transactionId: transaction._id,
      accountType: dto.moneySource === 'COMMON_FUND' ? 'COMMON_FUND_CUSTODY' : 'SETTLEMENT_PAYMENT',
      participantId: dto.payerId,
      debitPaise: 0,
      creditPaise: dto.amountPaise,
    },
  ]);

  await AuditLog.create({
    tripId: trip._id,
    transactionId: transaction._id,
    action: 'SETTLE',
    updatedData: transaction.toObject(),
    performedBy: dto.adminId,
  });

  return { transaction, deduplicated: false };
}

export async function editTransaction(dto: {
  transactionId: string;
  adminId: string;
  expectedVersion?: number;
  purpose?: string;
  notes?: string;
  transactionDate?: Date;
  reason?: string;
}) {
  const txn = await Transaction.findById(dto.transactionId);
  if (!txn) {
    throw new AppError('Transaction not found', 404, 'NOT_FOUND');
  }
  const trip = await assertAdminTrip(txn.tripId.toString(), dto.adminId);
  await assertTripWritable(trip);

  if (txn.status !== 'ACTIVE') {
    throw new AppError('Only active transactions can be edited', 400, 'INVALID_STATE');
  }
  if (dto.expectedVersion !== undefined && txn.version !== dto.expectedVersion) {
    throw new AppError(
      'Synchronization conflict: transaction was modified elsewhere',
      409,
      'SYNC_CONFLICT',
      { serverVersion: txn.version, serverTransaction: txn.toObject() }
    );
  }

  const previousData = txn.toObject();
  if (dto.purpose !== undefined) txn.purpose = dto.purpose.trim();
  if (dto.notes !== undefined) txn.notes = dto.notes.trim();
  if (dto.transactionDate !== undefined) txn.transactionDate = dto.transactionDate;
  txn.version += 1;
  await txn.save();

  await AuditLog.create({
    tripId: trip._id,
    transactionId: txn._id,
    action: 'EDIT',
    previousData,
    updatedData: txn.toObject(),
    performedBy: dto.adminId,
    reason: dto.reason ?? 'Transaction metadata updated',
  });

  return txn;
}

export async function reverseTransaction(dto: {
  transactionId: string;
  adminId: string;
  reason?: string;
}) {
  const txn = await Transaction.findById(dto.transactionId);
  if (!txn) {
    throw new AppError('Transaction not found', 404, 'NOT_FOUND');
  }
  const trip = await assertAdminTrip(txn.tripId.toString(), dto.adminId);
  await assertTripWritable(trip);

  if (txn.status !== 'ACTIVE') {
    throw new AppError('Transaction is already reversed or voided', 400, 'ALREADY_REVERSED');
  }

  // Prevent cancelling an expense that has active refunds or bill payments
  if (txn.transactionType === 'EXPENSE') {
    const [activeRefunds, activeBillPayments] = await Promise.all([
      RefundRecord.countDocuments({ expenseTransactionId: txn._id, status: 'ACTIVE' }),
      PaymentRecord.countDocuments({
        expenseTransactionId: txn._id,
        billPaymentTransactionId: { $ne: null },
        status: 'ACTIVE',
      }),
    ]);
    if (activeRefunds > 0 || activeBillPayments > 0) {
      throw new AppError(
        'Cannot cancel an expense with active refunds or subsequent bill payments. Reverse those first.',
        400,
        'HAS_DEPENDENT_RECORDS'
      );
    }
  }

  // Prevent cancelling a loan that has active repayments
  if (txn.transactionType === 'PERSONAL_LOAN' || txn.transactionType === 'FUND_ADVANCE') {
    const loan = await LoanRecord.findOne({ transactionId: txn._id });
    if (loan) {
      const activeRepayments = await RepaymentRecord.countDocuments({ loanId: loan._id, status: 'ACTIVE' });
      if (activeRepayments > 0) {
        throw new AppError(
          'Cannot cancel a loan that has active repayments. Reverse repayments first.',
          400,
          'HAS_DEPENDENT_RECORDS'
        );
      }
      loan.status = 'VOIDED';
      await loan.save();
    }
  }

  const previousData = txn.toObject();
  txn.status = 'REVERSED';
  txn.version += 1;
  await txn.save();

  await Promise.all([
    ContributionRecord.updateMany({ transactionId: txn._id }, { status: 'VOIDED' }),
    PaymentRecord.updateMany({ expenseTransactionId: txn._id }, { status: 'VOIDED' }),
    PaymentRecord.updateMany({ billPaymentTransactionId: txn._id }, { status: 'VOIDED' }),
    FundTransferRecord.updateMany({ transactionId: txn._id }, { status: 'VOIDED' }),
    RefundRecord.updateMany({ transactionId: txn._id }, { status: 'VOIDED' }),
    SettlementRecord.updateMany({ transactionId: txn._id }, { status: 'VOIDED' }),
    RepaymentRecord.updateMany({ transactionId: txn._id }, { status: 'VOIDED' }),
  ]);

  // If reversing a repayment, recompute parent loan status
  if (txn.transactionType === 'LOAN_REPAYMENT' || txn.transactionType === 'ADVANCE_REPAYMENT') {
    const rep = await RepaymentRecord.findOne({ transactionId: txn._id });
    if (rep) {
      const loan = await LoanRecord.findById(rep.loanId);
      if (loan) {
        const remainingActive = await RepaymentRecord.find({ loanId: loan._id, status: 'ACTIVE' });
        const paid = remainingActive.reduce((s, r) => s + r.amountPaise, 0);
        loan.status = paid === 0 ? 'OPEN' : paid >= loan.principalPaise ? 'REPAID' : 'PARTIAL';
        await loan.save();
      }
    }
  }

  // Record reversing ledger entries (swapping debit/credit of original entries)
  const originalLedgers = await LedgerEntry.find({ transactionId: txn._id });
  if (originalLedgers.length > 0) {
    await LedgerEntry.insertMany(
      originalLedgers.map((l) => ({
        tripId: trip._id,
        transactionId: txn._id,
        accountType: `REVERSAL_${l.accountType}`,
        participantId: l.participantId,
        debitPaise: l.creditPaise,
        creditPaise: l.debitPaise,
      }))
    );
  }

  await AuditLog.create({
    tripId: trip._id,
    transactionId: txn._id,
    action: 'REVERSE',
    previousData,
    updatedData: txn.toObject(),
    performedBy: dto.adminId,
    reason: dto.reason ?? 'Cancelled by administrator',
  });

  return txn;
}
