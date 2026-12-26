import React, { useState, useMemo } from 'react';
import {
  ShieldAlert, Gauge, PieChart, PiggyBank,
  CalendarClock, CheckCircle2
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass } from '../../layoutConfig';
import { CardIconBadge, CardMetricStrip, CardProgressBar, CardSegmentedBar, SegmentedPillControl } from '../cards/CardPrimitives';
import { CardCategoryBreakdown, CategoryBreakdownItem } from '../cards/CardCategoryBreakdown';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { AccountClassificationMap, getAccountCategory } from '../../lib/accountClassification';
import {
  calculateCategorySpending,
  calculateTrailingYearMonthlyBurn,
  cleanTransactionName,
  deduplicateAndSanitizeTransactions,
  identifyInternalTransfersAndDuplicates,
  isTrueIncomeTransaction,
  isEligibleSpendTransaction,
} from '../../lib/transactionUtils';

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
  classifications?: AccountClassificationMap;
  isSimpleFinConnected?: boolean;
  totalSpending?: number;
}

/** Largest-remainder integer rounding so non-zero percentage breakdowns always sum to exactly 100%. */
function roundPercentagesTo100(values: number[]): number[] {
  const sum = values.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (sum <= 0) return values.map(() => 0);
  const raw = values.map((v) => (Math.max(0, v) / sum) * 100);
  const floors = raw.map((r) => Math.floor(r));
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, idx) => ({ idx, frac: r - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < order.length && remainder > 0; i++) {
    floors[order[i].idx] += 1;
    remainder -= 1;
  }
  return floors;
}

// ========================================================
// 1. Category Budget Caps & Pacing Watchdog
// ========================================================
export const CategoryBudgetGuardCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const [filter, setFilter] = useState<'all' | 'alert' | 'safe'>('all');

  const now = new Date();
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysPct = Number(((dayOfMonth / daysInMonth) * 100).toFixed(1));

  // Compute category spend from real transactions using account/classification-aware calculateCategorySpending
  const catSpendMap: Record<string, number> = {};
  let activeCatSpend = calculateCategorySpending(transactions, 'current_month', {}, accounts, classifications);
  let catMonths = 1;
  if (activeCatSpend.length === 0 && (transactions || []).some((t: any) => Number(t.amount) < 0)) {
    activeCatSpend = calculateCategorySpending(transactions, 'all', {}, accounts, classifications);
    const eligibleSpendTxs = transactions.filter(
      (t) => Number(t.amount) < 0 && isEligibleSpendTransaction(t, accounts, classifications)
    );
    catMonths = Math.max(
      1,
      new Set(eligibleSpendTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size
    );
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
    () => calculateTrailingYearMonthlyBurn(transactions, accounts, classifications, isSimpleFinConnected),
    [transactions, accounts, classifications, isSimpleFinConnected]
  );
  const trailingCapMap = useMemo(() => {
    const map: Record<string, number> = {};
    trailingBurn.categories.forEach((c) => {
      map[c.category] = c.monthlyAvg;
    });
    return map;
  }, [trailingBurn]);

  const catColors = ['#D9A760', '#64B88E', '#E07A70', '#5C9CE6', '#9B82C9', '#C88B6E', '#5EADA0'];

  // Compute full category set BEFORE slicing display rows so resizing H2<->H4 never mutates financial totals
  const allCategories = Object.keys(catSpendMap).length > 0
    ? Object.entries(catSpendMap)
        .sort((a, b) => b[1] - a[1])
        .map(([name, spent], idx) => {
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
        { id: 'cat-1', name: 'Dining & Takeout', spent: 680, cap: 750, capExact: 750, pacing: 90.7, daysPct: 83.3, overPaced: true, buffer: -55, color: '#D9A760' },
        { id: 'cat-2', name: 'Groceries & Household', spent: 510, cap: 650, capExact: 650, pacing: 78.5, daysPct: 83.3, overPaced: false, buffer: 32, color: '#64B88E' },
        { id: 'cat-3', name: 'Shopping & Tech', spent: 420, cap: 400, capExact: 400, pacing: 105.0, daysPct: 83.3, overPaced: true, buffer: -87, color: '#E07A70' },
        { id: 'cat-4', name: 'Entertainment & Outings', spent: 180, cap: 250, capExact: 250, pacing: 72.0, daysPct: 83.3, overPaced: false, buffer: 28, color: '#5C9CE6' },
        { id: 'cat-5', name: 'Personal Care & Wellness', spent: 140, cap: 180, capExact: 180, pacing: 77.8, daysPct: 83.3, overPaced: false, buffer: 10, color: '#9B82C9' },
      ]);

  const totalSpentExact = allCategories.reduce((sum, c) => sum + c.spent, 0);
  const totalSpent = Math.round(totalSpentExact);
  const totalCapExact = allCategories.reduce((sum, c) => sum + (c.capExact ?? c.cap), 0);
  const totalCap = Math.round(totalCapExact);
  const totalRemaining = Math.round(totalCapExact - totalSpentExact);
  const totalPct = totalCapExact > 0 ? (totalSpentExact / totalCapExact) * 100 : 0;

  const filteredCategories = allCategories.filter((c) => {
    if (filter === 'alert') return c.overPaced;
    if (filter === 'safe') return !c.overPaced;
    return true;
  });

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      {/* Band 1: Header */}
      <div className="flex items-center justify-between gap-1.5 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Gauge className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className={getCardHeaderTitleClass(cardHeight)}>Budget Caps &amp; Pacing</h2>
              <span className="hidden @card-std:inline-block text-[10px] px-1.5 py-0.5 rounded font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] shrink-0 whitespace-nowrap">
                Day {dayOfMonth}/{daysInMonth}
              </span>
            </div>
          </div>
        </div>

        {!isH1 && allCategories.length > 0 && (
          <div className="hidden @card-wide:inline-flex shrink-0">
            <SegmentedPillControl
              options={[
                { id: 'all' as const, label: 'All' },
                { id: 'alert' as const, label: 'Over-Pacing' },
                { id: 'safe' as const, label: 'Safe' },
              ]}
              value={filter}
              onChange={setFilter}
              tone="amber"
              ariaLabel="Budget pacing filter"
            />
          </div>
        )}
      </div>

      {/* Band 2: Canonical Hero Buffer */}
      {!isH1 && allCategories.length > 0 && (
        <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0 mb-1")}>
          <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
            <CurrencyDisplay
              value={Math.abs(totalRemaining)}
              showCents={false}
              animate
              className={clsx(
                getKpiHeroSizeClass(cardHeight),
                "font-semibold leading-none",
                totalRemaining >= 0 ? "text-[var(--pf-pos-ink)]" : "text-[var(--pf-neg-ink)]"
              )}
            />
            <span className="text-[11px] font-medium text-[var(--pf-ink-muted)] whitespace-nowrap">
              {totalRemaining >= 0 ? 'buffer' : 'over cap'}
            </span>
          </div>
          <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate">
            ${totalSpent.toLocaleString()} / ${totalCap.toLocaleString()} ({totalPct.toFixed(0)}%)
          </span>
        </div>
      )}

      {/* Content */}
      {allCategories.length === 0 ? (
        <div className="p-2.5 rounded-xl bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] my-auto text-xs text-[var(--pf-ink-muted)] space-y-0.5">
          <span className="text-[var(--pf-ink)] font-medium block">No Outflows Tracked</span>
          <span className="text-[11px] block truncate">No category expenses recorded yet.</span>
        </div>
      ) : isH1 ? (
        <div className="my-auto flex items-center justify-between text-[11px] gap-2 min-w-0">
          <div className="flex-1 min-w-0">
            <div className="flex justify-between gap-1 text-[10px] mb-1 min-w-0">
              <span className="text-[var(--pf-ink-muted)] truncate">
                {totalRemaining >= 0 ? 'Buffer:' : 'Over:'}{' '}
                <strong className={totalRemaining >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'}>
                  ${Math.abs(totalRemaining).toLocaleString()}
                </strong>
              </span>
              <span className="text-[var(--pf-pos-ink)] font-semibold shrink-0 tabular-nums">
                ${Math.max(0, totalRemaining / Math.max(1, daysInMonth - dayOfMonth)).toFixed(0)}/day
              </span>
            </div>
            <CardProgressBar
              pct={Math.min(100, totalPct)}
              color={totalPct > 100 ? 'var(--pf-neg)' : totalPct > daysPct ? 'var(--pf-ochre)' : 'var(--pf-pos)'}
              size="micro"
              ariaLabel="Budget cap consumption"
            />
          </div>
          <span className="hidden @card-std:inline text-xs font-semibold text-[var(--pf-ink-sec)] shrink-0">{allCategories.length} tracked</span>
        </div>
      ) : (
        <div className="my-auto space-y-1.5 py-1 overflow-hidden flex-1 min-h-0 min-w-0">
          {filteredCategories.slice(0, isH4 ? 6 : isH3 ? 4 : 2).map((cat) => (
            <div key={cat.id} className="space-y-1 min-w-0">
              <div className="flex justify-between items-center gap-2 text-xs min-w-0">
                <span className="text-[var(--pf-ink)] font-medium flex items-center gap-1.5 min-w-0 truncate">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className={clsx("shrink-0 tabular-nums whitespace-nowrap text-[11px]", cat.overPaced ? "text-[var(--pf-neg-ink)] font-semibold" : "text-[var(--pf-ink-muted)]")}>
                  ${Math.round(cat.spent).toLocaleString()} / ${cat.cap.toLocaleString()}
                </span>
              </div>
              <CardProgressBar
                pct={Math.min(100, cat.pacing)}
                color={cat.pacing > 100 ? 'var(--pf-neg)' : cat.pacing > daysPct ? 'var(--pf-ochre)' : cat.color}
                size="micro"
                ariaLabel={`${cat.name} budget pacing`}
              />
            </div>
          ))}
        </div>
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 min-w-0">
          <span className="truncate">Safe Daily Burn:</span>
          <span className="text-[var(--pf-pos-ink)] font-bold shrink-0 tabular-nums whitespace-nowrap">
            ${Math.max(0, totalRemaining / Math.max(1, daysInMonth - dayOfMonth)).toFixed(2)}/day
          </span>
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
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  const [unitMode, setUnitMode] = useState<'percent' | 'dollar'>('percent');

  const incomeTxs = transactions.filter((t) => isTrueIncomeTransaction(t, accounts, classifications, transactions));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalInflow = incomeTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0) / incomeMonths;

  let activeCatSpend = calculateCategorySpending(transactions, 'current_month', {}, accounts, classifications);
  let spendMonths = 1;
  if (activeCatSpend.length === 0 && (transactions || []).some((t: any) => Number(t.amount) < 0)) {
    activeCatSpend = calculateCategorySpending(transactions, 'all', {}, accounts, classifications);
    const eligibleSpendTxs = transactions.filter(
      (t) => Number(t.amount) < 0 && isEligibleSpendTransaction(t, accounts, classifications)
    );
    spendMonths = Math.max(
      1,
      new Set(eligibleSpendTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size
    );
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

  const [needsPct, wantsPct, savePct] =
    denom > 0
      ? roundPercentagesTo100([needsExact, wantsExact, saveExact])
      : isSimpleFinConnected
        ? [0, 0, 0]
        : [49, 24, 27];

  const metrics = [
    { label: 'Needs', targetPct: 50, actualPct: needsPct, actualAmt: needsAmt, color: 'var(--pf-accent-ink)' },
    { label: 'Wants', targetPct: 30, actualPct: wantsPct, actualAmt: wantsAmt, color: 'var(--pf-ochre-ink)' },
    { label: 'Savings', targetPct: 20, actualPct: savePct, actualAmt: saveAmt, color: 'var(--pf-pos-ink)' },
  ];

  const ruleBadge =
    savePct >= 20
      ? { label: 'Grade: A', cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' }
      : savePct >= 10
        ? { label: 'Balanced', cls: 'bg-blue-500/10 text-blue-400 border-blue-500/30' }
        : savePct > 0
          ? { label: 'Tight', cls: 'bg-amber-500/10 text-amber-400 border-amber-500/30' }
          : { label: 'Overspent', cls: 'bg-rose-500/10 text-rose-400 border-rose-500/30' };

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-1.5 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <PieChart className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className={getCardHeaderTitleClass(cardHeight)}>50 / 30 / 20 Diagnostic</h2>
              <span className={clsx("hidden @card-std:inline-block text-[10px] px-1.5 py-0.5 rounded font-medium border shrink-0 whitespace-nowrap", ruleBadge.cls)}>
                {ruleBadge.label}
              </span>
            </div>
            {!isH1 && (
              <p className={clsx("text-[11px] truncate tabular-nums", THEME.textSecondary)}>
                Net Income: ${Math.round(income).toLocaleString()}
              </p>
            )}
          </div>
        </div>

        {!isH1 && (
          <SegmentedPillControl
            options={[
              { id: 'percent' as const, label: '%' },
              { id: 'dollar' as const, label: '$' },
            ]}
            value={unitMode}
            onChange={setUnitMode}
            tone="blue"
            ariaLabel="50/30/20 display unit"
          />
        )}
      </div>

      {isH1 ? (
        <div className="my-auto space-y-1 min-w-0">
          <CardSegmentedBar
            size="micro"
            items={[
              { id: 'needs', pct: needsPct, color: '#5C9CE6' },
              { id: 'wants', pct: wantsPct, color: '#C88B6E' },
              { id: 'save', pct: savePct, color: '#64B88E' },
            ]}
            ariaLabel="50/30/20 budget split"
          />
          <div className="flex justify-between gap-1 text-[10px] tabular-nums min-w-0">
            <span className="text-[var(--pf-accent-ink)] truncate">Needs {needsPct}%</span>
            <span className="text-[var(--pf-ochre-ink)] truncate">Wants {wantsPct}%</span>
            <span className="text-[var(--pf-pos-ink)] truncate">Save {savePct}%</span>
          </div>
        </div>
      ) : (() => {
        const budgetColors = ['#5C9CE6', '#C88B6E', '#64B88E'];
        const budgetItems: CategoryBreakdownItem[] = metrics
          .map((m, idx) => ({
            id: m.label.toLowerCase(),
            label: m.label,
            value: unitMode === 'percent' ? m.actualPct : m.actualAmt,
            color: budgetColors[idx] || '#5C9CE6',
            formattedValue: unitMode === 'percent' ? `${m.actualPct}%` : `$${m.actualAmt.toLocaleString()}`,
            subLabel: `Tgt ${m.targetPct}%`,
          }))
          .filter((item) => item.value > 0);

        if (budgetItems.length === 0) {
          return (
            <CardMetricStrip
              className="my-auto"
              columns={3}
              compact={isH2}
              items={metrics.map((m) => ({
                label: m.label,
                value: unitMode === 'percent' ? `${m.actualPct}%` : `$${m.actualAmt.toLocaleString()}`,
                valueClassName: 'text-[var(--pf-ink)]',
                subLabel: `Tgt ${m.targetPct}%`,
              }))}
            />
          );
        }

        return (
          <CardCategoryBreakdown
            items={budgetItems}
            height={cardHeight}
            width={cardWidth}
            density={layoutDensity}
            minPieHeight={2}
            centerLabel="50 / 30 / 20"
            centerSublabel={unitMode === 'percent' ? 'Income Split' : 'Monthly Flow'}
            formatValue={(v) => (unitMode === 'percent' ? `${Math.round(v)}%` : `$${Math.round(v).toLocaleString()}`)}
            className={cardHeight >= 3 && budgetItems.length > 1 ? "mt-1" : "my-auto"}
          />
        );
      })()}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 min-w-0">
          <span className="flex items-center gap-1 text-[var(--pf-pos-ink)] font-medium truncate">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Savings: {savePct}% of income
          </span>
          <span className="text-[var(--pf-ink-muted)] hidden @card-std:block shrink-0 whitespace-nowrap">Verified via transactions</span>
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
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const { microTxs, microMonths, totalMicro, monthlyAvgCount, avgTx } = useMemo(() => {
    const sanitized = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
    const internalIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);
    const filtered = sanitized.filter((t) => {
      const txId = t?.id || t?.transaction_id;
      if (t?._isInternalTransfer || (txId && internalIds.has(String(txId)))) return false;
      const amt = Number(t?.amount) || 0;
      return (
        amt < 0 &&
        Math.abs(amt) <= 30 &&
        isEligibleSpendTransaction(t, accounts, classifications, {}, sanitized)
      );
    });
    const months = Math.max(
      1,
      new Set(filtered.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size
    );
    const rawSum = filtered.reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);
    return {
      microTxs: filtered,
      microMonths: months,
      totalMicro: rawSum / months,
      monthlyAvgCount: Math.round(filtered.length / months),
      avgTx: filtered.length > 0 ? rawSum / filtered.length : 0,
    };
  }, [transactions, accounts, classifications]);

  const displayTotal = isSimpleFinConnected ? totalMicro : 442.80;
  const displayMonthlyCount = isSimpleFinConnected ? monthlyAvgCount : 37;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-1.5 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <ShieldAlert className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className={getCardHeaderTitleClass(cardHeight)}>Micro-Transaction Radar</h2>
              <span className="hidden @card-std:inline-block text-[10px] px-1.5 py-0.5 rounded font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] whitespace-nowrap shrink-0">
                &lt;$30
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Band 2: Canonical Hero Monthly Average */}
      {!isH1 && (
        <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0 mb-1")}>
          <div className="inline-flex items-baseline min-w-0">
            <CurrencyDisplay
              value={displayTotal}
              animate
              className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-[var(--pf-ink)]")}
            />
            <span className="text-[11px] text-[var(--pf-ink-muted)] ml-1 shrink-0">/mo</span>
          </div>
          <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate">
            ~{displayMonthlyCount}/mo · ${avgTx > 0 ? avgTx.toFixed(2) : '0.00'}/swipe
          </span>
        </div>
      )}

      {isH1 && (
        <div className="my-auto flex items-center justify-between gap-2 text-[11px] @card-std:text-xs min-w-0">
          <span className="text-[var(--pf-ink-muted)] truncate">
            Avg: <strong className="text-[var(--pf-ink)]">${displayTotal.toFixed(0)}/mo</strong>
          </span>
          <span className="text-[var(--pf-ink-sec)] font-medium shrink-0 whitespace-nowrap">~{displayMonthlyCount}/mo</span>
        </div>
      )}

      {isH2 && (
        <div className="@card-std:my-auto space-y-1.5 py-1 text-xs overflow-hidden min-w-0">
          {isSimpleFinConnected && microTxs.length === 0 ? (
            <div className="text-[var(--pf-ink-muted)] italic">No micro-transactions under $30 detected.</div>
          ) : (
            (isSimpleFinConnected ? microTxs.slice(0, 3) : [
              { description: 'Specialty Coffee & Snacks', amount: -152.40 },
              { description: 'Food Delivery Fees', amount: -94.50 },
              { description: 'Quick Parking & City Meters', amount: -118.00 },
            ]).map((t, idx) => (
              <div key={idx} className="flex justify-between items-center gap-2 min-w-0">
                <span className="text-[var(--pf-ink-sec)] truncate min-w-0">{cleanTransactionName(t.description)}</span>
                <span className="text-[var(--pf-ink)] font-semibold shrink-0 tabular-nums">-${Math.abs(Number(t.amount)).toFixed(2)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="@card-std:my-auto space-y-1.5 py-1 text-xs overflow-hidden flex-1 min-h-0 min-w-0">
          {isSimpleFinConnected && microTxs.length === 0 ? (
            <div className="p-3 rounded-xl bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)]">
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
              <div key={idx} className="p-2 rounded-xl bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex justify-between items-center gap-2 min-w-0">
                <span className="text-[var(--pf-ink)] font-medium truncate min-w-0">{cleanTransactionName(t.description)}</span>
                <span className="text-[var(--pf-neg-ink)] font-bold shrink-0 tabular-nums">-${Math.abs(Number(t.amount)).toFixed(2)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 min-w-0">
          <span className="truncate">Annual Pace: <strong className="text-[var(--pf-neg-ink)] font-semibold">${Math.round(displayTotal * 12).toLocaleString()}/yr</strong></span>
          <span className="text-[var(--pf-ink-sec)] font-medium shrink-0">{microMonths}m avg</span>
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
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const cashAccounts = accounts.filter((a) => getAccountCategory(a, classifications) === 'cash');
  const explicitSavings = cashAccounts.filter(
    (a) =>
      (a.type || '').toLowerCase().includes('sav') ||
      (a.name || '').toLowerCase().includes('sav') ||
      (a.name || '').toLowerCase().includes('hysa')
  );
  const savingsAccounts = explicitSavings.length > 0 ? explicitSavings : cashAccounts;
  const totalSavings = savingsAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const displaySaved = isSimpleFinConnected ? totalSavings : 5650;
  // Fixed reachable milestone tiers ($10k default sinking target, stepping in clean milestones) so 100% funded is achievable
  const DEFAULT_SINKING_TARGET = 10_000;
  const targetTotal =
    displaySaved <= DEFAULT_SINKING_TARGET
      ? DEFAULT_SINKING_TARGET
      : Math.ceil(displaySaved / 10_000) * 10_000;
  const fundedPct = targetTotal > 0 ? Math.min(100, (displaySaved / targetTotal) * 100) : 0;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <PiggyBank className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className={getCardHeaderTitleClass(cardHeight)}>Sinking Funds Planner</h2>
              <span className="hidden @card-std:inline-block text-[10px] px-1.5 py-0.5 rounded font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] whitespace-nowrap shrink-0">
                {savingsAccounts.length} {savingsAccounts.length === 1 ? 'Envelope' : 'Envelopes'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Band 2: Canonical Hero Cushion */}
      {!isH1 && (
        <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0")}>
          <CurrencyDisplay
            value={displaySaved}
            showCents={false}
            animate
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-[var(--pf-ink)]")}
          />
          <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate">
            Target ${targetTotal.toLocaleString()} ({fundedPct.toFixed(0)}%)
          </span>
        </div>
      )}

      <div className={clsx("@card-std:my-auto min-w-0", isH1 ? "space-y-1 py-0.5" : "space-y-2 py-2")}>
        <CardProgressBar
          pct={fundedPct}
          color="var(--pf-pos)"
          size={isH1 ? 'micro' : 'standard'}
          ariaLabel="Sinking fund progress"
        />
        <div className="flex justify-between gap-2 text-[10px] @card-std:text-[11px] text-[var(--pf-ink-muted)] min-w-0 tabular-nums">
          <span className="truncate">${Math.round(displaySaved).toLocaleString()} saved</span>
          <span className="shrink-0 whitespace-nowrap">
            {displaySaved >= targetTotal
              ? 'Target funded'
              : `$${Math.round(targetTotal - displaySaved).toLocaleString()} to go`}
          </span>
        </div>
      </div>

      {!isH1 && (
        <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 min-w-0">
          <span className="truncate">Prevents surprise credit card spikes</span>
          <span className="text-[var(--pf-pos-ink)] font-semibold shrink-0">{fundedPct.toFixed(0)}% ready</span>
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
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const { weekdayDaily, weekendDaily, multiplierNum } = useMemo(() => {
    if (!isSimpleFinConnected) {
      return { weekdayDaily: 42.5, weekendDaily: 168.2, multiplierNum: 168.2 / 42.5 };
    }
    const sanitized = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
    const internalIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);

    let weekdaySum = 0;
    let weekendSum = 0;
    let minMs = Infinity;
    let maxMs = -Infinity;

    sanitized.forEach((t) => {
      const txId = t?.id || t?.transaction_id;
      if (t?._isInternalTransfer || (txId && internalIds.has(String(txId)))) return;
      if (Number(t?.amount) >= 0) return;
      if (!isEligibleSpendTransaction(t, accounts, classifications, {}, sanitized)) return;
      if (!t?.date) return;
      const dStr = String(t.date).slice(0, 10);
      const d = new Date(`${dStr}T12:00:00`);
      if (Number.isNaN(d.getTime())) return;
      const ms = d.getTime();
      if (ms < minMs) minMs = ms;
      if (ms > maxMs) maxMs = ms;
      const day = d.getDay(); // 0 = Sun, 5 = Fri, 6 = Sat
      const amt = Math.abs(Number(t.amount) || 0);
      if (day === 0 || day === 5 || day === 6) {
        weekendSum += amt;
      } else {
        weekdaySum += amt;
      }
    });

    if (!Number.isFinite(minMs) || !Number.isFinite(maxMs)) {
      return { weekdayDaily: 0, weekendDaily: 0, multiplierNum: 1.0 };
    }

    // Count ALL calendar weekday & weekend days in the observed date range (including zero-spend days)
    let calendarWeekdays = 0;
    let calendarWeekends = 0;
    const cursor = new Date(minMs);
    const end = new Date(maxMs);
    while (cursor <= end) {
      const day = cursor.getDay();
      if (day === 0 || day === 5 || day === 6) calendarWeekends += 1;
      else calendarWeekdays += 1;
      cursor.setDate(cursor.getDate() + 1);
    }

    const wkdayAvg = calendarWeekdays > 0 ? weekdaySum / calendarWeekdays : 0;
    const wkendAvg = calendarWeekends > 0 ? weekendSum / calendarWeekends : 0;
    const mult = wkdayAvg > 0 ? wkendAvg / wkdayAvg : wkendAvg > 0 ? 1.0 : 0;
    return { weekdayDaily: wkdayAvg, weekendDaily: wkendAvg, multiplierNum: mult };
  }, [transactions, accounts, classifications, isSimpleFinConnected]);

  const multiplier = multiplierNum.toFixed(1);
  const paceLabel =
    multiplierNum >= 1.15
      ? `${multiplier}x Surge`
      : multiplierNum <= 0.85 && multiplierNum > 0
        ? `${multiplier}x Calm`
        : 'Balanced';

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <CalendarClock className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className={getCardHeaderTitleClass(cardHeight)}>Weekend Velocity</h2>
              <span className="hidden @card-std:inline-block text-[10px] px-1.5 py-0.5 rounded font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] whitespace-nowrap shrink-0">
                {paceLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      {!isH1 && (
        <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0")}>
          <span className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none tabular-nums text-[var(--pf-ink)]")}>
            {multiplier}x
          </span>
          <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate">
            Wkday ${weekdayDaily.toFixed(0)}/d vs Wkend ${weekendDaily.toFixed(0)}/d
          </span>
        </div>
      )}

      {isH1 ? (
        <div className="flex items-center justify-between gap-2 text-[11px] @card-std:text-xs my-auto tabular-nums min-w-0">
          <span className="text-[var(--pf-ink-muted)] truncate">Mon–Thu: <strong className="text-[var(--pf-ink)]">${weekdayDaily.toFixed(0)}/d</strong></span>
          <span className="text-[var(--pf-ink-muted)] shrink-0 whitespace-nowrap">Fri–Sun: <strong className="text-[var(--pf-ochre-ink)]">${weekendDaily.toFixed(0)}/d</strong></span>
        </div>
      ) : (
        <CardMetricStrip
          className="my-auto"
          columns={2}
          items={[
            {
              label: 'Mon–Thu Avg',
              value: `$${weekdayDaily.toFixed(2)}/d`,
              valueClassName: 'text-[var(--pf-accent-ink)]',
              subLabel: 'Routine',
            },
            {
              label: 'Fri–Sun Avg',
              value: `$${weekendDaily.toFixed(2)}/d`,
              valueClassName: 'text-[var(--pf-ochre-ink)]',
              subLabel: `${multiplier}x vs wkday`,
              subLabelClassName: clsx(
                'font-medium',
                multiplierNum >= 1.25
                  ? 'text-[var(--pf-neg-ink)]'
                  : multiplierNum <= 0.9
                    ? 'text-[var(--pf-pos-ink)]'
                    : 'text-[var(--pf-ink-sec)]'
              ),
            },
          ]}
        />
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 min-w-0">
          <span className="truncate">Calendar-day avg (incl. $0 days)</span>
          <span className="text-[var(--pf-ink-sec)] font-medium shrink-0 truncate">
            {multiplierNum >= 1.25 ? 'Weekend-heavy' : multiplierNum <= 0.85 ? 'Weekday-heavy' : 'Steady pace'}
          </span>
        </div>
      )}
    </div>
  );
};
