export type AccountCategory =
  | 'cash'                  // Cash, Checking, Savings
  | 'investment_taxable'    // Regular / Taxable Investment (Brokerage, Crypto, Stocks)
  | 'investment_retirement' // Retirement Account (401k, Roth IRA, Traditional IRA, Pension, 403b)
  | 'credit_card'           // Credit Card
  | 'loan_debt';            // Loan, Mortgage, Liability

export type AccountOwnership = 'joint' | 'primary' | 'partner';

export interface OwnerProfiles {
  primaryName: string;
  partnerName: string;
  jointName: string;
  primaryPayrollKeywords: string[];
  partnerPayrollKeywords: string[];
}

export const DEFAULT_OWNER_PROFILES: OwnerProfiles = {
  primaryName: 'Primary',
  partnerName: 'Partner',
  jointName: 'Joint',
  primaryPayrollKeywords: [],
  partnerPayrollKeywords: [],
};

let activeOwnerProfiles: OwnerProfiles = { ...DEFAULT_OWNER_PROFILES };
let ownerProfilesVersion = 0;

export function getOwnerProfilesVersion(): number {
  return ownerProfilesVersion;
}

function sanitizeKeywordList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().toLowerCase().slice(0, 64);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.slice(0, 20);
}

export function normalizeOwnerProfiles(raw: any): OwnerProfiles {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_OWNER_PROFILES };
  }
  const primaryName =
    typeof raw.primaryName === 'string' && raw.primaryName.trim()
      ? raw.primaryName.trim().slice(0, 40)
      : DEFAULT_OWNER_PROFILES.primaryName;
  const partnerName =
    typeof raw.partnerName === 'string' && raw.partnerName.trim()
      ? raw.partnerName.trim().slice(0, 40)
      : DEFAULT_OWNER_PROFILES.partnerName;
  const jointName =
    typeof raw.jointName === 'string' && raw.jointName.trim()
      ? raw.jointName.trim().slice(0, 40)
      : DEFAULT_OWNER_PROFILES.jointName;

  return {
    primaryName,
    partnerName,
    jointName,
    primaryPayrollKeywords: sanitizeKeywordList(raw.primaryPayrollKeywords),
    partnerPayrollKeywords: sanitizeKeywordList(raw.partnerPayrollKeywords),
  };
}

export function getActiveOwnerProfiles(): OwnerProfiles {
  return activeOwnerProfiles;
}

export function setActiveOwnerProfiles(profiles: OwnerProfiles, syncServer: boolean = false): OwnerProfiles {
  const normalized = normalizeOwnerProfiles(profiles);
  activeOwnerProfiles = normalized;
  ownerProfilesVersion += 1;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pf:owner-profiles-updated', { detail: normalized }));
  }
  if (syncServer && typeof fetch !== 'undefined') {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerProfiles: normalized }),
    }).catch(() => {});
  }
  return normalized;
}

export function getOwnerDisplayName(
  owner: AccountOwnership,
  profiles: OwnerProfiles = activeOwnerProfiles
): string {
  if (owner === 'primary') return profiles.primaryName || DEFAULT_OWNER_PROFILES.primaryName;
  if (owner === 'partner') return profiles.partnerName || DEFAULT_OWNER_PROFILES.partnerName;
  return profiles.jointName || DEFAULT_OWNER_PROFILES.jointName;
}

export function getConfiguredHouseholdTransferNames(
  profiles: OwnerProfiles = activeOwnerProfiles
): string[] {
  const names: string[] = [];
  const p = profiles.primaryName.trim().toLowerCase();
  const s = profiles.partnerName.trim().toLowerCase();
  if (p && p !== 'primary' && p.length >= 2) names.push(p);
  if (s && s !== 'partner' && s.length >= 2) names.push(s);
  return names;
}

function matchesPayrollNeedle(desc: string, rawNeedle: string): boolean {
  const kw = rawNeedle.trim().toLowerCase();
  if (!kw) return false;
  if (kw.length <= 4) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(desc);
  }
  return desc.includes(kw);
}

export function matchOwnerByPayrollDescription(
  description: string,
  profiles: OwnerProfiles = activeOwnerProfiles
): 'primary' | 'partner' | null {
  const desc = (description || '').toLowerCase();
  if (!desc) return null;

  // 1. Explicit user-configured payroll keywords take precedence over owner display names
  const partnerExplicit = profiles.partnerPayrollKeywords.some((kw) => matchesPayrollNeedle(desc, kw));
  const primaryExplicit = profiles.primaryPayrollKeywords.some((kw) => matchesPayrollNeedle(desc, kw));
  if (partnerExplicit && !primaryExplicit) return 'partner';
  if (primaryExplicit && !partnerExplicit) return 'primary';
  if (partnerExplicit) return 'partner';

  // 2. Fall back to owner display names (with word-boundary guard for short names <= 4 chars)
  const pName = profiles.primaryName.trim().toLowerCase();
  const sName = profiles.partnerName.trim().toLowerCase();
  const partnerNameMatch = Boolean(sName && sName !== 'partner' && sName.length >= 2 && matchesPayrollNeedle(desc, sName));
  const primaryNameMatch = Boolean(pName && pName !== 'primary' && pName.length >= 2 && matchesPayrollNeedle(desc, pName));
  if (partnerNameMatch && !primaryNameMatch) return 'partner';
  if (primaryNameMatch && !partnerNameMatch) return 'primary';
  if (partnerNameMatch) return 'partner';
  return null;
}

export function normalizeAccountOwnershipValue(raw: unknown): AccountOwnership {
  if (typeof raw !== 'string') return 'joint';
  const v = raw.trim().toLowerCase();
  if (v === 'primary' || v === 'partner' || v === 'joint') return v;
  return 'joint';
}

export function normalizeAccountOwnershipMap(raw: any): AccountOwnershipMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: AccountOwnershipMap = {};
  const legacyNonJointOrder: string[] = [];
  for (const [accId, val] of Object.entries(raw)) {
    if (typeof val !== 'string') continue;
    const lower = val.trim().toLowerCase();
    if (lower === 'primary' || lower === 'partner' || lower === 'joint') {
      out[accId] = lower;
    } else if (lower) {
      if (!legacyNonJointOrder.includes(lower)) legacyNonJointOrder.push(lower);
      out[accId] = legacyNonJointOrder.indexOf(lower) === 0 ? 'primary' : 'partner';
    }
  }
  return out;
}

export interface AccountClassificationMap {
  [accountId: string]: AccountCategory;
}

export interface AccountVisibilityMap {
  [accountId: string]: boolean; // true if hidden
}

export interface AccountOwnershipMap {
  [accountId: string]: AccountOwnership;
}

export const CATEGORY_LABELS: Record<AccountCategory, { label: string; tab: string; color: string; icon: string }> = {
  cash: {
    label: 'Cash (Checking / Savings)',
    tab: 'Cash Tab',
    color: 'emerald',
    icon: 'Wallet',
  },
  investment_taxable: {
    label: 'Taxable Investment (Brokerage / Stocks)',
    tab: 'Investments Tab',
    color: 'blue',
    icon: 'LineChart',
  },
  investment_retirement: {
    label: 'Retirement Account (401k / IRA / Pension)',
    tab: 'Retirement Tab',
    color: 'purple',
    icon: 'ShieldCheck',
  },
  credit_card: {
    label: 'Credit Card',
    tab: 'Spending Tab',
    color: 'amber',
    icon: 'CreditCard',
  },
  loan_debt: {
    label: 'Loan / Mortgage / Liability',
    tab: 'Net Worth Liabilities',
    color: 'rose',
    icon: 'Landmark',
  },
};

export type OwnershipColorId =
  | 'emerald'
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'cyan'
  | 'teal'
  | 'ochre'
  | 'coral';

export type OwnershipColorMap = Record<AccountOwnership, OwnershipColorId>;

export interface OwnershipColorToken {
  id: OwnershipColorId;
  label: string;
  dark: {
    solid: string;
    onSolid: string;
    ink: string;
    bg: string;
    border: string;
  };
  light: {
    solid: string;
    onSolid: string;
    ink: string;
    bg: string;
    border: string;
  };
}

/**
 * Curated Ownership Color Palette built directly from the webapp's semantic Nordic
 * & chart tokens so person/joint badges and chart series stay cohesive in Dark & Light modes.
 */
export const OWNERSHIP_COLOR_PALETTE: readonly OwnershipColorToken[] = [
  {
    id: 'emerald',
    label: 'Sage',
    dark: { solid: '#64B88E', onSolid: '#0B0E11', ink: '#7CD1A6', bg: 'rgba(100, 184, 142, 0.21)', border: 'rgba(100, 184, 142, 0.34)' },
    light: { solid: '#1E6B47', onSolid: '#FFFFFF', ink: '#195E3E', bg: 'rgba(30, 107, 71, 0.14)', border: 'rgba(30, 107, 71, 0.28)' },
  },
  {
    id: 'blue',
    label: 'Blue',
    dark: { solid: '#5C9CE6', onSolid: '#0B0E11', ink: '#88BBF3', bg: 'rgba(92, 156, 230, 0.22)', border: 'rgba(92, 156, 230, 0.35)' },
    light: { solid: '#2563EB', onSolid: '#FFFFFF', ink: '#1D4ED8', bg: 'rgba(37, 99, 235, 0.14)', border: 'rgba(37, 99, 235, 0.28)' },
  },
  {
    id: 'indigo',
    label: 'Periwinkle',
    dark: { solid: '#7C85C9', onSolid: '#0B0E11', ink: '#AAB2EA', bg: 'rgba(124, 133, 201, 0.22)', border: 'rgba(124, 133, 201, 0.36)' },
    light: { solid: '#5B64B0', onSolid: '#FFFFFF', ink: '#4A529B', bg: 'rgba(91, 100, 176, 0.15)', border: 'rgba(91, 100, 176, 0.30)' },
  },
  {
    id: 'purple',
    label: 'Plum',
    dark: { solid: '#9B82C9', onSolid: '#0B0E11', ink: '#C5B3EA', bg: 'rgba(155, 130, 201, 0.22)', border: 'rgba(155, 130, 201, 0.36)' },
    light: { solid: '#6D4C9E', onSolid: '#FFFFFF', ink: '#5B3B8C', bg: 'rgba(109, 76, 158, 0.15)', border: 'rgba(109, 76, 158, 0.30)' },
  },
  {
    id: 'cyan',
    label: 'Sky',
    dark: { solid: '#68B0D8', onSolid: '#0B0E11', ink: '#8ACBE9', bg: 'rgba(104, 176, 216, 0.21)', border: 'rgba(104, 176, 216, 0.35)' },
    light: { solid: '#0284C7', onSolid: '#FFFFFF', ink: '#0369A1', bg: 'rgba(2, 132, 199, 0.14)', border: 'rgba(2, 132, 199, 0.28)' },
  },
  {
    id: 'teal',
    label: 'Teal',
    dark: { solid: '#4FA8A6', onSolid: '#0B0E11', ink: '#74CECC', bg: 'rgba(79, 168, 166, 0.21)', border: 'rgba(79, 168, 166, 0.35)' },
    light: { solid: '#0E7490', onSolid: '#FFFFFF', ink: '#0E7490', bg: 'rgba(14, 116, 144, 0.14)', border: 'rgba(14, 116, 144, 0.28)' },
  },
  {
    id: 'ochre',
    label: 'Amber',
    dark: { solid: '#D9A760', onSolid: '#0B0E11', ink: '#E6BD7F', bg: 'rgba(217, 167, 96, 0.21)', border: 'rgba(217, 167, 96, 0.36)' },
    light: { solid: '#A36F22', onSolid: '#FFFFFF', ink: '#8C5B15', bg: 'rgba(163, 111, 34, 0.14)', border: 'rgba(163, 111, 34, 0.28)' },
  },
  {
    id: 'coral',
    label: 'Coral',
    dark: { solid: '#E07A70', onSolid: '#0B0E11', ink: '#F09B93', bg: 'rgba(224, 122, 112, 0.21)', border: 'rgba(224, 122, 112, 0.36)' },
    light: { solid: '#B0352B', onSolid: '#FFFFFF', ink: '#A8342A', bg: 'rgba(176, 53, 43, 0.14)', border: 'rgba(176, 53, 43, 0.28)' },
  },
] as const;

export const DEFAULT_OWNERSHIP_COLORS: OwnershipColorMap = {
  primary: 'emerald',
  partner: 'purple',
  joint: 'indigo',
};

const VALID_OWNERSHIP_COLOR_IDS = new Set<string>(OWNERSHIP_COLOR_PALETTE.map((c) => c.id));

export function getOwnershipColorToken(colorId: OwnershipColorId | string | undefined, fallback: OwnershipColorId): OwnershipColorToken {
  const match = OWNERSHIP_COLOR_PALETTE.find((c) => c.id === colorId);
  if (match) return match;
  return OWNERSHIP_COLOR_PALETTE.find((c) => c.id === fallback) || OWNERSHIP_COLOR_PALETTE[0];
}

export function normalizeOwnershipColors(raw: any): OwnershipColorMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_OWNERSHIP_COLORS };
  }
  const legacyOtherKeys = Object.keys(raw).filter(
    (k) => k !== 'primary' && k !== 'partner' && k !== 'joint' && VALID_OWNERSHIP_COLOR_IDS.has(raw[k])
  );
  const primaryVal = VALID_OWNERSHIP_COLOR_IDS.has(raw.primary)
    ? raw.primary
    : legacyOtherKeys[0]
      ? raw[legacyOtherKeys[0]]
      : DEFAULT_OWNERSHIP_COLORS.primary;
  const partnerVal = VALID_OWNERSHIP_COLOR_IDS.has(raw.partner)
    ? raw.partner
    : legacyOtherKeys[1]
      ? raw[legacyOtherKeys[1]]
      : DEFAULT_OWNERSHIP_COLORS.partner;

  return {
    primary: primaryVal as OwnershipColorId,
    partner: partnerVal as OwnershipColorId,
    joint: VALID_OWNERSHIP_COLOR_IDS.has(raw.joint) ? (raw.joint as OwnershipColorId) : DEFAULT_OWNERSHIP_COLORS.joint,
  };
}

/**
 * Applies `--pf-owner-{primary|partner|joint}` CSS custom properties onto `<html>`
 * so every badge, toggle, and chart across the app reflects the user's chosen colors live.
 */
export function applyOwnershipColorCssVars(
  colorMap: OwnershipColorMap,
  colorMode: 'dark' | 'light' = 'dark'
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const normalized = normalizeOwnershipColors(colorMap);
  (['primary', 'partner', 'joint'] as AccountOwnership[]).forEach((owner) => {
    const token = getOwnershipColorToken(normalized[owner], DEFAULT_OWNERSHIP_COLORS[owner]);
    const palette = colorMode === 'light' ? token.light : token.dark;
    root.style.setProperty(`--pf-owner-${owner}`, palette.solid);
    root.style.setProperty(`--pf-owner-${owner}-on`, palette.onSolid);
    root.style.setProperty(`--pf-owner-${owner}-ink`, palette.ink);
    root.style.setProperty(`--pf-owner-${owner}-bg`, palette.bg);
    root.style.setProperty(`--pf-owner-${owner}-border`, palette.border);
  });
}

export const OWNERSHIP_CONFIG: Record<AccountOwnership, { label: string; badge: string; activeClass: string; icon: string }> = {
  joint: {
    label: 'Joint',
    badge: 'bg-[var(--pf-owner-joint-bg)] text-[var(--pf-owner-joint-ink)]',
    activeClass: 'bg-[var(--pf-owner-joint)] text-[var(--pf-owner-joint-on)] border-[var(--pf-owner-joint)] shadow-sm font-semibold',
    icon: 'Users',
  },
  primary: {
    label: 'Primary',
    badge: 'bg-[var(--pf-owner-primary-bg)] text-[var(--pf-owner-primary-ink)]',
    activeClass: 'bg-[var(--pf-owner-primary)] text-[var(--pf-owner-primary-on)] border-[var(--pf-owner-primary)] shadow-sm font-semibold',
    icon: 'User',
  },
  partner: {
    label: 'Partner',
    badge: 'bg-[var(--pf-owner-partner-bg)] text-[var(--pf-owner-partner-ink)]',
    activeClass: 'bg-[var(--pf-owner-partner)] text-[var(--pf-owner-partner-on)] border-[var(--pf-owner-partner)] shadow-sm font-semibold',
    icon: 'User',
  },
};

const STORAGE_KEY = 'finance_account_classifications';
const CUSTOM_NAMES_STORAGE_KEY = 'finance_account_custom_names';
const VISIBILITY_STORAGE_KEY = 'finance_account_visibility';
const OWNERSHIP_STORAGE_KEY = 'finance_account_ownership';
const OWNERSHIP_COLORS_STORAGE_KEY = 'finance_account_ownership_colors';

export interface AccountCustomNamesMap {
  [accountId: string]: string;
}

export function loadAccountCustomNames(): AccountCustomNamesMap {
  try {
    const raw = localStorage.getItem(CUSTOM_NAMES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    }
  } catch {
    try { localStorage.removeItem(CUSTOM_NAMES_STORAGE_KEY); } catch {}
  }
  return {};
}

export function saveAccountCustomNames(map: AccountCustomNamesMap, syncServer: boolean = true) {
  try {
    localStorage.setItem(CUSTOM_NAMES_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save custom account names', e);
  }
  if (syncServer) {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customNames: map }),
    }).catch(() => {});
  }
}

export function loadAccountVisibility(): AccountVisibilityMap {
  try {
    const raw = localStorage.getItem(VISIBILITY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    }
  } catch {
    try { localStorage.removeItem(VISIBILITY_STORAGE_KEY); } catch {}
  }
  return {};
}

export function saveAccountVisibility(map: AccountVisibilityMap, syncServer: boolean = true) {
  try {
    localStorage.setItem(VISIBILITY_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save account visibility', e);
  }
  if (syncServer) {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: map }),
    }).catch(() => {});
  }
}

export function loadAccountOwnership(): AccountOwnershipMap {
  try {
    const raw = localStorage.getItem(OWNERSHIP_STORAGE_KEY);
    if (raw) {
      return normalizeAccountOwnershipMap(JSON.parse(raw));
    }
  } catch {
    try { localStorage.removeItem(OWNERSHIP_STORAGE_KEY); } catch {}
  }
  return {};
}

export function saveAccountOwnership(map: AccountOwnershipMap, syncServer: boolean = true) {
  const normalized = normalizeAccountOwnershipMap(map);
  try {
    localStorage.setItem(OWNERSHIP_STORAGE_KEY, JSON.stringify(normalized));
  } catch (e) {
    console.warn('Failed to save account ownership', e);
  }
  if (syncServer) {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownership: normalized }),
    }).catch(() => {});
  }
}

export function loadAccountOwnershipColors(): OwnershipColorMap {
  try {
    const raw = localStorage.getItem(OWNERSHIP_COLORS_STORAGE_KEY);
    if (raw) {
      return normalizeOwnershipColors(JSON.parse(raw));
    }
  } catch {
    try { localStorage.removeItem(OWNERSHIP_COLORS_STORAGE_KEY); } catch {}
  }
  return { ...DEFAULT_OWNERSHIP_COLORS };
}

export function saveAccountOwnershipColors(map: OwnershipColorMap, syncServer: boolean = true) {
  const normalized = normalizeOwnershipColors(map);
  try {
    localStorage.setItem(OWNERSHIP_COLORS_STORAGE_KEY, JSON.stringify(normalized));
  } catch (e) {
    console.warn('Failed to save account ownership colors', e);
  }
  if (syncServer) {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownershipColors: normalized }),
    }).catch(() => {});
  }
}

export function isAccountHidden(account: any, visibilityMap: AccountVisibilityMap = {}): boolean {
  if (account && account.id && visibilityMap && visibilityMap[account.id] !== undefined) {
    return Boolean(visibilityMap[account.id]);
  }
  return false;
}

export function getAccountOwnership(account: any, ownershipMap: AccountOwnershipMap = {}): AccountOwnership {
  if (account && account.id && ownershipMap && ownershipMap[account.id]) {
    return normalizeAccountOwnershipValue(ownershipMap[account.id]);
  }
  const rawOwn = typeof account?.ownership === 'string' ? account.ownership.toLowerCase() : '';
  if (rawOwn === 'primary' || rawOwn === 'partner' || rawOwn === 'joint') {
    return rawOwn as AccountOwnership;
  }
  return 'joint';
}

export function getEffectiveCreditLimit(account: any, defaultLimit: number = 10000): number {
  if (!account) return defaultLimit;
  const explicitLimit = Number(account.limit);
  if (Number.isFinite(explicitLimit) && explicitLimit > 0) return explicitLimit;
  const avail = Number(account.availableBalance);
  const bal = Math.abs(Number(account.balance) || 0);
  if (Number.isFinite(avail) && avail > 0) return avail + bal;
  return Math.max(defaultLimit, bal * 3);
}

let cachedClassifications: AccountClassificationMap | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      cachedClassifications = null;
    }
  });
}

export function loadAccountClassifications(): AccountClassificationMap {
  if (typeof window === 'undefined' || !window.localStorage) {
    cachedClassifications = cachedClassifications ?? {};
    return cachedClassifications;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const next: AccountClassificationMap =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    cachedClassifications = next;
    return next;
  } catch {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch {}
  }
  cachedClassifications = {};
  return cachedClassifications;
}

export function saveAccountClassifications(map: AccountClassificationMap, syncServer: boolean = true) {
  cachedClassifications = map;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch (e) {
      console.error('Failed to save account classifications', e);
    }
  }
  if (syncServer) {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classifications: map }),
    }).catch(() => {});
  }
}

const RETIREMENT_ACCOUNT_RE =
  /(?:\b401\s*(?:\([ka]\)|[ka]\b)|\b403\s*(?:\(b\)|b\b)|\b457\s*(?:\([bf]\)|[bf]\b)|\b(?:ira|roth|tsp|pension|retirement|retire)\b|\b(?:sep|simple)[\s-]*ira\b|\bthrift\s*savings\b)/i;

const LOAN_DEBT_ACCOUNT_RE =
  /\b(?:mortgage|heloc|home\s*equity\s*loan|auto\s*loan|car\s*loan|vehicle\s*loan|student\s*loan|personal\s*loan|installment\s*loan|loan|debt)\b/i;

const DEPOSITORY_GUARD_RE = /\b(?:checking|savings|depository|hysa|money\s*market|debit|gift)\b/i;

const CREDIT_CARD_EXPLICIT_RE =
  /\b(?:credit\s*card|double\s*cash|active\s*cash|blue\s*cash|customized\s*cash|cash\s*rewards|cash\s*back|sapphire|savor(?:one)?|freedom|venture|quicksilver|apple\s*card|ink\s*(?:business|cash|preferred|unlimited))\b/i;

const CREDIT_CARD_NETWORK_RE =
  /\b(?:credit(?!\s+union)|visa|mastercard|amex|american\s*express|discover|platinum|card)\b/i;

const NON_CREDIT_INVEST_RE = /\b(?:brokerage|invest|crypto|cardano|bitcoin|ethereum|stock|trading)\b/i;

const EXPLICIT_CASH_RE =
  /\b(?:checking|savings|depository|hysa|money\s*market|cash\s*management|cash\s*reserve)\b/i;

const TAXABLE_INVESTMENT_RE =
  /\b(?:invest(?:ment|ing)?|brokerage|taxable|stock|stocks|crypto|trading|rsu|espp|shareworks|carta|stock\s*plan|equity\s*award|portfolio|robinhood|e\*?trade|webull|coinbase|vanguard|fidelity|schwab|wealthfront|betterment|m1\s*finance|merrill|interactive\s*brokers|morgan\s*stanley|cardano|bitcoin|ethereum)\b/i;

const BROKERAGE_ORG_RE =
  /\b(?:fidelity|vanguard|schwab|morgan\s*stanley|e\*?trade|robinhood|wealthfront|betterment|m1(?:\s*finance)?|coinbase|webull|interactive\s*brokers|merrill|td\s*ameritrade|shareworks|carta|acorns|stash|kraken|gemini|binance)\b/i;

/**
 * Resolves the effective category for an account.
 * Uses explicit user classification if set, or falls back to automatic detection heuristics.
 */
export function getAccountCategory(account: any, customMap?: AccountClassificationMap): AccountCategory {
  if (!account) return 'cash';
  const map = customMap ?? (cachedClassifications ?? loadAccountClassifications());
  if (account.id) {
    const explicit = map[account.id];
    if (explicit) {
      return explicit;
    }
  }

  if (account.category) {
    if (account.category === 'retirement_tax_sheltered') return 'investment_retirement';
    const validCategories: AccountCategory[] = [
      'cash',
      'investment_taxable',
      'investment_retirement',
      'credit_card',
      'loan_debt',
    ];
    if (validCategories.includes(account.category as AccountCategory)) {
      return account.category as AccountCategory;
    }
  }

  const t = (account.type || '').toLowerCase();
  const n = (account.name || '').toLowerCase();
  const o = (account.orgName || '').toLowerCase();
  const tn = `${t} ${n}`.trim();
  const bal = Number(account.balance) || 0;
  const hasHoldings = Array.isArray(account.holdings) && account.holdings.length > 0;

  // 1. Retirement heuristic (word-bounded so last-4 suffixes like ...0401 and ordinary words never collide)
  if (RETIREMENT_ACCOUNT_RE.test(tn)) {
    return 'investment_retirement';
  }

  // 2. Loan / Debt heuristic (requires explicit loan/mortgage/debt terms; never bare 'auto' or 'student')
  const isPositiveDepository = /\b(?:checking|savings)\b/i.test(tn) && bal >= 0;
  if (!isPositiveDepository && LOAN_DEBT_ACCOUNT_RE.test(tn)) {
    return 'loan_debt';
  }

  // 3. Credit card heuristic (checked BEFORE cash so "Citi Double Cash" / "Blue Cash Preferred" classify as credit cards)
  if (
    /\bcredit\b/i.test(t) ||
    (CREDIT_CARD_EXPLICIT_RE.test(tn) && !DEPOSITORY_GUARD_RE.test(tn)) ||
    (CREDIT_CARD_NETWORK_RE.test(tn) && !DEPOSITORY_GUARD_RE.test(tn) && !NON_CREDIT_INVEST_RE.test(tn))
  ) {
    return 'credit_card';
  }

  // 4. Cash & Depository heuristic (Checking, Savings, HYSA, Money Market, Cash Management, or pure Cash accounts)
  const isExplicitInvestment = TAXABLE_INVESTMENT_RE.test(tn);
  if (
    EXPLICIT_CASH_RE.test(tn) ||
    (/\bcash\b/i.test(tn) && !isExplicitInvestment && !hasHoldings)
  ) {
    return 'cash';
  }

  // 5. Negative-balance credit card fallback (when not an investment/brokerage account)
  const isBrokerageOrg = BROKERAGE_ORG_RE.test(o);
  if (bal < 0 && !isExplicitInvestment && !isBrokerageOrg && !hasHoldings) {
    return 'credit_card';
  }

  // 6. Taxable investment heuristic (keywords, synced holdings, or brokerage orgName)
  if (isExplicitInvestment || hasHoldings || isBrokerageOrg) {
    return 'investment_taxable';
  }

  // Fallback to cash if non-negative, or credit card if negative
  return bal < 0 ? 'credit_card' : 'cash';
}

export function isLiabilityAccount(account: any, customMap?: AccountClassificationMap): boolean {
  if (!account) return false;
  const cat = getAccountCategory(account, customMap);
  return cat === 'credit_card' || cat === 'loan_debt' || Number(account.balance) < 0;
}

export function isAssetAccount(account: any, customMap?: AccountClassificationMap): boolean {
  if (!account) return false;
  return !isLiabilityAccount(account, customMap) && Number(account.balance) > 0;
}

export function getRealBankAssets(accounts: any[], customMap?: AccountClassificationMap): number {
  if (!Array.isArray(accounts)) return 0;
  return accounts
    .filter((a) => isAssetAccount(a, customMap))
    .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
}

export function getRealBankLiabilities(accounts: any[], customMap?: AccountClassificationMap): number {
  if (!Array.isArray(accounts)) return 0;
  return accounts
    .filter((a) => {
      if (!isLiabilityAccount(a, customMap)) return false;
      const t = (a.type || '').toLowerCase();
      const n = (a.name || '').toLowerCase();
      const resolvedCat = getAccountCategory(a, customMap);
      return !(t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt');
    })
    .reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);
}

