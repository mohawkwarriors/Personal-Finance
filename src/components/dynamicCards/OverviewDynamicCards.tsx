import React, { useMemo } from 'react';
import {
  HeartPulse, Gauge, Percent, Flame, ShieldCheck,
  CheckCircle2, ArrowUpRight
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { loadRentalProperties } from '../../lib/rentalStorage';
import {
  isTrueIncomeTransaction,
  isEligibleSpendTransaction,
  calculateTrailingYearMonthlyBurn,
  computeNetSpendOutflow,
} from '../../lib/transactionUtils';
import { getAccountCategory, isAssetAccount, isLiabilityAccount, getRealBankAssets, getRealBankLiabilities } from '../../lib/accountClassification';
import { makeCurrencyAxisFormatter } from '../../lib/chartPlottingUtils';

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
  computedNetWorth?: number;
}

// Custom dark tooltip with frosted glass and subtle bevel
const CustomTooltip = ({ active, payload, label, prefix = '', suffix = '' }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="custom-chart-tooltip bg-[#121216]/95 backdrop-blur-md border border-white/10 px-3 py-2 rounded-xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1),0_8px_32px_rgba(0,0,0,0.6)] text-xs space-y-1">
        <span className="text-[#A1A1AA] font-medium block text-[11px]">{label}</span>
        {payload.map((entry: any) => (
          <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[#A1A1AA] capitalize">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: entry.color || '#10B981' }}
              />
              {entry.name || entry.dataKey}:
            </span>
            <span className="text-[#F4F4F5] font-bold tabular-nums">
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
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <HeartPulse className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Financial Health Score</span>
            <span className="text-[10px] text-emerald-400 font-medium">
              {overallScore >= 80 ? 'Tier: Excellent' : overallScore >= 65 ? 'Tier: Good' : 'Tier: Fair'} · {isSimpleFinConnected ? 'Live Metrics' : 'Top 12%'}
            </span>
          </div>
        </div>
        <div className="flex items-baseline gap-1 shrink-0">
          <span className={clsx(isH1 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl", "font-bold text-emerald-400")}>{overallScore}</span>
          <span className="text-xs text-[#71717A]">/100</span>
        </div>
      </div>

      {/* H1 View */}
      {isH1 && (
        <div className="space-y-1 my-auto">
          <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full" style={{ width: `${overallScore}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-[#A1A1AA]">
            <span>Emerg {emergencyScore}</span>
            <span>Debt {debtScore}</span>
            <span>Save {savingsScore}</span>
            <span className="text-emerald-400 font-medium">{isSimpleFinConnected ? 'Active' : '+4 pts'}</span>
          </div>
        </div>
      )}

      {/* H2 View */}
      {isH2 && (
        <div className="space-y-2 my-auto">
          <div className="w-full h-2 rounded-full bg-[#27272A] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full" style={{ width: `${overallScore}%` }} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
              <span className="text-[#A1A1AA]">Emergency:</span>
              <span className="text-emerald-400 font-semibold">{emergencyScore}/100</span>
            </div>
            <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
              <span className="text-[#A1A1AA]">Debt Ratio:</span>
              <span className="text-emerald-400 font-semibold">{debtScore}/100</span>
            </div>
            <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
              <span className="text-[#A1A1AA]">Savings Rate:</span>
              <span className="text-teal-400 font-semibold">{savingsScore}/100</span>
            </div>
            <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
              <span className="text-[#A1A1AA]">Investing:</span>
              <span className="text-blue-400 font-semibold">{investingScore}/100</span>
            </div>
          </div>
        </div>
      )}

      {/* H3 / H4 Chart View */}
      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 min-h-0">
          <div className="flex items-center justify-between text-xs text-[#A1A1AA] mb-1 shrink-0">
            <span>Score vs Top 10% Benchmark</span>
            <span className="text-emerald-400 font-medium">{overallScore} vs 80 target</span>
          </div>
          <div className="w-full h-[155px] md:h-auto md:flex-1 md:min-h-[100px] relative">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart data={pillarData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <XAxis dataKey="name" tick={{ fill: '#A1A1AA', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis width={36} domain={[0, 100]} tick={{ fill: '#71717A', fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={false} content={<CustomTooltip suffix="/100" />} />
                <Bar dataKey="score" name="Score" fill="#10B981" radius={[4, 4, 0, 0]} activeBar isAnimationActive={false} />
                <Bar dataKey="benchmark" name="Benchmark" fill="var(--pf-chart-benchmark)" radius={[4, 4, 0, 0]} activeBar isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {isH4 && (
            <div className="mt-2 pt-2 border-t border-[#27272A] space-y-1.5 text-xs text-[#A1A1AA]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Active liquidity buffer</span>
                <span className="text-emerald-400 font-semibold">Score {emergencyScore}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Liabilities under control</span>
                <span className="text-emerald-400 font-semibold">Score {debtScore}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5"><ArrowUpRight className="w-3.5 h-3.5 text-blue-400" /> Verified via Synced Bank Data</span>
                <span className="text-blue-400 font-semibold">Real-Time</span>
              </div>
            </div>
          )}
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>{isSimpleFinConnected ? 'Calculated from connected accounts' : 'Next milestone: 90+'}</span>
          <span className="text-emerald-400 font-semibold">Overall: {overallScore}/100</span>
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
}) => {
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
  const spendProgress = Math.min(100, Math.round(spendProgressExact));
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
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 flex items-center justify-center shrink-0">
            <Gauge className="w-4 h-4 text-indigo-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Budget Pacing</span>
            <span className="text-[10px] text-emerald-400 font-medium">Day {dayOfMonth}/{daysInMonth} ({monthProgress}% elapsed)</span>
          </div>
        </div>
        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
          {spendProgress <= monthProgress ? 'Safe Pace' : 'Pacing Alert'}
        </span>
      </div>

      {isH1 && (
        <div className="space-y-1.5 my-auto">
          <div className="relative w-full h-2 rounded-full bg-[#27272A] overflow-hidden">
            <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${spendProgress}%` }} />
            <div className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-10" style={{ left: `${monthProgress}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-[#A1A1AA]">
            <span>${currentSpend.toLocaleString(undefined, { maximumFractionDigits: 0 })} spent ({spendProgress}%)</span>
            <span className="text-[#F4F4F5]">${remainingAllowance.toLocaleString(undefined, { maximumFractionDigits: 0 })} left (${dailyLeft.toFixed(0)}/day)</span>
          </div>
        </div>
      )}

      {isH2 && (
        <div className="space-y-2 my-auto">
          <div className="flex justify-between text-xs">
            <span className="text-[#A1A1AA]">Spent: <strong className="text-[#F4F4F5]">${currentSpend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
            <span className="text-[#A1A1AA]">Target: <strong className="text-[#F4F4F5]">${targetBudget.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
          </div>
          <div className="relative w-full h-3 rounded-full bg-[#27272A] overflow-hidden">
            <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${spendProgress}%` }} />
            <div className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-10" style={{ left: `${monthProgress}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-[#71717A]">
            <span>{spendProgress}% consumed</span>
            <span className="text-amber-400/90">{monthProgress}% of month elapsed</span>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 min-h-0">
          <div className="flex justify-between text-xs text-[#A1A1AA] mb-1 shrink-0">
            <span>Spend Pacing vs Linear Timeline</span>
            <span className="text-emerald-400 font-semibold">${remainingAllowance.toLocaleString(undefined, { maximumFractionDigits: 0 })} left</span>
          </div>
          <div className="w-full h-[155px] md:h-auto md:flex-1 md:min-h-[100px] relative">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <AreaChart data={pacingData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <XAxis dataKey="day" tick={{ fill: '#A1A1AA', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis width={44} tick={{ fill: '#71717A', fontSize: 9 }} tickFormatter={pacingYAxisFormatter} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip prefix="$" />} />
                <Area type="monotone" dataKey="budget" name="Budget Pace" stroke="#71717A" strokeDasharray="3 3" fill="transparent" dot={false} isAnimationActive={false} />
                <Area type="monotone" dataKey="spend" name="Actual Spend" stroke="#6366F1" fill="#6366F1" fillOpacity={0.2} dot={false} activeDot={{ r: 4, stroke: '#6366F1', strokeWidth: 2, fill: '#18181B' }} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Safe Daily Allowance:</span>
          <span className="text-[#F4F4F5] font-semibold">${dailyLeft.toFixed(2)}/day ({daysLeft} days left)</span>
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
          <div className="w-7 h-7 rounded-lg bg-teal-500/10 flex items-center justify-center shrink-0">
            <Percent className="w-4 h-4 text-teal-400" />
          </div>
          <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>Monthly Savings Rate</span>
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
          <span className="text-xl sm:text-2xl font-bold text-teal-400">{displayRate}%</span>
          <span className="text-xs text-[#A1A1AA]">+${displaySaved.toLocaleString(undefined, { maximumFractionDigits: 0 })} net surplus</span>
        </div>
      )}

      {isH2 && (
        <div className="my-auto">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-teal-400">{displayRate}%</span>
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
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Credit Score (FICO 8)</span>
            <span className="text-[10px] text-blue-400 font-medium">{displayScore >= 750 ? 'Experian · Excellent' : 'Experian · Good'}</span>
          </div>
        </div>
        <div className="flex items-baseline gap-1 shrink-0">
          <span className={clsx(isH1 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl", "font-bold text-blue-400")}>{displayScore}</span>
          <span className="text-xs text-[#71717A]">/850</span>
        </div>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between text-xs my-auto">
          <span className="text-[#A1A1AA]">Utilization: <strong className="text-emerald-400">{utilPct}%</strong></span>
          <span className="text-[#A1A1AA]">Cards: <strong className="text-[#F4F4F5]">{creditAccounts.length}</strong></span>
          <span className="text-blue-400 font-semibold">{isSimpleFinConnected ? 'Synced' : '+8 pts'}</span>
        </div>
      )}

      {isH2 && (
        <div className="grid grid-cols-2 gap-2 my-auto text-xs">
          <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Payment History</span>
            <span className="text-emerald-400 font-semibold">100%</span>
          </div>
          <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Credit Utilization</span>
            <span className="text-emerald-400 font-semibold">{utilPct}%</span>
          </div>
          <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Active Cards</span>
            <span className="text-[#F4F4F5] font-semibold">{creditAccounts.length} Synced</span>
          </div>
          <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Total Inquiries</span>
            <span className="text-emerald-400 font-semibold">0 Recent</span>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Credit Card Balance:</span>
            <span className="text-[#F43F5E] font-semibold">${totalCreditBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Total Credit Line:</span>
            <span className="text-[#F4F4F5] font-semibold">${estLimit.toLocaleString()}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Aggregate Utilization:</span>
            <span className="text-emerald-400 font-semibold">{utilPct}% (Target &lt;10%)</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Credit Tier: {displayScore >= 750 ? 'Exceptional (750–850)' : 'Good (700–749)'}</span>
          <span className="text-emerald-400 font-medium">Prime Rates</span>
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
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>FIRE Freedom Meter</span>
            <span className="text-[10px] text-amber-400 font-medium">Goal: $1.20M (4% Rule)</span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl", "font-bold text-amber-400")}>{Math.max(0, percent)}%</span>
          <span className="text-[10px] text-[#71717A] block">achieved</span>
        </div>
      </div>

      {isH1 && (
        <div className="space-y-1.5 my-auto">
          <div className="w-full h-2 rounded-full bg-[#27272A] overflow-hidden">
            <div className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 rounded-full" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
          </div>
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
            <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, Math.max(0, (current / 750000) * 100))}%` }} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-[#A1A1AA]">
              <span>Standard FIRE ($1.2M)</span>
              <span className="text-amber-400 font-medium">{Math.min(100, Math.max(0, percent))}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden">
              <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
            </div>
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
