import React, { useState, useMemo } from 'react';
import {
  ShieldAlert, Gauge, PieChart, Coffee, PiggyBank,
  CalendarClock, CheckCircle2, AlertCircle, ShoppingCart, Zap
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { calculateCategorySpending, calculateTrailingYearMonthlyBurn, cleanTransactionName, isTrueIncomeTransaction, isEligibleSpendTransaction } from '../../lib/transactionUtils';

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
  totalSpending?: number;
}

// ========================================================
// 1. Category Budget Caps & Pacing Watchdog
// ========================================================
export const CategoryBudgetGuardCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  transactions = [],
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const [filter, setFilter] = useState<'all' | 'alert' | 'safe'>('all');

  const now = new Date();
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysPct = Number(((dayOfMonth / daysInMonth) * 100).toFixed(1));

  // Compute category spend from real transactions using calculateCategorySpending
  const catSpendMap: Record<string, number> = {};
  let activeCatSpend = calculateCategorySpending(transactions, 'current_month');
  let catMonths = 1;
  if (activeCatSpend.length === 0 && (transactions || []).some((t: any) => Number(t.amount) < 0)) {
    activeCatSpend = calculateCategorySpending(transactions, 'all');
    catMonths = Math.max(1, new Set(transactions.filter(t => Number(t.amount) < 0).map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  }
  activeCatSpend.forEach((item) => {
    catSpendMap[item.name] = item.value / catMonths;
  });

  const CATEGORY_DEFAULT_CAPS: Record<string, number> = {
    Rent: 2200,
    Mortgage: 2200,
    Housing: 2200,
    Groceries: 650,
    Dining: 500,
    Restaurants: 500,
    Shopping: 450,
    'General Shopping': 450,
    Transportation: 350,
    Utilities: 300,
    Subscriptions: 150,
    Travel: 500,
    'Health / Beauty': 250,
    'Health/Beauty': 250,
    Healthcare: 300,
  };

  const trailingBurn = useMemo(
    () => calculateTrailingYearMonthlyBurn(transactions, [], {}, isSimpleFinConnected),
    [transactions, isSimpleFinConnected]
  );
  const trailingCapMap = useMemo(() => {
    const map: Record<string, number> = {};
    trailingBurn.categories.forEach((c) => {
      map[c.category] = c.monthlyAvg;
    });
    return map;
  }, [trailingBurn]);

  const catColors = ['#F97316', '#10B981', '#EF4444', '#06B6D4', '#8B5CF6', '#F59E0B', '#3B82F6'];
  const maxCategoryCount = isH4 ? 7 : isH3 ? 4 : 3;
  const categories = Object.keys(catSpendMap).length > 0
    ? Object.entries(catSpendMap).slice(0, maxCategoryCount).map(([name, spent], idx) => {
        const trailingAvg = trailingCapMap[name] || 0;
        const defaultCap = CATEGORY_DEFAULT_CAPS[name] ?? 350;
        const capExact = Math.max(defaultCap, trailingAvg * 1.1);
        const cap = Math.round(capExact);
        const pacing = capExact > 0 ? Number(((spent / capExact) * 100).toFixed(1)) : 0;
        const overPaced = pacing > daysPct;
        const buffer = Math.round(capExact - spent);
        return {
          id: `cat-${idx}`,
          name,
          spent,
          cap,
          capExact,
          pacing,
          daysPct,
          overPaced,
          buffer,
          color: catColors[idx % catColors.length],
        };
      })
    : (isSimpleFinConnected ? [] : [
        { id: 'cat-1', name: 'Dining & Takeout', spent: 680, cap: 750, capExact: 750, pacing: 90.7, daysPct: 83.3, overPaced: true, buffer: -55, color: '#F97316' },
        { id: 'cat-2', name: 'Groceries & Household', spent: 510, cap: 650, capExact: 650, pacing: 78.5, daysPct: 83.3, overPaced: false, buffer: 32, color: '#10B981' },
        { id: 'cat-3', name: 'Shopping & Tech', spent: 420, cap: 400, capExact: 400, pacing: 105.0, daysPct: 83.3, overPaced: true, buffer: -87, color: '#EF4444' },
        { id: 'cat-4', name: 'Entertainment & Outings', spent: 180, cap: 250, capExact: 250, pacing: 72.0, daysPct: 83.3, overPaced: false, buffer: 28, color: '#06B6D4' },
        { id: 'cat-5', name: 'Personal Care & Wellness', spent: 140, cap: 180, capExact: 180, pacing: 77.8, daysPct: 83.3, overPaced: false, buffer: 10, color: '#8B5CF6' },
      ]);

  const totalSpentExact = categories.reduce((sum, c) => sum + c.spent, 0);
  const totalSpent = Math.round(totalSpentExact);
  const totalCapExact = categories.reduce((sum, c) => sum + (c.capExact ?? c.cap), 0);
  const totalCap = Math.round(totalCapExact);
  const totalRemaining = Math.round(totalCapExact - totalSpentExact);
  const totalPct = totalCapExact > 0 ? (totalSpentExact / totalCapExact) * 100 : 0;

  const filteredCategories = categories.filter((c) => {
    if (filter === 'alert') return c.overPaced;
    if (filter === 'safe') return !c.overPaced;
    return true;
  });

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-orange-500/10 flex items-center justify-center shrink-0">
            <Gauge className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs md:text-sm font-semibold text-[#F4F4F5]">Budget Caps & Pacing</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-amber-500/10 text-amber-400 border border-amber-500/30">
                Day {dayOfMonth}/{daysInMonth}
              </span>
            </div>
            <p className={clsx("text-[11px] truncate", THEME.textSecondary)}>
              ${totalSpent.toLocaleString()} of ${totalCap.toLocaleString()} cap ({totalPct.toFixed(0)}% used)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isH1 && categories.length > 0 && (
            <div className="flex items-center bg-[#27272A] p-0.5 rounded-lg border border-[#3F3F46]/60 text-xs">
              {(['all', 'alert', 'safe'] as const).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  aria-pressed={filter === mode}
                  onClick={() => setFilter(mode)}
                  className={clsx(
                    "px-2 py-0.5 rounded text-[11px] font-medium capitalize transition-all cursor-pointer",
                    filter === mode ? "bg-orange-700 text-white font-semibold" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  )}
                >
                  {mode === 'alert' ? 'Over-Pacing' : mode}
                </button>
              ))}
            </div>
          )}
          <div className="text-right shrink-0 hidden sm:block">
            <span className={clsx(totalRemaining >= 0 ? "text-emerald-400" : "text-rose-400", "font-bold text-sm")}>
              ${Math.abs(totalRemaining).toLocaleString()}
            </span>
            <span className="text-[10px] text-[#A1A1AA] block">{totalRemaining >= 0 ? 'buffer left' : 'over cap'}</span>
          </div>
        </div>
      </div>

      {/* Content */}
      {categories.length === 0 ? (
        <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] my-auto text-xs text-[#A1A1AA] space-y-1">
          <span className="text-white font-medium block">No Outflows Tracked</span>
          <span className="text-[11px] block">No category expenses recorded yet in connected accounts.</span>
        </div>
      ) : isH1 ? (
        <div className="my-auto flex items-center justify-between text-xs gap-3">
          <div className="flex-1">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[#A1A1AA]">Velocity:</span>
              <span className="text-emerald-400 font-semibold">${Math.max(0, totalRemaining / Math.max(1, daysInMonth - dayOfMonth)).toFixed(0)}/day buffer</span>
            </div>
            <div className="w-full bg-[#27272A] h-2 rounded-full overflow-hidden">
              <div className="bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500 h-full rounded-full" style={{ width: `${Math.min(100, totalPct)}%` }} />
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-400 shrink-0">{categories.length} tracked</span>
        </div>
      ) : (
        <div className="my-auto space-y-2 py-1 overflow-hidden flex-1 min-h-0">
          {filteredCategories.slice(0, isH4 ? 7 : isH3 ? 4 : 2).map((cat) => (
            <div key={cat.id} className="space-y-1">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#F4F4F5] font-medium flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                  {cat.name}
                </span>
                <span className={clsx(cat.overPaced ? "text-rose-400 font-semibold" : "text-[#A1A1AA]")}>
                  ${Math.round(cat.spent).toLocaleString()} / ${cat.cap.toLocaleString()} ({cat.pacing.toFixed(0)}%)
                </span>
              </div>
              <div className="w-full bg-[#27272A] h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, cat.pacing)}%`,
                    backgroundColor: cat.pacing > 100 ? '#EF4444' : cat.pacing > daysPct ? '#F59E0B' : cat.color
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 flex items-center justify-between text-[11px] text-[#A1A1AA] shrink-0">
          <span>Safe Daily Burn for Remaining Days:</span>
          <span className="text-emerald-400 font-bold">${Math.max(0, totalRemaining / Math.max(1, daysInMonth - dayOfMonth)).toFixed(2)}/day</span>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 2. 50 / 30 / 20 Budget Rule Diagnostic
// ========================================================
export const BudgetRule503020Card: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  transactions = [],
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const [unitMode, setUnitMode] = useState<'percent' | 'dollar'>('percent');

  const incomeTxs = transactions.filter(t => isTrueIncomeTransaction(t));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalInflow = incomeTxs.reduce((sum, t) => sum + Number(t.amount), 0) / incomeMonths;
  let activeCatSpend = calculateCategorySpending(transactions, 'current_month');
  let spendMonths = 1;
  if (activeCatSpend.length === 0 && (transactions || []).some((t: any) => Number(t.amount) < 0)) {
    activeCatSpend = calculateCategorySpending(transactions, 'all');
    spendMonths = Math.max(1, new Set(transactions.filter(t => Number(t.amount) < 0).map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  }
  const NEEDS_SET = new Set(['Rent', 'Groceries', 'Utilities', 'Transportation', 'Car', 'Health / Beauty', 'Taxes', 'Rental Property Expenses']);
  let calcNeeds = 0;
  let calcWants = 0;
  activeCatSpend.forEach((item) => {
    if (NEEDS_SET.has(item.name)) calcNeeds += item.value / spendMonths;
    else calcWants += item.value / spendMonths;
  });
  const totalSpend = calcNeeds + calcWants;
  const income = isSimpleFinConnected ? (totalInflow > 0 ? totalInflow : 0) : (totalInflow > 0 ? totalInflow : 8536);

  const needsExact = totalSpend > 0 ? calcNeeds : totalSpend * 0.65;
  const wantsExact = totalSpend > 0 ? calcWants : totalSpend * 0.35;
  const saveExact = Math.max(0, income - totalSpend);
  const denom = Math.max(income, totalSpend);

  const needsAmt = Math.round(needsExact);
  const wantsAmt = Math.round(wantsExact);
  const saveAmt = Math.round(saveExact);

  const needsPct = denom > 0 ? Math.round((needsExact / denom) * 100) : (isSimpleFinConnected ? 0 : 48.5);
  const wantsPct = denom > 0 ? Math.round((wantsExact / denom) * 100) : (isSimpleFinConnected ? 0 : 24.5);
  const savePct = denom > 0 ? Math.round((saveExact / denom) * 100) : (isSimpleFinConnected ? 0 : 27.0);

  const metrics = [
    { label: 'Needs (50%)', targetPct: 50, actualPct: needsPct, actualAmt: needsAmt, color: 'var(--pf-accent-ink)' },
    { label: 'Wants (30%)', targetPct: 30, actualPct: wantsPct, actualAmt: wantsAmt, color: 'var(--pf-ochre-ink)' },
    { label: 'Savings (20%)', targetPct: 20, actualPct: savePct, actualAmt: saveAmt, color: 'var(--pf-pos-ink)' },
  ];

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
            <PieChart className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs md:text-sm font-semibold text-[#F4F4F5]">50 / 30 / 20 Diagnostic</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                {savePct >= 20 ? 'Grade: A' : 'Balanced'}
              </span>
            </div>
            <p className={clsx("text-[11px] truncate", THEME.textSecondary)}>
              Net Income Analyzed: ${income.toLocaleString()}
            </p>
          </div>
        </div>

        {!isH1 && (
          <div className="flex items-center bg-[#27272A] p-0.5 rounded-lg border border-[#3F3F46]/60 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setUnitMode('percent')}
              className={clsx(
                "px-2 py-0.5 rounded text-[11px] font-medium transition-all",
                unitMode === 'percent' ? "bg-white text-[#0A0A0A] font-semibold" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
              )}
            >
              %
            </button>
            <button
              type="button"
              onClick={() => setUnitMode('dollar')}
              className={clsx(
                "px-2 py-0.5 rounded text-[11px] font-medium transition-all",
                unitMode === 'dollar' ? "bg-white text-[#0A0A0A] font-semibold" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
              )}
            >
              $
            </button>
          </div>
        )}
      </div>

      {isH1 ? (
        <div className="my-auto space-y-1">
          <div className="w-full bg-[#27272A] h-2 rounded-full overflow-hidden flex">
            <div style={{ width: `${needsPct}%` }} className="bg-blue-500 h-full transition-all" />
            <div style={{ width: `${wantsPct}%` }} className="bg-orange-500 h-full transition-all" />
            <div style={{ width: `${savePct}%` }} className="bg-emerald-500 h-full transition-all" />
          </div>
          <div className="flex justify-between text-[10px] tabular-nums">
            <span className="text-blue-400">Needs {needsPct}%</span>
            <span className="text-orange-400">Wants {wantsPct}%</span>
            <span className="text-emerald-400">Savings {savePct}%</span>
          </div>
        </div>
      ) : (
        <div className="my-auto space-y-2">
          <div className="w-full bg-[#27272A] h-3.5 rounded-full overflow-hidden flex">
            <div style={{ width: `${needsPct}%` }} className="bg-blue-500 h-full transition-all" />
            <div style={{ width: `${wantsPct}%` }} className="bg-orange-500 h-full transition-all" />
            <div style={{ width: `${savePct}%` }} className="bg-emerald-500 h-full transition-all" />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            {metrics.map((m) => (
              <div key={m.label} className="p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
                <span className="text-[10px] text-[#A1A1AA] block truncate">{m.label.split(' ')[0]}</span>
                <span className="text-sm font-bold text-[#F4F4F5] block">
                  {unitMode === 'percent' ? `${m.actualPct}%` : `$${m.actualAmt.toLocaleString()}`}
                </span>
                <span className="text-[9px] font-medium" style={{ color: m.color }}>
                  Target: {m.targetPct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 flex items-center justify-between text-[11px] text-[#A1A1AA] shrink-0">
          <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" /> Savings: {savePct}% of total income
          </span>
          <span className="text-[#71717A] hidden sm:block">Verified via transactions</span>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 3. Impulse & Micro-Transactions Leakage Radar
// ========================================================
export const MicroTransactionsRadarCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const microTxs = transactions.filter(t => isEligibleSpendTransaction(t, accounts) && Number(t.amount) < 0 && Math.abs(Number(t.amount)) <= 30);
  const microMonths = Math.max(1, new Set(microTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalMicroRaw = microTxs.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
  const totalMicro = totalMicroRaw / microMonths;
  const totalCount = microTxs.length;
  const avgTx = totalCount > 0 ? totalMicroRaw / totalCount : 0;
  const annualLeakage = totalMicro * 12;

  const displayTotal = isSimpleFinConnected ? totalMicro : 442.80;
  const displayCount = isSimpleFinConnected ? totalCount : 37;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-rose-500/10 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs md:text-sm font-semibold text-[#F4F4F5] truncate">Micro-Transaction Radar</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-rose-500/10 text-rose-400 border border-rose-500/30 whitespace-nowrap shrink-0">
                &lt;$30
              </span>
            </div>
            <p className={clsx("text-[11px] truncate", THEME.textSecondary)}>
              {displayCount} purchases · Avg: ${avgTx > 0 ? avgTx.toFixed(2) : '0.00'}/swipe
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="text-base sm:text-lg font-bold text-rose-400">${displayTotal.toFixed(2)}</span>
          <span className="text-[10px] text-[#A1A1AA] block">this period</span>
        </div>
      </div>

      {isH1 && (
        <div className="my-auto flex items-center justify-between text-xs">
          <span className="text-[#A1A1AA]">Annualized micro-drain: <strong className="text-rose-400">${(displayTotal * 12).toFixed(0)}/yr</strong></span>
          <span className="text-emerald-400 font-medium">{displayCount} small swipes</span>
        </div>
      )}

      {isH2 && (
        <div className="md:my-auto space-y-1.5 py-1 text-xs overflow-hidden">
          {isSimpleFinConnected && microTxs.length === 0 ? (
            <div className="text-zinc-400 italic">No micro-transactions under $30 detected.</div>
          ) : (
            (isSimpleFinConnected ? microTxs.slice(0, 3) : [
              { description: 'Specialty Coffee & Snacks', amount: -152.40 },
              { description: 'Food Delivery Delivery Fees', amount: -94.50 },
              { description: 'Quick Parking & City Meters', amount: -118.00 },
            ]).map((t, idx) => (
              <div key={idx} className="flex justify-between items-center gap-2">
                <span className="text-[#A1A1AA] truncate">{cleanTransactionName(t.description)}</span>
                <span className="text-[#F4F4F5] font-semibold shrink-0">${Math.abs(Number(t.amount)).toFixed(2)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="md:my-auto space-y-1.5 py-1 text-xs overflow-hidden flex-1 min-h-0">
          {isSimpleFinConnected && microTxs.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] text-zinc-400">
              No small transactions under $30 recorded in synced ledger.
            </div>
          ) : (
            (isSimpleFinConnected ? microTxs.slice(0, isH4 ? 6 : 4) : [
              { description: 'Specialty Coffee & Snacks', amount: -152.40 },
              { description: 'Food Delivery Fees', amount: -94.50 },
              { description: 'Parking & Meters', amount: -118.00 },
              { description: 'In-App & Micro Services', amount: -77.90 },
              { description: 'Quick Convenience Sundries', amount: -42.50 },
              { description: 'Vending & Small Bites', amount: -18.25 },
            ].slice(0, isH4 ? 6 : 4)).map((t, idx) => (
              <div key={idx} className="p-2 rounded-xl bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-2">
                <span className="text-[#F4F4F5] font-medium truncate">{cleanTransactionName(t.description)}</span>
                <span className="text-rose-400 font-bold shrink-0">-${Math.abs(Number(t.amount)).toFixed(2)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 flex items-center justify-between gap-2 text-[11px] text-[#A1A1AA] shrink-0">
          <span>Annualized Drain: <strong className="text-rose-400 font-semibold">${(displayTotal * 12).toFixed(2)}/yr</strong></span>
          <span className="text-emerald-400 font-medium shrink-0">Small swipes</span>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 4. Sinking Funds & Irregular Expenses Planner
// ========================================================
export const SinkingFundsPlannerCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const savingsAccounts = accounts.filter(a => (a.type || '').includes('sav') || (a.name || '').toLowerCase().includes('sav'));
  const totalSavings = savingsAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance)), 0);

  const displaySaved = isSimpleFinConnected ? totalSavings : 5650;
  const targetTotal = Math.max(displaySaved * 1.3, 7500);
  const fundedPct = targetTotal > 0 ? (displaySaved / targetTotal) * 100 : 0;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <PiggyBank className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs md:text-sm font-semibold text-[#F4F4F5] truncate">Sinking Funds Planner</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 whitespace-nowrap shrink-0">
                {savingsAccounts.length} Envelopes
              </span>
            </div>
            <p className={clsx("text-[11px] truncate", THEME.textSecondary)}>
              ${displaySaved.toLocaleString()} / ${targetTotal.toLocaleString()} funded ({fundedPct.toFixed(0)}%)
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="text-base sm:text-lg font-bold text-emerald-400">${displaySaved.toLocaleString()}</span>
          <span className="text-[10px] text-[#A1A1AA] block">saved cushion</span>
        </div>
      </div>

      <div className={clsx("md:my-auto py-2", isH1 ? "space-y-1" : "space-y-2")}>
        <div className={clsx("w-full bg-[#27272A] rounded-full overflow-hidden", isH1 ? "h-2" : "h-2.5")}>
          <div className="bg-emerald-500 h-full rounded-full transition-all" style={{ width: `${Math.min(100, fundedPct)}%` }} />
        </div>
        <div className="flex justify-between gap-2 text-[11px] text-[#A1A1AA]">
          <span>${displaySaved.toLocaleString()} saved</span>
          <span>${Math.max(0, targetTotal - displaySaved).toLocaleString()} target buffer</span>
        </div>
      </div>

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 flex items-center justify-between gap-2 text-[11px] text-[#A1A1AA] shrink-0">
          <span className="truncate">Prevents surprise credit card spikes</span>
          <span className="text-emerald-400 font-semibold shrink-0">{fundedPct.toFixed(0)}% ready</span>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 5. Weekend vs. Weekday Spend Velocity Meter
// ========================================================
export const WeekendVelocityMeterCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  let weekdaySum = 0;
  let weekendSum = 0;
  const weekdayDates = new Set<string>();
  const weekendDates = new Set<string>();

  transactions.filter(t => isEligibleSpendTransaction(t, accounts) && Number(t.amount) < 0).forEach(t => {
    if (!t.date) return;
    const dStr = String(t.date).slice(0, 10);
    const d = new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`);
    if (isNaN(d.getTime())) return;
    const day = d.getDay(); // 0 = Sun, 6 = Sat, 5 = Fri
    const amt = Math.abs(Number(t.amount));
    if (day === 0 || day === 5 || day === 6) {
      weekendSum += amt;
      weekendDates.add(dStr);
    } else {
      weekdaySum += amt;
      weekdayDates.add(dStr);
    }
  });

  const weekdayDaysCount = Math.max(1, weekdayDates.size);
  const weekendDaysCount = Math.max(1, weekendDates.size);

  const weekdayDaily = isSimpleFinConnected ? (weekdayDates.size > 0 ? weekdaySum / weekdayDaysCount : 0) : 42.50;
  const weekendDaily = isSimpleFinConnected ? (weekendDates.size > 0 ? weekendSum / weekendDaysCount : 0) : 168.20;
  const multiplier = weekdayDaily > 0 ? (weekendDaily / weekdayDaily).toFixed(1) : '1.0';

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 flex items-center justify-center shrink-0 mt-0.5">
            <CalendarClock className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs md:text-sm font-semibold text-[#F4F4F5] truncate">Weekend Velocity</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-amber-500/10 text-amber-400 border border-amber-500/30 whitespace-nowrap shrink-0">
                {multiplier}x Surge
              </span>
            </div>
            <p className={clsx("text-[11px] truncate mt-0.5", THEME.textSecondary)}>
              Wkday ${weekdayDaily.toFixed(0)}/d vs Wkend ${weekendDaily.toFixed(0)}/d
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="text-base sm:text-lg font-bold text-amber-400 leading-tight block">{multiplier}x</span>
          <span className="text-[10px] text-[#A1A1AA] block whitespace-nowrap">wkend pace</span>
        </div>
      </div>

      {isH1 ? (
        <div className="flex items-center justify-between text-xs my-auto tabular-nums">
          <span className="text-[#A1A1AA]">Mon–Thu: <strong className="text-cyan-400">${weekdayDaily.toFixed(2)}/day</strong></span>
          <span className="text-[#A1A1AA]">Fri–Sun: <strong className="text-amber-400">${weekendDaily.toFixed(2)}/day</strong></span>
        </div>
      ) : (
        <div className="my-auto space-y-2.5">
          <div className="grid grid-cols-2 gap-2 text-center text-xs">
            <div className="p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
              <span className="text-[10px] text-[#A1A1AA] block">Mon–Thu Avg</span>
              <span className="text-sm font-bold text-cyan-400">${weekdayDaily.toFixed(2)}/day</span>
              <span className="text-[10px] text-[#71717A] block">Structured Routine</span>
            </div>
            <div className="p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
              <span className="text-[10px] text-[#A1A1AA] block">Fri–Sun Avg</span>
              <span className="text-sm font-bold text-amber-400">${weekendDaily.toFixed(2)}/day</span>
              <span className="text-[10px] text-rose-400 block font-medium">+{multiplier}x Acceleration</span>
            </div>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 flex items-center justify-between text-[11px] text-[#A1A1AA] shrink-0">
          <span>Awareness Tip:</span>
          <span className="text-amber-400 font-medium">Weekday spend is structured</span>
        </div>
      )}
    </div>
  );
};
