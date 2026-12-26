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

export interface ZakatLockedSnapshot {
  lockedAt: string;
  goldPerGram: number;
  silverPerGram: number;
  spotSource: string;
  fxRates: Record<string, number>;
  cryptoPrices: Record<string, number>;
  accounts: ZakatLockedAccountLine[];
  goldItems?: ZakatGoldItem[];
  silverItems?: ZakatSilverItem[];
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

function sanitizeExtraFloat(v: unknown, fallback: ZakatExtraFloat = 100): ZakatExtraFloat {
  const n = Number(v);
  if (n === 0 || n === 50 || n === 100 || n === 200) return n;
  return fallback;
}

function sanitizeFinite(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeNonNeg(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function sanitizeRate(v: unknown, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1) return fallback;
  return n;
}

function sanitizeIsoDate(v: unknown, fallback: string): string {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim())) {
    return v.trim();
  }
  return fallback;
}

function sanitizeGoldKarat(v: unknown): GoldKarat {
  const n = Number(v);
  if (n === 24 || n === 22 || n === 21 || n === 18 || n === 14) return n;
  return 24;
}

function sanitizeSilverFineness(v: unknown): SilverFineness {
  const n = Number(v);
  if (n === 999 || n === 925) return n;
  return 999;
}

function sanitizeEarnerPayConfig(raw: any): ZakatEarnerPayConfig {
  const def = createDefaultEarnerPayConfig();
  if (!raw || typeof raw !== 'object') return def;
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

function sanitizeYearRecord(raw: any, fallbackYearId: string, defaultFloat: ZakatExtraFloat): ZakatYearRecord {
  const todayIso = getTodayIsoDate();
  const safeYearId = typeof raw?.yearId === 'string' && raw.yearId.trim() ? raw.yearId.trim().slice(0, 32) : fallbackYearId;
  const fallbackDate = /^\d{4}$/.test(safeYearId) ? `${safeYearId}-${todayIso.slice(5)}` : todayIso;

  const capOverrides: Record<string, number | null> = {};
  if (raw?.capitalGainOverrides && typeof raw.capitalGainOverrides === 'object') {
    for (const [k, v] of Object.entries(raw.capitalGainOverrides)) {
      if (v === null) capOverrides[k] = null;
      else if (Number.isFinite(Number(v))) capOverrides[k] = Number(v);
    }
  }

  const rothOverrides: Record<string, number | null> = {};
  if (raw?.rothBasisOverrides && typeof raw.rothBasisOverrides === 'object') {
    for (const [k, v] of Object.entries(raw.rothBasisOverrides)) {
      if (v === null) rothOverrides[k] = null;
      else if (Number.isFinite(Number(v)) && Number(v) >= 0) rothOverrides[k] = Number(v);
    }
  }

  const liquidItems: ZakatLiquidItem[] = Array.isArray(raw?.liquidItems)
    ? raw.liquidItems
        .filter((item: any) => item && typeof item === 'object')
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
          .filter((item: any) => item && typeof item === 'object')
          .map((item: any) => ({
            id: typeof item.id === 'string' && item.id ? item.id : createId(prefix),
            name: String(item.name || '').slice(0, 80),
            amount: allowNegative ? sanitizeFinite(item.amount, 0) : sanitizeNonNeg(item.amount, 0),
          }))
      : [];

  const cryptoItems: ZakatCryptoItem[] = Array.isArray(raw?.cryptoItems)
    ? raw.cryptoItems
        .filter((item: any) => item && typeof item === 'object')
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
        .filter((item: any) => item && typeof item === 'object')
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
          return {
            id: typeof item.id === 'string' && item.id ? item.id : createId('macc'),
            name: String(item.name || '').slice(0, 80),
            bucket,
            balance: sanitizeNonNeg(item.balance, 0),
            rule,
            capitalGain: sanitizeFinite(item.capitalGain, 0),
            rothBasis:
              item.rothBasis != null && Number.isFinite(Number(item.rothBasis)) && Number(item.rothBasis) >= 0
                ? Number(item.rothBasis)
                : null,
            owner: item.owner === 'primary' || item.owner === 'partner' ? item.owner : 'joint',
          };
        })
    : [];

  const distributions: ZakatDistributionItem[] = Array.isArray(raw?.distributions)
    ? raw.distributions
        .filter((item: any) => item && typeof item === 'object')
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

  const rawSnap = raw?.lockedSnapshot;
  const sanitizedSnapshot: ZakatLockedSnapshot | null =
    rawSnap &&
    typeof rawSnap === 'object' &&
    rawSnap.summary &&
    typeof rawSnap.summary === 'object' &&
    Array.isArray(rawSnap.accounts)
      ? {
          lockedAt: typeof rawSnap.lockedAt === 'string' ? rawSnap.lockedAt : new Date().toISOString(),
          goldPerGram: Number.isFinite(Number(rawSnap.goldPerGram)) && Number(rawSnap.goldPerGram) > 0 ? Number(rawSnap.goldPerGram) : 95,
          silverPerGram: Number.isFinite(Number(rawSnap.silverPerGram)) && Number(rawSnap.silverPerGram) > 0 ? Number(rawSnap.silverPerGram) : 1.1,
          spotSource: typeof rawSnap.spotSource === 'string' ? rawSnap.spotSource : 'locked',
          fxRates: rawSnap.fxRates && typeof rawSnap.fxRates === 'object' ? rawSnap.fxRates : { USD: 1 },
          cryptoPrices: rawSnap.cryptoPrices && typeof rawSnap.cryptoPrices === 'object' ? rawSnap.cryptoPrices : {},
          accounts: rawSnap.accounts.filter((a: any) => a && typeof a === 'object' && typeof a.id === 'string'),
          ...(Array.isArray(rawSnap.goldItems)
            ? {
                goldItems: rawSnap.goldItems
                  .filter((g: any) => g && typeof g === 'object')
                  .map((g: any, idx: number) => ({
                    id: typeof g.id === 'string' && g.id ? g.id : `snap_au_${idx}`,
                    name: typeof g.name === 'string' ? g.name.slice(0, 80) : 'Gold Item',
                    weightGrams: Number.isFinite(Number(g.weightGrams)) ? Math.max(0, Number(g.weightGrams)) : 0,
                    karat: ([24, 22, 21, 18, 14] as const).includes(Number(g.karat) as GoldKarat)
                      ? (Number(g.karat) as GoldKarat)
                      : 24,
                  })),
              }
            : {}),
          ...(Array.isArray(rawSnap.silverItems)
            ? {
                silverItems: rawSnap.silverItems
                  .filter((s: any) => s && typeof s === 'object')
                  .map((s: any, idx: number) => ({
                    id: typeof s.id === 'string' && s.id ? s.id : `snap_ag_${idx}`,
                    name: typeof s.name === 'string' ? s.name.slice(0, 80) : 'Silver Item',
                    weightGrams: Number.isFinite(Number(s.weightGrams)) ? Math.max(0, Number(s.weightGrams)) : 0,
                    fineness: Number(s.fineness) === 925 ? 925 : 999,
                  })),
              }
            : {}),
          primaryPayDetected:
            rawSnap.primaryPayDetected && typeof rawSnap.primaryPayDetected === 'object'
              ? {
                  lastPaycheckDate: sanitizeIsoDate(rawSnap.primaryPayDetected.lastPaycheckDate, fallbackDate),
                  paycheckAmount: Number.isFinite(Number(rawSnap.primaryPayDetected.paycheckAmount))
                    ? Math.max(0, Number(rawSnap.primaryPayDetected.paycheckAmount))
                    : 0,
                }
              : null,
          partnerPayDetected:
            rawSnap.partnerPayDetected && typeof rawSnap.partnerPayDetected === 'object'
              ? {
                  lastPaycheckDate: sanitizeIsoDate(rawSnap.partnerPayDetected.lastPaycheckDate, fallbackDate),
                  paycheckAmount: Number.isFinite(Number(rawSnap.partnerPayDetected.paycheckAmount))
                    ? Math.max(0, Number(rawSnap.partnerPayDetected.paycheckAmount))
                    : 0,
                }
              : null,
          summary: {
            savingsNet: Number.isFinite(Number(rawSnap.summary.savingsNet)) ? Number(rawSnap.summary.savingsNet) : 0,
            retirementGross: Number.isFinite(Number(rawSnap.summary.retirementGross)) ? Math.max(0, Number(rawSnap.summary.retirementGross)) : 0,
            retirementTaxDeduction: Number.isFinite(Number(rawSnap.summary.retirementTaxDeduction)) ? Math.max(0, Number(rawSnap.summary.retirementTaxDeduction)) : 0,
            retirementNet: Number.isFinite(Number(rawSnap.summary.retirementNet)) ? Math.max(0, Number(rawSnap.summary.retirementNet)) : 0,
            stocksGross: Number.isFinite(Number(rawSnap.summary.stocksGross)) ? Math.max(0, Number(rawSnap.summary.stocksGross)) : 0,
            totalCapitalGains: Number.isFinite(Number(rawSnap.summary.totalCapitalGains)) ? Number(rawSnap.summary.totalCapitalGains) : 0,
            capGainsTaxDeduction: Number.isFinite(Number(rawSnap.summary.capGainsTaxDeduction)) ? Math.max(0, Number(rawSnap.summary.capGainsTaxDeduction)) : 0,
            stocksNet: Number.isFinite(Number(rawSnap.summary.stocksNet)) ? Math.max(0, Number(rawSnap.summary.stocksNet)) : 0,
            goldTotal: Number.isFinite(Number(rawSnap.summary.goldTotal)) ? Math.max(0, Number(rawSnap.summary.goldTotal)) : 0,
            silverTotal: Number.isFinite(Number(rawSnap.summary.silverTotal)) ? Math.max(0, Number(rawSnap.summary.silverTotal)) : 0,
            goldSilverTotal: Number.isFinite(Number(rawSnap.summary.goldSilverTotal)) ? Math.max(0, Number(rawSnap.summary.goldSilverTotal)) : 0,
            netZakatableWealth: Number.isFinite(Number(rawSnap.summary.netZakatableWealth)) ? Math.max(0, Number(rawSnap.summary.netZakatableWealth)) : 0,
            nisabThreshold: Number.isFinite(Number(rawSnap.summary.nisabThreshold)) ? Math.max(0, Number(rawSnap.summary.nisabThreshold)) : 0,
            isNisabMet: Boolean(rawSnap.summary.isNisabMet),
            zakatRate: Number.isFinite(Number(rawSnap.summary.zakatRate)) && Number(rawSnap.summary.zakatRate) > 0 ? Number(rawSnap.summary.zakatRate) : 0.025,
            zakatOwed: Number.isFinite(Number(rawSnap.summary.zakatOwed)) ? Math.max(0, Number(rawSnap.summary.zakatOwed)) : 0,
            roundedZakatBase: Number.isFinite(Number(rawSnap.summary.roundedZakatBase)) ? Math.max(0, Number(rawSnap.summary.roundedZakatBase)) : 0,
          },
        }
      : null;

  return {
    yearId: safeYearId,
    label: typeof raw?.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 40) : safeYearId,
    zakatDate: sanitizeIsoDate(raw?.zakatDate, fallbackDate),
    status: raw?.status === 'locked' && sanitizedSnapshot ? 'locked' : 'live',
    extraFloat: sanitizeExtraFloat(raw?.extraFloat, defaultFloat),
    ownerScope,
    capitalGainOverrides: capOverrides,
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
      goldPerGram:
        raw?.spotPriceOverrides?.goldPerGram != null && Number.isFinite(Number(raw.spotPriceOverrides.goldPerGram)) && Number(raw.spotPriceOverrides.goldPerGram) > 0
          ? Number(raw.spotPriceOverrides.goldPerGram)
          : null,
      silverPerGram:
        raw?.spotPriceOverrides?.silverPerGram != null && Number.isFinite(Number(raw.spotPriceOverrides.silverPerGram)) && Number(raw.spotPriceOverrides.silverPerGram) > 0
          ? Number(raw.spotPriceOverrides.silverPerGram)
          : null,
    },
    lockedSnapshot: sanitizedSnapshot,
  };
}

/** Migrates legacy v1 ZakatSettings into a clean v2 multi-year ZakatStore without losing prior values */
export function migrateV1ToV2(raw: LegacyZakatSettingsV1): ZakatStore {
  const store = createDefaultZakatStore();
  const yearNum =
    Number.isFinite(Number(raw.selectedYear)) && Number(raw.selectedYear) >= 2000 && Number(raw.selectedYear) <= 2100
      ? Math.round(Number(raw.selectedYear))
      : Number(getTodayIsoDate().slice(0, 4));
  const yearId = String(yearNum);
  const todayIso = getTodayIsoDate();
  const zakatDate = `${yearId}-${todayIso.slice(5)}`;
  const yearRec = createDefaultYearRecord(yearId, zakatDate, 100);

  if (Number(raw.additionalBusiness) > 0) {
    yearRec.businessItems.push({
      id: createId('biz'),
      name: 'Business Assets (Migrated)',
      amount: Number(raw.additionalBusiness),
    });
  }
  if (Number(raw.additionalGold) > 0) {
    yearRec.liquidItems.push({
      id: createId('liq'),
      name: 'Additional Gold Value (Migrated)',
      amount: Number(raw.additionalGold),
      currency: 'USD',
    });
  }
  if (Number(raw.paidAmount) > 0) {
    yearRec.distributions.push({
      id: createId('dist'),
      recipient: 'Previously Logged Zakat',
      amount: Number(raw.paidAmount),
      distributed: true,
    });
  }

  return {
    ...store,
    activeYearId: yearId,
    rateType: 'lunar',
    nisabStandard: raw.nisabStandard === 'silver' ? 'silver' : 'gold',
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
        .filter((item: any) => item && typeof item === 'object')
        .map((item: any) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createId('au'),
          name: String(item.name || '').slice(0, 80),
          weightGrams: sanitizeNonNeg(item.weightGrams, 0),
          karat: sanitizeGoldKarat(item.karat),
        }))
    : [];

  const silverItems: ZakatSilverItem[] = Array.isArray(raw.silverItems)
    ? raw.silverItems
        .filter((item: any) => item && typeof item === 'object')
        .map((item: any) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createId('ag'),
          name: String(item.name || '').slice(0, 80),
          weightGrams: sanitizeNonNeg(item.weightGrams, 0),
          fineness: sanitizeSilverFineness(item.fineness),
        }))
    : [];

  const accountRuleOverrides: Record<string, ZakatAccountRule> = {};
  if (raw.accountRuleOverrides && typeof raw.accountRuleOverrides === 'object') {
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
      if (!yr || typeof yr !== 'object') continue;
      const sanitized = sanitizeYearRecord(yr, k, defaultFloat);
      years[sanitized.yearId] = sanitized;
    }
  }

  const yearKeys = Object.keys(years);
  const parsedUpdatedAt = Number(raw.updatedAt);
  const safeUpdatedAt = Number.isFinite(parsedUpdatedAt) && parsedUpdatedAt > 0 ? parsedUpdatedAt : 0;

  let safeLunarDay: ZakatLunarAnniversary | null = { ...DEFAULT_LUNAR_ZAKAT_DAY };
  if (raw.lunarZakatDay === null) {
    safeLunarDay = null;
  } else if (raw.lunarZakatDay && typeof raw.lunarZakatDay === 'object') {
    const m = Math.round(Number(raw.lunarZakatDay.month));
    const d = Math.round(Number(raw.lunarZakatDay.day));
    if (Number.isFinite(m) && m >= 1 && m <= 12 && Number.isFinite(d) && d >= 1 && d <= 30) {
      safeLunarDay = { month: m, day: d };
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
export function createNewZakatYear(
  store: ZakatStore,
  nextYearId: string,
  nextZakatDate: string
): ZakatStore {
  const cleanId = nextYearId.trim().slice(0, 32) || nextZakatDate.slice(0, 4);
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

  const newYear: ZakatYearRecord = {
    ...createDefaultYearRecord(cleanId, nextZakatDate, store.defaultExtraFloat),
    ownerScope: prevYear.ownerScope,
    liquidItems: carriedLiquid,
    cryptoItems: carriedCrypto,
    payOwed: {
      primary: { ...prevYear.payOwed.primary, useAutoDetect: true },
      partner: { ...prevYear.payOwed.partner, useAutoDetect: true },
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
  }
): ZakatStore {
  const cleanId = params.yearId.trim().slice(0, 32) || params.zakatDate.slice(0, 4);
  const netWealth = Math.max(0, Number(params.netZakatableWealth) || 0);
  const paid = Math.max(0, Number(params.zakatPaid) || 0);
  const owed = netWealth > 0 ? netWealth * 0.025 : paid;
  const roundedBase = owed > 0 ? Math.ceil(owed / 50) * 50 : paid;
  const extraFloat: ZakatExtraFloat = params.extraFloat ?? 0;

  const yearRec: ZakatYearRecord = {
    ...createDefaultYearRecord(cleanId, params.zakatDate, extraFloat),
    status: 'locked',
    distributions:
      paid > 0
        ? [
            {
              id: createId('dist'),
              recipient: (params.recipientSummary || 'Historical Zakat Distributed').trim().slice(0, 80),
              amount: paid,
              distributed: true,
              distributedDate: params.zakatDate,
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

function flushZakatServerSync() {
  if (!pendingZakatPayload) return;
  const payload = pendingZakatPayload;
  pendingZakatPayload = null;
  fetch('/api/account-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ zakatSettings: payload }),
  }).catch(() => {});
}

export function saveZakatSettings(settings: ZakatStore) {
  if (typeof window === 'undefined' || !window.localStorage) return;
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
    flushZakatServerSync();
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
