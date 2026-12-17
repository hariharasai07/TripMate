import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, AppError, type AuthenticatedRequest } from '../middleware/authentication.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  editTransaction,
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

export const syncRoutes = Router();
syncRoutes.use(requireAdmin);

const syncSchema = z.object({
  operations: z.array(
    z.object({
      operationId: z.string().min(1),
      idempotencyKey: z.string().min(1),
      operationType: z.enum([
        'CONTRIBUTION',
        'EXPENSE',
        'BILL_PAYMENT',
        'LOAN',
        'REPAYMENT',
        'FUND_TRANSFER',
        'REFUND',
        'SETTLEMENT',
        'EDIT_TRANSACTION',
        'REVERSE_TRANSACTION',
      ]),
      payload: z.record(z.unknown()),
    })
  ),
});

syncRoutes.post(
  '/sync',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { operations } = syncSchema.parse(req.body);
    const results: Array<{
      operationId: string;
      status: 'SYNCED' | 'CONFLICT' | 'FAILED';
      error?: string;
      serverData?: unknown;
    }> = [];

    for (const op of operations) {
      try {
        const p = op.payload as Record<string, any>;
        switch (op.operationType) {
          case 'CONTRIBUTION':
            await recordContribution({
              tripId: p.tripId,
              adminId: req.adminId!,
              contributorId: p.contributorId,
              receivedById: p.receivedById,
              amountPaise: p.amountPaise,
              paymentMethod: p.paymentMethod,
              date: new Date(p.date),
              notes: p.notes,
              idempotencyKey: op.idempotencyKey,
            });
            break;
          case 'EXPENSE':
            await recordExpense({
              tripId: p.tripId,
              adminId: req.adminId!,
              amountPaise: p.amountPaise,
              purpose: p.purpose,
              date: new Date(p.date),
              notes: p.notes,
              splitMethod: p.splitMethod,
              beneficiaryIds: p.beneficiaryIds,
              individualAllocations: p.individualAllocations,
              restaurantName: p.restaurantName,
              extraChargesPaise: p.extraChargesPaise,
              payments: (p.payments ?? []).map((pay: any) => ({
                ...pay,
                paymentDate: pay.paymentDate ? new Date(pay.paymentDate) : undefined,
              })),
              allowPendingBill: p.allowPendingBill,
              idempotencyKey: op.idempotencyKey,
            });
            break;
          case 'BILL_PAYMENT':
            await recordBillPayment({
              expenseTransactionId: p.expenseTransactionId,
              adminId: req.adminId!,
              payerId: p.payerId,
              amountPaise: p.amountPaise,
              moneySource: p.moneySource,
              paymentMethod: p.paymentMethod,
              date: new Date(p.date),
              idempotencyKey: op.idempotencyKey,
            });
            break;
          case 'LOAN':
            await recordLoan({
              tripId: p.tripId,
              adminId: req.adminId!,
              loanType: p.loanType,
              lenderId: p.lenderId,
              custodianId: p.custodianId,
              borrowerId: p.borrowerId,
              amountPaise: p.amountPaise,
              purpose: p.purpose ?? '',
              paymentMethod: p.paymentMethod,
              date: new Date(p.date),
              idempotencyKey: op.idempotencyKey,
            });
            break;
          case 'REPAYMENT':
            await recordRepayment({
              loanId: p.loanId,
              adminId: req.adminId!,
              amountPaise: p.amountPaise,
              paymentMethod: p.paymentMethod,
              receivedById: p.receivedById,
              date: new Date(p.date),
              idempotencyKey: op.idempotencyKey,
            });
            break;
          case 'FUND_TRANSFER':
            await recordFundTransfer({
              tripId: p.tripId,
              adminId: req.adminId!,
              senderId: p.senderId,
              receiverId: p.receiverId,
              amountPaise: p.amountPaise,
              paymentMethod: p.paymentMethod,
              date: new Date(p.date),
              idempotencyKey: op.idempotencyKey,
            });
            break;
          case 'REFUND':
            await recordRefund({
              tripId: p.tripId,
              adminId: req.adminId!,
              expenseTransactionId: p.expenseTransactionId,
              originalPaymentId: p.originalPaymentId,
              amountPaise: p.amountPaise,
              receivedById: p.receivedById,
              paymentMethod: p.paymentMethod,
              date: new Date(p.date),
              allocationAdjustments: p.allocationAdjustments,
              idempotencyKey: op.idempotencyKey,
            });
            break;
          case 'SETTLEMENT':
            await recordSettlement({
              tripId: p.tripId,
              adminId: req.adminId!,
              settlementType: p.settlementType,
              payerId: p.payerId,
              receiverId: p.receiverId,
              amountPaise: p.amountPaise,
              moneySource: p.moneySource,
              paymentMethod: p.paymentMethod,
              date: new Date(p.date),
              loanId: p.loanId,
              idempotencyKey: op.idempotencyKey,
            });
            break;
          case 'EDIT_TRANSACTION':
            await editTransaction({
              transactionId: p.transactionId,
              adminId: req.adminId!,
              expectedVersion: p.expectedVersion,
              purpose: p.purpose,
              notes: p.notes,
              transactionDate: p.transactionDate ? new Date(p.transactionDate) : undefined,
              reason: p.reason,
            });
            break;
          case 'REVERSE_TRANSACTION':
            await reverseTransaction({
              transactionId: p.transactionId,
              adminId: req.adminId!,
              reason: p.reason,
            });
            break;
        }
        results.push({ operationId: op.operationId, status: 'SYNCED' });
      } catch (err) {
        if (err instanceof AppError && err.code === 'SYNC_CONFLICT') {
          results.push({
            operationId: op.operationId,
            status: 'CONFLICT',
            error: err.message,
            serverData: err.details,
          });
        } else {
          results.push({
            operationId: op.operationId,
            status: 'FAILED',
            error: err instanceof Error ? err.message : 'Synchronization failed',
          });
        }
      }
    }

    res.json({ results });
  })
);
