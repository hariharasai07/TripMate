import { Router } from 'express';
import { z } from 'zod';
import { Trip } from '../models/Trip.js';
import { Participant } from '../models/Participant.js';
import { Transaction } from '../models/Transaction.js';
import { AuditLog } from '../models/AuditLog.js';
import { ExpenseAllocation } from '../models/ExpenseAllocation.js';
import { PaymentRecord } from '../models/PaymentRecord.js';
import { ContributionRecord } from '../models/ContributionRecord.js';
import { LoanRecord } from '../models/LoanRecord.js';
import { RepaymentRecord } from '../models/RepaymentRecord.js';
import { FundTransferRecord } from '../models/FundTransferRecord.js';
import { RefundRecord } from '../models/RefundRecord.js';
import { SettlementRecord } from '../models/SettlementRecord.js';
import { LedgerEntry } from '../models/LedgerEntry.js';
import { AppError, requireAdmin, type AuthenticatedRequest } from '../middleware/authentication.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { assertAdminTrip, loadTripFinancialBundle } from '../services/tripAccountingService.js';

export const tripRoutes = Router();
tripRoutes.use(requireAdmin);

const createTripSchema = z.object({
  tripName: z.string().trim().min(1, 'Trip name is required'),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  status: z.enum(['PLANNING', 'ACTIVE']).optional(),
  participants: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Participant name cannot be empty'),
        isAdminParticipant: z.boolean().optional(),
      })
    )
    .min(1, 'At least one participant is required'),
});

tripRoutes.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const includeDeleted = req.query.includeDeleted === 'true';
    const filter: Record<string, unknown> = { adminId: req.adminId };
    if (!includeDeleted) {
      filter.status = { $ne: 'DELETED' };
    }
    const trips = await Trip.find(filter).sort({ createdAt: -1 }).lean();

    const enriched = await Promise.all(
      trips.map(async (trip) => {
        const { summary } = await loadTripFinancialBundle(trip._id.toString());
        return {
          id: trip._id.toString(),
          tripName: trip.tripName,
          startDate: trip.startDate,
          endDate: trip.endDate,
          status: trip.status,
          previousStatus: trip.previousStatus,
          participantsLocked: trip.participantsLocked,
          deletedAt: trip.deletedAt,
          participantCount: summary.participants.length,
          totalContributionsPaise: summary.totalContributionsPaise,
          totalExpensesPaise: summary.totalExpensesPaise,
          remainingCommonFundPaise: summary.remainingCommonFundPaise,
          totalPendingBillsPaise: summary.totalPendingBillsPaise,
          totalOutstandingPersonalLoansPaise: summary.totalOutstandingPersonalLoansPaise,
          isSettled: summary.isSettled,
        };
      })
    );

    res.json({ trips: enriched });
  })
);

tripRoutes.post(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = createTripSchema.parse(req.body);
    const start = new Date(data.startDate);
    const end = new Date(data.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new AppError('Invalid trip dates', 400, 'INVALID_DATES');
    }
    if (end < start) {
      throw new AppError('End date cannot precede start date', 400, 'INVALID_DATES');
    }

    const seen = new Set<string>();
    for (const p of data.participants) {
      const norm = p.name.trim().toLowerCase();
      if (!norm) {
        throw new AppError('Participant names cannot be empty', 400, 'INVALID_PARTICIPANT');
      }
      if (seen.has(norm)) {
        throw new AppError(
          `Duplicate participant name "${p.name}". Participants must be distinguishable.`,
          400,
          'DUPLICATE_PARTICIPANT'
        );
      }
      seen.add(norm);
    }

    const trip = await Trip.create({
      adminId: req.adminId,
      tripName: data.tripName,
      startDate: start,
      endDate: end,
      status: data.status ?? 'ACTIVE',
      participantsLocked: true,
    });

    const participantDocs = await Participant.insertMany(
      data.participants.map((p, index) => ({
        tripId: trip._id,
        name: p.name.trim(),
        normalizedName: p.name.trim().toLowerCase(),
        isAdminParticipant: p.isAdminParticipant ?? index === 0,
        displayOrder: index,
      }))
    );

    await AuditLog.create({
      tripId: trip._id,
      action: 'CREATE',
      updatedData: { trip: trip.toObject(), participants: participantDocs.map((p) => p.toObject()) },
      performedBy: req.adminId,
      reason: 'Team created and locked',
    });

    const { summary } = await loadTripFinancialBundle(trip._id.toString());

    res.status(201).json({
      trip: {
        id: trip._id.toString(),
        tripName: trip.tripName,
        startDate: trip.startDate,
        endDate: trip.endDate,
        status: trip.status,
        participantsLocked: trip.participantsLocked,
      },
      participants: participantDocs.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        isAdminParticipant: p.isAdminParticipant,
        displayOrder: p.displayOrder,
      })),
      summary,
    });
  })
);

tripRoutes.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    const { summary, transactions } = await loadTripFinancialBundle(trip._id.toString());
    res.json({
      trip: {
        id: trip._id.toString(),
        tripName: trip.tripName,
        startDate: trip.startDate,
        endDate: trip.endDate,
        status: trip.status,
        previousStatus: trip.previousStatus,
        participantsLocked: trip.participantsLocked,
        deletedAt: trip.deletedAt,
      },
      summary,
      recentTransactions: transactions.slice(0, 10),
    });
  })
);

const statusSchema = z.object({
  status: z.enum(['PLANNING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'ARCHIVED']),
});

tripRoutes.patch(
  '/:id/status',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    if (trip.status === 'DELETED') {
      throw new AppError('Restore deleted trip before changing status', 400, 'TRIP_DELETED');
    }
    const { status } = statusSchema.parse(req.body);
    const prev = trip.status;
    trip.status = status;
    await trip.save();

    await AuditLog.create({
      tripId: trip._id,
      action: status === 'ARCHIVED' ? 'ARCHIVE' : 'EDIT',
      previousData: { status: prev },
      updatedData: { status },
      performedBy: req.adminId,
      reason: `Trip status changed from ${prev} to ${status}`,
    });

    res.json({
      trip: {
        id: trip._id.toString(),
        status: trip.status,
      },
    });
  })
);

// Locked team enforcement endpoints (T05 / T06)
tripRoutes.post(
  '/:id/participants',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await assertAdminTrip(String(req.params.id), req.adminId!);
    throw new AppError(
      'Team membership is permanently locked after creation. New participants cannot be added.',
      403,
      'TEAM_LOCKED'
    );
  })
);

tripRoutes.delete(
  '/:id/participants/:pid',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await assertAdminTrip(String(req.params.id), req.adminId!);
    throw new AppError(
      'Team membership is permanently locked after creation. Participants cannot be removed.',
      403,
      'TEAM_LOCKED'
    );
  })
);

tripRoutes.delete(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    const permanent = req.query.permanent === 'true';

    if (!permanent) {
      if (trip.status === 'DELETED') {
        res.json({ message: 'Trip is already in Trash', tripId: trip._id.toString(), status: 'DELETED' });
        return;
      }
      trip.previousStatus = trip.status;
      trip.status = 'DELETED';
      trip.deletedAt = new Date();
      await trip.save();

      await AuditLog.create({
        tripId: trip._id,
        action: 'DELETE_TEAM',
        previousData: { status: trip.previousStatus },
        updatedData: { status: 'DELETED', deletedAt: trip.deletedAt },
        performedBy: req.adminId,
        reason: 'Soft-deleted team to Trash (recoverable)',
      });

      res.json({
        message: 'Team moved to Trash. You can restore it or permanently purge it later.',
        tripId: trip._id.toString(),
        status: trip.status,
      });
      return;
    }

    if (trip.status !== 'DELETED') {
      throw new AppError(
        'Move the team to Trash first before permanent deletion.',
        400,
        'SOFT_DELETE_REQUIRED'
      );
    }

    const confirmName = String(req.query.confirmName ?? '').trim();
    if (confirmName !== trip.tripName) {
      throw new AppError(
        'Permanent deletion requires typing the exact trip name for confirmation.',
        400,
        'CONFIRMATION_MISMATCH'
      );
    }

    await Promise.all([
      Participant.deleteMany({ tripId: trip._id }),
      Transaction.deleteMany({ tripId: trip._id }),
      ExpenseAllocation.deleteMany({ tripId: trip._id }),
      PaymentRecord.deleteMany({ tripId: trip._id }),
      ContributionRecord.deleteMany({ tripId: trip._id }),
      LoanRecord.deleteMany({ tripId: trip._id }),
      RepaymentRecord.deleteMany({ tripId: trip._id }),
      FundTransferRecord.deleteMany({ tripId: trip._id }),
      RefundRecord.deleteMany({ tripId: trip._id }),
      SettlementRecord.deleteMany({ tripId: trip._id }),
      LedgerEntry.deleteMany({ tripId: trip._id }),
      AuditLog.deleteMany({ tripId: trip._id }),
      Trip.deleteOne({ _id: trip._id }),
    ]);

    res.json({ message: 'Team and all associated records permanently deleted.' });
  })
);

tripRoutes.post(
  '/:id/restore',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    if (trip.status !== 'DELETED') {
      throw new AppError('Trip is not in Trash', 400, 'NOT_DELETED');
    }
    trip.status = trip.previousStatus ?? 'ACTIVE';
    trip.previousStatus = null;
    trip.deletedAt = null;
    await trip.save();

    await AuditLog.create({
      tripId: trip._id,
      action: 'RESTORE_TEAM',
      updatedData: { status: trip.status },
      performedBy: req.adminId,
      reason: 'Restored team from Trash',
    });

    res.json({
      message: 'Team restored successfully',
      trip: { id: trip._id.toString(), status: trip.status },
    });
  })
);

tripRoutes.get(
  '/:id/participants',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    const { summary } = await loadTripFinancialBundle(trip._id.toString());
    res.json({
      tripId: trip._id.toString(),
      tripName: trip.tripName,
      participants: summary.participants,
    });
  })
);

tripRoutes.get(
  '/:id/participants/:pid',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    const { input, summary, transactions } = await loadTripFinancialBundle(trip._id.toString());
    const participant = summary.participants.find((p) => p.participantId === req.params.pid);
    if (!participant) {
      throw new AppError('Participant not found', 404, 'NOT_FOUND');
    }

    const pNameMap = new Map(summary.participants.map((p) => [p.participantId, p.name]));
    const loans = summary.loans
      .filter((l) => l.borrowerId === participant.participantId || l.lenderId === participant.participantId)
      .map((l) => ({
        ...l,
        lenderName: l.lenderId ? pNameMap.get(l.lenderId) ?? 'Unknown' : 'Common Fund',
        borrowerName: pNameMap.get(l.borrowerId) ?? 'Unknown',
      }));

    const contributions = input.contributions.filter(
      (c) => c.contributorId === participant.participantId
    );

    const participantTransactions = transactions.filter((t) => {
      const meta = (t.metadata ?? {}) as Record<string, unknown>;
      if (
        meta.contributorId === participant.participantId ||
        meta.receivedById === participant.participantId ||
        meta.senderId === participant.participantId ||
        meta.receiverId === participant.participantId ||
        meta.payerId === participant.participantId ||
        meta.borrowerId === participant.participantId ||
        meta.lenderId === participant.participantId ||
        meta.custodianId === participant.participantId
      ) {
        return true;
      }
      if (Array.isArray(meta.beneficiaryIds) && meta.beneficiaryIds.includes(participant.participantId)) {
        return true;
      }
      return false;
    });

    res.json({
      trip: { id: trip._id.toString(), tripName: trip.tripName },
      participant,
      contributions,
      loans,
      transactions: participantTransactions,
    });
  })
);

tripRoutes.get(
  '/:id/backup',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    const { input, summary, transactions } = await loadTripFinancialBundle(trip._id.toString());
    const auditLogs = await AuditLog.find({ tripId: trip._id }).sort({ timestamp: -1 }).lean();

    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tripmate-backup-${trip.tripName.replace(/[^a-z0-9]/gi, '_')}.json"`
    );
    res.json({
      exportedAt: new Date().toISOString(),
      version: '1.0',
      trip: {
        id: trip._id.toString(),
        tripName: trip.tripName,
        startDate: trip.startDate,
        endDate: trip.endDate,
        status: trip.status,
      },
      data: input,
      summary,
      transactions,
      auditLogs,
    });
  })
);

tripRoutes.get(
  '/:id/audit-logs',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const trip = await assertAdminTrip(String(req.params.id), req.adminId!);
    const logs = await AuditLog.find({ tripId: trip._id }).sort({ timestamp: -1 }).lean();
    res.json({ auditLogs: logs });
  })
);
