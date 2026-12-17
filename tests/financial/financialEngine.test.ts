import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeTripFinancialSummary,
  formatINR,
  rupeesToPaise,
  splitEquallyPaise,
  type TripFinancialInput,
} from '../../backend/src/utils/financialEngine.js';

test('backend and frontend financialEngine.ts are identical', () => {
  const backendPath = path.resolve('d:/Projects/TripMate/backend/src/utils/financialEngine.ts');
  const frontendPath = path.resolve('d:/Projects/TripMate/frontend/src/utils/financialEngine.ts');
  assert.equal(fs.readFileSync(backendPath, 'utf8'), fs.readFileSync(frontendPath, 'utf8'));
});

test('currency conversion and equal split Rs.100 among 3 (T17)', () => {
  assert.equal(rupeesToPaise('100'), 10000);
  assert.equal(rupeesToPaise('250.50'), 25050);
  assert.throws(() => rupeesToPaise('-10'));
  assert.throws(() => rupeesToPaise('10.123'));

  const shares = splitEquallyPaise(10000, ['A', 'B', 'C']);
  assert.deepEqual(
    shares.map((s) => s.amountPaise),
    [3334, 3333, 3333]
  );
  assert.equal(
    shares.reduce((s, i) => s + i.amountPaise, 0),
    10000
  );
});

test('complete Kerala Trip worked example (Section 8 Steps 1-14)', () => {
  const participants = [
    { id: 'A', name: 'Person A', isAdminParticipant: true, displayOrder: 0 },
    { id: 'B', name: 'Person B', isAdminParticipant: false, displayOrder: 1 },
    { id: 'C', name: 'Person C', isAdminParticipant: false, displayOrder: 2 },
    { id: 'D', name: 'Person D', isAdminParticipant: false, displayOrder: 3 },
    { id: 'E', name: 'Person E', isAdminParticipant: false, displayOrder: 4 },
  ];

  const baseInput: TripFinancialInput = {
    participants,
    contributions: [
      { id: 'c1', transactionId: 't1', contributorId: 'A', receivedById: 'A', amountPaise: 200000, paymentMethod: 'CASH', date: '2026-12-15' },
      { id: 'c2', transactionId: 't2', contributorId: 'B', receivedById: 'A', amountPaise: 200000, paymentMethod: 'UPI', date: '2026-12-15' },
      { id: 'c3', transactionId: 't3', contributorId: 'C', receivedById: 'A', amountPaise: 150000, paymentMethod: 'UPI', date: '2026-12-15' },
      { id: 'c4', transactionId: 't4', contributorId: 'D', receivedById: 'A', amountPaise: 250000, paymentMethod: 'CASH', date: '2026-12-15' },
      { id: 'c5', transactionId: 't5', contributorId: 'E', receivedById: 'A', amountPaise: 200000, paymentMethod: 'UPI', date: '2026-12-15' },
    ],
    expenses: [
      // Train 2500 shared equally by all 5 -> 500 each
      {
        id: 'e1',
        transactionId: 'e1',
        txnCode: 'TXN-0006',
        purpose: 'Train Tickets',
        totalAmountPaise: 250000,
        splitMethod: 'EQUAL',
        date: '2026-12-15',
        allocations: splitEquallyPaise(250000, ['A', 'B', 'C', 'D', 'E']).map((s) => ({
          participantId: s.participantId,
          allocatedAmountPaise: s.amountPaise,
        })),
        payments: [
          { id: 'p1', payerId: 'A', amountPaise: 250000, moneySource: 'COMMON_FUND', paymentMethod: 'UPI', paymentDate: '2026-12-15' },
        ],
      },
      // Hotel 3000 shared equally by all 5 -> 600 each (later refunded 500)
      {
        id: 'e2',
        transactionId: 'e2',
        txnCode: 'TXN-0007',
        purpose: 'Hotel',
        totalAmountPaise: 300000,
        splitMethod: 'EQUAL',
        date: '2026-12-15',
        allocations: splitEquallyPaise(300000, ['A', 'B', 'C', 'D', 'E']).map((s) => ({
          participantId: s.participantId,
          allocatedAmountPaise: s.amountPaise,
        })),
        payments: [
          { id: 'p2', payerId: 'A', amountPaise: 300000, moneySource: 'COMMON_FUND', paymentMethod: 'UPI', paymentDate: '2026-12-15' },
        ],
      },
      // Snacks 600 shared by A, B, C -> 200 each
      {
        id: 'e3',
        transactionId: 'e3',
        txnCode: 'TXN-0008',
        purpose: 'Snacks',
        totalAmountPaise: 60000,
        splitMethod: 'EQUAL',
        date: '2026-12-15',
        allocations: splitEquallyPaise(60000, ['A', 'B', 'C']).map((s) => ({
          participantId: s.participantId,
          allocatedAmountPaise: s.amountPaise,
        })),
        payments: [
          { id: 'p3', payerId: 'A', amountPaise: 60000, moneySource: 'COMMON_FUND', paymentMethod: 'CASH', paymentDate: '2026-12-15' },
        ],
      },
      // Restaurant 1000 food + 100 tax = 1100
      {
        id: 'e4',
        transactionId: 'e4',
        txnCode: 'TXN-0009',
        purpose: 'Restaurant',
        totalAmountPaise: 110000,
        splitMethod: 'RESTAURANT',
        date: '2026-12-15',
        allocations: [
          { participantId: 'A', allocatedAmountPaise: 22000 },
          { participantId: 'B', allocatedAmountPaise: 32000 },
          { participantId: 'C', allocatedAmountPaise: 17000 },
          { participantId: 'D', allocatedAmountPaise: 27000 },
          { participantId: 'E', allocatedAmountPaise: 12000 },
        ],
        payments: [
          { id: 'p4', payerId: 'A', amountPaise: 110000, moneySource: 'COMMON_FUND', paymentMethod: 'UPI', paymentDate: '2026-12-15' },
        ],
      },
      // Transportation 500 paid personally by D
      {
        id: 'e5',
        transactionId: 'e5',
        txnCode: 'TXN-0010',
        purpose: 'Transportation',
        totalAmountPaise: 50000,
        splitMethod: 'EQUAL',
        date: '2026-12-15',
        allocations: splitEquallyPaise(50000, ['A', 'B', 'C', 'D', 'E']).map((s) => ({
          participantId: s.participantId,
          allocatedAmountPaise: s.amountPaise,
        })),
        payments: [
          { id: 'p5', payerId: 'D', amountPaise: 50000, moneySource: 'PERSONAL_MONEY', paymentMethod: 'CASH', paymentDate: '2026-12-15' },
        ],
      },
    ],
    loans: [
      {
        id: 'l1',
        transactionId: 't11',
        loanType: 'PERSONAL_LOAN',
        lenderId: 'C',
        borrowerId: 'B',
        principalPaise: 50000,
        purpose: 'Personal Shopping',
        paymentMethod: 'CASH',
        loanDate: '2026-12-15',
      },
    ],
    repayments: [
      {
        id: 'r1',
        transactionId: 't12',
        loanId: 'l1',
        amountPaise: 30000,
        paymentMethod: 'UPI',
        receivedById: 'C',
        repaymentDate: '2026-12-16',
      },
    ],
    fundTransfers: [
      {
        id: 'ft1',
        transactionId: 't13',
        senderId: 'A',
        receiverId: 'D',
        amountPaise: 100000,
        paymentMethod: 'UPI',
        transferDate: '2026-12-16',
      },
    ],
    refunds: [
      {
        id: 'rf1',
        transactionId: 't14',
        expenseId: 'e2',
        originalPaymentId: 'p2',
        amountPaise: 50000,
        receivedById: 'A',
        paymentMethod: 'UPI',
        refundDate: '2026-12-16',
        allocationAdjustments: splitEquallyPaise(50000, ['A', 'B', 'C', 'D', 'E']),
      },
    ],
    settlements: [],
  };

  const summary = computeTripFinancialSummary(baseInput);

  assert.equal(summary.invariantBalanced, true);
  assert.equal(summary.totalContributionsPaise, 1000000); // Rs.10,000
  assert.equal(summary.totalExpensesPaise, 720000); // Rs.7,200
  assert.equal(summary.remainingCommonFundPaise, 330000); // Rs.3,300
  assert.equal(summary.totalOutstandingPersonalLoansPaise, 20000); // Rs.200
  assert.equal(summary.isSettled, false);

  const byId = new Map(summary.participants.map((p) => [p.participantId, p]));
  assert.equal(byId.get('A')!.netGroupBalancePaise, 48000); // +480
  assert.equal(byId.get('B')!.netGroupBalancePaise, 38000); // +380
  assert.equal(byId.get('C')!.netGroupBalancePaise, 3000); // +30
  assert.equal(byId.get('D')!.netGroupBalancePaise, 163000); // +1630
  assert.equal(byId.get('E')!.netGroupBalancePaise, 78000); // +780

  assert.equal(byId.get('A')!.commonMoneyHeldPaise, 230000); // Rs.2,300
  assert.equal(byId.get('D')!.commonMoneyHeldPaise, 100000); // Rs.1,000

  assert.equal(byId.get('B')!.personalLoanPayablePaise, 20000);
  assert.equal(byId.get('C')!.personalLoanReceivablePaise, 20000);

  // Check suggested settlements match Section 8 Step 14
  assert.deepEqual(
    summary.suggestedGroupSettlements.map((s) => ({
      type: s.type,
      from: s.payerId,
      to: s.receiverId,
      amt: s.amountPaise,
    })),
    [
      { type: 'SELF_RETAIN', from: 'A', to: 'A', amt: 48000 },
      { type: 'SELF_RETAIN', from: 'D', to: 'D', amt: 100000 },
      { type: 'COMMON_FUND_PAYOUT', from: 'A', to: 'B', amt: 38000 },
      { type: 'COMMON_FUND_PAYOUT', from: 'A', to: 'C', amt: 3000 },
      { type: 'COMMON_FUND_PAYOUT', from: 'A', to: 'D', amt: 63000 },
      { type: 'COMMON_FUND_PAYOUT', from: 'A', to: 'E', amt: 78000 },
    ]
  );

  // Now record all settlements and verify SETTLED state
  const settledSummary = computeTripFinancialSummary({
    ...baseInput,
    settlements: [
      { id: 's1', transactionId: 'ts1', payerId: 'A', receiverId: 'A', amountPaise: 48000, settlementType: 'SELF_RETAIN', moneySource: 'COMMON_FUND', paymentMethod: 'CASH', settlementDate: '2026-12-17' },
      { id: 's2', transactionId: 'ts2', payerId: 'D', receiverId: 'D', amountPaise: 100000, settlementType: 'SELF_RETAIN', moneySource: 'COMMON_FUND', paymentMethod: 'CASH', settlementDate: '2026-12-17' },
      { id: 's3', transactionId: 'ts3', payerId: 'A', receiverId: 'B', amountPaise: 38000, settlementType: 'GROUP_SETTLEMENT', moneySource: 'COMMON_FUND', paymentMethod: 'UPI', settlementDate: '2026-12-17' },
      { id: 's4', transactionId: 'ts4', payerId: 'A', receiverId: 'C', amountPaise: 3000, settlementType: 'GROUP_SETTLEMENT', moneySource: 'COMMON_FUND', paymentMethod: 'UPI', settlementDate: '2026-12-17' },
      { id: 's5', transactionId: 'ts5', payerId: 'A', receiverId: 'D', amountPaise: 63000, settlementType: 'GROUP_SETTLEMENT', moneySource: 'COMMON_FUND', paymentMethod: 'UPI', settlementDate: '2026-12-17' },
      { id: 's6', transactionId: 'ts6', payerId: 'A', receiverId: 'E', amountPaise: 78000, settlementType: 'GROUP_SETTLEMENT', moneySource: 'COMMON_FUND', paymentMethod: 'UPI', settlementDate: '2026-12-17' },
      { id: 's7', transactionId: 'ts7', payerId: 'B', receiverId: 'C', amountPaise: 20000, settlementType: 'PERSONAL_LOAN_SETTLEMENT', moneySource: 'PERSONAL_MONEY', paymentMethod: 'UPI', settlementDate: '2026-12-17', loanId: 'l1' },
    ],
  });

  assert.equal(settledSummary.invariantBalanced, true);
  assert.equal(settledSummary.remainingCommonFundPaise, 0);
  assert.equal(settledSummary.totalOutstandingPersonalLoansPaise, 0);
  assert.equal(settledSummary.isSettled, true);
  assert.equal(formatINR(settledSummary.remainingCommonFundPaise), 'Rs.0');
});

test('pending bill, partial bill payment, fund advance, and personal-only expense preserve invariants', () => {
  const summary = computeTripFinancialSummary({
    participants: [
      { id: 'A', name: 'A', isAdminParticipant: true, displayOrder: 0 },
      { id: 'B', name: 'B', isAdminParticipant: false, displayOrder: 1 },
    ],
    contributions: [
      { id: 'c1', transactionId: 't1', contributorId: 'A', receivedById: 'A', amountPaise: 500000, paymentMethod: 'UPI', date: '2026-12-15' },
    ],
    expenses: [
      // Bill 4000, paid 2500 -> pending 1500
      {
        id: 'e1',
        transactionId: 'e1',
        txnCode: 'TXN-0002',
        purpose: 'Hotel Booking',
        totalAmountPaise: 400000,
        splitMethod: 'EQUAL',
        date: '2026-12-15',
        allocations: [
          { participantId: 'A', allocatedAmountPaise: 200000 },
          { participantId: 'B', allocatedAmountPaise: 200000 },
        ],
        payments: [
          { id: 'p1', payerId: 'A', amountPaise: 250000, moneySource: 'COMMON_FUND', paymentMethod: 'UPI', paymentDate: '2026-12-15' },
        ],
      },
      // Personal expense paid personally by B for B only -> creates zero group debt
      {
        id: 'e2',
        transactionId: 'e2',
        txnCode: 'TXN-0003',
        purpose: 'B Coffee',
        totalAmountPaise: 40000,
        splitMethod: 'INDIVIDUAL',
        date: '2026-12-15',
        allocations: [{ participantId: 'B', allocatedAmountPaise: 40000 }],
        payments: [
          { id: 'p2', payerId: 'B', amountPaise: 40000, moneySource: 'PERSONAL_MONEY', paymentMethod: 'CASH', paymentDate: '2026-12-15' },
        ],
      },
    ],
    loans: [
      {
        id: 'l1',
        transactionId: 't4',
        loanType: 'FUND_ADVANCE',
        custodianId: 'A',
        borrowerId: 'B',
        principalPaise: 50000,
        purpose: 'Advance',
        paymentMethod: 'CASH',
        loanDate: '2026-12-15',
      },
    ],
    repayments: [
      {
        id: 'r1',
        transactionId: 't5',
        loanId: 'l1',
        amountPaise: 20000,
        paymentMethod: 'UPI',
        receivedById: 'A',
        repaymentDate: '2026-12-16',
      },
    ],
    fundTransfers: [],
    refunds: [],
    settlements: [],
  });

  assert.equal(summary.invariantBalanced, true);
  assert.equal(summary.totalPendingBillsPaise, 150000);
  assert.equal(summary.totalOutstandingAdvancesPaise, 30000);
  // Common fund: 5000 - 2500 - 500 + 200 = 2200
  assert.equal(summary.remainingCommonFundPaise, 220000);
  // A: 5000 - 2000 = +3000; B: 0 + 400 - (2000 + 400) = -2000
  const byId = new Map(summary.participants.map((p) => [p.participantId, p]));
  assert.equal(byId.get('A')!.netGroupBalancePaise, 300000);
  assert.equal(byId.get('B')!.netGroupBalancePaise, -200000);
  assert.equal(byId.get('B')!.commonFundAdvanceOwedPaise, 30000);
});
