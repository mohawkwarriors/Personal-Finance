import { format } from 'date-fns';
import {
  computeTransactionHistoryProfile,
  monthsToTimeframeId,
  type DynamicLookbackMonths,
} from './historyWindowUtils';
import { getConfiguredHouseholdTransferNames, getOwnerProfilesVersion } from './accountClassification';

/**
 * Cleans messy raw bank/credit transaction descriptions into human-readable merchant names.
 * Aggressively strips out raw transaction IDs, bank codes, POS markers, store IDs,
 * internal hashes (e.g. sfin_..., seed_...), and trailing reference numbers.
 */
export function cleanTransactionName(raw: string): string {
  if (!raw || typeof raw !== 'string') return 'Transaction';
  let name = raw.trim();

  // If the whole string is an internal ID like sfin_12345 or seed_1 or just digits/hex
  if (/^(sfin_|seed_|tx_)[a-z0-9_-]+$/i.test(name) || /^[0-9a-f-]{10,}$/i.test(name) || /^\d+$/.test(name)) {
    return 'Bank Transaction';
  }

  // Strip leading internal prefix markers
  name = name.replace(/^(?:sfin_|seed_|tx_)[a-z0-9_-]+\s*[:-]?\s*/i, '');

  // Strip bank transaction prefixes with colons/markers (e.g. DES:DIRECT DEP ID:12345 INDN:...)
  name = name.replace(/^DES:[^:]+ID:\s*[A-Z0-9_-]+\s*(INDN:.*)?/i, 'Direct Deposit');

  // Strip common transaction prefixes
  name = name.replace(
    /^(?:TST\*\s*|SQ\s*\*|PAYPAL\s*\*|AMZN\s*MKTP\s*US\*|AMZN\s*\*|AMAZON\.COM\*|APPLE\.COM\/BILL\*?|VENMO\s*\*|VENMO\s+PAYMENT|ZELLE\s*(?:TO|FROM)?\s*|CHECKCARD\s*|POS\s*(?:PURCHASE|DEBIT)\s*|ACH\s*(?:DEBIT|CREDIT|ELECTRONIC(?:\s+DEBIT|\s+CREDIT)?)\s*|DEBIT\s*CARD\s*PURCHASE\s*|DIRECT\s*DEP(?:OSIT)?\s*-?\s*|RECURRING\s*PAYMENT\s*|PURCHASE\s*AUTHORIZED\s*ON\s*\d\d\/\d\d\s*|PURCHASE\s*|WITHDRAWAL\s*|DEPOSIT\s*|ELECTRONIC\s*(?:DRAFT|PAYMENT)\s*|MOBILE\s*PAYMENT\s*)/i,
    ''
  );

  // Strip IDs, reference numbers, authorization codes anywhere in string
  name = name.replace(/(?:ID|REF|AUTH|TXN|TRX|TRACE|SEQ|CONFIRMATION|ORDER|TRANS|ACCT|ACCOUNT)[:#\s]+[A-Z0-9_-]+/gi, '');

  // Strip phone numbers (e.g. 800-555-1234, 866-579-7172)
  name = name.replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, '');
  name = name.replace(/\b8\d{2}[-.]?\d{3}[-.]?\d{4}\b/g, '');

  // Common brand recognitions & cleanups (detected BEFORE domain stripping so 'NETFLIX.COM' is preserved)
  const rawLower = raw.toLowerCase();

  // Strip web addresses only if additional words exist, otherwise strip just the TLD (.com/.net) so "NETFLIX.COM" becomes "NETFLIX"
  name = name.replace(/\b(?:WWW\.)?([A-Z0-9-]+)\.(?:COM|NET|ORG|IO|CO|US)(?:\/[A-Z0-9_.-]*)?/gi, '$1');

  // Strip store numbers, pump numbers, terminal numbers
  name = name.replace(/\s+(?:STORE|TERMINAL|PUMP|LOC|LOCATION|UNIT)\s*#?\d+/gi, '');
  name = name.replace(/\s+#\d{2,}\b/g, '');

  // Strip long numeric or hex sequences (raw card tokens, timestamps, hashes)
  name = name.replace(/\b\d{4,}\b/g, '');
  name = name.replace(/\b[A-F0-9]{8,}\b/gi, '');

  // Strip embedded and trailing dates (e.g. 09/24, 2026-09-24)
  name = name.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, '');
  name = name.replace(/\b\d{4}-\d{2}-\d{2}\b/g, '');

  // Smart Location & City/State Extraction (CAMPBELL CA -> Campbell, CA)
  let city = '';
  let state = '';
  // Match standard 2-letter US state code at the end
  const stateRegex = /\s+([A-Z]{2})\b\s*(?:USA|US)?\s*$/i;
  const stateMatch = name.match(stateRegex);
  if (stateMatch) {
    state = stateMatch[1].toUpperCase();
    const beforeState = name.substring(0, stateMatch.index).trim();
    // Look for a city name right before the state (e.g. 0CAMPBELL, NEW YORK, SAN JOSE)
    // Supports leading numbers/zeros or store numbers like "10033 0CAMPBELL"
    const cityRegex = /(?:[0-9O]+\s+)?(?:[0-9O]+)?([A-Za-z]{3,}(?:\s+[A-Za-z]{3,})?)$/;
    const cityMatch = beforeState.match(cityRegex);
    if (cityMatch) {
      city = cityMatch[1].trim();
      city = city.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.substring(1).toLowerCase()).join(' ');
      name = beforeState.substring(0, beforeState.length - cityMatch[0].length).trim();
    } else {
      name = beforeState;
    }
  }

  // Strip generic trailing or leading punctuation (asterisks, hyphens, colons, slashes, spaces)
  name = name.replace(/^[\s*#\-_:;/]+|[\s*#\-_:;/]+$/g, '');
  name = name.replace(/\s{2,}/g, ' ').trim();

  // If the merchant part became completely empty, fallback gracefully
  if (name.length === 0) {
    if (city) {
      name = city;
      city = '';
      state = '';
    } else {
      name = 'Bank Transaction';
    }
  }

  // Common brand recognitions & cleanups (stored as brandName to append city/state later)
  const lower = name.toLowerCase();
  let brandName = '';
  const isFuel = /(?:gas|gasoline|fuel|pump|petrol|diesel|whse gas|stn gas|gas station)\b/i.test(lower);
  const isEats = /(?:eats|food delivery)\b/i.test(lower);
  const isPharm = /(?:pharmacy|rx\b|minuteclinic|optometry|optical)\b/i.test(lower);

  if (lower.includes('philz')) brandName = 'Philz Coffee';
  else if (lower.includes('starbucks')) brandName = 'Starbucks';
  else if (lower.includes('blue bottle')) brandName = 'Blue Bottle Coffee';
  else if (lower.includes('peet')) brandName = "Peet's Coffee";
  else if (lower.includes('dunkin')) brandName = "Dunkin'";
  else if (lower.includes('dutch bros')) brandName = 'Dutch Bros Coffee';
  else if (lower.includes('wholefd') || lower.includes('whole foods')) brandName = 'Whole Foods';
  else if (lower.includes('trader joe')) brandName = "Trader Joe's";
  else if (lower.includes('amazon') || lower.includes('amzn')) brandName = 'Amazon';
  else if (lower.includes('netflix')) brandName = 'Netflix';
  else if (lower.includes('spotify')) brandName = 'Spotify';
  else if (lower.includes('costco') && isFuel) brandName = 'Costco Gas';
  else if (lower.includes('costco')) brandName = 'Costco Wholesale';
  else if ((lower.includes('sams club') || lower.includes("sam's club")) && isFuel) brandName = "Sam's Club Gas";
  else if (lower.includes('sams club') || lower.includes("sam's club")) brandName = "Sam's Club";
  else if (lower.includes('kroger') && isFuel) brandName = 'Kroger Fuel';
  else if (lower.includes('kroger')) brandName = 'Kroger';
  else if (lower.includes('safeway') && isFuel) brandName = 'Safeway Gas';
  else if (lower.includes('safeway')) brandName = 'Safeway';
  else if (lower.includes('walmart') && isFuel) brandName = 'Walmart Fuel';
  else if (lower.includes('walmart') || lower.includes('wal-mart')) brandName = 'Walmart';
  else if ((lower.includes('h-e-b') || /\bheb\b/i.test(lower)) && isFuel) brandName = 'H-E-B Fuel';
  else if (lower.includes('h-e-b') || /\bheb\b/i.test(lower)) brandName = 'H-E-B';
  else if (lower.includes('meijer') && isFuel) brandName = 'Meijer Gas';
  else if (lower.includes('meijer')) brandName = 'Meijer';
  else if ((lower.includes("bj's") || /\bbjs\b/i.test(lower)) && isFuel) brandName = "BJ's Gas";
  else if (lower.includes("bj's") || /\bbjs\b/i.test(lower)) brandName = "BJ's Wholesale";
  else if (lower.includes('fred meyer') && isFuel) brandName = 'Fred Meyer Fuel';
  else if (lower.includes('fred meyer')) brandName = 'Fred Meyer';
  else if (lower.includes('wawa') && isFuel) brandName = 'Wawa Fuel';
  else if (lower.includes('wawa')) brandName = 'Wawa';
  else if (lower.includes('sheetz') && isFuel) brandName = 'Sheetz Fuel';
  else if (lower.includes('sheetz')) brandName = 'Sheetz';
  else if (lower.includes('circle k') && isFuel) brandName = 'Circle K Fuel';
  else if (lower.includes('circle k')) brandName = 'Circle K';
  else if ((lower.includes('7-eleven') || lower.includes('7-11')) && isFuel) brandName = '7-Eleven Gas';
  else if (lower.includes('7-eleven') || lower.includes('7-11')) brandName = '7-Eleven';
  else if (lower.includes('target') && isPharm) brandName = 'Target Pharmacy';
  else if (lower.includes('target')) brandName = 'Target';
  else if (/\bcvs\b/i.test(lower) && isPharm) brandName = 'CVS Pharmacy';
  else if (/\bcvs\b/i.test(lower)) brandName = 'CVS';
  else if (lower.includes('walgreens') && isPharm) brandName = 'Walgreens Pharmacy';
  else if (lower.includes('walgreens')) brandName = 'Walgreens';
  else if (lower.includes('uber') && isEats) brandName = 'Uber Eats';
  else if (lower.includes('uber')) brandName = 'Uber';
  else if (lower.includes('lyft')) brandName = 'Lyft';
  else if (lower.includes('doordash')) brandName = 'DoorDash';
  else if (lower.includes('instacart')) brandName = 'Instacart';
  else if (lower.includes('chevron')) brandName = 'Chevron';
  else if (/\bshell\b/i.test(lower)) brandName = 'Shell';
  else if (lower.includes('exxon') || (/\bmobil\b/i.test(lower) && !/\bmobile\b/i.test(lower))) brandName = 'ExxonMobil';
  else if (lower.includes('speedway')) brandName = 'Speedway Gas';
  else if (lower.includes('valero')) brandName = 'Valero Gas';
  else if (/\barco\b/i.test(lower)) brandName = 'Arco Gas';
  else if (/\bbp\b/i.test(lower) && isFuel) brandName = 'BP Gas';
  else if (lower.includes('quiktrip') || (/\bqt\b/i.test(lower) && isFuel)) brandName = 'QuikTrip Gas';
  else if (lower.includes('buc-ee') || lower.includes('bucees')) brandName = "Buc-ee's";
  else if (lower.includes('mcdonald')) brandName = "McDonald's";
  else if (lower.includes('chipotle')) brandName = 'Chipotle';
  else if (lower.includes('sweetgreen')) brandName = 'Sweetgreen';
  else if (lower.includes('payroll') || lower.includes('direct dep') || lower.includes('paycheck') || lower.includes('tech corp')) brandName = 'Payroll / Direct Deposit';
  else if (lower.includes('venmo')) brandName = 'Venmo Transfer';
  else if (lower.includes('zelle')) brandName = 'Zelle Transfer';
  else if (lower.includes('pg&e') || /\bpge\b/i.test(lower)) brandName = 'PG&E Electric & Gas';
  else if (lower.includes('con ed')) brandName = 'Con Edison';
  else if (lower.includes('verizon')) brandName = 'Verizon Wireless';
  else if (lower.includes('at&t') || /\batt\b/i.test(lower)) brandName = 'AT&T';
  else if (lower.includes('t-mobile') || lower.includes('tmobile')) brandName = 'T-Mobile';
  else if (lower.includes('comcast') || lower.includes('xfinity')) brandName = 'Xfinity / Comcast';

  if (brandName) {
    name = brandName;
  } else {
    // Strip bank code residues like CBL, POS, DBT, ATM, TST, SQ
    name = name.replace(/\b(?:CBL|POS|DBT|ATM|ACH|DEBIT|CREDIT|CARD|WITHDRAWAL|TST|SQ|PAYPAL)\b/gi, '').trim();
    name = name.replace(/^[\s*#\-_:;/]+|[\s*#\-_:;/]+$/g, '').trim();
    name = name.replace(/\s{2,}/g, ' ').trim();

    if (!name || name.length < 2) {
      name = 'Bank Transaction';
    }

    // Capitalize nicely if all uppercase or lowercase
    if (name === name.toUpperCase() || name === name.toLowerCase()) {
      name = name.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase());
    }
  }

  // Combine merchant with city/state if available
  let finalName = name.trim();
  if (city && state) {
    finalName = `${finalName} - ${city}, ${state}`;
  }

  return finalName || 'Bank Transaction';
}

const internalTransferCache = new WeakMap<
  any[],
  Array<{
    accounts: any[];
    classifications: Record<string, string>;
    ownerProfilesVersion: number;
    result: Set<string>;
  }>
>();
const duplicateIdsCache = new WeakMap<any[], Set<string>>();
const sanitizedTransactionsCache = new WeakMap<
  any[],
  Array<{ accounts: any[]; classifications: Record<string, string>; result: any[] }>
>();
const alreadySanitizedMeta = new WeakMap<
  any[],
  Array<{ accounts: any[]; classifications: Record<string, string> }>
>();
const visibleSanitizedCache = new WeakMap<
  any[],
  Array<{
    allAccounts: any[];
    visibleAccounts: any[];
    visibility: Record<string, boolean>;
    classifications: Record<string, string>;
    result: any[];
  }>
>();
const transactionsByAccountCache = new WeakMap<
  any[],
  Array<{ accounts: any[]; result: Map<string, any[]> }>
>();
let transactionCategoryCacheVersion = 0;
const netSpendOutflowCache = new WeakMap<
  any[],
  Array<{ accounts: any[]; classifications: Record<string, string>; version: number; result: number }>
>();
const categorySpendingCache = new WeakMap<
  any[],
  Array<{
    timeframe: string;
    hiddenAccountsMap: Record<string, boolean>;
    accounts: any[];
    classifications: Record<string, string>;
    version: number;
    result: Array<{ name: string; value: number }>;
  }>
>();
const trailingBurnCache = new WeakMap<
  any[],
  Array<{
    accounts: any[];
    classifications: Record<string, string>;
    isLiveMode: boolean;
    windowMonths: DynamicLookbackMonths;
    version: number;
    result: TrailingYearBurnRate;
  }>
>();
const investmentCashflowCache = new WeakMap<
  any[],
  Array<{
    startMs: number | null;
    endMs: number | null;
    hiddenAccountsMap: Record<string, boolean>;
    accounts: any[];
    classifications: Record<string, string>;
    version: number;
    result: InvestmentCashflowSummary;
  }>
>();

interface AccountLookupIndex {
  byId: Map<string, any>;
  byNameLower: Map<string, any>;
  creditCards: Array<{ acc: any; nameLower: string; last4: string | null }>;
  investmentAccounts: Array<{ acc: any; nameLower: string }>;
  selfTransferMatchers: Array<{ nameRegex: RegExp | null; orgRegex: RegExp | null; last4Regex: RegExp | null }>;
}

const accountLookupCache = new WeakMap<
  any[],
  Array<{ classifications: Record<string, string>; index: AccountLookupIndex }>
>();

function isSameAccountsRef(a: any[], b: any[]): boolean {
  if (a === b) return true;
  return a.length === 0 && b.length === 0;
}

function isSameRecordRef(a: Record<string, any>, b: Record<string, any>): boolean {
  if (a === b) return true;
  return Object.keys(a).length === 0 && Object.keys(b).length === 0;
}

function getCachedInternalTransfers(
  transactions: any[],
  accounts: any[],
  classifications: Record<string, string>
): Set<string> | undefined {
  const entries = internalTransferCache.get(transactions);
  if (!entries) return undefined;
  const ownerVer = getOwnerProfilesVersion();
  const hit = entries.find(
    (entry) =>
      entry.ownerProfilesVersion === ownerVer &&
      isSameAccountsRef(entry.accounts, accounts) &&
      isSameRecordRef(entry.classifications, classifications)
  );
  return hit?.result;
}

function setCachedInternalTransfers(
  transactions: any[],
  accounts: any[],
  classifications: Record<string, string>,
  result: Set<string>
): void {
  const ownerProfilesVersion = getOwnerProfilesVersion();
  const entries = internalTransferCache.get(transactions);
  if (entries) {
    const existing = entries.find(
      (entry) =>
        entry.ownerProfilesVersion === ownerProfilesVersion &&
        isSameAccountsRef(entry.accounts, accounts) &&
        isSameRecordRef(entry.classifications, classifications)
    );
    if (existing) {
      existing.result = result;
    } else {
      entries.push({ accounts, classifications, ownerProfilesVersion, result });
    }
  } else {
    internalTransferCache.set(transactions, [
      { accounts, classifications, ownerProfilesVersion, result },
    ]);
  }
}

function isAccountObjectCreditCard(acc: any, classifications: Record<string, string>): boolean {
  const explicitClass = String(classifications[acc.id] || '').toLowerCase();
  if (explicitClass === 'credit_card') return true;
  if (
    explicitClass === 'cash' ||
    explicitClass === 'investment_taxable' ||
    explicitClass === 'investment_retirement' ||
    explicitClass === 'loan_debt'
  ) {
    return false;
  }

  const accCategory = String(acc.category || acc.type || '').toLowerCase();
  const accName = String(acc.name || '').toLowerCase();

  // Explicit depository/investment types take precedence over name heuristics (e.g. "Visa Debit Checking", "Capital One 360 Checking")
  if (
    accCategory === 'cash' ||
    accCategory === 'checking' ||
    accCategory === 'savings' ||
    accCategory === 'depository' ||
    accCategory === 'investment_taxable' ||
    accCategory === 'investment_retirement' ||
    accCategory === 'loan_debt' ||
    /\b(?:checking|savings|hysa|money\s*market|cash\s*management)\b/i.test(accName)
  ) {
    return false;
  }

  if (
    accCategory === 'credit_card' ||
    accCategory.includes('credit') ||
    accCategory.includes('card') ||
    accName.includes('credit') ||
    (/\bcard\b/i.test(accName) && !/\bdebit\s*card\b/i.test(accName)) ||
    accName.includes('amex') ||
    accName.includes('american express') ||
    accName.includes('visa') ||
    accName.includes('mastercard') ||
    accName.includes('sapphire') ||
    accName.includes('discover')
  ) {
    return true;
  }

  return (
    accName.includes('gold') ||
    accName.includes('platinum') ||
    accName.includes('apple card') ||
    accName.includes('chase credit') ||
    accName.includes('double cash') ||
    accName.includes('active cash') ||
    accName.includes('customized cash') ||
    accName.includes('quicksilver') ||
    accName.includes('capital one') ||
    accName.includes('venture') ||
    accName.includes('citi')
  );
}

function isAccountObjectInvestment(acc: any, classifications: Record<string, string>): boolean {
  const explicitClass = String(classifications[acc.id] || '').toLowerCase();
  if (explicitClass === 'investment_taxable' || explicitClass === 'investment_retirement') {
    return true;
  }
  if (explicitClass === 'cash' || explicitClass === 'credit_card' || explicitClass === 'loan_debt') {
    return false;
  }

  const accCategory = String(acc.category || acc.type || '').toLowerCase();
  const accName = String(acc.name || '').toLowerCase();

  // Explicit depository/credit accounts at brokerages (e.g., Fidelity Cash Management, Schwab Bank Checking) are NOT investment accounts
  if (
    accCategory === 'cash' ||
    accCategory === 'checking' ||
    accCategory === 'savings' ||
    accCategory === 'depository' ||
    accCategory === 'credit_card' ||
    accCategory === 'credit' ||
    accCategory === 'loan_debt' ||
    /\b(?:checking|savings|cash\s*management|hysa|money\s*market)\b/i.test(accName)
  ) {
    return false;
  }

  if (
    accCategory === 'investment_taxable' ||
    accCategory === 'investment_retirement' ||
    accCategory.includes('invest') ||
    accCategory.includes('retire') ||
    accCategory.includes('brokerage') ||
    accCategory.includes('401') ||
    /\b(?:ira|roth)\b/i.test(accCategory) ||
    accName.includes('brokerage') ||
    accName.includes('vanguard') ||
    accName.includes('fidelity') ||
    accName.includes('schwab') ||
    accName.includes('robinhood') ||
    accName.includes('coinbase') ||
    accName.includes('401(k)') ||
    accName.includes('401k') ||
    /\b(?:roth|ira)\b/i.test(accName)
  ) {
    return true;
  }

  return Boolean(
    accName.includes('e*trade') ||
    accName.includes('etrade') ||
    accName.includes('webull') ||
    accName.includes('wealthfront') ||
    accName.includes('betterment') ||
    accName.includes('investment') ||
    accName.includes('retirement')
  );
}

function getAccountLookupIndex(
  accounts: any[],
  classifications: Record<string, string> = {}
): AccountLookupIndex {
  const cachedEntries = accountLookupCache.get(accounts);
  if (cachedEntries) {
    const hit = cachedEntries.find((entry) => isSameRecordRef(entry.classifications, classifications));
    if (hit) return hit.index;
  }

  const byId = new Map<string, any>();
  const byNameLower = new Map<string, any>();
  const creditCards: Array<{ acc: any; nameLower: string; last4: string | null }> = [];
  const investmentAccounts: Array<{ acc: any; nameLower: string }> = [];
  const selfTransferMatchers: Array<{ nameRegex: RegExp | null; orgRegex: RegExp | null; last4Regex: RegExp | null }> = [];

  for (let i = 0; i < accounts.length; i++) {
    const acc = accounts[i];
    if (!acc) continue;
    const accId = String(acc.id || '').trim();
    if (accId && !byId.has(accId)) {
      byId.set(accId, acc);
    }
    const nameLower = String(acc.name || '').toLowerCase().trim();
    if (nameLower && !byNameLower.has(nameLower)) {
      byNameLower.set(nameLower, acc);
    }
    const orgLower = String(acc.orgName || acc.bank || '').toLowerCase().trim();
    const last4Match = String(acc.last4 || nameLower).match(/\b\d{4}\b/);
    const last4 = last4Match ? last4Match[0] : null;

    if (isAccountObjectCreditCard(acc, classifications)) {
      creditCards.push({ acc, nameLower, last4 });
    }
    if (isAccountObjectInvestment(acc, classifications)) {
      investmentAccounts.push({ acc, nameLower });
    }

    const nameRegex =
      nameLower && nameLower.length >= 4 && nameLower !== 'bank account' && nameLower !== 'account'
        ? new RegExp(`\\b(?:to|from|into)\\s+${nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
        : null;
    const orgRegex =
      orgLower && orgLower.length >= 4 && orgLower !== 'bank'
        ? new RegExp(`\\b(?:to|from|into)\\s+${orgLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
        : null;
    const last4Regex = last4
      ? new RegExp(`\\b(?:to|from|acct|account|chk|sav|ending\\s+in|#)\\s*\\.*${last4}\\b`, 'i')
      : null;
    if (nameRegex || orgRegex || last4Regex) {
      selfTransferMatchers.push({ nameRegex, orgRegex, last4Regex });
    }
  }

  const index: AccountLookupIndex = {
    byId,
    byNameLower,
    creditCards,
    investmentAccounts,
    selfTransferMatchers,
  };

  if (cachedEntries) {
    cachedEntries.push({ classifications, index });
  } else {
    accountLookupCache.set(accounts, [{ classifications, index }]);
  }
  return index;
}

function findMatchedAccountFast(
  tx: any,
  accounts: any[],
  classifications: Record<string, string>
): any | undefined {
  if (!accounts || accounts.length === 0) return undefined;
  const idx = getAccountLookupIndex(accounts, classifications);
  const txAccId = tx.accountId ? String(tx.accountId).trim() : '';
  if (txAccId) {
    const direct = idx.byId.get(txAccId);
    if (direct) return direct;
  }
  const rawAcc = String(tx.accountName || '').trim().toLowerCase();
  if (rawAcc) {
    const byName = idx.byNameLower.get(rawAcc);
    if (byName) return byName;
  }
  return accounts.find((a: any) => isTransactionMatchForAccount(tx, a));
}

const EXPLICIT_CARD_PAYMENT_PHRASES = [
  'credit card payment',
  'credit card bill',
  'credit card payoff',
  'credit card pmt',
  'credit crd pmt',
  'credit crd autopay',
  'credit crd epay',
  'card payment',
  'card payoff',
  'cc payment',
  'cc payoff',
  'payment thank you',
  'payment - thank you',
  'thank you for your payment',
  'online payment thank you',
  'automatic payment - thank',
  'mobile payment - thank',
  'payment received',
  'electronic payment received',
  'amex epayment',
  'amex e-payment',
  'amex payment',
  'amex pmt',
  'amex autopay',
  'amex auto-pmt',
  'american express pmt',
  'american express payment',
  'american express ach pmt',
  'american express epay',
  'american express autopay',
  'chase credit crd',
  'chase card pmt',
  'chase card payment',
  'chase epay',
  'chase autopay',
  'citi card online',
  'citi card pmt',
  'citi card payment',
  'citi autopay',
  'citicards pmt',
  'citicard pmt',
  'citibank credit card',
  'discover e-payment',
  'discover e-pmt',
  'discover epay',
  'discover card pmt',
  'discover payment',
  'discover autopay',
  'capital one mobile pmt',
  'capital one online pmt',
  'capital one card pmt',
  'capital one payment',
  'capital one autopay',
  'cap one pmt',
  'applecard gsbank',
  'apple card payment',
  'apple card pmt',
  'apple card bill',
  'gsbank payment',
  'cardmember serv',
  'elan financial',
  'barclaycard us',
  'barclaycard pmt',
  'barclays card pmt',
  'synchrony bank pmt',
  'synchrony card',
  'bilt card pmt',
  'bilt card payment',
  'bilt rewards pmt',
  'wells fargo card pmt',
  'wells fargo credit card',
  'bofa credit card',
  'bank of america card pmt',
  'bank of america credit card',
  'us bank credit card',
  'pnc credit card',
  'td bank credit card',
  'target card pmt',
  'target redcard pmt',
  'costco citi pmt',
  'payment to chase',
  'payment to amex',
  'payment to american express',
  'payment to citi',
  'payment to discover',
  'payment to capital one',
  'payment to apple',
  'payment to barclays',
  'payment to wells fargo',
  'payment to bofa',
  'payment to bank of america',
  'payment to synchrony',
  'payment to mastercard',
  'payment to visa',
];

const INVESTMENT_TRANSFER_PATTERNS = [
  /\bfidelity\b(?!\s+national\s+title)/i,
  /\b(?:charles\s+)?schwab\b/i,
  /\brobinhood\b/i,
  /\bcoinbase\b/i,
  /\be\*?trade\b/i,
  /\bwebull\b/i,
  /\bmerrill(?:\s+lynch|\s+edge)?\b/i,
  /\bmorgan\s+stanley\b/i,
  /\bedward\s+jones\b/i,
  /\braymond\s+james\b/i,
  /\binteractive\s+brokers?\b/i,
  /\bibkr\b/i,
  /\btd\s+ameritrade\b/i,
  /\bwealthfront\b/i,
  /\bbetterment\b/i,
  /\bacorns\b/i,
  /\bstash\s+(?:invest|capital|financial)\b/i,
  /\bm1\s+finance\b/i,
  /\bsofi\s+(?:invest|securities|wealth)\b/i,
  /\bpublic\.com\b/i,
  /\bfundrise\b/i,
  /\btitan\s+invest/i,
  /\btreasury\s*direct\b/i,
  /\b(?:tbill|t-bill|bond\s+purchase|treasury\s+bill)\b/i,
  /\b(?:kraken|gemini\s+trust|gemini\s+crypto|binance)\b/i,
  /\b(?:empower\s+retirement|guideline\s+401|human\s+interest|voya\s+financial|tiaa-?cref)\b/i,
  /\b(?:brokerage|buy\s+stock|stock\s+purchase|purchase\s+of\s+stock|investment\s+transfer|investment\s+purchase|investment\s+deposit|investment\s+withdrawal|security\s+purchase|mutual\s+fund|index\s+fund|etf\s+purchase)\b/i,
  /\b(?:reinvest|re-invest|reinvestment|buy\s+asset|buy\s+share|share\s+purchase|purchase\s+of\s+share|share\s+buy|security\s+buy|buy\s+security|purchase\s+security)\b/i,
  /\b(?:ira\s+contribution|roth\s+contribution|roth\s+ira|traditional\s+ira|sep\s+ira|401k\s+contrib|401\(k\)|403b|403\(b\)|529\s+plan|529\s+contrib|hsa\s+contrib|moneylink)\b/i,
  /\b(?:you\s+bought|you\s+sold|securities\s+bought|securities\s+sold|core\s+sweep|sweep\s+in|sweep\s+out|electronic\s+funding)\b/i,
];

/**
 * Helper to determine if a transaction belongs to a Credit Card account.
 */
export function isTransactionOnCreditCardAccount(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): boolean {
  if (!tx) return false;
  const rawAcc = String(tx.accountName || '').toLowerCase();

  if (accounts && accounts.length > 0) {
    const matchedAccount = findMatchedAccountFast(tx, accounts, classifications);
    if (matchedAccount) {
      return isAccountObjectCreditCard(matchedAccount, classifications);
    }
  }

  if (/\b(?:checking|savings|hysa|money\s*market|cash\s*management)\b/i.test(rawAcc)) {
    return false;
  }

  return (
    rawAcc.includes('credit') ||
    (/\bcard\b/i.test(rawAcc) && !/\bdebit\s*card\b/i.test(rawAcc)) ||
    rawAcc.includes('amex') ||
    rawAcc.includes('american express') ||
    rawAcc.includes('visa') ||
    rawAcc.includes('mastercard') ||
    rawAcc.includes('sapphire') ||
    rawAcc.includes('gold') ||
    rawAcc.includes('platinum') ||
    rawAcc.includes('discover') ||
    rawAcc.includes('apple card') ||
    rawAcc.includes('chase credit') ||
    rawAcc.includes('double cash') ||
    rawAcc.includes('active cash') ||
    rawAcc.includes('customized cash') ||
    rawAcc.includes('quicksilver') ||
    rawAcc.includes('capital one') ||
    rawAcc.includes('venture') ||
    rawAcc.includes('citi')
  );
}

/**
 * Helper to determine if a transaction belongs to an Investment or Retirement account.
 */
export function isTransactionOnInvestmentAccount(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): boolean {
  if (!tx) return false;
  const rawAcc = String(tx.accountName || '').toLowerCase();

  if (accounts && accounts.length > 0) {
    const matchedAccount = findMatchedAccountFast(tx, accounts, classifications);
    if (matchedAccount) {
      return isAccountObjectInvestment(matchedAccount, classifications);
    }
  }

  if (/\b(?:checking|savings|hysa|money\s*market|cash\s*management)\b/i.test(rawAcc)) {
    return false;
  }

  return (
    rawAcc.includes('brokerage') ||
    rawAcc.includes('vanguard') ||
    rawAcc.includes('fidelity') ||
    rawAcc.includes('schwab') ||
    rawAcc.includes('robinhood') ||
    rawAcc.includes('coinbase') ||
    rawAcc.includes('e*trade') ||
    rawAcc.includes('etrade') ||
    rawAcc.includes('webull') ||
    rawAcc.includes('wealthfront') ||
    rawAcc.includes('betterment') ||
    rawAcc.includes('401k') ||
    rawAcc.includes('401(k)') ||
    /\b(?:roth|ira)\b/i.test(rawAcc) ||
    rawAcc.includes('investment') ||
    rawAcc.includes('retirement')
  );
}

/**
 * Helper to determine if a transaction belongs to a tax-sheltered Retirement account
 * (401k, Roth IRA, Traditional IRA, 403b, 457b, HSA, Pension, TSP).
 */
export function isTransactionOnRetirementAccount(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): boolean {
  if (!tx) return false;
  const rawAcc = String(tx.accountName || '').toLowerCase();

  if (accounts && accounts.length > 0) {
    const matchedAccount = findMatchedAccountFast(tx, accounts, classifications);
    if (matchedAccount) {
      const explicitClass = String(classifications[matchedAccount.id] || '').toLowerCase();
      if (explicitClass === 'investment_retirement' || explicitClass === 'retirement_tax_sheltered') {
        return true;
      }
      if (explicitClass === 'cash' || explicitClass === 'credit_card' || explicitClass === 'investment_taxable') {
        return false;
      }
      const accCategory = String(
        explicitClass || matchedAccount.category || matchedAccount.type || ''
      ).toLowerCase();
      const accName = String(matchedAccount.name || '').toLowerCase();
      if (
        accCategory === 'investment_retirement' ||
        accCategory === 'retirement_tax_sheltered' ||
        accCategory.includes('retire') ||
        accCategory.includes('401') ||
        accCategory.includes('403') ||
        accCategory.includes('457') ||
        accCategory.includes('pension') ||
        /\b(?:roth|ira|hsa|tsp)\b/i.test(accCategory) ||
        accName.includes('retire') ||
        accName.includes('401k') ||
        accName.includes('401(k)') ||
        accName.includes('403b') ||
        accName.includes('403(b)') ||
        accName.includes('457b') ||
        accName.includes('pension') ||
        accName.includes('thrift savings') ||
        /\b(?:roth|ira|hsa|tsp)\b/i.test(accName)
      ) {
        return true;
      }
      if (accCategory === 'cash' || accCategory === 'credit_card' || accCategory === 'investment_taxable') {
        return false;
      }
    }
  }

  return (
    rawAcc.includes('retire') ||
    rawAcc.includes('401k') ||
    rawAcc.includes('401(k)') ||
    rawAcc.includes('403b') ||
    rawAcc.includes('403(b)') ||
    rawAcc.includes('457b') ||
    rawAcc.includes('pension') ||
    rawAcc.includes('thrift savings') ||
    /\b(?:roth|ira|hsa|tsp)\b/i.test(rawAcc)
  );
}

/**
 * Determines if a transaction is a credit card bill payment (either the outbound payment from checking/savings
 * OR the inbound payment credit on the credit card account).
 */
export function isCreditCardPaymentTransaction(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): boolean {
  if (!tx) return false;
  const desc = (tx.description || tx.name || '').toLowerCase();
  const amt = Number(tx.amount) || 0;
  const isOnCreditCard = isTransactionOnCreditCardAccount(tx, accounts, classifications);

  // 1. Explicit credit card payment phrases (outbound or inbound)
  for (let i = 0; i < EXPLICIT_CARD_PAYMENT_PHRASES.length; i++) {
    if (desc.includes(EXPLICIT_CARD_PAYMENT_PHRASES[i])) return true;
  }

  // 2. Card brand / credit card identifier combined with a payment/autopay/transfer action word
  const hasCardBrandOrCreditKeyword =
    /\b(?:credit\s*card|credit\s*crd|crd\s*pmt|chase\s*credit|chase\s*card|chase\s*sapphire|chase\s*freedom|amex|american\s*express|citi\s*card|citicards?|discover\s*card|discover\s*it|capital\s*one|venture\s*card|quicksilver|apple\s*card|applecard|barclaycard|synchrony|cardmember|bilt\s*card|mastercard\s*bill|visa\s*bill)\b/i.test(
      desc
    );
  const hasPaymentAction =
    /\b(?:payment|pmt|pymt|autopay|auto-pay|autopmt|epay|e-pay|epayment|e-payment|bill\s*pay|billpay|payoff|ach|eft|draft|xfer|transfer)\b/i.test(
      desc
    );

  if (hasCardBrandOrCreditKeyword && hasPaymentAction) {
    return true;
  }

  // 3. Dynamic matching against user's connected credit card accounts (e.g. "Payment to Sapphire Reserve" or matching card last4)
  if (!isOnCreditCard && amt < 0 && accounts && accounts.length > 0 && hasPaymentAction) {
    const creditCards = getAccountLookupIndex(accounts, classifications).creditCards;
    for (let i = 0; i < creditCards.length; i++) {
      const card = creditCards[i];
      if (card.nameLower && card.nameLower.length >= 4 && desc.includes(card.nameLower)) {
        return true;
      }
      if (card.last4 && desc.includes(card.last4)) {
        return true;
      }
    }
  }

  // 4. Positive inflows (amt > 0) directly ON a Credit Card account
  if (isOnCreditCard && amt > 0) {
    const hasExplicitRefundKeyword =
      /\b(?:refund|reimburse|reimbursement|returned|return|cashback|cash\s*back|rebate|reversal|chargeback|dispute|promo\s*credit|reward\s*credit|fee\s*waiver)\b/i.test(
        desc
      );
    if (!hasExplicitRefundKeyword) {
      if (
        /\b(?:payment|pmt|pymt|autopay|auto-pay|autopmt|epay|e-pay|epayment|e-payment|bill\s*pay|billpay|payoff|thank\s*you|thanks|received|online\s*pmt|mobile\s*pmt|web\s*pmt|electronic|ach|eft|wire|transfer|xfer|tfr|check\s*pmt|branch\s*pmt|draft|checking|savings)\b/i.test(
          desc
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Determines if a transaction is a self-transfer or Zelling/Venmoing oneself, another owned account,
 * or another household account owner configured in local SQLite OwnerProfiles.
 */
export function isSelfTransferOrSelfZelle(
  tx: any,
  accounts: any[] = [],
  ownership: Record<string, string> = {}
): boolean {
  if (!tx) return false;
  const desc = (tx.description || tx.name || '').toLowerCase();

  // Never classify an employer paycheck / direct deposit / dividend as a self-transfer
  // (Bank ACH payroll lines frequently include "INDN:<NAME>" or "FOR <NAME>")
  if (
    /\b(?:payroll|salary|paycheck|direct\s*dep(?:osit)?|dir\s*dep|wages|compensation|employer|dividend|interest\s+paid|interest\s+earned)\b/i.test(
      desc
    )
  ) {
    return false;
  }

  // 1. Explicit self-Zelle / self-Venmo / self-transfer patterns
  const p2pOrTransferRe = /\b(?:zelle|venmo|cash\s*app|cashapp|paypal|apple\s*cash|p2p|quickpay|transfer|xfer|tfr|ach|wire)\b/i;
  if (
    /\b(?:zelle|venmo|cash\s*app|cashapp|paypal|apple\s*cash|p2p|quickpay|transfer|xfer|tfr|ach|wire)\b.*\b(?:to|from|into|for|between)\s+(?:self|myself|my\s+account|own\s+account|my\s+checking|my\s+savings|my\s+brokerage)\b/i.test(
      desc
    ) ||
    /\b(?:zelle|venmo|cash\s*app|cashapp|p2p|quickpay|transfer|xfer|tfr)\b.*\b(?:self|myself)\b/i.test(desc) ||
    /\b(?:self\s+transfer|transfer\s+to\s+self|transfer\s+from\s+self|zelle\s+self|zelle\s+myself|venmo\s+self|me\s+to\s+me)\b/i.test(
      desc
    )
  ) {
    return true;
  }

  // 1b. Dynamic household owner P2P/transfer detection from SQLite-stored owner profiles
  const householdNames = getConfiguredHouseholdTransferNames();
  if (householdNames.length > 0 && p2pOrTransferRe.test(desc)) {
    for (const rawName of householdNames) {
      const escaped = rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(desc)) {
        return true;
      }
    }
  }

  // 2. Zelle / Venmo / P2P / Transfer targeting an account type ("Zelle to Savings", "Zelle to Checking", "Transfer to Joint Checking")
  if (
    /\b(?:zelle|venmo|cash\s*app|cashapp|paypal|p2p|quickpay|transfer|xfer|tfr)\b.*\b(?:to|from|into)\s+(?:my\s+|own\s+|our\s+|joint\s+|primary\s+|secondary\s+|personal\s+|household\s+)?(?:checking|savings|hysa|high\s+yield|money\s+market|brokerage|investment|account|acct|chk|sav)\b/i.test(
      desc
    )
  ) {
    return true;
  }

  // 3. Zelle / Venmo targeting a bank institution name (e.g. "Zelle to Ally", "Zelle from Chase", "Zelle to BofA", "Zelle to SoFi")
  if (
    /\b(?:zelle|venmo|quickpay|p2p)\b.*\b(?:to|from|into)\s+(?:chase|ally|bofa|bank\s+of\s+america|wells\s+fargo|citi|citibank|capital\s+one|sofi|marcus|discover|us\s+bank|pnc|td\s+bank|schwab|fidelity|vanguard|navy\s+federal|usaa|chime|citizens\s+bank|huntington|keybank|regions|truist|bmo|hsbc|first\s+republic|silicon\s+valley)\b/i.test(
      desc
    )
  ) {
    return true;
  }

  // 4. Dynamic check against the user's connected account names, custom names, orgNames, and last4 digits (precompiled regexes)
  const isP2POrTransfer = /\b(?:zelle|venmo|cash\s*app|cashapp|quickpay|p2p|transfer|xfer|tfr|ach)\b/i.test(desc);
  if (isP2POrTransfer && accounts && accounts.length > 0) {
    const matchers = getAccountLookupIndex(accounts).selfTransferMatchers;
    for (let i = 0; i < matchers.length; i++) {
      const m = matchers[i];
      if (m.nameRegex && m.nameRegex.test(desc)) return true;
      if (m.orgRegex && m.orgRegex.test(desc)) return true;
      if (m.last4Regex && m.last4Regex.test(desc)) return true;
    }
  }

  // 5. Check custom ownership names if present on explicit P2P/Transfer lines
  const isExplicitP2POrXfer = /\b(?:zelle|venmo|cash\s*app|cashapp|quickpay|p2p|transfer|xfer|tfr)\b/i.test(desc);
  if (isExplicitP2POrXfer && ownership && typeof ownership === 'object') {
    for (const ownerVal of Object.values(ownership)) {
      const o = String(ownerVal || '').toLowerCase().trim();
      if (o && o !== 'joint' && o.length >= 3 && desc.includes(o)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Determines if a transaction is a transfer between checking/savings and an investment/retirement account,
 * or an internal brokerage cash movement (contribution, stock purchase, stock sale/redemption, sweep).
 * Note: True passive income (dividends, interest paid, yield distributions) returns FALSE so it stays under Income.
 */
export function isInvestmentTransferOrTrade(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {},
  options: { includeVanguardInvestments?: boolean } = {}
): boolean {
  if (!tx) return false;
  const desc = (tx.description || tx.name || '').toLowerCase();
  const rawCat = (tx.category || '').toLowerCase();
  const amt = Number(tx.amount) || 0;
  const isOnInvestmentAcc = isTransactionOnInvestmentAccount(tx, accounts, classifications);

  // 1. Check if this is a positive dividend / interest / yield distribution (NOT a transfer!)
  const isReinvestmentOutflow =
    amt < 0 || /\b(?:reinvest|re-invest|reinvestment|div\s*reinv|buy|bought|purchase)\b/i.test(desc);
  const isPassiveYieldInflow =
    amt > 0 &&
    !isReinvestmentOutflow &&
    (/\b(?:dividend|interest\s+paid|interest\s+earned|interest\s+credit|interest\s+payment|yield\s+distribution|capital\s+gain\s+dist|cash\s+div)\b/i.test(
      desc
    ) ||
      rawCat === 'dividend' ||
      rawCat === 'dividends' ||
      rawCat === 'interest');

  if (isPassiveYieldInflow) {
    return false;
  }

  // 2. Any non-yield transaction occurring directly inside an Investment or Retirement account
  // (e.g., ACH deposit, contribution, stock buy, stock sell, sweep, withdrawal) is an investment transfer/trade
  if (isOnInvestmentAcc) {
    return true;
  }

  // 3. Category explicitly indicates investment/brokerage/securities
  if (
    rawCat === 'investment' ||
    rawCat === 'investments' ||
    rawCat === 'brokerage' ||
    rawCat === 'securities' ||
    rawCat === 'retirement'
  ) {
    return true;
  }

  // 4. Checking / Savings transactions moving money to or from investment brokerages, retirement accounts, or crypto
  if (!options?.includeVanguardInvestments && /\bvanguard\b/i.test(desc)) {
    return true;
  }

  for (let i = 0; i < INVESTMENT_TRANSFER_PATTERNS.length; i++) {
    if (INVESTMENT_TRANSFER_PATTERNS[i].test(desc)) return true;
  }

  // 5. Dynamic check against user's connected investment/retirement account names
  if (accounts && accounts.length > 0) {
    const invAccounts = getAccountLookupIndex(accounts, classifications).investmentAccounts;
    for (let i = 0; i < invAccounts.length; i++) {
      const invName = invAccounts[i].nameLower;
      if (invName && invName.length >= 4 && desc.includes(invName)) {
        return true;
      }
    }
  }

  return false;
}

const REAL_ESTATE_CAPITAL_PATTERNS = [
  /\bescrow\b/i,
  /\btitle\s+(?:co|company|ins(?:urance)?|agency|services?|group|corp|guaranty|guarantee|abstract|settlement)\b/i,
  /\b(?:fidelity\s+national|first\s+american|chicago|old\s+republic|stewart|ticor|lawyers|commonwealth\s+land|wfg\s+national|north\s+american|amtrust|security|orange\s+coast|westcor|doma|states|american\s+guaranty)\s+title\b/i,
  /\b(?:home|house|property|real\s+estate)\s+(?:purchase|closing|down\s*payment|settlement)\b/i,
  /\b(?:down\s*payment|earnest\s+money|closing\s+(?:funds|costs?|wire|disbursement)|settlement\s+(?:funds|wire|agent|services?))\b/i,
];

const NON_CAPITAL_SPEND_EXEMPT_PATTERNS =
  /\b(?:irs|internal\s+revenue|ftb|franchise\s+tax|property\s+tax|county\s+tax|state\s+tax|federal\s+tax|estimated\s+tax|tax\s+payment|tax\s+collector|charity|zakat|sadaqah|donation|masjid|mosque|islamic\s+relief|nonprofit|non-profit|monthly\s+mortgage|mortgage\s+payment|mortgage\s+pmt|rentpayment)\b/i;

/**
 * Determines if a depository outflow is a capital real-estate / home purchase, escrow/title closing,
 * or large capital wire/cashier's check (balance-sheet asset conversion, NOT consumer monthly spending).
 */
export function isRealEstatePurchaseOrEscrowTransfer(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): boolean {
  if (!tx) return false;
  if (isTransactionOnCreditCardAccount(tx, accounts, classifications)) {
    return false;
  }

  const desc = (tx.description || tx.name || '').toLowerCase();
  if (NON_CAPITAL_SPEND_EXEMPT_PATTERNS.test(desc)) {
    return false;
  }

  // 1. Explicit real-estate closing, escrow, title company, down payment, or earnest money
  for (let i = 0; i < REAL_ESTATE_CAPITAL_PATTERNS.length; i++) {
    if (REAL_ESTATE_CAPITAL_PATTERNS[i].test(desc)) {
      return true;
    }
  }

  const amt = Number(tx.amount);
  const absAmt = Number.isFinite(amt) ? Math.abs(amt) : 0;
  const isOutflow = Number.isFinite(amt) && amt < 0;

  // 2. Large outgoing capital wires / cashier's checks / official checks ($25k+)
  if (
    isOutflow &&
    absAmt >= 25000 &&
    /\b(?:wire|fedwire|wire\s+out|wire\s+transfer|wire\s+debit|outgoing\s+wire|domestic\s+wire|international\s+wire|cashier'?s?\s+check|official\s+check|bank\s+check|certified\s+check|closing|settlement|title|escrow|realtor|realty)\b/i.test(
      desc
    )
  ) {
    return true;
  }

  // 3. Large depository outflow >= $50k with closing/property/settlement/real-estate context (without dropping ordinary tuition/car/medical purchases)
  if (
    isOutflow &&
    absAmt >= 50000 &&
    /\b(?:property|real\s*estate|home|house|condo|duplex|lot|land|deed|mortgage\s*payoff|loan\s*payoff|builder|developer|contractor|renovation|wire|check|cashier|official|escrow|title|closing|settlement)\b/i.test(
      desc
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Determines if a positive transaction (amt > 0) is a genuine merchant purchase refund/return/cashback
 * (which legitimately offsets category spending), as opposed to a credit card bill payment,
 * self-Zelle, account-to-account transfer, investment withdrawal, or salary/dividend inflow.
 */
export function isGenuineMerchantRefund(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): boolean {
  if (!tx) return false;
  const amt = Number(tx.amount);
  if (isNaN(amt) || amt <= 0) return false;

  if (tx._isInternalTransfer) return false;
  if (isCreditCardPaymentTransaction(tx, accounts, classifications)) return false;
  if (isSelfTransferOrSelfZelle(tx, accounts)) return false;
  if (isInvestmentTransferOrTrade(tx, accounts, classifications)) return false;
  if (isTransferTransaction(tx, accounts, classifications)) return false;
  if (isTrueIncomeTransaction(tx, accounts, classifications)) return false;

  const desc = (tx.description || tx.name || '').toLowerCase();

  // Exclude P2P inflows unless explicitly labeled refund/reimbursement
  const isP2P = /\b(?:zelle|venmo|cash\s*app|cashapp|quickpay|p2p)\b/i.test(desc);
  const hasExplicitRefundKeyword =
    /\b(?:refund|reimburse|reimbursement|returned|return|merchandise\s+return|purchase\s+return|cashback|cash\s*back|rebate|statement\s+credit|price\s+adj|reversal|chargeback|dispute\s+credit|promo\s+credit|reward\s+credit|fee\s+waiver|fee\s+refund)\b/i.test(
      desc
    );

  if (hasExplicitRefundKeyword) {
    return true;
  }

  if (isP2P) {
    return false;
  }

  // If on a credit card account and NOT a payment/transfer/bank credit, a positive merchant credit is a refund
  const isOnCreditCard = isTransactionOnCreditCardAccount(tx, accounts, classifications);
  if (isOnCreditCard) {
    const looksLikeBankPayment =
      /\b(?:payment|pmt|pymt|autopay|auto-pay|epay|e-pay|epayment|bill\s*pay|payoff|thank\s*you|received|ach|eft|wire|transfer|xfer|tfr|online|mobile|web|automatic|electronic|checking|savings|bank|draft|check)\b/i.test(
        desc
      );
    if (!looksLikeBankPayment) {
      return true;
    }
  }

  return false;
}

/**
 * Determines if an inflow transaction is true earned/passive income (salary, payroll, dividends, interest, consulting)
 * versus an internal transfer, credit card bill payment, investment transfer/contribution/withdrawal, Zelle transfer, Venmo/CashApp, or refund.
 */
const INCOME_EXCLUDED_PATTERNS = [
  'zelle',
  'quickpay',
  'venmo',
  'cash app',
  'cashapp',
  'paypal transfer',
  'apple cash',
  'internal transfer',
  'online transfer',
  'external transfer',
  'ext transfer',
  'bank to bank',
  'acct xfer',
  'xfer from',
  'xfer to',
  'funds transfer',
  'transfer from',
  'transfer to',
  'tfr from',
  'tfr to',
  'account transfer',
  'mobile deposit transfer',
  'savings transfer',
  'checking transfer',
  'brokerage',
  'vanguard',
  'fidelity',
  'schwab',
  'robinhood',
  'coinbase',
  'e*trade',
  'etrade',
  'webull',
  'wealthfront',
  'betterment',
  'acorns',
  'm1 finance',
  'moneylink',
  'electronic funding',
  'contribution',
  'you sold',
  'securities sold',
  'redemption',
  'sweep',
  'refund',
  'reimburse',
  'reimbursement',
  'returned',
  'return deposit',
  'merchandise return',
  'purchase return',
  'cashback',
  'cash back',
  'rebate',
  'chargeback',
  'reversal',
  'atm deposit',
  'adjustment',
  'automatic payment',
  'autopay',
  'auto-pay',
  'online payment',
  'mobile payment',
  'electronic payment',
  'epayment',
  'e-payment',
  'epay',
  'bill pay',
  'thank you',
  'payment received',
  'credit card',
  'card payment',
  'payoff',
  'loan proceeds',
  'escrow',
];

const INCOME_KEYWORDS = [
  'payroll',
  'salary',
  'direct dep',
  'dir dep',
  'paycheck',
  'employer',
  'stripe',
  'dividend',
  'interest payment',
  'interest paid',
  'interest earned',
  'interest credit',
  'yield',
  'consulting',
  'bonus',
  'wages',
  'compensation',
  'distribution',
  'commission',
  'stipend',
  'fellowship',
  'royalty',
  'rental income',
  'tenant rent',
];

const HARD_TRANSFER_KEYWORDS = [
  'internal transfer',
  'online transfer',
  'external transfer',
  'ext transfer',
  'bank to bank',
  'acct xfer',
  'xfer to',
  'xfer from',
  'transfer from',
  'transfer to',
  'tfr from',
  'tfr to',
  'account transfer',
  'funds transfer',
  'savings transfer',
  'checking transfer',
  'mobile deposit transfer',
  'recurring transfer',
  'auto transfer',
  'automatic transfer',
  'overdraft transfer',
  'sweep transfer',
  'keep the change',
  'round up transfer',
];

const SOFT_TRANSFER_KEYWORDS = [
  'transfer',
  'xfer',
  'payoff',
];

export function isTrueIncomeTransaction(
  tx: { id?: string; transaction_id?: string; amount: number; description?: string; name?: string; category?: string; accountId?: string; accountName?: string; _isInternalTransfer?: boolean },
  accounts: any[] = [],
  classifications: Record<string, string> = {},
  allTransactions?: any[]
): boolean {
  if (!tx || Number(tx.amount) <= 0) return false;
  if (tx._isInternalTransfer) return false;

  if (allTransactions && Array.isArray(allTransactions)) {
    const txId = tx.id || tx.transaction_id;
    if (txId && identifyInternalTransfersAndDuplicates(allTransactions, accounts, classifications).has(String(txId))) {
      return false;
    }
  }

  const desc = (tx.description || tx.name || '').toLowerCase();
  const cat = (tx.category || '').toLowerCase();
  const rawAcc = (tx.accountName || '').toLowerCase();

  // 1. Credit card and loan accounts NEVER receive earned income (positive inflows on credit cards are bill payments or refunds)
  if (isTransactionOnCreditCardAccount(tx, accounts, classifications)) {
    return false;
  }
  if (rawAcc.includes('loan') || rawAcc.includes('mortgage')) {
    return false;
  }

  // 2. Check for true passive yield (dividends, interest paid, yield distributions) BEFORE excluding brokerage names
  // so e.g. "VANGUARD VTI DIVIDEND DIST" or "FIDELITY DIVIDEND RECEIVED" is preserved as passive income
  const isReinvestmentOrBuy =
    /\b(?:reinvest|re-invest|reinvestment|div\s*reinv|buy|bought|purchase)\b/i.test(desc);
  if (
    !isReinvestmentOrBuy &&
    /\b(?:dividend|interest\s+paid|interest\s+earned|interest\s+credit|interest\s+payment|yield\s+distribution|capital\s+gain\s+dist|cash\s+div)\b/i.test(
      desc
    )
  ) {
    return true;
  }

  // 3. Exclude credit card payments, self-Zelles, investment transfers/contributions/sales, and general transfers
  if (
    cat === 'transfers' ||
    cat === 'transfer' ||
    isCreditCardPaymentTransaction(tx, accounts, classifications) ||
    isSelfTransferOrSelfZelle(tx, accounts) ||
    isInvestmentTransferOrTrade(tx, accounts, classifications) ||
    isTransferTransaction(tx as any, accounts, classifications)
  ) {
    return false;
  }

  // 3. Explicitly exclude P2P, internal transfers, deposits from own accounts/brokerages, refunds, and payment credits
  for (let i = 0; i < INCOME_EXCLUDED_PATTERNS.length; i++) {
    if (desc.includes(INCOME_EXCLUDED_PATTERNS[i])) {
      return false;
    }
  }

  // 4. If on an investment/retirement account, only allow true passive yield (dividends, interest, capital gain distributions)
  if (isTransactionOnInvestmentAccount(tx, accounts, classifications)) {
    return /\b(?:dividend|interest\s+paid|interest\s+earned|interest\s+credit|interest\s+payment|yield|capital\s+gain\s+dist|cash\s+div)\b/i.test(
      desc
    );
  }

  // 5. Check positive indicators of earned or passive income
  for (let i = 0; i < INCOME_KEYWORDS.length; i++) {
    if (desc.includes(INCOME_KEYWORDS[i])) return true;
  }

  if (
    cat === 'income' ||
    cat === 'salary' ||
    cat === 'dividends' ||
    cat === 'interest' ||
    cat === 'small business' ||
    cat === 'business income' ||
    desc.includes('small business') ||
    desc.includes('business revenue') ||
    desc.includes('shopify') ||
    desc.includes('stripe')
  ) {
    return true;
  }

  return false;
}

/**
 * Determines if a transaction is an internal transfer, self-Zelle, investment transfer/trade, or credit card payoff
 * (which shouldn't count as real consumer category spending or earned income).
 */
export function isTransferTransaction(
  tx: { id?: string; transaction_id?: string; description?: string; name?: string; category?: string; accountId?: string; accountName?: string; amount?: number; _isInternalTransfer?: boolean },
  accounts: any[] = [],
  classifications: Record<string, string> = {},
  allTransactions?: any[]
): boolean {
  if (!tx) return false;
  if (tx._isInternalTransfer) return true;

  if (allTransactions && Array.isArray(allTransactions)) {
    const txId = tx.id || tx.transaction_id;
    if (txId && identifyInternalTransfersAndDuplicates(allTransactions, accounts, classifications).has(String(txId))) {
      return true;
    }
  }

  const desc = (tx.description || tx.name || '').toLowerCase();
  const cat = (tx.category || '').toLowerCase();

  // 1. Always treat credit card bill payments, self-transfers/self-Zelles, and investment/brokerage transfers as transfers
  // (Regardless of what category string was previously assigned!)
  if (isCreditCardPaymentTransaction(tx, accounts, classifications)) return true;
  if (isSelfTransferOrSelfZelle(tx, accounts)) return true;
  if (isInvestmentTransferOrTrade(tx, accounts, classifications)) return true;

  // Preserve earned income / merchant payouts (e.g., "STRIPE TRANSFER PAYOUT") even if description contains "transfer"
  if (
    (Number(tx.amount) || 0) > 0 &&
    /\b(?:stripe|shopify|square\s+inc|merchant\s+payout|business\s+revenue|small\s+business|payroll|paycheck|direct\s*dep(?:osit)?|salary|wages)\b/i.test(desc)
  ) {
    return false;
  }

  for (let i = 0; i < HARD_TRANSFER_KEYWORDS.length; i++) {
    if (desc.includes(HARD_TRANSFER_KEYWORDS[i])) return true;
  }

  if (
    /\b(?:transfer|xfer|tfr)\s+(?:to|from|between)\s+(?:chk|sav|checking|savings|acct|account|hysa|money\s+market|brokerage|investment)\b/i.test(
      desc
    )
  ) {
    return true;
  }

  // 2. If the transaction has been resolved/assigned to a concrete spending category
  // (e.g., 'Rent', 'Utilities', 'Charity', 'Dining', 'Groceries', etc.), and did NOT match any hard transfer rule above, it is NOT a transfer
  const resolvedCat = resolveTransactionCategory(tx);
  if (
    resolvedCat &&
    resolvedCat !== 'Transfers' &&
    resolvedCat !== 'Needs Review' &&
    (resolvedCat as string) !== 'Income'
  ) {
    return false;
  }

  // 3. Otherwise check general transfer categories or keywords
  if (cat === 'transfers' || cat === 'transfer' || resolvedCat === 'Transfers') {
    return true;
  }

  for (let i = 0; i < SOFT_TRANSFER_KEYWORDS.length; i++) {
    if (desc.includes(SOFT_TRANSFER_KEYWORDS[i])) return true;
  }

  return false;
}

/**
 * Identifies duplicate transaction IDs caused by:
 * 1. Exact duplicate IDs in the array
 * 2. Pending-vs-Posted shadow duplicates (same account, same amount, within 4 days, where one is PENDING and one is POSTED for the same merchant)
 * 3. Multi-sync / fallback-ID duplicates (same account, same date, exact same amount, identical normalized description, with synthetic/fallback IDs)
 */
export function findDuplicateTransactionIds(transactions: any[]): Set<string> {
  if (!transactions || !Array.isArray(transactions) || transactions.length < 2) {
    return new Set<string>();
  }
  const cached = duplicateIdsCache.get(transactions);
  if (cached) return cached;

  const duplicateIds = new Set<string>();
  const seenExactIds = new Map<string, number>();

  const normalizeDescForDedup = (raw: string) =>
    cleanTransactionName(raw || '')
      .toLowerCase()
      .replace(/^pending\s*[-:]?\s*/i, '')
      .replace(/[^a-z0-9]/g, '');

  const isPendingTx = (tx: any) => {
    const st = String(tx.status || '').toUpperCase();
    const d = String(tx.description || tx.name || '').trim();
    return st === 'PENDING' || /^pending\b/i.test(d);
  };

  const isSyntheticOrFallbackId = (id: string) => {
    // Matches sfin_<acc>_<epoch>_<amt> (even when <acc> contains underscores) or tx_<timestamp>_<idx> or import_... or local_...
    return (
      /^sfin_.+_\d{9,13}_-?\d+(?:\.\d+)?$/i.test(id) ||
      /^(?:tx|import|local|dup|temp)_/i.test(id)
    );
  };

  // Pass 1: Exact ID duplicates (if one is POSTED and one is PENDING with same ID, keep POSTED)
  for (let i = 0; i < transactions.length; i++) {
    const tx = transactions[i];
    const id = String(tx?.id || tx?.transaction_id || '');
    if (!id) continue;
    if (seenExactIds.has(id)) {
      duplicateIds.add(`__idx_${i}`);
    } else {
      seenExactIds.set(id, i);
    }
  }

  // Pass 2: Pending-vs-Posted shadow duplicates & Multi-sync fallback duplicates
  // Bucket by amount in cents (checking cents-1, cents, cents+1) to keep matching O(N) with exact equivalence to |amt1-amt2| < 0.005
  const matchedShadowTarget = new Set<number>();
  const amountBuckets = new Map<number, number[]>();

  for (let i = 0; i < transactions.length; i++) {
    if (duplicateIds.has(`__idx_${i}`)) continue;
    const tx = transactions[i];
    const id = String(tx?.id || tx?.transaction_id || '');
    if (!id) continue;
    const amt = Number(tx.amount);
    if (isNaN(amt) || amt === 0) continue;
    const cents = Math.round(amt * 100);
    let bucket = amountBuckets.get(cents);
    if (!bucket) {
      bucket = [];
      amountBuckets.set(cents, bucket);
    }
    bucket.push(i);
  }

  const parsedDateMsCache = new Map<number, number>();
  const normDescCache = new Map<number, string>();
  const getDateMs = (idx: number, rawDate: any): number => {
    const cachedMs = parsedDateMsCache.get(idx);
    if (cachedMs !== undefined) return cachedMs;
    if (!rawDate) {
      parsedDateMsCache.set(idx, NaN);
      return NaN;
    }
    const ms = new Date(String(rawDate).includes('T') ? rawDate : `${rawDate}T12:00:00`).getTime();
    parsedDateMsCache.set(idx, ms);
    return ms;
  };
  const getNormDesc = (idx: number, tx: any): string => {
    const cachedDesc = normDescCache.get(idx);
    if (cachedDesc !== undefined) return cachedDesc;
    const norm = normalizeDescForDedup(tx.description || tx.name || '');
    normDescCache.set(idx, norm);
    return norm;
  };

  for (let i = 0; i < transactions.length; i++) {
    if (duplicateIds.has(`__idx_${i}`)) continue;
    const tx1 = transactions[i];
    const id1 = String(tx1?.id || tx1?.transaction_id || '');
    if (!id1 || duplicateIds.has(id1)) continue;

    const amt1 = Number(tx1.amount);
    if (isNaN(amt1) || amt1 === 0) continue;

    const cents1 = Math.round(amt1 * 100);
    const candidateIndices: number[] = [];
    for (let dc = -1; dc <= 1; dc++) {
      const bucket = amountBuckets.get(cents1 + dc);
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) {
        const j = bucket[k];
        if (j > i) candidateIndices.push(j);
      }
    }
    if (candidateIndices.length === 0) continue;
    if (candidateIndices.length > 1) candidateIndices.sort((a, b) => a - b);

    const accId1 = String(tx1.accountId || '').trim().toLowerCase();
    const accName1 = String(tx1.accountName || '').trim().toLowerCase();
    const pend1 = isPendingTx(tx1);
    const norm1 = getNormDesc(i, tx1);
    const ms1 = getDateMs(i, tx1.date);

    for (let cIdx = 0; cIdx < candidateIndices.length; cIdx++) {
      const j = candidateIndices[cIdx];
      if (duplicateIds.has(`__idx_${j}`)) continue;
      const tx2 = transactions[j];
      const id2 = String(tx2?.id || tx2?.transaction_id || '');
      if (!id2 || duplicateIds.has(id2)) continue;

      const amt2 = Number(tx2.amount);
      if (isNaN(amt2) || Math.abs(amt1 - amt2) >= 0.005) continue;

      // Must belong to the same account (only fall back to name match when an accountId is missing)
      const accId2 = String(tx2.accountId || '').trim().toLowerCase();
      const accName2 = String(tx2.accountName || '').trim().toLowerCase();
      const sameAccount =
        accId1 && accId2
          ? accId1 === accId2
          : Boolean(accName1 && accName2 && accName1 === accName2);
      if (!sameAccount) continue;

      const ms2 = getDateMs(j, tx2.date);
      let diffDays = 999;
      if (!isNaN(ms1) && !isNaN(ms2)) {
        diffDays = Math.abs(ms1 - ms2) / (1000 * 60 * 60 * 24);
      }

      const pend2 = isPendingTx(tx2);
      const norm2 = getNormDesc(j, tx2);
      const sameMerchant =
        norm1.length >= 3 &&
        norm2.length >= 3 &&
        (norm1 === norm2 || norm1.includes(norm2) || norm2.includes(norm1));

      if (!sameMerchant) continue;

      // Case A: Pending vs Posted shadow within 4 days on the same account
      if (pend1 !== pend2 && diffDays <= 4) {
        const postedIdx = pend1 ? j : i;
        const pendingId = pend1 ? id1 : id2;
        if (!matchedShadowTarget.has(postedIdx)) {
          matchedShadowTarget.add(postedIdx);
          duplicateIds.add(pendingId);
          if (pend1) break;
        }
      }

      // Case B: Exact same date, same account, same amount, same merchant, and synthetic/fallback or cross-prefix ID
      if (pend1 === pend2 && diffDays === 0) {
        const prefix1 = id1.split('_')[0];
        const prefix2 = id2.split('_')[0];
        if (
          id1 === id2 ||
          isSyntheticOrFallbackId(id1) ||
          isSyntheticOrFallbackId(id2) ||
          prefix1 !== prefix2
        ) {
          duplicateIds.add(id2);
        }
      }
    }
  }

  duplicateIdsCache.set(transactions, duplicateIds);
  return duplicateIds;
}

/**
 * Automatically scans all transactions for matching opposite-sign pairs on close dates (up to 5 days for ACH/Zelle/CC settlement)
 * or with related transaction IDs to identify internal transfers (e.g. transfers between accounts, credit card payments,
 * Zelling oneself or another owned account, brokerage cash moves), PLUS duplicate shadow transactions.
 * Uses 1-to-1 bipartite matching so a single inflow only pairs with its single best matching outflow.
 */
export function identifyInternalTransfersAndDuplicates(
  transactions: any[],
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): Set<string> {
  if (!transactions || !Array.isArray(transactions) || transactions.length === 0) {
    return new Set<string>();
  }

  const cached = getCachedInternalTransfers(transactions, accounts, classifications);
  if (cached) return cached;

  const excludedIds = new Set<string>();
  const dupIds = findDuplicateTransactionIds(transactions);
  dupIds.forEach((id) => excludedIds.add(id));

  const rawTxs = transactions.filter((tx, idx) => {
    const id = String(tx?.id || tx?.transaction_id || '');
    return id && !dupIds.has(id) && !dupIds.has(`__idx_${idx}`);
  });

  const getBaseId = (id: string) => {
    if (!id) return '';
    return String(id).replace(/_(?:checking|savings|investment|credit|depository|brokerage|local|import|cc|out|in|debit|credit)$/i, '');
  };

  // Strong indicators that a transaction is an external retail consumer merchant (never an internal transfer unless explicitly P2P/payment)
  const consumerMerchants = [
    'starbucks', 'whole foods', 'trader joe', 'netflix', 'amazon', 'target', 'walmart', 'costco',
    'mcdonald', 'uber', 'lyft', 'chevron', 'shell', 'con edison', 'verizon', 'comcast', 'spotify',
    'itunes', 'apple.com/bill', 'apple store', 'hulu', 'sweetgreen', 'chipotle', 'doordash', 'grubhub',
    'instacart', 'safeway', 'kroger', 'publix', 'walgreens', 'cvs', 'home depot', 'lowes', 'ikea',
    'nordstrom', 'zara', 'nike', 'equinox', 'amc', 'delta air', 'united air', 'marriott', 'hilton', 'airbnb'
  ];

  // Positive transfer / P2P / credit card / investment descriptors
  const transferIndicators = [
    'transfer', 'tfr', 'xfer', 'payoff', 'payment', 'pmt', 'pymt', 'autopay', 'auto-pay', 'epay', 'epayment',
    'bill pay', 'billpay', 'thank you', 'payout', 'brokerage', 'fidelity', 'vanguard', 'schwab', 'robinhood',
    'coinbase', 'etrade', 'e*trade', 'webull', 'wealthfront', 'betterment', 'acorns', 'm1 finance', 'sofi',
    'moneylink', 'investment', 'contribution', 'electronic funding', 'deposit', 'withdrawal', 'ira', 'roth',
    '401k', '401(k)', 'internal', 'zelle', 'venmo', 'quickpay', 'cash app', 'cashapp', 'p2p', 'ach', 'wire',
    'eft', 'checking', 'savings', 'hysa', 'credit card', 'credit crd', 'cardmember', 'applecard', 'amex',
    'chase', 'citi', 'discover', 'capital one', 'ally', 'bofa', 'wells fargo'
  ];

  const isVerifiedPayrollInflow = (desc: string) =>
    /\b(?:payroll|salary|paycheck|direct\s+dep(?:osit)?|dir\s+dep|tech\s+corp|employer|dividend|interest\s+paid|interest\s+earned|interest\s+credit|interest\s+payment|yield\s+distribution|capital\s+gain\s+dist)\b/i.test(
      desc
    );

  // First, mark any single-leg transaction that is unambiguously an internal transfer, credit card payment, self-Zelle, or investment transfer
  for (const tx of rawTxs) {
    const id = String(tx.id || tx.transaction_id || '');
    if (!id) continue;
    if (
      tx._isInternalTransfer ||
      isCreditCardPaymentTransaction(tx, accounts, classifications) ||
      isSelfTransferOrSelfZelle(tx, accounts) ||
      isInvestmentTransferOrTrade(tx, accounts, classifications)
    ) {
      excludedIds.add(id);
    }
  }

  // Build candidate opposite-sign pairs and score them so 1-to-1 matching pairs the closest/most specific legs
  interface CandidatePair {
    id1: string;
    id2: string;
    score: number;
    diffDays: number;
  }
  const candidates: CandidatePair[] = [];

  // Pre-compute lightweight per-transaction metadata and bucket positive transactions by abs(amount) in cents
  // to evaluate opposite-sign same-amount pairs in O(N) instead of O(N^2)
  interface PreparedTx {
    tx: any;
    id: string;
    amount: number;
    cents: number;
    desc: string;
    cat: string;
    accId: string;
    accName: string;
    hasTransferKw: boolean;
    dateMs: number;
    baseId: string;
  }

  const posBuckets = new Map<number, PreparedTx[]>();
  const negItems: PreparedTx[] = [];

  for (let i = 0; i < rawTxs.length; i++) {
    const tx = rawTxs[i];
    const id = String(tx.id || tx.transaction_id || '');
    if (!id) continue;
    const amount = Number(tx.amount);
    if (isNaN(amount) || amount === 0) continue;

    const desc = (tx.description || tx.name || '').toLowerCase();
    const hasTransferKw = transferIndicators.some((k) => desc.includes(k));
    const isConsumer = !hasTransferKw && consumerMerchants.some((m) => desc.includes(m));
    if (isConsumer) continue;

    // Never pair a verified employer paycheck inflow with a random same-amount expense
    if (amount > 0 && isVerifiedPayrollInflow(desc)) continue;

    const dateMs = tx.date
      ? new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`).getTime()
      : NaN;

    const prepared: PreparedTx = {
      tx,
      id,
      amount,
      cents: Math.round(Math.abs(amount) * 100),
      desc,
      cat: (tx.category || '').toLowerCase(),
      accId: String(tx.accountId || '').trim().toLowerCase(),
      accName: String(tx.accountName || '').trim().toLowerCase(),
      hasTransferKw,
      dateMs,
      baseId: getBaseId(id),
    };

    if (amount > 0) {
      let bucket = posBuckets.get(prepared.cents);
      if (!bucket) {
        bucket = [];
        posBuckets.set(prepared.cents, bucket);
      }
      bucket.push(prepared);
    } else {
      negItems.push(prepared);
    }
  }

  for (let nIdx = 0; nIdx < negItems.length; nIdx++) {
    const p1 = negItems[nIdx];

    for (let dc = -1; dc <= 1; dc++) {
      const bucket = posBuckets.get(p1.cents + dc);
      if (!bucket) continue;

      for (let pIdx = 0; pIdx < bucket.length; pIdx++) {
        const p2 = bucket[pIdx];

        // 1. Must be opposite signs of the exact same absolute amount
        if (Math.abs(Math.abs(p1.amount) - Math.abs(p2.amount)) >= 0.005) continue;

        // 2. Date proximity (up to 5 days for ACH/bank/credit-card/brokerage settlement)
        let diffDays = 999;
        if (!isNaN(p1.dateMs) && !isNaN(p2.dateMs)) {
          diffDays = Math.abs(p1.dateMs - p2.dateMs) / (1000 * 60 * 60 * 24);
        }
        const isCloseDate = diffDays <= 5;

        // 3. Compare Transaction IDs
        const hasRelatedIds =
          Boolean(p1.baseId && p2.baseId) &&
          (p1.baseId === p2.baseId || p1.id.includes(p2.id) || p2.id.includes(p1.id));

        // 4. Account relationship (only fall back to accountName when an accountId is missing)
        const isDifferentAccounts =
          p1.accId && p2.accId
            ? p1.accId !== p2.accId
            : Boolean(p1.accName && p2.accName && p1.accName !== p2.accName);

        // 5. Category and keyword indicators
        const hasTransferCategory =
          p1.cat.includes('transfer') ||
          p2.cat.includes('transfer') ||
          p1.cat.includes('payment') ||
          p2.cat.includes('payment');
        const hasTransferKeywords = p1.hasTransferKw || p2.hasTransferKw;
        const bothHaveSelfOrTransferSignals =
          (p1.hasTransferKw && p2.hasTransferKw) ||
          isSelfTransferOrSelfZelle(p1.tx, accounts) ||
          isSelfTransferOrSelfZelle(p2.tx, accounts) ||
          isCreditCardPaymentTransaction(p1.tx, accounts, classifications) ||
          isCreditCardPaymentTransaction(p2.tx, accounts, classifications) ||
          isInvestmentTransferOrTrade(p1.tx, accounts, classifications) ||
          isInvestmentTransferOrTrade(p2.tx, accounts, classifications);

        if (
          hasRelatedIds ||
          (isCloseDate && (hasTransferCategory || hasTransferKeywords || bothHaveSelfOrTransferSignals))
        ) {
          let score = 100 - Math.min(diffDays, 10) * 5;
          if (hasRelatedIds) score += 100;
          if (isDifferentAccounts) score += 40;
          if (bothHaveSelfOrTransferSignals) score += 50;
          if (hasTransferCategory) score += 20;
          candidates.push({ id1: p1.id, id2: p2.id, score, diffDays });
        }
      }
    }
  }

  // Sort candidates by highest score first (closest date, explicit self/transfer signals, different accounts)
  candidates.sort((a, b) => b.score - a.score || a.diffDays - b.diffDays);

  const pairedIds = new Set<string>();
  for (const c of candidates) {
    if (pairedIds.has(c.id1) || pairedIds.has(c.id2)) continue;
    pairedIds.add(c.id1);
    pairedIds.add(c.id2);
    excludedIds.add(c.id1);
    excludedIds.add(c.id2);
  }

  setCachedInternalTransfers(transactions, accounts, classifications, excludedIds);
  return excludedIds;
}

/**
 * Deduplicates shadow/duplicate transactions and annotates internal transfer legs with `_isInternalTransfer: true`.
 * Safe to call at the root (`effectiveTransactions`) so every card and chart operates on clean, non-double-counted data.
 */
export function registerSanitizedAlias(
  sanitizedTransactions: any[],
  aliasAccounts: any[] = [],
  classifications: Record<string, string> = {}
): void {
  if (!sanitizedTransactions || !Array.isArray(sanitizedTransactions) || sanitizedTransactions.length === 0) return;
  const existing = alreadySanitizedMeta.get(sanitizedTransactions);
  if (!existing) return;
  const alreadyPresent = existing.some(
    (entry) =>
      isSameAccountsRef(entry.accounts, aliasAccounts) &&
      isSameRecordRef(entry.classifications, classifications)
  );
  if (!alreadyPresent) {
    existing.push({ accounts: aliasAccounts, classifications });
  }
}

export function deduplicateAndSanitizeTransactions(
  transactions: any[],
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): any[] {
  if (!transactions || !Array.isArray(transactions) || transactions.length === 0) {
    return [];
  }

  // Fast O(1) short-circuit if this exact array is already a sanitized output
  const selfMetaList = alreadySanitizedMeta.get(transactions);
  if (
    selfMetaList &&
    ((accounts.length === 0 && Object.keys(classifications).length === 0) ||
      selfMetaList.some(
        (meta) =>
          isSameAccountsRef(meta.accounts, accounts) &&
          isSameRecordRef(meta.classifications, classifications)
      ))
  ) {
    return transactions;
  }

  const cachedEntries = sanitizedTransactionsCache.get(transactions);
  if (cachedEntries) {
    const hit = cachedEntries.find(
      (entry) =>
        isSameAccountsRef(entry.accounts, accounts) &&
        isSameRecordRef(entry.classifications, classifications)
    );
    if (hit) return hit.result;
  }

  const dupIds = findDuplicateTransactionIds(transactions);
  const deduped = transactions.filter((tx, idx) => {
    if (!tx) return false;
    const id = String(tx.id || tx.transaction_id || '');
    if (dupIds.has(`__idx_${idx}`)) return false;
    if (id && dupIds.has(id)) return false;
    return true;
  });

  const internalTransferIds = identifyInternalTransfersAndDuplicates(deduped, accounts, classifications);

  const sanitized = deduped.map((tx) => {
    const id = String(tx.id || tx.transaction_id || '');
    const isInternal =
      Boolean(id && internalTransferIds.has(id)) ||
      isCreditCardPaymentTransaction(tx, accounts, classifications) ||
      isSelfTransferOrSelfZelle(tx, accounts) ||
      isInvestmentTransferOrTrade(tx, accounts, classifications);

    if (isInternal) {
      const rawCat = String(tx.category || '').trim().toLowerCase();
      const shouldSetTransferCat =
        !rawCat || rawCat === 'needs review' || rawCat === 'uncategorized' || rawCat === 'unsure' || rawCat === 'other';
      return {
        ...tx,
        _isInternalTransfer: true,
        ...(shouldSetTransferCat ? { category: 'Transfers' } : {}),
      };
    }
    return tx;
  });

  // Pre-seed caches for the sanitized array reference so downstream calls are O(1)
  setCachedInternalTransfers(sanitized, accounts, classifications, internalTransferIds);
  duplicateIdsCache.set(sanitized, new Set<string>());
  alreadySanitizedMeta.set(sanitized, [{ accounts, classifications }]);

  if (cachedEntries) {
    cachedEntries.push({ accounts, classifications, result: sanitized });
  } else {
    sanitizedTransactionsCache.set(transactions, [{ accounts, classifications, result: sanitized }]);
  }

  return sanitized;
}

/**
 * Filters out transactions belonging to hidden accounts AFTER full-account sanitization has already run,
 * preserving cross-account (visible <-> hidden) internal transfer pairing and pre-seeding all WeakMap caches
 * on the resulting array reference so downstream cards get O(1) cache hits.
 */
export function filterVisibleSanitizedTransactions(
  sanitizedTransactions: any[],
  allAccounts: any[] = [],
  visibleAccounts: any[] = [],
  visibility: Record<string, boolean> = {},
  classifications: Record<string, string> = {}
): any[] {
  if (!sanitizedTransactions || !Array.isArray(sanitizedTransactions) || sanitizedTransactions.length === 0) {
    return [];
  }

  const hasHidden = Object.values(visibility || {}).some(Boolean);
  if (!hasHidden) {
    registerSanitizedAlias(sanitizedTransactions, visibleAccounts, classifications);
    registerSanitizedAlias(sanitizedTransactions, allAccounts, classifications);
    return sanitizedTransactions;
  }

  const cachedEntries = visibleSanitizedCache.get(sanitizedTransactions);
  if (cachedEntries) {
    const hit = cachedEntries.find(
      (entry) =>
        isSameAccountsRef(entry.allAccounts, allAccounts) &&
        isSameAccountsRef(entry.visibleAccounts, visibleAccounts) &&
        isSameRecordRef(entry.visibility, visibility) &&
        isSameRecordRef(entry.classifications, classifications)
    );
    if (hit) return hit.result;
  }

  const hiddenAccounts = allAccounts.filter((a: any) => a?.id && visibility[a.id]);
  const hiddenIdSet = new Set<string>();
  const hiddenNameLowerSet = new Set<string>();
  for (const [k, v] of Object.entries(visibility || {})) {
    if (v) hiddenIdSet.add(String(k));
  }
  for (let i = 0; i < hiddenAccounts.length; i++) {
    const acc = hiddenAccounts[i];
    if (acc?.id) hiddenIdSet.add(String(acc.id));
    if (acc?.name) hiddenNameLowerSet.add(String(acc.name).trim().toLowerCase());
  }

  const filtered = sanitizedTransactions.filter((tx: any) => {
    if (!tx) return false;
    if (tx.accountId && hiddenIdSet.has(String(tx.accountId))) return false;
    if (tx.accountName && hiddenNameLowerSet.has(String(tx.accountName).trim().toLowerCase())) return false;
    if (hiddenAccounts.length > 0 && hiddenAccounts.some((acc: any) => isTransactionMatchForAccount(tx, acc))) {
      return false;
    }
    return true;
  });

  // Preserve the exact internal transfer ID set computed across ALL accounts so visible <-> hidden transfer legs stay excluded
  const existingInternalIds =
    getCachedInternalTransfers(sanitizedTransactions, allAccounts, classifications) ||
    identifyInternalTransfersAndDuplicates(sanitizedTransactions, allAccounts, classifications);

  setCachedInternalTransfers(filtered, visibleAccounts, classifications, existingInternalIds);
  setCachedInternalTransfers(filtered, allAccounts, classifications, existingInternalIds);
  duplicateIdsCache.set(filtered, new Set<string>());
  alreadySanitizedMeta.set(filtered, [
    { accounts: visibleAccounts, classifications },
    { accounts: allAccounts, classifications },
  ]);

  // Also cache filtered -> filtered as an identity hit when downstream cards call filterVisibleSanitizedTransactions again
  visibleSanitizedCache.set(filtered, [
    { allAccounts: visibleAccounts, visibleAccounts, visibility, classifications, result: filtered },
    { allAccounts, visibleAccounts, visibility, classifications, result: filtered },
  ]);

  if (cachedEntries) {
    cachedEntries.push({ allAccounts, visibleAccounts, visibility, classifications, result: filtered });
  } else {
    visibleSanitizedCache.set(sanitizedTransactions, [
      { allAccounts, visibleAccounts, visibility, classifications, result: filtered },
    ]);
  }

  return filtered;
}

/**
 * Builds an O(1) lookup Map<accountId, Transaction[]> in a single pass, cached per (transactions, accounts) pair.
 */
export function buildTransactionsByAccountMap(
  transactions: any[] = [],
  accounts: any[] = []
): Map<string, any[]> {
  const empty = new Map<string, any[]>();
  if (!transactions || transactions.length === 0 || !accounts || accounts.length === 0) {
    return empty;
  }

  const cachedEntries = transactionsByAccountCache.get(transactions);
  if (cachedEntries) {
    const hit = cachedEntries.find((entry) => isSameAccountsRef(entry.accounts, accounts));
    if (hit) return hit.result;
  }

  const map = new Map<string, any[]>();
  const byId = new Map<string, string>();
  const byNameLower = new Map<string, string>();

  for (let i = 0; i < accounts.length; i++) {
    const acc = accounts[i];
    if (!acc?.id) continue;
    const id = String(acc.id);
    map.set(id, []);
    byId.set(id, id);
    const nameLower = String(acc.name || '').trim().toLowerCase();
    if (nameLower && !byNameLower.has(nameLower)) {
      byNameLower.set(nameLower, id);
    }
  }

  for (let t = 0; t < transactions.length; t++) {
    const tx = transactions[t];
    if (!tx) continue;
    const txAccId = tx.accountId ? String(tx.accountId).trim() : '';
    let matchedId = txAccId ? byId.get(txAccId) : undefined;
    if (!matchedId && tx.accountName) {
      matchedId = byNameLower.get(String(tx.accountName).trim().toLowerCase());
    }
    if (matchedId) {
      map.get(matchedId)!.push(tx);
    } else {
      for (let i = 0; i < accounts.length; i++) {
        const acc = accounts[i];
        if (acc?.id && isTransactionMatchForAccount(tx, acc)) {
          map.get(String(acc.id))!.push(tx);
        }
      }
    }
  }

  if (cachedEntries) {
    cachedEntries.push({ accounts, result: map });
  } else {
    transactionsByAccountCache.set(transactions, [{ accounts, result: map }]);
  }

  return map;
}

/**
 * Computes net spending outflow across a list of transactions, subtracting only genuine merchant refunds
 * and strictly excluding internal transfers, self-Zelles, credit card bill payments, and investment transfers.
 */
export function computeNetSpendOutflow(
  transactions: any[] = [],
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): number {
  if (!transactions || transactions.length === 0) return 0;

  const cachedEntries = netSpendOutflowCache.get(transactions);
  if (cachedEntries) {
    const hit = cachedEntries.find(
      (entry) =>
        entry.version === transactionCategoryCacheVersion &&
        isSameAccountsRef(entry.accounts, accounts) &&
        isSameRecordRef(entry.classifications, classifications)
    );
    if (hit) return hit.result;
  }

  const cleanTxs = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
  const internalTransferIds = identifyInternalTransfersAndDuplicates(cleanTxs, accounts, classifications);

  const result = cleanTxs
    .filter((t) => {
      const txId = t.id || t.transaction_id;
      if (txId && internalTransferIds.has(String(txId))) return false;
      if (!isEligibleSpendTransaction(t, accounts, classifications, {}, cleanTxs)) return false;
      if (resolveTransactionCategory(t) === 'Transfers') return false;
      return true;
    })
    .reduce((sum, t) => {
      const amt = Number(t.amount) || 0;
      if (amt < 0) return sum + Math.abs(amt);
      if (isGenuineMerchantRefund(t, accounts, classifications)) {
        return sum - amt;
      }
      return sum;
    }, 0);

  if (cachedEntries) {
    cachedEntries.push({
      accounts,
      classifications,
      version: transactionCategoryCacheVersion,
      result,
    });
  } else {
    netSpendOutflowCache.set(transactions, [
      { accounts, classifications, version: transactionCategoryCacheVersion, result },
    ]);
  }

  return result;
}

export function calculateCategorySpending(
  transactions: any[],
  timeframe: 'current_month' | '3M' | '6M' | '9M' | '1Y' | 'YTD' | 'all' = 'current_month',
  hiddenAccountsMap: Record<string, boolean> = {},
  accounts: any[] = [],
  classifications: Record<string, string> = {}
) {
  const txList = transactions || [];
  const cachedEntries = categorySpendingCache.get(txList);
  if (cachedEntries) {
    const hit = cachedEntries.find(
      (entry) =>
        entry.version === transactionCategoryCacheVersion &&
        entry.timeframe === timeframe &&
        isSameRecordRef(entry.hiddenAccountsMap, hiddenAccountsMap) &&
        isSameAccountsRef(entry.accounts, accounts) &&
        isSameRecordRef(entry.classifications, classifications)
    );
    if (hit) return hit.result;
  }

  // Deduplicate shadow/duplicate rows and identify all internal transfers (paired & single-leg)
  const sanitizedTxs = deduplicateAndSanitizeTransactions(txList, accounts, classifications);
  const internalTransferIds = identifyInternalTransfersAndDuplicates(sanitizedTxs, accounts, classifications);

  // Step 1: Filter to eligible spend transactions (100% parity with MonthlyTransactionsCard & MonthlyExpenseTaggingModal)
  const eligibleCandidates = sanitizedTxs.filter((tx) => {
    const txId = tx.id || tx.transaction_id;

    // 1. Exclude hidden accounts
    if (tx.accountId && hiddenAccountsMap[tx.accountId]) return false;

    // 2. Exclude smart-detected internal transfer pairs and single-leg internal transfers
    if (tx._isInternalTransfer || (txId && internalTransferIds.has(String(txId)))) return false;

    // 3. Must pass isEligibleSpendTransaction
    if (!isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitizedTxs)) return false;

    // 4. Exclude items explicitly categorized as 'Transfers' (e.g. non-expense P2P transfers)
    const resolvedCat = resolveTransactionCategory(tx);
    if (resolvedCat === 'Transfers') return false;

    return true;
  });

  // Exclude BOTH legs of any remaining opposite-sign transfer pairs
  const toExclude = new Set<string>();
  for (let i = 0; i < eligibleCandidates.length; i++) {
    const tx1 = eligibleCandidates[i];
    const id1 = tx1.id || tx1.transaction_id;
    if (!id1 || toExclude.has(id1)) continue;
    const isTx1Transfer = isTransferTransaction(tx1, accounts, classifications) || tx1.category === 'Transfers';
    if (!isTx1Transfer) continue;

    for (let j = i + 1; j < eligibleCandidates.length; j++) {
      const tx2 = eligibleCandidates[j];
      const id2 = tx2.id || tx2.transaction_id;
      if (!id2 || toExclude.has(id2)) continue;
      const isTx2Transfer = isTransferTransaction(tx2, accounts, classifications) || tx2.category === 'Transfers';
      if (!isTx2Transfer) continue;

      const sameAmount = Math.abs(Math.abs(Number(tx1.amount)) - Math.abs(Number(tx2.amount))) < 0.005;
      const oppositeSigns = Number(tx1.amount) * Number(tx2.amount) < 0;

      if (sameAmount && oppositeSigns) {
        toExclude.add(id1);
        toExclude.add(id2);
        break;
      }
    }
  }

  const cleanEligible = eligibleCandidates.filter((tx) => {
    const txId = tx.id || tx.transaction_id;
    return !txId || !toExclude.has(txId);
  });

  const now = new Date();
  let targetMonth = now.getMonth();
  let targetYear = now.getFullYear();

  // Dynamically target the latest active month among eligible negative spend transactions
  if (timeframe === 'current_month') {
    const hasCurrentMonthData = cleanEligible.some((tx) => {
      if (!tx.date || Number(tx.amount) >= 0) return false;
      const d = new Date(tx.date.includes('T') ? tx.date : `${tx.date}T12:00:00`);
      return !isNaN(d.getTime()) && d.getMonth() === targetMonth && d.getFullYear() === targetYear;
    });

    if (!hasCurrentMonthData) {
      const sortedNegative = cleanEligible
        .filter((tx) => tx.date && Number(tx.amount) < 0)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      for (const tx of sortedNegative) {
        const d = new Date(tx.date.includes('T') ? tx.date : `${tx.date}T12:00:00`);
        if (!isNaN(d.getTime())) {
          targetMonth = d.getMonth();
          targetYear = d.getFullYear();
          break;
        }
      }
    }
  }

  const endOfTargetMonth = new Date(targetYear, targetMonth + 1, 0, 23, 59, 59, 999);

  const filtered = cleanEligible.filter((tx) => {
    if (!tx.date) return true;
    const txDate = new Date(tx.date.includes('T') ? tx.date : `${tx.date}T12:00:00`);
    if (isNaN(txDate.getTime())) return true;

    if (timeframe === 'current_month') {
      return txDate.getMonth() === targetMonth && txDate.getFullYear() === targetYear;
    } else if (timeframe === '3M') {
      const threeMonthsStart = new Date(targetYear, targetMonth - 2, 1);
      return txDate >= threeMonthsStart && txDate <= endOfTargetMonth;
    } else if (timeframe === '6M') {
      const sixMonthsStart = new Date(targetYear, targetMonth - 5, 1);
      return txDate >= sixMonthsStart && txDate <= endOfTargetMonth;
    } else if (timeframe === '9M') {
      const nineMonthsStart = new Date(targetYear, targetMonth - 8, 1);
      return txDate >= nineMonthsStart && txDate <= endOfTargetMonth;
    } else if (timeframe === '1Y') {
      const oneYearStart = new Date(targetYear, targetMonth - 11, 1);
      return txDate >= oneYearStart && txDate <= endOfTargetMonth;
    } else if (timeframe === 'YTD') {
      return txDate.getFullYear() === targetYear && txDate <= endOfTargetMonth;
    }

    return true;
  });

  // Group by category, supporting negative values for expenses and positive values ONLY for genuine merchant refunds
  const grouped: Record<string, number> = {};
  for (const tx of filtered) {
    const resolvedCat = resolveTransactionCategory(tx);
    const assignedCat = (resolvedCat === 'Needs Review' || isUnsureTransaction(tx)) ? 'Needs Review' : resolvedCat;
    const amt = Number(tx.amount);
    if (isNaN(amt)) continue;

    if (amt < 0) {
      // Regular expense: add absolute amount to category total
      grouped[assignedCat] = (grouped[assignedCat] || 0) + Math.abs(amt);
    } else if (isGenuineMerchantRefund(tx, accounts, classifications)) {
      // Genuine merchant refund: subtract/deduct the refund amount from this spending category
      grouped[assignedCat] = (grouped[assignedCat] || 0) - amt;
    }
  }

  const result = Object.entries(grouped)
    .map(([name, value]) => ({ name, value }))
    .filter(item => item.value > 0) // Only display positive net spending categories
    .sort((a, b) => b.value - a.value);

  if (cachedEntries) {
    cachedEntries.push({
      timeframe,
      hiddenAccountsMap,
      accounts,
      classifications,
      version: transactionCategoryCacheVersion,
      result,
    });
  } else {
    categorySpendingCache.set(txList, [
      {
        timeframe,
        hiddenAccountsMap,
        accounts,
        classifications,
        version: transactionCategoryCacheVersion,
        result,
      },
    ]);
  }

  return result;
}

/**
 * Computes net category spending strictly within an explicit [startDate, endDate] window,
 * maintaining 100% parity with calculateCategorySpending (dedup, transfer/CC/investment exclusion, refund netting).
 */
export function calculateCategorySpendingInWindow(
  transactions: any[],
  startDate: Date,
  endDate: Date,
  hiddenAccountsMap: Record<string, boolean> = {},
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): Array<{ name: string; value: number }> {
  const txList = transactions || [];
  const sanitizedTxs = deduplicateAndSanitizeTransactions(txList, accounts, classifications);
  const internalTransferIds = identifyInternalTransfersAndDuplicates(sanitizedTxs, accounts, classifications);

  const hiddenAccounts = (accounts || []).filter((a: any) => a?.id && hiddenAccountsMap[a.id]);
  const isTxOnHiddenAccount = (tx: any): boolean => {
    if (tx?.accountId && hiddenAccountsMap[tx.accountId]) return true;
    if (hiddenAccounts.length > 0 && hiddenAccounts.some((acc: any) => isTransactionMatchForAccount(tx, acc))) {
      return true;
    }
    return false;
  };

  const eligibleCandidates = sanitizedTxs.filter((tx) => {
    const txId = tx.id || tx.transaction_id;
    if (isTxOnHiddenAccount(tx)) return false;
    if (tx._isInternalTransfer || (txId && internalTransferIds.has(String(txId)))) return false;
    if (!isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitizedTxs)) return false;
    if (resolveTransactionCategory(tx) === 'Transfers') return false;
    return true;
  });

  const grouped: Record<string, number> = {};
  for (const tx of eligibleCandidates) {
    if (!tx.date) continue;
    const txDate = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
    if (isNaN(txDate.getTime()) || txDate < startDate || txDate > endDate) continue;

    const resolvedCat = resolveTransactionCategory(tx);
    const assignedCat = resolvedCat === 'Needs Review' || isUnsureTransaction(tx) ? 'Needs Review' : resolvedCat;
    const amt = Number(tx.amount);
    if (isNaN(amt)) continue;

    if (amt < 0) {
      grouped[assignedCat] = (grouped[assignedCat] || 0) + Math.abs(amt);
    } else if (isGenuineMerchantRefund(tx, accounts, classifications)) {
      grouped[assignedCat] = (grouped[assignedCat] || 0) - amt;
    }
  }

  return Object.entries(grouped)
    .map(([name, value]) => ({ name, value }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);
}

export interface InvestmentCashflowSummary {
  grossContributions: number;
  grossWithdrawals: number;
  recurringWithdrawals: number;
  excludedNonRecurringWithdrawals: number;
  cashDividendDistributions: number;
  netInvested: number;
  contributionCount: number;
  withdrawalCount: number;
  recurringWithdrawalCount: number;
  activeMonths: Set<string>;
  excludedDividendTxs: ReadonlySet<any>;
}

const PASSIVE_DIVIDEND_DESC_RE =
  /\b(?:dividend|div\s+dist|cash\s+div|interest\s+paid|interest\s+earned|interest\s+credit|interest\s+payment|yield\s+distribution|capital\s+gain\s+dist)\b/i;

const DRIP_REINVEST_DESC_RE =
  /\b(?:reinvest|re-invest|reinvestment|div\s*reinv|drip|buy|bought|purchase)\b/i;

const OUTBOUND_BANK_TRANSFER_DESC_RE =
  /\b(?:transfer\s+to|ach\s+(?:out|debit|withdrawal)|wire\s+out|withdrawal\s+to\s+bank|eft\s+to|moneylink\s+out|to\s+checking|to\s+savings|electronic\s+funds\s+transfer\s+out)\b/i;

const EXPLICIT_RECURRING_WITHDRAWAL_RE =
  /\b(?:systematic\s+(?:withdrawal|dist(?:ribution)?)|auto(?:matic)?\s+(?:withdrawal|dist(?:ribution)?)|recurring\s+(?:withdrawal|dist(?:ribution)?)|scheduled\s+(?:withdrawal|dist(?:ribution)?)|periodic\s+(?:withdrawal|dist(?:ribution)?)|monthly\s+(?:withdrawal|dist(?:ribution)?)|quarterly\s+(?:withdrawal|dist(?:ribution)?)|annuity\s+(?:dist(?:ribution)?|payment|pmt|payout)|pension\s+(?:dist(?:ribution)?|payment|pmt|payout))\b/i;

const BROKERAGE_BRAND_MATCHERS: Array<[RegExp, string]> = [
  [/\bvanguard\b/i, 'vanguard'],
  [/\bfidelity\b(?!\s+national\s+title)/i, 'fidelity'],
  [/\b(?:charles\s+)?schwab\b/i, 'schwab'],
  [/\brobinhood\b/i, 'robinhood'],
  [/\bcoinbase\b/i, 'coinbase'],
  [/\be\*?trade\b/i, 'etrade'],
  [/\bwebull\b/i, 'webull'],
  [/\bmerrill(?:\s+lynch|\s+edge)?\b/i, 'merrill'],
  [/\bmorgan\s+stanley\b/i, 'morgan_stanley'],
  [/\bedward\s+jones\b/i, 'edward_jones'],
  [/\braymond\s+james\b/i, 'raymond_james'],
  [/\b(?:interactive\s+brokers?|ibkr)\b/i, 'ibkr'],
  [/\btd\s+ameritrade\b/i, 'td_ameritrade'],
  [/\bwealthfront\b/i, 'wealthfront'],
  [/\bbetterment\b/i, 'betterment'],
  [/\bacorns\b/i, 'acorns'],
  [/\bstash\s+(?:invest|capital|financial)\b/i, 'stash'],
  [/\bm1\s+finance\b/i, 'm1_finance'],
  [/\bsofi\s+(?:invest|securities|wealth)\b/i, 'sofi'],
  [/\bpublic\.com\b/i, 'public'],
  [/\bfundrise\b/i, 'fundrise'],
  [/\btitan\s+invest/i, 'titan'],
  [/\btreasury\s*direct\b/i, 'treasury_direct'],
  [/\bempower\s+retirement\b/i, 'empower'],
  [/\bguideline\s+401/i, 'guideline'],
  [/\bvoya\s+financial\b/i, 'voya'],
  [/\btiaa-?cref\b/i, 'tiaa'],
];

function extractBrokerageBrandKey(desc: string): string | null {
  if (!desc) return null;
  for (let i = 0; i < BROKERAGE_BRAND_MATCHERS.length; i++) {
    if (BROKERAGE_BRAND_MATCHERS[i][0].test(desc)) {
      return BROKERAGE_BRAND_MATCHERS[i][1];
    }
  }
  return null;
}

/**
 * Computes true household cash flowing from depository (checking/savings) accounts into
 * investment/retirement accounts (Vanguard, Fidelity, Schwab, Robinhood, IRA, 401k, etc.)
 * within [startDate, endDate].
 *
 * Safeguards:
 * - Only counts the depository-side leg so brokerage deposits, stock buys ("YOU BOUGHT"),
 *   core sweeps, and dividend reinvestments (DRIP) are NEVER double-counted.
 * - Detects both named brokerage transfers (via isInvestmentTransferOrTrade) AND unlabeled
 *   generic bank transfers paired with an opposite-sign deposit/withdrawal on a linked
 *   investment/retirement account within ±5 calendar days.
 * - Excludes investment-to-investment capital reallocations (e.g., brokerage liquidation
 *   funding a real-estate / rental property purchase, or brokerage A -> checking -> brokerage B)
 *   and one-off non-recurring withdrawals from `netInvested` drawdown, while preserving
 *   recurring investment withdrawals and dividends swept into checking cash distributions.
 * - Never overlaps with isEligibleSpendTransaction (0% overlap with Expenses).
 */
export function calculateInvestmentCashflow(
  transactions: any[] = [],
  startDate: Date | null,
  endDate: Date | null,
  hiddenAccountsMap: Record<string, boolean> = {},
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): InvestmentCashflowSummary {
  const txList = transactions || [];
  const startMs = startDate ? startDate.getTime() : null;
  const endMs = endDate ? endDate.getTime() : null;

  const cachedEntries = investmentCashflowCache.get(txList);
  if (cachedEntries) {
    const hit = cachedEntries.find(
      (entry) =>
        entry.version === transactionCategoryCacheVersion &&
        entry.startMs === startMs &&
        entry.endMs === endMs &&
        isSameRecordRef(entry.hiddenAccountsMap, hiddenAccountsMap) &&
        isSameAccountsRef(entry.accounts, accounts) &&
        isSameRecordRef(entry.classifications, classifications)
    );
    if (hit) return hit.result;
  }

  const sanitizedTxs = deduplicateAndSanitizeTransactions(txList, accounts, classifications);

  const hiddenAccounts = (accounts || []).filter((a: any) => a?.id && hiddenAccountsMap[a.id]);
  const isTxOnHiddenAccount = (tx: any): boolean => {
    if (tx?.accountId && hiddenAccountsMap[tx.accountId]) return true;
    if (hiddenAccounts.length > 0 && hiddenAccounts.some((acc: any) => isTransactionMatchForAccount(tx, acc))) {
      return true;
    }
    return false;
  };

  const isLoanAccountTx = (tx: any): boolean => {
    const rawAcc = String(tx?.accountName || '').toLowerCase();
    return rawAcc.includes('loan') || rawAcc.includes('mortgage');
  };

  const parseTxTime = (tx: any): number => {
    if (!tx?.date) return NaN;
    const d = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
    return d.getTime();
  };

  const resolveInvAccountKey = (tx: any): string => {
    const matchedAcc =
      accounts && accounts.length > 0
        ? findMatchedAccountFast(tx, accounts, classifications)
        : null;
    return String(
      matchedAcc?.id || tx?.accountId || matchedAcc?.name || tx?.accountName || ''
    ).toLowerCase();
  };

  const DAY_MS = 86400000;
  const FIVE_DAYS_MS = 5 * DAY_MS;

  // Stage A: Partition into depository vs investment/retirement transactions (excluding hidden accounts)
  const depositoryTxs: Array<{ tx: any; amt: number; time: number }> = [];
  const investmentAccTxs: Array<{ tx: any; amt: number; time: number; idx: number; accountKey: string }> = [];
  const investmentDividendTxs: Array<{
    tx: any;
    amt: number;
    time: number;
    accountKey: string;
    isExplicitDrip: boolean;
    isDrip: boolean;
  }> = [];
  const investmentBuyCandidates: Array<{
    tx: any;
    amt: number;
    time: number;
    accountKey: string;
  }> = [];
  const invBuckets = new Map<number, number[]>();

  for (let t = 0; t < sanitizedTxs.length; t++) {
    const tx = sanitizedTxs[t];
    if (!tx || isTxOnHiddenAccount(tx)) continue;
    const amt = Number(tx.amount);
    if (isNaN(amt) || amt === 0) continue;

    if (isTransactionOnInvestmentAccount(tx, accounts, classifications)) {
      const time = parseTxTime(tx);
      if (isNaN(time)) continue;
      const iDesc = String(tx.description || tx.name || '').toLowerCase();
      const iCat = String(tx.category || '').toLowerCase();
      const accountKey = resolveInvAccountKey(tx);

      if (
        amt > 0 &&
        (PASSIVE_DIVIDEND_DESC_RE.test(iDesc) ||
          iCat === 'dividend' ||
          iCat === 'dividends' ||
          iCat === 'interest')
      ) {
        investmentDividendTxs.push({
          tx,
          amt,
          time,
          accountKey,
          isExplicitDrip: DRIP_REINVEST_DESC_RE.test(iDesc),
          isDrip: false,
        });
        continue;
      }

      const idx = investmentAccTxs.length;
      investmentAccTxs.push({ tx, amt, time, idx, accountKey });
      const cents = Math.round(Math.abs(amt) * 100);
      let bucket = invBuckets.get(cents);
      if (!bucket) {
        bucket = [];
        invBuckets.set(cents, bucket);
      }
      bucket.push(idx);

      if (amt < 0 && !OUTBOUND_BANK_TRANSFER_DESC_RE.test(iDesc)) {
        investmentBuyCandidates.push({ tx, amt, time, accountKey });
      }
    } else if (!isTransactionOnCreditCardAccount(tx, accounts, classifications) && !isLoanAccountTx(tx)) {
      depositoryTxs.push({ tx, amt, time: parseTxTime(tx) });
    }
  }

  // Stage B: Pair checking/savings transfers with opposite-sign legs on linked investment/retirement accounts in O(D + I)
  const pairedDepositoryToInvMap = new Map<any, any>();
  const usedInvestmentTxSet = new Set<any>();
  const usedInvestmentIdx = new Set<number>();

  for (let d = 0; d < depositoryTxs.length; d++) {
    const dItem = depositoryTxs[d];
    const dTx = dItem.tx;
    if (isNaN(dItem.time)) continue;
    if (isCreditCardPaymentTransaction(dTx, accounts, classifications)) continue;
    const dAmt = dItem.amt;
    const dCents = Math.round(Math.abs(dAmt) * 100);

    const candidates: number[] = [];
    for (let dc = -1; dc <= 1; dc++) {
      const bucket = invBuckets.get(dCents + dc);
      if (!bucket) continue;
      for (let b = 0; b < bucket.length; b++) {
        const idx = bucket[b];
        if (!usedInvestmentIdx.has(idx)) {
          candidates.push(idx);
        }
      }
    }
    if (candidates.length === 0) continue;
    if (candidates.length > 1) candidates.sort((a, b) => a - b);

    for (let c = 0; c < candidates.length; c++) {
      const i = candidates[c];
      const iItem = investmentAccTxs[i];
      if (dAmt * iItem.amt >= 0) continue; // must be opposite signs
      if (Math.abs(Math.abs(dAmt) - Math.abs(iItem.amt)) >= 0.01) continue;
      if (Math.abs(dItem.time - iItem.time) > FIVE_DAYS_MS) continue;

      pairedDepositoryToInvMap.set(dTx, iItem.tx);
      usedInvestmentTxSet.add(iItem.tx);
      usedInvestmentIdx.add(i);
      break;
    }
  }

  // Stage C: Detect DRIP-reinvested dividends (excluded from cash distributions)
  const excludedDividendTxs = new Set<any>();
  const buyByAccount = new Map<string, Array<{ tx: any; amt: number; time: number; accountKey: string }>>();
  for (let b = 0; b < investmentBuyCandidates.length; b++) {
    const buy = investmentBuyCandidates[b];
    if (usedInvestmentTxSet.has(buy.tx)) continue;
    let list = buyByAccount.get(buy.accountKey);
    if (!list) {
      list = [];
      buyByAccount.set(buy.accountKey, list);
    }
    list.push(buy);
  }
  const usedBuyTxs = new Set<any>();

  for (let v = 0; v < investmentDividendTxs.length; v++) {
    const div = investmentDividendTxs[v];
    if (div.isExplicitDrip) {
      div.isDrip = true;
      excludedDividendTxs.add(div.tx);
      continue;
    }
    const accountBuys = buyByAccount.get(div.accountKey);
    if (!accountBuys || accountBuys.length === 0) continue;

    const tol = Math.max(0.05, div.amt * 0.005);
    let bestBuy: { tx: any; amt: number; time: number; accountKey: string } | null = null;
    let bestTimeDiff = Infinity;

    for (let b = 0; b < accountBuys.length; b++) {
      const buy = accountBuys[b];
      if (usedBuyTxs.has(buy.tx)) continue;
      const timeDiff = Math.abs(buy.time - div.time);
      if (timeDiff > FIVE_DAYS_MS) continue;
      if (Math.abs(Math.abs(buy.amt) - div.amt) > tol) continue;
      if (timeDiff < bestTimeDiff) {
        bestTimeDiff = timeDiff;
        bestBuy = buy;
      }
    }

    if (bestBuy) {
      usedBuyTxs.add(bestBuy.tx);
      div.isDrip = true;
      excludedDividendTxs.add(div.tx);
    }
  }

  // Stage D: Detect brokerage dividends converted into depository cash distributions
  const nonDripDividends = investmentDividendTxs.filter((div) => !div.isDrip);
  const matchedNonDripDivIdx = new Set<number>();
  const depositoryDividendSweepSet = new Set<any>();

  for (let d = 0; d < depositoryTxs.length; d++) {
    const dItem = depositoryTxs[d];
    if (dItem.amt <= 0 || isNaN(dItem.time)) continue;
    const dTx = dItem.tx;
    if (isCreditCardPaymentTransaction(dTx, accounts, classifications)) continue;

    const isIncomeTx = isTrueIncomeTransaction(dTx, accounts, classifications, sanitizedTxs);
    const dDesc = String(dTx.description || dTx.name || '').toLowerCase();
    const dCat = String(dTx.category || '').toLowerCase();
    const isPassiveDivIncome =
      isIncomeTx &&
      (PASSIVE_DIVIDEND_DESC_RE.test(dDesc) ||
        dDesc.includes('dividend') ||
        dDesc.includes('yield') ||
        dCat === 'dividend' ||
        dCat === 'dividends' ||
        dCat === 'interest');
    const pairedInvTx = pairedDepositoryToInvMap.get(dTx);
    const isBrokerageInflow =
      Boolean(pairedInvTx) || isInvestmentTransferOrTrade(dTx, accounts, classifications);

    if (!isPassiveDivIncome && !isBrokerageInflow) continue;

    const pairedAccKey = pairedInvTx ? resolveInvAccountKey(pairedInvTx) : '';
    let bestDivIdx = -1;
    let bestAbsDiff = Infinity;

    for (let v = 0; v < nonDripDividends.length; v++) {
      if (matchedNonDripDivIdx.has(v)) continue;
      const div = nonDripDividends[v];
      if (pairedAccKey && div.accountKey && pairedAccKey !== div.accountKey) continue;
      if (Math.abs(dItem.amt - div.amt) > 0.05) continue;
      const delta = dItem.time - div.time;
      if (delta < -2 * DAY_MS || delta > 7 * DAY_MS) continue;
      const absDelta = Math.abs(delta);
      if (absDelta < bestAbsDiff) {
        bestAbsDiff = absDelta;
        bestDivIdx = v;
      }
    }

    if (bestDivIdx !== -1) {
      matchedNonDripDivIdx.add(bestDivIdx);
      excludedDividendTxs.add(nonDripDividends[bestDivIdx].tx);
      if (!isIncomeTx) {
        depositoryDividendSweepSet.add(dTx);
      }
    }
  }

  // Stage E: Classify candidate contributions, capital-purchase reallocations, recurring withdrawals,
  // and brokerage-to-brokerage pass-throughs across the FULL transaction history (before [startMs, endMs] slicing)
  const capitalPurchaseOutflows: Array<{ tx: any; amt: number; time: number }> = [];
  for (let d = 0; d < depositoryTxs.length; d++) {
    const dItem = depositoryTxs[d];
    if (dItem.amt >= 0 || isNaN(dItem.time)) continue;
    const tx = dItem.tx;
    const desc = String(tx.description || tx.name || '').toLowerCase();
    const isExplicitCapitalPurchase = isRealEstatePurchaseOrEscrowTransfer(tx, accounts, classifications);
    const isTaggedNonBrokerageInvestment =
      resolveTransactionCategory(tx) === 'Investment' &&
      !pairedDepositoryToInvMap.has(tx) &&
      !extractBrokerageBrandKey(desc);
    if (isExplicitCapitalPurchase || isTaggedNonBrokerageInvestment) {
      capitalPurchaseOutflows.push(dItem);
    }
  }

  const candidateContributions: Array<{ tx: any; amt: number; time: number }> = [];
  const candidateWithdrawals: Array<{ tx: any; amt: number; time: number }> = [];

  for (let d = 0; d < depositoryTxs.length; d++) {
    const dItem = depositoryTxs[d];
    const tx = dItem.tx;
    if (isNaN(dItem.time)) continue;

    if (isCreditCardPaymentTransaction(tx, accounts, classifications)) continue;
    if (isTrueIncomeTransaction(tx, accounts, classifications, sanitizedTxs)) continue;
    if (depositoryDividendSweepSet.has(tx)) continue;

    const isPaired = pairedDepositoryToInvMap.has(tx);
    const isNamedInvTransfer = isInvestmentTransferOrTrade(tx, accounts, classifications);
    if (!isPaired && !isNamedInvTransfer) continue;

    // Guarantee zero double-counting with Consumption Expenses
    if (isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitizedTxs)) continue;

    if (dItem.amt < 0) {
      // Never treat a house/property closing wire tagged 'Investment' as a brokerage contribution
      if (isRealEstatePurchaseOrEscrowTransfer(tx, accounts, classifications)) continue;
      candidateContributions.push(dItem);
    } else if (dItem.amt > 0) {
      candidateWithdrawals.push(dItem);
    }
  }

  // Layer 1A: Capital-purchase reallocation exclusion (e.g., brokerage withdrawal funding rental property purchase)
  const capitalReallocationWithdrawalSet = new Set<any>();
  for (let k = 0; k < capitalPurchaseOutflows.length; k++) {
    const capOut = capitalPurchaseOutflows[k];
    const capAmt = Math.abs(capOut.amt);
    if (capAmt <= 0) continue;

    const nearby = candidateWithdrawals
      .filter(
        (w) =>
          !capitalReallocationWithdrawalSet.has(w.tx) &&
          w.time >= capOut.time - 45 * DAY_MS &&
          w.time <= capOut.time + 14 * DAY_MS &&
          w.amt <= capAmt * 1.25 &&
          w.amt >= capAmt * 0.1
      )
      .sort((a, b) => {
        const scoreA = Math.abs(a.time - capOut.time) / DAY_MS - (a.amt / capAmt) * 10;
        const scoreB = Math.abs(b.time - capOut.time) / DAY_MS - (b.amt / capAmt) * 10;
        return scoreA - scoreB;
      });

    let covered = 0;
    for (let n = 0; n < nearby.length; n++) {
      const w = nearby[n];
      if (covered + w.amt > capAmt * 1.25 && covered > 0) continue;
      if (covered + w.amt <= capAmt * 1.25 || w.amt >= capAmt * 0.2) {
        capitalReallocationWithdrawalSet.add(w.tx);
        covered += w.amt;
        if (covered >= capAmt * 0.95) break;
      }
    }
  }

  // Layer 2: Recurring investment withdrawal detection across full history
  const recurringWithdrawalSet = new Set<any>();
  const withdrawalGroups = new Map<string, Array<{ tx: any; amt: number; time: number }>>();

  for (let i = 0; i < candidateWithdrawals.length; i++) {
    const w = candidateWithdrawals[i];
    if (capitalReallocationWithdrawalSet.has(w.tx)) continue;

    let sourceKey: string;
    const pairedInvTx = pairedDepositoryToInvMap.get(w.tx);
    if (pairedInvTx) {
      sourceKey = 'inv:' + resolveInvAccountKey(pairedInvTx);
    } else {
      const desc = String(w.tx.description || w.tx.name || '').toLowerCase();
      const brand = extractBrokerageBrandKey(desc);
      if (brand) {
        sourceKey = 'brand:' + brand;
      } else {
        const cleaned = cleanTransactionName(String(w.tx.description || w.tx.name || ''))
          .replace(/\d+/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
        sourceKey = 'memo:' + cleaned;
      }
    }

    let grp = withdrawalGroups.get(sourceKey);
    if (!grp) {
      grp = [];
      withdrawalGroups.set(sourceKey, grp);
    }
    grp.push(w);
  }

  for (const group of withdrawalGroups.values()) {
    group.sort((a, b) => a.time - b.time);

    for (let i = 0; i < group.length; i++) {
      const rawDesc = String(group[i].tx.description || group[i].tx.name || '');
      if (EXPLICIT_RECURRING_WITHDRAWAL_RE.test(rawDesc)) {
        recurringWithdrawalSet.add(group[i].tx);
      }
    }

    if (group.length < 3) continue;

    for (let a = 0; a < group.length; a++) {
      const anchor = group[a];
      const tol = Math.max(250, anchor.amt * 0.35);
      const cluster = group.filter((item) => Math.abs(item.amt - anchor.amt) <= tol);
      const distinctMonths = new Set(
        cluster.map((item) => String(item.tx.date || '').slice(0, 7)).filter(Boolean)
      ).size;
      if (distinctMonths < 3) continue;

      const gaps: number[] = [];
      for (let i = 1; i < cluster.length; i++) {
        const gapDays = (cluster[i].time - cluster[i - 1].time) / DAY_MS;
        if (gapDays > 5) {
          gaps.push(gapDays);
        }
      }
      if (gaps.length < 2) continue;

      const biweeklyMatches = gaps.filter((g) => g >= 11 && g <= 20).length;
      const monthlyMatches = gaps.filter((g) => g >= 21 && g <= 42).length;
      const quarterlyMatches = gaps.filter((g) => g >= 75 && g <= 105).length;

      const hasRecurringCadence =
        (biweeklyMatches >= 2 && biweeklyMatches / gaps.length >= 0.6) ||
        (monthlyMatches >= 2 && monthlyMatches / gaps.length >= 0.6) ||
        (quarterlyMatches >= 2 && quarterlyMatches / gaps.length >= 0.6);

      if (hasRecurringCadence) {
        for (let i = 0; i < cluster.length; i++) {
          recurringWithdrawalSet.add(cluster[i].tx);
        }
      }
    }
  }

  // Layer 1B: Brokerage A -> Checking -> Brokerage B pass-through exclusion
  const passthroughContributionSet = new Set<any>();
  for (let i = 0; i < candidateWithdrawals.length; i++) {
    const w = candidateWithdrawals[i];
    if (recurringWithdrawalSet.has(w.tx) || capitalReallocationWithdrawalSet.has(w.tx)) continue;

    let bestContrib: { tx: any; amt: number; time: number } | null = null;
    let bestTimeDiff = Infinity;

    for (let j = 0; j < candidateContributions.length; j++) {
      const c = candidateContributions[j];
      if (passthroughContributionSet.has(c.tx)) continue;
      if (c.time < w.time - 2 * DAY_MS || c.time > w.time + 14 * DAY_MS) continue;
      const cAbs = Math.abs(c.amt);
      const tol = Math.max(50, 0.02 * Math.max(cAbs, w.amt));
      if (Math.abs(cAbs - w.amt) > tol) continue;

      const timeDiff = Math.abs(c.time - w.time);
      if (timeDiff < bestTimeDiff) {
        bestTimeDiff = timeDiff;
        bestContrib = c;
      }
    }

    if (bestContrib) {
      passthroughContributionSet.add(bestContrib.tx);
    }
  }

  // Stage F: Sum within [startMs, endMs]
  let grossContributions = 0;
  let grossWithdrawals = 0;
  let recurringWithdrawals = 0;
  let cashDividendDistributions = 0;
  let contributionCount = 0;
  let withdrawalCount = 0;
  let recurringWithdrawalCount = 0;
  const activeMonths = new Set<string>();

  for (let i = 0; i < candidateContributions.length; i++) {
    const c = candidateContributions[i];
    if (startMs !== null && c.time < startMs) continue;
    if (endMs !== null && c.time > endMs) continue;
    if (passthroughContributionSet.has(c.tx)) continue;

    grossContributions += Math.abs(c.amt);
    contributionCount += 1;
    const ym = String(c.tx.date).slice(0, 7);
    if (ym) activeMonths.add(ym);
  }

  for (let i = 0; i < candidateWithdrawals.length; i++) {
    const w = candidateWithdrawals[i];
    if (startMs !== null && w.time < startMs) continue;
    if (endMs !== null && w.time > endMs) continue;

    grossWithdrawals += w.amt;
    withdrawalCount += 1;
    if (recurringWithdrawalSet.has(w.tx)) {
      recurringWithdrawals += w.amt;
      recurringWithdrawalCount += 1;
      const ym = String(w.tx.date).slice(0, 7);
      if (ym) activeMonths.add(ym);
    }
  }

  for (let d = 0; d < depositoryTxs.length; d++) {
    const dItem = depositoryTxs[d];
    if (!depositoryDividendSweepSet.has(dItem.tx)) continue;
    if (isNaN(dItem.time)) continue;
    if (startMs !== null && dItem.time < startMs) continue;
    if (endMs !== null && dItem.time > endMs) continue;
    cashDividendDistributions += dItem.amt;
  }

  const excludedNonRecurringWithdrawals = Math.max(0, grossWithdrawals - recurringWithdrawals);

  const result: InvestmentCashflowSummary = {
    grossContributions,
    grossWithdrawals,
    recurringWithdrawals,
    excludedNonRecurringWithdrawals,
    cashDividendDistributions,
    netInvested: grossContributions - recurringWithdrawals,
    contributionCount,
    withdrawalCount,
    recurringWithdrawalCount,
    activeMonths,
    excludedDividendTxs,
  };

  if (cachedEntries) {
    cachedEntries.push({
      startMs,
      endMs,
      hiddenAccountsMap,
      accounts,
      classifications,
      version: transactionCategoryCacheVersion,
      result,
    });
  } else {
    investmentCashflowCache.set(txList, [
      {
        startMs,
        endMs,
        hiddenAccountsMap,
        accounts,
        classifications,
        version: transactionCategoryCacheVersion,
        result,
      },
    ]);
  }

  return result;
}

export interface MonthlyBurnSeriesPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  amount: number;
  fixed: number;
  variable: number;
}

export interface TrailingYearBurnRate {
  avgMonthlyBurn: number;
  fixedOutflow: number;
  variableOutflow: number;
  monthsCount: number;
  windowMonths: DynamicLookbackMonths;
  categories: Array<{
    category: string;
    total: number;
    monthlyAvg: number;
    pct: number;
  }>;
  monthlySeries: MonthlyBurnSeriesPoint[];
}

/**
 * Calculates accurate trailing average monthly burn rate, per-category outflows, and
 * chronological monthly burn time series across a dynamic (`3 | 6 | 9 | 12`) milestone
 * window, avoiding single-month or partial-month distortions.
 */
export function calculateTrailingYearMonthlyBurn(
  transactions: any[] = [],
  accounts: any[] = [],
  classifications: Record<string, string> = {},
  isLiveMode: boolean = false,
  requestedWindowMonths?: DynamicLookbackMonths
): TrailingYearBurnRate {
  const txList = transactions || [];
  const effectiveWindowMonths: DynamicLookbackMonths =
    requestedWindowMonths ??
    (isLiveMode
      ? computeTransactionHistoryProfile({
          transactions: txList,
          isLiveMode: true,
          filterFn: (tx) =>
            Number(tx?.amount) < 0 &&
            isEligibleSpendTransaction(tx, accounts, classifications),
        }).defaultTier
      : 12);

  const cachedEntries = trailingBurnCache.get(txList);
  if (cachedEntries) {
    const hit = cachedEntries.find(
      (entry) =>
        entry.version === transactionCategoryCacheVersion &&
        entry.isLiveMode === isLiveMode &&
        entry.windowMonths === effectiveWindowMonths &&
        isSameAccountsRef(entry.accounts, accounts) &&
        isSameRecordRef(entry.classifications, classifications)
    );
    if (hit) return hit.result;
  }

  const windowTimeframe = monthsToTimeframeId(effectiveWindowMonths);
  let usedAllFallback = false;
  let categorySpendingWindow = calculateCategorySpending(
    txList,
    windowTimeframe,
    {},
    accounts,
    classifications
  );
  if (
    categorySpendingWindow.length === 0 &&
    !requestedWindowMonths &&
    txList.some((t: any) => Number(t.amount) < 0)
  ) {
    usedAllFallback = true;
    categorySpendingWindow = calculateCategorySpending(txList, 'all', {}, accounts, classifications);
  }

  // Build sanitized, deduplicated, transfer-free spend candidates once (shared by distinctMonths & monthlySeries)
  const sanitizedTxs = deduplicateAndSanitizeTransactions(txList, accounts, classifications);
  const internalTransferIds = identifyInternalTransfersAndDuplicates(sanitizedTxs, accounts, classifications);
  const eligibleCandidates = sanitizedTxs.filter((tx) => {
    const txId = tx.id || tx.transaction_id;
    if (tx._isInternalTransfer || (txId && internalTransferIds.has(String(txId)))) return false;
    if (!isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitizedTxs)) return false;
    const resolvedCat = resolveTransactionCategory(tx);
    if (resolvedCat === 'Transfers') return false;
    return true;
  });

  const toExclude = new Set<string>();
  for (let i = 0; i < eligibleCandidates.length; i++) {
    const tx1 = eligibleCandidates[i];
    const id1 = tx1.id || tx1.transaction_id;
    if (!id1 || toExclude.has(id1)) continue;
    const isTx1Transfer = isTransferTransaction(tx1, accounts, classifications) || tx1.category === 'Transfers';
    if (!isTx1Transfer) continue;

    for (let j = i + 1; j < eligibleCandidates.length; j++) {
      const tx2 = eligibleCandidates[j];
      const id2 = tx2.id || tx2.transaction_id;
      if (!id2 || toExclude.has(id2)) continue;
      const isTx2Transfer = isTransferTransaction(tx2, accounts, classifications) || tx2.category === 'Transfers';
      if (!isTx2Transfer) continue;

      const sameAmount = Math.abs(Math.abs(Number(tx1.amount)) - Math.abs(Number(tx2.amount))) < 0.005;
      const oppositeSigns = Number(tx1.amount) * Number(tx2.amount) < 0;
      if (sameAmount && oppositeSigns) {
        toExclude.add(id1);
        toExclude.add(id2);
        break;
      }
    }
  }

  // Determine effective number of active months represented within the selected lookback window
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const windowStart = new Date(currentYear, currentMonth - (effectiveWindowMonths - 1), 1);
  const endOfCurrentMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

  const distinctMonths = new Set<string>();
  eligibleCandidates.forEach((tx) => {
    const txId = tx.id || tx.transaction_id;
    if (txId && toExclude.has(txId)) return;
    if (!tx.date || Number(tx.amount) >= 0) return;
    const d = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
    if (!isNaN(d.getTime()) && d >= windowStart && d <= endOfCurrentMonth) {
      distinctMonths.add(`${d.getFullYear()}-${d.getMonth()}`);
    }
  });

  if (distinctMonths.size === 0 && !requestedWindowMonths) {
    eligibleCandidates.forEach((tx) => {
      const txId = tx.id || tx.transaction_id;
      if (txId && toExclude.has(txId)) return;
      if (!tx.date || Number(tx.amount) >= 0) return;
      const d = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
      if (!isNaN(d.getTime())) {
        distinctMonths.add(`${d.getFullYear()}-${d.getMonth()}`);
      }
    });
  }

  const monthsCount = Math.max(1, Math.min(effectiveWindowMonths, distinctMonths.size || 1));

  const totalWindowExpenses = categorySpendingWindow.reduce((sum, item) => sum + item.value, 0);
  const avgMonthlyBurn = totalWindowExpenses > 0 ? totalWindowExpenses / monthsCount : (isLiveMode ? 0 : 3850);

  const FIXED_CATEGORY_SET = new Set([
    'Rent',
    'Mortgage',
    'Housing',
    'Utilities',
    'Subscriptions',
    'Rental Property Expenses',
    'Taxes',
    'Insurance',
    'Loans',
    'Debt',
  ]);

  const fixedWindowTotal = categorySpendingWindow
    .filter((item) => FIXED_CATEGORY_SET.has(item.name))
    .reduce((sum, item) => sum + item.value, 0);

  const fixedOutflow = totalWindowExpenses > 0 ? fixedWindowTotal / monthsCount : 0;
  const variableOutflow = Math.max(0, avgMonthlyBurn - fixedOutflow);

  const categories = categorySpendingWindow
    .map((item) => ({
      category: item.name,
      total: item.value,
      monthlyAvg: item.value / monthsCount,
      pct: totalWindowExpenses > 0 ? (item.value / totalWindowExpenses) * 100 : 0,
    }))
    .sort((a, b) => b.monthlyAvg - a.monthlyAvg);

  const monthBuckets = new Map<string, { year: number; monthIndex: number; totalNet: number; fixedNet: number }>();
  for (const tx of eligibleCandidates) {
    const txId = tx.id || tx.transaction_id;
    if (txId && toExclude.has(txId)) continue;
    if (!tx.date) continue;
    const d = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
    if (Number.isNaN(d.getTime())) continue;
    if (!usedAllFallback && (d < windowStart || d > endOfCurrentMonth)) continue;

    const amt = Number(tx.amount);
    if (Number.isNaN(amt)) continue;

    let delta = 0;
    if (amt < 0) {
      delta = Math.abs(amt);
    } else if (isGenuineMerchantRefund(tx, accounts, classifications)) {
      delta = -amt;
    } else {
      continue;
    }

    const resolvedCat = resolveTransactionCategory(tx);
    const assignedCat = (resolvedCat === 'Needs Review' || isUnsureTransaction(tx)) ? 'Needs Review' : resolvedCat;
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const existing = monthBuckets.get(monthKey);
    if (existing) {
      existing.totalNet += delta;
      if (FIXED_CATEGORY_SET.has(assignedCat)) {
        existing.fixedNet += delta;
      }
    } else {
      monthBuckets.set(monthKey, {
        year: d.getFullYear(),
        monthIndex: d.getMonth(),
        totalNet: delta,
        fixedNet: FIXED_CATEGORY_SET.has(assignedCat) ? delta : 0,
      });
    }
  }

  const monthlySeries: MonthlyBurnSeriesPoint[] = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-effectiveWindowMonths)
    .map(([monthKey, bucket]) => {
      const monthDate = new Date(bucket.year, bucket.monthIndex, 15, 12, 0, 0);
      const amount = Math.max(0, bucket.totalNet);
      const fixed = Math.max(0, Math.min(amount, bucket.fixedNet));
      const variable = Math.max(0, amount - fixed);
      return {
        monthKey,
        label: monthDate.toLocaleDateString('en-US', { month: 'short' }),
        fullLabel: monthDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        amount,
        fixed,
        variable,
      };
    });

  const result: TrailingYearBurnRate = {
    avgMonthlyBurn,
    fixedOutflow,
    variableOutflow,
    monthsCount,
    windowMonths: effectiveWindowMonths,
    categories,
    monthlySeries,
  };

  if (cachedEntries) {
    cachedEntries.push({
      accounts,
      classifications,
      isLiveMode,
      windowMonths: effectiveWindowMonths,
      version: transactionCategoryCacheVersion,
      result,
    });
  } else {
    trailingBurnCache.set(txList, [
      {
        accounts,
        classifications,
        isLiveMode,
        windowMonths: effectiveWindowMonths,
        version: transactionCategoryCacheVersion,
        result,
      },
    ]);
  }

  return result;
}

export interface RecurringObligation {
  id: string;
  name: string;
  category: string;
  amount: number;
  frequency: string;
  dueDay: string;
  paidFrom: string;
  logoBg: string;
  isUpcoming: boolean;
  isAutoDetected?: boolean;
}

export function detectRecurringObligations(
  transactions: any[],
  hiddenAccountsMap: Record<string, boolean> = {},
  accounts: any[] = [],
  classifications: Record<string, string> = {}
): RecurringObligation[] {
  const RECURRING_KEYWORDS = [
    { pattern: /rent|lease|housing|apartment|mortgage|landlord|property management|appfolio|buildium|yardi|rentpayment|bilt/i, category: 'Rent', defaultName: 'Housing / Rent / Mortgage' },
    { pattern: /electric|power|pge|pg&e|utility|water|gas\s*bill|con edison|sewer|trash/i, category: 'Utilities', defaultName: 'Electric & Utilities' },
    { pattern: /comcast|xfinity|spectrum|internet|fiber|verizon|at&t|t-mobile|mobile|wifi/i, category: 'Subscriptions', defaultName: 'Internet & Phone' },
    { pattern: /netflix|spotify|hbo|hulu|disney|apple\.com|youtube|prime|paramount|peacock|nyt|max/i, category: 'Entertainment', defaultName: 'Streaming & Media' },
    { pattern: /rental insurance|landlord insurance|rental property|schedule e/i, category: 'Rental Property Expenses', defaultName: 'Rental Property Management / Expense' },
    { pattern: /geico|state farm|allstate|progressive|insurance|kaiser|anthem/i, category: 'Car', defaultName: 'Auto Insurance Premium' },
    { pattern: /gym|equinox|fitness|planet fitness|24 hour|ymca|peloton|orange theory/i, category: 'Health / Beauty', defaultName: 'Fitness Membership' },
    { pattern: /icloud|google storage|dropbox|chatgpt|openai|github|adobe|microsoft|aws/i, category: 'Subscriptions', defaultName: 'Cloud & Software' },
  ];

  // Exclude variable day-to-day spending categories from auto-recurring
  const VARIABLE_CATEGORIES_TO_EXCLUDE = [
    /restaurant|dining|fast food|coffee|cafe|bar|takeout|bakery/i,
    /grocery|supermarket|market|food/i,
    /gas|station|fuel/i,
    /shopping|clothing|retail|department/i,
    /rideshare|uber|lyft|taxi|transit/i,
  ];

  const merchantGroups: Record<string, { txs: any[]; totalAmount: number; lastDate: Date; accountName: string; category: string }> = {};
  const sanitizedTxs = deduplicateAndSanitizeTransactions(transactions || [], accounts, classifications);
  const internalTransferIds = identifyInternalTransfersAndDuplicates(sanitizedTxs, accounts, classifications);

  for (const tx of sanitizedTxs) {
    if (Number(tx.amount) >= 0) continue;
    if (tx.accountId && hiddenAccountsMap[tx.accountId]) continue;
    const txId = String(tx.id || tx.transaction_id || '');
    if (tx._isInternalTransfer || (txId && internalTransferIds.has(txId))) continue;
    const resolvedCat = resolveTransactionCategory(tx);
    if (resolvedCat === 'Transfers' || (resolvedCat !== 'Rent' && isTransferTransaction(tx, accounts, classifications))) continue;

    const desc = tx.description || '';
    const rawName = cleanTransactionName(desc);
    if (!rawName || rawName === 'Bank Transaction') continue;

    // Group Rent transactions by month/category if explicitly tagged as Rent so split rent payments combine accurately
    const key = resolvedCat === 'Rent' ? '__consolidated_rent__' : rawName.toLowerCase();
    const amt = Math.abs(Number(tx.amount));
    const txDate = tx.date ? new Date(tx.date.includes('T') ? tx.date : `${tx.date}T12:00:00`) : new Date();

    if (!merchantGroups[key]) {
      merchantGroups[key] = {
        txs: [],
        totalAmount: 0,
        lastDate: txDate,
        accountName: tx.accountName || 'Bank Account',
        category: resolvedCat || 'Other',
      };
    }

    merchantGroups[key].txs.push(tx);
    merchantGroups[key].totalAmount += amt;
    if (txDate >= merchantGroups[key].lastDate) {
      merchantGroups[key].lastDate = txDate;
      merchantGroups[key].accountName = tx.accountName || merchantGroups[key].accountName;
    }
  }

  const results: RecurringObligation[] = [];
  let index = 1;

  for (const [key, group] of Object.entries(merchantGroups)) {
    // Sort group transactions newest first
    group.txs.sort((a, b) => {
      const da = a.date ? new Date(a.date.includes('T') ? a.date : `${a.date}T12:00:00`).getTime() : 0;
      const db = b.date ? new Date(b.date.includes('T') ? b.date : `${b.date}T12:00:00`).getTime() : 0;
      return db - da;
    });

    const count = group.txs.length;
    const distinctMonths = Math.max(1, new Set(group.txs.map((t) => (t.date ? t.date.slice(0, 7) : ''))).size);
    const avgAmount = group.totalAmount / distinctMonths;

    // Also compute the total in the latest active month for this obligation (e.g. if user tagged all current month rent items)
    const latestMonthKey = group.txs[0]?.date ? String(group.txs[0].date).slice(0, 7) : '';
    const latestMonthTotal = latestMonthKey
      ? group.txs
          .filter((t) => t.date && String(t.date).slice(0, 7) === latestMonthKey)
          .reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0)
      : avgAmount;

    const effectiveAmount = key === '__consolidated_rent__'
      ? Math.max(latestMonthTotal, avgAmount)
      : (latestMonthTotal > 0 ? latestMonthTotal : avgAmount);

    const latestTx = group.txs[0];
    const resolvedCat = resolveTransactionCategory(latestTx);

    const matchedKeyword = RECURRING_KEYWORDS.find((k) => k.pattern.test(key) || k.pattern.test(latestTx.description || ''));

    // Check if category is explicitly variable dining/shopping/gas
    const isVariableSpending = VARIABLE_CATEGORIES_TO_EXCLUDE.some((pat) => pat.test(resolvedCat || '') || pat.test(key));

    const isRecurring =
      resolvedCat === 'Rent' ||
      resolvedCat === 'Subscriptions' ||
      matchedKeyword !== undefined ||
      (!isVariableSpending && distinctMonths >= 2 && count >= 2) ||
      (effectiveAmount >= 400 && (key.includes('rent') || key.includes('mortgage') || key.includes('lease') || key.includes('hoa')));

    if (isRecurring) {
      const dayOfMonth = group.lastDate.getDate();
      const suffix = (dayOfMonth % 100 >= 11 && dayOfMonth % 100 <= 13)
        ? 'th'
        : (dayOfMonth % 10 === 1 ? 'st' : dayOfMonth % 10 === 2 ? 'nd' : dayOfMonth % 10 === 3 ? 'rd' : 'th');
      const ordinal = `${dayOfMonth}${suffix}`;

      let category = resolvedCat === 'Rent' ? 'Rent' : (matchedKeyword?.category || resolvedCat || 'Other');
      if (category === 'Other' && effectiveAmount >= 1000) category = 'Housing';

      let displayName = key === '__consolidated_rent__'
        ? (group.txs.filter((t) => !latestMonthKey || String(t.date || '').slice(0, 7) === latestMonthKey).length > 1
            ? 'Monthly Housing & Rent'
            : cleanTransactionName(latestTx.description || 'Monthly Rent'))
        : cleanTransactionName(latestTx.description || key);
      if (matchedKeyword && displayName.length < 3) displayName = matchedKeyword.defaultName;

      results.push({
        id: `auto-rec-${index++}`,
        name: displayName,
        category,
        amount: effectiveAmount,
        frequency: 'Monthly',
        dueDay: ordinal,
        paidFrom: group.accountName,
        logoBg: category === 'Rent' ? 'bg-emerald-500/10 text-emerald-400' : category === 'Rental Property Expenses' ? 'bg-amber-500/10 text-amber-400' : category === 'Subscriptions' ? 'bg-cyan-500/10 text-cyan-400' : 'bg-purple-500/10 text-purple-400',
        isUpcoming: dayOfMonth >= new Date().getDate(),
        isAutoDetected: true,
      });
    }
  }

  return results.sort((a, b) => b.amount - a.amount);
}

/**
 * Formats a transaction date into user-friendly "Today", "Yesterday", or "MMM d, yyyy"
 */
export function formatSmartDate(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
    if (isNaN(d.getTime())) return dateStr;

    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();

    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = d.toDateString() === yesterday.toDateString();

    if (isToday) return 'Today';
    if (isYesterday) return 'Yesterday';
    return format(d, 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

/**
 * Smart matching algorithm to determine if a transaction belongs to a given account or credit card.
 * Handles:
 * - Direct accountId match
 * - Transaction ID prefix containing account ID (e.g. sfin_<accountId>_...)
 * - Exact name / customTitle / orgName match
 * - Full equivalence between 'Amex', 'AMEX', and 'American Express'
 * - Last 4 digits match between account and transaction/memo
 * - Substring and token overlap (e.g. 'Amex Gold' matching 'American Express® Gold Card')
 */
export function isTransactionMatchForAccount(tx: any, account: any, customTitle?: string): boolean {
  if (!tx || !account) return false;

  const accId = String(account.id || '').trim();
  const txAccId = tx.accountId ? String(tx.accountId).trim() : '';

  // 1. Direct account ID match
  if (accId && txAccId && accId === txAccId) {
    return true;
  }

  // 2. Transaction ID prefix / contains account ID (e.g. sfin_12345_...)
  if (accId && tx.id && (tx.id.startsWith(`sfin_${accId}_`) || tx.id.includes(accId))) {
    return true;
  }

  const rawTxAcc = String(tx.accountName || '').trim();
  const rawAccName = String(account.name || '').trim();
  const rawOrgName = String(account.orgName || account.bank || '').trim();
  const rawCustomTitle = String(customTitle || '').trim();

  // If no account name is present on the transaction
  if (!rawTxAcc) {
    return false;
  }

  // 3. Exact case-insensitive match
  const txAccLower = rawTxAcc.toLowerCase();
  if (
    (rawAccName && txAccLower === rawAccName.toLowerCase()) ||
    (rawCustomTitle && txAccLower === rawCustomTitle.toLowerCase()) ||
    (rawOrgName && txAccLower === rawOrgName.toLowerCase())
  ) {
    return true;
  }

  // 4. Normalization helper:
  // - Replaces 'american express' with 'amex'
  // - Strips common words: 'card', 'cards', 'account', 'accounts', 'preferred', 'credit', 'rewards', 'bank', 'the'
  // - Strips punctuation and symbols: ®, ™, -, _, *, (, ), #, etc.
  const normalize = (str: string) => {
    return str
      .toLowerCase()
      .replace(/american\s+express/gi, 'amex')
      .replace(/[®™\-_*()#.,/]/g, ' ')
      .replace(/\b(card|cards|account|accounts|preferred|rewards|credit|bank|the)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const normTx = normalize(rawTxAcc);
  const normAcc = normalize(rawAccName);
  const normTitle = rawCustomTitle ? normalize(rawCustomTitle) : '';
  const normOrg = rawOrgName ? normalize(rawOrgName) : '';

  if (normTx && normAcc && (normTx === normAcc || normTx.includes(normAcc) || normAcc.includes(normTx))) {
    return true;
  }

  if (normTx && normTitle && (normTx === normTitle || normTx.includes(normTitle) || normTitle.includes(normTx))) {
    return true;
  }

  // 5. Check last 4 digits if present
  const extractLast4 = (s: string) => {
    const m = s.match(/\b\d{4}\b/);
    return m ? m[0] : null;
  };
  const cardLast4 = account.last4 || extractLast4(rawAccName) || extractLast4(rawCustomTitle);
  const txLast4 = extractLast4(rawTxAcc) || extractLast4(tx.description || '');
  if (cardLast4 && txLast4 && cardLast4 === txLast4) {
    if (
      (normTx.includes('amex') && (normAcc.includes('amex') || normOrg.includes('amex'))) ||
      (normTx.includes('chase') && (normAcc.includes('chase') || normOrg.includes('chase'))) ||
      (normTx.includes('fidelity') && (normAcc.includes('fidelity') || normOrg.includes('fidelity'))) ||
      (normTx.includes('vanguard') && (normAcc.includes('vanguard') || normOrg.includes('vanguard'))) ||
      (normTx.includes('citi') && (normAcc.includes('citi') || normOrg.includes('citi'))) ||
      (normTx.includes('capital') && (normAcc.includes('capital') || normOrg.includes('capital')))
    ) {
      return true;
    }
  }

  // 6. Token overlap matching for Amex / American Express specifically
  // Handles: 'Amex Gold', 'American Express® Gold Card', 'AMEX Gold', 'Premier Rewards Gold Card'
  const isAmexAccount =
    normAcc.includes('amex') ||
    normOrg.includes('amex') ||
    normTitle.includes('amex') ||
    rawAccName.toLowerCase().includes('amex') ||
    rawAccName.toLowerCase().includes('american express');

  const isAmexTx =
    normTx.includes('amex') ||
    rawTxAcc.toLowerCase().includes('amex') ||
    rawTxAcc.toLowerCase().includes('american express');

  if (isAmexAccount && isAmexTx) {
    const accHasGold = normAcc.includes('gold') || normTitle.includes('gold') || rawAccName.toLowerCase().includes('gold');
    const txHasGold = normTx.includes('gold') || rawTxAcc.toLowerCase().includes('gold') || (tx.description || '').toLowerCase().includes('gold');
    if (accHasGold && txHasGold) {
      return true;
    }
    const accHasBlue = normAcc.includes('blue') || normTitle.includes('blue');
    const txHasBlue = normTx.includes('blue') || rawTxAcc.toLowerCase().includes('blue');
    if (accHasBlue && txHasBlue) {
      return true;
    }
    const accHasPlat = normAcc.includes('plat') || normTitle.includes('plat');
    const txHasPlat = normTx.includes('plat') || rawTxAcc.toLowerCase().includes('plat');
    if (accHasPlat && txHasPlat) {
      return true;
    }
    // If account has gold and tx has generic amex account name with no other specific flavor
    if (accHasGold && (normTx === 'amex' || rawTxAcc.toLowerCase() === 'american express')) {
      return true;
    }
  }

  // 7. General token intersection (at least 2 meaningful tokens match, or 1 special brand token like 'gold')
  const getTokens = (s: string) => s.split(/\s+/).filter(w => w.length > 2);
  const accTokens = getTokens(normAcc + ' ' + normTitle);
  const txTokens = getTokens(normTx);
  const common = accTokens.filter(t => txTokens.includes(t));
  if (common.length >= 2) {
    return true;
  }
  if (common.length === 1 && (common[0] === 'gold' || common[0] === 'sapphire' || common[0] === 'platinum')) {
    return true;
  }

  return false;
}

/**
 * The standard allowed categories for spending analysis and transaction classification:
 * groceries, dining, rent, subscriptions, entertainment, transportation, travel, shopping, health, transfers, utilities, other
 */
export const APP_CATEGORIES = [
  'Groceries',
  'Dining',
  'Rent',
  'Rental Property Expenses',
  'Subscriptions',
  'Entertainment',
  'Transportation',
  'Travel',
  'Shopping',
  'Health / Beauty',
  'Investment',
  'Transfers',
  'Utilities',
  'Taxes',
  'Charity',
  'Needs Review',
  'Other',
] as const;

export type AppCategory = typeof APP_CATEGORIES[number];

/**
 * Returns an empty prefix for clean, restrained typography without noisy emoji clutter.
 */
export function getCategoryEmoji(_category: string | null | undefined): string {
  return '';
}

/**
 * Normalizes any category string into one of the standard allowed categories.
 */
export function normalizeCategory(cat: string | null | undefined): AppCategory {
  if (typeof cat !== 'string' || !cat) return 'Needs Review';
  const c = cat.trim().toLowerCase();

  if (c === 'needs review' || c === 'needs_review' || c === 'needs tag' || c === 'unsure' || c === 'pending tag' || c === 'uncategorized' || c === '') return 'Needs Review';

  // 1. Rental Property Expenses (Specific to rental unit maintenance/repairs/Schedule E)
  if (c.includes('rental property') || c.includes('rental expense') || c.includes('rental repair') || c.includes('rental maint') || c.includes('schedule e')) return 'Rental Property Expenses';

  // 2. Groceries
  if (c.includes('grocer') || c.includes('supermarket') || c === 'food & groceries') return 'Groceries';

  // 3. Health / Beauty (Evaluated before Dining so 'barber' / 'barbershop' is never matched by 'bar')
  if (c.includes('health') || c.includes('beauty') || c.includes('personal care') || c.includes('fitness') || c.includes('medical') || c.includes('pharmacy') || c.includes('wellness') || c.includes('salon') || c.includes('spa') || c.includes('barber') || c.includes('haircut') || c.includes('skincare') || c.includes('cosmetics') || c.includes('dental') || c.includes('vision') || c.includes('gym')) return 'Health / Beauty';

  // 4. Dining
  if (c.includes('dining') || c.includes('restaurant') || c === 'resturants' || c === 'food' || c.includes('food & drink') || c.includes('cafe') || c.includes('coffee') || c.includes('fast food') || c.includes('takeout') || /\bbars?\b/.test(c)) return 'Dining';

  // 5. Rent / Housing
  if (c === 'rent' || c.includes('housing') || c.includes('mortgage') || c.includes('apartment') || c.includes('lease') || c.includes('landlord') || c.includes('property management')) return 'Rent';

  // 6. Subscriptions
  if (c.includes('subscription') || c.includes('recurring') || c.includes('software')) return 'Subscriptions';

  // 7. Utilities
  if (c.includes('utilit') || c.includes('bill') || c.includes('electric') || c.includes('power') || c.includes('pge') || c.includes('pg&e') || c.includes('water') || c.includes('sewer') || c.includes('trash') || c.includes('internet') || c.includes('cable')) return 'Utilities';

  // 8. Entertainment
  if (c.includes('entertain') || c.includes('movie') || c.includes('gaming') || c.includes('recreation') || c.includes('leisure')) return 'Entertainment';

  // 9. Transportation (including 'Car' mapping from useFinanceData.ts and 'Taxi' so it never falls into 'Taxes')
  if (c.includes('transport') || c.includes('auto') || c === 'car' || c.includes('gas') || c.includes('fuel') || c.includes('transit') || c.includes('parking') || c.includes('tolls') || c.includes('rideshare') || c.includes('taxi') || c.includes('vehicle')) return 'Transportation';

  // 10. Travel
  if (c.includes('travel') || c.includes('flight') || c.includes('hotel') || c.includes('vacation') || c.includes('lodging') || c.includes('airline')) return 'Travel';

  // 11. Shopping
  if (c.includes('shop') || c.includes('retail') || c.includes('clothing') || c.includes('apparel') || c.includes('merchandise') || c.includes('electronics') || c.includes('goods') || c.includes('store') || c.includes('home & garden') || c.includes('home improvement')) return 'Shopping';

  // 12. Taxes
  if (c.includes('tax') || c.includes('irs') || c.includes('ftb') || c.includes('turbotax') || c.includes('h&r block')) return 'Taxes';

  // 12.5. Investment (brokerage contributions, home/property capital purchases, asset acquisitions)
  if (c === 'investment' || c === 'investments' || c === 'capital investment' || c === 'home purchase' || c === 'real estate purchase') return 'Investment';

  // 13. Transfers
  if (c.includes('transfer') || c === 'zelle' || c === 'venmo' || c === 'paypal' || c === 'p2p' || c === 'cash app') return 'Transfers';

  // 14. Charity
  if (c.includes('charity') || c.includes('donation') || c.includes('nonprofit') || c.includes('non-profit') || c.includes('zakat') || c.includes('sadaqah') || c.includes('giving') || c.includes('philanthropy') || c.includes('tithe')) return 'Charity';

  // 15. Other (only for explicit other or misc/professional strings)
  if (c === 'other' || c === 'cpa' || c === 'accounting' || c === 'legal' || c === 'consulting' || c === 'misc' || c === 'miscellaneous') return 'Other';

  // Capitalize user-provided custom category tag
  return cat.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') as AppCategory;
}

/**
 * Resolves the effective category of a transaction by checking:
 * 1. Explicit per-transaction manual overrides in localStorage (`finance_transaction_category_overrides`)
 * 2. Explicit category assigned on the transaction (if not Needs Review / uncategorized)
 * 3. User-learned merchant rules in localStorage (`finance_learned_category_rules`)
 */
let cachedOverrides: Record<string, string> | null = null;
let cachedSortedLearnedRules: Array<{ keyword: string; category: string }> | null = null;
const sortedRulesWeakCache = new WeakMap<Array<{ keyword: string; category: string }>, Array<{ keyword: string; category: string }>>();

export function invalidateTransactionCategoryCache(): void {
  cachedOverrides = null;
  cachedSortedLearnedRules = null;
  transactionCategoryCacheVersion++;
}

if (typeof window !== 'undefined') {
  window.addEventListener('category-rules-updated', invalidateTransactionCategoryCache);
  window.addEventListener('storage', (e) => {
    if (
      e.key === 'finance_transaction_category_overrides' ||
      e.key === 'finance_learned_category_rules'
    ) {
      invalidateTransactionCategoryCache();
    }
  });
}

export function parseLocalDate(dateInput?: string | Date | null): Date {
  if (!dateInput) return new Date(NaN);
  if (dateInput instanceof Date) return dateInput;
  const s = String(dateInput).trim();
  if (!s) return new Date(NaN);
  return new Date(s.includes('T') ? s : `${s}T12:00:00`);
}

export function getLocalYearMonth(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getLocalIsoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getCachedOverrides(): Record<string, string> {
  if (cachedOverrides !== null) return cachedOverrides;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem('finance_transaction_category_overrides');
      const parsed = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const sanitized: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string' && v.trim()) {
            sanitized[k] = v;
          }
        }
        cachedOverrides = sanitized;
        return cachedOverrides;
      }
    } catch {
      try { localStorage.removeItem('finance_transaction_category_overrides'); } catch {}
    }
  }
  cachedOverrides = {};
  return cachedOverrides;
}

function sanitizeLearnedRulesList(
  rules?: any
): Array<{ keyword: string; category: string }> {
  if (!Array.isArray(rules)) return [];
  return rules.filter(
    (r): r is { keyword: string; category: string } =>
      Boolean(r && typeof r === 'object' && typeof r.keyword === 'string' && r.keyword.trim() && typeof r.category === 'string')
  );
}

function getCachedSortedRules(): Array<{ keyword: string; category: string }> {
  if (cachedSortedLearnedRules !== null) return cachedSortedLearnedRules;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem('finance_learned_category_rules');
      const parsed = raw ? JSON.parse(raw) : [];
      const valid = sanitizeLearnedRulesList(parsed);
      cachedSortedLearnedRules = [...valid].sort((a, b) => (b.keyword?.length || 0) - (a.keyword?.length || 0));
      return cachedSortedLearnedRules;
    } catch {
      try { localStorage.removeItem('finance_learned_category_rules'); } catch {}
    }
  }
  cachedSortedLearnedRules = [];
  return cachedSortedLearnedRules;
}

export function resolveTransactionCategory(
  tx: any,
  learnedRules?: Array<{ keyword: string; category: string }>,
  overrides?: Record<string, string>
): AppCategory {
  if (!tx) return 'Needs Review';

  const txId = tx.id || tx.transaction_id;

  // 1. Check explicit per-transaction manual override (always highest priority)
  const activeOverrides = overrides ?? getCachedOverrides();
  if (txId && activeOverrides && typeof activeOverrides[txId] === 'string' && activeOverrides[txId].trim()) {
    return normalizeCategory(activeOverrides[txId]);
  }

  const rawCat = typeof tx.category === 'string' ? tx.category.trim() : '';
  const normalized = normalizeCategory(rawCat);

  // 2. Check user-learned rules ahead of initial Plaid/heuristic categories (matching getAutoTagMetadata)
  // Preserve explicit Rental Property Expenses unless overridden above or matched by a Rental rule
  let sortedRules: Array<{ keyword: string; category: string }>;
  if (Array.isArray(learnedRules)) {
    let cached = sortedRulesWeakCache.get(learnedRules);
    if (!cached) {
      const valid = sanitizeLearnedRulesList(learnedRules);
      cached = [...valid].sort((a, b) => (b.keyword?.length || 0) - (a.keyword?.length || 0));
      sortedRulesWeakCache.set(learnedRules, cached);
    }
    sortedRules = cached;
  } else {
    sortedRules = getCachedSortedRules();
  }

  if (sortedRules.length > 0 && normalized !== 'Rental Property Expenses') {
    const desc = (tx.description || tx.name || '').toLowerCase();
    const matched = sortedRules.find((r) => r && r.keyword && matchesMerchantKeyword(desc, r.keyword));
    if (matched && matched.category) {
      return normalizeCategory(matched.category);
    }
  }

  // 3. Fall back to transaction's assigned category
  if (rawCat && normalized !== 'Needs Review' && normalized !== 'Transfers') {
    return normalized;
  }

  return normalized;
}

/**
 * Saves a manual transaction category override in localStorage so all components
 * immediately resolve the updated category across reloads.
 */
export function saveLocalCategoryOverride(txId: string, category: string): void {
  if (!txId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = { ...getCachedOverrides(), [txId]: category };
    cachedOverrides = current;
    transactionCategoryCacheVersion++;
    localStorage.setItem('finance_transaction_category_overrides', JSON.stringify(current));
  } catch {}
}

export function saveBulkLocalCategoryOverrides(txIds: string[], category: string): void {
  if (!Array.isArray(txIds) || txIds.length === 0 || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = { ...getCachedOverrides() };
    for (const id of txIds) {
      if (id) current[id] = category;
    }
    cachedOverrides = current;
    transactionCategoryCacheVersion++;
    localStorage.setItem('finance_transaction_category_overrides', JSON.stringify(current));
  } catch {}
}

/**
 * Determines whether a transaction should be counted as an eligible spending transaction
 * (or genuine merchant refund offsetting spending).
 * Strictly excludes:
 * - Paired internal transfers & duplicate shadow rows
 * - Credit card bill payments (both checking outflow and credit card inflow legs)
 * - Self-Zelles, Zelling another owned account, or household self-transfers
 * - Transfers between checking/savings and investment/retirement accounts (and internal brokerage trades)
 * - Dividends, interest, and salary/payroll inflows
 */
export function isEligibleSpendTransaction(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {},
  options: {
    includeVanguardInvestments?: boolean;
    includeCategorizedP2PTransfers?: boolean;
    includeRentalPropertyExpenses?: boolean;
  } = {},
  allTransactions?: any[]
): boolean {
  if (!tx) return false;
  if (tx._isInternalTransfer) return false;

  if (allTransactions && Array.isArray(allTransactions)) {
    const txId = tx.id || tx.transaction_id;
    if (txId && identifyInternalTransfersAndDuplicates(allTransactions, accounts, classifications).has(String(txId))) {
      return false;
    }
  }

  const amt = Number(tx.amount);
  if (isNaN(amt) || amt === 0) return false;

  const desc = (tx.description || tx.name || '').toLowerCase();
  const rawCat = (tx.category || '').toLowerCase();

  // 1. Exclude dividends, passive yield, and direct income (these belong under the Income tab)
  if (
    desc.includes('dividend') ||
    desc.includes('interest paid') ||
    desc.includes('interest earned') ||
    desc.includes('interest credit') ||
    desc.includes('yield') ||
    desc.includes('distribution') ||
    desc.includes('capital gain') ||
    rawCat === 'income' ||
    rawCat === 'dividend' ||
    rawCat === 'dividends' ||
    rawCat === 'interest' ||
    desc.includes('payroll') ||
    desc.includes('salary') ||
    desc.includes('direct dep') ||
    desc.includes('paycheck') ||
    desc.includes('employer') ||
    isTrueIncomeTransaction(tx, accounts, classifications)
  ) {
    return false;
  }

  // 2. Unconditionally exclude credit card bill payments, self-Zelles/self-transfers, and investment transfers/trades
  if (isCreditCardPaymentTransaction(tx, accounts, classifications)) {
    return false;
  }
  if (isSelfTransferOrSelfZelle(tx, accounts)) {
    return false;
  }
  if (isInvestmentTransferOrTrade(tx, accounts, classifications, options)) {
    return false;
  }

  // 2.25. Exclude home purchases, title/escrow closing wires, and capital asset outflows unless explicitly overridden by the user
  const txIdForOverride = tx.id || tx.transaction_id;
  const manualOverrideCat = txIdForOverride ? getCachedOverrides()[String(txIdForOverride)] : undefined;
  const normalizedOverride = manualOverrideCat ? normalizeCategory(manualOverrideCat) : null;
  const hasManualConsumerOverride = Boolean(
    normalizedOverride && normalizedOverride !== 'Transfers' && normalizedOverride !== 'Investment'
  );
  if (!hasManualConsumerOverride && isRealEstatePurchaseOrEscrowTransfer(tx, accounts, classifications)) {
    return false;
  }

  const resolvedCat = resolveTransactionCategory(tx);

  // 2.4. Exclude transactions categorized as Investment (home/property purchases, asset acquisitions, capital contributions)
  if (resolvedCat === 'Investment') {
    return false;
  }

  // 2.5. Route Rental Property Expenses to the Rentals tab (excluded from personal Spending unless explicitly opted in)
  if (resolvedCat === 'Rental Property Expenses' && !options?.includeRentalPropertyExpenses) {
    return false;
  }

  // 3. For positive transactions (amt > 0), ONLY include genuine merchant purchase refunds
  if (amt > 0) {
    return isGenuineMerchantRefund(tx, accounts, classifications);
  }

  // From here on, amt < 0 (outbound outflow)
  if ((resolvedCat as string) === 'Income') {
    return false;
  }

  // 4. Include external outbound Zelle / Venmo transfers (since self-Zelles and paired internal transfers were excluded above)
  const isZelleVenmo =
    desc.includes('zelle') ||
    desc.includes('venmo') ||
    ((rawCat === 'transfers' || rawCat === 'transfer') && (desc.includes('zelle') || desc.includes('venmo')));

  if (isZelleVenmo) {
    if (resolvedCat === 'Transfers' && !options?.includeCategorizedP2PTransfers) {
      return false;
    }
    return true;
  }

  // 5. Exclude any remaining internal bank-to-bank transfers or items categorized as 'Transfers'
  if (resolvedCat === 'Transfers' || isTransferTransaction(tx, accounts, classifications)) {
    return false;
  }

  // 6. Include Credit Card expenses (non-payment outflows)
  if (isTransactionOnCreditCardAccount(tx, accounts, classifications)) {
    return true;
  }

  // 7. Include Checking / Cash account expenses (debit card purchases, ACH utility bills, rent, checks, CPA fees, etc.)
  return true;
}

/**
 * Extracts all bank/credit card transactions tagged as 'Rental Property Expenses'
 * so they appear automatically on the Rentals tab (excluded from personal Spending).
 */
export function getRentalPropertyTransactions(
  transactions: any[] = [],
  accounts: any[] = [],
  classifications: Record<string, string> = {},
  learnedRules: { keyword: string; category: string }[] = []
): any[] {
  if (!transactions || transactions.length === 0) return [];
  const sanitized = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
  const internalTransferIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);

  return sanitized
    .filter((tx: any) => {
      const txId = tx.id || tx.transaction_id;
      if (tx._isInternalTransfer || (txId && internalTransferIds.has(String(txId)))) return false;
      if (!isEligibleSpendTransaction(tx, accounts, classifications, { includeRentalPropertyExpenses: true }, sanitized)) {
        return false;
      }
      return resolveTransactionCategory(tx, learnedRules) === 'Rental Property Expenses';
    })
    .map((tx: any) => ({
      ...tx,
      category: 'Rental Property Expenses' as AppCategory,
    }))
    .sort((a: any, b: any) => String(b.date || '').localeCompare(String(a.date || '')));
}

export function inferRentalMaintenanceCategory(
  description: string | null | undefined
): 'repairs' | 'capital_improvement' | 'appliance' | 'plumbing' | 'electrical' | 'hvac' | 'landscaping' | 'other' {
  const desc = String(description || '').toLowerCase();
  if (/(plumb|water heater|pipe|drain|sewer|faucet|toilet|roto-rooter)/.test(desc)) return 'plumbing';
  if (/(hvac|heat|furnace|air cond|ac repair|mini-split|thermostat|duct)/.test(desc)) return 'hvac';
  if (/(electri|wiring|breaker|panel|lighting|outlet)/.test(desc)) return 'electrical';
  if (/(appliance|fridge|refrigerator|washer|dryer|dishwasher|stove|oven|microwave)/.test(desc)) return 'appliance';
  if (/(landscap|lawn|yard|tree|garden|sprinkler|mow|irrigation)/.test(desc)) return 'landscaping';
  if (/(roof|remodel|renovat|countertop|flooring|window|siding|deck|fence|gutter)/.test(desc)) return 'capital_improvement';
  if (/(home depot|lowe'?s|ace hardware|hardware|handyman|repair|paint|locksmith|contractor|maint)/.test(desc)) return 'repairs';
  return 'other';
}

export interface AutoTagInfo {
  isAutoTagged: boolean;
  type: 'learned' | 'heuristic' | 'manual' | 'needs_review';
  label: string;
  badgeClass: string;
  matchedKeyword?: string;
  details: string;
}

export function matchesMerchantKeyword(description: string, keyword: string): boolean {
  const desc = (description || '').toLowerCase();
  const kw = (keyword || '').toLowerCase().trim();
  if (!desc || !kw) return false;

  // Check which department modifiers exist on transaction description
  const isGasDesc = /(?:gas|gasoline|fuel|pump|petrol|diesel|whse gas|stn gas|gas station|service station)/i.test(desc);
  const isEatsDesc = /(?:eats|food delivery)/i.test(desc);
  const isPharmDesc = /(?:pharmacy|rx\b|minuteclinic|optical|optometry)/i.test(desc);
  const isCarwashDesc = /(?:car wash|carwash|oil change|lube)/i.test(desc);

  // Check which department modifier is targeted by the rule keyword
  const kwHasGas = /(?:gas|gasoline|fuel|pump|petrol|diesel)/i.test(kw);
  const kwHasEats = /(?:eats)/i.test(kw);
  const kwHasPharm = /(?:pharmacy|rx\b|minuteclinic|optical|optometry)/i.test(kw);
  const kwHasCarwash = /(?:car wash|carwash|oil change|lube)/i.test(kw);

  // 1. If rule keyword specifically targets a sub-department:
  if (kwHasGas) {
    const baseKw = kw.replace(/(?:gas|gasoline|fuel|pump|petrol|diesel)/gi, '').trim();
    return (baseKw ? desc.includes(baseKw) : true) && isGasDesc;
  }
  if (kwHasEats) {
    const baseKw = kw.replace(/(?:eats)/gi, '').trim();
    return (baseKw ? desc.includes(baseKw) : true) && isEatsDesc;
  }
  if (kwHasPharm) {
    const baseKw = kw.replace(/(?:pharmacy|rx\b|minuteclinic|optical|optometry)/gi, '').trim();
    return (baseKw ? desc.includes(baseKw) : true) && isPharmDesc;
  }
  if (kwHasCarwash) {
    const baseKw = kw.replace(/(?:car wash|carwash|oil change|lube)/gi, '').trim();
    return (baseKw ? desc.includes(baseKw) : true) && isCarwashDesc;
  }

  // 2. If rule keyword is a base merchant WITHOUT a sub-department modifier:
  // (e.g. 'costco', 'kroger', 'safeway', 'sams club', 'walmart', 'uber', 'target', 'cvs')
  // Dynamic rule: A base merchant rule MUST NOT match transactions that belong to a distinct specialized sub-department!
  const matchesKw =
    kw.length <= 4
      ? new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(desc)
      : desc.includes(kw);

  if (matchesKw) {
    // If the transaction has a fuel modifier, do NOT match the general store rule
    if (isGasDesc) return false;
    // If the transaction has an 'eats' modifier, do NOT match the general rideshare rule
    if (isEatsDesc) return false;
    // If the transaction has pharmacy modifier, do NOT match general retail rule if base is big-box
    if (isPharmDesc && /(?:target|walmart|kroger|costco|safeway)/i.test(kw)) return false;
    return true;
  }

  return false;
}

export function isRepeatTransferCadence(tx: any, allTransactions: any[] = []): boolean {
  if (!tx || !allTransactions || allTransactions.length < 2) return false;

  const txAmount = Math.abs(Number(tx.amount) || 0);
  if (txAmount === 0) return false;

  const desc = (tx.description || tx.name || '').toLowerCase();
  const cleanName = cleanTransactionName(tx.description || tx.name || '');

  // Find all other matching transfers with similar amount and similar description/recipient
  const matches = allTransactions.filter((t) => {
    if (t.id === tx.id) return false;
    const amt = Math.abs(Number(t.amount) || 0);
    // Amount match: exact or within $1.00 / 2%
    const isSameAmount = Math.abs(amt - txAmount) <= 1.00 || Math.abs(amt - txAmount) / Math.max(txAmount, 1) <= 0.02;
    if (!isSameAmount) return false;

    const tDesc = (t.description || t.name || '').toLowerCase();
    const tCleanName = cleanTransactionName(t.description || t.name || '');

    // Description or name match
    const nameMatch =
      cleanName === tCleanName ||
      desc.includes(tCleanName.toLowerCase()) ||
      tDesc.includes(cleanName.toLowerCase()) ||
      (cleanName.length > 3 && tCleanName.length > 3 && cleanName.slice(0, 5) === tCleanName.slice(0, 5));

    return nameMatch;
  });

  if (matches.length === 0) return false;

  // Collect dates
  const dates = [tx, ...matches]
    .map((t) => (t.date ? new Date(t.date.includes('T') ? t.date : `${t.date}T12:00:00`) : null))
    .filter((d): d is Date => d !== null && !isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime());

  if (dates.length < 2) return false;

  // 1. Occurs across 2 or more distinct months
  const distinctMonths = new Set(dates.map((d) => `${d.getFullYear()}-${d.getMonth()}`)).size;
  if (distinctMonths >= 2) return true;

  // 2. Regular cadence intervals (5-9 days, 12-16 days, or 25-35 days apart)
  for (let i = 1; i < dates.length; i++) {
    const diffDays = Math.abs(dates[i].getTime() - dates[i - 1].getTime()) / (1000 * 60 * 60 * 24);
    if ((diffDays >= 5 && diffDays <= 9) || (diffDays >= 12 && diffDays <= 16) || (diffDays >= 25 && diffDays <= 35)) {
      return true;
    }
  }

  return false;
}

export function isUnsureTransaction(
  tx: any,
  learnedRules: Array<{ keyword: string; category: string }> = [],
  allTransactions: any[] = []
): boolean {
  if (!tx) return true;

  const resolved = resolveTransactionCategory(tx, learnedRules);
  if (resolved === 'Needs Review') {
    return true;
  }

  if (tx.needsReview || tx.isUnsure) {
    return true;
  }

  return false;
}

export function getAutoTagMetadata(
  tx: any,
  learnedRules: Array<{ keyword: string; category: string }> = [],
  allTransactions: any[] = []
): AutoTagInfo {
  if (!tx) {
    return {
      isAutoTagged: false,
      type: 'needs_review',
      label: 'Needs Review',
      badgeClass: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
      details: 'Unclassified transaction',
    };
  }

  const desc = (tx.description || tx.name || '').toLowerCase();
  const category = normalizeCategory(tx.category);

  // 1. Check if it matches any user-learned rule
  const validRules = sanitizeLearnedRulesList(learnedRules);
  const sortedRules = [...validRules].sort((a, b) => (b.keyword?.length || 0) - (a.keyword?.length || 0));
  const matchedRule = sortedRules.find((r) => r && r.keyword && matchesMerchantKeyword(desc, r.keyword));

  if (matchedRule) {
    return {
      isAutoTagged: true,
      type: 'learned',
      label: `Learned: ${matchedRule.keyword}`,
      matchedKeyword: matchedRule.keyword,
      badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
      details: `Intelligently tagged by your learned algorithm rule for "${matchedRule.keyword}"`,
    };
  }

  // 2. Unsure / Needs Review check (Unclassified, one-off transfer, ambiguous description, or explicitly Needs Review)
  if (isUnsureTransaction(tx, learnedRules, allTransactions) || category === 'Needs Review') {
    return {
      isAutoTagged: false,
      type: 'needs_review',
      label: 'Needs Review',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      details: 'Transfers and uncertain expenses requiring review or manual category verification.',
    };
  }

  // 3. 'Other' category (Valid category for non-recurring costs like CPA, legal fees, or misc expenses)
  if (category === 'Other') {
    return {
      isAutoTagged: true,
      type: 'heuristic',
      label: 'Other',
      badgeClass: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
      details: 'Categorized as Other (Non-recurring costs, CPA fees, or misc expenses)',
    };
  }

  // 4. Otherwise, it was auto-tagged by built-in pattern heuristics
  let heuristicDetails = `Intelligently auto-tagged by smart merchant pattern heuristics as ${category}`;
  if (/(?:gas|gasoline|fuel|pump|petrol|diesel|whse gas|stn gas|gas station)\b/i.test(desc)) {
    heuristicDetails = `Intelligently differentiated as Fuel & Gas Station purchase (Transportation)`;
  } else if (/(?:uber\s*eats|doordash|grubhub|postmates)/i.test(desc)) {
    heuristicDetails = `Intelligently differentiated as Food Delivery & Dining (Dining)`;
  } else if (/(?:pharmacy|rx\b|minuteclinic|optical)/i.test(desc)) {
    heuristicDetails = `Intelligently differentiated as Pharmacy & Healthcare (Health)`;
  }

  return {
    isAutoTagged: true,
    type: 'heuristic',
    label: 'Auto-Tagged',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    details: heuristicDetails,
  };
}

export function isTaxDeductibleCategory(category: string | null | undefined): {
  isTaxDeductible: boolean;
  schedule: string;
  label: string;
} {
  const cat = normalizeCategory(category);
  if (cat === 'Rental Property Expenses') {
    return {
      isTaxDeductible: true,
      schedule: 'Schedule E',
      label: 'Rental Expense (100% Deductible on Schedule E)',
    };
  }
  if (cat === 'Utilities') {
    return {
      isTaxDeductible: true,
      schedule: 'Sched E / Office',
      label: 'Utilities (Deductible for Rental Units / Home Office)',
    };
  }
  if (cat === 'Transportation') {
    return {
      isTaxDeductible: true,
      schedule: 'Sched C / Mileage',
      label: 'Transportation & Business Mileage',
    };
  }
  if (cat === 'Taxes') {
    return {
      isTaxDeductible: true,
      schedule: 'Sched A / Sched E',
      label: 'Taxes (State, Local, Property Taxes / SALT or Sched E)',
    };
  }
  if (cat === 'Health / Beauty') {
    return {
      isTaxDeductible: true,
      schedule: 'Schedule A',
      label: 'Medical Expenses (Deductible > 7.5% AGI)',
    };
  }
  if (cat === 'Charity') {
    return {
      isTaxDeductible: true,
      schedule: 'Schedule A',
      label: 'Charitable Donation (Deductible on Schedule A)',
    };
  }
  return {
    isTaxDeductible: false,
    schedule: 'Personal',
    label: 'Personal Non-Deductible Expense',
  };
}

export function getCategoryStyle(category: string | null | undefined): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  const cat = normalizeCategory(category);
  const neutralBadge = {
    bg: 'bg-[var(--pf-surface-alt)]',
    text: 'text-[var(--pf-ink-sec)]',
    border: 'border-[var(--pf-border)]',
  };
  switch (cat) {
    case 'Groceries':
      return { ...neutralBadge, dot: '#64B88E' };
    case 'Dining':
      return { ...neutralBadge, dot: '#D9A760' };
    case 'Rent':
      return { ...neutralBadge, dot: '#5C9CE6' };
    case 'Rental Property Expenses':
      return { ...neutralBadge, dot: '#7C85C9' };
    case 'Subscriptions':
      return { ...neutralBadge, dot: '#4FA8A6' };
    case 'Entertainment':
      return { ...neutralBadge, dot: '#8B93D4' };
    case 'Transportation':
      return { ...neutralBadge, dot: '#6DA39D' };
    case 'Travel':
      return { ...neutralBadge, dot: '#9B82C9' };
    case 'Shopping':
      return { ...neutralBadge, dot: '#C88B6E' };
    case 'Health / Beauty':
    case 'Health' as any:
      return { ...neutralBadge, dot: '#5CA99C' };
    case 'Investment':
      return { ...neutralBadge, dot: '#5C9CE6' };
    case 'Transfers':
      return { ...neutralBadge, dot: '#8E959C' };
    case 'Utilities':
      return { ...neutralBadge, dot: '#A1A6AB' };
    case 'Taxes':
      return { ...neutralBadge, dot: '#E07A70' };
    case 'Charity':
      return { ...neutralBadge, dot: '#64B88E' };
    case 'Needs Review':
      return { bg: 'bg-[var(--pf-ochre-bg)]', text: 'text-[var(--pf-ochre-ink)]', border: 'border-[var(--pf-ochre)]/30', dot: '#D9A760' };
    case 'Other':
    default:
      return { ...neutralBadge, dot: '#747A80' };
  }
}

export function getCategoryPieColor(categoryName: string, fallbackIdx: number = 0): string {
  const style = getCategoryStyle(categoryName);
  return style ? style.dot : '#71717A';
}

export interface TransactionSplitRecord {
  id?: string;
  transactionId?: string;
  category: string;
  amount: number;
  note?: string;
}

/**
 * Pure helper that expands any transaction present in `splitsMap` into virtual
 * child category rows (IDs `${tx.id}__split_${i}`), preserving `date`, `accountId`,
 * and original sign while leaving unsplit transactions untouched.
 */
export function applyTransactionSplits<T extends Record<string, any>>(
  transactions: T[],
  splitsMap?: Record<string, TransactionSplitRecord[]> | null
): Array<T & { isSplitChild?: boolean; parentTransactionId?: string; splitNote?: string }> {
  if (!Array.isArray(transactions) || transactions.length === 0) return [];
  if (!splitsMap || typeof splitsMap !== 'object') return transactions;

  const out: Array<T & { isSplitChild?: boolean; parentTransactionId?: string; splitNote?: string }> = [];
  for (const tx of transactions) {
    if (!tx || typeof tx !== 'object') continue;
    const txId = String(tx.id ?? '');
    const splits = txId ? splitsMap[txId] : undefined;
    if (!Array.isArray(splits) || splits.length === 0) {
      out.push(tx);
      continue;
    }

    const origAmount = Number(tx.amount) || 0;
    const origSign = origAmount < 0 ? -1 : 1;
    const totalSplitAbs = splits.reduce((sum, s) => sum + Math.abs(Number(s?.amount) || 0), 0);
    if (totalSplitAbs <= 0) {
      out.push(tx);
      continue;
    }

    const scale = Math.abs(origAmount) > 0 ? Math.abs(origAmount) / totalSplitAbs : 1;
    splits.forEach((s, i) => {
      const rawSplitAbs = Math.abs(Number(s?.amount) || 0);
      if (rawSplitAbs <= 0) return;
      const signedAmount = Number((origSign * rawSplitAbs * scale).toFixed(2));
      out.push({
        ...tx,
        id: `${txId}__split_${i}`,
        amount: signedAmount,
        category: normalizeCategory(s.category),
        isSplitChild: true,
        parentTransactionId: txId,
        splitNote: s.note,
      });
    });
  }
  return out;
}
