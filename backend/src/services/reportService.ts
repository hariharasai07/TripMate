import ExcelJS from 'exceljs';
import { loadTripFinancialBundle, assertAdminTrip } from './tripAccountingService.js';
import { paiseToRupeesNumber } from '../utils/financialEngine.js';

export type ReportType =
  | 'TRIP_SUMMARY'
  | 'DAY_WISE_EXPENSES'
  | 'PARTICIPANT_WISE_EXPENSES'
  | 'CONTRIBUTION_REPORT'
  | 'COMMON_FUND_REPORT'
  | 'LOAN_REPORT'
  | 'REPAYMENT_REPORT'
  | 'REFUND_REPORT'
  | 'PENDING_PAYMENT_REPORT'
  | 'SETTLEMENT_REPORT'
  | 'COMPLETE_TRANSACTION_HISTORY';

export async function buildTripReportData(
  tripId: string,
  adminId: string,
  fromDate?: string,
  toDate?: string
) {
  const trip = await assertAdminTrip(tripId, adminId);
  const { input, summary, transactions } = await loadTripFinancialBundle(tripId);

  const fromMs = fromDate ? new Date(fromDate).setHours(0, 0, 0, 0) : null;
  const toMs = toDate ? new Date(toDate).setHours(23, 59, 59, 999) : null;

  const inRange = (isoDate: string | Date) => {
    const t = new Date(isoDate).getTime();
    if (fromMs !== null && t < fromMs) return false;
    if (toMs !== null && t > toMs) return false;
    return true;
  };

  const pNameMap = new Map(summary.participants.map((p) => [p.participantId, p.name]));

  const filteredExpenses = summary.expenses.filter((e) => inRange(e.date));
  const dayWiseMap = new Map<
    string,
    { date: string; originalPaise: number; refundPaise: number; netPaise: number; count: number }
  >();
  for (const exp of filteredExpenses) {
    const dayKey = exp.date.slice(0, 10);
    const cur = dayWiseMap.get(dayKey) ?? {
      date: dayKey,
      originalPaise: 0,
      refundPaise: 0,
      netPaise: 0,
      count: 0,
    };
    cur.originalPaise += exp.originalAmountPaise;
    cur.refundPaise += exp.refundedAmountPaise;
    cur.netPaise += exp.netAmountPaise;
    cur.count += 1;
    dayWiseMap.set(dayKey, cur);
  }

  return {
    trip: {
      id: trip._id.toString(),
      tripName: trip.tripName,
      startDate: trip.startDate,
      endDate: trip.endDate,
      status: trip.status,
    },
    summary,
    dayWiseExpenses: Array.from(dayWiseMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    contributions: input.contributions
      .filter((c) => inRange(c.date))
      .map((c) => ({
        ...c,
        contributorName: pNameMap.get(c.contributorId) ?? 'Unknown',
        receivedByName: pNameMap.get(c.receivedById) ?? 'Unknown',
      })),
    expenses: filteredExpenses,
    loans: summary.loans
      .filter((l) => inRange(l.loanDate))
      .map((l) => ({
        ...l,
        lenderName: l.lenderId ? pNameMap.get(l.lenderId) ?? 'Unknown' : 'Common Fund',
        custodianName: l.custodianId ? pNameMap.get(l.custodianId) ?? 'Unknown' : null,
        borrowerName: pNameMap.get(l.borrowerId) ?? 'Unknown',
      })),
    repayments: input.repayments
      .filter((r) => inRange(r.repaymentDate))
      .map((r) => ({
        ...r,
        receivedByName: pNameMap.get(r.receivedById) ?? 'Unknown',
      })),
    refunds: input.refunds
      .filter((rf) => inRange(rf.refundDate))
      .map((rf) => ({
        ...rf,
        receivedByName: pNameMap.get(rf.receivedById) ?? 'Unknown',
      })),
    pendingBills: filteredExpenses.filter((e) => e.pendingPaise > 0),
    settlements: input.settlements
      .filter((s) => inRange(s.settlementDate))
      .map((s) => ({
        ...s,
        payerName: pNameMap.get(s.payerId) ?? 'Unknown',
        receiverName: pNameMap.get(s.receiverId) ?? 'Unknown',
      })),
    transactions: transactions.filter((t) => inRange(t.transactionDate)),
  };
}

export async function generateTripExcelBuffer(
  tripId: string,
  adminId: string,
  fromDate?: string,
  toDate?: string
): Promise<Buffer> {
  const data = await buildTripReportData(tripId, adminId, fromDate, toDate);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'TripMate';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Trip Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Amount (INR)', key: 'amount', width: 20 },
  ];
  summarySheet.addRows([
    { metric: 'Trip Name', amount: data.trip.tripName },
    { metric: 'Status', amount: data.trip.status },
    { metric: 'Total Contributions', amount: paiseToRupeesNumber(data.summary.totalContributionsPaise) },
    { metric: 'Total Net Expenses', amount: paiseToRupeesNumber(data.summary.totalExpensesPaise) },
    { metric: 'Net Common Fund Expenses', amount: paiseToRupeesNumber(data.summary.netCommonFundExpensesPaise) },
    { metric: 'Personal Payments for Group', amount: paiseToRupeesNumber(data.summary.totalPersonalPaymentsForGroupPaise) },
    { metric: 'Remaining Common Fund', amount: paiseToRupeesNumber(data.summary.remainingCommonFundPaise) },
    { metric: 'Pending Bills', amount: paiseToRupeesNumber(data.summary.totalPendingBillsPaise) },
    { metric: 'Outstanding Personal Loans', amount: paiseToRupeesNumber(data.summary.totalOutstandingPersonalLoansPaise) },
    { metric: 'Outstanding Fund Advances', amount: paiseToRupeesNumber(data.summary.totalOutstandingAdvancesPaise) },
  ]);

  const partSheet = workbook.addWorksheet('Participants');
  partSheet.columns = [
    { header: 'Participant', key: 'name', width: 24 },
    { header: 'Contribution (INR)', key: 'contribution', width: 18 },
    { header: 'Personal Group Pay (INR)', key: 'personalPay', width: 22 },
    { header: 'Expense Share (INR)', key: 'expenseShare', width: 20 },
    { header: 'Net Group Balance (INR)', key: 'groupBalance', width: 22 },
    { header: 'Personal Loan Receivable', key: 'loanRec', width: 22 },
    { header: 'Personal Loan Payable', key: 'loanPay', width: 20 },
    { header: 'Fund Advance Owed', key: 'advanceOwed', width: 18 },
    { header: 'Common Money Held', key: 'custody', width: 18 },
  ];
  for (const p of data.summary.participants) {
    partSheet.addRow({
      name: p.isAdminParticipant ? `${p.name} (Admin)` : p.name,
      contribution: paiseToRupeesNumber(p.totalContributionPaise),
      personalPay: paiseToRupeesNumber(p.personalPaymentForGroupPaise),
      expenseShare: paiseToRupeesNumber(p.totalExpenseSharePaise),
      groupBalance: paiseToRupeesNumber(p.netGroupBalancePaise),
      loanRec: paiseToRupeesNumber(p.personalLoanReceivablePaise),
      loanPay: paiseToRupeesNumber(p.personalLoanPayablePaise),
      advanceOwed: paiseToRupeesNumber(p.commonFundAdvanceOwedPaise),
      custody: paiseToRupeesNumber(p.commonMoneyHeldPaise),
    });
  }

  const txnSheet = workbook.addWorksheet('Transactions');
  txnSheet.columns = [
    { header: 'Code', key: 'code', width: 14 },
    { header: 'Date', key: 'date', width: 16 },
    { header: 'Type', key: 'type', width: 22 },
    { header: 'Purpose', key: 'purpose', width: 32 },
    { header: 'Amount (INR)', key: 'amount', width: 16 },
    { header: 'Status', key: 'status', width: 14 },
  ];
  for (const t of data.transactions) {
    txnSheet.addRow({
      code: t.txnCode,
      date: new Date(t.transactionDate).toISOString().slice(0, 10),
      type: t.transactionType,
      purpose: t.purpose,
      amount: paiseToRupeesNumber(t.amountPaise),
      status: t.status,
    });
  }

  const daySheet = workbook.addWorksheet('Day-wise Expenses');
  daySheet.columns = [
    { header: 'Date', key: 'date', width: 16 },
    { header: 'Expenses Count', key: 'count', width: 16 },
    { header: 'Original (INR)', key: 'orig', width: 16 },
    { header: 'Refunds (INR)', key: 'refund', width: 16 },
    { header: 'Net Expense (INR)', key: 'net', width: 18 },
  ];
  for (const d of data.dayWiseExpenses) {
    daySheet.addRow({
      date: d.date,
      count: d.count,
      orig: paiseToRupeesNumber(d.originalPaise),
      refund: paiseToRupeesNumber(d.refundPaise),
      net: paiseToRupeesNumber(d.netPaise),
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
