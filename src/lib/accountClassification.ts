export type AccountCategory =
  | 'cash'                  // Cash, Checking, Savings
  | 'investment_taxable'    // Regular / Taxable Investment (Brokerage, Crypto, Stocks)
  | 'investment_retirement' // Retirement Account (401k, Roth IRA, Traditional IRA, Pension, 403b)
  | 'credit_card'           // Credit Card
  | 'loan_debt';            // Loan, Mortgage, Liability

export type AccountOwnership = 'joint' | 'saahir' | 'yasmeen';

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

export const OWNERSHIP_CONFIG: Record<AccountOwnership, { label: string; badge: string; activeClass: string; icon: string }> = {
  joint: {
    label: 'Joint',
    badge: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30',
    activeClass: 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-500/30 font-semibold',
    icon: 'Users',
  },
  saahir: {
    label: 'Saahir',
    badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    activeClass: 'bg-emerald-600 text-white border-emerald-500 shadow-sm shadow-emerald-500/30 font-semibold',
    icon: 'User',
  },
  yasmeen: {
    label: 'Yasmeen',
    badge: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
    activeClass: 'bg-purple-600 text-white border-purple-500 shadow-sm shadow-purple-500/30 font-semibold',
    icon: 'User',
  },
};

const STORAGE_KEY = 'finance_account_classifications';
const CUSTOM_NAMES_STORAGE_KEY = 'finance_account_custom_names';
const VISIBILITY_STORAGE_KEY = 'finance_account_visibility';
const OWNERSHIP_STORAGE_KEY = 'finance_account_ownership';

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
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    }
  } catch {
    try { localStorage.removeItem(OWNERSHIP_STORAGE_KEY); } catch {}
  }
  return {};
}

export function saveAccountOwnership(map: AccountOwnershipMap, syncServer: boolean = true) {
  try {
    localStorage.setItem(OWNERSHIP_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Failed to save account ownership', e);
  }
  if (syncServer) {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownership: map }),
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
    return ownershipMap[account.id];
  }
  const rawOwn = typeof account?.ownership === 'string' ? account.ownership.toLowerCase() : '';
  if (rawOwn === 'saahir' || rawOwn === 'yasmeen' || rawOwn === 'joint') {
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
    cachedClassifications = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    return cachedClassifications;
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

/**
 * Resolves the effective category for an account.
 * Uses explicit user classification if set, or falls back to automatic detection heuristics.
 */
export function getAccountCategory(account: any, customMap?: AccountClassificationMap): AccountCategory {
  if (!account) return 'cash';
  const fallbackMap = cachedClassifications ?? loadAccountClassifications();
  const map = customMap ?? fallbackMap;
  if (account.id) {
    const explicit = map[account.id] ?? (customMap ? fallbackMap[account.id] : undefined);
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
  const bal = Number(account.balance) || 0;

  // 1. Retirement heuristic (401k, 403b, 457, IRA, Roth, SEP, Simple IRA, TSP, Pension, Retirement)
  if (
    t.includes('retirement') || t.includes('retire') || t.includes('401') || t.includes('403') || t.includes('457') ||
    t.includes('ira') || t.includes('roth') || t.includes('pension') || t.includes('sep') || t.includes('tsp') ||
    n.includes('retirement') || n.includes('retire') || n.includes('401') || n.includes('403') || n.includes('457') ||
    n.includes('ira') || n.includes('roth') || n.includes('pension') || n.includes('sep') || n.includes('tsp') || n.includes('thrift')
  ) {
    return 'investment_retirement';
  }

  // 2. Cash & Depository heuristic (Checking, Savings, HYSA, Cash, Money Market)
  if (
    t.includes('checking') || t.includes('savings') || t.includes('depository') || t.includes('cash') ||
    n.includes('checking') || n.includes('savings') || n.includes('cash') || n.includes('hysa') || n.includes('money market')
  ) {
    return 'cash';
  }

  // 3. Loan / Debt heuristic (checked before negative-balance credit card fallback)
  if (
    t.includes('loan') || t.includes('mortgage') || t.includes('debt') ||
    n.includes('mortgage') || n.includes('loan') || n.includes('auto') || n.includes('student')
  ) {
    return 'loan_debt';
  }

  // 4. Credit card heuristic
  if (
    t.includes('credit') || n.includes('credit') || n.includes('card') || n.includes('visa') ||
    n.includes('mastercard') || n.includes('amex') || n.includes('discover') || n.includes('apple card') ||
    (bal < 0 && !t.includes('invest') && !t.includes('brokerage'))
  ) {
    return 'credit_card';
  }

  // 5. Taxable investment heuristic (Brokerage, Stocks, Taxable, Crypto, Robinhood, E*Trade, etc.)
  if (
    t.includes('invest') || t.includes('brokerage') || t.includes('stock') || t.includes('crypto') || t.includes('trading') ||
    n.includes('brokerage') || n.includes('taxable') || n.includes('invest') || n.includes('stock') || n.includes('crypto') ||
    n.includes('robinhood') || n.includes('e*trade') || n.includes('webull') || n.includes('coinbase') ||
    n.includes('vanguard') || n.includes('fidelity') || n.includes('schwab')
  ) {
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

