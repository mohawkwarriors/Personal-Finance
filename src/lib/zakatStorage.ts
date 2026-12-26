export const ZAKAT_STORAGE_KEY = 'personal_finance_zakat_settings_v1';
export const LEGACY_ZAKAT_STORAGE_KEY = 'persoanal_finance_zakat_settings_v1';
export const ZAKAT_UPDATED_EVENT = 'zakat-settings-updated';

export type ZakatExtraFloat = 0 | 50 | 100 | 200;
export const ZAKAT_EXTRA_FLOAT_OPTIONS: readonly ZakatExtraFloat[] = [0, 50, 100, 200] as const;

export type ZakatRateType = 'lunar';
export type ZakatNisabStandard = 'gold' | 'silver';
export type ZakatNisabWeightStandard = 'standard' | 'hanafi';
export type ZakatOwnerScope = 'all' | 'primary' | 'partner';

export type GoldKarat = 24 | 22 | 21 | 18 | 14;
export type SilverFineness = 999 | 925;

export type ZakatAccountRule =
  | 'liquid_full'
  | 'taxable_investment'
  | 'investment_30pct_proxy'
  | 'hsa_full'
  | 'hsa_net_accessible'
  | 'retirement_pretax_penalized'
  | 'retirement_pretax_no_penalty'
  | 'retirement_roth'
  | 'debt_deductible'
  | 'exempt';

export interface ZakatTaxRates {
  earlyWithdrawal: number;  // e.g. 0.10 (10%)
  incomeFederal: number;    // e.g. 0.35 (35%)
  incomeState: number;      // e.g. 0.093 (9.3%)
  capGainsFederal: number;  // e.g. 0.15 (15%)
  capGainsState: number;    // e.g. 0.093 (9.3%)
  hsaEarlyPenalty: number;  // e.g. 0.20 (20%)
}

export interface ZakatGoldItem {
  id: string;
  name: string;
  weightGrams: number;
  karat: GoldKarat;
}

export interface ZakatSilverItem {
  id: string;
  name: string;
  weightGrams: number;
  fineness: SilverFineness;
}

export interface ZakatLiquidItem {
  id: string;
  name: string;
  /** Value in the item's native currency (USD if currency === 'USD') */
  amount: number;
  /** ISO currency code, e.g. 'USD', 'GBP', 'TRY', 'CNY', 'EUR', 'SAR', 'AED', 'CAD', 'PKR', 'INR' */
  currency: string;
}

export interface ZakatManualAmountItem {
  id: string;
  name: string;
  /** Signed for otherDebtItems (negative = owed back to you); non-negative for receivables/business */
  amount: number;
}

export interface ZakatCryptoItem {
  id: string;
  name: string;
  /** Optional ticker symbol for live Coinbase spot lookup (e.g. 'ADA', 'BTC', 'ETH') */
  symbol: string;
  quantity: number;
  manualPriceUsd: number;
  useLivePrice: boolean;
}

export interface ZakatManualAccountItem {
  id: string;
  name: string;
  bucket: 'bank' | 'investment' | 'retirement' | 'debt';
  balance: number;
  rule: ZakatAccountRule;
  /** Optional unrealized capital gain for manual taxable investment accounts */
  capitalGain?: number;
  /** Optional Roth contribution basis for manual Roth accounts */
  rothBasis?: number | null;
  owner?: 'primary' | 'partner' | 'joint';
}

export interface ZakatEarnerPayConfig {
  enabled: boolean;
  useAutoDetect: boolean;
  /** ISO YYYY-MM-DD of the most recent paycheck */
  lastPaycheckDate: string;
  paycheckAmount: number;
  /** Days before lastPaycheckDate where accrued unpaid days begin (spreadsheet uses 4) */
  payLagDays: number;
  /** Workdays per paycheck (Weekly=5, Bi-weekly=10, Semi-monthly=10.83, Monthly=21.67) */
  workdaysPerPaycheck: number;
}

export interface ZakatDistributionItem {
  id: string;
  recipient: string;
  amount: number;
  distributed: boolean;
  distributedDate?: string;
  note?: string;
}

export interface ZakatLockedAccountLine {
  id: string;
  name: string;
  orgName?: string;
  bucket: 'bank' | 'investment' | 'retirement' | 'debt';
  owner: 'primary' | 'partner' | 'joint';
  rule: ZakatAccountRule;
  rawBalance: number;
  capitalGain: number;
  taxDeduction: number;
  netContribution: number;
  isManual?: boolean;
}

export interface ZakatLockedMetalLine {
  id: string;
  name: string;
  weightGrams: number;
  purityLabel: string;
  pureGrams: number;
  worth: number;
}

export interface ZakatLockedSnapshot {
  lockedAt: string;
  goldPerGram: number;
  silverPerGram: number;
  spotSource: string;
  fxRates: Record<string, number>;
  cryptoPrices: Record<string, number>;
  accounts: ZakatLockedAccountLine[];
  goldLines?: ZakatLockedMetalLine[];
  silverLines?: ZakatLockedMetalLine[];
  extraFloat?: ZakatExtraFloat;
  nisabStandard?: ZakatNisabStandard;
  nisabWeightStandard?: ZakatNisabWeightStandard;
  primaryPayDetected: { lastPaycheckDate: string; paycheckAmount: number } | null;
  partnerPayDetected: { lastPaycheckDate: string; paycheckAmount: number } | null;
  summary: {
    savingsNet: number;
    retirementGross: number;
    retirementTaxDeduction: number;
    retirementNet: number;
    stocksGross: number;
    totalCapitalGains: number;
    capGainsTaxDeduction: number;
    stocksNet: number;
    goldTotal: number;
    silverTotal: number;
    goldSilverTotal: number;
    netZakatableWealth: number;
    nisabThreshold: number;
    isNisabMet: boolean;
    zakatRate: number;
    zakatOwed: number;
    roundedZakatBase: number;
  };
}

export interface ZakatYearRecord {
  yearId: string;
  label: string;
  zakatDate: string; // ISO YYYY-MM-DD
  status: 'live' | 'locked';
  extraFloat: ZakatExtraFloat;
  ownerScope: ZakatOwnerScope;
  /** Per-account unrealized capital gain manual override (keyed by synced account.id) */
  capitalGainOverrides: Record<string, number | null>;
  /** Per-account total cost basis anchor (keyed by synced account.id) — auto-calculates gain as (liveBalance - costBasis) */
  costBasisOverrides: Record<string, number | null>;
  /** Optional Roth contributions cost basis override (keyed by synced account.id) */
  rothBasisOverrides: Record<string, number | null>;
  /** Additional non-synced cash & foreign currencies */
  liquidItems: ZakatLiquidItem[];
  /** Money owed to you (expected bonuses, personal loans out) */
  receivableItems: ZakatManualAmountItem[];
  /** Business inventory & trade receivables (for any side business/LLC) */
  businessItems: ZakatManualAmountItem[];
  /** Crypto holdings */
  cryptoItems: ZakatCryptoItem[];
  /** Other immediate debts/payables (signed: negative reduces debt / owed back to you) */
  otherDebtItems: ZakatManualAmountItem[];
  /** Optional non-synced bank/brokerage/retirement/debt accounts */
  manualAccounts: ZakatManualAccountItem[];
  payOwed: {
    primary: ZakatEarnerPayConfig;
    partner: ZakatEarnerPayConfig;
  };
  distributions: ZakatDistributionItem[];
  spotPriceOverrides: {
    goldPerGram: number | null;
    silverPerGram: number | null;
  };
  lockedSnapshot: ZakatLockedSnapshot | null;
}

export interface ZakatLunarAnniversary {
  /** Hijri lunar month (1 = Muharram ... 9 = Ramadan ... 12 = Dhu al-Hijjah) */
  month: number;
  /** Hijri day of month (1..30) */
  day: number;
}

export const DEFAULT_LUNAR_ZAKAT_DAY: ZakatLunarAnniversary = {
  month: 9, // Ramadan
  day: 20,  // 20th of Ramadan
};

export interface ZakatStore {
  version: 2;
  updatedAt: number;
  activeYearId: string;
  rateType: ZakatRateType;
  nisabStandard: ZakatNisabStandard;
  nisabWeightStandard: ZakatNisabWeightStandard;
  defaultExtraFloat: ZakatExtraFloat;
  /** Configured recurring Hijri lunar Zakat anniversary day (e.g. 20th of Ramadan) */
  lunarZakatDay: ZakatLunarAnniversary | null;
  taxRates: ZakatTaxRates;
  /** Carry-forward precious metals inventory */
  goldItems: ZakatGoldItem[];
  silverItems: ZakatSilverItem[];
  /** Per-account Zakat treatment overrides keyed by synced account.id (carries forward across years) */
  accountRuleOverrides: Record<string, ZakatAccountRule>;
  /** Synced account IDs explicitly reviewed by the user (clears 'New account to review' badge) */
  reviewedAccountIds: string[];
  /** Multi-year Zakat workspaces / historical locked snapshots */
  years: Record<string, ZakatYearRecord>;
}

/** Legacy v1 shape retained for clean backward-compatible migration */
export interface LegacyZakatSettingsV1 {
  includeRetirement?: boolean;
  rateType?: 'solar' | 'lunar';
  nisabStandard?: 'gold' | 'silver';
  customCash?: number | null;
  customInvestments?: number | null;
  customRetirement?: number | null;
  customLiabilities?: number | null;
  additionalGold?: number;
  additionalBusiness?: number;
  paidAmount?: number;
  selectedYear?: number;
}

/** Alias kept so existing imports continue compiling cleanly */
export type ZakatSettings = ZakatStore;

export const DEFAULT_ZAKAT_TAX_RATES: ZakatTaxRates = {
  earlyWithdrawal: 0.10,
  incomeFederal: 0.35,
  incomeState: 0.093,
  capGainsFederal: 0.15,
  capGainsState: 0.093,
  hsaEarlyPenalty: 0.20,
};

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultEarnerPayConfig(): ZakatEarnerPayConfig {
  return {
    enabled: true,
    useAutoDetect: true,
    lastPaycheckDate: '',
    paycheckAmount: 0,
    payLagDays: 4,
    workdaysPerPaycheck: 10,
  };
}

export function createDefaultYearRecord(
  yearId: string,
  zakatDate: string,
  extraFloat: ZakatExtraFloat = 100
): ZakatYearRecord {
  return {
    yearId,
    label: yearId,
    zakatDate,
    status: 'live',
    extraFloat,
    ownerScope: 'all',
    capitalGainOverrides: {},
    costBasisOverrides: {},
    rothBasisOverrides: {},
    liquidItems: [],
    receivableItems: [],
    businessItems: [],
    cryptoItems: [],
    otherDebtItems: [],
    manualAccounts: [],
    payOwed: {
      primary: createDefaultEarnerPayConfig(),
      partner: createDefaultEarnerPayConfig(),
    },
    distributions: [],
    spotPriceOverrides: {
      goldPerGram: null,
      silverPerGram: null,
    },
    lockedSnapshot: null,
  };
}

export function createDefaultZakatStore(): ZakatStore {
  const todayIso = getTodayIsoDate();
  const yearId = todayIso.slice(0, 4);
  return {
    version: 2,
    updatedAt: 0,
    activeYearId: yearId,
    rateType: 'lunar',
    nisabStandard: 'gold',
    nisabWeightStandard: 'standard',
    defaultExtraFloat: 100,
    lunarZakatDay: { ...DEFAULT_LUNAR_ZAKAT_DAY },
    taxRates: { ...DEFAULT_ZAKAT_TAX_RATES },
    goldItems: [],
    silverItems: [],
    accountRuleOverrides: {},
    reviewedAccountIds: [],
    years: {
      [yearId]: createDefaultYearRecord(yearId, todayIso, 100),
    },
  };
}

export const DEFAULT_ZAKAT_SETTINGS: ZakatStore = createDefaultZakatStore();

const VALID_ACCOUNT_RULES = new Set<ZakatAccountRule>([
  'liquid_full',
  'taxable_investment',
  'investment_30pct_proxy',
  'hsa_full',
  'hsa_net_accessible',
  'retirement_pretax_penalized',
  'retirement_pretax_no_penalty',
  'retirement_roth',
  'debt_deductible',
  'exempt',
]);

/**
 * Strictly parses a finite number, rejecting null, undefined, empty/whitespace strings,
 * booleans, arrays, objects, NaN, and Infinity.
 */
function parseStrictNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function sanitizeExtraFloat(v: unknown, fallback: ZakatExtraFloat = 100): ZakatExtraFloat {
  const n = parseStrictNumber(v);
  if (n === 0 || n === 50 || n === 100 || n === 200) return n;
  return fallback;
}

function sanitizeFinite(v: unknown, fallback = 0): number {
  const n = parseStrictNumber(v);
  return n !== null ? n : fallback;
}

function sanitizeNonNeg(v: unknown, fallback = 0): number {
  const n = parseStrictNumber(v);
  return n !== null && n >= 0 ? n : fallback;
}

function sanitizeRate(v: unknown, fallback: number): number {
  const n = parseStrictNumber(v);
  if (n === null || n < 0 || n > 1) return fallback;
  return n;
}

function isValidIsoCalendarDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function sanitizeIsoDate(v: unknown, fallback: string): string {
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (isValidIsoCalendarDate(trimmed)) return trimmed;
  }
  return fallback;
}

function synthesizeYearDate(yearStr: string, todayIso: string): string {
  if (!/^\d{4}$/.test(yearStr)) return todayIso;
  const candidate = `${yearStr}-${todayIso.slice(5)}`;
  if (isValidIsoCalendarDate(candidate)) return candidate;
  // Clamp Leap Day (Feb 29) to Feb 28 on non-leap target years
  if (todayIso.slice(5) === '02-29') return `${yearStr}-02-28`;
  return `${yearStr}-01-01`;
}

function sanitizeGoldKarat(v: unknown): GoldKarat {
  const n = parseStrictNumber(v);
  if (n === 24 || n === 22 || n === 21 || n === 18 || n === 14) return n;
  return 24;
}

function sanitizeSilverFineness(v: unknown): SilverFineness {
  const n = parseStrictNumber(v);
  if (n === 999 || n === 925) return n;
  return 999;
}

function sanitizeEarnerPayConfig(raw: any): ZakatEarnerPayConfig {
  const def = createDefaultEarnerPayConfig();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  const workdays = sanitizeFinite(raw.workdaysPerPaycheck, def.workdaysPerPaycheck);
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : def.enabled,
    useAutoDetect: typeof raw.useAutoDetect === 'boolean' ? raw.useAutoDetect : def.useAutoDetect,
    lastPaycheckDate: sanitizeIsoDate(raw.lastPaycheckDate, ''),
    paycheckAmount: sanitizeNonNeg(raw.paycheckAmount, 0),
    payLagDays: Math.max(0, Math.min(31, Math.round(sanitizeNonNeg(raw.payLagDays, def.payLagDays)))),
    workdaysPerPaycheck: workdays > 0 && workdays <= 31 ? workdays : def.workdaysPerPaycheck,
  };
}

function sanitizeLockedMetalLines(raw: unknown): ZakatLockedMetalLine[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
    .map((item: any) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('met'),
      name: String(item.name || '').slice(0, 80),
      weightGrams: sanitizeNonNeg(item.weightGrams, 0),
      purityLabel: String(item.purityLabel || '').slice(0, 32),
      pureGrams: sanitizeNonNeg(item.pureGrams, 0),
      worth: sanitizeNonNeg(item.worth, 0),
    }));
}

function sanitizeLockedPayDetected(
  raw: unknown
): { lastPaycheckDate: string; paycheckAmount: number } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const date = sanitizeIsoDate(obj.lastPaycheckDate, '');
  const amt = parseStrictNumber(obj.paycheckAmount);
  if (!date || amt === null || amt < 0) return null;
  return { lastPaycheckDate: date, paycheckAmount: amt };
}

export function sanitizeLockedSnapshot(raw: unknown): ZakatLockedSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, any>;

  if (typeof obj.lockedAt !== 'string' || !obj.lockedAt.trim()) return null;
  if (!Array.isArray(obj.accounts)) return null;
  if (!obj.summary || typeof obj.summary !== 'object' || Array.isArray(obj.summary)) return null;

  const s = obj.summary as Record<string, unknown>;
  const savingsNet = parseStrictNumber(s.savingsNet);
  const retirementGross = parseStrictNumber(s.retirementGross);
  const retirementTaxDeduction = parseStrictNumber(s.retirementTaxDeduction);
  const retirementNet = parseStrictNumber(s.retirementNet);
  const stocksGross = parseStrictNumber(s.stocksGross);
  const totalCapitalGains = parseStrictNumber(s.totalCapitalGains);
  const capGainsTaxDeduction = parseStrictNumber(s.capGainsTaxDeduction);
  const stocksNet = parseStrictNumber(s.stocksNet);
  const goldTotal = parseStrictNumber(s.goldTotal);
  const silverTotal = parseStrictNumber(s.silverTotal);
  const goldSilverTotal = parseStrictNumber(s.goldSilverTotal);
  const netZakatableWealth = parseStrictNumber(s.netZakatableWealth);
  const nisabThreshold = parseStrictNumber(s.nisabThreshold);
  const zakatRate = parseStrictNumber(s.zakatRate);
  const zakatOwed = parseStrictNumber(s.zakatOwed);
  const roundedZakatBase = parseStrictNumber(s.roundedZakatBase);

  if (
    savingsNet === null ||
    retirementGross === null ||
    retirementTaxDeduction === null ||
    retirementNet === null ||
    stocksGross === null ||
    totalCapitalGains === null ||
    capGainsTaxDeduction === null ||
    stocksNet === null ||
    goldTotal === null ||
    silverTotal === null ||
    goldSilverTotal === null ||
    netZakatableWealth === null ||
    nisabThreshold === null ||
    zakatRate === null ||
    zakatOwed === null ||
    roundedZakatBase === null ||
    typeof s.isNisabMet !== 'boolean'
  ) {
    return null;
  }

  const accounts: ZakatLockedAccountLine[] = obj.accounts
    .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
    .map((item: any) => {
      const bucket =
        item.bucket === 'investment' || item.bucket === 'retirement' || item.bucket === 'debt'
          ? item.bucket
          : 'bank';
      const rule: ZakatAccountRule = VALID_ACCOUNT_RULES.has(item.rule) ? item.rule : 'exempt';
      const owner: 'primary' | 'partner' | 'joint' =
        item.owner === 'primary' || item.owner === 'partner' ? item.owner : 'joint';
      return {
        id: typeof item.id === 'string' && item.id ? item.id : createId('sacc'),
        name: String(item.name || 'Account').slice(0, 80),
        orgName: typeof item.orgName === 'string' && item.orgName ? item.orgName.slice(0, 80) : undefined,
        bucket,
        owner,
        rule,
        rawBalance: sanitizeFinite(item.rawBalance, 0),
        capitalGain: sanitizeFinite(item.capitalGain, 0),
        taxDeduction: sanitizeNonNeg(item.taxDeduction, 0),
        netContribution: sanitizeFinite(item.netContribution, 0),
        isManual: Boolean(item.isManual),
      };
    });

  const fxRates: Record<string, number> = { USD: 1 };
  if (obj.fxRates && typeof obj.fxRates === 'object' && !Array.isArray(obj.fxRates)) {
    for (const [k, v] of Object.entries(obj.fxRates)) {
      const code = k.trim().toUpperCase();
      const rate = parseStrictNumber(v);
      if (/^[A-Z]{3}$/.test(code) && rate !== null && rate > 0) {
        fxRates[code] = rate;
      }
    }
  }

  const cryptoPrices: Record<string, number> = {};
  if (obj.cryptoPrices && typeof obj.cryptoPrices === 'object' && !Array.isArray(obj.cryptoPrices)) {
    for (const [k, v] of Object.entries(obj.cryptoPrices)) {
      const sym = k.trim().toUpperCase();
      const price = parseStrictNumber(v);
      if (/^[A-Z0-9]{1,10}$/.test(sym) && price !== null && price > 0) {
        cryptoPrices[sym] = price;
      }
    }
  }

  const goldLines = sanitizeLockedMetalLines(obj.goldLines);
  const silverLines = sanitizeLockedMetalLines(obj.silverLines);
  const extraFloat =
    obj.extraFloat !== undefined ? sanitizeExtraFloat(obj.extraFloat, 0) : undefined;
  const nisabStandard: ZakatNisabStandard | undefined =
    obj.nisabStandard === 'gold' || obj.nisabStandard === 'silver' ? obj.nisabStandard : undefined;
  const nisabWeightStandard: ZakatNisabWeightStandard | undefined =
    obj.nisabWeightStandard === 'standard' || obj.nisabWeightStandard === 'hanafi'
      ? obj.nisabWeightStandard
      : undefined;

  return {
    lockedAt: obj.lockedAt.trim().slice(0, 40),
    goldPerGram: sanitizeNonNeg(obj.goldPerGram, 0),
    silverPerGram: sanitizeNonNeg(obj.silverPerGram, 0),
    spotSource: typeof obj.spotSource === 'string' && obj.spotSource ? obj.spotSource.slice(0, 60) : 'snapshot',
    fxRates,
    cryptoPrices,
    accounts,
    ...(goldLines !== undefined ? { goldLines } : {}),
    ...(silverLines !== undefined ? { silverLines } : {}),
    ...(extraFloat !== undefined ? { extraFloat } : {}),
    ...(nisabStandard !== undefined ? { nisabStandard } : {}),
    ...(nisabWeightStandard !== undefined ? { nisabWeightStandard } : {}),
    primaryPayDetected: sanitizeLockedPayDetected(obj.primaryPayDetected),
    partnerPayDetected: sanitizeLockedPayDetected(obj.partnerPayDetected),
    summary: {
      savingsNet,
      retirementGross,
      retirementTaxDeduction,
      retirementNet,
      stocksGross,
      totalCapitalGains,
      capGainsTaxDeduction,
      stocksNet,
      goldTotal,
      silverTotal,
      goldSilverTotal,
      netZakatableWealth,
      nisabThreshold,
      isNisabMet: s.isNisabMet,
      zakatRate,
      zakatOwed,
      roundedZakatBase,
    },
  };
}

function sanitizeYearRecord(raw: any, fallbackYearId: string, defaultFloat: ZakatExtraFloat): ZakatYearRecord {
  const todayIso = getTodayIsoDate();
  const safeYearId = typeof raw?.yearId === 'string' && raw.yearId.trim() ? raw.yearId.trim().slice(0, 32) : fallbackYearId;
  const fallbackDate = synthesizeYearDate(safeYearId, todayIso);

  const capOverrides: Record<string, number | null> = {};
  if (raw?.capitalGainOverrides && typeof raw.capitalGainOverrides === 'object' && !Array.isArray(raw.capitalGainOverrides)) {
    for (const [k, v] of Object.entries(raw.capitalGainOverrides)) {
      if (v === null) {
        capOverrides[k] = null;
      } else {
        const n = parseStrictNumber(v);
        if (n !== null) capOverrides[k] = n;
      }
    }
  }

  const costBasisOverrides: Record<string, number | null> = {};
  if (raw?.costBasisOverrides && typeof raw.costBasisOverrides === 'object' && !Array.isArray(raw.costBasisOverrides)) {
    for (const [k, v] of Object.entries(raw.costBasisOverrides)) {
      if (v === null) {
        costBasisOverrides[k] = null;
      } else {
        const n = parseStrictNumber(v);
        if (n !== null && n >= 0) costBasisOverrides[k] = n;
      }
    }
  }

  const rothOverrides: Record<string, number | null> = {};
  if (raw?.rothBasisOverrides && typeof raw.rothBasisOverrides === 'object' && !Array.isArray(raw.rothBasisOverrides)) {
    for (const [k, v] of Object.entries(raw.rothBasisOverrides)) {
      if (v === null) {
        rothOverrides[k] = null;
      } else {
        const n = parseStrictNumber(v);
        if (n !== null && n >= 0) rothOverrides[k] = n;
      }
    }
  }

  const liquidItems: ZakatLiquidItem[] = Array.isArray(raw?.liquidItems)
    ? raw.liquidItems
        .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item: any) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createId('liq'),
          name: String(item.name || '').slice(0, 80),
          amount: sanitizeNonNeg(item.amount, 0),
          currency: typeof item.currency === 'string' && /^[A-Z]{3}$/i.test(item.currency.trim())
            ? item.currency.trim().toUpperCase()
            : 'USD',
        }))
    : [];

  const sanitizeManualList = (arr: any, allowNegative: boolean, prefix: string): ZakatManualAmountItem[] =>
    Array.isArray(arr)
      ? arr
          .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
          .map((item: any) => ({
            id: typeof item.id === 'string' && item.id ? item.id : createId(prefix),
            name: String(item.name || '').slice(0, 80),
            amount: allowNegative ? sanitizeFinite(item.amount, 0) : sanitizeNonNeg(item.amount, 0),
          }))
      : [];

  const cryptoItems: ZakatCryptoItem[] = Array.isArray(raw?.cryptoItems)
    ? raw.cryptoItems
        .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item: any) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createId('cry'),
          name: String(item.name || '').slice(0, 60),
          symbol: String(item.symbol || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
          quantity: sanitizeNonNeg(item.quantity, 0),
          manualPriceUsd: sanitizeNonNeg(item.manualPriceUsd, 0),
          useLivePrice: typeof item.useLivePrice === 'boolean' ? item.useLivePrice : true,
        }))
    : [];

  const manualAccounts: ZakatManualAccountItem[] = Array.isArray(raw?.manualAccounts)
    ? raw.manualAccounts
        .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item: any) => {
          const bucket =
            item.bucket === 'investment' || item.bucket === 'retirement' || item.bucket === 'debt'
              ? item.bucket
              : 'bank';
          const fallbackRule: ZakatAccountRule =
            bucket === 'bank'
              ? 'liquid_full'
              : bucket === 'investment'
                ? 'taxable_investment'
                : bucket === 'retirement'
                  ? 'retirement_pretax_penalized'
                  : 'debt_deductible';
          const rule: ZakatAccountRule = VALID_ACCOUNT_RULES.has(item.rule) ? item.rule : fallbackRule;
          const parsedRothBasis = parseStrictNumber(item.rothBasis);
          return {
            id: typeof item.id === 'string' && item.id ? item.id : createId('macc'),
            name: String(item.name || '').slice(0, 80),
            bucket,
            balance: sanitizeNonNeg(item.balance, 0),
            rule,
            capitalGain: sanitizeFinite(item.capitalGain, 0),
            rothBasis: parsedRothBasis !== null && parsedRothBasis >= 0 ? parsedRothBasis : null,
            owner: item.owner === 'primary' || item.owner === 'partner' ? item.owner : 'joint',
          };
        })
    : [];

  const distributions: ZakatDistributionItem[] = Array.isArray(raw?.distributions)
    ? raw.distributions
        .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item: any) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createId('dist'),
          recipient: String(item.recipient || '').slice(0, 80),
          amount: sanitizeNonNeg(item.amount, 0),
          distributed: Boolean(item.distributed),
          distributedDate: typeof item.distributedDate === 'string' ? item.distributedDate.slice(0, 20) : undefined,
          note: typeof item.note === 'string' ? item.note.slice(0, 140) : undefined,
        }))
    : [];

  const ownerScope: ZakatOwnerScope =
    raw?.ownerScope === 'primary' || raw?.ownerScope === 'partner' ? raw.ownerScope : 'all';

  const goldSpotOverride = parseStrictNumber(raw?.spotPriceOverrides?.goldPerGram);
  const silverSpotOverride = parseStrictNumber(raw?.spotPriceOverrides?.silverPerGram);
  const lockedSnapshot = sanitizeLockedSnapshot(raw?.lockedSnapshot);

  return {
    yearId: safeYearId,
    label: typeof raw?.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 40) : safeYearId,
    zakatDate: sanitizeIsoDate(raw?.zakatDate, fallbackDate),
    status: raw?.status === 'locked' && lockedSnapshot ? 'locked' : 'live',
    extraFloat: sanitizeExtraFloat(raw?.extraFloat, defaultFloat),
    ownerScope,
    capitalGainOverrides: capOverrides,
    costBasisOverrides,
    rothBasisOverrides: rothOverrides,
    liquidItems,
    receivableItems: sanitizeManualList(raw?.receivableItems, false, 'rec'),
    businessItems: sanitizeManualList(raw?.businessItems, false, 'biz'),
    cryptoItems,
    otherDebtItems: sanitizeManualList(raw?.otherDebtItems, true, 'dbt'),
    manualAccounts,
    payOwed: {
      primary: sanitizeEarnerPayConfig(raw?.payOwed?.primary),
      partner: sanitizeEarnerPayConfig(raw?.payOwed?.partner),
    },
    distributions,
    spotPriceOverrides: {
      goldPerGram: goldSpotOverride !== null && goldSpotOverride > 0 ? goldSpotOverride : null,
      silverPerGram: silverSpotOverride !== null && silverSpotOverride > 0 ? silverSpotOverride : null,
    },
    lockedSnapshot,
  };
}

/** Migrates legacy v1 ZakatSettings into a clean v2 multi-year ZakatStore without losing prior values */
export function migrateV1ToV2(raw: LegacyZakatSettingsV1): ZakatStore {
  const store = createDefaultZakatStore();
  const todayIso = getTodayIsoDate();
  const parsedYear = parseStrictNumber(raw?.selectedYear);
  const yearNum =
    parsedYear !== null && parsedYear >= 2000 && parsedYear <= 2100
      ? Math.round(parsedYear)
      : Number(todayIso.slice(0, 4));
  const yearId = String(yearNum);
  const zakatDate = synthesizeYearDate(yearId, todayIso);
  const yearRec = createDefaultYearRecord(yearId, zakatDate, 100);

  const additionalBusiness = parseStrictNumber(raw?.additionalBusiness);
  if (additionalBusiness !== null && additionalBusiness > 0) {
    yearRec.businessItems.push({
      id: createId('biz'),
      name: 'Business Assets (Migrated)',
      amount: additionalBusiness,
    });
  }
  const additionalGold = parseStrictNumber(raw?.additionalGold);
  if (additionalGold !== null && additionalGold > 0) {
    yearRec.liquidItems.push({
      id: createId('liq'),
      name: 'Additional Gold Value (Migrated)',
      amount: additionalGold,
      currency: 'USD',
    });
  }
  const paidAmount = parseStrictNumber(raw?.paidAmount);
  if (paidAmount !== null && paidAmount > 0) {
    yearRec.distributions.push({
      id: createId('dist'),
      recipient: 'Previously Logged Zakat',
      amount: paidAmount,
      distributed: true,
    });
  }

  const customCash = parseStrictNumber(raw?.customCash);
  if (customCash !== null && customCash > 0) {
    yearRec.manualAccounts.push({
      id: createId('macc'),
      name: 'Custom Cash (Migrated)',
      bucket: 'bank',
      balance: customCash,
      rule: 'liquid_full',
      capitalGain: 0,
      rothBasis: null,
      owner: 'joint',
    });
  }
  const customInvestments = parseStrictNumber(raw?.customInvestments);
  if (customInvestments !== null && customInvestments > 0) {
    yearRec.manualAccounts.push({
      id: createId('macc'),
      name: 'Custom Investments (Migrated)',
      bucket: 'investment',
      balance: customInvestments,
      rule: 'taxable_investment',
      capitalGain: 0,
      rothBasis: null,
      owner: 'joint',
    });
  }
  const customRetirement = parseStrictNumber(raw?.customRetirement);
  if (customRetirement !== null && customRetirement > 0) {
    yearRec.manualAccounts.push({
      id: createId('macc'),
      name: raw?.includeRetirement
        ? 'Custom Retirement (Migrated — Included)'
        : 'Custom Retirement (Migrated — Excluded)',
      bucket: 'retirement',
      balance: customRetirement,
      rule: raw?.includeRetirement ? 'retirement_pretax_penalized' : 'exempt',
      capitalGain: 0,
      rothBasis: null,
      owner: 'joint',
    });
  }
  const customLiabilities = parseStrictNumber(raw?.customLiabilities);
  if (customLiabilities !== null && Math.abs(customLiabilities) > 0) {
    yearRec.manualAccounts.push({
      id: createId('macc'),
      name: 'Custom Liabilities (Migrated)',
      bucket: 'debt',
      balance: Math.abs(customLiabilities),
      rule: 'debt_deductible',
      capitalGain: 0,
      rothBasis: null,
      owner: 'joint',
    });
  }

  return {
    ...store,
    updatedAt: Date.now(),
    activeYearId: yearId,
    rateType: 'lunar',
    nisabStandard: raw?.nisabStandard === 'silver' ? 'silver' : 'gold',
    years: {
      [yearId]: yearRec,
    },
  };
}

export function sanitizeZakatSettings(raw: any): ZakatStore {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultZakatStore();
  }

  // Backward-compatible migration from v1 schema
  if (raw.version !== 2 && !raw.years) {
    return migrateV1ToV2(raw as LegacyZakatSettingsV1);
  }

  const defaultFloat = sanitizeExtraFloat(raw.defaultExtraFloat, 100);
  const taxRates: ZakatTaxRates = {
    earlyWithdrawal: sanitizeRate(raw.taxRates?.earlyWithdrawal, DEFAULT_ZAKAT_TAX_RATES.earlyWithdrawal),
    incomeFederal: sanitizeRate(raw.taxRates?.incomeFederal, DEFAULT_ZAKAT_TAX_RATES.incomeFederal),
    incomeState: sanitizeRate(raw.taxRates?.incomeState, DEFAULT_ZAKAT_TAX_RATES.incomeState),
    capGainsFederal: sanitizeRate(raw.taxRates?.capGainsFederal, DEFAULT_ZAKAT_TAX_RATES.capGainsFederal),
    capGainsState: sanitizeRate(raw.taxRates?.capGainsState, DEFAULT_ZAKAT_TAX_RATES.capGainsState),
    hsaEarlyPenalty: sanitizeRate(raw.taxRates?.hsaEarlyPenalty, DEFAULT_ZAKAT_TAX_RATES.hsaEarlyPenalty),
  };

  const goldItems: ZakatGoldItem[] = Array.isArray(raw.goldItems)
    ? raw.goldItems
        .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item: any) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createId('au'),
          name: String(item.name || '').slice(0, 80),
          weightGrams: sanitizeNonNeg(item.weightGrams, 0),
          karat: sanitizeGoldKarat(item.karat),
        }))
    : [];

  const silverItems: ZakatSilverItem[] = Array.isArray(raw.silverItems)
    ? raw.silverItems
        .filter((item: any) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item: any) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createId('ag'),
          name: String(item.name || '').slice(0, 80),
          weightGrams: sanitizeNonNeg(item.weightGrams, 0),
          fineness: sanitizeSilverFineness(item.fineness),
        }))
    : [];

  const accountRuleOverrides: Record<string, ZakatAccountRule> = {};
  if (raw.accountRuleOverrides && typeof raw.accountRuleOverrides === 'object' && !Array.isArray(raw.accountRuleOverrides)) {
    for (const [accId, rule] of Object.entries(raw.accountRuleOverrides)) {
      if (typeof rule === 'string' && VALID_ACCOUNT_RULES.has(rule as ZakatAccountRule)) {
        accountRuleOverrides[accId] = rule as ZakatAccountRule;
      }
    }
  }

  const reviewedAccountIds: string[] = Array.isArray(raw.reviewedAccountIds)
    ? Array.from(new Set(raw.reviewedAccountIds.filter((id: any) => typeof id === 'string' && id.trim())))
    : [];

  const years: Record<string, ZakatYearRecord> = {};
  if (raw.years && typeof raw.years === 'object' && !Array.isArray(raw.years)) {
    for (const [k, yr] of Object.entries(raw.years)) {
      if (!yr || typeof yr !== 'object' || Array.isArray(yr)) continue;
      const sanitized = sanitizeYearRecord(yr, k, defaultFloat);
      years[sanitized.yearId] = sanitized;
    }
  }

  const yearKeys = Object.keys(years);
  const parsedUpdatedAt = parseStrictNumber(raw.updatedAt);
  const safeUpdatedAt = parsedUpdatedAt !== null && parsedUpdatedAt > 0 ? parsedUpdatedAt : 0;

  let safeLunarDay: ZakatLunarAnniversary | null = { ...DEFAULT_LUNAR_ZAKAT_DAY };
  if (raw.lunarZakatDay === null) {
    safeLunarDay = null;
  } else if (raw.lunarZakatDay && typeof raw.lunarZakatDay === 'object' && !Array.isArray(raw.lunarZakatDay)) {
    const mRaw = parseStrictNumber(raw.lunarZakatDay.month);
    const dRaw = parseStrictNumber(raw.lunarZakatDay.day);
    if (mRaw !== null && dRaw !== null) {
      const m = Math.round(mRaw);
      const d = Math.round(dRaw);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 30) {
        safeLunarDay = { month: m, day: d };
      }
    }
  }

  if (yearKeys.length === 0) {
    const def = createDefaultZakatStore();
    return {
      ...def,
      updatedAt: safeUpdatedAt,
      rateType: 'lunar',
      nisabStandard: raw.nisabStandard === 'silver' ? 'silver' : 'gold',
      nisabWeightStandard: raw.nisabWeightStandard === 'hanafi' ? 'hanafi' : 'standard',
      defaultExtraFloat: defaultFloat,
      lunarZakatDay: safeLunarDay,
      taxRates,
      goldItems,
      silverItems,
      accountRuleOverrides,
      reviewedAccountIds,
    };
  }

  const activeYearId =
    typeof raw.activeYearId === 'string' && years[raw.activeYearId]
      ? raw.activeYearId
      : yearKeys.sort().reverse()[0];

  return {
    version: 2,
    updatedAt: safeUpdatedAt,
    activeYearId,
    rateType: 'lunar',
    nisabStandard: raw.nisabStandard === 'silver' ? 'silver' : 'gold',
    nisabWeightStandard: raw.nisabWeightStandard === 'hanafi' ? 'hanafi' : 'standard',
    defaultExtraFloat: defaultFloat,
    lunarZakatDay: safeLunarDay,
    taxRates,
    goldItems,
    silverItems,
    accountRuleOverrides,
    reviewedAccountIds,
    years,
  };
}

export function getActiveYearRecord(store: ZakatStore): ZakatYearRecord {
  const existing = store.years[store.activeYearId];
  if (existing) return existing;
  const firstKey = Object.keys(store.years).sort().reverse()[0];
  if (firstKey && store.years[firstKey]) return store.years[firstKey];
  const todayIso = getTodayIsoDate();
  return createDefaultYearRecord(todayIso.slice(0, 4), todayIso, store.defaultExtraFloat);
}

/**
 * Creates a new Zakat year carrying forward distribution recipient names (unchecked),
 * liquid/crypto/manual-account templates (quantities kept, live prices auto-refreshed),
 * and pay-owed cadence configs while starting unlocked on live balances.
 */
export function hasZakatYear(store: ZakatStore, yearId: string): boolean {
  const cleanId = yearId.trim().slice(0, 32);
  return Boolean(cleanId && Object.prototype.hasOwnProperty.call(store.years, cleanId));
}

export function createNewZakatYear(
  store: ZakatStore,
  nextYearId: string,
  nextZakatDate: string
): ZakatStore {
  const safeDate = sanitizeIsoDate(nextZakatDate, getTodayIsoDate());
  const cleanId = nextYearId.trim().slice(0, 32) || safeDate.slice(0, 4);
  if (store.years[cleanId]) {
    return { ...store, activeYearId: cleanId };
  }

  const prevYear = getActiveYearRecord(store);
  const carriedDistributions: ZakatDistributionItem[] = prevYear.distributions.map((d) => ({
    id: createId('dist'),
    recipient: d.recipient,
    amount: 0,
    distributed: false,
    note: d.note,
  }));

  const carriedCrypto: ZakatCryptoItem[] = prevYear.cryptoItems.map((c) => ({
    ...c,
    id: createId('cry'),
  }));

  const carriedLiquid: ZakatLiquidItem[] = prevYear.liquidItems.map((l) => ({
    ...l,
    id: createId('liq'),
  }));

  const carriedManualAccounts: ZakatManualAccountItem[] = prevYear.manualAccounts.map((m) => ({
    ...m,
    id: createId('macc'),
  }));

  const newYear: ZakatYearRecord = {
    ...createDefaultYearRecord(cleanId, safeDate, store.defaultExtraFloat),
    ownerScope: prevYear.ownerScope,
    costBasisOverrides: { ...prevYear.costBasisOverrides },
    rothBasisOverrides: { ...prevYear.rothBasisOverrides },
    liquidItems: carriedLiquid,
    cryptoItems: carriedCrypto,
    manualAccounts: carriedManualAccounts,
    payOwed: {
      primary: { ...prevYear.payOwed.primary, lastPaycheckDate: '' },
      partner: { ...prevYear.payOwed.partner, lastPaycheckDate: '' },
    },
    distributions: carriedDistributions,
  };

  return {
    ...store,
    activeYearId: cleanId,
    years: {
      ...store.years,
      [cleanId]: newYear,
    },
  };
}

/**
 * Records a completed historical Zakat year as a locked snapshot (so past years from
 * prior spreadsheets like 2022–2025 appear cleanly in Zakat History without touching live balances).
 */
export function createHistoricalZakatYear(
  store: ZakatStore,
  params: {
    yearId: string;
    zakatDate: string;
    netZakatableWealth: number;
    zakatPaid: number;
    extraFloat?: ZakatExtraFloat;
    recipientSummary?: string;
    note?: string;
    overwrite?: boolean;
  }
): ZakatStore {
  const safeDate = sanitizeIsoDate(params.zakatDate, getTodayIsoDate());
  const cleanId = params.yearId.trim().slice(0, 32) || safeDate.slice(0, 4);
  if (!params.overwrite && Object.prototype.hasOwnProperty.call(store.years, cleanId)) {
    return store;
  }

  const netWealth = sanitizeNonNeg(params.netZakatableWealth, 0);
  const paid = sanitizeNonNeg(params.zakatPaid, 0);
  const rawExtraFloat: ZakatExtraFloat = sanitizeExtraFloat(params.extraFloat, 0);
  const extraFloat: ZakatExtraFloat = paid > 0 && paid <= rawExtraFloat ? 0 : rawExtraFloat;
  const owed = netWealth > 0 ? netWealth * 0.025 : paid;
  const roundedBase =
    paid > 0
      ? Math.max(0, paid - extraFloat)
      : owed > 0
        ? Math.ceil(Math.max(0, owed - 1e-6) / 50) * 50 || 50
        : 0;

  const yearRec: ZakatYearRecord = {
    ...createDefaultYearRecord(cleanId, safeDate, extraFloat),
    status: 'locked',
    distributions:
      paid > 0
        ? [
            {
              id: createId('dist'),
              recipient: (params.recipientSummary || 'Historical Zakat Distributed').trim().slice(0, 80),
              amount: paid,
              distributed: true,
              distributedDate: safeDate,
              note: params.note?.trim().slice(0, 140),
            },
          ]
        : [],
    lockedSnapshot: {
      lockedAt: new Date().toISOString(),
      goldPerGram: 0,
      silverPerGram: 0,
      spotSource: 'historical-entry',
      fxRates: { USD: 1 },
      cryptoPrices: {},
      accounts: [],
      goldLines: [],
      silverLines: [],
      extraFloat,
      nisabStandard: store.nisabStandard,
      nisabWeightStandard: store.nisabWeightStandard,
      primaryPayDetected: null,
      partnerPayDetected: null,
      summary: {
        savingsNet: netWealth,
        retirementGross: 0,
        retirementTaxDeduction: 0,
        retirementNet: 0,
        stocksGross: 0,
        totalCapitalGains: 0,
        capGainsTaxDeduction: 0,
        stocksNet: 0,
        goldTotal: 0,
        silverTotal: 0,
        goldSilverTotal: 0,
        netZakatableWealth: netWealth,
        nisabThreshold: 0,
        isNisabMet: netWealth > 0 || paid > 0,
        zakatRate: 0.025,
        zakatOwed: owed,
        roundedZakatBase: roundedBase,
      },
    },
  };

  return {
    ...store,
    years: {
      ...store.years,
      [cleanId]: yearRec,
    },
  };
}

export function loadZakatSettings(): ZakatStore {
  if (typeof window === 'undefined' || !window.localStorage) return createDefaultZakatStore();
  try {
    const raw = localStorage.getItem(ZAKAT_STORAGE_KEY) || localStorage.getItem(LEGACY_ZAKAT_STORAGE_KEY);
    if (!raw) return createDefaultZakatStore();
    return sanitizeZakatSettings(JSON.parse(raw));
  } catch {
    try {
      localStorage.removeItem(ZAKAT_STORAGE_KEY);
      localStorage.removeItem(LEGACY_ZAKAT_STORAGE_KEY);
    } catch {}
    return createDefaultZakatStore();
  }
}

let zakatServerSyncTimer: ReturnType<typeof setTimeout> | null = null;
let pendingZakatPayload: ZakatStore | null = null;
let unloadFlushRegistered = false;

function flushZakatServerSync(useKeepalive = false) {
  if (zakatServerSyncTimer !== null) {
    clearTimeout(zakatServerSyncTimer);
    zakatServerSyncTimer = null;
  }
  if (!pendingZakatPayload) return;
  const payload = pendingZakatPayload;
  pendingZakatPayload = null;
  try {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ zakatSettings: payload }),
      keepalive: useKeepalive,
    }).catch(() => {});
  } catch {}
}

function ensureUnloadFlushListeners() {
  if (unloadFlushRegistered || typeof window === 'undefined') return;
  unloadFlushRegistered = true;
  const flushOnUnload = () => flushZakatServerSync(true);
  window.addEventListener('pagehide', flushOnUnload);
  window.addEventListener('beforeunload', flushOnUnload);
}

export function saveZakatSettings(settings: ZakatStore) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  ensureUnloadFlushListeners();
  const stamped: ZakatStore = {
    ...sanitizeZakatSettings(settings),
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(ZAKAT_STORAGE_KEY, JSON.stringify(stamped));
    localStorage.removeItem(LEGACY_ZAKAT_STORAGE_KEY);
    window.dispatchEvent(new Event(ZAKAT_UPDATED_EVENT));
  } catch (e) {
    console.warn('Failed to save Zakat settings', e);
  }
  pendingZakatPayload = stamped;
  if (zakatServerSyncTimer !== null) {
    clearTimeout(zakatServerSyncTimer);
  }
  zakatServerSyncTimer = setTimeout(() => {
    zakatServerSyncTimer = null;
    flushZakatServerSync(false);
  }, 250);
}

/**
 * Timestamp-safe server sync: only adopts serverSettings when it is strictly newer
 * than the local persisted copy (preventing boot-time races or offline edits from being clobbered).
 * Returns whether the caller should push the newer local store back to the server.
 */
export function syncZakatSettingsFromServer(serverSettings: any): { shouldPushLocal: boolean; store: ZakatStore } {
  const localStore = loadZakatSettings();
  if (!serverSettings || typeof serverSettings !== 'object' || typeof window === 'undefined' || !window.localStorage) {
    return { shouldPushLocal: localStore.updatedAt > 0, store: localStore };
  }
  try {
    const merged = sanitizeZakatSettings(serverSettings);
    if (localStore.updatedAt > 0 && localStore.updatedAt >= merged.updatedAt) {
      return {
        shouldPushLocal: localStore.updatedAt > merged.updatedAt,
        store: localStore,
      };
    }
    localStorage.setItem(ZAKAT_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event(ZAKAT_UPDATED_EVENT));
    return { shouldPushLocal: false, store: merged };
  } catch (e) {
    console.warn('Failed to sync Zakat settings from server', e);
    return { shouldPushLocal: false, store: localStore };
  }
}
