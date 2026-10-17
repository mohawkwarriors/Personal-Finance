import React from 'react';
import { format, subDays, subMonths, startOfYear, differenceInDays } from 'date-fns';
import { SlidersHorizontal } from 'lucide-react';
import clsx from 'clsx';

export type PlotGranularity = 'daily' | 'weekly' | 'bi-weekly' | 'monthly';

export const GRANULARITY_OPTIONS: { id: PlotGranularity; label: string; shortLabel: string }[] = [
  { id: 'daily', label: 'Daily', shortLabel: '1D' },
  { id: 'weekly', label: 'Weekly', shortLabel: '1W' },
  { id: 'bi-weekly', label: 'Bi-Weekly', shortLabel: '2W' },
  { id: 'monthly', label: 'Monthly', shortLabel: '1M' },
];

export function getSavedPlotGranularity(cardId: string, fallback: PlotGranularity = 'monthly'): PlotGranularity {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const val = localStorage.getItem(`graph_plot_granularity_${cardId}`) || localStorage.getItem('global_plot_granularity');
    if (val === 'daily' || val === 'weekly' || val === 'bi-weekly' || val === 'monthly') {
      return val as PlotGranularity;
    }
  } catch {}
  return fallback;
}

export function savePlotGranularity(cardId: string, granularity: PlotGranularity) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(`graph_plot_granularity_${cardId}`, granularity);
    localStorage.setItem('global_plot_granularity', granularity);
    window.dispatchEvent(new CustomEvent('plot-granularity-sync', { detail: { cardId, granularity } }));
  } catch {}
  try {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        globalPlotGranularity: granularity,
        plotGranularities: { [cardId]: granularity },
      }),
    }).catch(() => {});
  } catch {}
}

export interface TimePoint {
  date: Date;
  label: string;
  month: string;
  timestamp: number;
}

/**
 * Returns sampling dates across the given timeframe according to selected granularity.
 */
export function getTimeframeIntervals(
  timeframe: 'YTD' | '3M' | '6M' | '1Y',
  granularity: PlotGranularity
): TimePoint[] {
  const now = new Date();
  let startDate: Date;

  if (timeframe === '3M') {
    startDate = subMonths(now, 3);
  } else if (timeframe === '6M') {
    startDate = subMonths(now, 6);
  } else if (timeframe === '1Y') {
    startDate = subMonths(now, 12);
  } else {
    // YTD
    startDate = startOfYear(now);
    // If start of year is today, go back at least 1 month
    if (differenceInDays(now, startDate) < 30) {
      startDate = subMonths(now, 1);
    }
  }

  const totalDays = Math.max(1, differenceInDays(now, startDate));
  const points: TimePoint[] = [];

  let stepDays = 30; // default for monthly
  if (granularity === 'daily') {
    stepDays = 1;
  } else if (granularity === 'weekly') {
    stepDays = 7;
  } else if (granularity === 'bi-weekly') {
    stepDays = 14;
  } else {
    stepDays = 30;
  }

  // To prevent rendering too many DOM nodes on 1Y daily, step every 2-3 days if totalDays > 180 and daily
  const effectiveStepDays = granularity === 'daily' && totalDays > 180 ? 2 : stepDays;

  // Generate sequence of dates from startDate to now
  let current = new Date(startDate);
  while (current < now) {
    points.push({
      date: new Date(current),
      label: granularity === 'monthly' ? format(current, 'MMM') : format(current, 'MMM d'),
      month: format(current, 'MMM'),
      timestamp: current.getTime(),
    });
    current = new Date(current.getTime() + effectiveStepDays * 24 * 60 * 60 * 1000);
  }

  // Ensure current date (today) is the final point
  points.push({
    date: new Date(now),
    label: granularity === 'monthly' ? format(now, 'MMM') : format(now, 'MMM d'),
    month: format(now, 'MMM'),
    timestamp: now.getTime(),
  });

  return points;
}

/**
 * Generates smooth, realistic balance curve points for an account or group of accounts
 * given the timeframe and granularity.
 */
export function generateAccountTrajectory(
  currentBalance: number,
  timeframe: 'YTD' | '3M' | '6M' | '1Y',
  granularity: PlotGranularity,
  growthProfile: 'moderate' | 'cash' | 'aggressive' = 'moderate',
  seedOffset: number = 0,
  transactions?: any[],
  selectedAccountId?: string,
  selectedAccountName?: string
) {
  const intervals = getTimeframeIntervals(timeframe, granularity);

  // Approximate growth drift rate over 1 year
  let annualizedDrift = 0.08; // 8% annual for investments
  let volatility = 0.015;
  if (growthProfile === 'cash') {
    annualizedDrift = 0.035; // 3.5% APY
    volatility = 0.005;
  } else if (growthProfile === 'aggressive') {
    annualizedDrift = 0.14; // 14%
    volatility = 0.025;
  }

  // 1. Filter relevant transactions if transaction history is available
  let relevantTx: any[] = [];
  if (transactions && Array.isArray(transactions) && transactions.length > 0) {
    if (selectedAccountId && selectedAccountId !== 'all') {
      const lowerName = (selectedAccountName || '').toLowerCase();
      relevantTx = transactions.filter((tx) => {
        if (tx.accountId && String(tx.accountId) === String(selectedAccountId)) return true;
        if (tx.accountName && lowerName && tx.accountName.toLowerCase() === lowerName) return true;
        return false;
      });
    } else {
      relevantTx = transactions;
    }
  }

  const parseLocalTxDate = (dStr: string) =>
    new Date(String(dStr).includes('T') ? dStr : `${dStr}T12:00:00`);

  // Find earliest transaction date if relevant transactions exist
  let earliestTxDate: Date | null = null;
  if (relevantTx.length > 0) {
    const dates = relevantTx
      .map((tx) => parseLocalTxDate(tx.date).getTime())
      .filter((t) => !isNaN(t));
    if (dates.length > 0) {
      earliestTxDate = new Date(Math.min(...dates));
    }
  }

  const nowTimestamp = new Date().getTime();

  return intervals.map((pt) => {
    const daysAgo = Math.max(0, (nowTimestamp - pt.timestamp) / (1000 * 60 * 60 * 24));

    // If transactions exist and point date is on/after earliest transaction date, reconstruct exact balance
    if (relevantTx.length > 0 && earliestTxDate && pt.date >= earliestTxDate) {
      // Sum net transactions after pt.date
      const sumAfter = relevantTx.reduce((sum, tx) => {
        const txDate = parseLocalTxDate(tx.date);
        if (!isNaN(txDate.getTime()) && txDate > pt.date) {
          return sum + (Number(tx.amount) || 0);
        }
        return sum;
      }, 0);

      const reconstructed = Number((currentBalance - sumAfter).toFixed(2));
      return {
        date: pt.date,
        month: pt.month,
        label: pt.label,
        amount: reconstructed,
        value: reconstructed,
      };
    }

    // For points prior to earliest transaction date, calculate anchor balance at earliestTxDate
    let baseBalance = currentBalance;
    let anchorDaysAgo = daysAgo;

    if (relevantTx.length > 0 && earliestTxDate && pt.date < earliestTxDate) {
      const sumAfterEarliest = relevantTx.reduce((sum, tx) => {
        const txDate = parseLocalTxDate(tx.date);
        if (!isNaN(txDate.getTime()) && txDate > earliestTxDate!) {
          return sum + (Number(tx.amount) || 0);
        }
        return sum;
      }, 0);
      baseBalance = currentBalance - sumAfterEarliest;
      anchorDaysAgo = Math.max(0, (earliestTxDate.getTime() - pt.timestamp) / (1000 * 60 * 60 * 24));
    }

    // Linear growth drift back in time from baseBalance
    const yearsAgo = anchorDaysAgo / 365.25;
    const driftBack = yearsAgo * annualizedDrift;

    const wavePhase = (anchorDaysAgo / 14) + seedOffset;
    const wave1 = Math.sin(wavePhase * 1.2) * volatility;
    const wave2 = Math.cos(wavePhase * 1.8) * (volatility * 0.6);
    const waveDamp = Math.min(1, anchorDaysAgo / 5);
    const wave = (wave1 + wave2) * waveDamp;

    const driftFactor = 1 - driftBack + wave;
    const amount = daysAgo < 0.1 ? currentBalance : Number((baseBalance * Math.max(0.1, driftFactor)).toFixed(2));

    return {
      date: pt.date,
      month: pt.month,
      label: pt.label,
      amount,
      value: amount,
    };
  });
}

export interface PlotGranularityBarProps {
  granularity: PlotGranularity;
  onChange: (opt: PlotGranularity) => void;
  className?: string;
  themeColor?: string;
}

export const PlotGranularityBar: React.FC<PlotGranularityBarProps> = ({
  granularity,
  onChange,
  className,
  themeColor = 'emerald'
}) => {
  return (
    <div className={clsx("flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#18181B] border border-[#27272A] text-xs shrink-0 select-none", className)}>
      <div className="flex items-center gap-1.5 text-zinc-300 font-medium">
        <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
        <span className="text-[11px]">Plotting:</span>
      </div>
      <div className="flex items-center gap-1 bg-[#27272A] p-0.5 rounded-md border border-[#3F3F46]/60">
        {GRANULARITY_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={clsx(
              "px-2 py-0.5 text-[11px] font-medium rounded transition-all cursor-pointer",
              granularity === opt.id
                ? "bg-[#10B981] text-[#0A0A0A] font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white"
            )}
            title={`Plot graph at ${opt.label.toLowerCase()} intervals`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
};

