import React from 'react';
import {
  Flame, Layers, TrendingUp, ShieldCheck, ArrowRightLeft,
  Banknote, ArrowUpRight, CheckCircle2, DollarSign
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';

interface CardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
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
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#18181B] border border-[#27272A] px-2.5 py-1.5 rounded-lg shadow-xl text-xs">
        <span className="text-[#A1A1AA] block">{label}</span>
        <span className="text-[#F4F4F5] font-semibold">{payload[0].value}</span>
      </div>
    );
  }
  return null;
};

// 1. Debt Payoff & Snowball Tracker
export const DebtPayoffSnowballCard: React.FC<CardProps> = ({ cardHeight, THEME, accounts = [] }) => {
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const debtAccounts = accounts.filter(a => {
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage')) {
      return false;
    }
    return a.type === 'credit' || a.balance < 0;
  });
  const totalDebt = debtAccounts.reduce((sum, a) => sum + Math.abs(Math.min(0, a.balance)), 0);
  const hasDebt = totalDebt > 0;
  const primaryDebt = debtAccounts[0];

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={clsx("w-7 h-7 rounded-lg flex items-center justify-center shrink-0", hasDebt ? "bg-rose-500/10" : "bg-emerald-500/10")}>
            <Flame className={clsx("w-4 h-4", hasDebt ? "text-rose-400" : "text-emerald-400")} />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Debt Payoff Plan</span>
            <span className="text-[10px] text-[#A1A1AA]">
              {hasDebt ? (primaryDebt ? primaryDebt.name : `${debtAccounts.length} Debt Accounts`) : 'No Active Debt Detected'}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold", hasDebt ? "text-rose-400" : "text-emerald-400")}>
            ${totalDebt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-[#71717A] block">{hasDebt ? "remaining" : "balance"}</span>
        </div>
      </div>

      <div className="space-y-1.5 my-auto">
        <div className="flex justify-between text-xs text-[#A1A1AA]">
          <span>{hasDebt ? "Debt Status" : "Debt Free"}</span>
          <span className={clsx("font-medium", hasDebt ? "text-rose-400" : "text-emerald-400")}>
            {hasDebt ? `${debtAccounts.length} Active Liability` : "100% Cleared"}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-[#27272A] overflow-hidden">
          <div
            className={clsx("h-full rounded-full", hasDebt ? "bg-gradient-to-r from-rose-500 to-amber-500" : "bg-emerald-400")}
            style={{ width: hasDebt ? '60%' : '100%' }}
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
export const LiquidVsIlliquidRatioCard: React.FC<CardProps> = ({ cardHeight, THEME, accounts = [] }) => {
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;

  const cashAccs = accounts.filter(a =>
    a.type === 'checking' || a.type === 'savings' ||
    a.name.toLowerCase().includes('check') || a.name.toLowerCase().includes('sav')
  );
  const cashTotal = cashAccs.reduce((sum, a) => sum + Math.max(0, a.balance), 0);

  const investAccs = accounts.filter(a =>
    a.type === 'investment' || a.type === 'brokerage' || a.name.toLowerCase().includes('invest')
  );
  const investTotal = investAccs.reduce((sum, a) => sum + Math.max(0, a.balance), 0);

  const totalAssets = Math.max(1, cashTotal + investTotal);
  const cashPct = Math.round((cashTotal / totalAssets) * 100);
  const investPct = Math.round((investTotal / totalAssets) * 100);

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

      <div className="space-y-2 my-auto">
        <div className="w-full h-2.5 rounded-full flex overflow-hidden bg-[#27272A]">
          <div className="bg-blue-500 h-full" style={{ width: `${cashPct}%` }} />
          <div className="bg-emerald-500 h-full" style={{ width: `${investPct}%` }} />
        </div>
        <div className="flex justify-between text-[11px]">
          <span className="text-blue-400">● Liquid Cash ({cashPct}%)</span>
          <span className="text-emerald-400">● Investments ({investPct}%)</span>
        </div>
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
export const NetWorthVelocityCard: React.FC<CardProps> = ({ cardHeight, THEME, accounts = [], transactions = [] }) => {
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;

  const totalBalance = accounts.reduce((sum, a) => sum + (a.balance || 0), 0);
  const monthlyInflow = transactions
    .filter(t => t.amount > 0)
    .reduce((sum, t) => sum + t.amount, 0);
  const monthlyOutflow = transactions
    .filter(t => t.amount < 0)
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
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
            <span className="text-[10px] text-emerald-400 font-medium">Real-Time Delta</span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold", netMonthly >= 0 ? "text-emerald-400" : "text-rose-400")}>
            {netMonthly >= 0 ? '+' : '-'}${Math.abs(netMonthly).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-[#71717A] block">recent net flow</span>
        </div>
      </div>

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

// 4. Emergency Runway
export const EmergencyRunwayCard: React.FC<CardProps> = ({ cardHeight, THEME, accounts = [], transactions = [] }) => {
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;

  const cashAccounts = accounts.filter(a =>
    a.type === 'checking' || a.type === 'savings' || a.balance >= 0
  );
  const totalCash = cashAccounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);

  const expenseTxs = transactions.filter(t => t.amount < 0);
  const totalExpenses = expenseTxs.reduce((sum, t) => sum + Math.abs(t.amount), 0);
  const monthsCount = Math.max(1, new Set(expenseTxs.map(t => t.date?.slice(0, 7))).size);
  const actualMonthlyBurn = totalExpenses > 0 ? Number((totalExpenses / monthsCount).toFixed(2)) : 0;
  const runwayMonths = actualMonthlyBurn > 0 ? Number((totalCash / actualMonthlyBurn).toFixed(1)) : (totalCash > 0 ? 99 : 0);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>Emergency Runway</span>
            <span className="text-[10px] text-emerald-400 font-medium">Target: 3–6 Months</span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl", "font-bold text-[#F4F4F5]")}>
            {runwayMonths > 90 ? '99+' : runwayMonths}
          </span>
          <span className="text-xs text-[#71717A] ml-1">Months</span>
        </div>
      </div>

      <div className="space-y-1.5 my-auto">
        <div className="w-full h-2 rounded-full bg-[#27272A] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
            style={{ width: `${Math.min(100, (runwayMonths / 6) * 100)}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-[#A1A1AA]">
          <span>${totalCash.toLocaleString(undefined, { maximumFractionDigits: 0 })} Cash on Hand</span>
          <span>${actualMonthlyBurn.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo burn</span>
        </div>
      </div>

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Based on verified transactions</span>
          <span className="text-emerald-400 font-medium">
            {runwayMonths >= 6 ? "Fully Funded" : runwayMonths >= 3 ? "Adequate (3+ Mo)" : "Building Buffer"}
          </span>
        </div>
      )}
    </div>
  );
};

// 5. Net Cash Velocity
export const NetCashVelocityCard: React.FC<CardProps> = ({ cardHeight, THEME, transactions = [] }) => {
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;

  const totalIn = transactions.filter(t => t.amount > 0).reduce((sum, t) => sum + t.amount, 0);
  const totalOut = transactions.filter(t => t.amount < 0).reduce((sum, t) => sum + Math.abs(t.amount), 0);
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
export const HysaYieldCalculatorCard: React.FC<CardProps> = ({ cardHeight, THEME, accounts = [] }) => {
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;

  const savingsAccounts = accounts.filter(a =>
    a.type === 'savings' ||
    a.name.toLowerCase().includes('sav') ||
    a.name.toLowerCase().includes('hysa') ||
    a.name.toLowerCase().includes('yield')
  );

  const hasSavings = savingsAccounts.length > 0;
  const totalSavings = savingsAccounts.reduce((sum, a) => sum + Math.max(0, a.balance), 0);
  const primaryAccount = savingsAccounts[0];
  const apy = 4.25;
  const estAnnualYield = (totalSavings * apy) / 100;
  const estMonthlyYield = estAnnualYield / 12;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-teal-500/10 flex items-center justify-center shrink-0">
            <Banknote className="w-4 h-4 text-teal-400" />
          </div>
          <div>
            <span className={clsx("text-xs md:text-sm font-medium truncate block", THEME.textSecondary)}>HYSA Yield Accrual</span>
            <span className="text-[10px] text-teal-400 font-medium">
              {hasSavings ? `${primaryAccount.name} · ~${apy}% APY` : 'No Savings Account Synced'}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className={clsx(isH1 ? "text-base sm:text-lg" : "text-lg sm:text-xl", "font-bold text-teal-400")}>
            {hasSavings ? `+$${estMonthlyYield.toFixed(2)}/mo` : '$0.00'}
          </span>
          <span className="text-[10px] text-[#71717A] block">{hasSavings ? "estimated interest" : "no balance"}</span>
        </div>
      </div>

      {hasSavings ? (
        <div className="grid grid-cols-2 gap-2 my-auto text-xs">
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Savings Balance</span>
            <span className="text-base font-bold text-teal-400">${totalSavings.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">12-Mo Projected Yield</span>
            <span className="text-base font-bold text-[#F4F4F5]">+${estAnnualYield.toFixed(2)}</span>
          </div>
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
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>{hasSavings ? `Accruing interest on $${totalSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : 'No yield calculation'}</span>
          <span className="text-teal-400 font-semibold">{hasSavings ? `~${apy}% APY` : '0 accounts'}</span>
        </div>
      )}
    </div>
  );
};
