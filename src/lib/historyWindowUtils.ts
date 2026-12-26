/**
 * Shared Progressive Historical Lookback Engine (`3M → 6M → 9M → 12M`)
 *
 * Computes deterministic, outlier-resistant lookback milestones for transaction-
 * and cash-backed cards whenever linked feeds cannot retrieve a full 12 months
 * of history, while keeping disconnected/demo mode and Investment/Retirement/Net
 * Worth scopes at full range.
 */

export const DYNAMIC_LOOKBACK_MILESTONES = [3, 6, 9, 12] as const;

export type DynamicLookbackMonths = (typeof DYNAMIC_LOOKBACK_MILESTONES)[number];
export type DynamicTimeframeId = '3M' | '6M' | '9M' | 'YTD' | '1Y';
export type DynamicLookbackTimeframeId = '3M' | '6M' | '9M' | '1Y';
export type DynamicLookbackPillId = '3' | '6' | '9' | '12';

export interface HistoryWindowProfile {
  /** Calendar months effectively covered inside the trailing 12M window (1..12) */
  coveredMonths: number;
  /** Exact distinct YYYY-MM calendar months containing real records inside trailing 12M */
  activeDataMonths: number;
  /** Earliest valid YYYY-MM-DD date seen within the scope, or null */
  earliestDate: string | null;
  /** Progressively unlocked milestone tiers (`[3]`, `[3,6]`, `[3,6,9]`, or `[3,6,9,12]`) */
  unlockedTiers: readonly DynamicLookbackMonths[];
  /** Highest unlocked milestone tier (`3 | 6 | 9 | 12`) */
  maxTier: DynamicLookbackMonths;
  /** Canonical default window (`=== maxTier`) */
  defaultTier: DynamicLookbackMonths;
  /** Timeframe ID corresponding to `defaultTier` (`'3M' | '6M' | '9M' | '1Y'`) */
  defaultTimeframe: DynamicLookbackTimeframeId;
  /** True once a full 12-month history milestone is reached (or in demo mode) */
  isFullYear: boolean;
  /** True when backed by live connected bank/account feeds */
  isLiveMode: boolean;
}

export interface ParsedLocalDateKey {
  date: Date;
  dayKey: string;
  monthKey: string;
  year: number;
  month: number; // 0-indexed (0..11)
}

function toDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toMonthKey(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
}

/**
 * Safely parses YYYY-MM-DD or ISO timestamps into a normalized noon local Date
 * and canonical keys, rejecting invalid, pre-2000, or future-anomalous dates.
 */
export function parseDateKeyLocal(
  raw?: string | null,
  now: Date = new Date()
): ParsedLocalDateKey | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const d = trimmed.includes('T')
    ? new Date(trimmed)
    : new Date(`${trimmed.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;

  const year = d.getFullYear();
  if (year < 2000) return null;

  // Reject future-dated anomalies beyond a 2-day TZ buffer
  const maxReasonableMs = now.getTime() + 2 * 86400000;
  if (d.getTime() > maxReasonableMs) return null;

  const month = d.getMonth();
  return {
    date: d,
    dayKey: toDayKey(d),
    monthKey: toMonthKey(year, month),
    year,
    month,
  };
}

/**
 * Maps covered calendar months (1..12) to progressive milestone tiers (`3M → 6M → 9M → 12M`).
 */
export function resolveUnlockedTiers(coveredMonths: number): readonly DynamicLookbackMonths[] {
  if (coveredMonths >= 12) return [3, 6, 9, 12];
  if (coveredMonths >= 9) return [3, 6, 9];
  if (coveredMonths >= 6) return [3, 6];
  return [3];
}

export function monthsToTimeframeId(months: DynamicLookbackMonths): DynamicLookbackTimeframeId {
  switch (months) {
    case 3:
      return '3M';
    case 6:
      return '6M';
    case 9:
      return '9M';
    case 12:
    default:
      return '1Y';
  }
}

export function timeframeIdToMonths(
  tf: DynamicTimeframeId,
  now: Date = new Date()
): number {
  switch (tf) {
    case '3M':
      return 3;
    case '6M':
      return 6;
    case '9M':
      return 9;
    case '1Y':
      return 12;
    case 'YTD':
    default:
      return Math.max(1, now.getMonth() + 1);
  }
}

function buildProfileFromCoveredMonths(
  coveredMonths: number,
  activeDataMonths: number,
  earliestDate: string | null,
  isLiveMode: boolean
): HistoryWindowProfile {
  const safeCovered = Math.max(1, Math.min(12, Math.floor(coveredMonths)));
  const unlockedTiers = resolveUnlockedTiers(safeCovered);
  const maxTier = unlockedTiers[unlockedTiers.length - 1];
  return {
    coveredMonths: safeCovered,
    activeDataMonths: Math.max(0, Math.min(12, activeDataMonths)),
    earliestDate,
    unlockedTiers,
    maxTier,
    defaultTier: maxTier,
    defaultTimeframe: monthsToTimeframeId(maxTier),
    isFullYear: safeCovered >= 12,
    isLiveMode,
  };
}

export function buildFullYearProfile(isLiveMode: boolean = false): HistoryWindowProfile {
  return buildProfileFromCoveredMonths(12, 12, null, isLiveMode);
}

/**
 * Computes progressive lookback milestones from transaction history within the trailing
 * 12 calendar months. Includes outlier protection and a 1st-of-month grace rule.
 */
export function computeTransactionHistoryProfile({
  transactions = [],
  isLiveMode = true,
  now = new Date(),
  filterFn,
}: {
  transactions?: any[];
  isLiveMode?: boolean;
  now?: Date;
  filterFn?: (tx: any) => boolean;
}): HistoryWindowProfile {
  if (!isLiveMode) {
    return buildFullYearProfile(false);
  }

  const curY = now.getFullYear();
  const curM = now.getMonth();
  const trailingStart = new Date(curY, curM - 11, 1, 0, 0, 0, 0);
  const endOfCurrentMonth = new Date(curY, curM + 1, 0, 23, 59, 59, 999);

  const currentMonthKey = toMonthKey(curY, curM);
  const prevMonthDate = new Date(curY, curM - 1, 1);
  const prevMonthKey = toMonthKey(prevMonthDate.getFullYear(), prevMonthDate.getMonth());

  const distinctTrailingMonths = new Set<string>();
  let earliestDate: string | null = null;

  for (let i = 0; i < transactions.length; i++) {
    const tx = transactions[i];
    if (!tx) continue;
    if (filterFn && !filterFn(tx)) continue;

    const parsed = parseDateKeyLocal(tx.date, now);
    if (!parsed) continue;
    if (parsed.date < trailingStart || parsed.date > endOfCurrentMonth) continue;

    distinctTrailingMonths.add(parsed.monthKey);
    if (earliestDate === null || parsed.dayKey < earliestDate) {
      earliestDate = parsed.dayKey;
    }
  }

  const activeDataMonths = distinctTrailingMonths.size;
  if (activeDataMonths === 0) {
    return buildProfileFromCoveredMonths(1, 0, null, true);
  }

  // 1st-of-month grace rule: during the first 7 days of a new month before transactions post,
  // don't drop a milestone tier if the immediately preceding month had data.
  const applyNewMonthGrace =
    now.getDate() <= 7 &&
    !distinctTrailingMonths.has(currentMonthKey) &&
    distinctTrailingMonths.has(prevMonthKey);

  const coveredMonths = Math.min(12, activeDataMonths + (applyNewMonthGrace ? 1 : 0));
  return buildProfileFromCoveredMonths(coveredMonths, activeDataMonths, earliestDate, true);
}

/**
 * Computes progressive lookback milestones from real balance snapshots plus (when enabled)
 * backward transaction reconstruction for cash / spending accounts.
 */
export function computeBalanceHistoryProfile({
  transactions = [],
  snapshots = [],
  reconstructFromTransactions = true,
  isLiveMode = true,
  now = new Date(),
}: {
  transactions?: any[];
  snapshots?: Array<{ date: string; balance: number }>;
  reconstructFromTransactions?: boolean;
  isLiveMode?: boolean;
  now?: Date;
}): HistoryWindowProfile {
  if (!isLiveMode) {
    return buildFullYearProfile(false);
  }

  const curY = now.getFullYear();
  const curM = now.getMonth();
  const trailingStart = new Date(curY, curM - 11, 1, 0, 0, 0, 0);
  const endOfCurrentMonth = new Date(curY, curM + 1, 0, 23, 59, 59, 999);

  const currentMonthKey = toMonthKey(curY, curM);
  const prevMonthDate = new Date(curY, curM - 1, 1);
  const prevMonthKey = toMonthKey(prevMonthDate.getFullYear(), prevMonthDate.getMonth());

  let earliestTrailingParsed: ParsedLocalDateKey | null = null;
  const activeMonths = new Set<string>();

  for (let i = 0; i < snapshots.length; i++) {
    const s = snapshots[i];
    if (!s?.date || !Number.isFinite(Number(s.balance))) continue;
    const parsed = parseDateKeyLocal(s.date, now);
    if (!parsed) continue;
    if (parsed.date >= trailingStart && parsed.date <= endOfCurrentMonth) {
      activeMonths.add(parsed.monthKey);
      if (!earliestTrailingParsed || parsed.dayKey < earliestTrailingParsed.dayKey) {
        earliestTrailingParsed = parsed;
      }
    }
  }

  if (reconstructFromTransactions && Array.isArray(transactions)) {
    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      if (!tx?.date) continue;
      const parsed = parseDateKeyLocal(tx.date, now);
      if (!parsed) continue;
      if (parsed.date >= trailingStart && parsed.date <= endOfCurrentMonth) {
        activeMonths.add(parsed.monthKey);
        if (!earliestTrailingParsed || parsed.dayKey < earliestTrailingParsed.dayKey) {
          earliestTrailingParsed = parsed;
        }
      }
    }
  }

  const activeDataMonths = activeMonths.size;
  if (activeDataMonths === 0 || !earliestTrailingParsed) {
    return buildProfileFromCoveredMonths(1, 0, null, true);
  }

  const applyNewMonthGrace =
    now.getDate() <= 7 &&
    !activeMonths.has(currentMonthKey) &&
    activeMonths.has(prevMonthKey);

  const coveredMonths = Math.max(1, Math.min(12, activeDataMonths + (applyNewMonthGrace ? 1 : 0)));

  return buildProfileFromCoveredMonths(
    coveredMonths,
    activeDataMonths,
    earliestTrailingParsed.dayKey,
    true
  );
}

/**
 * Clamps a timeframe preference to the profile's unlocked milestone tiers.
 * By default omits 'YTD' on dynamic-lookback cards (`allowYtd = false`).
 */
export function clampTimeframeToProfile(
  selected: DynamicTimeframeId,
  profile: HistoryWindowProfile,
  options?: { allowYtd?: boolean }
): DynamicTimeframeId {
  const allowYtd = options?.allowYtd ?? false;
  if (selected === 'YTD') {
    if (!allowYtd) return profile.defaultTimeframe;
    return profile.isFullYear ? 'YTD' : profile.defaultTimeframe;
  }

  const requestedMonths = timeframeIdToMonths(selected) as DynamicLookbackMonths;
  if ((profile.unlockedTiers as readonly number[]).includes(requestedMonths)) {
    return selected;
  }
  return profile.defaultTimeframe;
}

/**
 * Clamps a requested lookback window (`3 | 6 | 9 | 12 | 'auto'`) to unlocked tiers.
 */
export function clampLookbackMonthsToProfile(
  selected: DynamicLookbackMonths | 'auto',
  profile: HistoryWindowProfile
): DynamicLookbackMonths {
  if (selected === 'auto') {
    return profile.defaultTier;
  }
  if ((profile.unlockedTiers as readonly number[]).includes(selected)) {
    return selected;
  }
  return profile.defaultTier;
}

/**
 * Generates truthful, non-hardcoded labels for dynamic trailing lookback windows.
 */
export function formatLookbackWindowLabel(
  months: number,
  style: 'short' | 'avg' | 'total' | 'burn_footer' | 'long_avg'
): string {
  const safeMonths = Math.max(1, Math.round(months));
  switch (style) {
    case 'short':
      return `${safeMonths}M`;
    case 'avg':
      return `${safeMonths}M Avg`;
    case 'total':
      return `${safeMonths}M Total`;
    case 'burn_footer':
      return safeMonths >= 12 ? '1-yr' : `${safeMonths}-mo`;
    case 'long_avg':
      return safeMonths >= 12 ? '1-Year Monthly Avg' : `${safeMonths}-Mo Monthly Avg`;
  }
}
