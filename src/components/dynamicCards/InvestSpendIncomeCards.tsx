import React from 'react';
import {
  Target, Calendar, Scale, Receipt, Compass, ShoppingBag,
  Briefcase, Award, GitFork, CheckCircle2, ArrowUpRight
} from 'lucide-react';
import { XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { cleanTransactionName, isTrueIncomeTransaction, isEligibleSpendTransaction, resolveTransactionCategory, calculateTrailingYearMonthlyBurn } from '../../lib/transactionUtils';
import { getAccountCategory, getRealBankAssets } from '../../lib/accountClassification';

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

const CustomTooltip = ({ active, payload, label, suffix = '', prefix = '' }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="custom-chart-tooltip bg-[#18181B] border border-[#27272A] px-2.5 py-1.5 rounded-lg shadow-xl text-xs space-y-0.5">
        <span className="text-[#A1A1AA] block">{label}</span>
        {payload.map((entry: any) => (
          <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-3">
            <span className="text-[#A1A1AA] capitalize">{entry.name || entry.dataKey}:</span>
            <span className="text-[#F4F4F5] font-semibold tabular-nums">
              {prefix}{Number(entry.value).toLocaleString()}{suffix}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

// 1. Asset Allocation vs Target Model
export const AssetAllocationTargetsCard: React.FC<CardProps> = ({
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

  const totalAssets = getRealBankAssets(accounts);
  const cashAccounts = accounts.filter(a => getAccountCategory(a) === 'cash');
  const cashTotal = cashAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance)), 0);

  const investAccounts = accounts.filter(a => {
    const cat = getAccountCategory(a);
    return cat === 'investment_taxable' || cat === 'investment_retirement';
  });
  const investTotal = investAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance)), 0);

  const usEqPct = isSimpleFinConnected ? (totalAssets > 0 ? Math.round(((investTotal * 0.8) / totalAssets) * 100) : 0) : 72;
  const intlPct = isSimpleFinConnected ? (totalAssets > 0 ? Math.round(((investTotal * 0.2) / totalAssets) * 100) : 0) : 18;
  const cashPct = isSimpleFinConnected ? (totalAssets > 0 ? Math.round((cashTotal / totalAssets) * 100) : 0) : 10;

  const compareData = [
    { cat: 'US Equities', actual: usEqPct, target: 70 },
    { cat: 'Intl Equities', actual: intlPct, target: 20 },
    { cat: 'Bonds/Cash', actual: cashPct, target: 10 },
  ];

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Target className="w-4 h-4 text-emerald-400" />
          </div>
          <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>Target Asset Allocation</span>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
          {isSimpleFinConnected ? `${accounts.length} Synced Accounts` : '80/20 Balanced'}
        </span>
      </div>

      {isH1 && (
        <div className="space-y-1 my-auto">
          <div className="w-full h-2 rounded-full flex overflow-hidden bg-[#27272A]">
            <div className="bg-emerald-500 h-full" style={{ width: `${usEqPct}%` }} />
            <div className="bg-blue-500 h-full" style={{ width: `${intlPct}%` }} />
            <div className="bg-purple-500 h-full" style={{ width: `${cashPct}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-[#A1A1AA]">
            <span className="text-emerald-400">US {usEqPct}%</span>
            <span className="text-blue-400">Intl {intlPct}%</span>
            <span className="text-purple-400">Cash {cashPct}%</span>
            <span className="text-emerald-400 font-medium">Synced</span>
          </div>
        </div>
      )}

      {isH2 && (
        <div className="space-y-2 my-auto">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#A1A1AA]">US Equities</span>
              <span className="text-emerald-400 font-medium">{usEqPct}% <span className="text-[#71717A]">(Tgt: 70%)</span></span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${usEqPct}%` }} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#A1A1AA]">International Equities</span>
              <span className="text-blue-400 font-medium">{intlPct}% <span className="text-[#71717A]">(Tgt: 20%)</span></span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden">
              <div className="h-full bg-blue-500 rounded-full" style={{ width: `${intlPct}%` }} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#A1A1AA]">Cash & Liquidity</span>
              <span className="text-purple-400 font-medium">{cashPct}% <span className="text-[#71717A]">(Tgt: 10%)</span></span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden">
              <div className="h-full bg-purple-500 rounded-full" style={{ width: `${cashPct}%` }} />
            </div>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 min-h-0">
          <div className="flex items-center justify-between text-xs text-[#A1A1AA] mb-1 shrink-0">
            <span>Actual Allocation vs Target Model</span>
            <span className="text-emerald-400 font-semibold">{isSimpleFinConnected ? 'Live Holdings' : 'Tight Drift'}</span>
          </div>
          <div className="w-full h-[155px] md:h-auto md:flex-1 md:min-h-[100px] relative">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart data={compareData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <XAxis dataKey="cat" tick={{ fill: '#A1A1AA', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis width={38} tick={{ fill: '#71717A', fontSize: 9 }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                <Tooltip cursor={false} content={<CustomTooltip suffix="%" />} />
                <Bar dataKey="actual" name="Actual" fill="#10B981" radius={[4, 4, 0, 0]} activeBar isAnimationActive={false} />
                <Bar dataKey="target" name="Target" fill="var(--pf-chart-benchmark)" radius={[4, 4, 0, 0]} activeBar isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Allocation Status:</span>
          <span className="text-emerald-400 font-medium">{isSimpleFinConnected ? `$${totalAssets.toLocaleString()} tracked` : 'Aligned within ±2% drift'}</span>
        </div>
      )}
    </div>
  );
};

// 2. Dividend Income Schedule
export const DividendCalendarCard: React.FC<CardProps> = ({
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

  const divTxs = transactions.filter(t => {
    const d = (t.description || '').toLowerCase();
    const c = (t.category || '').toLowerCase();
    return Number(t.amount) > 0 && (d.includes('dividend') || d.includes('interest') || d.includes('yield') || c.includes('investment'));
  });

  const totalDiv = divTxs.reduce((sum, t) => sum + Number(t.amount), 0);
  const distinctMonths = Math.max(1, new Set(divTxs.map(t => (t.date ? String(t.date).slice(0, 7) : ''))).size);
  const monthlyAvgDiv = totalDiv / distinctMonths;
  const annualized = monthlyAvgDiv * 12;
  const displayTotal = isSimpleFinConnected ? (annualized > 0 ? `$${annualized.toFixed(2)}/yr` : '$0.00/yr') : '$1,680/yr';

  const quarterTotals: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', number> = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
  divTxs.forEach((t) => {
    if (!t.date) return;
    const d = new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`);
    if (isNaN(d.getTime())) return;
    const q = Math.floor(d.getMonth() / 3) + 1;
    const key = `Q${q}` as 'Q1' | 'Q2' | 'Q3' | 'Q4';
    quarterTotals[key] += Number(t.amount) || 0;
  });

  const divData = [
    { q: 'Q1', amount: isSimpleFinConnected ? Math.round(quarterTotals.Q1) : 385 },
    { q: 'Q2', amount: isSimpleFinConnected ? Math.round(quarterTotals.Q2) : 410 },
    { q: 'Q3', amount: isSimpleFinConnected ? Math.round(quarterTotals.Q3) : 425 },
    { q: 'Q4', amount: isSimpleFinConnected ? Math.round(quarterTotals.Q4) : 460 },
  ];

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Dividend Calendar</span>
            <span className="text-[10px] text-amber-400 font-medium">
              {isSimpleFinConnected ? `${divTxs.length} verified payouts` : 'Next: Oct 15 ($142.50)'}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold text-amber-400")}>{displayTotal}</span>
          <span className="text-[10px] text-[#71717A] block">{isSimpleFinConnected ? 'synced' : '1.97% yield'}</span>
        </div>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between text-xs my-auto">
          <span className="text-[#A1A1AA]">
            {isSimpleFinConnected ? (divTxs.length > 0 ? `${divTxs.length} yield payments recorded` : 'No dividend payments detected') : 'Next Payout: Oct 15'}
          </span>
          <span className="text-emerald-400 font-semibold">{isSimpleFinConnected ? 'Live' : 'DRIP Active'}</span>
        </div>
      )}

      {isH2 && (
        <div className="grid grid-cols-4 gap-1.5 text-center my-auto">
          {divData.map((d) => (
            <div key={d.q} className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A]">
              <span className="text-[10px] text-[#71717A] block font-medium">{d.q}</span>
              <span className="text-xs font-semibold text-[#F4F4F5]">${d.amount}</span>
            </div>
          ))}
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 min-h-0">
          <div className="flex items-center justify-between text-xs text-[#A1A1AA] mb-1 shrink-0">
            <span>Quarterly Reinvested Distributions</span>
            <span className="text-amber-400 font-semibold">{isSimpleFinConnected ? 'Synced' : '100% DRIP'}</span>
          </div>
          <div className="w-full h-[155px] md:h-auto md:flex-1 md:min-h-[100px] relative">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart data={divData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <XAxis dataKey="q" tick={{ fill: '#A1A1AA', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis width={42} tick={{ fill: '#71717A', fontSize: 9 }} tickFormatter={(v) => `$${v}`} axisLine={false} tickLine={false} />
                <Tooltip cursor={false} content={<CustomTooltip prefix="$" />} />
                <Bar dataKey="amount" name="Dividends" fill="#F59E0B" radius={[4, 4, 0, 0]} activeBar isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Reinvestment Status:</span>
          <span className="text-emerald-400 font-medium">{isSimpleFinConnected ? (divTxs.length > 0 ? `${divTxs.length} records` : 'No payments found') : 'Enabled on all holdings'}</span>
        </div>
      )}
    </div>
  );
};

// 3. Capital Gains & Tax-Loss Harvesting
export const CapitalGainsTaxLossCard: React.FC<CardProps> = ({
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

  const investAccounts = accounts.filter(a => getAccountCategory(a) === 'investment_taxable');
  const totalInvest = investAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance)), 0);
  const estGains = isSimpleFinConnected ? Math.round(totalInvest * 0.18) : 18420;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Scale className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Capital Gains & Taxes</span>
            <span className="text-[10px] text-emerald-400 font-medium">{isSimpleFinConnected ? `${investAccounts.length} Portfolios` : 'Tax Efficiency: 94/100'}</span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold text-emerald-400")}>+${estGains.toLocaleString()}</span>
          <span className="text-[10px] text-[#71717A] block">unrealized</span>
        </div>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between text-xs my-auto">
          <span className="text-[#A1A1AA]">Taxable Base: <strong className="text-emerald-400">${totalInvest.toLocaleString()}</strong></span>
          <span className="text-emerald-400 font-semibold">{isSimpleFinConnected ? 'Synced' : 'Optimized'}</span>
        </div>
      )}

      {isH2 && (
        <div className="grid grid-cols-2 gap-2 my-auto text-xs">
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Taxable Holdings</span>
            <span className="text-base font-bold text-emerald-400">${totalInvest.toLocaleString()}</span>
            <span className="text-[10px] text-[#A1A1AA] block mt-0.5">{investAccounts.length} Brokerage accounts</span>
          </div>
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Est. Unrealized Gain</span>
            <span className="text-base font-bold text-[#F4F4F5]">+${estGains.toLocaleString()}</span>
            <span className="text-[10px] text-[#A1A1AA] block mt-0.5">Long-term preferential</span>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Active Brokerage Balance:</span>
            <span className="text-emerald-400 font-semibold">${totalInvest.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Unrealized Capital Appreciation:</span>
            <span className="text-[#F4F4F5] font-semibold">+${estGains.toLocaleString()}</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Tax Drag Exposure:</span>
          <span className="text-emerald-400 font-medium">Low · Index Fund Focused</span>
        </div>
      )}
    </div>
  );
};

// 4. Subscriptions & Recurring Auditor
export const SubscriptionsOptimizerCard: React.FC<CardProps> = ({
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

  const subKeywords = ['netflix', 'spotify', 'apple', 'icloud', 'hulu', 'disney', 'prime', 'youtube', 'gym', 'fitness', 'comcast', 'internet', 'max', 'chatgpt', 'openai'];
  const detectedSubs = transactions.filter(t => {
    const d = (t.description || '').toLowerCase();
    return Number(t.amount) < 0 && subKeywords.some(k => d.includes(k));
  });

  const subMonths = Math.max(1, new Set(detectedSubs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const subTotal = detectedSubs.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0) / subMonths;
  const displayTotal = isSimpleFinConnected ? subTotal : 109.94;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4 text-purple-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Subscription Audit</span>
            <span className="text-[10px] text-[#A1A1AA]">
              {isSimpleFinConnected ? `${detectedSubs.length} detected recurring` : '6 Active Recurring Plans'}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold text-purple-400")}>
            ${displayTotal.toFixed(2)}
          </span>
          <span className="text-[10px] text-[#71717A] block">monthly total</span>
        </div>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between text-xs my-auto">
          <span className="text-[#A1A1AA]">Annual run rate: <strong className="text-[#F4F4F5]">${(displayTotal * 12).toFixed(0)}/yr</strong></span>
          <span className="text-emerald-400 font-semibold">{isSimpleFinConnected ? 'Synced' : 'Audit clean'}</span>
        </div>
      )}

      {isH2 && (
        <div className="space-y-1.5 my-auto text-xs">
          {isSimpleFinConnected && detectedSubs.length === 0 ? (
            <div className="text-[#A1A1AA] italic py-1">No recurring subscriptions detected in current transactions.</div>
          ) : (
            (isSimpleFinConnected ? detectedSubs.slice(0, 3) : [
              { description: 'Netflix Streaming', amount: -15.49 },
              { description: 'Spotify Family', amount: -19.99 },
              { description: 'Apple One', amount: -19.95 }
            ]).map((s, idx) => (
              <div key={idx} className="flex justify-between items-center text-[#A1A1AA]">
                <span className="truncate max-w-[180px]">{cleanTransactionName(s.description)}</span>
                <span className="text-[#F4F4F5] font-medium">${Math.abs(Number(s.amount)).toFixed(2)}/mo</span>
              </div>
            ))
          )}
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-1.5 py-1 text-xs overflow-hidden flex-1 min-h-0">
          {isSimpleFinConnected && detectedSubs.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] text-zinc-400 text-xs">
              No active subscription recurring charges found among your synchronized transactions.
            </div>
          ) : (
            (isSimpleFinConnected ? detectedSubs.slice(0, isH4 ? 6 : 4) : [
              { description: 'Netflix Standard', amount: -15.49 },
              { description: 'Spotify Family', amount: -19.99 },
              { description: 'Apple One Individual', amount: -19.95 },
              { description: 'iCloud+ Storage', amount: -9.99 },
              { description: 'Gym Membership', amount: -49.00 },
              { description: 'ChatGPT Plus', amount: -20.00 },
            ].slice(0, isH4 ? 6 : 4)).map((s, idx) => (
              <div key={idx} className="flex justify-between p-1.5 rounded bg-[#18181B] border border-[#27272A]">
                <span className="text-[#A1A1AA] truncate">{cleanTransactionName(s.description)}</span>
                <span className="text-[#F4F4F5] font-semibold">${Math.abs(Number(s.amount)).toFixed(2)}/mo</span>
              </div>
            ))
          )}
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Annualized Subscriptions:</span>
          <span className="text-purple-400 font-semibold">${(displayTotal * 12).toFixed(2)}/yr</span>
        </div>
      )}
    </div>
  );
};

// 5. Discretionary Safe-to-Spend Gauge
export const DiscretionaryAllowanceCard: React.FC<CardProps> = ({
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

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate());

  const cashAccounts = accounts.filter(a => getAccountCategory(a) === 'cash');
  const totalCash = cashAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
  const currentMonthSpendTxs = transactions.filter(t => {
    if (!t?.date || Number(t.amount) >= 0) return false;
    if (!isEligibleSpendTransaction(t, accounts)) return false;
    const d = new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`);
    return !isNaN(d.getTime()) && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const currentMonthBurn = currentMonthSpendTxs.reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);
  const monthlyBurn = currentMonthBurn > 0
    ? currentMonthBurn
    : calculateTrailingYearMonthlyBurn(transactions, accounts, {}, isSimpleFinConnected).avgMonthlyBurn;
  const freeCash = Math.max(0, totalCash - (monthlyBurn * 0.4));
  const dailySafe = freeCash / daysLeft;

  const displayDaily = isSimpleFinConnected ? (dailySafe > 0 ? dailySafe : 0) : 58.50;
  const displayPool = isSimpleFinConnected ? freeCash : 409.50;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4 text-emerald-400" />
          </div>
          <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>Daily Safe-to-Spend</span>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
          {daysLeft} Days Left
        </span>
      </div>

      {isH1 && (
        <div className="my-auto flex items-baseline justify-between">
          <span className="text-xl sm:text-2xl font-bold text-emerald-400">${displayDaily.toFixed(2)}</span>
          <span className="text-xs text-[#A1A1AA]">per day ({daysLeft} days left)</span>
        </div>
      )}

      {isH2 && (
        <div className="my-auto">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-emerald-400">${displayDaily.toFixed(2)}</span>
            <span className="text-xs text-[#A1A1AA]">per day remaining</span>
          </div>
          <p className="text-[11px] text-[#71717A] mt-0.5">{daysLeft} days remaining in current month</p>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Liquid Cash Cushion:</span>
            <span className="text-emerald-400 font-bold">${totalCash.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Month-to-Date Burn:</span>
            <span className="text-[#F43F5E] font-semibold">-${monthlyBurn.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Daily Safe Spend:</span>
            <span className="text-teal-400 font-semibold">${displayDaily.toFixed(2)}/day</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Safe Discretionary Pool:</span>
          <span className="text-[#F4F4F5] font-semibold">${displayPool.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
      )}
    </div>
  );
};

// 6. Top Merchants Spend Breakdown
export const MerchantLeaderboardCard: React.FC<CardProps> = ({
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

  const expenseTxs = transactions.filter(t => Number(t.amount) < 0 && isEligibleSpendTransaction(t, accounts));
  const merchantMap: Record<string, { name: string; amount: number; count: number }> = {};

  expenseTxs.forEach(t => {
    const rawName = cleanTransactionName(t.description || 'Unknown');
    const key = rawName.toLowerCase();
    if (!merchantMap[key]) {
      merchantMap[key] = { name: rawName, amount: 0, count: 0 };
    }
    merchantMap[key].amount += Math.abs(Number(t.amount));
    merchantMap[key].count += 1;
  });

  const sortedMerchants = Object.values(merchantMap).sort((a, b) => b.amount - a.amount);
  const topMerchants = sortedMerchants.length > 0
    ? sortedMerchants.slice(0, 7)
    : (isSimpleFinConnected ? [] : [
        { name: 'Amazon', amount: 412, count: 6 },
        { name: 'Whole Foods', amount: 328, count: 4 },
        { name: 'Trader Joes', amount: 245, count: 3 },
        { name: 'Uber & Lyft', amount: 164, count: 5 },
        { name: 'Apple', amount: 109, count: 2 },
        { name: 'Target', amount: 89, count: 2 },
        { name: 'Starbucks', amount: 64, count: 9 },
      ]);

  const topTotal = topMerchants.reduce((sum, m) => sum + m.amount, 0);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-orange-500/10 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Top Merchants</span>
            <span className="text-[10px] text-[#A1A1AA]">
              {topMerchants.length} {topMerchants.length === 1 ? 'Merchant' : 'Merchants'} tracked
            </span>
          </div>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20 shrink-0">
          Top: ${topTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
        </span>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between text-xs my-auto">
          {topMerchants[0] ? (
            <>
              <span className="text-[#A1A1AA]">#1 {topMerchants[0].name}: <strong className="text-[#F4F4F5]">${topMerchants[0].amount.toFixed(0)}</strong></span>
              <span className="text-orange-400 font-semibold">{topMerchants[0].count} Swipes</span>
            </>
          ) : (
            <span className="text-[#A1A1AA] italic">No merchant transactions recorded</span>
          )}
        </div>
      )}

      {isH2 && (
        <div className="space-y-1.5 my-auto text-xs overflow-hidden">
          {topMerchants.length === 0 ? (
            <div className="text-[#A1A1AA] italic py-1">No merchant transactions recorded.</div>
          ) : (
            topMerchants.slice(0, 3).map((m, idx) => (
              <div key={idx} className="flex justify-between items-center text-[#A1A1AA]">
                <span className="truncate max-w-[180px]">{idx + 1}. {m.name}</span>
                <span className="text-[#F4F4F5] font-semibold">${m.amount.toFixed(2)} ({m.count}x)</span>
              </div>
            ))
          )}
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 overflow-hidden min-h-0">
          {topMerchants.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] text-zinc-400 text-xs">
              No merchant transactions recorded yet in synchronized accounts.
            </div>
          ) : (
            <div className="space-y-1.5 overflow-hidden flex-1 min-h-0 flex flex-col justify-center">
              {topMerchants.slice(0, isH4 ? 7 : 4).map((m, idx) => (
                <div key={idx} className="flex items-center justify-between p-1.5 rounded-lg bg-[#18181B] border border-[#27272A] text-xs">
                  <span className="text-[#F4F4F5] font-medium truncate">{idx + 1}. {m.name}</span>
                  <span className="text-orange-400 font-semibold shrink-0">${m.amount.toFixed(2)} ({m.count}x)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Active Merchants:</span>
          <span className="text-orange-400 font-semibold">{topMerchants.length} recorded</span>
        </div>
      )}
    </div>
  );
};

// 7. Tax Deductions & Withholding Tracker
export const TaxWithholdingTrackerCard: React.FC<CardProps> = ({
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

  const salaryTxs = transactions.filter(t => {
    const d = (t.description || '').toLowerCase();
    const c = (t.category || '').toLowerCase();
    return isTrueIncomeTransaction(t, accounts) && (c.includes('income') || d.includes('payroll') || d.includes('salary') || d.includes('direct dep') || d.includes('employer'));
  });

  const salaryMonths = Math.max(1, new Set(salaryTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const netPay = salaryTxs.reduce((sum, t) => sum + Number(t.amount), 0) / salaryMonths;
  const displayNet = salaryTxs.length > 0 ? netPay : (isSimpleFinConnected ? 0 : 5800);
  const grossEst = displayNet > 0 ? displayNet / 0.773 : 0;
  const withheldEst = Math.max(0, grossEst - displayNet);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-orange-500/10 flex items-center justify-center shrink-0">
            <Briefcase className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Tax Withholding Tracker</span>
            <span className="text-[10px] text-orange-400 font-medium">Effective Rate: ~22.7%</span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold text-[#F4F4F5]")}>
            ${withheldEst > 0 ? withheldEst.toFixed(0) : '0'}/mo
          </span>
          <span className="text-[10px] text-[#71717A] block">est. withheld</span>
        </div>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between text-xs my-auto">
          <span className="text-[#A1A1AA]">Net Deposited: <strong className="text-emerald-400">${displayNet.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
          <span className="text-orange-400 font-semibold">~22.7% Tax</span>
        </div>
      )}

      {isH2 && (
        <div className="space-y-1.5 my-auto text-xs">
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Est. Federal Income Tax</span>
            <span className="text-[#F4F4F5] font-medium">${(withheldEst * 0.56).toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Est. State & Local Tax</span>
            <span className="text-[#F4F4F5] font-medium">${(withheldEst * 0.22).toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Est. FICA (Social Security/Medicare)</span>
            <span className="text-[#F4F4F5] font-medium">${(withheldEst * 0.22).toFixed(2)}</span>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#A1A1AA]">Net Deposited Pay (${displayNet.toLocaleString(undefined, { maximumFractionDigits: 0 })})</span>
              <span className="text-emerald-400 font-semibold">77.3% Take-Home</span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#27272A] overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: '77.3%' }} />
            </div>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Gross Estimated Monthly:</span>
          <span className="text-[#F4F4F5] font-semibold">${grossEst.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
      )}
    </div>
  );
};

// 8. Income Streams Diversification Index
export const IncomeDiversificationCard: React.FC<CardProps> = ({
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

  const inflows = transactions.filter(t => isTrueIncomeTransaction(t, accounts));
  const passiveTxs = inflows.filter(t => {
    const d = (t.description || '').toLowerCase();
    return d.includes('dividend') || d.includes('interest') || d.includes('yield');
  });

  const totalInflow = inflows.reduce((sum, t) => sum + Number(t.amount), 0);
  const distinctInflowMonths = Math.max(1, new Set(inflows.map(t => (t.date || '').slice(0, 7)).filter(Boolean)).size);
  const annualizedInflow = (totalInflow / distinctInflowMonths) * 12;
  const passiveTotal = passiveTxs.reduce((sum, t) => sum + Number(t.amount), 0);
  const activeSalary = Math.max(0, totalInflow - passiveTotal);

  const salaryPct = totalInflow > 0 ? Math.round((activeSalary / totalInflow) * 100) : (isSimpleFinConnected ? 0 : 93.5);
  const passivePct = totalInflow > 0 ? Math.round((passiveTotal / totalInflow) * 100) : (isSimpleFinConnected ? 0 : 6.5);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>Income Diversification</span>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
          {isSimpleFinConnected ? `${inflows.length} Verified Inflows` : '2 Active Streams'}
        </span>
      </div>

      {isH1 && (
        <div className="space-y-1 my-auto">
          <div className="w-full h-2 rounded-full flex overflow-hidden bg-[#27272A]">
            <div className="bg-emerald-500 h-full" style={{ width: `${salaryPct}%` }} />
            <div className="bg-blue-500 h-full" style={{ width: `${passivePct}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-[#A1A1AA]">
            <span className="text-emerald-400">Salary ({salaryPct}%)</span>
            <span className="text-blue-400">Passive ({passivePct}%)</span>
          </div>
        </div>
      )}

      {isH2 && (
        <div className="space-y-2 my-auto">
          <div className="w-full h-2.5 rounded-full flex overflow-hidden bg-[#27272A]">
            <div className="bg-emerald-500 h-full" style={{ width: `${salaryPct}%` }} />
            <div className="bg-blue-500 h-full" style={{ width: `${passivePct}%` }} />
          </div>
          <div className="flex justify-between items-center text-xs">
            <div className="flex items-center gap-1.5 text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
              <span>Active Salary: ${activeSalary.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({salaryPct}%)</span>
            </div>
            <div className="flex items-center gap-1.5 text-blue-400">
              <span className="w-2 h-2 rounded-full bg-blue-400 inline-block" />
              <span>Passive: ${passiveTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({passivePct}%)</span>
            </div>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Active Salary / Labor Income:</span>
            <span className="text-emerald-400 font-bold">${activeSalary.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Passive Yield & Capital Income:</span>
            <span className="text-blue-400 font-bold">${passiveTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Annualized Total Inflow:</span>
          <span className="text-emerald-400 font-semibold">${annualizedInflow.toLocaleString(undefined, { maximumFractionDigits: 2 })}/yr</span>
        </div>
      )}
    </div>
  );
};

// 9. 50/30/20 Paycheck Flow Allocator
const PAYCHECK_NEEDS_CATEGORIES = new Set([
  'Rent', 'Rental Property Expenses', 'Mortgage', 'Housing', 'Utilities', 'Groceries',
  'Transportation', 'Car', 'Healthcare', 'Health / Beauty', 'Health/Beauty', 'Insurance',
  'Taxes', 'Debt', 'Loans',
]);

export const PaycheckSplitterCard: React.FC<CardProps> = ({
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

  const incomeTxs = transactions.filter(t => isTrueIncomeTransaction(t, accounts));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalInflow = incomeTxs.reduce((sum, t) => sum + Number(t.amount), 0) / incomeMonths;
  const spendTxs = transactions.filter(t => Number(t.amount) < 0 && isEligibleSpendTransaction(t, accounts));
  const spendMonths = Math.max(1, new Set(spendTxs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalSpend = spendTxs.reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0) / spendMonths;
  const income = incomeTxs.length > 0 ? totalInflow : (isSimpleFinConnected ? 0 : 8536);

  let needsAmt = 0;
  let wantsAmt = 0;
  if (spendTxs.length > 0) {
    for (const tx of spendTxs) {
      const cat = resolveTransactionCategory(tx);
      const amt = Math.abs(Number(tx.amount) || 0) / spendMonths;
      if (PAYCHECK_NEEDS_CATEGORIES.has(cat)) {
        needsAmt += amt;
      } else {
        wantsAmt += amt;
      }
    }
  } else if (!isSimpleFinConnected) {
    needsAmt = totalSpend * 0.65;
    wantsAmt = totalSpend * 0.35;
  }

  const saveAmt = Math.max(0, income - totalSpend);
  const denom = Math.max(income, totalSpend);

  const needsPct = denom > 0 ? Math.round((needsAmt / denom) * 100) : (isSimpleFinConnected ? 0 : 48);
  const wantsPct = denom > 0 ? Math.round((wantsAmt / denom) * 100) : (isSimpleFinConnected ? 0 : 25);
  const savePct = denom > 0 ? Math.round((saveAmt / denom) * 100) : (isSimpleFinConnected ? 0 : 27);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-teal-500/10 flex items-center justify-center shrink-0">
            <GitFork className="w-4 h-4 text-teal-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>50/30/20 Paycheck Flow</span>
            <span className="text-[10px] text-teal-400 font-medium">Actual: {needsPct}/{wantsPct}/{savePct}</span>
          </div>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
          {savePct >= 20 ? 'Grade: A+' : 'Balanced'}
        </span>
      </div>

      {isH1 && (
        <div className="space-y-1 my-auto">
          <div className="w-full h-2 rounded-full flex overflow-hidden bg-[#27272A]">
            <div className="bg-blue-500 h-full" style={{ width: `${needsPct}%` }} />
            <div className="bg-purple-500 h-full" style={{ width: `${wantsPct}%` }} />
            <div className="bg-emerald-500 h-full" style={{ width: `${savePct}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-[#A1A1AA]">
            <span className="text-blue-400">Needs {needsPct}%</span>
            <span className="text-purple-400">Wants {wantsPct}%</span>
            <span className="text-emerald-400">Savings {savePct}%</span>
          </div>
        </div>
      )}

      {isH2 && (
        <div className="grid grid-cols-3 gap-1.5 text-center my-auto">
          <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] block">Needs (50%)</span>
            <span className="text-xs font-semibold text-blue-400">${Math.round(needsAmt).toLocaleString()}</span>
            <span className="text-[9px] text-[#A1A1AA] block">{needsPct}%</span>
          </div>
          <div className="p-1.5 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] block">Wants (30%)</span>
            <span className="text-xs font-semibold text-purple-400">${Math.round(wantsAmt).toLocaleString()}</span>
            <span className="text-[9px] text-[#A1A1AA] block">{wantsPct}%</span>
          </div>
          <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
            <span className="text-[10px] text-emerald-300 block">Save (20%)</span>
            <span className="text-xs font-semibold text-emerald-400">${Math.round(saveAmt).toLocaleString()}</span>
            <span className="text-[9px] text-emerald-300 block">{savePct}%</span>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Needs Allocation (Housing/Bills):</span>
            <span className="text-blue-400 font-semibold">${Math.round(needsAmt).toLocaleString()} ({needsPct}%)</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Discretionary & Wants:</span>
            <span className="text-purple-400 font-semibold">${Math.round(wantsAmt).toLocaleString()} ({wantsPct}%)</span>
          </div>
          <div className="p-2 rounded bg-[#18181B] border border-[#27272A] flex justify-between items-center">
            <span className="text-[#A1A1AA]">Net Capital Retained & Invested:</span>
            <span className="text-emerald-400 font-semibold">${Math.round(saveAmt).toLocaleString()} ({savePct}%)</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Income Analyzed:</span>
          <span className="text-emerald-400 font-medium">${income.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
      )}
    </div>
  );
};
