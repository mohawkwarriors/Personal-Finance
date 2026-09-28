import { format } from 'date-fns';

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

  // Strip web addresses
  name = name.replace(/\b(?:WWW\.)?[A-Z0-9.-]+\.(?:COM|NET|ORG|IO|CO|US)(?:\/[A-Z0-9_.-]*)?/gi, '');

  // Strip store numbers, pump numbers, terminal numbers
  name = name.replace(/\s+(?:STORE|TERMINAL|PUMP|LOC|LOCATION|UNIT)\s*#?\d+/gi, '');
  name = name.replace(/\s+#\d{2,}\b/g, '');

  // Strip long numeric or hex sequences (raw card tokens, timestamps, hashes)
  name = name.replace(/\b\d{4,}\b/g, '');
  name = name.replace(/\b[A-F0-9]{8,}\b/gi, '');

  // Strip embedded and trailing dates (e.g. 09/24, 2026-09-24)
  name = name.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, '');
  name = name.replace(/\b\d{4}-\d{2}-\d{2}\b/g, '');

  // Strip trailing state codes or country codes (e.g. CA, NY, TX, US, USA)
  name = name.replace(/\s+[A-Z]{2}\s*$/i, '');
  name = name.replace(/\s+(?:USA|US)\s*$/i, '');

  // Strip trailing or leading punctuation (asterisks, hyphens, colons, slashes)
  name = name.replace(/^[\s*#\-_:;/]+|[\s*#\-_:;/]+$/g, '');
  name = name.replace(/\s{2,}/g, ' ').trim();

  // Common brand recognitions & cleanups
  const lower = name.toLowerCase();
  if (lower.includes('wholefd') || lower.includes('whole foods')) return 'Whole Foods Market';
  if (lower.includes('trader joe')) return "Trader Joe's";
  if (lower.includes('starbucks')) return 'Starbucks';
  if (lower.includes('blue bottle')) return 'Blue Bottle Coffee';
  if (lower.includes('philz')) return 'Philz Coffee';
  if (lower.includes('peet')) return "Peet's Coffee";
  if (lower.includes('amazon') || lower.includes('amzn')) return 'Amazon';
  if (lower.includes('netflix')) return 'Netflix';
  if (lower.includes('spotify')) return 'Spotify';
  if (lower.includes('uber eat')) return 'Uber Eats';
  if (lower.includes('uber') && !lower.includes('eat')) return 'Uber';
  if (lower.includes('lyft')) return 'Lyft';
  if (lower.includes('doordash')) return 'DoorDash';
  if (lower.includes('instacart')) return 'Instacart';
  if (lower.includes('target')) return 'Target';
  if (lower.includes('walmart') || lower.includes('wal-mart')) return 'Walmart';
  if (lower.includes('costco')) return 'Costco';
  if (lower.includes('chevron')) return 'Chevron';
  if (lower.includes('shell')) return 'Shell';
  if (lower.includes('exxon') || lower.includes('mobil')) return 'ExxonMobil';
  if (lower.includes('mcdonald')) return "McDonald's";
  if (lower.includes('chipotle')) return 'Chipotle';
  if (lower.includes('sweetgreen')) return 'Sweetgreen';
  if (lower.includes('payroll') || lower.includes('direct dep') || lower.includes('paycheck') || lower.includes('tech corp')) return 'Payroll / Direct Deposit';
  if (lower.includes('venmo')) return 'Venmo Transfer';
  if (lower.includes('zelle')) return 'Zelle Transfer';
  if (lower.includes('pg&e') || lower.includes('pge')) return 'PG&E Electric & Gas';
  if (lower.includes('con ed')) return 'Con Edison';
  if (lower.includes('verizon')) return 'Verizon Wireless';
  if (lower.includes('at&t') || lower.includes('att')) return 'AT&T';
  if (lower.includes('t-mobile') || lower.includes('tmobile')) return 'T-Mobile';
  if (lower.includes('comcast') || lower.includes('xfinity')) return 'Xfinity / Comcast';

  // If name became empty after stripping codes, give clean fallback
  if (!name || name.length < 2) {
    return 'Bank Transaction';
  }

  // Capitalize nicely if all uppercase or lowercase
  if (name === name.toUpperCase() || name === name.toLowerCase()) {
    name = name.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase());
  }

  return name.trim() || 'Bank Transaction';
}

/**
 * Determines if an inflow transaction is true earned/passive income (salary, payroll, dividends, interest, consulting)
 * versus an internal transfer, Zelle transfer, Venmo/CashApp, or refund.
 */
export function isTrueIncomeTransaction(tx: { amount: number; description?: string; category?: string }): boolean {
  if (Number(tx.amount) <= 0) return false;
  const desc = (tx.description || '').toLowerCase();
  const cat = (tx.category || '').toLowerCase();

  // Explicitly exclude Zelle, Venmo, CashApp, PayPal peer transfers, internal transfers, refunds
  const excludedPatterns = [
    'zelle',
    'quickpay',
    'venmo',
    'cash app',
    'cashapp',
    'paypal transfer',
    'internal transfer',
    'online transfer',
    'acct xfer',
    'funds transfer',
    'transfer from',
    'transfer to',
    'tfr from',
    'tfr to',
    'mobile deposit transfer',
    'refund',
    'reimbursement',
    'return deposit',
    'atm deposit',
    'adjustment',
  ];

  for (const pattern of excludedPatterns) {
    if (desc.includes(pattern)) {
      return false;
    }
  }

  // Check positive indicators of income
  const incomeKeywords = [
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
    'consulting',
    'bonus',
    'wages',
    'compensation',
    'distribution',
  ];

  if (cat === 'income' || cat === 'salary' || cat === 'dividends') {
    return true;
  }

  for (const kw of incomeKeywords) {
    if (desc.includes(kw)) return true;
  }

  // If amount is significant and category isn't transfer or zelle
  if (Number(tx.amount) >= 500 && !desc.includes('transfer') && !desc.includes('zelle')) {
    return true;
  }

  return false;
}

/**
 * Determines if a transaction is an internal transfer or credit card payoff
 * (which shouldn't count as real consumer category spending).
 */
export function isTransferTransaction(tx: { description?: string; category?: string }): boolean {
  const desc = (tx.description || '').toLowerCase();
  const cat = (tx.category || '').toLowerCase();

  const transferKeywords = [
    'credit card payment',
    'payment to chase',
    'payment to amex',
    'payment to citi',
    'payment to discover',
    'payment to capital one',
    'payment to apple',
    'card payment',
    'online payment',
    'auto payment',
    'autopay',
    'internal transfer',
    'online transfer',
    'acct xfer',
    'funds transfer',
    'transfer from',
    'transfer to',
    'tfr from',
    'tfr to',
    'account transfer',
    'credit card payoff',
    'stripe payout',
    'payment received',
  ];

  if (cat.includes('transfer') || cat.includes('payment')) {
    return true;
  }

  for (const kw of transferKeywords) {
    if (desc.includes(kw)) return true;
  }

  return false;
}

export function calculateCategorySpending(
  transactions: any[],
  timeframe: 'current_month' | '3M' | '6M' | '1Y' | 'YTD' | 'all' = 'current_month',
  hiddenAccountsMap: Record<string, boolean> = {}
) {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  const filtered = transactions.filter((tx) => {
    // 1. Must be an expense (amount < 0)
    if (Number(tx.amount) >= 0) return false;

    // 2. Exclude hidden accounts
    if (tx.accountId && hiddenAccountsMap[tx.accountId]) return false;

    // 3. Exclude internal transfers and credit card payments
    if (isTransferTransaction(tx)) return false;

    // 4. Date filtering based on timeframe
    if (!tx.date) return true;
    const txDate = new Date(tx.date.includes('T') ? tx.date : `${tx.date}T12:00:00`);
    if (isNaN(txDate.getTime())) return true;

    if (timeframe === 'current_month') {
      return txDate.getMonth() === currentMonth && txDate.getFullYear() === currentYear;
    } else if (timeframe === '3M') {
      const threeMonthsAgo = new Date(currentYear, currentMonth - 3, 1);
      return txDate >= threeMonthsAgo;
    } else if (timeframe === '6M') {
      const sixMonthsAgo = new Date(currentYear, currentMonth - 6, 1);
      return txDate >= sixMonthsAgo;
    } else if (timeframe === '1Y') {
      const oneYearAgo = new Date(currentYear - 1, currentMonth, 1);
      return txDate >= oneYearAgo;
    } else if (timeframe === 'YTD') {
      return txDate.getFullYear() === currentYear;
    }

    return true;
  });

  // Group by category
  const grouped: Record<string, number> = {};
  for (const tx of filtered) {
    const rawCat = tx.category || 'Other';
    const cat = rawCat.trim() || 'Other';
    grouped[cat] = (grouped[cat] || 0) + Math.abs(Number(tx.amount));
  }

  return Object.entries(grouped)
    .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
    .sort((a, b) => b.value - a.value);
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
  hiddenAccountsMap: Record<string, boolean> = {}
): RecurringObligation[] {
  const RECURRING_KEYWORDS = [
    { pattern: /rent|lease|housing|apartment|mortgage/i, category: 'Housing', defaultName: 'Housing / Rent / Mortgage' },
    { pattern: /electric|power|pge|pg&e|utility|water|gas|con edison|sewer|trash/i, category: 'Utilities', defaultName: 'Electric & Utilities' },
    { pattern: /comcast|xfinity|spectrum|internet|fiber|verizon|at&t|t-mobile|mobile|wifi/i, category: 'Utilities', defaultName: 'Internet & Phone' },
    { pattern: /netflix|spotify|hbo|hulu|disney|apple\.com|youtube|prime|paramount|peacock|nyt|max/i, category: 'Entertainment', defaultName: 'Streaming & Media' },
    { pattern: /geico|state farm|allstate|progressive|insurance|kaiser|anthem/i, category: 'Insurance', defaultName: 'Insurance Premium' },
    { pattern: /gym|equinox|fitness|planet fitness|24 hour|ymca|peloton|orange theory/i, category: 'Health', defaultName: 'Fitness Membership' },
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

  for (const tx of transactions) {
    if (Number(tx.amount) >= 0) continue;
    if (tx.accountId && hiddenAccountsMap[tx.accountId]) continue;
    if (isTransferTransaction(tx)) continue;

    const desc = tx.description || '';
    const rawName = cleanTransactionName(desc);
    if (!rawName || rawName === 'Bank Transaction') continue;

    const key = rawName.toLowerCase();
    const amt = Math.abs(Number(tx.amount));
    const txDate = tx.date ? new Date(tx.date) : new Date();

    if (!merchantGroups[key]) {
      merchantGroups[key] = {
        txs: [],
        totalAmount: 0,
        lastDate: txDate,
        accountName: tx.accountName || 'Bank Account',
        category: tx.category || 'Other',
      };
    }

    merchantGroups[key].txs.push(tx);
    merchantGroups[key].totalAmount += amt;
    if (txDate > merchantGroups[key].lastDate) {
      merchantGroups[key].lastDate = txDate;
      merchantGroups[key].accountName = tx.accountName || merchantGroups[key].accountName;
    }
  }

  const results: RecurringObligation[] = [];
  let index = 1;

  for (const [key, group] of Object.entries(merchantGroups)) {
    const count = group.txs.length;
    const avgAmount = group.totalAmount / count;
    const latestTx = group.txs[0];

    const matchedKeyword = RECURRING_KEYWORDS.find((k) => k.pattern.test(key) || k.pattern.test(latestTx.description || ''));

    // Check if category is explicitly variable dining/shopping/gas
    const isVariableSpending = VARIABLE_CATEGORIES_TO_EXCLUDE.some((pat) => pat.test(latestTx.category || '') || pat.test(key));

    // True recurring condition:
    // 1. Matches explicit recurring pattern (rent, utility, insurance, streaming, cloud, gym, internet)
    // 2. OR is high amount housing/lease (> $500 with rent/mortgage keywords)
    // 3. OR occurs in multiple distinct months with consistent amounts (and NOT variable dining/shopping)
    const distinctMonths = new Set(group.txs.map((t) => (t.date ? t.date.slice(0, 7) : ''))).size;
    const isRecurring =
      matchedKeyword !== undefined ||
      (!isVariableSpending && distinctMonths >= 2 && count >= 2) ||
      (avgAmount >= 400 && (key.includes('rent') || key.includes('mortgage') || key.includes('lease') || key.includes('hoa')));

    if (isRecurring) {
      const dayOfMonth = group.lastDate.getDate();
      const ordinal = dayOfMonth === 1 ? '1st' : dayOfMonth === 2 ? '2nd' : dayOfMonth === 3 ? '3rd' : `${dayOfMonth}th`;

      let category = matchedKeyword?.category || group.category || 'Other';
      if (category === 'Other' && avgAmount >= 1000) category = 'Housing';

      let displayName = cleanTransactionName(latestTx.description || key);
      if (matchedKeyword && displayName.length < 3) displayName = matchedKeyword.defaultName;

      results.push({
        id: `auto-rec-${index++}`,
        name: displayName,
        category,
        amount: Number(avgAmount.toFixed(2)),
        frequency: 'Monthly',
        dueDay: ordinal,
        paidFrom: group.accountName,
        logoBg: category === 'Housing' ? 'bg-emerald-500/10 text-emerald-400' : category === 'Utilities' ? 'bg-cyan-500/10 text-cyan-400' : 'bg-purple-500/10 text-purple-400',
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
