import React from 'react';
import { format, addMonths, subMonths, startOfYear, differenceInDays } from 'date-fns';
import { SlidersHorizontal } from 'lucide-react';
import clsx from 'clsx';
import { SegmentedPillControl } from '../components/SegmentedPillControl';
import { ChartColorPicker, type GraphColorId } from './chartColorUtils';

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
  dayKey: string;
  timestamp: number;
}

export interface AccountSnapshotPoint {
  date: string; // YYYY-MM-DD
  balance: number;
}

export interface TrajectoryOptions {
  reconstructFromTransactions?: boolean;
  snapshots?: AccountSnapshotPoint[];
}

/**
 * Generates a globally unique SVG linearGradient ID per component instance using React.useId()
 * to prevent duplicate gradient ID collisions across active cards, transitions, and Edit Mode previews.
 */
export function useStableGradientId(prefix: string): string {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return `${prefix}_${uid}`;
}

/**
 * Formats Y-axis currency ticks cleanly without duplicate rounded labels on narrow spans
 * and with proper negative sign placement (-$3k instead of $-3k).
 */
export function makeCurrencyAxisFormatter(values: number[]): (val: number) => string {
  const finite = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (finite.length === 0) {
    return (val: number) => {
      const sign = val < 0 ? '-' : '';
      const abs = Math.abs(val);
      return abs >= 1000 ? `${sign}$${(abs / 1000).toFixed(0)}k` : `${sign}$${Math.round(abs)}`;
    };
  }
  const minVal = Math.min(...finite);
  const maxVal = Math.max(...finite);
  const span = maxVal - minVal;
  const maxAbs = Math.max(Math.abs(minVal), Math.abs(maxVal));

  return (val: number) => {
    if (!Number.isFinite(val)) return '$0';
    const sign = val < 0 ? '-' : '';
    const abs = Math.abs(val);
    if (abs === 0) return '$0';
    if (maxAbs < 1000 || (abs < 1000 && span < 1000)) {
      return `${sign}$${Math.round(abs).toLocaleString()}`;
    }
    if (maxAbs >= 1_000_000) {
      const decimals = span > 0 && span < 300_000 ? 2 : 1;
      return `${sign}$${(abs / 1_000_000).toFixed(decimals)}M`;
    }
    if (span > 0 && span < 400) {
      return `${sign}$${Math.round(abs).toLocaleString()}`;
    }
    if (span > 0 && span < 5000) {
      return `${sign}$${(abs / 1000).toFixed(1)}k`;
    }
    return `${sign}$${(abs / 1000).toFixed(0)}k`;
  };
}

/**
 * Builds a map of accountId -> signed balance for offsetting unsnapshotted accounts
 * when aggregating multi-account historical snapshots.
 */
export function buildAccountFallbackMap(
  accounts: any[] = [],
  resolveBalance: (account: any) => number = (a) => Number(a?.balance) || 0
): Map<string, number> {
  const map = new Map<string, number>();
  for (const acc of accounts) {
    if (!acc || acc.id == null || acc.id === '') continue;
    map.set(String(acc.id), resolveBalance(acc));
  }
  return map;
}

/**
 * Aggregates per-account daily snapshots into a combined daily series for a set of account IDs.
 * - Preserves full history when a newly linked account has fewer snapshots than older accounts
 *   by carrying its earliest known snapshot backward instead of truncating every other account.
 * - Optionally adds constant fallback balances for selected accounts that have zero snapshots yet
 *   so historical points never understate the portfolio and cliff-jump on today's point.
 */
export function aggregateAccountSnapshots(
  accountIds: string[],
  allSnapshots: { accountId: string; date: string; balance: number }[] = [],
  fallbackBalances?: Map<string, number> | Record<string, number>
): AccountSnapshotPoint[] {
  if (!accountIds.length || !allSnapshots.length) return [];
  const idSet = new Set(accountIds.map((id) => String(id)));
  const relevant = allSnapshots.filter((s) => idSet.has(String(s.accountId)) && s.date);
  if (relevant.length === 0) return [];

  const byAccount = new Map<string, { date: string; balance: number }[]>();
  const allDatesSet = new Set<string>();
  for (const s of relevant) {
    const id = String(s.accountId);
    if (!byAccount.has(id)) byAccount.set(id, []);
    byAccount.get(id)!.push({ date: s.date, balance: Number(s.balance) || 0 });
    allDatesSet.add(s.date);
  }
  for (const list of byAccount.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  let unsnapshottedOffset = 0;
  if (fallbackBalances) {
    for (const id of idSet) {
      if (byAccount.has(id)) continue;
      const val =
        fallbackBalances instanceof Map
          ? fallbackBalances.get(id)
          : fallbackBalances[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        unsnapshottedOffset += val;
      }
    }
  }

  const sortedDates = Array.from(allDatesSet).sort();
  if (sortedDates.length === 0) return [];

  // Track a forward cursor per snapshotted account for O(D * A) aggregation
  const accountEntries = Array.from(byAccount.values()).map((list) => ({
    list,
    ptr: 0,
  }));

  return sortedDates.map((d) => {
    let total = unsnapshottedOffset;
    for (const entry of accountEntries) {
      const { list } = entry;
      while (entry.ptr + 1 < list.length && list[entry.ptr + 1].date <= d) {
        entry.ptr += 1;
      }
      // If `d` predates this newly linked account's earliest snapshot, list[0].balance
      // carries backward cleanly rather than discarding months of existing account history.
      total += list[entry.ptr].balance;
    }
    return { date: d, balance: total };
  });
}

function toDayKeyFast(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Returns sampling dates across the given timeframe according to selected granularity.
 */
export function getTimeframeIntervals(
  timeframe: 'YTD' | '3M' | '6M' | '9M' | '1Y',
  granularity: PlotGranularity
): TimePoint[] {
  const now = new Date();
  const todayKey = toDayKeyFast(now);

  if (granularity === 'monthly') {
    let monthCount = 12;
    if (timeframe === '3M') monthCount = 3;
    else if (timeframe === '6M') monthCount = 6;
    else if (timeframe === '9M') monthCount = 9;
    else if (timeframe === '1Y') monthCount = 12;
    else monthCount = Math.max(2, now.getMonth() + 1); // YTD

    const points: TimePoint[] = [];
    for (let i = monthCount - 1; i >= 0; i--) {
      const d = i === 0 ? new Date(now) : subMonths(now, i);
      const mLabel = format(d, 'MMM');
      points.push({
        date: d,
        label: mLabel,
        month: mLabel,
        dayKey: toDayKeyFast(d),
        timestamp: d.getTime(),
      });
    }
    return points;
  }

  let startDate: Date;
  if (timeframe === '3M') {
    startDate = subMonths(now, 3);
  } else if (timeframe === '6M') {
    startDate = subMonths(now, 6);
  } else if (timeframe === '9M') {
    startDate = subMonths(now, 9);
  } else if (timeframe === '1Y') {
    startDate = subMonths(now, 12);
  } else {
    // YTD
    startDate = startOfYear(now);
    if (differenceInDays(now, startDate) < 30) {
      startDate = subMonths(now, 1);
    }
  }

  const totalDays = Math.max(1, differenceInDays(now, startDate));
  const points: TimePoint[] = [];

  let stepDays = 1;
  if (granularity === 'weekly') stepDays = 7;
  else if (granularity === 'bi-weekly') stepDays = 14;

  // To prevent rendering too many DOM nodes on 1Y daily, step every 2 days if totalDays > 180 and daily
  const effectiveStepDays = granularity === 'daily' && totalDays > 180 ? 2 : stepDays;

  let current = new Date(startDate);
  let curKey = toDayKeyFast(current);
  while (curKey < todayKey) {
    points.push({
      date: new Date(current),
      label: format(current, 'MMM d'),
      month: format(current, 'MMM'),
      dayKey: curKey,
      timestamp: current.getTime(),
    });
    current = new Date(current.getTime() + effectiveStepDays * 24 * 60 * 60 * 1000);
    curKey = toDayKeyFast(current);
  }

  // Ensure current date (today) is the final point without duplicating today
  points.push({
    date: new Date(now),
    label: format(now, 'MMM d'),
    month: format(now, 'MMM'),
    dayKey: todayKey,
    timestamp: now.getTime(),
  });

  return points;
}

/**
 * Generates balance curve points for an account or group of accounts given timeframe,
 * granularity, optional real snapshots, and (for cash/credit accounts) real transactions.
 */
export function generateAccountTrajectory(
  currentBalance: number,
  timeframe: 'YTD' | '3M' | '6M' | '9M' | '1Y',
  granularity: PlotGranularity,
  growthProfile: 'moderate' | 'cash' | 'aggressive' = 'moderate',
  seedOffset: number = 0,
  transactions?: any[],
  selectedAccountId?: string,
  selectedAccountName?: string,
  options?: TrajectoryOptions
) {
  const intervals = getTimeframeIntervals(timeframe, granularity);
  const now = new Date();
  const nowTimestamp = now.getTime();
  const todayKey = toDayKeyFast(now);

  // Approximate growth drift rate over 1 year for unbacked historical estimates
  let annualizedDrift = 0.08; // 8% annual for retirement/moderate
  let volatility = 0.015;
  if (growthProfile === 'cash') {
    annualizedDrift = 0.035; // 3.5% APY
    volatility = 0.005;
  } else if (growthProfile === 'aggressive') {
    annualizedDrift = 0.14; // 14%
    volatility = 0.025;
  }

  // Only reconstruct balances from cash-flow tx.amount on cash/credit accounts unless overridden.
  // Investment & retirement accounts hold securities whose value changes with market prices, not just cash txs.
  const shouldReconstructFromTx = options?.reconstructFromTransactions ?? (growthProfile === 'cash');

  // Normalize optional real historical snapshots sorted ascending
  const sortedSnapshots = (options?.snapshots || [])
    .filter((s) => s && s.date && Number.isFinite(Number(s.balance)))
    .map((s) => ({ date: String(s.date).slice(0, 10), balance: Number(s.balance) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const earliestSnapshot = sortedSnapshots.length > 0 ? sortedSnapshots[0] : null;

  // Filter relevant transactions only if cash-flow reconstruction is enabled
  let relevantTx: any[] = [];
  if (shouldReconstructFromTx && transactions && Array.isArray(transactions) && transactions.length > 0) {
    if (selectedAccountId && selectedAccountId !== 'all') {
      const lowerName = (selectedAccountName || '').toLowerCase();
      relevantTx = transactions.filter((tx) => {
        if (tx.accountId != null && tx.accountId !== '') {
          return String(tx.accountId) === String(selectedAccountId);
        }
        if (tx.accountName && lowerName) {
          return String(tx.accountName).toLowerCase() === lowerName;
        }
        return false;
      });
    } else {
      relevantTx = transactions;
    }
  }

  const parseLocalTxDate = (dStr: string) =>
    new Date(String(dStr).includes('T') ? dStr : `${dStr}T12:00:00`);

  const parsedTx: Array<{ date: Date; dayKey: string; amount: number }> = [];
  for (let i = 0; i < relevantTx.length; i++) {
    const tx = relevantTx[i];
    if (!tx?.date) continue;
    const rawStr = String(tx.date);
    // Fast path for ISO YYYY-MM-DD strings without full date-fns format()
    let dayKey: string;
    let d: Date;
    if (rawStr.length >= 10 && rawStr[4] === '-' && rawStr[7] === '-' && !rawStr.includes('T')) {
      dayKey = rawStr.slice(0, 10);
      d = new Date(`${dayKey}T12:00:00`);
      if (isNaN(d.getTime())) continue;
    } else {
      d = parseLocalTxDate(rawStr);
      if (isNaN(d.getTime())) continue;
      dayKey = toDayKeyFast(d);
    }
    parsedTx.push({
      date: d,
      dayKey,
      amount: Number(tx.amount) || 0,
    });
  }

  // Sort ascending by dayKey once and build prefix sums for O(log N) interval range queries
  parsedTx.sort((a, b) => (a.dayKey < b.dayKey ? -1 : a.dayKey > b.dayKey ? 1 : 0));

  const prefixSums = new Float64Array(parsedTx.length + 1);
  for (let i = 0; i < parsedTx.length; i++) {
    prefixSums[i + 1] = prefixSums[i] + parsedTx[i].amount;
  }

  const lowerBound = (targetKey: string): number => {
    let lo = 0;
    let hi = parsedTx.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (parsedTx[mid].dayKey < targetKey) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const upperBound = (targetKey: string): number => {
    let lo = 0;
    let hi = parsedTx.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (parsedTx[mid].dayKey <= targetKey) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const earliestTxDate: Date | null = parsedTx.length > 0 ? parsedTx[0].date : null;
  const earliestTxDayKey: string | null = parsedTx.length > 0 ? parsedTx[0].dayKey : null;

  // Anchor point for transaction reconstruction (prefer earliest snapshot if earlier than today)
  const txAnchorDayKey = earliestSnapshot && earliestSnapshot.date < todayKey ? earliestSnapshot.date : todayKey;
  const txAnchorBalance = earliestSnapshot && earliestSnapshot.date < todayKey ? earliestSnapshot.balance : currentBalance;
  const anchorUpperIdx = parsedTx.length > 0 ? upperBound(txAnchorDayKey) : 0;

  // Balance right before the earliest known data point (for unbacked earlier dates)
  let fallbackAnchorDate: Date = earliestSnapshot && earliestSnapshot.date < todayKey
    ? parseLocalTxDate(earliestSnapshot.date)
    : now;
  let fallbackAnchorBalance: number = txAnchorBalance;

  if (shouldReconstructFromTx && earliestTxDayKey && earliestTxDate && earliestTxDayKey <= txAnchorDayKey) {
    const startIdx = lowerBound(earliestTxDayKey);
    const sumSinceEarliest = prefixSums[anchorUpperIdx] - prefixSums[startIdx];
    fallbackAnchorDate = earliestTxDate;
    fallbackAnchorBalance = txAnchorBalance - sumSinceEarliest;
  }

  let snapPtr = 0;

  return intervals.map((pt) => {
    const daysAgo = Math.max(0, (nowTimestamp - pt.timestamp) / (1000 * 60 * 60 * 24));
    const ptDayKey = pt.dayKey;

    // 1. Today's point always matches exact currentBalance
    if (daysAgo < 0.1 || ptDayKey >= todayKey) {
      return {
        date: pt.date,
        month: pt.month,
        label: pt.label,
        amount: currentBalance,
        value: currentBalance,
      };
    }

    // 2. Real stored balance snapshots take priority for any date on/after earliest snapshot
    if (earliestSnapshot && ptDayKey >= earliestSnapshot.date) {
      while (snapPtr + 1 < sortedSnapshots.length && sortedSnapshots[snapPtr + 1].date <= ptDayKey) {
        snapPtr++;
      }
      const rounded = Number(sortedSnapshots[snapPtr].balance.toFixed(2));
      return {
        date: pt.date,
        month: pt.month,
        label: pt.label,
        amount: rounded,
        value: rounded,
      };
    }

    // 3. Reconstruct from transactions (cash/credit accounts only) back to earliestTxDayKey via O(log N) prefix sum
    if (shouldReconstructFromTx && parsedTx.length > 0 && earliestTxDayKey && ptDayKey >= earliestTxDayKey) {
      const afterPtIdx = upperBound(ptDayKey);
      const sumBetween = anchorUpperIdx > afterPtIdx ? prefixSums[anchorUpperIdx] - prefixSums[afterPtIdx] : 0;
      const reconstructed = Number((txAnchorBalance - sumBetween).toFixed(2));
      return {
        date: pt.date,
        month: pt.month,
        label: pt.label,
        amount: reconstructed,
        value: reconstructed,
      };
    }

    // 4. Unbacked earlier dates: smooth compound drift anchored to fallbackAnchorBalance
    const anchorDaysAgo = Math.max(0, (fallbackAnchorDate.getTime() - pt.timestamp) / (1000 * 60 * 60 * 24));
    const yearsAgo = anchorDaysAgo / 365.25;
    const baseTrend = 1 / Math.pow(1 + annualizedDrift, yearsAgo);
    const driftMagnitude = Math.max(0, 1 - baseTrend);

    const wavePhase = (anchorDaysAgo / 14) + seedOffset;
    const rawWave = (Math.sin(wavePhase * 1.2) * 0.65 + Math.sin(wavePhase * 1.8) * 0.35) * volatility;
    const easeIn = Math.min(1, anchorDaysAgo / 28);
    const smoothGate = easeIn * easeIn;
    const maxAllowedWave = driftMagnitude * 0.45;
    const boundedWave = Math.max(-maxAllowedWave, Math.min(maxAllowedWave, rawWave * smoothGate));

    const driftFactor = baseTrend + boundedWave;
    const amount = Number((fallbackAnchorBalance * Math.max(0.1, driftFactor)).toFixed(2));

    return {
      date: pt.date,
      month: pt.month,
      label: pt.label,
      amount,
      value: amount,
    };
  });
}

export interface RealSparklinePoint {
  date: string;
  label: string;
  value: number;
}

export interface RealSparklineResult {
  points: RealSparklinePoint[];
  isRealData: boolean;
  spanLabel: string;
}

/**
 * Builds a strictly data-backed historical balance curve for KPI sparklines using:
 *  1) Real stored daily balance snapshots (`account_balance_snapshots`), and
 *  2) Exact transaction back-calculation (for cash / credit-card accounts only).
 * Never fabricates synthetic compound growth drift for unbacked dates.
 */
export function buildRealBalanceSparklineSeries({
  currentBalance,
  timeframe,
  snapshots = [],
  transactions = [],
  reconstructFromTransactions = false,
  baselineOffset = 0,
}: {
  currentBalance: number;
  timeframe: '3M' | '6M' | '9M' | 'YTD' | '1Y' | 'ALL';
  snapshots?: AccountSnapshotPoint[];
  transactions?: any[];
  reconstructFromTransactions?: boolean;
  baselineOffset?: number;
}): RealSparklineResult {
  const now = new Date();
  const todayKey = toDayKeyFast(now);

  const parseDayKey = (key: string) => new Date(`${key}T12:00:00`);
  const formatPointLabel = (key: string, includeYear: boolean) => {
    if (key === todayKey) return 'Today';
    const d = parseDayKey(key);
    if (isNaN(d.getTime())) return key;
    return format(d, includeYear ? 'MMM d, yy' : 'MMM d');
  };

  // 1. Normalize real stored snapshots (shifted by optional baselineOffset e.g. rental equity)
  const snapMap = new Map<string, number>();
  for (const s of snapshots) {
    if (!s?.date) continue;
    const key = String(s.date).slice(0, 10);
    const val = Number(s.balance);
    if (key.length === 10 && Number.isFinite(val)) {
      snapMap.set(key, val + baselineOffset);
    }
  }
  const sortedSnaps = Array.from(snapMap.entries())
    .map(([date, balance]) => ({ date, balance }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const earliestSnap = sortedSnaps.length > 0 ? sortedSnaps[0] : null;

  // 2. Parse transactions for exact backward balance reconstruction (cash / credit only)
  const parsedTx: Array<{ dayKey: string; amount: number }> = [];
  if (reconstructFromTransactions && Array.isArray(transactions) && transactions.length > 0) {
    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      if (!tx?.date) continue;
      const raw = String(tx.date);
      let dayKey: string;
      if (raw.length >= 10 && raw[4] === '-' && raw[7] === '-' && !raw.includes('T')) {
        dayKey = raw.slice(0, 10);
      } else {
        const d = new Date(raw.includes('T') ? raw : `${raw}T12:00:00`);
        if (isNaN(d.getTime())) continue;
        dayKey = toDayKeyFast(d);
      }
      const amt = Number(tx.amount);
      if (Number.isFinite(amt)) {
        parsedTx.push({ dayKey, amount: amt });
      }
    }
    parsedTx.sort((a, b) => (a.dayKey < b.dayKey ? -1 : a.dayKey > b.dayKey ? 1 : 0));
  }

  const prefixSums = new Float64Array(parsedTx.length + 1);
  for (let i = 0; i < parsedTx.length; i++) {
    prefixSums[i + 1] = prefixSums[i] + parsedTx[i].amount;
  }
  const upperBound = (targetKey: string): number => {
    let lo = 0;
    let hi = parsedTx.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (parsedTx[mid].dayKey <= targetKey) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  const earliestTxKey = parsedTx.length > 0 ? parsedTx[0].dayKey : null;
  const txAnchorKey = earliestSnap && earliestSnap.date < todayKey ? earliestSnap.date : todayKey;
  const txAnchorBalance = earliestSnap && earliestSnap.date < todayKey ? earliestSnap.balance : currentBalance;
  const anchorUpperIdx = parsedTx.length > 0 ? upperBound(txAnchorKey) : 0;

  // Determine earliest truly data-backed date
  const candidateStarts: string[] = [];
  if (earliestSnap) candidateStarts.push(earliestSnap.date);
  if (reconstructFromTransactions && earliestTxKey && earliestTxKey <= txAnchorKey) {
    candidateStarts.push(earliestTxKey);
  }
  candidateStarts.sort();
  const earliestRealDate = candidateStarts[0] ?? todayKey;

  if (earliestRealDate >= todayKey) {
    return {
      points: [{ date: todayKey, label: 'Today', value: currentBalance }],
      isRealData: false,
      spanLabel: timeframe,
    };
  }

  // Target window start date based on user-selected timeframe
  let targetStartKey = earliestRealDate;
  if (timeframe === '3M') {
    targetStartKey = toDayKeyFast(subMonths(now, 3));
  } else if (timeframe === '6M') {
    targetStartKey = toDayKeyFast(subMonths(now, 6));
  } else if (timeframe === '9M') {
    targetStartKey = toDayKeyFast(subMonths(now, 9));
  } else if (timeframe === 'YTD') {
    targetStartKey = toDayKeyFast(startOfYear(now));
  } else if (timeframe === '1Y') {
    targetStartKey = toDayKeyFast(subMonths(now, 12));
  }

  const effectiveStartKey = targetStartKey > earliestRealDate ? targetStartKey : earliestRealDate;
  const startDateObj = parseDayKey(effectiveStartKey);
  const totalDays = Math.max(1, differenceInDays(now, startDateObj));

  // Sample 24..56 crisp real calendar dates across [effectiveStartKey, todayKey]
  const sampleCount = Math.min(52, Math.max(12, totalDays));
  const stepMs = (now.getTime() - startDateObj.getTime()) / sampleCount;

  const sampleKeysSet = new Set<string>();
  sampleKeysSet.add(effectiveStartKey);
  for (let i = 1; i < sampleCount; i++) {
    sampleKeysSet.add(toDayKeyFast(new Date(startDateObj.getTime() + stepMs * i)));
  }
  // Always include every real snapshot date inside the window so exact daily balances appear
  for (const s of sortedSnaps) {
    if (s.date >= effectiveStartKey && s.date <= todayKey) {
      sampleKeysSet.add(s.date);
    }
  }
  sampleKeysSet.add(todayKey);

  const sortedSampleKeys = Array.from(sampleKeysSet).sort();
  const includeYear = totalDays > 330 || effectiveStartKey.slice(0, 4) !== todayKey.slice(0, 4);

  const points: RealSparklinePoint[] = [];
  let snapPtr = 0;

  for (const key of sortedSampleKeys) {
    if (key >= todayKey) {
      points.push({ date: todayKey, label: 'Today', value: currentBalance });
      continue;
    }

    if (earliestSnap && key >= earliestSnap.date) {
      while (snapPtr + 1 < sortedSnaps.length && sortedSnaps[snapPtr + 1].date <= key) {
        snapPtr++;
      }
      points.push({
        date: key,
        label: formatPointLabel(key, includeYear),
        value: Number(sortedSnaps[snapPtr].balance.toFixed(2)),
      });
      continue;
    }

    if (reconstructFromTransactions && parsedTx.length > 0 && earliestTxKey && key >= earliestTxKey) {
      const afterIdx = upperBound(key);
      const sumBetween = anchorUpperIdx > afterIdx ? prefixSums[anchorUpperIdx] - prefixSums[afterIdx] : 0;
      points.push({
        date: key,
        label: formatPointLabel(key, includeYear),
        value: Number((txAnchorBalance - sumBetween).toFixed(2)),
      });
    }
  }

  if (points.length < 2) {
    return {
      points: [{ date: todayKey, label: 'Today', value: currentBalance }],
      isRealData: false,
      spanLabel: timeframe,
    };
  }

  // Truthful span label: if actual data spans materially less than the selected window, show real span
  const expectedDays =
    timeframe === '1Y'
      ? 365
      : timeframe === '9M'
        ? 274
        : timeframe === '6M'
          ? 182
          : timeframe === '3M'
            ? 91
            : timeframe === 'YTD'
              ? Math.max(1, differenceInDays(now, startOfYear(now)))
              : totalDays;

  let spanLabel: string = timeframe;
  if (timeframe !== 'ALL' && totalDays < expectedDays * 0.78) {
    if (totalDays >= 45) {
      spanLabel = `${Math.max(2, Math.round(totalDays / 30.44))}M`;
    } else {
      spanLabel = `${totalDays}D`;
    }
  }

  return {
    points,
    isRealData: true,
    spanLabel,
  };
}

export interface PlotGranularityBarProps {
  granularity: PlotGranularity;
  onChange: (opt: PlotGranularity) => void;
  className?: string;
  themeColor?: string;
  colorCardId?: string;
  defaultColorId?: GraphColorId;
  colorLabel?: string;
}

const GRANULARITY_PILL_OPTIONS = GRANULARITY_OPTIONS.map((opt) => ({
  id: opt.id,
  label: opt.label,
  title: `Plot graph at ${opt.label.toLowerCase()} intervals`,
}));

export const PlotGranularityBar: React.FC<PlotGranularityBarProps> = ({
  granularity,
  onChange,
  className,
  themeColor = 'emerald',
  colorCardId,
  defaultColorId = 'emerald',
  colorLabel,
}) => {
  const accentTextClass =
    themeColor === 'rose'
      ? 'text-[var(--pf-neg-ink)]'
      : themeColor === 'blue' || themeColor === 'indigo'
      ? 'text-[var(--pf-accent-ink)]'
      : themeColor === 'amber'
      ? 'text-[var(--pf-ochre-ink)]'
      : 'text-[var(--pf-pos-ink)]';

  return (
    <div className={clsx("flex flex-wrap @card-wide:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs shrink-0 select-none min-w-0", className)}>
      <div className="flex items-center gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 text-[var(--pf-ink-sec)] font-medium shrink-0">
          <SlidersHorizontal className={clsx("w-3.5 h-3.5 shrink-0", accentTextClass)} />
          <span className="hidden @card-narrow:inline text-[11px] ui-trim">Granularity</span>
        </div>
        {colorCardId && (
          <ChartColorPicker
            cardId={colorCardId}
            defaultColorId={defaultColorId}
            label={colorLabel}
          />
        )}
      </div>
      <div className="max-w-full overflow-x-auto no-scrollbar shrink-0">
        <SegmentedPillControl
          options={GRANULARITY_PILL_OPTIONS}
          value={granularity}
          onChange={onChange}
          accentColor={themeColor}
          ariaLabel="Plot granularity"
        />
      </div>
    </div>
  );
};

/**
 * Formats the earliest observed snapshot date as "History since MMM YYYY"
 * so charts transparently label real snapshot coverage.
 */
export function formatSnapshotStartLabel(
  snapshots: Array<{ date?: string }> | undefined | null
): string | null {
  if (!snapshots || snapshots.length === 0) return null;
  let earliest = '';
  for (const s of snapshots) {
    const d = String(s?.date || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && (!earliest || d < earliest)) {
      earliest = d;
    }
  }
  if (!earliest) return null;
  const [y, m] = earliest.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  if (Number.isNaN(dt.getTime())) return null;
  const label = dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  return `History since ${label}`;
}

export interface NetWorthMomReconciliation {
  cashDelta: number;
  investDelta: number;
  debtPaydown: number;
  otherDelta: number;
  totalDelta: number;
  hasRealBaseline: boolean;
}

/**
 * Computes a month-over-month Net Worth reconciliation across
 * Cash Δ, Investments Δ, Debt Paydown, and Other/Property Δ using real snapshots.
 */
export function computeNetWorthMomReconciliation(params: {
  accounts: any[];
  snapshots: Array<{ accountId: string; date: string; balance: number }>;
  getCategory: (account: any) => string;
  isLiability: (account: any) => boolean;
  currentNetWorth: number;
}): NetWorthMomReconciliation | null {
  const { accounts, snapshots, getCategory, isLiability, currentNetWorth } = params;
  if (!snapshots || snapshots.length === 0 || accounts.length === 0) return null;

  const now = new Date();
  const cutoff = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  const cutoffKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;

  // Group snapshots by accountId sorted ascending
  const snapsByAcc = new Map<string, Array<{ date: string; balance: number }>>();
  for (const s of snapshots) {
    const id = String(s.accountId);
    const d = String(s.date || '').slice(0, 10);
    if (!d) continue;
    const arr = snapsByAcc.get(id) || [];
    arr.push({ date: d, balance: Number(s.balance) || 0 });
    snapsByAcc.set(id, arr);
  }

  let hasRealBaseline = false;
  let cashDelta = 0;
  let investDelta = 0;
  let debtPaydown = 0;
  let otherDelta = 0;

  for (const acc of accounts) {
    const id = String(acc?.id);
    const arr = snapsByAcc.get(id);
    if (!arr || arr.length === 0) continue;
    arr.sort((a, b) => a.date.localeCompare(b.date));

    // Find latest snapshot <= cutoffKey; otherwise earliest snapshot strictly older than today
    let prev = arr[0];
    for (const s of arr) {
      if (s.date <= cutoffKey) prev = s;
    }
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (prev.date >= todayKey) continue;

    hasRealBaseline = true;
    const curBal = Number(acc?.balance) || 0;
    const cat = getCategory(acc);

    if (isLiability(acc)) {
      // Positive debtPaydown means debt shrank (good for net worth)
      debtPaydown += Math.abs(prev.balance) - Math.abs(curBal);
    } else if (cat === 'cash') {
      cashDelta += curBal - prev.balance;
    } else if (cat === 'investment_taxable' || cat === 'investment_retirement') {
      investDelta += curBal - prev.balance;
    } else {
      otherDelta += curBal - prev.balance;
    }
  }

  if (!hasRealBaseline) return null;

  const totalDelta = cashDelta + investDelta + debtPaydown + otherDelta;

  return {
    cashDelta,
    investDelta,
    debtPaydown,
    otherDelta,
    totalDelta,
    hasRealBaseline,
  };
}


