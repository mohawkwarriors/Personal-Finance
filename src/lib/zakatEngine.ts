import {
  getAccountCategory,
  getAccountOwnership,
  getActiveOwnerProfiles,
  matchOwnerByPayrollDescription,
  type AccountCategory,
  type AccountClassificationMap,
  type AccountOwnership,
  type AccountOwnershipMap,
  type OwnerProfiles,
} from './accountClassification';
import { isTrueIncomeTransaction } from './transactionUtils';
import {
  getActiveYearRecord,
  getTodayIsoDate,
  type ZakatAccountRule,
  type ZakatEarnerPayConfig,
  type ZakatLockedAccountLine,
  type ZakatLockedSnapshot,
  type ZakatLunarAnniversary,
  type ZakatStore,
  type ZakatTaxRates,
  type ZakatYearRecord,
} from './zakatStorage';

export const TROY_OUNCE_GRAMS = 31.1034768;

/** Fallback spot prices (USD/gram) used only before live API responds or if offline with no cache */
export const FALLBACK_SPOT_PRICES = {
  goldPerGram: 95.0,
  silverPerGram: 1.1,
  fxRates: {
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    CAD: 1.38,
    AUD: 1.54,
    JPY: 152.0,
    CHF: 0.88,
    INR: 84.0,
    PKR: 278.0,
    SAR: 3.75,
    AED: 3.67,
    QAR: 3.64,
    KWD: 0.308,
    BHD: 0.376,
    OMR: 0.385,
    JOD: 0.709,
    EGP: 49.0,
    TRY: 35.0,
    MYR: 4.45,
    IDR: 15800.0,
    SGD: 1.34,
    BDT: 120.0,
    MXN: 20.0,
    CNY: 7.25,
    HKD: 7.78,
    NZD: 1.68,
    ZAR: 18.2,
    NGN: 1550.0,
    BRL: 5.8,
  } as Record<string, number>,
  cryptoPrices: {} as Record<string, number>,
  source: 'fallback',
  updatedAt: null as string | null,
};

export interface ZakatSpotPrices {
  goldPerGram: number;
  silverPerGram: number;
  /** Exchange rates expressed as 1 USD = X foreign currency (e.g. GBP: 0.79 -> USD = native / 0.79) */
  fxRates: Record<string, number>;
  /** Live USD price per 1 coin keyed by uppercase symbol (e.g. ADA: 0.257) */
  cryptoPrices: Record<string, number>;
  source: string;
  updatedAt: string | null;
  stale?: boolean;
}

export interface ZakatAccountRuleOption {
  rule: ZakatAccountRule;
  label: string;
  shortLabel: string;
  description: string;
}

export const ZAKAT_ACCOUNT_RULE_OPTIONS: readonly ZakatAccountRuleOption[] = [
  {
    rule: 'liquid_full',
    label: 'Liquid Cash (100%)',
    shortLabel: '100% Liquid',
    description: 'Full balance included in Savings.',
  },
  {
    rule: 'taxable_investment',
    label: 'Taxable Stocks (− Cap Gains Tax)',
    shortLabel: '− Cap Gains Tax',
    description: 'Balance minus estimated Fed + State capital gains tax on positive unrealized gains.',
  },
  {
    rule: 'investment_30pct_proxy',
    label: 'Long-Term Equity (30% Proxy)',
    shortLabel: '30% Equity Proxy',
    description: 'Scholarly passive-equity proxy: 30% of market value treated as underlying zakatable current assets.',
  },
  {
    rule: 'hsa_full',
    label: 'HSA (Full Balance)',
    shortLabel: 'HSA 100%',
    description: 'Full HSA balance (cautious standard / banked medical receipts, 0% cap gains tax).',
  },
  {
    rule: 'hsa_net_accessible',
    label: 'HSA (Net Accessible − Tax & 20%)',
    shortLabel: 'HSA Net',
    description: 'Balance minus Federal + State income tax and 20% non-medical early withdrawal penalty.',
  },
  {
    rule: 'retirement_pretax_penalized',
    label: 'Pre-Tax Retirement (− 10% + Income Tax)',
    shortLabel: '− 10% + Inc Tax',
    description: 'Traditional 401(k) / 403(b) / IRA: deducts early withdrawal penalty + Fed & State income tax.',
  },
  {
    rule: 'retirement_pretax_no_penalty',
    label: '457(b) / Penalty-Free (− Income Tax)',
    shortLabel: '− Income Tax Only',
    description: 'Governmental 457(b) or age 59.5+: deducts Fed & State income tax with 0% early penalty.',
  },
  {
    rule: 'retirement_roth',
    label: 'Roth IRA / Roth 401(k)',
    shortLabel: 'Roth',
    description: 'Contributions are tax/penalty-free; if contribution basis is entered, deducts tax + 10% penalty on earnings only.',
  },
  {
    rule: 'debt_deductible',
    label: 'Immediate Debt (−100%)',
    shortLabel: 'Deductible Debt',
    description: 'Immediate short-term debt (e.g. credit cards) deducted from Savings.',
  },
  {
    rule: 'exempt',
    label: 'Excluded / Exempt ($0)',
    shortLabel: 'Exempt',
    description: 'Excluded from Zakat (locked retirement, long-term mortgage/loan, FSA, or unvested equity).',
  },
] as const;

export function getZakatRuleMeta(rule: ZakatAccountRule): ZakatAccountRuleOption {
  return ZAKAT_ACCOUNT_RULE_OPTIONS.find((o) => o.rule === rule) || ZAKAT_ACCOUNT_RULE_OPTIONS[0];
}

// ============================================================================
// Date, NETWORKDAYS & Hijri Lunar Calendar Helpers
// ============================================================================

function parseIsoUtc(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const dt = parseIsoUtc(iso);
  if (!dt || !Number.isFinite(deltaDays)) return iso;
  dt.setUTCDate(dt.getUTCDate() + Math.round(deltaDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Exact Excel / Google Sheets NETWORKDAYS(startDate, endDate):
 * Counts weekdays (Monday–Friday) inclusively between startIso and endIso.
 * Returns negative when startIso > endIso (matching Sheets), or 0 when inputs are invalid.
 */
export function countNetworkDays(startIso: string, endIso: string): number {
  const start = parseIsoUtc(startIso);
  const end = parseIsoUtc(endIso);
  if (!start || !end) return 0;

  let sign = 1;
  let a = start;
  let b = end;
  if (start.getTime() > end.getTime()) {
    sign = -1;
    a = end;
    b = start;
  }

  const totalDays = Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
  const fullWeeks = Math.floor(totalDays / 7);
  let weekdays = fullWeeks * 5;
  const remainder = totalDays % 7;
  const startDow = a.getUTCDay(); // 0=Sun..6=Sat
  for (let i = 0; i < remainder; i++) {
    const dow = (startDow + i) % 7;
    if (dow !== 0 && dow !== 6) weekdays += 1;
  }
  const result = sign * weekdays;
  return result === 0 ? 0 : result;
}

export const HIJRI_MONTHS: ReadonlyArray<{ month: number; name: string }> = [
  { month: 1, name: 'Muharram' },
  { month: 2, name: 'Safar' },
  { month: 3, name: "Rabi' al-Awwal" },
  { month: 4, name: "Rabi' al-Thani" },
  { month: 5, name: 'Jumada al-Ula' },
  { month: 6, name: 'Jumada al-Akhirah' },
  { month: 7, name: 'Rajab' },
  { month: 8, name: "Sha'ban" },
  { month: 9, name: 'Ramadan' },
  { month: 10, name: 'Shawwal' },
  { month: 11, name: "Dhu al-Qi'dah" },
  { month: 12, name: 'Dhu al-Hijjah' },
] as const;

let cachedHijriPartsFormatter: Intl.DateTimeFormat | null | undefined;
function getHijriPartsFormatter(): Intl.DateTimeFormat | null {
  if (cachedHijriPartsFormatter !== undefined) return cachedHijriPartsFormatter;
  try {
    cachedHijriPartsFormatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    cachedHijriPartsFormatter = null;
  }
  return cachedHijriPartsFormatter;
}

export interface HijriDateParts {
  year: number;
  month: number;
  day: number;
}

/** Parses a Gregorian ISO YYYY-MM-DD into exact Umm al-Qura Hijri numeric parts */
export function getHijriDateParts(isoDate: string): HijriDateParts | null {
  const dt = parseIsoUtc(isoDate);
  const fmt = getHijriPartsFormatter();
  if (!dt || !fmt) return null;
  try {
    const parts = fmt.formatToParts(dt);
    const y = Number(parts.find((p) => p.type === 'year')?.value);
    const m = Number(parts.find((p) => p.type === 'month')?.value);
    const d = Number(parts.find((p) => p.type === 'day')?.value);
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return { year: y, month: m, day: d };
    }
  } catch {}
  return null;
}

function getOrdinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function formatLunarDayLabel(lunarDay: ZakatLunarAnniversary): string {
  const monthName = HIJRI_MONTHS.find((m) => m.month === lunarDay.month)?.name || `Month ${lunarDay.month}`;
  return `${getOrdinalSuffix(lunarDay.day)} of ${monthName}`;
}

/** Formats a Gregorian ISO date into its Islamic Hijri (Umm al-Qura) date string, e.g. "20 Ramadan 1447 AH" */
export function formatHijriDate(isoDate: string): string {
  const dt = parseIsoUtc(isoDate);
  if (!dt) return '';
  try {
    return new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return '';
  }
}

export interface LunarOccurrence {
  gregorianDate: string;
  hijriYear: number;
  hijriMonth: number;
  hijriDay: number;
  hijriLabel: string;
  daysUntil: number;
}

/**
 * Finds the exact Gregorian ISO date matching `(hijriMonth, hijriDay)` on or after `startIso`
 * using the Umm al-Qura Islamic lunar calendar (gracefully clamping day 30 to day 29 if a lunar
 * month has 29 days in that Hijri year). Zero drift across decades.
 */
export function resolveNextLunarZakatAnniversary(
  lunarDay: ZakatLunarAnniversary,
  fromIsoDate: string = getTodayIsoDate()
): LunarOccurrence | null {
  const baseDt = parseIsoUtc(fromIsoDate);
  if (!baseDt) return null;

  const targetMonth = Math.max(1, Math.min(12, Math.round(lunarDay.month)));
  const targetDay = Math.max(1, Math.min(30, Math.round(lunarDay.day)));

  // Scan up to 380 UTC days (~1.07 lunar years) for exact match; if targetDay === 30 and that
  // month only has 29 days, record day 29 as fallback once the month transitions.
  let day29Fallback: LunarOccurrence | null = null;
  let seenTargetMonth = false;

  for (let offset = 0; offset <= 380; offset++) {
    const candidateIso = addDaysIso(fromIsoDate, offset);
    const hp = getHijriDateParts(candidateIso);
    if (!hp) break;

    if (hp.month === targetMonth) {
      seenTargetMonth = true;
      if (hp.day === targetDay) {
        return {
          gregorianDate: candidateIso,
          hijriYear: hp.year,
          hijriMonth: hp.month,
          hijriDay: hp.day,
          hijriLabel: formatHijriDate(candidateIso),
          daysUntil: offset,
        };
      }
      if (targetDay === 30 && hp.day === 29) {
        day29Fallback = {
          gregorianDate: candidateIso,
          hijriYear: hp.year,
          hijriMonth: hp.month,
          hijriDay: hp.day,
          hijriLabel: formatHijriDate(candidateIso),
          daysUntil: offset,
        };
      }
    } else if (seenTargetMonth && day29Fallback) {
      return day29Fallback;
    }
  }

  return day29Fallback;
}

/** Returns the next `count` annual occurrences of the configured lunar Zakat day */
export function resolveUpcomingLunarOccurrences(
  lunarDay: ZakatLunarAnniversary,
  fromIsoDate: string = getTodayIsoDate(),
  count = 3
): LunarOccurrence[] {
  const out: LunarOccurrence[] = [];
  let cursor = fromIsoDate;
  for (let i = 0; i < count; i++) {
    const next = resolveNextLunarZakatAnniversary(lunarDay, cursor);
    if (!next) break;
    const baseDt = parseIsoUtc(fromIsoDate);
    const targetDt = parseIsoUtc(next.gregorianDate);
    const daysFromOrigin =
      baseDt && targetDt ? Math.round((targetDt.getTime() - baseDt.getTime()) / 86_400_000) : next.daysUntil;
    out.push({ ...next, daysUntil: daysFromOrigin });
    cursor = addDaysIso(next.gregorianDate, 20);
  }
  return out;
}

function isDateOnLunarDay(isoDate: string, target: ZakatLunarAnniversary): boolean {
  const hp = getHijriDateParts(isoDate);
  if (!hp || hp.month !== target.month) return false;
  if (hp.day === target.day) return true;
  if (target.day === 30 && hp.day === 29) {
    // Only treat day 29 as a day-30 match when the lunar month truly ends on day 29
    const nextHp = getHijriDateParts(addDaysIso(isoDate, 1));
    return Boolean(nextHp && nextHp.month !== target.month);
  }
  return false;
}

/**
 * Resolves ALL Gregorian occurrences of `lunarDay` within a given Gregorian year
 * (usually 1, or 2 in double-occurrence years like 2032 for 20th of Ramadan).
 */
export function resolveLunarDaysForGregorianYear(
  lunarDay: ZakatLunarAnniversary,
  gregorianYear: number
): LunarOccurrence[] {
  if (!Number.isFinite(gregorianYear)) return [];
  const y = Math.round(gregorianYear);
  const prefix = `${String(y).padStart(4, '0')}-`;
  const results: LunarOccurrence[] = [];
  let cursor = `${prefix}01-01`;

  for (let i = 0; i < 3; i += 1) {
    const found = resolveNextLunarZakatAnniversary(lunarDay, cursor);
    if (!found || !found.gregorianDate.startsWith(prefix)) break;
    results.push(found);
    cursor = addDaysIso(found.gregorianDate, 20);
  }
  return results;
}

/** Resolves the first Gregorian date of `lunarDay` within a given Gregorian year (e.g. 2026 -> 2026-03-09) */
export function resolveLunarDayForGregorianYear(
  lunarDay: ZakatLunarAnniversary,
  gregorianYear: number
): LunarOccurrence | null {
  const occurrences = resolveLunarDaysForGregorianYear(lunarDay, gregorianYear);
  return occurrences.length > 0 ? occurrences[0] : null;
}

/**
 * Suggests the exact next Hijri lunar anniversary date strictly after `prevZakatDateIso`.
 * Uses the configured `lunarDay` (e.g. 20th of Ramadan) when supplied, or infers the Hijri
 * month/day directly from `prevZakatDateIso`, eliminating ±1 day drift from a fixed +354 offset.
 */
export function suggestNextHijriZakatDate(
  prevZakatDateIso: string,
  lunarDay?: ZakatLunarAnniversary | null
): string {
  const target: ZakatLunarAnniversary | null =
    lunarDay ||
    (() => {
      const hp = getHijriDateParts(prevZakatDateIso);
      return hp ? { month: hp.month, day: hp.day } : null;
    })();

  if (target && parseIsoUtc(prevZakatDateIso)) {
    const isNearTarget =
      isDateOnLunarDay(prevZakatDateIso, target) ||
      isDateOnLunarDay(addDaysIso(prevZakatDateIso, -1), target) ||
      isDateOnLunarDay(addDaysIso(prevZakatDateIso, 1), target);
    const startSearch = addDaysIso(prevZakatDateIso, isNearTarget ? 300 : 1);
    const resolved = resolveNextLunarZakatAnniversary(target, startSearch);
    if (resolved) return resolved.gregorianDate;
  }
  return addDaysIso(prevZakatDateIso, 354);
}

// ============================================================================
// Dynamic Account Wrapper & Holdings Inference
// ============================================================================

const CASH_SWEEP_SYMBOL_RE =
  /^(USD|CASH|SPAXX\*{0,2}|FDRXX\*{0,2}|FZFXX\*{0,2}|FCASH\*{0,2}|SPRXX\*{0,2}|FDLXX\*{0,2}|VMFXX|VMMXX|VUSXX|VMRXX|SWVXX|SNVXX|SWGXX|SNSXX|MMF|BDP|QACDS)$/i;
const CASH_SWEEP_DESC_RE =
  /\b(money\s*market|cash\s*sweep|cash\s*reserve|settlement\s*fund|core\s*position|fdic\s*insured\s*deposit)\b/i;

function normalizeCurrencyCode(raw: unknown): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(trimmed)) return trimmed;
  }
  return 'USD';
}

function convertToUsd(
  amount: number,
  currency: string,
  fxRates?: Record<string, number>,
  missingFxSet?: Set<string>
): { usdValue: number; fxRate: number; fxMissing: boolean } {
  if (currency === 'USD') {
    return { usdValue: amount, fxRate: 1, fxMissing: false };
  }
  const rate = fxRates ? Number(fxRates[currency]) : NaN;
  if (Number.isFinite(rate) && rate > 0) {
    return { usdValue: amount / rate, fxRate: rate, fxMissing: false };
  }
  if (missingFxSet) missingFxSet.add(currency);
  return { usdValue: 0, fxRate: 0, fxMissing: true };
}

export interface HoldingBasisDetail {
  id: string;
  symbol: string | null;
  description: string;
  marketValue: number;
  costBasis: number | null;
  gain: number | null;
  hasBasis: boolean;
  isCashSweep: boolean;
}

export type AccountBasisStatus = 'full' | 'partial' | 'none';

export interface HoldingsCapitalGainInfo {
  autoGain: number;
  autoCostBasis: number | null;
  knownBasisCount: number;
  totalHoldingsCount: number;
  knownBasisMarketValue: number;
  unknownBasisMarketValue: number;
  totalHoldingsMarketValue: number;
  /** 0..100% of account value backed by real cost basis (excludes cash sweeps faking coverage on missing equity basis) */
  basisCoveragePct: number;
  basisStatus: AccountBasisStatus;
  hasHoldingsCostBasis: boolean;
  holdingDetails: HoldingBasisDetail[];
}

/**
 * Derives unrealized capital gains directly from synced SimpleFIN/Plaid holdings
 * (`Σ (marketValue - costBasis)` for holdings reporting a positive cost basis)
 * and measures exact basis coverage so partial or cash-sweep-only holdings are
 * never mistaken for full portfolio cost-basis coverage.
 */
export function deriveAccountCapitalGain(
  account: any,
  fxRates?: Record<string, number>,
  missingFxSet?: Set<string>
): HoldingsCapitalGainInfo {
  const rawHoldings = Array.isArray(account?.holdings) ? account.holdings : [];
  const accCurrency = normalizeCurrencyCode(account?.currency);
  const rawAccBal = Math.max(0, Number(account?.balance) || 0);
  const accountBalance = convertToUsd(rawAccBal, accCurrency, fxRates, missingFxSet).usdValue;

  let knownBasisCount = 0;
  let totalHoldingsCount = 0;
  let gainSum = 0;
  let knownBasisCostSum = 0;
  let knownBasisMarketValue = 0;
  let totalHoldingsMarketValue = 0;
  let nonCashTotalValue = 0;
  let nonCashKnownBasisValue = 0;
  let nonCashKnownCount = 0;
  const holdingDetails: HoldingBasisDetail[] = [];

  for (let i = 0; i < rawHoldings.length; i += 1) {
    const h = rawHoldings[i];
    if (!h || typeof h !== 'object') continue;
    const rawMv = Number(h.marketValue ?? h.market_value);
    if (!Number.isFinite(rawMv) || rawMv <= 0) continue;

    const hCurrency = normalizeCurrencyCode(h.currency ?? account?.currency);
    const mvConv = convertToUsd(rawMv, hCurrency, fxRates, missingFxSet);
    if (mvConv.fxMissing) continue;
    const mv = mvConv.usdValue;

    totalHoldingsCount += 1;
    totalHoldingsMarketValue += mv;

    const symbolRaw = typeof h.symbol === 'string' ? h.symbol.trim().toUpperCase() : '';
    const symbol = symbolRaw || null;
    const description = String(h.description || symbol || `Holding ${i + 1}`).trim();
    const isCashSweep = Boolean(
      (symbol && CASH_SWEEP_SYMBOL_RE.test(symbol)) || CASH_SWEEP_DESC_RE.test(description)
    );

    const cbRaw = h.costBasis ?? h.cost_basis;
    const cbNum = cbRaw != null && cbRaw !== '' ? Number(cbRaw) : NaN;
    const hasExplicitBasis = Number.isFinite(cbNum) && cbNum > 0;
    const convertedCb = hasExplicitBasis ? cbNum / mvConv.fxRate : NaN;

    // Treat unpriced cash sweeps ($1 NAV money market / settlement funds) as costBasis = marketValue ($0 gain)
    // so they never penalize equity coverage percentage.
    const hasBasis = hasExplicitBasis || isCashSweep;
    const effectiveCb = hasExplicitBasis ? convertedCb : isCashSweep ? mv : null;

    if (!isCashSweep) {
      nonCashTotalValue += mv;
    }

    if (hasBasis && effectiveCb !== null) {
      knownBasisCount += 1;
      knownBasisCostSum += effectiveCb;
      knownBasisMarketValue += mv;
      gainSum += mv - effectiveCb;
      if (!isCashSweep) {
        nonCashKnownCount += 1;
        nonCashKnownBasisValue += mv;
      }
    }

    holdingDetails.push({
      id: String(h.id || `${symbol || 'pos'}_${i}`),
      symbol,
      description,
      marketValue: mv,
      costBasis: hasBasis ? effectiveCb : null,
      gain: hasBasis && effectiveCb !== null ? mv - effectiveCb : null,
      hasBasis,
      isCashSweep,
    });
  }

  holdingDetails.sort((a, b) => b.marketValue - a.marketValue);

  const referenceTotal = Math.max(accountBalance, totalHoldingsMarketValue);
  const unknownBasisMarketValue = Math.max(0, referenceTotal - knownBasisMarketValue);

  // Guard against cash-sweep false positives: if an account holds stocks/ETFs with NO cost basis
  // plus a small cash sweep (SPAXX/VMFXX with basis=marketValue), equity coverage is 0% ('none').
  let basisCoveragePct = 0;
  let basisStatus: AccountBasisStatus = 'none';
  let hasHoldingsCostBasis = false;

  if (referenceTotal > 0) {
    if (nonCashTotalValue > 0 && nonCashKnownCount === 0) {
      // Only cash sweeps had basis; actual investments have 0% cost basis reported
      basisCoveragePct = 0;
      basisStatus = 'none';
      hasHoldingsCostBasis = false;
    } else if (knownBasisCount > 0) {
      const rawCoverage = Math.min(100, Math.round((knownBasisMarketValue / referenceTotal) * 100));
      const nonCashCoverage =
        nonCashTotalValue > 0
          ? Math.min(100, Math.round((nonCashKnownBasisValue / nonCashTotalValue) * 100))
          : 100;
      basisCoveragePct = Math.min(rawCoverage, nonCashCoverage);
      basisStatus = basisCoveragePct >= 95 ? 'full' : basisCoveragePct > 0 ? 'partial' : 'none';
      hasHoldingsCostBasis = basisCoveragePct > 0;
    }
  }

  // Never leak cash-sweep micro-gains or partial cash-sweep basis when equity basisStatus is 'none'
  const effectiveAutoGain = basisStatus === 'none' ? 0 : gainSum;
  const effectiveAutoCostBasis = basisStatus === 'none' || knownBasisCount === 0 ? null : knownBasisCostSum;

  return {
    autoGain: effectiveAutoGain,
    autoCostBasis: effectiveAutoCostBasis,
    knownBasisCount,
    totalHoldingsCount,
    knownBasisMarketValue,
    unknownBasisMarketValue,
    totalHoldingsMarketValue,
    basisCoveragePct,
    basisStatus,
    hasHoldingsCostBasis,
    holdingDetails,
  };
}

/**
 * Dynamically infers the safest, IRS- and fiqh-accurate default Zakat rule for ANY synced account
 * (including newly connected accounts in the future).
 */
export function inferDefaultZakatRule(
  account: any,
  category: AccountCategory
): {
  defaultRule: ZakatAccountRule;
  suggestedWhenIncluded: ZakatAccountRule;
  bucket: 'bank' | 'investment' | 'retirement' | 'debt';
  isHsa: boolean;
  is457: boolean;
  isRoth: boolean;
  isFsa: boolean;
} {
  const hay = `${account?.name || ''} ${account?.orgName || ''} ${account?.type || ''}`.toLowerCase();
  const isFsa = /\bfsa\b|flexible spending/.test(hay);
  const isNonHsaHealthBenefit =
    /\b(hra|commuter|transit|parking|dependent\s*care|dca|dcf|lpfsa)\b|health\s*reimbursement/.test(hay);
  const isHsa = !isNonHsaHealthBenefit && /\bhsa\b|health\s*savings|healthequity|health\s*equity/.test(hay);
  const is457 = /\b457\b|457\s*\(?b\)?/.test(hay);
  const isRoth = /\broth\b/.test(hay);
  const isLoanOrMortgage = /\bmortgage\b|\bloan\b|\bauto\s*loan\b|\bstudent\s*loan\b|\bheloc\b/.test(hay);

  if (isFsa) {
    return {
      defaultRule: 'exempt',
      suggestedWhenIncluded: 'exempt',
      bucket: 'bank',
      isHsa: false,
      is457: false,
      isRoth: false,
      isFsa: true,
    };
  }

  if (isHsa) {
    return {
      defaultRule: 'hsa_full',
      suggestedWhenIncluded: 'hsa_full',
      bucket: 'investment',
      isHsa: true,
      is457: false,
      isRoth: false,
      isFsa: false,
    };
  }

  if (category === 'cash') {
    return {
      defaultRule: 'liquid_full',
      suggestedWhenIncluded: 'liquid_full',
      bucket: 'bank',
      isHsa: false,
      is457: false,
      isRoth: false,
      isFsa: false,
    };
  }

  if (category === 'investment_taxable') {
    return {
      defaultRule: 'taxable_investment',
      suggestedWhenIncluded: 'taxable_investment',
      bucket: 'investment',
      isHsa: false,
      is457: false,
      isRoth: false,
      isFsa: false,
    };
  }

  if (category === 'investment_retirement') {
    const suggested: ZakatAccountRule = isRoth
      ? 'retirement_roth'
      : is457
        ? 'retirement_pretax_no_penalty'
        : 'retirement_pretax_penalized';
    // Retirement accounts default to exempt until explicitly opted in per account
    // (and surface a "Review" indicator so newly synced retirement accounts are never missed).
    return {
      defaultRule: 'exempt',
      suggestedWhenIncluded: suggested,
      bucket: 'retirement',
      isHsa: false,
      is457,
      isRoth,
      isFsa: false,
    };
  }

  if (category === 'credit_card' && !isLoanOrMortgage) {
    return {
      defaultRule: 'debt_deductible',
      suggestedWhenIncluded: 'debt_deductible',
      bucket: 'debt',
      isHsa: false,
      is457: false,
      isRoth: false,
      isFsa: false,
    };
  }

  // Mortgages & long-term loans default to exempt per majority fiqh
  return {
    defaultRule: 'exempt',
    suggestedWhenIncluded: 'debt_deductible',
    bucket: 'debt',
    isHsa: false,
    is457: false,
    isRoth: false,
    isFsa: false,
  };
}

// ============================================================================
// Auto Payroll Detection for Accrued Pay Owed
// ============================================================================

export interface DetectedPaycheckInfo {
  lastPaycheckDate: string;
  paycheckAmount: number;
  description: string;
}

const NON_SALARY_CATEGORIES = new Set([
  'small business',
  'business income',
  'interest',
  'dividends',
  'dividend',
  'investment',
  'investments',
  'transfer',
  'transfers',
  'refund',
  'refunds',
  'reimbursement',
  'reimbursements',
  'capital gains',
]);

export function detectEarnerLatestPaycheck(
  transactions: any[],
  accountsList: any[],
  classifications: AccountClassificationMap,
  ownership: AccountOwnershipMap,
  earnerKey: 'primary' | 'partner',
  zakatDateIso: string,
  ownerProfiles: OwnerProfiles = getActiveOwnerProfiles()
): DetectedPaycheckInfo | null {
  if (!Array.isArray(transactions) || transactions.length === 0) return null;
  if (!zakatDateIso || !parseIsoUtc(zakatDateIso)) return null;

  const lookbackStartIso = addDaysIso(zakatDateIso, -45);

  const baseIncomeTxs = transactions.filter((t: any) =>
    isTrueIncomeTransaction(t, accountsList, classifications, transactions)
  );

  const salaryTxs = baseIncomeTxs.filter((t: any) => {
    const d = (t.description || t.name || '').toLowerCase();
    const c = (t.category || '').trim().toLowerCase();
    if (NON_SALARY_CATEGORIES.has(c)) return false;
    return (
      !d.includes('dividend') &&
      !d.includes('interest') &&
      !d.includes('yield') &&
      !d.includes('capital gain') &&
      !d.includes('cap gain') &&
      !d.includes('small business') &&
      !d.includes('business revenue') &&
      !d.includes('shopify') &&
      !d.includes('stripe') &&
      !d.includes('consulting') &&
      !d.includes('freelance') &&
      !d.includes('bonus') &&
      !d.includes('refund') &&
      !d.includes('reimbursement')
    );
  });

  const hasPartnerKeywords = (ownerProfiles.partnerPayrollKeywords?.length ?? 0) > 0;

  const getTxOwner = (tx: any): 'primary' | 'partner' | null => {
    let isJointAccount = false;
    if (tx.accountId && accountsList.length > 0) {
      const acc = accountsList.find((a: any) => String(a.id) === String(tx.accountId));
      if (acc) {
        const own = getAccountOwnership(acc, ownership);
        if (own === 'primary' || own === 'partner') return own;
        if (own === 'joint') isJointAccount = true;
      }
    }
    const desc = (tx.description || tx.name || '').toLowerCase();
    const matched = matchOwnerByPayrollDescription(desc, ownerProfiles);
    if (matched) return matched;
    // Do not force unmatched joint-account deposits exclusively onto 'primary' when partner keywords exist
    if (isJointAccount && hasPartnerKeywords) return null;
    return 'primary';
  };

  // Strictly pick paychecks within [zakatDateIso - 45 days, zakatDateIso] (never pick future or stale paychecks)
  const earnerTxs = salaryTxs
    .filter((t: any) => t?.date && Number(t.amount) > 0 && getTxOwner(t) === earnerKey)
    .map((t: any) => ({
      date: String(t.date).slice(0, 10),
      amount: Number(t.amount) || 0,
      description: String(t.description || t.name || 'Payroll'),
    }))
    .filter((t) => parseIsoUtc(t.date) !== null && t.date <= zakatDateIso && t.date >= lookbackStartIso)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (earnerTxs.length === 0) return null;

  // Sum same-day split direct deposits on the latest payday for this earner
  const latestDate = earnerTxs[0].date;
  const sameDayTxs = earnerTxs.filter((t) => t.date === latestDate);
  const totalAmount = sameDayTxs.reduce((sum, t) => sum + t.amount, 0);
  const primaryDesc =
    sameDayTxs.length > 1
      ? `${sameDayTxs[0].description} (+${sameDayTxs.length - 1} split)`
      : sameDayTxs[0].description;

  return {
    lastPaycheckDate: latestDate,
    paycheckAmount: totalAmount,
    description: primaryDesc,
  };
}

// ============================================================================
// Core Deterministic Calculation Engine
// ============================================================================

export type CapitalGainSource = 'cost_basis_anchor' | 'manual_gain' | 'auto_holdings' | 'none';

export interface ComputedAccountLine {
  id: string;
  name: string;
  orgName?: string;
  bucket: 'bank' | 'investment' | 'retirement' | 'debt';
  owner: AccountOwnership;
  rule: ZakatAccountRule;
  suggestedRuleWhenIncluded: ZakatAccountRule;
  rawBalance: number;
  /** Unrealized capital gain (auto-derived from holdings, cost-basis anchor, or manual override) */
  capitalGain: number;
  autoCapitalGain: number;
  autoCostBasis: number | null;
  costBasisAnchor: number | null;
  capitalGainSource: CapitalGainSource;
  hasHoldingsCostBasis: boolean;
  basisCoveragePct: number;
  basisStatus: AccountBasisStatus;
  unknownBasisMarketValue: number;
  holdingDetails: HoldingBasisDetail[];
  isCapitalGainOverridden: boolean;
  rothBasis: number | null;
  /** Tax / penalty / proxy deduction applied to this account */
  taxDeduction: number;
  /** Net zakatable contribution (negative for deductible debts) */
  netContribution: number;
  isManual: boolean;
  needsReview: boolean;
  reviewReason?: string;
}

export interface ComputedPayOwedLine {
  earnerKey: 'primary' | 'partner';
  earnerName: string;
  enabled: boolean;
  useAutoDetect: boolean;
  detected: DetectedPaycheckInfo | null;
  effectiveLastPaycheckDate: string;
  effectivePaycheckAmount: number;
  accrualStartDate: string;
  payLagDays: number;
  workdaysPerPaycheck: number;
  daysOwed: number;
  amountOwed: number;
  isStalePaycheck?: boolean;
}

export interface ComputedMetalLine {
  id: string;
  name: string;
  weightGrams: number;
  purityLabel: string;
  pureGrams: number;
  worth: number;
}

export interface ComputedLiquidLine {
  id: string;
  name: string;
  amount: number;
  currency: string;
  fxRateToUsd: number;
  usdValue: number;
  fxMissing: boolean;
}

export interface ComputedCryptoLine {
  id: string;
  name: string;
  symbol: string;
  quantity: number;
  unitPriceUsd: number;
  isLivePrice: boolean;
  usdValue: number;
}

export interface ZakatCalculationInput {
  store: ZakatStore;
  yearRecord?: ZakatYearRecord;
  accounts: any[];
  transactions: any[];
  classifications: AccountClassificationMap;
  ownership: AccountOwnershipMap;
  ownerProfiles?: OwnerProfiles;
  spotPrices?: Partial<ZakatSpotPrices>;
}

export interface LunarAnniversarySummary {
  configuredDay: ZakatLunarAnniversary;
  label: string;
  nextOccurrence: LunarOccurrence | null;
  upcomingOccurrences: LunarOccurrence[];
  activeYearResolvedDate: string | null;
  activeDateMatchesLunarDay: boolean;
}

export interface ZakatCalculationResult {
  yearId: string;
  zakatDate: string;
  hijriDate: string;
  lunarAnniversary: LunarAnniversarySummary | null;
  isLocked: boolean;
  ownerScope: 'all' | 'primary' | 'partner';
  effectiveGoldPerGram: number;
  effectiveSilverPerGram: number;
  isGoldPriceOverridden: boolean;
  isSilverPriceOverridden: boolean;
  spotSource: string;
  spotUpdatedAt: string | null;
  hasMissingFxRates: boolean;
  missingFxCurrencies: string[];

  // Detailed line items
  accountLines: ComputedAccountLine[];
  accountsNeedingReview: ComputedAccountLine[];
  liquidLines: ComputedLiquidLine[];
  cryptoLines: ComputedCryptoLine[];
  goldLines: ComputedMetalLine[];
  silverLines: ComputedMetalLine[];
  payOwedLines: [ComputedPayOwedLine, ComputedPayOwedLine];

  // Bucket totals
  bankTotal: number;
  liquidTotal: number;
  receivablesTotal: number;
  businessTotal: number;
  cryptoTotal: number;
  payOwedTotal: number;
  creditCardsTotal: number;
  otherDebtTotal: number;

  // Section 4 Rollups
  savingsNet: number;
  retirementGross: number;
  retirementTaxDeduction: number;
  retirementNet: number;
  stocksGross: number;
  totalCapitalGains: number;
  capGainsTaxDeduction: number;
  investmentOtherDeduction: number;
  stocksNet: number;
  goldTotalGrams: number;
  goldPureGrams: number;
  goldTotal: number;
  silverTotalGrams: number;
  silverPureGrams: number;
  silverTotal: number;
  goldSilverTotal: number;
  totalTaxAndFeeDeductions: number;
  totalDebtDeductions: number;

  // Section 5 Totals
  netZakatableWealth: number;
  goldNisabGrams: number;
  silverNisabGrams: number;
  goldNisabValue: number;
  silverNisabValue: number;
  nisabThreshold: number;
  isNisabMet: boolean;
  nisabMultiple: number;
  zakatRate: number;
  zakatOwed: number;
  roundedZakatBase: number;
  extraFloat: 0 | 50 | 100 | 200;
  totalTargetToDistribute: number;
  monthlyPacing: number;

  // Section 6 Distribution Verification
  plannedTotal: number;
  distributedTotal: number;
  remainingUnallocated: number;
  remainingToDistribute: number;
  distributionPct: number;
  checkedCount: number;
  totalDistributionsCount: number;
}

function computeDistributionPct(distributedTotal: number, targetTotal: number): number {
  if (targetTotal <= 0) {
    return distributedTotal > 0 ? 100 : 0;
  }
  if (distributedTotal >= targetTotal - 0.005) {
    return 100;
  }
  return Math.min(99, Math.max(0, Math.floor((distributedTotal / targetTotal) * 100)));
}

function evaluateAccountRule(
  rawBalance: number,
  rule: ZakatAccountRule,
  capitalGain: number,
  rothBasis: number | null,
  taxRates: ZakatTaxRates,
  isManual = false
): { taxDeduction: number; netContribution: number } {
  const posBal = Math.max(0, rawBalance);
  const incTax = taxRates.incomeFederal + taxRates.incomeState;
  const cgTax = taxRates.capGainsFederal + taxRates.capGainsState;

  switch (rule) {
    case 'liquid_full':
      // Checking accounts can theoretically be slightly overdrawn; preserve signed balance
      return { taxDeduction: 0, netContribution: rawBalance };

    case 'taxable_investment': {
      // Positive unrealized capital gains incur Fed + State LTCG tax; bucket rollup subsequently
      // reconciles cross-account capital loss netting proportionally across positive-gain lines.
      const positiveGain = posBal > 0 ? Math.max(0, capitalGain) : 0;
      const deduction = Math.min(posBal, positiveGain * Math.min(1, Math.max(0, cgTax)));
      return { taxDeduction: deduction, netContribution: Math.max(0, posBal - deduction) };
    }

    case 'investment_30pct_proxy': {
      const zakatable = posBal * 0.30;
      return { taxDeduction: posBal - zakatable, netContribution: zakatable };
    }

    case 'hsa_full':
      return { taxDeduction: 0, netContribution: posBal };

    case 'hsa_net_accessible': {
      const rate = Math.min(1, Math.max(0, incTax + taxRates.hsaEarlyPenalty));
      const deduction = posBal * rate;
      return { taxDeduction: deduction, netContribution: Math.max(0, posBal - deduction) };
    }

    case 'retirement_pretax_penalized': {
      const rate = Math.min(1, Math.max(0, taxRates.earlyWithdrawal + incTax));
      const deduction = posBal * rate;
      return { taxDeduction: deduction, netContribution: Math.max(0, posBal - deduction) };
    }

    case 'retirement_pretax_no_penalty': {
      const rate = Math.min(1, Math.max(0, incTax));
      const deduction = posBal * rate;
      return { taxDeduction: deduction, netContribution: Math.max(0, posBal - deduction) };
    }

    case 'retirement_roth': {
      // Contributions are already post-tax & penalty-free in a Roth IRA.
      // If contribution basis is provided, only earnings above basis incur penalty + income tax.
      if (rothBasis !== null && rothBasis >= 0) {
        const taxableEarnings = Math.max(0, posBal - rothBasis);
        const rate = Math.min(1, Math.max(0, taxRates.earlyWithdrawal + incTax));
        const deduction = taxableEarnings * rate;
        return { taxDeduction: deduction, netContribution: Math.max(0, posBal - deduction) };
      }
      // Without basis specified, conservatively treat full balance as accessible (no tax on contributions)
      return { taxDeduction: 0, netContribution: posBal };
    }

    case 'debt_deductible': {
      if (isManual) {
        const debtAbs = Math.abs(rawBalance);
        return { taxDeduction: 0, netContribution: debtAbs === 0 ? 0 : -debtAbs };
      }
      // Synced debt account (SimpleFIN): negative = owed debt, positive = overpayment/refund credit
      return { taxDeduction: 0, netContribution: rawBalance === 0 ? 0 : rawBalance };
    }

    case 'exempt':
    default:
      return { taxDeduction: 0, netContribution: 0 };
  }
}

export function computePayOwedForEarner(
  earnerKey: 'primary' | 'partner',
  earnerName: string,
  config: ZakatEarnerPayConfig,
  detected: DetectedPaycheckInfo | null,
  zakatDateIso: string
): ComputedPayOwedLine {
  const useDetected = config.useAutoDetect && detected !== null;
  const effectiveDate = useDetected ? detected!.lastPaycheckDate : config.lastPaycheckDate;
  const effectiveAmount = useDetected ? detected!.paycheckAmount : config.paycheckAmount;
  const workdays = config.workdaysPerPaycheck > 0 ? config.workdaysPerPaycheck : 10;

  // Preserve exact Google Sheet parity for payLagDays > 0 (addDaysIso(effectiveDate, -payLagDays)),
  // while starting accrual the day AFTER payday when payLagDays === 0 so payday itself accrues 0 days.
  const accrualStartDate =
    effectiveDate && parseIsoUtc(effectiveDate)
      ? config.payLagDays === 0
        ? addDaysIso(effectiveDate, 1)
        : addDaysIso(effectiveDate, -config.payLagDays)
      : '';

  const isFuturePaycheck = Boolean(
    effectiveDate &&
      zakatDateIso &&
      parseIsoUtc(effectiveDate) &&
      parseIsoUtc(zakatDateIso) &&
      effectiveDate > zakatDateIso
  );

  const rawDays =
    !isFuturePaycheck && accrualStartDate && zakatDateIso
      ? countNetworkDays(accrualStartDate, zakatDateIso)
      : 0;

  const maxReasonableDays = Math.max(workdays * 2.5, 45);
  const isStalePaycheck = Boolean(config.enabled && !isFuturePaycheck && rawDays > maxReasonableDays);

  // Clamp to 0 when disabled, future paycheck, inverted dates, or stale paycheck (> 45 / 2.5x cadence workdays)
  const daysOwed = config.enabled && !isFuturePaycheck && !isStalePaycheck ? Math.max(0, rawDays) : 0;
  const amountOwed =
    config.enabled && effectiveAmount > 0 && daysOwed > 0 ? (effectiveAmount * daysOwed) / workdays : 0;

  return {
    earnerKey,
    earnerName,
    enabled: config.enabled,
    useAutoDetect: config.useAutoDetect,
    detected,
    effectiveLastPaycheckDate: effectiveDate,
    effectivePaycheckAmount: effectiveAmount,
    accrualStartDate,
    payLagDays: config.payLagDays,
    workdaysPerPaycheck: workdays,
    daysOwed,
    amountOwed,
    isStalePaycheck,
  };
}

export function computeZakatCalculation(input: ZakatCalculationInput): ZakatCalculationResult {
  const {
    store,
    accounts = [],
    transactions = [],
    classifications = {},
    ownership = {},
    ownerProfiles = getActiveOwnerProfiles(),
  } = input;

  const year = input.yearRecord || getActiveYearRecord(store);
  const isLocked = year.status === 'locked' && Boolean(year.lockedSnapshot);
  const snap = isLocked ? year.lockedSnapshot! : null;

  const spot: ZakatSpotPrices = {
    goldPerGram: snap
      ? snap.goldPerGram
      : Number(input.spotPrices?.goldPerGram) > 0
        ? Number(input.spotPrices!.goldPerGram)
        : FALLBACK_SPOT_PRICES.goldPerGram,
    silverPerGram: snap
      ? snap.silverPerGram
      : Number(input.spotPrices?.silverPerGram) > 0
        ? Number(input.spotPrices!.silverPerGram)
        : FALLBACK_SPOT_PRICES.silverPerGram,
    fxRates: snap?.fxRates || input.spotPrices?.fxRates || FALLBACK_SPOT_PRICES.fxRates,
    cryptoPrices: snap?.cryptoPrices || input.spotPrices?.cryptoPrices || FALLBACK_SPOT_PRICES.cryptoPrices,
    source: snap?.spotSource || input.spotPrices?.source || FALLBACK_SPOT_PRICES.source,
    updatedAt: snap?.lockedAt || input.spotPrices?.updatedAt || null,
  };

  const isGoldPriceOverridden = !isLocked && year.spotPriceOverrides.goldPerGram !== null;
  const isSilverPriceOverridden = !isLocked && year.spotPriceOverrides.silverPerGram !== null;
  const effectiveGoldPerGram = isGoldPriceOverridden
    ? year.spotPriceOverrides.goldPerGram!
    : spot.goldPerGram;
  const effectiveSilverPerGram = isSilverPriceOverridden
    ? year.spotPriceOverrides.silverPerGram!
    : spot.silverPerGram;

  const reviewedSet = new Set(store.reviewedAccountIds);
  const missingFxSet = new Set<string>();

  // 1. Evaluate all accounts (live or locked snapshot)
  const accountLines: ComputedAccountLine[] = [];

  if (snap) {
    for (const a of snap.accounts) {
      accountLines.push({
        id: a.id,
        name: a.name,
        orgName: a.orgName,
        bucket: a.bucket,
        owner: a.owner,
        rule: a.rule,
        suggestedRuleWhenIncluded: a.rule,
        rawBalance: a.rawBalance,
        capitalGain: a.capitalGain,
        autoCapitalGain: a.capitalGain,
        autoCostBasis: null,
        costBasisAnchor: null,
        capitalGainSource: a.capitalGain !== 0 ? 'manual_gain' : 'none',
        hasHoldingsCostBasis: false,
        basisCoveragePct: 0,
        basisStatus: 'none',
        unknownBasisMarketValue: 0,
        holdingDetails: [],
        isCapitalGainOverridden: false,
        rothBasis: null,
        taxDeduction: a.taxDeduction,
        netContribution: a.netContribution,
        isManual: Boolean(a.isManual),
        needsReview: false,
      });
    }
  } else {
    for (const acc of accounts) {
      if (!acc || acc.id == null) continue;
      const accId = String(acc.id);
      const owner = getAccountOwnership(acc, ownership);
      if (year.ownerScope !== 'all' && owner !== year.ownerScope && owner !== 'joint') {
        continue;
      }

      // Scale joint accounts to 50% share when computing an individual spouse's Zakat
      const ownerShare = year.ownerScope !== 'all' && owner === 'joint' ? 0.5 : 1;

      const category = getAccountCategory(acc, classifications);
      const inferred = inferDefaultZakatRule(acc, category);
      const hasOverride = Object.prototype.hasOwnProperty.call(store.accountRuleOverrides, accId);
      const rule: ZakatAccountRule = hasOverride ? store.accountRuleOverrides[accId] : inferred.defaultRule;

      const accCurrency = normalizeCurrencyCode(acc.currency);
      const rawNativeBalance = Number(acc.balance) || 0;
      const balConv = convertToUsd(rawNativeBalance, accCurrency, spot.fxRates, missingFxSet);
      const rawBalance = balConv.usdValue * ownerShare;

      const holdingsInfo = deriveAccountCapitalGain(acc, spot.fxRates, missingFxSet);
      const costBasisAnchorRaw = year.costBasisOverrides?.[accId];
      const hasCostBasisAnchor =
        typeof costBasisAnchorRaw === 'number' &&
        Number.isFinite(costBasisAnchorRaw) &&
        costBasisAnchorRaw >= 0;
      const costBasisAnchor = hasCostBasisAnchor ? costBasisAnchorRaw * ownerShare : null;

      const capGainOverrideRaw = year.capitalGainOverrides?.[accId];
      const hasCapGainOverride =
        !hasCostBasisAnchor &&
        typeof capGainOverrideRaw === 'number' &&
        Number.isFinite(capGainOverrideRaw);

      let capitalGain: number;
      let capitalGainSource: CapitalGainSource;
      if (hasCostBasisAnchor && costBasisAnchor !== null) {
        // Never generate phantom negative capital losses on emptied/liquidated (<= $0) accounts
        capitalGain = rawBalance <= 0 ? 0 : rawBalance - costBasisAnchor;
        capitalGainSource = 'cost_basis_anchor';
      } else if (hasCapGainOverride) {
        capitalGain = rawBalance <= 0 && rule === 'taxable_investment' ? 0 : capGainOverrideRaw! * ownerShare;
        capitalGainSource = 'manual_gain';
      } else {
        capitalGain = holdingsInfo.autoGain * ownerShare;
        capitalGainSource = holdingsInfo.hasHoldingsCostBasis ? 'auto_holdings' : 'none';
      }

      const rothBasisRaw = year.rothBasisOverrides?.[accId];
      const rothBasis =
        typeof rothBasisRaw === 'number' && Number.isFinite(rothBasisRaw) && rothBasisRaw >= 0
          ? rothBasisRaw * ownerShare
          : null;

      const { taxDeduction, netContribution } = evaluateAccountRule(
        rawBalance,
        rule,
        capitalGain,
        rothBasis,
        store.taxRates,
        false
      );

      // Flag newly connected retirement accounts or taxable brokerage accounts with missing or partial holdings cost basis
      let needsReview = false;
      let reviewReason: string | undefined;
      if (!reviewedSet.has(accId)) {
        if (inferred.bucket === 'retirement' && !hasOverride && Math.abs(rawBalance) > 0) {
          needsReview = true;
          reviewReason = 'Confirm Include / Exclude for retirement account';
        } else if (
          rule === 'taxable_investment' &&
          !hasCostBasisAnchor &&
          !hasCapGainOverride &&
          rawBalance > 0
        ) {
          if (holdingsInfo.basisStatus === 'none') {
            needsReview = true;
            reviewReason = 'Broker omitted cost basis — enter Cost Basis or Unrealized Gain for accurate tax';
          } else if (holdingsInfo.basisStatus === 'partial' && holdingsInfo.unknownBasisMarketValue > 100) {
            needsReview = true;
            reviewReason = `Only ${holdingsInfo.basisCoveragePct}% of holdings reported cost basis — enter Cost Basis or Unrealized Gain for full tax deduction`;
          }
        }
      }

      accountLines.push({
        id: accId,
        name: String(acc.name || 'Account'),
        orgName: acc.orgName ? String(acc.orgName) : undefined,
        bucket: inferred.bucket,
        owner,
        rule,
        suggestedRuleWhenIncluded: inferred.suggestedWhenIncluded,
        rawBalance,
        capitalGain,
        autoCapitalGain: holdingsInfo.autoGain * ownerShare,
        autoCostBasis: holdingsInfo.autoCostBasis !== null ? holdingsInfo.autoCostBasis * ownerShare : null,
        costBasisAnchor,
        capitalGainSource,
        hasHoldingsCostBasis: holdingsInfo.hasHoldingsCostBasis,
        basisCoveragePct: holdingsInfo.basisCoveragePct,
        basisStatus: holdingsInfo.basisStatus,
        unknownBasisMarketValue: holdingsInfo.unknownBasisMarketValue * ownerShare,
        holdingDetails: holdingsInfo.holdingDetails,
        isCapitalGainOverridden: hasCostBasisAnchor || hasCapGainOverride,
        rothBasis,
        taxDeduction,
        netContribution,
        isManual: false,
        needsReview,
        reviewReason,
      });
    }

    // Include any manual non-synced accounts
    for (const m of year.manualAccounts) {
      const owner: AccountOwnership = m.owner || 'joint';
      if (year.ownerScope !== 'all' && owner !== year.ownerScope && owner !== 'joint') continue;
      const ownerShare = year.ownerScope !== 'all' && owner === 'joint' ? 0.5 : 1;
      const effectiveBalance = m.balance * ownerShare;
      const capGain = (Number(m.capitalGain) || 0) * ownerShare;
      const effectiveRothBasis = m.rothBasis != null ? m.rothBasis * ownerShare : null;
      const { taxDeduction, netContribution } = evaluateAccountRule(
        effectiveBalance,
        m.rule,
        capGain,
        effectiveRothBasis,
        store.taxRates,
        true
      );
      accountLines.push({
        id: m.id,
        name: m.name || 'Manual Account',
        bucket: m.bucket,
        owner,
        rule: m.rule,
        suggestedRuleWhenIncluded: m.rule,
        rawBalance: effectiveBalance,
        capitalGain: capGain,
        autoCapitalGain: 0,
        autoCostBasis: null,
        costBasisAnchor: null,
        capitalGainSource: capGain !== 0 ? 'manual_gain' : 'none',
        hasHoldingsCostBasis: false,
        basisCoveragePct: 0,
        basisStatus: 'none',
        unknownBasisMarketValue: effectiveBalance,
        holdingDetails: [],
        isCapitalGainOverridden: capGain !== 0,
        rothBasis: effectiveRothBasis,
        taxDeduction,
        netContribution,
        isManual: true,
        needsReview: false,
      });
    }
  }

  // 2. Bucket sums from accounts
  let bankTotal = 0;
  let creditCardsTotal = 0;
  let retirementGross = 0;
  let retirementTaxDeduction = 0;
  let retirementNet = 0;
  let stocksGross = 0;
  let taxableInvestmentsGross = 0;
  let taxableCapGainsNetSum = 0;
  let investmentOtherDeduction = 0;
  const taxableInvestmentLines: ComputedAccountLine[] = [];

  let taxableInvGross = 0;
  for (const line of accountLines) {
    if (line.rule === 'exempt') continue;

    if (line.rule === 'liquid_full') {
      bankTotal += line.netContribution;
    } else if (line.rule === 'debt_deductible') {
      // netContribution is negative for owed debt and positive for synced overpayment/refund credits
      creditCardsTotal += line.netContribution === 0 ? 0 : -line.netContribution;
    } else if (
      line.rule === 'retirement_pretax_penalized' ||
      line.rule === 'retirement_pretax_no_penalty' ||
      line.rule === 'retirement_roth'
    ) {
      retirementGross += Math.max(0, line.rawBalance);
      retirementTaxDeduction += line.taxDeduction;
      retirementNet += line.netContribution;
    } else {
      // taxable_investment, investment_30pct_proxy, hsa_full, hsa_net_accessible
      const posBal = Math.max(0, line.rawBalance);
      stocksGross += posBal;
      if (line.rule === 'taxable_investment') {
        taxableInvestmentsGross += posBal;
        taxableInvestmentLines.push(line);
        // Sum signed unrealized capital gains across active positive-balance taxable accounts so
        // losses in one taxable brokerage offset gains in another (matching IRS netting & sheet M24)
        if (posBal > 0) {
          taxableCapGainsNetSum += line.capitalGain;
        }
      } else {
        investmentOtherDeduction += line.taxDeduction;
      }
    }
  }

  // Net unrealized capital gains across taxable brokerage accounts, clamped at >= 0 so net losses never inflate Zakat.
  // Cap against taxable brokerage accounts ONLY (never spilling over into HSA or 30%-proxy balances),
  // and reconcile per-account taxDeduction/netContribution proportionally so line sums === bucket totals.
  const totalCapitalGains = taxableCapGainsNetSum;
  const cgTaxRate = Math.min(1, Math.max(0, store.taxRates.capGainsFederal + store.taxRates.capGainsState));
  const perLineMaxTax = taxableInvestmentLines.map((line) => {
    const posBal = Math.max(0, line.rawBalance);
    return posBal > 0 ? Math.min(posBal, Math.max(0, line.capitalGain) * cgTaxRate) : 0;
  });
  const sumPositiveLineMaxTax = perLineMaxTax.reduce((s, v) => s + v, 0);
  const capGainsTaxDeduction = Math.min(
    taxableInvestmentsGross,
    sumPositiveLineMaxTax,
    Math.max(0, totalCapitalGains) * cgTaxRate
  );

  if (!snap && taxableInvestmentLines.length > 0) {
    const allocRatio = sumPositiveLineMaxTax > 0 ? capGainsTaxDeduction / sumPositiveLineMaxTax : 0;
    for (let i = 0; i < taxableInvestmentLines.length; i += 1) {
      const line = taxableInvestmentLines[i];
      const posBal = Math.max(0, line.rawBalance);
      const allocatedTax = Math.min(posBal, perLineMaxTax[i] * allocRatio);
      line.taxDeduction = allocatedTax;
      line.netContribution = Math.max(0, posBal - allocatedTax);
    }
  }

  const stocksNet = Math.max(0, stocksGross - investmentOtherDeduction - capGainsTaxDeduction);

  // 3. Liquid Cash & Live FX (never silently fall back to 1:1 USD when a foreign FX rate is missing)
  const liquidLines: ComputedLiquidLine[] = year.liquidItems.map((item) => {
    const code = normalizeCurrencyCode(item.currency);
    const conv = convertToUsd(item.amount, code, spot.fxRates, missingFxSet);
    return {
      id: item.id,
      name: item.name || code,
      amount: item.amount,
      currency: code,
      fxRateToUsd: conv.fxRate,
      usdValue: conv.usdValue,
      fxMissing: conv.fxMissing,
    };
  });
  const liquidTotal = liquidLines.reduce((sum, l) => sum + l.usdValue, 0);

  // 4. Receivables, Business Inventory & Other Debt
  const receivablesTotal = year.receivableItems.reduce((sum, r) => sum + Math.max(0, r.amount), 0);
  const businessTotal = year.businessItems.reduce((sum, b) => sum + Math.max(0, b.amount), 0);
  // Signed sum: positive = debt owed, negative = owed back to you (matches sheet S13)
  const otherDebtTotal = year.otherDebtItems.reduce((sum, d) => sum + d.amount, 0);

  // 5. Crypto
  const cryptoLines: ComputedCryptoLine[] = year.cryptoItems.map((c) => {
    const sym = c.symbol.trim().toUpperCase();
    const livePrice = sym && Number(spot.cryptoPrices[sym]) > 0 ? Number(spot.cryptoPrices[sym]) : null;
    const isLivePrice = Boolean(c.useLivePrice && livePrice !== null);
    const unitPriceUsd = isLivePrice ? livePrice! : c.manualPriceUsd;
    return {
      id: c.id,
      name: c.name || sym || 'Crypto',
      symbol: sym,
      quantity: c.quantity,
      unitPriceUsd,
      isLivePrice,
      usdValue: c.quantity * unitPriceUsd,
    };
  });
  const cryptoTotal = cryptoLines.reduce((sum, c) => sum + c.usdValue, 0);

  // 6. Accrued Pay Owed (Auto-detected from synced payroll or manual override)
  const primaryDetected: DetectedPaycheckInfo | null = snap
    ? snap.primaryPayDetected
      ? { ...snap.primaryPayDetected, description: 'Locked Snapshot' }
      : null
    : detectEarnerLatestPaycheck(
        transactions,
        accounts,
        classifications,
        ownership,
        'primary',
        year.zakatDate,
        ownerProfiles
      );
  const partnerDetected: DetectedPaycheckInfo | null = snap
    ? snap.partnerPayDetected
      ? { ...snap.partnerPayDetected, description: 'Locked Snapshot' }
      : null
    : detectEarnerLatestPaycheck(
        transactions,
        accounts,
        classifications,
        ownership,
        'partner',
        year.zakatDate,
        ownerProfiles
      );

  const primaryPay = computePayOwedForEarner(
    'primary',
    ownerProfiles.primaryName || 'Primary',
    {
      ...year.payOwed.primary,
      enabled: year.payOwed.primary.enabled && (year.ownerScope === 'all' || year.ownerScope === 'primary'),
    },
    primaryDetected,
    year.zakatDate
  );
  const partnerPay = computePayOwedForEarner(
    'partner',
    ownerProfiles.partnerName || 'Partner',
    {
      ...year.payOwed.partner,
      enabled: year.payOwed.partner.enabled && (year.ownerScope === 'all' || year.ownerScope === 'partner'),
    },
    partnerDetected,
    year.zakatDate
  );
  const payOwedTotal = primaryPay.amountOwed + partnerPay.amountOwed;

  // 7. Gold & Silver (with Karat & Fineness purity conversion; frozen when locked so live store edits never leak)
  const goldLines: ComputedMetalLine[] = snap
    ? Array.isArray(snap.goldLines)
      ? snap.goldLines.map((g) => ({ ...g }))
      : []
    : store.goldItems.map((item) => {
        const pureGrams = item.weightGrams * (item.karat / 24);
        return {
          id: item.id,
          name: item.name || 'Gold Item',
          weightGrams: item.weightGrams,
          purityLabel: `${item.karat}K`,
          pureGrams,
          worth: pureGrams * effectiveGoldPerGram,
        };
      });
  const silverLines: ComputedMetalLine[] = snap
    ? Array.isArray(snap.silverLines)
      ? snap.silverLines.map((s) => ({ ...s }))
      : []
    : store.silverItems.map((item) => {
        const pureGrams = item.weightGrams * (item.fineness / 1000);
        return {
          id: item.id,
          name: item.name || 'Silver Item',
          weightGrams: item.weightGrams,
          purityLabel: item.fineness === 925 ? '925 Sterling' : '999 Fine',
          pureGrams,
          worth: pureGrams * effectiveSilverPerGram,
        };
      });

  const goldTotalGrams = goldLines.reduce((sum, g) => sum + g.weightGrams, 0);
  const goldPureGrams = goldLines.reduce((sum, g) => sum + g.pureGrams, 0);
  const goldTotal = goldLines.reduce((sum, g) => sum + g.worth, 0);

  const silverTotalGrams = silverLines.reduce((sum, s) => sum + s.weightGrams, 0);
  const silverPureGrams = silverLines.reduce((sum, s) => sum + s.pureGrams, 0);
  const silverTotal = silverLines.reduce((sum, s) => sum + s.worth, 0);
  const goldSilverTotal = goldTotal + silverTotal;

  // 8. Section 4 & 5 Rollups (use frozen snapshot summary when locked)
  const savingsNet = snap
    ? snap.summary.savingsNet
    : bankTotal + liquidTotal + receivablesTotal + businessTotal + cryptoTotal + payOwedTotal - creditCardsTotal - otherDebtTotal;

  const finalRetirementGross = snap ? snap.summary.retirementGross : retirementGross;
  const finalRetirementTaxDeduction = snap ? snap.summary.retirementTaxDeduction : retirementTaxDeduction;
  const finalRetirementNet = snap ? snap.summary.retirementNet : retirementNet;
  const finalStocksGross = snap ? snap.summary.stocksGross : stocksGross;
  const finalTotalCapitalGains = snap ? snap.summary.totalCapitalGains : totalCapitalGains;
  const finalCapGainsTaxDeduction = snap ? snap.summary.capGainsTaxDeduction : capGainsTaxDeduction;
  const finalStocksNet = snap ? snap.summary.stocksNet : stocksNet;
  const finalGoldTotal = snap ? snap.summary.goldTotal : goldTotal;
  const finalSilverTotal = snap ? snap.summary.silverTotal : silverTotal;
  const finalGoldSilverTotal = snap ? snap.summary.goldSilverTotal : goldSilverTotal;

  const netZakatableWealth = snap
    ? snap.summary.netZakatableWealth
    : Math.max(0, savingsNet + finalRetirementNet + finalStocksNet + finalGoldSilverTotal);

  const effectiveNisabStandard = snap?.nisabStandard ?? store.nisabStandard;
  const effectiveNisabWeightStandard = snap?.nisabWeightStandard ?? store.nisabWeightStandard;
  const goldNisabGrams = effectiveNisabWeightStandard === 'hanafi' ? 87.48 : 85;
  const silverNisabGrams = effectiveNisabWeightStandard === 'hanafi' ? 612.36 : 595;
  const goldNisabValue = goldNisabGrams * effectiveGoldPerGram;
  const silverNisabValue = silverNisabGrams * effectiveSilverPerGram;
  const nisabThreshold = snap
    ? snap.summary.nisabThreshold
    : effectiveNisabStandard === 'gold'
      ? goldNisabValue
      : silverNisabValue;

  const isNisabMet = snap ? snap.summary.isNisabMet : netZakatableWealth >= nisabThreshold && netZakatableWealth > 0;
  const nisabMultiple = nisabThreshold > 0 ? netZakatableWealth / nisabThreshold : 0;

  const zakatRate = snap ? snap.summary.zakatRate : 0.025;
  const zakatOwed = snap ? snap.summary.zakatOwed : isNisabMet ? netZakatableWealth * zakatRate : 0;
  // Guard IEEE-754 floating-point drift (e.g., 750.0000000000001) from jumping +$50 on exact multiples of $50
  const roundedZakatBase = snap
    ? snap.summary.roundedZakatBase
    : zakatOwed > 0
      ? Math.max(50, Math.ceil(Math.max(0, zakatOwed - 1e-6) / 50) * 50)
      : 0;
  const extraFloat = snap && snap.extraFloat !== undefined ? snap.extraFloat : year.extraFloat;
  const totalTargetToDistribute = roundedZakatBase > 0 ? roundedZakatBase + extraFloat : 0;
  const monthlyPacing = totalTargetToDistribute / 12;

  // 9. Section 6 Distribution Verification
  const plannedTotal = year.distributions.reduce((sum, d) => sum + Math.max(0, d.amount), 0);
  const distributedTotal = year.distributions.reduce(
    (sum, d) => sum + (d.distributed ? Math.max(0, d.amount) : 0),
    0
  );
  const checkedCount = year.distributions.filter((d) => d.distributed).length;
  const rawRemainingUnallocated = totalTargetToDistribute - plannedTotal;
  const remainingUnallocated = Math.abs(rawRemainingUnallocated) < 0.005 ? 0 : rawRemainingUnallocated;
  const rawRemainingToDistribute = Math.max(0, totalTargetToDistribute - distributedTotal);
  const remainingToDistribute = rawRemainingToDistribute < 0.005 ? 0 : rawRemainingToDistribute;
  const distributionPct = computeDistributionPct(distributedTotal, totalTargetToDistribute);

  const todayIso = getTodayIsoDate();
  const lunarAnniversary: LunarAnniversarySummary | null = store.lunarZakatDay
    ? (() => {
        const configured = store.lunarZakatDay!;
        const upcoming = resolveUpcomingLunarOccurrences(configured, todayIso, 3);
        const yearNum = Number(year.yearId.slice(0, 4));
        const yearOccurrences = Number.isFinite(yearNum)
          ? resolveLunarDaysForGregorianYear(configured, yearNum)
          : [];
        const activeYearResolved = (() => {
          if (yearOccurrences.length === 0) return null;
          if (yearOccurrences.length === 1) return yearOccurrences[0].gregorianDate;
          const activeDt = parseIsoUtc(year.zakatDate);
          if (!activeDt) return yearOccurrences[0].gregorianDate;
          let best = yearOccurrences[0];
          let bestDiff = Infinity;
          for (const occ of yearOccurrences) {
            const occDt = parseIsoUtc(occ.gregorianDate);
            if (!occDt) continue;
            const diff = Math.abs(occDt.getTime() - activeDt.getTime());
            if (diff < bestDiff) {
              bestDiff = diff;
              best = occ;
            }
          }
          return best.gregorianDate;
        })();
        const matches = isDateOnLunarDay(year.zakatDate, configured);
        return {
          configuredDay: configured,
          label: formatLunarDayLabel(configured),
          nextOccurrence: upcoming[0] ?? null,
          upcomingOccurrences: upcoming,
          activeYearResolvedDate: activeYearResolved,
          activeDateMatchesLunarDay: matches,
        };
      })()
    : null;

  const missingFxCurrencies = Array.from(missingFxSet).sort();

  return {
    yearId: year.yearId,
    zakatDate: year.zakatDate,
    hijriDate: formatHijriDate(year.zakatDate),
    lunarAnniversary,
    isLocked,
    ownerScope: year.ownerScope,
    effectiveGoldPerGram,
    effectiveSilverPerGram,
    isGoldPriceOverridden,
    isSilverPriceOverridden,
    spotSource: spot.source,
    spotUpdatedAt: spot.updatedAt,
    hasMissingFxRates: missingFxCurrencies.length > 0,
    missingFxCurrencies,
    accountLines,
    accountsNeedingReview: accountLines.filter((a) => a.needsReview),
    liquidLines,
    cryptoLines,
    goldLines,
    silverLines,
    payOwedLines: [primaryPay, partnerPay],
    bankTotal,
    liquidTotal,
    receivablesTotal,
    businessTotal,
    cryptoTotal,
    payOwedTotal,
    creditCardsTotal,
    otherDebtTotal,
    savingsNet,
    retirementGross: finalRetirementGross,
    retirementTaxDeduction: finalRetirementTaxDeduction,
    retirementNet: finalRetirementNet,
    stocksGross: finalStocksGross,
    totalCapitalGains: finalTotalCapitalGains,
    capGainsTaxDeduction: finalCapGainsTaxDeduction,
    investmentOtherDeduction,
    stocksNet: finalStocksNet,
    goldTotalGrams,
    goldPureGrams,
    goldTotal: finalGoldTotal,
    silverTotalGrams,
    silverPureGrams,
    silverTotal: finalSilverTotal,
    goldSilverTotal: finalGoldSilverTotal,
    totalTaxAndFeeDeductions: finalRetirementTaxDeduction + finalCapGainsTaxDeduction + investmentOtherDeduction,
    totalDebtDeductions: creditCardsTotal + otherDebtTotal,
    netZakatableWealth,
    goldNisabGrams,
    silverNisabGrams,
    goldNisabValue,
    silverNisabValue,
    nisabThreshold,
    isNisabMet,
    nisabMultiple,
    zakatRate,
    zakatOwed,
    roundedZakatBase,
    extraFloat,
    totalTargetToDistribute,
    monthlyPacing,
    plannedTotal,
    distributedTotal,
    remainingUnallocated,
    remainingToDistribute,
    distributionPct,
    checkedCount,
    totalDistributionsCount: year.distributions.length,
  };
}

/** Captures an immutable snapshot of all live inputs & computed totals so past years never drift */
export function createLockedSnapshot(
  calc: ZakatCalculationResult,
  spotPrices: Partial<ZakatSpotPrices>,
  nisabConfig?: Pick<ZakatStore, 'nisabStandard' | 'nisabWeightStandard'>
): ZakatLockedSnapshot {
  const lockedAccounts: ZakatLockedAccountLine[] = calc.accountLines.map((a) => ({
    id: a.id,
    name: a.name,
    orgName: a.orgName,
    bucket: a.bucket,
    owner: a.owner,
    rule: a.rule,
    rawBalance: a.rawBalance,
    capitalGain: a.capitalGain,
    taxDeduction: a.taxDeduction,
    netContribution: a.netContribution,
    isManual: a.isManual,
  }));

  const nisabWeightStandard =
    nisabConfig?.nisabWeightStandard ?? (calc.goldNisabGrams > 86 ? 'hanafi' : 'standard');
  const nisabStandard =
    nisabConfig?.nisabStandard ??
    (Math.abs(calc.nisabThreshold - calc.silverNisabValue) <
    Math.abs(calc.nisabThreshold - calc.goldNisabValue)
      ? 'silver'
      : 'gold');

  const [primaryPay, partnerPay] = calc.payOwedLines;
  return {
    lockedAt: new Date().toISOString(),
    goldPerGram: calc.effectiveGoldPerGram,
    silverPerGram: calc.effectiveSilverPerGram,
    spotSource: calc.spotSource,
    fxRates: { ...(spotPrices.fxRates || { USD: 1 }) },
    cryptoPrices: { ...(spotPrices.cryptoPrices || {}) },
    accounts: lockedAccounts,
    goldLines: calc.goldLines.map((g) => ({ ...g })),
    silverLines: calc.silverLines.map((s) => ({ ...s })),
    extraFloat: calc.extraFloat,
    nisabStandard,
    nisabWeightStandard,
    primaryPayDetected: primaryPay.detected
      ? {
          lastPaycheckDate: primaryPay.detected.lastPaycheckDate,
          paycheckAmount: primaryPay.detected.paycheckAmount,
        }
      : null,
    partnerPayDetected: partnerPay.detected
      ? {
          lastPaycheckDate: partnerPay.detected.lastPaycheckDate,
          paycheckAmount: partnerPay.detected.paycheckAmount,
        }
      : null,
    summary: {
      savingsNet: calc.savingsNet,
      retirementGross: calc.retirementGross,
      retirementTaxDeduction: calc.retirementTaxDeduction,
      retirementNet: calc.retirementNet,
      stocksGross: calc.stocksGross,
      totalCapitalGains: calc.totalCapitalGains,
      capGainsTaxDeduction: calc.capGainsTaxDeduction,
      stocksNet: calc.stocksNet,
      goldTotal: calc.goldTotal,
      silverTotal: calc.silverTotal,
      goldSilverTotal: calc.goldSilverTotal,
      netZakatableWealth: calc.netZakatableWealth,
      nisabThreshold: calc.nisabThreshold,
      isNisabMet: calc.isNisabMet,
      zakatRate: calc.zakatRate,
      zakatOwed: calc.zakatOwed,
      roundedZakatBase: calc.roundedZakatBase,
    },
  };
}

export interface ZakatHistoryYearEntry {
  yearId: string;
  label: string;
  zakatDate: string;
  hijriDate: string;
  isLocked: boolean;
  isActive: boolean;
  isUncomputed?: boolean;
  netZakatableWealth: number;
  zakatOwed: number;
  targetTotal: number;
  plannedTotal: number;
  distributedTotal: number;
  remainingToDistribute: number;
  paidPct: number;
  checkedCount: number;
  totalDistributionsCount: number;
}

export interface ZakatHistorySummary {
  entries: ZakatHistoryYearEntry[]; // newest first
  chartEntries: ZakatHistoryYearEntry[]; // oldest -> newest for bar chart
  lifetimePaid: number;
  lifetimeTarget: number;
  completedYearsCount: number;
}

/**
 * Builds a clean multi-year history summary combining locked historical snapshots
 * with live computed totals for the active unlocked year.
 */
export function computeZakatHistorySummary(
  store: ZakatStore,
  activeCalc: ZakatCalculationResult
): ZakatHistorySummary {
  const entries: ZakatHistoryYearEntry[] = Object.values(store.years).map((yr) => {
    const isActive = yr.yearId === activeCalc.yearId;
    const isLocked = yr.status === 'locked' && Boolean(yr.lockedSnapshot);
    const isUncomputed = !isActive && !isLocked;

    const plannedTotal = yr.distributions.reduce((s, d) => s + Math.max(0, d.amount), 0);
    const distributedTotal = yr.distributions.reduce(
      (s, d) => s + (d.distributed ? Math.max(0, d.amount) : 0),
      0
    );
    const checkedCount = yr.distributions.filter((d) => d.distributed).length;

    let netZakatableWealth = 0;
    let zakatOwed = 0;
    let targetTotal = 0;

    if (isActive) {
      netZakatableWealth = activeCalc.netZakatableWealth;
      zakatOwed = activeCalc.zakatOwed;
      targetTotal = activeCalc.totalTargetToDistribute;
    } else if (isLocked && yr.lockedSnapshot) {
      netZakatableWealth = yr.lockedSnapshot.summary.netZakatableWealth;
      zakatOwed = yr.lockedSnapshot.summary.zakatOwed;
      const base = yr.lockedSnapshot.summary.roundedZakatBase;
      const snapFloat =
        yr.lockedSnapshot.extraFloat !== undefined ? yr.lockedSnapshot.extraFloat : yr.extraFloat;
      targetTotal = base > 0 ? base + snapFloat : 0;
    } else {
      // Unlocked non-active year: fall back to planned distributions until opened
      targetTotal = plannedTotal;
      zakatOwed = targetTotal;
    }

    const rawRemaining = Math.max(0, targetTotal - distributedTotal);
    const remainingToDistribute = rawRemaining < 0.005 ? 0 : rawRemaining;
    const paidPct =
      isUncomputed && targetTotal === 0 ? 0 : computeDistributionPct(distributedTotal, targetTotal);

    return {
      yearId: yr.yearId,
      label: yr.label,
      zakatDate: yr.zakatDate,
      hijriDate: formatHijriDate(yr.zakatDate),
      isLocked,
      isActive,
      isUncomputed,
      netZakatableWealth,
      zakatOwed,
      targetTotal,
      plannedTotal,
      distributedTotal,
      remainingToDistribute,
      paidPct,
      checkedCount,
      totalDistributionsCount: yr.distributions.length,
    };
  });

  // Sort newest first by zakatDate (fallback yearId)
  entries.sort((a, b) => b.zakatDate.localeCompare(a.zakatDate) || b.yearId.localeCompare(a.yearId));
  const chartEntries = [...entries].reverse();

  const lifetimePaid = entries.reduce((s, e) => s + e.distributedTotal, 0);
  const lifetimeTarget = entries.reduce((s, e) => s + e.targetTotal, 0);
  const completedYearsCount = entries.filter(
    (e) => !e.isUncomputed && e.distributedTotal > 0 && e.remainingToDistribute === 0
  ).length;

  return {
    entries,
    chartEntries,
    lifetimePaid,
    lifetimeTarget,
    completedYearsCount,
  };
}
