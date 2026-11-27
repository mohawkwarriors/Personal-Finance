import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Flame, Layers, TrendingUp, ShieldCheck, ArrowRightLeft,
  Banknote, ArrowUpRight, CheckCircle2, DollarSign,
  SlidersHorizontal, Settings2, Check, X, Landmark, PiggyBank
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import {
  isTransferTransaction,
  isTrueIncomeTransaction,
  identifyInternalTransfersAndDuplicates,
  isEligibleSpendTransaction,
  normalizeCategory,
  calculateCategorySpending,
  calculateTrailingYearMonthlyBurn,
  computeNetSpendOutflow,
} from '../../lib/transactionUtils';
import { getAccountCategory, isLiabilityAccount, getRealBankAssets, getRealBankLiabilities, getEffectiveCreditLimit } from '../../lib/accountClassification';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { CurrencyDisplay } from '../CurrencyDisplay';

interface CardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  THEME: {
    bg: string;
    card: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    alert: string;
  };
  accounts?: any[];
  transactions?: any[];
  isSimpleFinConnected?: boolean;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="custom-chart-tooltip bg-[#18181B] border border-[#27272A] px-2.5 py-1.5 rounded-lg shadow-xl text-xs">
        <span className="text-[#A1A1AA] block">{label}</span>
        <span className="text-[#F4F4F5] font-semibold">{payload[0].value}</span>
      </div>
    );
  }
  return null;
};

// 1. Debt Payoff & Snowball Tracker
export const DebtPayoffSnowballCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [] }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const debtAccounts = accounts
    .filter(a => {
      if (!isLiabilityAccount(a)) return false;
      const t = (a.type || '').toLowerCase();
      const n = (a.name || '').toLowerCase();
      if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage')) {
        return false;
      }
      return Math.abs(Number(a.balance) || 0) > 0;
    })
    .sort((a, b) => Math.abs(Number(a.balance) || 0) - Math.abs(Number(b.balance) || 0));
  const totalDebt = debtAccounts.reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);
  const hasDebt = totalDebt > 0;
  const primaryDebt = debtAccounts[0];
  const estimatedCreditLine = debtAccounts.reduce((sum, a) => sum + getEffectiveCreditLimit(a, 10000), 0);
  const utilizationPct = hasDebt && estimatedCreditLine > 0 ? Math.min(100, Math.max(4, (totalDebt / estimatedCreditLine) * 100)) : 100;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={clsx("w-7 h-7 rounded-lg flex items-center justify-center shrink-0", hasDebt ? "bg-rose-500/10" : "bg-emerald-500/10")}>
            <Flame className={clsx("w-4 h-4", hasDebt ? "text-rose-400" : "text-emerald-400")} />
          </div>
          <div className="min-w-0">
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Debt Payoff Plan</span>
            <span className="text-[10px] text-[#A1A1AA] truncate block">
              {hasDebt
                ? (debtAccounts.length > 1 && primaryDebt
                    ? `${debtAccounts.length} Active Liabilities (Smallest: ${primaryDebt.name})`
                    : (primaryDebt ? primaryDebt.name : `${debtAccounts.length} Debt Accounts`))
                : 'No Active Debt Detected'}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold", hasDebt ? "text-rose-400" : "text-emerald-400")}>
            <CurrencyDisplay value={totalDebt} animate compactLargeOnMobile={false} />
          </span>
          <span className="text-[10px] text-[#71717A] block">{hasDebt ? "remaining" : "balance"}</span>
        </div>
      </div>

      <div className="space-y-1.5 my-auto">
        <div className="flex justify-between text-xs text-[#A1A1AA]">
          <span>{hasDebt ? "Debt Status" : "Debt Free"}</span>
          <span className={clsx("font-medium", hasDebt ? "text-rose-400" : "text-emerald-400")}>
            {hasDebt ? `${debtAccounts.length} Active ${debtAccounts.length === 1 ? 'Liability' : 'Liabilities'}` : "100% Cleared"}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-[#27272A] overflow-hidden">
          <div
            className={clsx("pf-meter-bar h-full rounded-full", hasDebt ? "bg-gradient-to-r from-rose-500 to-amber-500" : "bg-emerald-400")}
            style={{ width: `${utilizationPct}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-[#71717A]">
          <span>{hasDebt ? "Synced from Banks" : "Zero liabilities detected"}</span>
          <span className={hasDebt ? "text-rose-400" : "text-emerald-400"}>
            {hasDebt ? "Active" : "Optimal"}
          </span>
        </div>
      </div>

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>{hasDebt ? `${debtAccounts.length} Accounts with balance` : "All accounts in good standing"}</span>
          <span className="text-emerald-400 font-medium">{hasDebt ? "Paydown Active" : "No debt payments"}</span>
        </div>
      )}
    </div>
  );
};

// 2. Liquidity Distribution Ratio
export const LiquidVsIlliquidRatioCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [] }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const cashAccs = accounts.filter(a => getAccountCategory(a) === 'cash');
  const cashTotal = cashAccs.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const investAccs = accounts.filter(a => {
    const cat = getAccountCategory(a);
    return cat === 'investment_taxable' || cat === 'investment_retirement';
  });
  const investTotal = investAccs.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const totalAssets = cashTotal + investTotal;
  const cashPct = totalAssets > 0 ? Math.round((cashTotal / totalAssets) * 100) : 0;
  const investPct = totalAssets > 0 ? Math.round((investTotal / totalAssets) * 100) : 0;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-cyan-500/10 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>Liquidity Distribution</span>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shrink-0">
          ${(cashTotal + investTotal).toLocaleString(undefined, { maximumFractionDigits: 0 })} Assets
        </span>
      </div>

      <div className="space-y-1.5 my-auto">
        <div className="w-full h-2 rounded-full flex overflow-hidden bg-[#27272A]">
          <div className="bg-blue-500 h-full" style={{ width: `${cashPct}%` }} />
          <div className="bg-emerald-500 h-full" style={{ width: `${investPct}%` }} />
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-blue-400">● Liquid Cash ({cashPct}%)</span>
          <span className="text-emerald-400">● Investments ({investPct}%)</span>
        </div>
        {!isH1 && (
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A] space-y-1 text-xs">
            <div className="flex justify-between text-[#A1A1AA]">
              <span>Instant Liquid ({cashAccs.length} accounts):</span>
              <span className="text-[#F4F4F5] font-semibold">${cashTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            {investTotal > 0 && (
              <div className="flex justify-between text-[#A1A1AA]">
                <span>Investments ({investAccs.length} accounts):</span>
                <span className="text-[#F4F4F5] font-semibold">${investTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Synced Bank Accounts: <strong>{accounts.length}</strong></span>
          <span className="text-cyan-400 font-medium">Live Ratio</span>
        </div>
      )}
    </div>
  );
};

// 3. Net Worth Compounding Velocity
export const NetWorthVelocityCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [], transactions = [] }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const totalBalance = getRealBankAssets(accounts) - getRealBankLiabilities(accounts);
  const incomeTxs = transactions.filter(t => isTrueIncomeTransaction(t, accounts));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const spendTxs = transactions.filter(t => isEligibleSpendTransaction(t, accounts));
  const spendMonths = Math.max(1, new Set(spendTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const monthlyInflow = incomeTxs.reduce((sum, t) => sum + Number(t.amount), 0) / incomeMonths;
  const monthlyOutflow = Math.max(0, computeNetSpendOutflow(transactions, accounts)) / spendMonths;
  const netMonthly = monthlyInflow - monthlyOutflow;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Net Worth Velocity</span>
            {!isH1 && <span className="text-[10px] text-emerald-400 font-medium">Real-Time Delta</span>}
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold", netMonthly >= 0 ? "text-emerald-400" : "text-rose-400")}>
            <CurrencyDisplay value={netMonthly} showSign="always" animate compactLargeOnMobile={false} />
          </span>
          {!isH1 && <span className="text-[10px] text-[#71717A] block">recent net flow</span>}
        </div>
      </div>

      {isH1 ? (
        <div className="flex items-center justify-between text-xs my-auto tabular-nums">
          <span className="text-[#A1A1AA]">Inflow: <strong className="text-emerald-400">+${monthlyInflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
          <span className="text-[#A1A1AA]">Outflow: <strong className="text-rose-400">-${monthlyOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 my-auto text-xs">
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Total Inflows</span>
            <span className="text-base font-bold text-emerald-400">+${monthlyInflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
          </div>
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Total Outflows</span>
            <span className="text-base font-bold text-rose-400">-${monthlyOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Active Net Assets: <strong>${totalBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong></span>
          <span className={clsx("font-semibold", netMonthly >= 0 ? "text-emerald-400" : "text-rose-400")}>
            {netMonthly >= 0 ? "Positive Cashflow" : "Deficit"}
          </span>
        </div>
      )}
    </div>
  );
};

// 4. Emergency Runway & Savings Account Gauge
export const EmergencyRunwayCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [], transactions = [], isSimpleFinConnected = false }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('emergency_fund_account_id') || 'all';
    }
    return 'all';
  });

  const [targetMonths, setTargetMonths] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = Number(localStorage.getItem('emergency_fund_target_months'));
      if (saved && saved > 0) return saved;
    }
    return 6;
  });

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const configModalRef = useModalBehavior(isConfigOpen, () => setIsConfigOpen(false));

  const cashAccounts = useMemo(
    () => accounts.filter((a: any) => getAccountCategory(a) === 'cash'),
    [accounts]
  );

  const effectiveAccounts = useMemo(() => {
    if (cashAccounts.length > 0 || isSimpleFinConnected) return cashAccounts;
    return [
      { id: 'demo-ally-savings', name: 'Ally High Yield Savings', orgName: 'Ally Bank', balance: 18500, type: 'savings' },
      { id: 'demo-chase-checking', name: 'Chase Total Checking', orgName: 'Chase', balance: 4250, type: 'checking' },
      { id: 'demo-sofi-vault', name: 'SoFi Emergency Vault', orgName: 'SoFi', balance: 12000, type: 'savings' },
    ];
  }, [cashAccounts, isSimpleFinConnected]);

  const totalAllCash = effectiveAccounts.reduce((sum, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const selectedAccount = selectedAccountId !== 'all' ? effectiveAccounts.find((a: any) => a.id === selectedAccountId) : null;
  const emergencyFundBalance = selectedAccount ? Math.max(0, Number(selectedAccount.balance) || 0) : totalAllCash;
  const isSingleAccountMode = Boolean(selectedAccount);
  const selectedAccountLabel = selectedAccount ? selectedAccount.name : 'All Liquid Accounts Combined';

  // Use 1-year trailing average monthly burn rate without intermediate rounding
  const { avgMonthlyBurn: actualMonthlyBurn } = useMemo(
    () => calculateTrailingYearMonthlyBurn(transactions, accounts, {}, isSimpleFinConnected),
    [transactions, accounts, isSimpleFinConnected]
  );

  const runwayMonthsExact = actualMonthlyBurn > 0 ? emergencyFundBalance / actualMonthlyBurn : (emergencyFundBalance > 0 ? 99 : 0);
  const runwayMonths = Number(runwayMonthsExact.toFixed(1));
  const targetCushionExact = actualMonthlyBurn * targetMonths;
  const targetCushionRequired = Math.round(targetCushionExact);
  const goalFundedPct = targetCushionExact > 0 ? Math.min(100, Math.round((emergencyFundBalance / targetCushionExact) * 100)) : (emergencyFundBalance > 0 ? 100 : 0);
  const remainingToGoal = Math.max(0, Math.round(targetCushionExact - emergencyFundBalance));

  const handleSelectAccount = (id: string) => {
    setSelectedAccountId(id);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('emergency_fund_account_id', id);
      } catch (e) {}
      fetch('/api/account-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emergencyFundAccountId: id }),
      }).catch(() => {});
    }
  };

  const handleSetTargetMonths = (months: number) => {
    setTargetMonths(months);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('emergency_fund_target_months', String(months));
      } catch (e) {}
    }
  };

  const statusColor = runwayMonths >= targetMonths
    ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
    : runwayMonths >= 3
    ? "text-blue-400 bg-blue-500/10 border-blue-500/20"
    : "text-amber-400 bg-amber-500/10 border-amber-500/20";

  const statusText = runwayMonths >= targetMonths
    ? `Fully Funded (${targetMonths}+ Mo)`
    : runwayMonths >= 3
    ? `Adequate (${runwayMonths} Mo)`
    : `Building Buffer (${runwayMonths} Mo)`;

  const filteredAccounts = effectiveAccounts.filter(acc =>
    (acc.name || '').toLowerCase().includes(searchFilter.toLowerCase()) ||
    (acc.orgName || '').toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1">
            <span className={clsx("text-xs md:text-sm font-medium block leading-tight", THEME.textSecondary)}>
              <span className="sm:hidden">Emergency Runway</span>
              <span className="hidden sm:inline">Emergency Fund &amp; Runway</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              <button
                type="button"
                onClick={() => setIsConfigOpen(true)}
                aria-label="Configure emergency savings account"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#27272A] hover:bg-[#3F3F46] text-emerald-400 border border-[#3F3F46] transition-all cursor-pointer shadow-sm max-w-full"
                title="Configure dedicated single bank account or goal"
              >
                <SlidersHorizontal className="w-2.5 h-2.5 shrink-0" />
                <span className="truncate max-w-[130px]">{isSingleAccountMode ? selectedAccount!.name : 'All Cash Combined'}</span>
              </button>
              <span className="hidden sm:inline text-[10px] text-zinc-400 truncate">
                {isSingleAccountMode ? `Dedicated (${selectedAccount?.orgName || 'Bank'})` : `${effectiveAccounts.length} accounts`}
              </span>
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="flex items-baseline justify-end gap-1">
            <span className={clsx(isH1 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl", "font-bold text-[#F4F4F5] tracking-tight font-mono leading-none")}>
              {runwayMonths > 90 ? '99+' : runwayMonths}
            </span>
            <span className="text-xs text-[#71717A]">Mo</span>
          </div>
          <span className={clsx("text-[9px] font-semibold px-1.5 py-0.5 rounded border inline-block mt-1 whitespace-nowrap", statusColor)}>
            {statusText}
          </span>
        </div>
      </div>

      {/* Account Configuration Modal Dialog */}
      {isConfigOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsConfigOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Configure Emergency Savings Account"
        >
          <div
            ref={configModalRef}
            className="w-full max-w-md p-4 sm:p-5 bg-[#18181B] border border-[#3F3F46] rounded-2xl shadow-2xl flex flex-col justify-between overflow-hidden gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#27272A]">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#F4F4F5] text-xs sm:text-sm">Configure Emergency Savings Account</h3>
                    <p className="text-[10px] text-zinc-400">Select a single bank account or combine all cash accounts</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsConfigOpen(false)}
                  aria-label="Close modal"
                  className="text-zinc-400 hover:text-zinc-200 p-1 rounded-lg bg-[#27272A] hover:bg-[#3F3F46] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target Months Selector */}
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#27272A]/40 border border-[#27272A] text-xs">
                <span className="text-[#A1A1AA] text-[11px] font-medium">Target Runway:</span>
                <div className="flex items-center gap-1">
                  {[3, 6, 9, 12].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSetTargetMonths(m)}
                      className={clsx(
                        "px-2 py-0.5 rounded text-[10px] font-semibold transition-all",
                        targetMonths === m
                          ? "bg-emerald-500 text-white shadow-sm"
                          : "bg-[#27272A] text-zinc-400 hover:text-white"
                      )}
                    >
                      {m}M
                    </button>
                  ))}
                </div>
              </div>

              {/* Bank Accounts List */}
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 card-scroll-container">
                {/* Option: All cash accounts combined */}
                <button
                  type="button"
                  onClick={() => handleSelectAccount('all')}
                  className={clsx(
                    "w-full flex items-center justify-between p-2 rounded-xl text-left transition-all border",
                    selectedAccountId === 'all'
                      ? "bg-emerald-500/15 border-emerald-500/50 text-[#F4F4F5] ring-1 ring-emerald-500/30"
                      : "bg-[#27272A]/40 border-transparent hover:bg-[#27272A] text-zinc-300"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                      <Landmark className="w-3.5 h-3.5 text-emerald-400" />
                    </div>
                    <div className="truncate">
                      <span className="truncate font-medium text-xs block">All Cash Accounts Combined</span>
                      <span className="text-[10px] text-zinc-400 block">{effectiveAccounts.length} depository accounts</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                    <span className="font-semibold">${totalAllCash.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                    {selectedAccountId === 'all' ? (
                      <div className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                        <Check className="w-2.5 h-2.5" />
                      </div>
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-zinc-600" />
                    )}
                  </div>
                </button>

                {/* Individual Single Bank Accounts */}
                {filteredAccounts.map((acc: any) => {
                  const isSelected = selectedAccountId === acc.id;
                  const bal = Number(acc.balance) || 0;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleSelectAccount(acc.id)}
                      className={clsx(
                        "w-full flex items-center justify-between p-2 rounded-xl text-left transition-all border",
                        isSelected
                          ? "bg-emerald-500/15 border-emerald-500/50 text-[#F4F4F5] ring-1 ring-emerald-500/30"
                          : "bg-[#27272A]/40 border-transparent hover:bg-[#27272A] text-zinc-300"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                          <PiggyBank className="w-3.5 h-3.5 text-blue-400" />
                        </div>
                        <div className="truncate">
                          <span className="truncate font-medium text-xs block">{acc.name}</span>
                          <span className="text-[10px] text-zinc-400 block">{acc.orgName || acc.type || 'Bank Account'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                        <span className="font-semibold">${bal.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                        {isSelected ? (
                          <div className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                            <Check className="w-2.5 h-2.5" />
                          </div>
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-zinc-600" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[#27272A] flex items-center justify-between text-xs">
              <span className="text-[11px] text-zinc-400">
                Runway: <strong className="text-emerald-400">{runwayMonths} Months</strong>
              </span>
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg text-xs transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Progress Bar and Goal Visual */}
      <div className={clsx(isH1 ? "space-y-1.5 flex-1 flex flex-col justify-center min-h-0 py-0.5" : "space-y-1.5 my-auto")}>
        <div className="flex items-center justify-between text-[11px] text-[#A1A1AA]">
          <span className="font-medium text-zinc-300 truncate">
            ${emergencyFundBalance.toLocaleString(undefined, { maximumFractionDigits: 0 })} {isSingleAccountMode ? `in ${selectedAccount!.name}` : 'Emergency Cash'}
          </span>
          <span className="shrink-0 text-zinc-400">
            Goal: ${targetCushionRequired.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({targetMonths} Mo)
          </span>
        </div>
        <div className={clsx("w-full rounded-full bg-[#27272A] overflow-hidden relative", isH1 ? "h-2 mt-0.5" : "h-2.5")}>
          <div
            className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(3, (runwayMonthsExact / targetMonths) * 100))}%` }}
          />
        </div>
        {!isH1 && (
          <div className="flex justify-between text-[10px] text-zinc-500">
            <span>0M</span>
            <span>3M</span>
            <span className="text-emerald-400 font-semibold">{targetMonths}M Target</span>
            <span>12M+</span>
          </div>
        )}
      </div>

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between pb-1">
          <div className="flex items-center gap-1.5 truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate">
              ${actualMonthlyBurn.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo 1-yr avg burn
            </span>
          </div>
          <span className="text-emerald-400 font-medium shrink-0 font-mono text-[11px]">
            {goalFundedPct}% Funded {remainingToGoal > 0 ? `($${remainingToGoal.toLocaleString()} to goal)` : '✓ Complete'}
          </span>
        </div>
      )}
    </div>
  );
};

// 5. Net Cash Velocity
export const NetCashVelocityCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [], transactions = [] }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const incomeTxs = transactions.filter(t => isTrueIncomeTransaction(t));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const spendTxs = transactions.filter(t => isEligibleSpendTransaction(t, accounts));
  const spendMonths = Math.max(1, new Set(spendTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalIn = incomeTxs.reduce((sum, t) => sum + Number(t.amount), 0) / incomeMonths;
  const totalOut = Math.max(0, computeNetSpendOutflow(transactions, accounts)) / spendMonths;
  const net = totalIn - totalOut;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
            <ArrowRightLeft className="w-4 h-4 text-blue-400" />
          </div>
          <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>Net Cash Velocity</span>
        </div>
        <span className={clsx("text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0", net >= 0 ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "bg-rose-500/10 text-rose-400 border-rose-500/20")}>
          {net >= 0 ? '+' : '-'}${Math.abs(net).toLocaleString(undefined, { maximumFractionDigits: 2 })} Net
        </span>
      </div>

      {isH1 ? (
        <div className="flex items-center justify-between text-xs my-auto tabular-nums">
          <span className="text-[#A1A1AA]">Inflows: <strong className="text-emerald-400">+${totalIn.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
          <span className="text-[#A1A1AA]">Outflows: <strong className="text-rose-400">-${totalOut.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 my-auto">
          <div className="p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Total Inflows</span>
            <span className="text-base sm:text-lg font-bold text-emerald-400">+${totalIn.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Total Outflows</span>
            <span className="text-base sm:text-lg font-bold text-rose-400">-${totalOut.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Transactions analyzed: {transactions.length}</span>
          <span className={net >= 0 ? "text-emerald-400 font-medium" : "text-rose-400 font-medium"}>
            {net >= 0 ? "Positive Net Flow" : "Negative Flow"}
          </span>
        </div>
      )}
    </div>
  );
};

// 6. High-Yield Savings Compounding Calculator
export const HysaYieldCalculatorCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [] }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const savingsAccounts = accounts.filter(a => {
    if (getAccountCategory(a) !== 'cash') return false;
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    return t === 'savings' || n.includes('sav') || n.includes('hysa') || n.includes('yield') || n.includes('money market');
  });

  const hasSavings = savingsAccounts.length > 0;
  const totalSavings = savingsAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
  const primaryAccount = savingsAccounts[0];
  const apy = 4.25;
  const estAnnualYield = totalSavings * (apy / 100);
  const estMonthlyYield = totalSavings * (Math.pow(1 + apy / 100, 1 / 12) - 1);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-teal-500/10 flex items-center justify-center shrink-0">
            <Banknote className="w-4 h-4 text-teal-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>HYSA Yield Accrual</span>
            {!isH1 && (
              <span className="text-[10px] text-teal-400 font-medium">
                {hasSavings ? `${primaryAccount.name} · ~${apy}% APY` : 'No Savings Account Synced'}
              </span>
            )}
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold text-teal-400")}>
            {hasSavings ? `+$${estMonthlyYield.toFixed(2)}/mo` : '$0.00'}
          </span>
          {!isH1 && <span className="text-[10px] text-[#71717A] block">{hasSavings ? "estimated interest" : "no balance"}</span>}
        </div>
      </div>

      {hasSavings ? (
        isH1 ? (
          <div className="flex items-center justify-between text-xs my-auto tabular-nums">
            <span className="text-[#A1A1AA]">Savings: <strong className="text-teal-400">${totalSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
            <span className="text-[#A1A1AA]">12-Mo Est: <strong className="text-[#F4F4F5]">+${estAnnualYield.toFixed(2)}</strong></span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 text-xs my-auto">
            <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A] w-full">
              <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Savings Balance</span>
              <span className="text-sm sm:text-base font-bold text-teal-400 font-mono">${totalSavings.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A] w-full">
              <span className="text-[10px] text-[#71717A] uppercase font-semibold block">12-Mo Projected Yield</span>
              <span className="text-sm sm:text-base font-bold text-[#F4F4F5] font-mono">+${estAnnualYield.toFixed(2)}</span>
            </div>
          </div>
        )
      ) : (
        isH1 ? (
          <div className="text-[11px] text-[#A1A1AA] truncate my-auto">
            No High-Yield Savings account linked
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] my-auto text-xs text-[#A1A1AA] space-y-1">
            <span className="text-white font-medium block">No High-Yield Savings Account Linked</span>
            <span className="text-[11px] block">
              {accounts.length > 0
                ? `Connected banks (${accounts.length} accounts) do not include a designated savings account.`
                : 'Link your bank via Configure to calculate interest and yield automatically.'}
            </span>
          </div>
        )
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between pb-1">
          <span>{hasSavings ? `Accruing interest on $${totalSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : 'No yield calculation'}</span>
          <span className="text-teal-400 font-semibold">{hasSavings ? `~${apy}% APY` : '0 accounts'}</span>
        </div>
      )}
    </div>
  );
};

// 7. Monthly Burn Rate & Expense Breakdown Card
export const CashBurnBreakdownDetailCard: React.FC<CardProps & { setActiveTab?: (tab: string) => void }> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  setActiveTab,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight >= 4;

  // Use 1-year trailing average monthly burn rate for an accurate, smoothed snapshot
  const {
    avgMonthlyBurn,
    fixedOutflow,
    variableOutflow,
    monthsCount,
    categories: sortedCategories,
  } = useMemo(
    () => calculateTrailingYearMonthlyBurn(transactions, accounts, {}, isSimpleFinConnected),
    [transactions, accounts, isSimpleFinConnected]
  );

  const totalExpensesSum = avgMonthlyBurn;
  const FIXED_CATEGORY_SET = new Set([
    'Rent',
    'Mortgage',
    'Housing',
    'Utilities',
    'Subscriptions',
    'Rental Property Expenses',
    'Taxes',
    'Insurance',
    'Loans',
    'Debt',
  ]);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0 mb-1">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] truncate">
              Burn Rate Breakdown
            </h2>
            {!isH1 && (
              <p className={clsx("text-[10px] truncate", THEME.textSecondary)}>
                <span className="hidden sm:inline">Past 1-Year Average</span>
                <span className="sm:hidden">1Y Avg</span> · {sortedCategories.length} Categories
              </p>
            )}
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-sm sm:text-base font-bold text-rose-400 font-mono">
            <CurrencyDisplay value={avgMonthlyBurn} showCents={false} animate compactLargeOnMobile={false} />/mo
          </div>
          {!isH1 && (
            <span className="text-[9px] text-zinc-400 font-medium block">
              <span className="hidden sm:inline">1-Year Monthly Average</span>
              <span className="sm:hidden">Monthly Avg</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {isH1 ? (
        <div className="flex items-center justify-between text-xs my-auto tabular-nums">
          <span className="text-[#A1A1AA]">Fixed: <strong className="text-zinc-100">${fixedOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo</strong></span>
          <span className="text-[#A1A1AA]">Variable: <strong className="text-amber-400">${variableOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo</strong></span>
        </div>
      ) : isH2 ? (
        /* Height 2: Macro breakdown with zero subcategories to eliminate scrolling */
        <div className="flex-1 flex flex-col justify-between gap-1.5 sm:gap-2">
          {/* Summary Stats Pill Row */}
          <div className="grid grid-cols-3 gap-1.5 shrink-0">
            <div className="py-1 px-1.5 sm:py-1.5 sm:px-2 rounded-xl bg-[#18181B] border border-[#27272A] text-center">
              <span className="text-[10px] text-zinc-400 block font-medium truncate">Fixed / Essential</span>
              <span className="text-xs sm:text-sm font-bold text-rose-400 font-mono">
                ${fixedOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
              </span>
            </div>
            <div className="py-1 px-1.5 sm:py-1.5 sm:px-2 rounded-xl bg-[#18181B] border border-[#27272A] text-center">
              <span className="text-[10px] text-amber-400/90 block font-medium truncate">Variable Spend</span>
              <span className="text-xs sm:text-sm font-bold text-amber-400 font-mono">
                ${variableOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
              </span>
            </div>
            <div className="py-1 px-1.5 sm:py-1.5 sm:px-2 rounded-xl bg-[#18181B] border border-[#27272A] text-center">
              <span className="text-[10px] text-emerald-400/90 block font-medium truncate">Fixed Share</span>
              <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono">
                {totalExpensesSum > 0 ? ((fixedOutflow / totalExpensesSum) * 100).toFixed(0) : 0}%
              </span>
            </div>
          </div>

          {/* Visual Outflow Proportion Bar */}
          <div className="py-1 px-2 sm:py-1.5 sm:px-2.5 rounded-xl bg-[#18181B]/70 border border-[#27272A] space-y-1">
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-zinc-400">
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-rose-500 shrink-0" />
                <span className="truncate">Fixed: ${fixedOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo</span>
              </span>
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-amber-400 shrink-0" />
                <span className="truncate">Variable: ${variableOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo</span>
              </span>
            </div>
            <div className="w-full h-1.5 sm:h-2 rounded-full bg-[#27272A] overflow-hidden">
              <div className="pf-meter-bar w-full h-full flex gap-0.5">
                <div
                  style={{ width: `${totalExpensesSum > 0 ? Math.max(5, (fixedOutflow / totalExpensesSum) * 100) : 50}%` }}
                  className="h-full bg-rose-500 rounded-l-full transition-all"
                />
                <div
                  style={{ width: `${totalExpensesSum > 0 ? Math.max(5, (variableOutflow / totalExpensesSum) * 100) : 50}%` }}
                  className="h-full bg-amber-400 rounded-r-full transition-all"
                />
              </div>
            </div>
          </div>

          {/* Primary Outflow Driver Highlight */}
          {sortedCategories.length > 0 && (
            <div className="py-1 px-2 sm:py-1.5 sm:px-2.5 rounded-xl bg-[#18181B]/70 border border-[#27272A] flex items-center justify-between text-xs">
              <div className="min-w-0 pr-2">
                <span className="text-[9px] sm:text-[10px] text-zinc-400 uppercase tracking-wider block font-semibold leading-tight">Primary Outflow Driver</span>
                <span className="font-semibold text-zinc-100 truncate block text-xs mt-0.5 leading-tight">
                  {sortedCategories[0].category}
                </span>
              </div>
              <div className="text-right shrink-0 font-mono">
                <span className="font-bold text-amber-400 block text-xs leading-tight">
                  ${sortedCategories[0].monthlyAvg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo
                </span>
                <span className="text-[10px] text-zinc-500 leading-tight">
                  {sortedCategories[0].pct.toFixed(0)}% of 1-yr burn
                </span>
              </div>
            </div>
          )}

          {/* Footer note */}
          <div className="pt-1 sm:pt-1.5 border-t border-[#27272A]/80 flex items-center justify-between text-[10px] sm:text-[11px] text-zinc-400 shrink-0">
            <span className="truncate pr-2">Zero double-counting · Trailing 1-year monthly avg</span>
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab("spending")}
                className="text-amber-400 hover:text-amber-300 font-medium cursor-pointer transition-colors flex items-center gap-1 shrink-0"
              >
                <span>Full Analysis</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Height 3 & 4: Dynamically sized categories without internal scrolling (H3: top 4, H4: top 7) */
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
          {/* Summary Stats Pill Row */}
          <div className="grid grid-cols-3 gap-1.5 shrink-0">
            <div className="p-1.5 sm:p-2 rounded-xl bg-[#18181B] border border-[#27272A] text-center">
              <span className="text-[10px] text-zinc-400 block font-medium truncate">Fixed / Essential</span>
              <span className="text-xs sm:text-sm font-bold text-rose-400 font-mono">
                ${fixedOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
              </span>
            </div>
            <div className="p-1.5 sm:p-2 rounded-xl bg-[#18181B] border border-[#27272A] text-center">
              <span className="text-[10px] text-amber-400/90 block font-medium truncate">Variable Spend</span>
              <span className="text-xs sm:text-sm font-bold text-amber-400 font-mono">
                ${variableOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
              </span>
            </div>
            <div className="p-1.5 sm:p-2 rounded-xl bg-[#18181B] border border-[#27272A] text-center">
              <span className="text-[10px] text-emerald-400/90 block font-medium truncate">Fixed Share</span>
              <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono">
                {totalExpensesSum > 0 ? ((fixedOutflow / totalExpensesSum) * 100).toFixed(0) : 0}%
              </span>
            </div>
          </div>

          {/* Clamped Category Breakdown Bars (No scroll, perfectly sized) */}
          <div className="flex-1 min-h-0 overflow-hidden space-y-1.5 py-0.5">
            {sortedCategories.slice(0, isH4 ? 7 : 4).map((item) => {
              const isFixed = FIXED_CATEGORY_SET.has(item.category);
              return (
                <div
                  key={item.category}
                  className="p-1.5 px-2.5 rounded-xl bg-[#18181B]/80 border border-[#27272A]/70 flex items-center justify-between text-xs gap-2 min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-medium text-[#F4F4F5] truncate text-[11px] sm:text-xs">
                        {item.category}
                      </span>
                      <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0">
                        <span className="font-bold text-zinc-100">
                          ${item.monthlyAvg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo
                        </span>
                        <span className="text-zinc-500 text-[10px]">({item.pct.toFixed(0)}%)</span>
                      </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden flex">
                      <div
                        style={{ width: `${Math.min(100, Math.max(4, item.pct))}%` }}
                        className={clsx("h-full rounded-full transition-all", isFixed ? "bg-rose-500/90" : "bg-amber-500/80")}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer note */}
          <div className="pt-1.5 border-t border-[#27272A]/80 flex items-center justify-between text-[11px] text-zinc-400 shrink-0">
            <span className="truncate">
              Top {Math.min(sortedCategories.length, isH4 ? 7 : 4)} of {sortedCategories.length} categories · 1-year monthly avg
            </span>
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab("spending")}
                className="text-amber-400 hover:text-amber-300 font-medium cursor-pointer transition-colors flex items-center gap-1 shrink-0"
              >
                <span>Full Analysis</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
