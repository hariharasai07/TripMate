import { formatINR } from '../utils/financialEngine';

export function BalanceBadge({ paise }: { paise: number }) {
  if (paise > 0) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        Receive {formatINR(paise)}
      </span>
    );
  }
  if (paise < 0) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        Pay {formatINR(Math.abs(paise))}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
      Settled (Rs.0)
    </span>
  );
}
