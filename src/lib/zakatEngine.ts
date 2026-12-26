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
  if (!dt) return iso;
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
  return sign * weekdays;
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

/** Resolves the exact Gregorian date of `lunarDay` within a given Gregorian year (e.g. 2026 -> 2026-03-09) */
export function resolveLunarDayForGregorianYear(
  lunarDay: ZakatLunarAnniversary,
  gregorianYear: number
): LunarOccurrence | null {
  const startIso = `${gregorianYear}-01-01`;
  const found = resolveNextLunarZakatAnniversary(lunarDay, startIso);
  if (found && found.gregorianDate.startsWith(`${gregorianYear}-`)) {
    return found;
  }
  return found;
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

  if (target) {
    const startSearch = addDaysIso(prevZakatDateIso, 300);
    const resolved = resolveNextLunarZakatAnniversary(target, startSearch);
    if (resolved) return resolved.gregorianDate;
  }
  return addDaysIso(prevZakatDateIso, 354);
}

// ============================================================================
// Dynamic Account Wrapper & Holdings Inference
// ============================================================================

export interface HoldingsCapitalGainInfo {
  autoGain: number;
  knownBasisCount: number;
  totalHoldingsCount: number;
  hasHoldingsCostBasis: boolean;
}

/**
 * Derives unrealized capital gains directly from synced SimpleFIN/Plaid holdings
 * (`Σ (marketValue - costBasis)` for holdings reporting a positive cost basis).
 */
export function deriveAccountCapitalGain(account: any): HoldingsCapitalGainInfo {
  const rawHoldings = Array.isArray(account?.holdings) ? account.holdings : [];
  let knownBasisCount = 0;
  let totalHoldingsCount = 0;
  let gainSum = 0;

  for (const h of rawHoldings) {
    if (!h || typeof h !== 'object') continue;
    const mv = Number(h.marketValue ?? h.market_value);
    if (!Number.isFinite(mv) || mv <= 0) continue;
    totalHoldingsCount += 1;
    const cbRaw = h.costBasis ?? h.cost_basis;
    const cb = cbRaw != null ? Number(cbRaw) : NaN;
    if (Number.isFinite(cb) && cb > 0) {
      knownBasisCount += 1;
      gainSum += mv - cb;
    }
  }

  return {
    autoGain: gainSum,
    knownBasisCount,
    totalHoldingsCount,
    hasHoldingsCostBasis: knownBasisCount > 0,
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
  const isHsa = /\bhsa\b|health\s*savings|healthequity|health\s*equity/.test(hay);
  const is457 = /\b457\b|457\s*\(?b\)?/.test(hay);
  const isRoth = /\broth\b/.test(hay);
  const isLoanOrMortgage = /\bmortgage\b|\bloan\b|\bauto\s*loan\b|\bstudent\b|\bheloc\b/.test(hay);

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

  const baseIncomeTxs = transactions.filter((t: any) =>
    isTrueIncomeTransaction(t, accountsList, classifications, transactions)
  );

  const salaryTxs = baseIncomeTxs.filter((t: any) => {
    const d = (t.description || t.name || '').toLowerCase();
    const c = (t.category || '').toLowerCase();
    return (
      !d.includes('dividend') &&
      !d.includes('interest') &&
      !d.includes('yield') &&
      !d.includes('small business') &&
      !d.includes('business revenue') &&
      !d.includes('shopify') &&
      !d.includes('stripe') &&
      !d.includes('consulting') &&
      !d.includes('freelance') &&
      !d.includes('bonus') &&
      c !== 'small business' &&
      c !== 'business income'
    );
  });

  const getTxOwner = (tx: any): 'primary' | 'partner' => {
    if (tx.accountId && accountsList.length > 0) {
      const acc = accountsList.find((a: any) => String(a.id) === String(tx.accountId));
      if (acc) {
        const own = getAccountOwnership(acc, ownership);
        if (own === 'primary' || own === 'partner') return own;
      }
    }
    const desc = (tx.description || tx.name || '').toLowerCase();
    const matched = matchOwnerByPayrollDescription(desc, ownerProfiles);
    if (matched) return matched;
    return 'primary';
  };

  // Pick the latest paycheck on or before zakatDateIso (falling back to latest overall if none before zakatDate)
  const earnerTxs = salaryTxs
    .filter((t: any) => t?.date && Number(t.amount) > 0 && getTxOwner(t) === earnerKey)
    .map((t: any) => ({
      date: String(t.date).slice(0, 10),
      amount: Number(t.amount) || 0,
      description: String(t.description || t.name || 'Payroll'),
    }))
    .filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (earnerTxs.length === 0) return null;

  const onOrBefore = zakatDateIso ? earnerTxs.find((t) => t.date <= zakatDateIso) : null;
  const chosen = onOrBefore || earnerTxs[0];
  return {
    lastPaycheckDate: chosen.date,
    paycheckAmount: chosen.amount,
    description: chosen.description,
  };
}

// ============================================================================
// Core Deterministic Calculation Engine
// ============================================================================

export interface ComputedAccountLine {
  id: string;
  name: string;
  orgName?: string;
  bucket: 'bank' | 'investment' | 'retirement' | 'debt';
  owner: AccountOwnership;
  rule: ZakatAccountRule;
  suggestedRuleWhenIncluded: ZakatAccountRule;
  rawBalance: number;
  /** Unrealized capital gain (auto-derived from holdings or overridden) */
  capitalGain: number;
  autoCapitalGain: number;
  hasHoldingsCostBasis: boolean;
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
  isStale?: boolean;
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
  fxMissing?: boolean;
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

  // Detailed line items
  accountLines: ComputedAccountLine[];
  accountsNeedingReview: ComputedAccountLine[];
  liquidLines: ComputedLiquidLine[];
  missingFxCurrencies?: string[];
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

function evaluateAccountRule(
  rawBalance: number,
  rule: ZakatAccountRule,
  capitalGain: number,
  rothBasis: number | null,
  taxRates: ZakatTaxRates
): { taxDeduction: number; netContribution: number } {
  const posBal = Math.max(0, rawBalance);
  const incTax = taxRates.incomeFederal + taxRates.incomeState;
  const cgTax = taxRates.capGainsFederal + taxRates.capGainsState;

  switch (rule) {
    case 'liquid_full':
      // Checking accounts can theoretically be slightly overdrawn; preserve signed balance
      return { taxDeduction: 0, netContribution: rawBalance };

    case 'taxable_investment': {
      // Positive unrealized capital gains incur Fed + State LTCG tax; net losses are handled at bucket or line level.
      // We compute per-account tax deduction here; bucket rollup also clamps total taxable capital gains at >= 0.
      const positiveGain = Math.max(0, capitalGain);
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
      const debtAbs = Math.abs(rawBalance);
      return { taxDeduction: 0, netContribution: -debtAbs };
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
  const accrualStartDate = effectiveDate ? addDaysIso(effectiveDate, -config.payLagDays) : '';
  const rawDays = accrualStartDate && zakatDateIso ? countNetworkDays(accrualStartDate, zakatDateIso) : 0;
  const workdays = config.workdaysPerPaycheck > 0 ? config.workdaysPerPaycheck : 10;
  // Cap stale paycheck accruals at 2 pay periods (min 22 workdays) so months-old dates never create phantom accrued pay
  const maxReasonableDays = Math.max(workdays * 2, 22);
  const unclampedDays = config.enabled ? Math.max(0, rawDays) : 0;
  const isStale = config.enabled && unclampedDays > maxReasonableDays;
  const daysOwed = isStale ? maxReasonableDays : unclampedDays;
  const amountOwed = config.enabled && effectiveAmount > 0 && daysOwed > 0
    ? (effectiveAmount * daysOwed) / workdays
    : 0;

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
    isStale,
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
        hasHoldingsCostBasis: true,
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

      const category = getAccountCategory(acc, classifications);
      const inferred = inferDefaultZakatRule(acc, category);
      const hasOverride = Object.prototype.hasOwnProperty.call(store.accountRuleOverrides, accId);
      const rule: ZakatAccountRule = hasOverride ? store.accountRuleOverrides[accId] : inferred.defaultRule;

      const rawBalance = Number(acc.balance) || 0;
      const holdingsInfo = deriveAccountCapitalGain(acc);
      const hasCapGainOverride =
        Object.prototype.hasOwnProperty.call(year.capitalGainOverrides, accId) &&
        year.capitalGainOverrides[accId] !== null;
      const capitalGain = hasCapGainOverride
        ? Number(year.capitalGainOverrides[accId]) || 0
        : holdingsInfo.autoGain;
      const rothBasis =
        Object.prototype.hasOwnProperty.call(year.rothBasisOverrides, accId)
          ? year.rothBasisOverrides[accId]
          : null;

      const { taxDeduction, netContribution } = evaluateAccountRule(
        rawBalance,
        rule,
        capitalGain,
        rothBasis,
        store.taxRates
      );

      // Flag newly connected retirement accounts or taxable brokerage accounts without holdings cost basis
      let needsReview = false;
      let reviewReason: string | undefined;
      if (!reviewedSet.has(accId)) {
        if (inferred.bucket === 'retirement' && !hasOverride && Math.abs(rawBalance) > 0) {
          needsReview = true;
          reviewReason = 'Confirm Include / Exclude for retirement account';
        } else if (
          rule === 'taxable_investment' &&
          !holdingsInfo.hasHoldingsCostBasis &&
          !hasCapGainOverride &&
          rawBalance > 0
        ) {
          needsReview = true;
          reviewReason = 'Broker omitted cost basis — add unrealized capital gain if applicable';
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
        autoCapitalGain: holdingsInfo.autoGain,
        hasHoldingsCostBasis: holdingsInfo.hasHoldingsCostBasis,
        isCapitalGainOverridden: hasCapGainOverride,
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
      const capGain = Number(m.capitalGain) || 0;
      const { taxDeduction, netContribution } = evaluateAccountRule(
        m.balance,
        m.rule,
        capGain,
        m.rothBasis ?? null,
        store.taxRates
      );
      accountLines.push({
        id: m.id,
        name: m.name || 'Manual Account',
        bucket: m.bucket,
        owner,
        rule: m.rule,
        suggestedRuleWhenIncluded: m.rule,
        rawBalance: m.balance,
        capitalGain: capGain,
        autoCapitalGain: 0,
        hasHoldingsCostBasis: false,
        isCapitalGainOverridden: capGain !== 0,
        rothBasis: m.rothBasis ?? null,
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
  let taxableCapGainsNetSum = 0;
  let investmentOtherDeduction = 0;

  let taxableInvGross = 0;
  for (const line of accountLines) {
    if (line.rule === 'exempt') continue;

    if (line.rule === 'liquid_full') {
      bankTotal += line.netContribution;
    } else if (line.rule === 'debt_deductible') {
      creditCardsTotal += Math.abs(line.rawBalance);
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
        taxableInvGross += posBal;
        // Sum signed unrealized capital gains across all taxable investment accounts so
        // losses in one taxable brokerage offset gains in another (matching IRS netting & sheet M24 = SUM(M16:M23))
        taxableCapGainsNetSum += line.capitalGain;
      } else {
        investmentOtherDeduction += line.taxDeduction;
      }
    }
  }

  // Net unrealized capital gains across taxable brokerage accounts, clamped strictly to taxableInvGross (never eroding HSAs!)
  const totalCapitalGains = taxableCapGainsNetSum;
  const cgTaxRate = Math.min(1, Math.max(0, store.taxRates.capGainsFederal + store.taxRates.capGainsState));
  const capGainsTaxDeduction = Math.min(
    Math.max(0, taxableInvGross),
    Math.max(0, totalCapitalGains) * cgTaxRate
  );
  const stocksNet = Math.max(0, stocksGross - investmentOtherDeduction - capGainsTaxDeduction);

  // Reconcile per-account taxable_investment taxDeduction & netContribution when cross-account losses or capping reduced total tax
  if (!snap) {
    const taxableLines = accountLines.filter((l) => l.rule === 'taxable_investment');
    const sumLineTax = taxableLines.reduce((s, l) => s + l.taxDeduction, 0);
    if (sumLineTax > 0 && Math.abs(sumLineTax - capGainsTaxDeduction) > 1e-6) {
      const ratio = capGainsTaxDeduction / sumLineTax;
      for (const l of taxableLines) {
        const adjTax = l.taxDeduction * ratio;
        l.taxDeduction = adjTax;
        l.netContribution = Math.max(0, Math.max(0, l.rawBalance) - adjTax);
      }
    }
  }

  // 3. Liquid Cash & Live FX (use fallback table before flagging missing; never silently convert unknown currency 1:1 USD)
  const missingFxSet = new Set<string>();
  const liquidLines: ComputedLiquidLine[] = year.liquidItems.map((item) => {
    const code = (item.currency || 'USD').toUpperCase();
    if (code === 'USD') {
      return {
        id: item.id,
        name: item.name || code,
        amount: item.amount,
        currency: code,
        fxRateToUsd: 1,
        usdValue: item.amount,
      };
    }
    const liveRate = Number(spot.fxRates[code]);
    const fallbackRate = Number(FALLBACK_SPOT_PRICES.fxRates[code]);
    const rate =
      Number.isFinite(liveRate) && liveRate > 0
        ? liveRate
        : Number.isFinite(fallbackRate) && fallbackRate > 0
          ? fallbackRate
          : 0;
    const fxMissing = rate <= 0;
    if (fxMissing) missingFxSet.add(code);
    const usdValue = fxMissing ? 0 : item.amount / rate;
    return {
      id: item.id,
      name: item.name || code,
      amount: item.amount,
      currency: code,
      fxRateToUsd: rate,
      usdValue,
      ...(fxMissing ? { fxMissing: true } : {}),
    };
  });
  const missingFxCurrencies = Array.from(missingFxSet);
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

  // 7. Gold & Silver (use frozen snapshot items when locked & stored so historical years never drift)
  const effectiveGoldItems = snap && Array.isArray(snap.goldItems) ? snap.goldItems : store.goldItems;
  const effectiveSilverItems = snap && Array.isArray(snap.silverItems) ? snap.silverItems : store.silverItems;

  const goldLines: ComputedMetalLine[] = effectiveGoldItems.map((item) => {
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
  const silverLines: ComputedMetalLine[] = effectiveSilverItems.map((item) => {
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

  const goldNisabGrams = store.nisabWeightStandard === 'hanafi' ? 87.48 : 85;
  const silverNisabGrams = store.nisabWeightStandard === 'hanafi' ? 612.36 : 595;
  const goldNisabValue = goldNisabGrams * effectiveGoldPerGram;
  const silverNisabValue = silverNisabGrams * effectiveSilverPerGram;
  const nisabThreshold = snap
    ? snap.summary.nisabThreshold
    : store.nisabStandard === 'gold'
      ? goldNisabValue
      : silverNisabValue;

  const isNisabMet = snap ? snap.summary.isNisabMet : netZakatableWealth >= nisabThreshold && netZakatableWealth > 0;
  const nisabMultiple = nisabThreshold > 0 ? netZakatableWealth / nisabThreshold : 0;

  const zakatRate = snap ? snap.summary.zakatRate : 0.025;
  const zakatOwed = snap ? snap.summary.zakatOwed : isNisabMet ? netZakatableWealth * zakatRate : 0;
  // Epsilon guard avoids IEEE-754 float overshoot (e.g. 350.00000000000006 jumping to $400)
  const roundedZakatBase = snap
    ? snap.summary.roundedZakatBase
    : zakatOwed > 0
      ? Math.ceil(Math.max(0, zakatOwed - 1e-9) / 50) * 50
      : 0;
  const extraFloat = year.extraFloat;
  const totalTargetToDistribute = roundedZakatBase > 0 ? roundedZakatBase + extraFloat : 0;
  const monthlyPacing = totalTargetToDistribute / 12;

  // 9. Section 6 Distribution Verification
  const plannedTotal = year.distributions.reduce((sum, d) => sum + Math.max(0, d.amount), 0);
  const distributedTotal = year.distributions.reduce(
    (sum, d) => sum + (d.distributed ? Math.max(0, d.amount) : 0),
    0
  );
  const checkedCount = year.distributions.filter((d) => d.distributed).length;
  const remainingUnallocated = totalTargetToDistribute - plannedTotal;
  const remainingToDistribute = Math.max(0, totalTargetToDistribute - distributedTotal);
  const distributionPct =
    totalTargetToDistribute > 0
      ? Math.min(100, Math.round((distributedTotal / totalTargetToDistribute) * 100))
      : 0;

  const todayIso = getTodayIsoDate();
  const activeHijriParts = getHijriDateParts(year.zakatDate);
  const lunarAnniversary: LunarAnniversarySummary | null = store.lunarZakatDay
    ? (() => {
        const upcoming = resolveUpcomingLunarOccurrences(store.lunarZakatDay!, todayIso, 3);
        const yearNum = Number(year.yearId.slice(0, 4));
        const activeYearResolved = Number.isFinite(yearNum)
          ? resolveLunarDayForGregorianYear(store.lunarZakatDay!, yearNum)?.gregorianDate ?? null
          : null;
        const matches = Boolean(
          activeHijriParts &&
            activeHijriParts.month === store.lunarZakatDay!.month &&
            (activeHijriParts.day === store.lunarZakatDay!.day ||
              (store.lunarZakatDay!.day === 30 && activeHijriParts.day === 29))
        );
        return {
          configuredDay: store.lunarZakatDay!,
          label: formatLunarDayLabel(store.lunarZakatDay!),
          nextOccurrence: upcoming[0] ?? null,
          upcomingOccurrences: upcoming,
          activeYearResolvedDate: activeYearResolved,
          activeDateMatchesLunarDay: matches,
        };
      })()
    : null;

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
    accountLines,
    accountsNeedingReview: accountLines.filter((a) => a.needsReview),
    liquidLines,
    ...(missingFxCurrencies.length > 0 ? { missingFxCurrencies } : {}),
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
  spotPrices: Partial<ZakatSpotPrices>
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

  const validKarats = [24, 22, 21, 18, 14] as const;
  const lockedGoldItems = calc.goldLines.map((g) => {
    const parsedK = parseInt(g.purityLabel, 10);
    const karat = (validKarats.includes(parsedK as any) ? parsedK : 24) as (typeof validKarats)[number];
    return {
      id: g.id,
      name: g.name,
      weightGrams: g.weightGrams,
      karat,
    };
  });
  const lockedSilverItems = calc.silverLines.map((s) => ({
    id: s.id,
    name: s.name,
    weightGrams: s.weightGrams,
    fineness: (s.purityLabel.includes('925') ? 925 : 999) as 925 | 999,
  }));

  const [primaryPay, partnerPay] = calc.payOwedLines;
  return {
    lockedAt: new Date().toISOString(),
    goldPerGram: calc.effectiveGoldPerGram,
    silverPerGram: calc.effectiveSilverPerGram,
    spotSource: calc.spotSource,
    fxRates: { ...(spotPrices.fxRates || { USD: 1 }) },
    cryptoPrices: { ...(spotPrices.cryptoPrices || {}) },
    accounts: lockedAccounts,
    goldItems: lockedGoldItems,
    silverItems: lockedSilverItems,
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
    const isActive = yr.yearId === store.activeYearId;
    const isLocked = yr.status === 'locked' && Boolean(yr.lockedSnapshot);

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
      targetTotal = base > 0 ? base + yr.extraFloat : distributedTotal;
    } else {
      // Unlocked non-active year: fall back to planned/distributed figures until opened
      targetTotal = Math.max(plannedTotal, distributedTotal);
      zakatOwed = targetTotal;
    }

    const remainingToDistribute = Math.max(0, targetTotal - distributedTotal);
    const paidPct =
      targetTotal > 0
        ? Math.min(100, Math.round((distributedTotal / targetTotal) * 100))
        : distributedTotal > 0
          ? 100
          : 0;

    return {
      yearId: yr.yearId,
      label: yr.label,
      zakatDate: yr.zakatDate,
      hijriDate: formatHijriDate(yr.zakatDate),
      isLocked,
      isActive,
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
  const completedYearsCount = entries.filter((e) => e.distributedTotal > 0 && e.remainingToDistribute === 0).length;

  return {
    entries,
    chartEntries,
    lifetimePaid,
    lifetimeTarget,
    completedYearsCount,
  };
}
