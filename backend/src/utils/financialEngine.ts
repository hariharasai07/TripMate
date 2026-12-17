export type MoneySource = 'COMMON_FUND' | 'PERSONAL_MONEY';
export type PaymentMethod = 'CASH' | 'UPI';
export type SplitMethod = 'EQUAL' | 'INDIVIDUAL' | 'RESTAURANT';
export type LoanType = 'PERSONAL_LOAN' | 'FUND_ADVANCE';

export interface EngineParticipant {
  id: string;
  name: string;
  isAdminParticipant: boolean;
  displayOrder: number;
}

export interface EngineContribution {
  id: string;
  transactionId: string;
  contributorId: string;
  receivedById: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  date: string;
}

export interface EngineExpenseAllocation {
  participantId: string;
  allocatedAmountPaise: number;
  baseFoodAmountPaise?: number;
  extraChargePaise?: number;
}

export interface EnginePaymentRecord {
  id: string;
  payerId: string;
  amountPaise: number;
  moneySource: MoneySource;
  paymentMethod: PaymentMethod;
  paymentDate: string;
}

export interface EngineExpense {
  id: string;
  transactionId: string;
  txnCode: string;
  purpose: string;
  totalAmountPaise: number;
  splitMethod: SplitMethod;
  date: string;
  restaurantName?: string;
  extraChargesPaise?: number;
  allocations: EngineExpenseAllocation[];
  payments: EnginePaymentRecord[];
}

export interface EngineLoan {
  id: string;
  transactionId: string;
  loanType: LoanType;
  lenderId?: string | null;
  custodianId?: string | null;
  borrowerId: string;
  principalPaise: number;
  purpose: string;
  paymentMethod: PaymentMethod;
  loanDate: string;
}

export interface EngineRepayment {
  id: string;
  transactionId: string;
  loanId: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  receivedById: string;
  repaymentDate: string;
}

export interface EngineFundTransfer {
  id: string;
  transactionId: string;
  senderId: string;
  receiverId: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  transferDate: string;
}

export interface EngineRefundAllocation {
  participantId: string;
  amountPaise: number;
}

export interface EngineRefund {
  id: string;
  transactionId: string;
  expenseId: string;
  originalPaymentId: string;
  amountPaise: number;
  receivedById: string;
  paymentMethod: PaymentMethod;
  refundDate: string;
  allocationAdjustments: EngineRefundAllocation[];
}

export interface EngineSettlement {
  id: string;
  transactionId: string;
  payerId: string;
  receiverId: string;
  amountPaise: number;
  settlementType: 'GROUP_SETTLEMENT' | 'PERSONAL_LOAN_SETTLEMENT' | 'SELF_RETAIN';
  moneySource: MoneySource;
  paymentMethod: PaymentMethod;
  settlementDate: string;
  loanId?: string | null;
}

export interface TripFinancialInput {
  participants: EngineParticipant[];
  contributions: EngineContribution[];
  expenses: EngineExpense[];
  loans: EngineLoan[];
  repayments: EngineRepayment[];
  fundTransfers: EngineFundTransfer[];
  refunds: EngineRefund[];
  settlements: EngineSettlement[];
}

export interface ComputedExpenseSummary {
  id: string;
  transactionId: string;
  txnCode: string;
  purpose: string;
  date: string;
  splitMethod: SplitMethod;
  originalAmountPaise: number;
  refundedAmountPaise: number;
  netAmountPaise: number;
  grossPaidPaise: number;
  netPaidPaise: number;
  pendingPaise: number;
  payments: Array<EnginePaymentRecord & { refundedAmountPaise: number; refundableRemainingPaise: number }>;
  allocations: Array<EngineExpenseAllocation & { refundedAmountPaise: number; netSharePaise: number }>;
}

export interface ComputedLoanSummary extends EngineLoan {
  repaidPaise: number;
  pendingPaise: number;
  status: 'OPEN' | 'PARTIAL' | 'REPAID';
}

export interface ParticipantExpenseItem {
  expenseId: string;
  txnCode: string;
  purpose: string;
  date: string;
  originalSharePaise: number;
  refundedSharePaise: number;
  netSharePaise: number;
}

export interface ParticipantFinancialSummary {
  participantId: string;
  name: string;
  isAdminParticipant: boolean;
  displayOrder: number;
  totalContributionPaise: number;
  personalPaymentForGroupPaise: number;
  totalExpenseSharePaise: number;
  settlementReceivedPaise: number;
  settlementPaidPersonalPaise: number;
  netGroupBalancePaise: number;
  personalLoanReceivablePaise: number;
  personalLoanPayablePaise: number;
  commonFundAdvanceOwedPaise: number;
  commonMoneyHeldPaise: number;
  expenseBreakdown: ParticipantExpenseItem[];
}

export interface SuggestedGroupSettlement {
  type: 'SELF_RETAIN' | 'COMMON_FUND_PAYOUT' | 'DIRECT_PAYMENT';
  payerId: string;
  receiverId: string;
  amountPaise: number;
  moneySource: MoneySource;
}

export interface SuggestedLoanSettlement {
  loanId: string;
  payerId: string;
  receiverId: string;
  amountPaise: number;
  purpose: string;
}

export interface TripFinancialSummary {
  totalContributionsPaise: number;
  totalOriginalExpensesPaise: number;
  totalRefundsPaise: number;
  totalExpensesPaise: number;
  netCommonFundExpensesPaise: number;
  totalPersonalPaymentsForGroupPaise: number;
  remainingCommonFundPaise: number;
  totalPendingBillsPaise: number;
  totalOutstandingPersonalLoansPaise: number;
  totalOutstandingAdvancesPaise: number;
  invariantBalanced: boolean;
  invariantDifferencePaise: number;
  isSettled: boolean;
  participants: ParticipantFinancialSummary[];
  expenses: ComputedExpenseSummary[];
  loans: ComputedLoanSummary[];
  suggestedGroupSettlements: SuggestedGroupSettlement[];
  suggestedPersonalLoanSettlements: SuggestedLoanSettlement[];
  outstandingAdvances: ComputedLoanSummary[];
}

export function rupeesToPaise(value: number | string): number {
  const str = typeof value === 'number' ? value.toFixed(2) : value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw new Error(`Invalid INR currency amount: "${value}"`);
  }
  const [whole, frac = ''] = str.split('.');
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(paise)) {
    throw new Error('Amount exceeds safe integer range');
  }
  return paise;
}

export function paiseToRupeesNumber(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatINR(paise: number, showSign = false): string {
  const sign = paise < 0 ? '-' : showSign && paise > 0 ? '+' : '';
  const abs = Math.abs(Math.round(paise));
  const rupees = abs / 100;
  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${sign}Rs.${formatted}`;
}

export function splitEquallyPaise(
  totalPaise: number,
  orderedParticipantIds: string[]
): Array<{ participantId: string; amountPaise: number }> {
  if (!Number.isInteger(totalPaise) || totalPaise < 0) {
    throw new Error('Total paise must be a non-negative integer');
  }
  if (orderedParticipantIds.length === 0) {
    throw new Error('At least one beneficiary is required');
  }
  const n = orderedParticipantIds.length;
  const base = Math.floor(totalPaise / n);
  const remainder = totalPaise % n;
  return orderedParticipantIds.map((participantId, idx) => ({
    participantId,
    amountPaise: base + (idx < remainder ? 1 : 0),
  }));
}

export function allocateProportionallyPaise(
  totalPaise: number,
  weights: Array<{ participantId: string; weightPaise: number }>
): Array<{ participantId: string; amountPaise: number }> {
  const eligible = weights.filter((w) => w.weightPaise > 0);
  const totalWeight = eligible.reduce((sum, w) => sum + w.weightPaise, 0);
  if (eligible.length === 0 || totalWeight <= 0) {
    return weights.map((w) => ({ participantId: w.participantId, amountPaise: 0 }));
  }
  const raw = eligible.map((w) => {
    const exact = (totalPaise * w.weightPaise) / totalWeight;
    const floor = Math.floor(exact);
    return {
      participantId: w.participantId,
      floor,
      frac: exact - floor,
      maxCap: w.weightPaise,
    };
  });
  let remaining = totalPaise - raw.reduce((s, r) => s + r.floor, 0);
  const byRemainder = [...raw].sort((a, b) => b.frac - a.frac);
  for (const item of byRemainder) {
    if (remaining <= 0) break;
    if (item.floor < item.maxCap) {
      item.floor += 1;
      remaining -= 1;
    }
  }
  const map = new Map(raw.map((r) => [r.participantId, r.floor]));
  return weights.map((w) => ({
    participantId: w.participantId,
    amountPaise: map.get(w.participantId) ?? 0,
  }));
}

export function computeTripFinancialSummary(input: TripFinancialInput): TripFinancialSummary {
  const orderedParticipants = [...input.participants].sort((a, b) => a.displayOrder - b.displayOrder);
  const custodyMap = new Map<string, number>();
  const contributionMap = new Map<string, number>();
  const personalPayMap = new Map<string, number>();
  const expenseShareMap = new Map<string, number>();
  const settlementReceivedMap = new Map<string, number>();
  const settlementPaidPersonalMap = new Map<string, number>();
  const breakdownMap = new Map<string, ParticipantExpenseItem[]>();

  for (const p of orderedParticipants) {
    custodyMap.set(p.id, 0);
    contributionMap.set(p.id, 0);
    personalPayMap.set(p.id, 0);
    expenseShareMap.set(p.id, 0);
    settlementReceivedMap.set(p.id, 0);
    settlementPaidPersonalMap.set(p.id, 0);
    breakdownMap.set(p.id, []);
  }

  // 1. Contributions
  let totalContributionsPaise = 0;
  for (const c of input.contributions) {
    totalContributionsPaise += c.amountPaise;
    contributionMap.set(c.contributorId, (contributionMap.get(c.contributorId) ?? 0) + c.amountPaise);
    custodyMap.set(c.receivedById, (custodyMap.get(c.receivedById) ?? 0) + c.amountPaise);
  }

  // 2. Index refunds by expenseId and originalPaymentId
  const refundsByExpense = new Map<string, EngineRefund[]>();
  const refundedByPayment = new Map<string, number>();
  let totalRefundsPaise = 0;
  for (const r of input.refunds) {
    totalRefundsPaise += r.amountPaise;
    const list = refundsByExpense.get(r.expenseId) ?? [];
    list.push(r);
    refundsByExpense.set(r.expenseId, list);
    refundedByPayment.set(r.originalPaymentId, (refundedByPayment.get(r.originalPaymentId) ?? 0) + r.amountPaise);
  }

  // 3. Expenses, Payments, Allocations & Refunds
  let totalOriginalExpensesPaise = 0;
  let totalExpensesPaise = 0;
  let netCommonFundExpensesPaise = 0;
  let totalPersonalPaymentsForGroupPaise = 0;
  let totalPendingBillsPaise = 0;

  const paymentSourceLookup = new Map<string, MoneySource>();
  const paymentPayerLookup = new Map<string, string>();
  for (const e of input.expenses) {
    for (const pay of e.payments) {
      paymentSourceLookup.set(pay.id, pay.moneySource);
      paymentPayerLookup.set(pay.id, pay.payerId);
    }
  }

  const computedExpenses: ComputedExpenseSummary[] = input.expenses.map((exp) => {
    totalOriginalExpensesPaise += exp.totalAmountPaise;
    const expRefunds = refundsByExpense.get(exp.id) ?? [];
    const expRefundTotal = expRefunds.reduce((s, r) => s + r.amountPaise, 0);
    const netAmountPaise = exp.totalAmountPaise - expRefundTotal;
    totalExpensesPaise += netAmountPaise;

    // Refund adjustments per participant for this expense
    const refundedShareByParticipant = new Map<string, number>();
    for (const r of expRefunds) {
      for (const adj of r.allocationAdjustments) {
        refundedShareByParticipant.set(
          adj.participantId,
          (refundedShareByParticipant.get(adj.participantId) ?? 0) + adj.amountPaise
        );
      }
    }

    const computedAllocations = exp.allocations.map((alloc) => {
      const refundedShare = refundedShareByParticipant.get(alloc.participantId) ?? 0;
      const netSharePaise = alloc.allocatedAmountPaise - refundedShare;
      expenseShareMap.set(
        alloc.participantId,
        (expenseShareMap.get(alloc.participantId) ?? 0) + netSharePaise
      );
      if (alloc.allocatedAmountPaise > 0 || netSharePaise > 0) {
        const items = breakdownMap.get(alloc.participantId);
        if (items) {
          items.push({
            expenseId: exp.id,
            txnCode: exp.txnCode,
            purpose: exp.purpose,
            date: exp.date,
            originalSharePaise: alloc.allocatedAmountPaise,
            refundedSharePaise: refundedShare,
            netSharePaise,
          });
        }
      }
      return {
        ...alloc,
        refundedAmountPaise: refundedShare,
        netSharePaise,
      };
    });

    let grossPaidPaise = 0;
    const computedPayments = exp.payments.map((pay) => {
      grossPaidPaise += pay.amountPaise;
      const refAmt = refundedByPayment.get(pay.id) ?? 0;
      if (pay.moneySource === 'COMMON_FUND') {
        custodyMap.set(pay.payerId, (custodyMap.get(pay.payerId) ?? 0) - pay.amountPaise);
        netCommonFundExpensesPaise += pay.amountPaise;
      } else {
        personalPayMap.set(pay.payerId, (personalPayMap.get(pay.payerId) ?? 0) + pay.amountPaise);
        totalPersonalPaymentsForGroupPaise += pay.amountPaise;
      }
      return {
        ...pay,
        refundedAmountPaise: refAmt,
        refundableRemainingPaise: pay.amountPaise - refAmt,
      };
    });

    const netPaidPaise = grossPaidPaise - expRefundTotal;
    const pendingPaise = Math.max(0, netAmountPaise - netPaidPaise);
    totalPendingBillsPaise += pendingPaise;

    return {
      id: exp.id,
      transactionId: exp.transactionId,
      txnCode: exp.txnCode,
      purpose: exp.purpose,
      date: exp.date,
      splitMethod: exp.splitMethod,
      originalAmountPaise: exp.totalAmountPaise,
      refundedAmountPaise: expRefundTotal,
      netAmountPaise,
      grossPaidPaise,
      netPaidPaise,
      pendingPaise,
      payments: computedPayments,
      allocations: computedAllocations,
    };
  });

  // Apply refund money restoration to custody or personal payment credit
  for (const r of input.refunds) {
    const src = paymentSourceLookup.get(r.originalPaymentId);
    const originalPayerId = paymentPayerLookup.get(r.originalPaymentId);
    if (src === 'COMMON_FUND') {
      custodyMap.set(r.receivedById, (custodyMap.get(r.receivedById) ?? 0) + r.amountPaise);
      netCommonFundExpensesPaise -= r.amountPaise;
    } else if (src === 'PERSONAL_MONEY' && originalPayerId) {
      personalPayMap.set(originalPayerId, (personalPayMap.get(originalPayerId) ?? 0) - r.amountPaise);
      totalPersonalPaymentsForGroupPaise -= r.amountPaise;
    }
  }

  // 4. Fund Transfers
  for (const t of input.fundTransfers) {
    custodyMap.set(t.senderId, (custodyMap.get(t.senderId) ?? 0) - t.amountPaise);
    custodyMap.set(t.receiverId, (custodyMap.get(t.receiverId) ?? 0) + t.amountPaise);
  }

  // 5. Loans & Repayments
  const repaymentsByLoan = new Map<string, number>();
  for (const rep of input.repayments) {
    repaymentsByLoan.set(rep.loanId, (repaymentsByLoan.get(rep.loanId) ?? 0) + rep.amountPaise);
  }
  for (const st of input.settlements) {
    if (st.settlementType === 'PERSONAL_LOAN_SETTLEMENT' && st.loanId) {
      repaymentsByLoan.set(st.loanId, (repaymentsByLoan.get(st.loanId) ?? 0) + st.amountPaise);
    }
  }

  const loanMap = new Map<string, EngineLoan>();
  for (const loan of input.loans) {
    loanMap.set(loan.id, loan);
    if (loan.loanType === 'FUND_ADVANCE' && loan.custodianId) {
      custodyMap.set(loan.custodianId, (custodyMap.get(loan.custodianId) ?? 0) - loan.principalPaise);
    }
  }

  for (const rep of input.repayments) {
    const loan = loanMap.get(rep.loanId);
    if (loan && loan.loanType === 'FUND_ADVANCE') {
      custodyMap.set(rep.receivedById, (custodyMap.get(rep.receivedById) ?? 0) + rep.amountPaise);
    }
  }

  let totalOutstandingPersonalLoansPaise = 0;
  let totalOutstandingAdvancesPaise = 0;
  const personalLoanReceivableMap = new Map<string, number>();
  const personalLoanPayableMap = new Map<string, number>();
  const advanceOwedMap = new Map<string, number>();

  const computedLoans: ComputedLoanSummary[] = input.loans.map((loan) => {
    const repaidPaise = repaymentsByLoan.get(loan.id) ?? 0;
    const pendingPaise = Math.max(0, loan.principalPaise - repaidPaise);
    const status: 'OPEN' | 'PARTIAL' | 'REPAID' =
      pendingPaise === 0 ? 'REPAID' : repaidPaise > 0 ? 'PARTIAL' : 'OPEN';

    if (loan.loanType === 'PERSONAL_LOAN') {
      totalOutstandingPersonalLoansPaise += pendingPaise;
      if (loan.lenderId) {
        personalLoanReceivableMap.set(
          loan.lenderId,
          (personalLoanReceivableMap.get(loan.lenderId) ?? 0) + pendingPaise
        );
      }
      personalLoanPayableMap.set(
        loan.borrowerId,
        (personalLoanPayableMap.get(loan.borrowerId) ?? 0) + pendingPaise
      );
    } else {
      totalOutstandingAdvancesPaise += pendingPaise;
      advanceOwedMap.set(loan.borrowerId, (advanceOwedMap.get(loan.borrowerId) ?? 0) + pendingPaise);
    }

    return {
      ...loan,
      repaidPaise,
      pendingPaise,
      status,
    };
  });

  // 6. Recorded Group Settlements
  for (const st of input.settlements) {
    if (st.settlementType === 'GROUP_SETTLEMENT' || st.settlementType === 'SELF_RETAIN') {
      if (st.moneySource === 'COMMON_FUND') {
        custodyMap.set(st.payerId, (custodyMap.get(st.payerId) ?? 0) - st.amountPaise);
        settlementReceivedMap.set(
          st.receiverId,
          (settlementReceivedMap.get(st.receiverId) ?? 0) + st.amountPaise
        );
      } else {
        settlementPaidPersonalMap.set(
          st.payerId,
          (settlementPaidPersonalMap.get(st.payerId) ?? 0) + st.amountPaise
        );
        settlementReceivedMap.set(
          st.receiverId,
          (settlementReceivedMap.get(st.receiverId) ?? 0) + st.amountPaise
        );
      }
    }
  }

  // 7. Participant Summaries
  let remainingCommonFundPaise = 0;
  let sumGroupBalances = 0;

  const participantSummaries: ParticipantFinancialSummary[] = orderedParticipants.map((p) => {
    const totalContributionPaise = contributionMap.get(p.id) ?? 0;
    const personalPaymentForGroupPaise = personalPayMap.get(p.id) ?? 0;
    const totalExpenseSharePaise = expenseShareMap.get(p.id) ?? 0;
    const settlementReceivedPaise = settlementReceivedMap.get(p.id) ?? 0;
    const settlementPaidPersonalPaise = settlementPaidPersonalMap.get(p.id) ?? 0;
    const netGroupBalancePaise =
      totalContributionPaise +
      personalPaymentForGroupPaise -
      totalExpenseSharePaise -
      settlementReceivedPaise +
      settlementPaidPersonalPaise;

    const commonMoneyHeldPaise = custodyMap.get(p.id) ?? 0;
    remainingCommonFundPaise += commonMoneyHeldPaise;
    sumGroupBalances += netGroupBalancePaise;

    return {
      participantId: p.id,
      name: p.name,
      isAdminParticipant: p.isAdminParticipant,
      displayOrder: p.displayOrder,
      totalContributionPaise,
      personalPaymentForGroupPaise,
      totalExpenseSharePaise,
      settlementReceivedPaise,
      settlementPaidPersonalPaise,
      netGroupBalancePaise,
      personalLoanReceivablePaise: personalLoanReceivableMap.get(p.id) ?? 0,
      personalLoanPayablePaise: personalLoanPayableMap.get(p.id) ?? 0,
      commonFundAdvanceOwedPaise: advanceOwedMap.get(p.id) ?? 0,
      commonMoneyHeldPaise,
      expenseBreakdown: breakdownMap.get(p.id) ?? [],
    };
  });

  // Golden accounting invariant:
  // Available Common Fund + Outstanding Advances - Pending Bills === Sum(Participant Group Balances)
  const expectedBalanceSum =
    remainingCommonFundPaise + totalOutstandingAdvancesPaise - totalPendingBillsPaise;
  const invariantDifferencePaise = expectedBalanceSum - sumGroupBalances;
  const invariantBalanced = invariantDifferencePaise === 0;

  // 8. Settlement Suggestions
  const suggestedGroupSettlements: SuggestedGroupSettlement[] = [];
  const working = participantSummaries.map((p) => ({
    participantId: p.participantId,
    balance: p.netGroupBalancePaise,
    custody: p.commonMoneyHeldPaise,
  }));

  // Step A: Self-retains from held common fund
  for (const w of working) {
    if (w.balance > 0 && w.custody > 0) {
      const retain = Math.min(w.balance, w.custody);
      suggestedGroupSettlements.push({
        type: 'SELF_RETAIN',
        payerId: w.participantId,
        receiverId: w.participantId,
        amountPaise: retain,
        moneySource: 'COMMON_FUND',
      });
      w.balance -= retain;
      w.custody -= retain;
    }
  }

  // Step B: Custodians distribute remaining common fund to creditors
  for (const custodian of working) {
    if (custodian.custody <= 0) continue;
    for (const creditor of working) {
      if (custodian.custody <= 0) break;
      if (creditor.balance <= 0) continue;
      const pay = Math.min(custodian.custody, creditor.balance);
      if (pay > 0) {
        suggestedGroupSettlements.push({
          type: 'COMMON_FUND_PAYOUT',
          payerId: custodian.participantId,
          receiverId: creditor.participantId,
          amountPaise: pay,
          moneySource: 'COMMON_FUND',
        });
        custodian.custody -= pay;
        creditor.balance -= pay;
      }
    }
  }

  // Step C: Remaining debtors pay remaining creditors directly via personal money
  for (const debtor of working) {
    if (debtor.balance >= 0) continue;
    for (const creditor of working) {
      if (debtor.balance >= 0) break;
      if (creditor.balance <= 0) continue;
      const pay = Math.min(-debtor.balance, creditor.balance);
      if (pay > 0) {
        suggestedGroupSettlements.push({
          type: 'DIRECT_PAYMENT',
          payerId: debtor.participantId,
          receiverId: creditor.participantId,
          amountPaise: pay,
          moneySource: 'PERSONAL_MONEY',
        });
        debtor.balance += pay;
        creditor.balance -= pay;
      }
    }
  }

  const suggestedPersonalLoanSettlements: SuggestedLoanSettlement[] = computedLoans
    .filter((l) => l.loanType === 'PERSONAL_LOAN' && l.pendingPaise > 0 && l.lenderId)
    .map((l) => ({
      loanId: l.id,
      payerId: l.borrowerId,
      receiverId: l.lenderId as string,
      amountPaise: l.pendingPaise,
      purpose: l.purpose,
    }));

  const outstandingAdvances = computedLoans.filter(
    (l) => l.loanType === 'FUND_ADVANCE' && l.pendingPaise > 0
  );

  const isSettled =
    remainingCommonFundPaise === 0 &&
    totalPendingBillsPaise === 0 &&
    totalOutstandingAdvancesPaise === 0 &&
    totalOutstandingPersonalLoansPaise === 0 &&
    participantSummaries.every((p) => p.netGroupBalancePaise === 0);

  return {
    totalContributionsPaise,
    totalOriginalExpensesPaise,
    totalRefundsPaise,
    totalExpensesPaise,
    netCommonFundExpensesPaise,
    totalPersonalPaymentsForGroupPaise,
    remainingCommonFundPaise,
    totalPendingBillsPaise,
    totalOutstandingPersonalLoansPaise,
    totalOutstandingAdvancesPaise,
    invariantBalanced,
    invariantDifferencePaise,
    isSettled,
    participants: participantSummaries,
    expenses: computedExpenses,
    loans: computedLoans,
    suggestedGroupSettlements,
    suggestedPersonalLoanSettlements,
    outstandingAdvances,
  };
}
