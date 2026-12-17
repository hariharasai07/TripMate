import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, FileSpreadsheet } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiDownloadBlob, apiRequest } from '../services/api';
import { exportTripExcelClient, exportTripPdf } from '../services/reportExport';
import { useTripStore } from '../stores/tripStore';
import type { TransactionRecord } from '../types/models';
import { formatINR, type TripFinancialSummary } from '../utils/financialEngine';

type ReportTab =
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

const REPORT_OPTIONS: Array<{ id: ReportTab; label: string }> = [
  { id: 'TRIP_SUMMARY', label: 'Trip Summary' },
  { id: 'DAY_WISE_EXPENSES', label: 'Day-wise Expenses' },
  { id: 'PARTICIPANT_WISE_EXPENSES', label: 'Participant-wise Expenses' },
  { id: 'CONTRIBUTION_REPORT', label: 'Contribution Report' },
  { id: 'COMMON_FUND_REPORT', label: 'Common Fund Report' },
  { id: 'LOAN_REPORT', label: 'Loan Report' },
  { id: 'REPAYMENT_REPORT', label: 'Repayment Report' },
  { id: 'REFUND_REPORT', label: 'Refund Report' },
  { id: 'PENDING_PAYMENT_REPORT', label: 'Pending Payment Report' },
  { id: 'SETTLEMENT_REPORT', label: 'Settlement Report' },
  { id: 'COMPLETE_TRANSACTION_HISTORY', label: 'Complete Transaction History' },
];

interface ReportApiResponse {
  trip: { id: string; tripName: string; startDate: string; endDate: string; status: string };
  summary: TripFinancialSummary;
  dayWiseExpenses: Array<{
    date: string;
    count: number;
    originalPaise: number;
    refundPaise: number;
    netPaise: number;
  }>;
  contributions: Array<{
    id: string;
    contributorName: string;
    receivedByName: string;
    amountPaise: number;
    paymentMethod: string;
    date: string;
  }>;
  expenses: TripFinancialSummary['expenses'];
  loans: Array<TripFinancialSummary['loans'][number] & { lenderName: string; borrowerName: string }>;
  repayments: Array<{ id: string; amountPaise: number; receivedByName: string; repaymentDate: string }>;
  refunds: Array<{ id: string; amountPaise: number; receivedByName: string; refundDate: string }>;
  pendingBills: TripFinancialSummary['expenses'];
  settlements: Array<{
    id: string;
    payerName: string;
    receiverName: string;
    amountPaise: number;
    settlementType: string;
    settlementDate: string;
  }>;
  transactions: TransactionRecord[];
}

export function ReportsPage() {
  const { id } = useParams<{ id: string }>();
  const { currentBundle, fetchTripBundle } = useTripStore();
  const [selectedReport, setSelectedReport] = useState<ReportTab>('TRIP_SUMMARY');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reportData, setReportData] = useState<ReportApiResponse | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadReport() {
    if (!id) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const data = await apiRequest<ReportApiResponse>(`/api/trips/${id}/reports?${qs.toString()}`);
      setReportData(data);
    } catch {
      if (currentBundle) {
        setReportData({
          trip: currentBundle.trip,
          summary: currentBundle.summary,
          dayWiseExpenses: [],
          contributions: [],
          expenses: currentBundle.summary.expenses,
          loans: [],
          repayments: [],
          refunds: [],
          pendingBills: currentBundle.summary.expenses.filter((e) => e.pendingPaise > 0),
          settlements: [],
          transactions: currentBundle.recentTransactions,
        });
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id && (!currentBundle || currentBundle.trip.id !== id)) {
      fetchTripBundle(id);
    }
    loadReport();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleExportExcel() {
    if (!id || !reportData) return;
    try {
      if (navigator.onLine) {
        const qs = new URLSearchParams();
        if (fromDate) qs.set('from', fromDate);
        if (toDate) qs.set('to', toDate);
        const blob = await apiDownloadBlob(`/api/trips/${id}/reports/excel?${qs.toString()}`);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `TripMate_${reportData.trip.tripName.replace(/[^a-z0-9]/gi, '_')}_Report.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      // fall back to client-side Excel generation
    }
    await exportTripExcelClient({
      tripName: reportData.trip.tripName,
      status: reportData.trip.status,
      startDate: reportData.trip.startDate,
      endDate: reportData.trip.endDate,
      summary: reportData.summary,
      transactions: reportData.transactions,
      dayWiseExpenses: reportData.dayWiseExpenses,
    });
  }

  function handleExportPdf() {
    if (!reportData) return;
    exportTripPdf({
      tripName: reportData.trip.tripName,
      status: reportData.trip.status,
      startDate: reportData.trip.startDate,
      endDate: reportData.trip.endDate,
      summary: reportData.summary,
      transactions: reportData.transactions,
      dayWiseExpenses: reportData.dayWiseExpenses,
      reportTitle: `${reportData.trip.tripName} - ${
        REPORT_OPTIONS.find((r) => r.id === selectedReport)?.label ?? 'Report'
      }`,
    });
  }

  if (!id) return null;

  return (
    <AppShell title="REPORTS" backTo={`/trips/${id}`} tripId={id}>
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <label className="block text-xs font-bold uppercase text-slate-500">Select Report</label>
          <select
            value={selectedReport}
            onChange={(e) => setSelectedReport(e.target.value as ReportTab)}
            className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
          >
            {REPORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={loadReport}
            className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs"
          >
            VIEW REPORT
          </button>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!reportData}
              className="py-2.5 rounded-xl bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4" />
              EXPORT EXCEL
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!reportData}
              className="py-2.5 rounded-xl bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              EXPORT PDF
            </button>
          </div>
        </div>

        {/* Report Viewer */}
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Generating report...</div>
        ) : reportData ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              {REPORT_OPTIONS.find((r) => r.id === selectedReport)?.label}
            </h2>

            {selectedReport === 'TRIP_SUMMARY' && (
              <div className="divide-y divide-slate-100 text-sm">
                <Line label="Total Contributions" val={formatINR(reportData.summary.totalContributionsPaise)} />
                <Line label="Total Net Expenses" val={formatINR(reportData.summary.totalExpensesPaise)} />
                <Line
                  label="Net Common Fund Expenses"
                  val={formatINR(reportData.summary.netCommonFundExpensesPaise)}
                />
                <Line
                  label="Personal Payments for Group"
                  val={formatINR(reportData.summary.totalPersonalPaymentsForGroupPaise)}
                />
                <Line
                  label="Remaining Common Fund"
                  val={formatINR(reportData.summary.remainingCommonFundPaise)}
                />
                <Line label="Pending Bills" val={formatINR(reportData.summary.totalPendingBillsPaise)} />
                <Line
                  label="Outstanding Personal Loans"
                  val={formatINR(reportData.summary.totalOutstandingPersonalLoansPaise)}
                />
              </div>
            )}

            {selectedReport === 'DAY_WISE_EXPENSES' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.dayWiseExpenses.length === 0 ? (
                  <p className="text-slate-500">No expenses in selected range.</p>
                ) : (
                  reportData.dayWiseExpenses.map((d) => (
                    <div key={d.date} className="py-2.5 flex justify-between items-center">
                      <div>
                        <p className="font-bold text-slate-900">{d.date}</p>
                        <p className="text-xs text-slate-500">
                          {d.count} expense(s) • Refunds {formatINR(d.refundPaise)}
                        </p>
                      </div>
                      <span className="font-extrabold text-slate-900">{formatINR(d.netPaise)}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {selectedReport === 'PARTICIPANT_WISE_EXPENSES' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.summary.participants.map((p) => (
                  <div key={p.participantId} className="py-2.5 flex justify-between">
                    <div>
                      <p className="font-bold text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        Paid/Contributed {formatINR(p.totalContributionPaise + p.personalPaymentForGroupPaise)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{formatINR(p.totalExpenseSharePaise)}</p>
                      <p className="text-xs text-teal-700 font-semibold">
                        Bal: {formatINR(p.netGroupBalancePaise, true)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedReport === 'CONTRIBUTION_REPORT' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.contributions.map((c) => (
                  <div key={c.id} className="py-2.5 flex justify-between">
                    <div>
                      <p className="font-bold">{c.contributorName}</p>
                      <p className="text-xs text-slate-500">
                        Received by {c.receivedByName} • {c.paymentMethod} •{' '}
                        {new Date(c.date).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <span className="font-bold text-teal-700">{formatINR(c.amountPaise)}</span>
                  </div>
                ))}
              </div>
            )}

            {selectedReport === 'COMMON_FUND_REPORT' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.summary.participants.map((p) => (
                  <div key={p.participantId} className="py-2.5 flex justify-between">
                    <span className="font-medium">{p.name}</span>
                    <span className="font-bold">{formatINR(p.commonMoneyHeldPaise)}</span>
                  </div>
                ))}
              </div>
            )}

            {selectedReport === 'LOAN_REPORT' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.loans.map((l) => (
                  <div key={l.id} className="py-2.5 flex justify-between">
                    <div>
                      <p className="font-bold">
                        {l.lenderName} → {l.borrowerName}
                      </p>
                      <p className="text-xs text-slate-500">
                        Repaid {formatINR(l.repaidPaise)} • Status: {l.status}
                      </p>
                    </div>
                    <span className="font-bold">{formatINR(l.pendingPaise)} pending</span>
                  </div>
                ))}
              </div>
            )}

            {selectedReport === 'REPAYMENT_REPORT' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.repayments.map((r) => (
                  <div key={r.id} className="py-2.5 flex justify-between">
                    <span>
                      Received by {r.receivedByName} ({new Date(r.repaymentDate).toLocaleDateString('en-IN')})
                    </span>
                    <span className="font-bold">{formatINR(r.amountPaise)}</span>
                  </div>
                ))}
              </div>
            )}

            {selectedReport === 'REFUND_REPORT' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.refunds.map((rf) => (
                  <div key={rf.id} className="py-2.5 flex justify-between">
                    <span>
                      Received by {rf.receivedByName} ({new Date(rf.refundDate).toLocaleDateString('en-IN')})
                    </span>
                    <span className="font-bold text-emerald-700">{formatINR(rf.amountPaise)}</span>
                  </div>
                ))}
              </div>
            )}

            {selectedReport === 'PENDING_PAYMENT_REPORT' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.pendingBills.map((b) => (
                  <div key={b.id} className="py-2.5 flex justify-between">
                    <span>{b.purpose}</span>
                    <span className="font-bold text-rose-700">{formatINR(b.pendingPaise)}</span>
                  </div>
                ))}
              </div>
            )}

            {selectedReport === 'SETTLEMENT_REPORT' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.settlements.map((s) => (
                  <div key={s.id} className="py-2.5 flex justify-between">
                    <span>
                      {s.payerName} → {s.receiverName} ({s.settlementType})
                    </span>
                    <span className="font-bold">{formatINR(s.amountPaise)}</span>
                  </div>
                ))}
              </div>
            )}

            {selectedReport === 'COMPLETE_TRANSACTION_HISTORY' && (
              <div className="divide-y divide-slate-100 text-sm">
                {reportData.transactions.map((t) => (
                  <div key={t._id} className="py-2.5 flex justify-between">
                    <div>
                      <p className="font-bold">{t.purpose}</p>
                      <p className="text-xs text-slate-500">
                        {t.txnCode} • {t.transactionType} •{' '}
                        {new Date(t.transactionDate).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <span className="font-bold">{formatINR(t.amountPaise)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

function Line({ label, val }: { label: string; val: string }) {
  return (
    <div className="py-2.5 flex justify-between">
      <span className="text-slate-600">{label}</span>
      <span className="font-bold text-slate-900">{val}</span>
    </div>
  );
}
