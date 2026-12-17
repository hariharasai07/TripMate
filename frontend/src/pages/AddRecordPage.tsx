import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, HandCoins, PiggyBank, Receipt, RotateCcw, Undo2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useTripStore } from '../stores/tripStore';
import { ExpenseForm } from '../forms/ExpenseForm';
import { ContributionForm } from '../forms/ContributionForm';
import { LoanForm } from '../forms/LoanForm';
import { RepaymentForm } from '../forms/RepaymentForm';
import { FundTransferForm } from '../forms/FundTransferForm';
import { RefundForm } from '../forms/RefundForm';

type RecordType = 'EXPENSE' | 'CONTRIBUTION' | 'LOAN' | 'REPAYMENT' | 'FUND_TRANSFER' | 'REFUND';

const RECORD_TYPES: Array<{
  type: RecordType;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  { type: 'EXPENSE', label: 'EXPENSE', subtitle: 'Record money spent', icon: <Receipt className="w-6 h-6" /> },
  {
    type: 'CONTRIBUTION',
    label: 'CONTRIBUTION',
    subtitle: 'Add money to common fund',
    icon: <PiggyBank className="w-6 h-6" />,
  },
  { type: 'LOAN', label: 'LOAN', subtitle: 'Record borrowed money', icon: <HandCoins className="w-6 h-6" /> },
  { type: 'REPAYMENT', label: 'REPAYMENT', subtitle: 'Return borrowed money', icon: <Undo2 className="w-6 h-6" /> },
  {
    type: 'FUND_TRANSFER',
    label: 'FUND TRANSFER',
    subtitle: 'Change custody of common money',
    icon: <ArrowLeftRight className="w-6 h-6" />,
  },
  {
    type: 'REFUND',
    label: 'REFUND',
    subtitle: 'Money returned from an expense',
    icon: <RotateCcw className="w-6 h-6" />,
  },
];

export function AddRecordPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currentBundle, fetchTripBundle } = useTripStore();

  const initialType = searchParams.get('type') as RecordType | null;
  const [selected, setSelected] = useState<RecordType | null>(
    initialType && RECORD_TYPES.some((r) => r.type === initialType) ? initialType : null
  );

  useEffect(() => {
    if (id && (!currentBundle || currentBundle.trip.id !== id)) {
      fetchTripBundle(id);
    }
  }, [id, currentBundle, fetchTripBundle]);

  if (!id) return null;

  const titleMap: Record<RecordType, string> = {
    EXPENSE: 'ADD EXPENSE',
    CONTRIBUTION: 'ADD CONTRIBUTION',
    LOAN: 'ADD LOAN',
    REPAYMENT: 'ADD REPAYMENT',
    FUND_TRANSFER: 'FUND TRANSFER',
    REFUND: 'ADD REFUND',
  };

  function handleSuccess(offlineQueued: boolean) {
    if (offlineQueued) {
      alert('Saved locally on device. It will synchronize automatically when internet returns.');
    }
    navigate(`/trips/${id}`);
  }

  return (
    <AppShell
      title={selected ? titleMap[selected] : 'ADD RECORD'}
      backTo={selected ? undefined : `/trips/${id}`}
      tripId={id}
      rightAction={
        selected ? (
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setSearchParams({});
            }}
            className="text-xs font-semibold text-teal-700 px-3 py-1.5 rounded-xl bg-teal-50"
          >
            Change Type
          </button>
        ) : undefined
      }
    >
      {!currentBundle ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading trip participants...</div>
      ) : !selected ? (
        <div className="space-y-4">
          <p className="text-sm font-medium text-slate-600">Select Transaction Type</p>
          <div className="grid grid-cols-2 gap-3">
            {RECORD_TYPES.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => {
                  setSelected(item.type);
                  setSearchParams({ type: item.type });
                }}
                className="bg-white rounded-2xl border border-slate-200 p-4 text-left hover:border-teal-600 hover:bg-teal-50/40 active:scale-[0.99] transition shadow-xs space-y-2"
              >
                <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                  {item.icon}
                </div>
                <div>
                  <p className="text-sm font-extrabold text-slate-900">{item.label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{item.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
          <p className="text-xs text-center text-slate-500 pt-2">
            Select a transaction type to enter its details.
          </p>
        </div>
      ) : selected === 'EXPENSE' ? (
        <ExpenseForm tripId={id} summary={currentBundle.summary} onDone={handleSuccess} />
      ) : selected === 'CONTRIBUTION' ? (
        <ContributionForm tripId={id} summary={currentBundle.summary} onDone={handleSuccess} />
      ) : selected === 'LOAN' ? (
        <LoanForm tripId={id} summary={currentBundle.summary} onDone={handleSuccess} />
      ) : selected === 'REPAYMENT' ? (
        <RepaymentForm tripId={id} summary={currentBundle.summary} onDone={handleSuccess} />
      ) : selected === 'FUND_TRANSFER' ? (
        <FundTransferForm tripId={id} summary={currentBundle.summary} onDone={handleSuccess} />
      ) : (
        <RefundForm tripId={id} summary={currentBundle.summary} onDone={handleSuccess} />
      )}
    </AppShell>
  );
}
