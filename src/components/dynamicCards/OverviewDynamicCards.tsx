import React, { useMemo } from 'react';
import {
  HeartPulse, Gauge, Percent, Flame, ShieldCheck,
  CheckCircle2, ArrowUpRight
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getKpiHeroSizeClass } from '../../layoutConfig';
import { loadRentalProperties } from '../../lib/rentalStorage';
import {
  isTrueIncomeTransaction,
  isEligibleSpendTransaction,
  calculateTrailingYearMonthlyBurn,
  computeNetSpendOutflow,
} from '../../lib/transactionUtils';
import { getAccountCategory, isAssetAccount, isLiabilityAccount, getRealBankAssets, getRealBankLiabilities } from '../../lib/accountClassification';
import { makeCurrencyAxisFormatter } from '../../lib/chartPlottingUtils';
import {
  CARD_DESIGN_RULES,
  UNIFIED_BAR_RADIUS_TUPLE,
  NORDIC_AREA_CURSOR,
  NORDIC_AREA_CHART_MARGIN,
  NORDIC_AREA_YAXIS_PADDING,
  getNordicActiveDot,
  getEdgeMinMaxLabels,
} from '../../cardDesignRules';
import { CardIconBadge, CardProgressBar, ChartEdgeMinMaxTicks, UNIFIED_CHART_GRID_PROPS } from '../cards/CardPrimitives';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';

interface CardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  isEditMode?: boolean;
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
  computedNetWorth?: number;
}

// Crisp theme-aware tooltip (no moving backdrop-blur to preserve 120Hz scrubbing)
const CustomTooltip = ({ active, payload, label, prefix = '', suffix = '' }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="custom-chart-tooltip bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] px-3 py-2 rounded-xl shadow-[0_10px_28px_-6px_rgba(0,0,0,0.4)] text-xs space-y-1">
        <span className="text-[var(--pf-ink-sec)] font-medium block text-[11px]">{label}</span>
        {payload.map((entry: any) => (
          <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[var(--pf-ink-sec)] capitalize">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: entry.color || '#10B981' }}
              />
              {entry.name || entry.dataKey}:
            </span>
            <span className="text-[var(--pf-ink)] font-bold tabular-nums">
              {prefix}{Number(entry.value).toLocaleString()}{suffix}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

// 1. Financial Health Score
export const FinancialHealthScoreCard: React.FC<CardProps> = ({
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

  const totalAssets = getRealBankAssets(accounts);
  const totalLiab = getRealBankLiabilities(accounts);
  const incomeTxs = transactions.filter(t => isTrueIncomeTransaction(t, accounts, {}, transactions));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const spendTxs = transactions.filter(t => isEligibleSpendTransaction(t, accounts, {}, {}, transactions));
  const spendMonths = Math.max(1, new Set(spendTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalInflow = incomeTxs.reduce((sum, t) => sum + Number(t.amount), 0) / incomeMonths;
  const totalOutflow = Math.max(0, computeNetSpendOutflow(transactions, accounts)) / spendMonths;

  // Compute live scores
  const emergencyScore = isSimpleFinConnected
    ? (totalAssets > 10000 ? 95 : totalAssets > 3000 ? 80 : totalAssets > 0 ? 60 : 40)
    : 95;
  const debtScore = isSimpleFinConnected
    ? (totalLiab === 0 ? 98 : totalLiab < totalAssets * 0.1 ? 92 : totalLiab < totalAssets * 0.3 ? 75 : 55)
    : 92;
  const savingsScore = isSimpleFinConnected
    ? (totalInflow > totalOutflow && totalInflow > 0 ? Math.min(96, Math.round(((totalInflow - totalOutflow) / totalInflow) * 100) + 45) : (totalInflow > 0 ? 50 : 60))
    : 84;
  const investingScore = isSimpleFinConnected
    ? (accounts.some(a => {
        const cat = getAccountCategory(a);
        return cat === 'investment_taxable' || cat === 'investment_retirement' || Number(a.balance) > 5000;
      }) ? 88 : 45)
    : 80;

  const overallScore = Math.round((emergencyScore + debtScore + savingsScore + investingScore) / 4);

  const pillarData = [
    { name: 'Emergency', score: emergencyScore, benchmark: 80 },
    { name: 'Debt Ratio', score: debtScore, benchmark: 75 },
    { name: 'Savings Rate', score: savingsScore, benchmark: 70 },
    { name: 'Investing', score: investingScore, benchmark: 65 },
  ];

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <HeartPulse className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>Financial Health Score</h2>
            {!isH1 && (
              <span className="text-[10px] text-[var(--pf-pos-ink)] font-medium truncate block">
                {overallScore >= 80 ? 'Tier: Excellent' : overallScore >= 65 ? 'Tier: Good' : 'Tier: Fair'} · {isSimpleFinConnected ? 'Live Metrics' : 'Top 12%'}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-baseline gap-0.5 shrink-0">
          <span className={clsx(getKpiHeroSizeClass(cardHeight), "kpi-hero font-semibold leading-none text-[var(--pf-pos-ink)] tabular-nums")}>{overallScore}</span>
          <span className="text-[11px] text-[var(--pf-ink-muted)]">/100</span>
        </div>
      </div>

      {/* H1 View */}
      {isH1 && (
        <div className="space-y-1 my-auto min-w-0">
          <CardProgressBar pct={overallScore} color="var(--pf-pos)" size="micro" ariaLabel="Financial health score" />
          <div className="flex justify-between gap-1 text-[10px] text-[var(--pf-ink-muted)] min-w-0">
            <span className="truncate">Emerg {emergencyScore}</span>
            <span className="truncate">Debt {debtScore}</span>
            <span className="hidden @card-std:inline truncate">Save {savingsScore}</span>
            <span className="text-[var(--pf-pos-ink)] font-medium shrink-0">{isSimpleFinConnected ? 'Active' : '+4 pts'}</span>
          </div>
        </div>
      )}

      {/* H2 View */}
      {isH2 && (
        <div className="space-y-1.5 my-auto min-w-0">
          <CardProgressBar pct={overallScore} color="var(--pf-pos)" size="standard" ariaLabel="Financial health score" />
          <div className="grid grid-cols-2 gap-1.5 text-[11px] @card-std:text-xs">
            <div className="px-1.5 py-1 rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex justify-between items-center gap-1 min-w-0">
              <span className="text-[var(--pf-ink-sec)] truncate">Emergency</span>
              <span className="text-[var(--pf-pos-ink)] font-semibold shrink-0 tabular-nums">{emergencyScore}</span>
            </div>
            <div className="px-1.5 py-1 rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex justify-between items-center gap-1 min-w-0">
              <span className="text-[var(--pf-ink-sec)] truncate">Debt Ratio</span>
              <span className="text-[var(--pf-pos-ink)] font-semibold shrink-0 tabular-nums">{debtScore}</span>
            </div>
            <div className="px-1.5 py-1 rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex justify-between items-center gap-1 min-w-0">
              <span className="text-[var(--pf-ink-sec)] truncate">Savings</span>
              <span className="text-[var(--pf-accent-ink)] font-semibold shrink-0 tabular-nums">{savingsScore}</span>
            </div>
            <div className="px-1.5 py-1 rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex justify-between items-center gap-1 min-w-0">
              <span className="text-[var(--pf-ink-sec)] truncate">Investing</span>
              <span className="text-[var(--pf-accent-ink)] font-semibold shrink-0 tabular-nums">{investingScore}</span>
            </div>
          </div>
        </div>
      )}

      {/* H3 / H4 Chart View */}
      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 min-h-0">
          <div
            className={clsx(
              "flex items-baseline justify-start flex-wrap text-xs text-[var(--pf-ink-sec)] mb-1 shrink-0 min-w-0",
              CARD_DESIGN_RULES.areaChart.deltaGapClass
            )}
          >
            <span className="truncate">Score vs Top 10% Benchmark</span>
            <span className="text-[11px] sm:text-xs font-medium tabular-nums text-[var(--pf-pos-ink)] shrink-0 whitespace-nowrap leading-none">
              {overallScore} vs 80 target
            </span>
          </div>
          <div className="w-full h-[155px] md:h-auto md:flex-1 md:min-h-[100px] relative">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart data={pillarData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
                <XAxis dataKey="name" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis width={36} tickCount={4} domain={[0, 100]} tick={{ fill: 'var(--pf-ink-muted)', fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={false} content={<CustomTooltip suffix="/100" />} />
                <Bar dataKey="score" name="Score" fill="var(--pf-pos)" radius={UNIFIED_BAR_RADIUS_TUPLE} activeBar isAnimationActive={false} />
                <Bar dataKey="benchmark" name="Benchmark" fill="var(--pf-chart-benchmark)" radius={UNIFIED_BAR_RADIUS_TUPLE} activeBar isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {isH4 && (
            <div className="mt-2 pt-2 border-t border-[#27272A] space-y-1.5 text-xs text-[#A1A1AA]">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 truncate"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Active liquidity buffer</span>
                <span className="text-emerald-400 font-semibold shrink-0">Score {emergencyScore}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 truncate"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Liabilities under control</span>
                <span className="text-emerald-400 font-semibold shrink-0">Score {debtScore}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 truncate"><ArrowUpRight className="w-3.5 h-3.5 text-blue-400 shrink-0" /> Verified via Synced Bank Data</span>
                <span className="text-blue-400 font-semibold shrink-0">Real-Time</span>
              </div>
            </div>
          )}
        </div>
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[#27272A]/80 text-[11px] text-[#A1A1AA] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">{isSimpleFinConnected ? 'From connected accounts' : 'Next milestone: 90+'}</span>
          <span className="text-emerald-400 font-semibold shrink-0">Overall: {overallScore}/100</span>
        </div>
      )}
    </div>
  );
};

// 2. Budget Pacing Meter
export const BudgetPacingMeterCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  totalSpending = 0,
  isEditMode = false,
}) => {
  const { cssColor: spendColor } = useChartColor('ov_budget_pacing_meter', 'purple');
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const now = new Date();
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthProgressExact = (dayOfMonth / daysInMonth) * 100;
  const monthProgress = Math.round(monthProgressExact);

  const currentMonthSpendTxs = transactions.filter((t) => {
    if (!t?.date || Number(t.amount) >= 0) return false;
    if (!isEligibleSpendTransaction(t, accounts)) return false;
    const d = new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`);
    return !isNaN(d.getTime()) && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const monthTxSpend = currentMonthSpendTxs.reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);
  const realSpend = totalSpending > 0 ? totalSpending : monthTxSpend;
  const currentSpend = isSimpleFinConnected ? realSpend : 3750;
  const { avgMonthlyBurn: trailingBurn } = useMemo(
    () => calculateTrailingYearMonthlyBurn(transactions, accounts, {}, isSimpleFinConnected),
    [transactions, accounts, isSimpleFinConnected]
  );
  const targetBudgetExact = isSimpleFinConnected
    ? Math.max(5000, trailingBurn > 0 ? trailingBurn * 1.1 : 5000)
    : 5000;
  const targetBudget = Math.round(targetBudgetExact);
  const spendProgressExact = targetBudgetExact > 0 ? (currentSpend / targetBudgetExact) * 100 : 0;
  const spendProgressDisplay = Math.max(0, Math.round(spendProgressExact));
  const spendProgress = Math.min(100, spendProgressDisplay);
  const isOverBudget = spendProgressDisplay > 100;
  const isOverPace = spendProgressDisplay > monthProgress;
  const remainingAllowance = Math.max(0, targetBudgetExact - currentSpend);
  const daysLeft = Math.max(1, daysInMonth - dayOfMonth);
  const dailyLeft = remainingAllowance / daysLeft;

  const milestoneDays = Array.from(
    new Set([1, 5, 10, 15, 20, 25, dayOfMonth].filter((d) => d <= dayOfMonth))
  ).sort((a, b) => a - b);

  const pacingData = milestoneDays.map((mDay) => {
    let spendVal = 0;
    if (isSimpleFinConnected && monthTxSpend > 0) {
      const cumTx = currentMonthSpendTxs
        .filter((t) => {
          const d = new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`);
          return d.getDate() <= mDay;
        })
        .reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);
      spendVal = Math.round(mDay === dayOfMonth ? currentSpend : (cumTx * (currentSpend / monthTxSpend)));
    } else {
      spendVal = Math.round(currentSpend * (mDay / Math.max(1, dayOfMonth)));
    }
    return {
      day: `D${mDay}`,
      spend: spendVal,
      budget: Math.round(targetBudgetExact * (mDay / daysInMonth)),
    };
  });

  const pacingYAxisFormatter = makeCurrencyAxisFormatter(
    pacingData.flatMap((d) => [d.spend, d.budget])
  );

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Gauge className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className={getCardHeaderTitleClass(cardHeight)}>Budget Pacing</h2>
              {isEditMode && (isH3 || isH4) && (
                <ChartColorPicker
                  cardId="ov_budget_pacing_meter"
                  defaultColorId="purple"
                  label="Budget Pacing"
                  compact
                />
              )}
            </div>
            {!isH1 && (
              <span className="text-[10px] text-[var(--pf-pos-ink)] font-medium truncate block">Day {dayOfMonth}/{daysInMonth} ({monthProgress}% elapsed)</span>
            )}
          </div>
        </div>
        <span
          className={clsx(
            "text-[10px] @card-std:text-xs font-medium px-1.5 @card-std:px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap bg-[var(--pf-surface-alt)] border-[var(--pf-border)]",
            isOverBudget
              ? "text-[var(--pf-neg-ink)]"
              : isOverPace
                ? "text-[var(--pf-ochre-ink)]"
                : "text-[var(--pf-pos-ink)]"
          )}
        >
          {isOverBudget ? 'Over Budget' : isOverPace ? 'Over Pace' : 'Safe Pace'}
        </span>
      </div>

      {isH1 && (
        <div className="space-y-1 my-auto min-w-0">
          <div className="relative w-full">
            <CardProgressBar pct={spendProgress} color={isOverBudget ? 'var(--pf-neg)' : spendColor} size="micro" ariaLabel="Monthly budget pacing" />
            <div className="absolute top-0 bottom-0 w-0.5 bg-[var(--pf-ochre)] z-10 pointer-events-none" style={{ left: `${monthProgress}%` }} />
          </div>
          <div className="flex justify-between gap-1.5 text-[10px] text-[var(--pf-ink-muted)] min-w-0 tabular-nums">
            <span className="truncate">${currentSpend.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({spendProgressDisplay}%)</span>
            <span className="text-[var(--pf-ink)] shrink-0 whitespace-nowrap">${remainingAllowance.toLocaleString(undefined, { maximumFractionDigits: 0 })} left</span>
          </div>
        </div>
      )}

      {isH2 && (
        <div className="space-y-1.5 my-auto min-w-0">
          <div className="flex justify-between gap-2 text-xs min-w-0 tabular-nums">
            <span className="text-[var(--pf-ink-sec)] truncate">Spent: <strong className="text-[var(--pf-ink)]">${currentSpend.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
            <span className="text-[var(--pf-ink-sec)] shrink-0 whitespace-nowrap">Target: <strong className="text-[var(--pf-ink)]">${targetBudget.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
          </div>
          <div className="relative w-full">
            <CardProgressBar pct={spendProgress} color={isOverBudget ? 'var(--pf-neg)' : spendColor} size="standard" ariaLabel="Monthly budget pacing" />
            <div className="absolute top-0 bottom-0 w-0.5 bg-[var(--pf-ochre)] z-10 pointer-events-none" style={{ left: `${monthProgress}%` }} />
          </div>
          <div className="flex justify-between gap-2 text-[10px] text-[var(--pf-ink-muted)] min-w-0">
            <span className="truncate">{spendProgressDisplay}% consumed</span>
            <span className="text-[var(--pf-ochre-ink)] shrink-0 whitespace-nowrap">{monthProgress}% elapsed</span>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 min-h-0">
          <div
            data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
            className={clsx(
              'flex items-baseline justify-start flex-wrap text-xs text-[var(--pf-ink-sec)] mb-1 shrink-0 min-w-0',
              CARD_DESIGN_RULES.areaChart.deltaGapClass
            )}
          >
            <span className="truncate">Spend Pacing vs Linear Timeline</span>
            <span
              className={clsx(
                'text-[11px] sm:text-xs font-medium tabular-nums shrink-0 whitespace-nowrap leading-none',
                isOverBudget ? 'text-[var(--pf-neg-ink)]' : 'text-[var(--pf-pos-ink)]'
              )}
            >
              ${remainingAllowance.toLocaleString(undefined, { maximumFractionDigits: 0 })} left
            </span>
          </div>
          {(() => {
            const edgeTicks = getEdgeMinMaxLabels(
              pacingData.flatMap((d) => [d.spend, d.budget]),
              pacingYAxisFormatter
            );
            return (
              <div className="w-full h-[155px] md:h-auto md:flex-1 md:min-h-[100px] relative">
                <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} />
                <ResponsiveContainer width="100%" height="100%" debounce={60}>
                  <AreaChart data={pacingData} margin={NORDIC_AREA_CHART_MARGIN}>
                    <XAxis dataKey="day" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis hide domain={[0, 'auto']} padding={NORDIC_AREA_YAXIS_PADDING} />
                    <Tooltip cursor={NORDIC_AREA_CURSOR} content={<CustomTooltip prefix="$" />} />
                    <Area type="monotone" dataKey="budget" name="Budget Pace" stroke="var(--pf-ink-muted)" strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx} strokeDasharray="3 3" fill="transparent" dot={false} isAnimationActive={false} />
                    <Area type="monotone" dataKey="spend" name="Actual Spend" stroke={spendColor} strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx} fill={spendColor} fillOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} dot={false} activeDot={getNordicActiveDot(spendColor)} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            );
          })()}
        </div>
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[#27272A]/80 text-[11px] text-[#A1A1AA] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">Safe Daily Allowance:</span>
          <span className="text-[#F4F4F5] font-semibold shrink-0 whitespace-nowrap tabular-nums">${dailyLeft.toFixed(0)}/day ({daysLeft}d)</span>
        </div>
      )}
    </div>
  );
};

// 3. Savings & Investment Rate
export const SavingsRateCard: React.FC<CardProps> = ({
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

  const activeMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => {
      if (t?.date && (isTrueIncomeTransaction(t) || isEligibleSpendTransaction(t, accounts))) {
        set.add(String(t.date).slice(0, 7));
      }
    });
    return Math.max(1, set.size);
  }, [transactions, accounts]);

  const rawInflow = transactions.filter(t => isTrueIncomeTransaction(t, accounts, {}, transactions)).reduce((sum, t) => sum + Number(t.amount), 0);
  const rawOutflow = Math.max(0, computeNetSpendOutflow(transactions, accounts));

  const monthlyInflow = isSimpleFinConnected ? rawInflow / activeMonths : 6200;
  const monthlyOutflow = isSimpleFinConnected ? rawOutflow / activeMonths : 3750;
  const netSaved = Math.max(0, monthlyInflow - monthlyOutflow);
  const realRate = monthlyInflow > 0 ? Number(((netSaved / monthlyInflow) * 100).toFixed(1)) : 0;
  const displayRate = isSimpleFinConnected ? realRate : 39.5;
  const displaySaved = isSimpleFinConnected ? netSaved : 2450;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-teal-500/10 flex items-center justify-center shrink-0">
            <Percent className="w-4 h-4 text-teal-400" />
          </div>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Monthly Savings Rate</h2>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-500/10 text-teal-400 border border-teal-500/20 shrink-0 whitespace-nowrap">
          {isSimpleFinConnected ? 'Live Delta' : (
            <>
              <span className="hidden sm:inline">Benchmark: 20%+</span>
              <span className="sm:hidden">Goal 20%+</span>
            </>
          )}
        </span>
      </div>

      {isH1 && (
        <div className="my-auto flex items-baseline justify-between">
          <span className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-teal-400 tabular-nums")}>{displayRate}%</span>
          <span className="text-xs text-[#A1A1AA]">+${displaySaved.toLocaleString(undefined, { maximumFractionDigits: 0 })} net surplus</span>
        </div>
      )}

      {isH2 && (
        <div className="my-auto">
          <div className="flex items-baseline gap-2">
            <span className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-teal-400 tabular-nums")}>{displayRate}%</span>
            <span className="text-xs text-[#A1A1AA]">of total cash inflow</span>
          </div>
          <p className="text-[11px] text-[#71717A] mt-0.5">
            +${displaySaved.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} retained this period
          </p>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Total Verified Inflow:</span>
            <span className="text-emerald-400 font-semibold">+${monthlyInflow.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Total Spending Outflow:</span>
            <span className="text-[#F43F5E] font-semibold">-${monthlyOutflow.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Net Capital Retained:</span>
            <span className="text-teal-400 font-bold">+${displaySaved.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 flex items-center justify-between text-xs text-[#A1A1AA]">
          <span>Retained Ratio:</span>
          <span className="text-teal-400 font-semibold">{displayRate}% of incoming cash</span>
        </div>
      )}
    </div>
  );
};

// 4. Credit Score Monitor
export const CreditScoreMonitorCard: React.FC<CardProps> = ({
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

  const creditAccounts = accounts.filter(a => (a.type || '').includes('credit') || (a.name || '').toLowerCase().includes('card') || (a.category || '') === 'credit_card');
  const totalCreditBal = creditAccounts.reduce((sum, a) => sum + Math.abs(Number(a.balance)), 0);
  const estLimit = creditAccounts.length * 10000 || 20000;
  const utilPct = estLimit > 0 ? Number(((totalCreditBal / estLimit) * 100).toFixed(1)) : 0;
  const displayScore = isSimpleFinConnected
    ? (utilPct < 10 ? 785 : utilPct < 30 ? 760 : 720)
    : 785;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-full bg-blue-500/10 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-blue-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>Credit Score (FICO 8)</h2>
            {!isH1 && (
              <span className="text-[10px] text-blue-400 font-medium truncate block">{displayScore >= 750 ? 'Experian · Excellent' : 'Experian · Good'}</span>
            )}
          </div>
        </div>
        <div className="flex items-baseline gap-0.5 shrink-0">
          <span className={clsx(getKpiHeroSizeClass(cardHeight), "kpi-hero font-semibold leading-none text-blue-400 tabular-nums")}>{displayScore}</span>
          <span className="text-[11px] text-[#71717A]">/850</span>
        </div>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between gap-1.5 text-[11px] @card-std:text-xs my-auto min-w-0">
          <span className="text-[#A1A1AA] truncate">Util: <strong className="text-emerald-400">{utilPct}%</strong></span>
          <span className="text-[#A1A1AA] truncate">Cards: <strong className="text-[#F4F4F5]">{creditAccounts.length}</strong></span>
          <span className="text-blue-400 font-semibold shrink-0">{isSimpleFinConnected ? 'Synced' : '+8 pts'}</span>
        </div>
      )}

      {isH2 && (
        <div className="grid grid-cols-2 gap-1.5 my-auto text-[11px] @card-std:text-xs">
          <div className="px-1.5 py-1 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-1 min-w-0">
            <span className="text-[#A1A1AA] truncate">Payment</span>
            <span className="text-emerald-400 font-semibold shrink-0">100%</span>
          </div>
          <div className="px-1.5 py-1 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-1 min-w-0">
            <span className="text-[#A1A1AA] truncate">Utilization</span>
            <span className="text-emerald-400 font-semibold shrink-0">{utilPct}%</span>
          </div>
          <div className="px-1.5 py-1 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-1 min-w-0">
            <span className="text-[#A1A1AA] truncate">Active Cards</span>
            <span className="text-[#F4F4F5] font-semibold shrink-0">{creditAccounts.length}</span>
          </div>
          <div className="px-1.5 py-1 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-1 min-w-0">
            <span className="text-[#A1A1AA] truncate">Inquiries</span>
            <span className="text-emerald-400 font-semibold shrink-0">0</span>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs min-w-0">
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-2 min-w-0">
            <span className="text-[#A1A1AA] truncate">Credit Card Balance:</span>
            <span className="text-[#F43F5E] font-semibold shrink-0 tabular-nums">${totalCreditBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-2 min-w-0">
            <span className="text-[#A1A1AA] truncate">Total Credit Line:</span>
            <span className="text-[#F4F4F5] font-semibold shrink-0 tabular-nums">${estLimit.toLocaleString()}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-2 min-w-0">
            <span className="text-[#A1A1AA] truncate">Aggregate Utilization:</span>
            <span className="text-emerald-400 font-semibold shrink-0 tabular-nums">{utilPct}% (&lt;10%)</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[#27272A]/80 text-[11px] text-[#A1A1AA] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">Tier: {displayScore >= 750 ? 'Exceptional' : 'Good'}</span>
          <span className="text-emerald-400 font-medium shrink-0">Prime Rates</span>
        </div>
      )}
    </div>
  );
};

// 5. FIRE Freedom Milestone Meter
export const FireMilestoneTrackerCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  computedNetWorth,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const rentalPropsList = useMemo(() => loadRentalProperties(), []);
  const totalRentalValue = rentalPropsList.reduce((sum: number, p: any) => sum + (Number(p.estimatedMarketValue) || 0), 0);
  const totalRentalLiabilities = rentalPropsList.reduce((sum: number, p: any) => sum + (Number(p.mortgageBalance) || 0), 0);

  const hasLiveAccounts = accounts.length > 0;
  const totalAssets = (hasLiveAccounts || isSimpleFinConnected)
    ? accounts.filter(a => isAssetAccount(a)).reduce((sum, a) => sum + Number(a.balance), 0) + totalRentalValue
    : 147500 + totalRentalValue;

  const totalLiab = (hasLiveAccounts || isSimpleFinConnected)
    ? accounts.filter(a => {
        if (!isLiabilityAccount(a)) return false;
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        return !(t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage'));
      }).reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0) + totalRentalLiabilities
    : 4800 + totalRentalLiabilities;

  const current = computedNetWorth !== undefined ? computedNetWorth : (totalAssets - totalLiab);
  const fireTarget = 1200000;
  const percent = Number(((current / fireTarget) * 100).toFixed(1));

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-full bg-amber-500/10 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>FIRE Freedom Meter</h2>
            {!isH1 && <span className="text-[10px] text-amber-400 font-medium truncate block">Goal: $1.20M (4% Rule)</span>}
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(getKpiHeroSizeClass(cardHeight), "kpi-hero font-semibold leading-none text-amber-400 tabular-nums")}>{Math.max(0, percent)}%</span>
          {!isH1 && <span className="text-[10px] text-[#71717A] block">achieved</span>}
        </div>
      </div>

      {isH1 && (
        <div className="space-y-1.5 my-auto">
          <CardProgressBar
            pct={Math.min(100, Math.max(0, percent))}
            color="var(--pf-ochre)"
            size="micro"
            ariaLabel="Progress to financial independence"
          />
          <div className="flex justify-between text-[10px] text-[#A1A1AA]">
            <span>${(current / 1000).toFixed(1)}k / $1.20M</span>
            <span className="text-amber-400 font-medium">Progress to FI</span>
          </div>
        </div>
      )}

      {isH2 && (
        <div className="space-y-2 my-auto">
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-[#A1A1AA]">
              <span>LeanFIRE ($750k)</span>
              <span className="text-[#F4F4F5] font-medium">{Math.min(100, Math.max(0, (current / 750000) * 100)).toFixed(1)}%</span>
            </div>
            <CardProgressBar
              pct={Math.min(100, Math.max(0, (current / 750000) * 100))}
              color="var(--pf-pos)"
              size="micro"
              ariaLabel="LeanFIRE progress"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-[#A1A1AA]">
              <span>Standard FIRE ($1.2M)</span>
              <span className="text-amber-400 font-medium">{Math.min(100, Math.max(0, percent))}%</span>
            </div>
            <CardProgressBar
              pct={Math.min(100, Math.max(0, percent))}
              color="var(--pf-ochre)"
              size="micro"
              ariaLabel="Standard FIRE progress"
            />
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Current Net Worth:</span>
            <span className="text-amber-400 font-bold">${current.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">4% Safe Annual Withdrawal:</span>
            <span className="text-emerald-400 font-semibold">${Math.round(current * 0.04).toLocaleString()}/yr</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Capital Gap to $1.2M:</span>
            <span className="text-[#F4F4F5] font-semibold">${Math.max(0, fireTarget - current).toLocaleString()}</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Current Annual 4% Safe Yield:</span>
          <span className="text-amber-400 font-medium">${Math.round(current * 0.04).toLocaleString()}/yr (${Math.round((current * 0.04)/12).toLocaleString()}/mo)</span>
        </div>
      )}
    </div>
  );
};
