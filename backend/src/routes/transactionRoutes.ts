import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, AppError, type AuthenticatedRequest } from '../middleware/authentication.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  assertAdminTrip,
  editTransaction,
  loadTripFinancialBundle,
  recordBillPayment,
  recordContribution,
  recordExpense,
  recordFundTransfer,
  recordLoan,
  recordRefund,
  recordRepayment,
  recordSettlement,
  reverseTransaction,
} from '../services/tripAccountingService.js';
import { Transaction } from '../models/Transaction.js';
import { AuditLog } from '../models/AuditLog.js';
import { ExpenseAllocation } from '../models/ExpenseAllocation.js';
import { PaymentRecord } from '../models/PaymentRecord.js';
import { RefundRecord } from '../models/RefundRecord.js';

export const transactionRoutes = Router();
transactionRoutes.use(requireAdmin);

const paymentMethodEnum = z.enum(['CASH', 'UPI']);
const moneySourceEnum = z.enum(['COMMON_FUND', 'PERSONAL_MONEY']);

const contributionSchema = z.object({
  tripId: z.string().min(1),
  contributorId: z.string().min(1),
  receivedById: z.string().min(1),
  amountPaise: z.number().int().positive(),
  paymentMethod: paymentMethodEnum,
  date: z.string().min(1),
  notes: z.string().optional(),
  idempotencyKey: z.string().min(1),
});

transactionRoutes.post(
  '/contributions',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = contributionSchema.parse(req.body);
    const result = await recordContribution({
      ...body,
      adminId: req.adminId!,
      date: new Date(body.date),
    });
    const { summary } = await loadTripFinancialBundle(body.tripId);
    res.status(result.deduplicated ? 200 : 201).json({ ...result, summary });
  })
);

const expenseSchema = z.object({
  tripId: z.string().min(1),
  amountPaise: z.number().int().positive(),
  purpose: z.string().trim().min(1, 'Purpose is required'),
  date: z.string().min(1),
  notes: z.string().optional(),
  splitMethod: z.enum(['EQUAL', 'INDIVIDUAL', 'RESTAURANT']),
  beneficiaryIds: z.array(z.string().min(1)).min(1),
  individualAllocations: z
    .array(z.object({ participantId: z.string().min(1), amountPaise: z.number().int().min(0) }))
    .optional(),
  restaurantName: z.string().optional(),
  extraChargesPaise: z.number().int().min(0).optional(),
  payments: z.array(
    z.object({
      payerId: z.string().min(1),
      amountPaise: z.number().int().positive(),
      moneySource: moneySourceEnum,
      paymentMethod: paymentMethodEnum,
      paymentDate: z.string().optional(),
    })
  ),
  allowPendingBill: z.boolean().optional(),
  idempotencyKey: z.string().min(1),
});

transactionRoutes.post(
  '/expenses',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = expenseSchema.parse(req.body);
    const result = await recordExpense({
      ...body,
      adminId: req.adminId!,
      date: new Date(body.date),
      payments: body.payments.map((p) => ({
        ...p,
        paymentDate: p.paymentDate ? new Date(p.paymentDate) : undefined,
      })),
    });
    const { summary } = await loadTripFinancialBundle(body.tripId);
    res.status(result.deduplicated ? 200 : 201).json({ ...result, summary });
  })
);

const billPaymentSchema = z.object({
  payerId: z.string().min(1),
  amountPaise: z.number().int().positive(),
  moneySource: moneySourceEnum,
  paymentMethod: paymentMethodEnum,
  date: z.string().min(1),
  idempotencyKey: z.string().min(1),
});

transactionRoutes.post(
  '/expenses/:id/payments',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = billPaymentSchema.parse(req.body);
    const result = await recordBillPayment({
      ...body,
      expenseTransactionId: String(req.params.id),
      adminId: req.adminId!,
      date: new Date(body.date),
    });
    const { summary } = await loadTripFinancialBundle(result.transaction.tripId.toString());
    res.status(result.deduplicated ? 200 : 201).json({ ...result, summary });
  })
);

const loanSchema = z.object({
  tripId: z.string().min(1),
  loanType: z.enum(['PERSONAL_LOAN', 'FUND_ADVANCE']),
  lenderId: z.string().nullable().optional(),
  custodianId: z.string().nullable().optional(),
  borrowerId: z.string().min(1),
  amountPaise: z.number().int().positive(),
  purpose: z.string().optional().default(''),
  paymentMethod: paymentMethodEnum,
  date: z.string().min(1),
  idempotencyKey: z.string().min(1),
});

transactionRoutes.post(
  '/loans',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = loanSchema.parse(req.body);
    const result = await recordLoan({
      ...body,
      adminId: req.adminId!,
      date: new Date(body.date),
    });
    const { summary } = await loadTripFinancialBundle(body.tripId);
    res.status(result.deduplicated ? 200 : 201).json({ ...result, summary });
  })
);

const repaymentSchema = z.object({
  amountPaise: z.number().int().positive(),
  paymentMethod: paymentMethodEnum,
  receivedById: z.string().optional(),
  date: z.string().min(1),
  idempotencyKey: z.string().min(1),
});

transactionRoutes.post(
  '/loans/:id/repayments',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = repaymentSchema.parse(req.body);
    const result = await recordRepayment({
      ...body,
      loanId: String(req.params.id),
      adminId: req.adminId!,
      date: new Date(body.date),
    });
    const { summary } = await loadTripFinancialBundle(result.transaction.tripId.toString());
    res.status(result.deduplicated ? 200 : 201).json({ ...result, summary });
  })
);

const fundTransferSchema = z.object({
  tripId: z.string().min(1),
  senderId: z.string().min(1),
  receiverId: z.string().min(1),
  amountPaise: z.number().int().positive(),
  paymentMethod: paymentMethodEnum,
  date: z.string().min(1),
  idempotencyKey: z.string().min(1),
});

transactionRoutes.post(
  '/fund-transfers',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = fundTransferSchema.parse(req.body);
    const result = await recordFundTransfer({
      ...body,
      adminId: req.adminId!,
      date: new Date(body.date),
    });
    const { summary } = await loadTripFinancialBundle(body.tripId);
    res.status(result.deduplicated ? 200 : 201).json({ ...result, summary });
  })
);

const refundSchema = z.object({
  tripId: z.string().min(1),
  expenseTransactionId: z.string().min(1),
  originalPaymentId: z.string().min(1),
  amountPaise: z.number().int().positive(),
  receivedById: z.string().min(1),
  paymentMethod: paymentMethodEnum,
  date: z.string().min(1),
  allocationAdjustments: z
    .array(z.object({ participantId: z.string().min(1), amountPaise: z.number().int().min(0) }))
    .optional(),
  idempotencyKey: z.string().min(1),
});

transactionRoutes.post(
  '/refunds',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = refundSchema.parse(req.body);
    const result = await recordRefund({
      ...body,
      adminId: req.adminId!,
      date: new Date(body.date),
    });
    const { summary } = await loadTripFinancialBundle(body.tripId);
    res.status(result.deduplicated ? 200 : 201).json({ ...result, summary });
  })
);

transactionRoutes.get(
  '/trips/:id/transactions',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    const { type, search, from, to } = req.query;

    const filter: Record<string, unknown> = { tripId: trip._id };
    if (type && type !== 'ALL') {
      filter.transactionType = String(type);
    }
    if (from || to) {
      const dateCond: Record<string, Date> = {};
      if (from) dateCond.$gte = new Date(String(from));
      if (to) {
        const end = new Date(String(to));
        end.setHours(23, 59, 59, 999);
        dateCond.$lte = end;
      }
      filter.transactionDate = dateCond;
    }
    if (search) {
      const regex = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ purpose: regex }, { txnCode: regex }, { notes: regex }];
    }

    const transactions = await Transaction.find(filter)
      .sort({ transactionDate: -1, createdAt: -1 })
      .lean();
    res.json({ transactions });
  })
);

transactionRoutes.get(
  '/transactions/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const txn = await Transaction.findById(req.params.id).lean();
    if (!txn) {
      throw new AppError('Transaction not found', 404, 'NOT_FOUND');
    }
    await assertAdminTrip(txn.tripId.toString(), req.adminId!);
    const [auditLogs, allocations, payments, refunds] = await Promise.all([
      AuditLog.find({ transactionId: txn._id }).sort({ timestamp: -1 }).lean(),
      ExpenseAllocation.find({ expenseTransactionId: txn._id }).lean(),
      PaymentRecord.find({ expenseTransactionId: txn._id }).lean(),
      RefundRecord.find({ expenseTransactionId: txn._id }).lean(),
    ]);
    res.json({ transaction: txn, auditLogs, allocations, payments, refunds });
  })
);

const editTxnSchema = z.object({
  expectedVersion: z.number().int().optional(),
  purpose: z.string().trim().min(1).optional(),
  notes: z.string().optional(),
  transactionDate: z.string().optional(),
  reason: z.string().optional(),
});

transactionRoutes.patch(
  '/transactions/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = editTxnSchema.parse(req.body);
    const updated = await editTransaction({
      transactionId: String(req.params.id),
      adminId: req.adminId!,
      expectedVersion: body.expectedVersion,
      purpose: body.purpose,
      notes: body.notes,
      transactionDate: body.transactionDate ? new Date(body.transactionDate) : undefined,
      reason: body.reason,
    });
    const { summary } = await loadTripFinancialBundle(updated.tripId.toString());
    res.json({ transaction: updated, summary });
  })
);

transactionRoutes.post(
  '/transactions/:id/reverse',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const reversed = await reverseTransaction({
      transactionId: String(req.params.id),
      adminId: req.adminId!,
      reason,
    });
    const { summary } = await loadTripFinancialBundle(reversed.tripId.toString());
    res.json({ transaction: reversed, summary });
  })
);

transactionRoutes.get(
  '/trips/:id/settlements',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    const { input, summary } = await loadTripFinancialBundle(trip._id.toString());
    res.json({
      tripId: trip._id.toString(),
      remainingCommonFundPaise: summary.remainingCommonFundPaise,
      totalPendingBillsPaise: summary.totalPendingBillsPaise,
      totalOutstandingAdvancesPaise: summary.totalOutstandingAdvancesPaise,
      totalOutstandingPersonalLoansPaise: summary.totalOutstandingPersonalLoansPaise,
      isSettled: summary.isSettled,
      participants: summary.participants,
      suggestedGroupSettlements: summary.suggestedGroupSettlements,
      suggestedPersonalLoanSettlements: summary.suggestedPersonalLoanSettlements,
      outstandingAdvances: summary.outstandingAdvances,
      recordedSettlements: input.settlements,
    });
  })
);

const settlementSchema = z.object({
  tripId: z.string().min(1),
  settlementType: z.enum(['GROUP_SETTLEMENT', 'PERSONAL_LOAN_SETTLEMENT', 'SELF_RETAIN']),
  payerId: z.string().min(1),
  receiverId: z.string().min(1),
  amountPaise: z.number().int().positive(),
  moneySource: moneySourceEnum,
  paymentMethod: paymentMethodEnum,
  date: z.string().min(1),
  loanId: z.string().optional(),
  idempotencyKey: z.string().min(1),
});

transactionRoutes.post(
  '/settlements',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const body = settlementSchema.parse(req.body);
    const result = await recordSettlement({
      ...body,
      adminId: req.adminId!,
      date: new Date(body.date),
    });
    const { summary } = await loadTripFinancialBundle(body.tripId);
    res.status(result.deduplicated ? 200 : 201).json({ ...result, summary });
  })
);
