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
  seedOffset: number = 0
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

  const nowTimestamp = new Date().getTime();

  return intervals.map((pt) => {
    // Exact number of days back in time relative to current moment
    const daysAgo = Math.max(0, (nowTimestamp - pt.timestamp) / (1000 * 60 * 60 * 24));
    
    // Years back in time
    const yearsAgo = daysAgo / 365.25;

    // Linear growth drift back in time from current balance
    const driftBack = yearsAgo * annualizedDrift;

    // Deterministic wave oscillation based strictly on daysAgo and seedOffset
    // so any specific calendar date produces the identical value across all timeframes (3M, 6M, 1Y, YTD)
    const wavePhase = (daysAgo / 14) + seedOffset;
    const wave1 = Math.sin(wavePhase * 0.45) * volatility;
    const wave2 = Math.cos(wavePhase * 0.7) * (volatility * 0.6);

    // Smoothly damp wave to 0 on today (daysAgo = 0) so current balance is exact
    const waveDamp = Math.min(1, daysAgo / 5);
    const wave = (wave1 + wave2) * waveDamp;

    const driftFactor = 1 - driftBack + wave;

    // Today (daysAgo < 0.1) is strictly currentBalance
    const amount = daysAgo < 0.1 ? currentBalance : Number((currentBalance * Math.max(0.1, driftFactor)).toFixed(2));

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

