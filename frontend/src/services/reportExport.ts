import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { formatINR, paiseToRupeesNumber, type TripFinancialSummary } from '../utils/financialEngine';
import type { TransactionRecord } from '../types/models';

export interface ReportExportPayload {
  tripName: string;
  status: string;
  startDate: string;
  endDate: string;
  summary: TripFinancialSummary;
  transactions: TransactionRecord[];
  dayWiseExpenses?: Array<{
    date: string;
    count: number;
    originalPaise: number;
    refundPaise: number;
    netPaise: number;
  }>;
  reportTitle?: string;
}

export function exportTripPdf(data: ReportExportPayload) {
  const doc = new jsPDF();
  const title = data.reportTitle ?? `${data.tripName} - Financial Report`;

  doc.setFontSize(16);
  doc.text('TripMate Financial Report', 14, 18);
  doc.setFontSize(11);
  doc.text(title, 14, 26);
  doc.setFontSize(9);
  doc.text(
    `Status: ${data.status} | Generated: ${new Date().toLocaleString('en-IN')}`,
    14,
    32
  );

  autoTable(doc, {
    startY: 38,
    head: [['Trip Financial Overview', 'Amount (INR)']],
    body: [
      ['Total Contributions', formatINR(data.summary.totalContributionsPaise)],
      ['Total Net Expenses', formatINR(data.summary.totalExpensesPaise)],
      ['Net Common Fund Expenses', formatINR(data.summary.netCommonFundExpensesPaise)],
      ['Personal Payments for Group', formatINR(data.summary.totalPersonalPaymentsForGroupPaise)],
      ['Remaining Common Fund', formatINR(data.summary.remainingCommonFundPaise)],
      ['Pending Bills', formatINR(data.summary.totalPendingBillsPaise)],
      ['Outstanding Personal Loans', formatINR(data.summary.totalOutstandingPersonalLoansPaise)],
      ['Outstanding Fund Advances', formatINR(data.summary.totalOutstandingAdvancesPaise)],
    ],
  });

  const afterOverview = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  autoTable(doc, {
    startY: afterOverview,
    head: [['Participant', 'Contribution', 'Personal Pay', 'Expense Share', 'Group Balance', 'Custody']],
    body: data.summary.participants.map((p) => [
      p.isAdminParticipant ? `${p.name} (Admin)` : p.name,
      formatINR(p.totalContributionPaise),
      formatINR(p.personalPaymentForGroupPaise),
      formatINR(p.totalExpenseSharePaise),
      formatINR(p.netGroupBalancePaise, true),
      formatINR(p.commonMoneyHeldPaise),
    ]),
  });

  if (data.dayWiseExpenses && data.dayWiseExpenses.length > 0) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    autoTable(doc, {
      startY: y,
      head: [['Date', 'Expenses', 'Original', 'Refunds', 'Net Expense']],
      body: data.dayWiseExpenses.map((d) => [
        d.date,
        String(d.count),
        formatINR(d.originalPaise),
        formatINR(d.refundPaise),
        formatINR(d.netPaise),
      ]),
    });
  }

  if (data.transactions.length > 0) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    autoTable(doc, {
      startY: y,
      head: [['Code', 'Date', 'Type', 'Purpose', 'Amount', 'Status']],
      body: data.transactions.map((t) => [
        t.txnCode,
        new Date(t.transactionDate).toLocaleDateString('en-IN'),
        t.transactionType,
        t.purpose,
        formatINR(t.amountPaise),
        t.status,
      ]),
    });
  }

  const safeName = data.tripName.replace(/[^a-z0-9]/gi, '_');
  doc.save(`TripMate_${safeName}_Report.pdf`);
}

export function exportParticipantPdf(
  tripName: string,
  participant: TripFinancialSummary['participants'][number],
  loans: Array<{ borrowerName: string; lenderName: string; principalPaise: number; repaidPaise: number; pendingPaise: number; loanType: string }>
) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(`TripMate Statement: ${participant.name}`, 14, 18);
  doc.setFontSize(10);
  doc.text(`Trip: ${tripName} | Generated: ${new Date().toLocaleString('en-IN')}`, 14, 25);

  autoTable(doc, {
    startY: 32,
    head: [['Financial Summary', 'Amount (INR)']],
    body: [
      ['Contribution', formatINR(participant.totalContributionPaise)],
      ['Personal Money Paid for Group', formatINR(participant.personalPaymentForGroupPaise)],
      ['Total Expense Share', formatINR(participant.totalExpenseSharePaise)],
      [
        participant.netGroupBalancePaise >= 0 ? 'Group Money to Receive' : 'Group Money to Pay',
        formatINR(Math.abs(participant.netGroupBalancePaise)),
      ],
      ['Personal Loan to Pay', formatINR(participant.personalLoanPayablePaise)],
      ['Personal Loan to Receive', formatINR(participant.personalLoanReceivablePaise)],
      ['Common Fund Advance Owed', formatINR(participant.commonFundAdvanceOwedPaise)],
      ['Common Money Currently Held', formatINR(participant.commonMoneyHeldPaise)],
    ],
  });

  if (participant.expenseBreakdown.length > 0) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    autoTable(doc, {
      startY: y,
      head: [['Expense', 'Date', 'Original Share', 'Refunded', 'Net Share']],
      body: participant.expenseBreakdown.map((e) => [
        e.purpose,
        new Date(e.date).toLocaleDateString('en-IN'),
        formatINR(e.originalSharePaise),
        formatINR(e.refundedSharePaise),
        formatINR(e.netSharePaise),
      ]),
    });
  }

  if (loans.length > 0) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    autoTable(doc, {
      startY: y,
      head: [['Type', 'Lender', 'Borrower', 'Principal', 'Repaid', 'Pending']],
      body: loans.map((l) => [
        l.loanType === 'FUND_ADVANCE' ? 'Fund Advance' : 'Personal Loan',
        l.lenderName,
        l.borrowerName,
        formatINR(l.principalPaise),
        formatINR(l.repaidPaise),
        formatINR(l.pendingPaise),
      ]),
    });
  }

  doc.save(`TripMate_${participant.name.replace(/[^a-z0-9]/gi, '_')}_Statement.pdf`);
}

export async function exportTripExcelClient(data: ReportExportPayload) {
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet('Trip Summary');
  s1.addRow(['Metric', 'Amount (INR)']);
  s1.addRows([
    ['Trip Name', data.tripName],
    ['Total Contributions', paiseToRupeesNumber(data.summary.totalContributionsPaise)],
    ['Total Net Expenses', paiseToRupeesNumber(data.summary.totalExpensesPaise)],
    ['Remaining Common Fund', paiseToRupeesNumber(data.summary.remainingCommonFundPaise)],
    ['Pending Bills', paiseToRupeesNumber(data.summary.totalPendingBillsPaise)],
    ['Outstanding Personal Loans', paiseToRupeesNumber(data.summary.totalOutstandingPersonalLoansPaise)],
  ]);

  const s2 = wb.addWorksheet('Participants');
  s2.addRow(['Participant', 'Contribution', 'Personal Pay', 'Expense Share', 'Group Balance', 'Custody']);
  for (const p of data.summary.participants) {
    s2.addRow([
      p.name,
      paiseToRupeesNumber(p.totalContributionPaise),
      paiseToRupeesNumber(p.personalPaymentForGroupPaise),
      paiseToRupeesNumber(p.totalExpenseSharePaise),
      paiseToRupeesNumber(p.netGroupBalancePaise),
      paiseToRupeesNumber(p.commonMoneyHeldPaise),
    ]);
  }

  const s3 = wb.addWorksheet('Transactions');
  s3.addRow(['Code', 'Date', 'Type', 'Purpose', 'Amount (INR)', 'Status']);
  for (const t of data.transactions) {
    s3.addRow([
      t.txnCode,
      new Date(t.transactionDate).toISOString().slice(0, 10),
      t.transactionType,
      t.purpose,
      paiseToRupeesNumber(t.amountPaise),
      t.status,
    ]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TripMate_${data.tripName.replace(/[^a-z0-9]/gi, '_')}_Report.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
