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
export function isTrueIncomeTransaction(tx: { amount: number; description?: string; name?: string; category?: string }): boolean {
  if (Number(tx.amount) <= 0) return false;
  const desc = (tx.description || tx.name || '').toLowerCase();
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
export function isTransferTransaction(tx: { description?: string; name?: string; category?: string }): boolean {
  const desc = (tx.description || tx.name || '').toLowerCase();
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
    'transfer',
    'payoff',
    'mutual fund',
    'security purchase',
    'fidelity purchase',
    'vanguard purchase',
    'schwab purchase',
    'buy stock',
    'stock purchase',
    'investment purchase',
    'purchase of stock',
    'reinvest',
    're-invest',
    'reinvestment',
    'buy asset',
    'buy share',
    'share purchase',
    'purchase of share',
    'share buy',
    'security buy',
    'buy security',
    'purchase security',
    'fidelity investment',
    'vanguard investment',
    'schwab investment',
  ];

  if (
    cat.includes('transfer') ||
    cat.includes('payment') ||
    cat.includes('transfers') ||
    cat.includes('investment') ||
    cat.includes('brokerage') ||
    cat.includes('securities')
  ) {
    return true;
  }

  for (const kw of transferKeywords) {
    if (desc.includes(kw)) return true;
  }

  return false;
}

/**
 * Automatically scans all transactions for matching opposite-sign pairs on close dates
 * or with related transaction IDs to identify internal transfers (e.g. transfers between accounts, credit card payments, brokerage cash moves).
 * Hardened with strict safety boundaries to prevent false positives for unrelated consumer transactions.
 */
export function identifyInternalTransfersAndDuplicates(transactions: any[]): Set<string> {
  const transferIds = new Set<string>();
  const rawTxs = [...(transactions || [])];

  const getBaseId = (id: string) => {
    if (!id) return '';
    return String(id).replace(/_(?:checking|savings|investment|credit|depository|brokerage|local|import|cc)$/i, '');
  };

  // Strong indicators that a transaction is an external consumer transaction (NEVER an internal transfer)
  const consumerMerchants = [
    'starbucks', 'whole foods', 'trader joe', 'netflix', 'amazon', 'target', 'walmart', 'costco',
    'mcdonald', 'uber', 'lyft', 'chevron', 'shell', 'con edison', 'verizon', 'comcast', 'spotify',
    'itunes', 'apple.com', 'hulu', 'google', 'sweetgreen', 'chipotle', 'eats', 'shop', 'store', 'pub',
    'cafe', 'restaurant', 'diner', 'pizza', 'taxi', 'market', 'grocer', 'gas', 'station', 'bill'
  ];

  // Positive transfer / payroll descriptors
  const transferIndicators = [
    'transfer', 'tfr', 'xfer', 'payoff', 'payment', 'payout', 'brokerage', 'fidelity', 'vanguard',
    'schwab', 'investment', 'deposit', 'withdrawal', 'ira', '401k', 'payroll', 'direct dep', 'internal'
  ];

  for (let i = 0; i < rawTxs.length; i++) {
    const tx1 = rawTxs[i];
    const id1 = tx1.id || tx1.transaction_id;
    if (!id1) continue;
    const amount1 = Number(tx1.amount);
    if (isNaN(amount1) || amount1 === 0) continue;

    const desc1 = (tx1.description || tx1.name || '').toLowerCase();
    const cat1 = (tx1.category || '').toLowerCase();

    // Skip if it is clearly an external consumer transaction
    const isConsumer1 = consumerMerchants.some(m => desc1.includes(m));

    for (let j = i + 1; j < rawTxs.length; j++) {
      const tx2 = rawTxs[j];
      const id2 = tx2.id || tx2.transaction_id;
      if (!id2) continue;
      const amount2 = Number(tx2.amount);
      if (isNaN(amount2) || amount2 === 0) continue;

      const desc2 = (tx2.description || tx2.name || '').toLowerCase();
      const cat2 = (tx2.category || '').toLowerCase();

      // Skip if either leg is clearly an external consumer transaction
      const isConsumer2 = consumerMerchants.some(m => desc2.includes(m));
      if (isConsumer1 || isConsumer2) continue;

      // 1. Check if they are opposite signs of the same absolute value
      const isOppositeSignSameAmount = Math.abs(amount1) === Math.abs(amount2) && (amount1 * amount2 < 0);
      if (!isOppositeSignSameAmount) continue;
      
      // 2. Check if dates are within 2 days of each other
      let isCloseDate = false;
      if (tx1.date && tx2.date) {
        const d1 = new Date(tx1.date);
        const d2 = new Date(tx2.date);
        if (!isNaN(d1.getTime()) && !isNaN(d2.getTime())) {
          const diffDays = Math.abs(d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24);
          isCloseDate = diffDays <= 2;
        }
      }

      // 3. Compare Transaction IDs
      const baseId1 = getBaseId(id1);
      const baseId2 = getBaseId(id2);
      const hasRelatedIds = baseId1 && baseId2 && (baseId1 === baseId2 || String(id1).includes(String(id2)) || String(id2).includes(String(id1)));

      // 4. Category and name indicators
      const hasTransferCategory = cat1.includes('transfer') || cat2.includes('transfer') || cat1.includes('payment') || cat2.includes('payment') || cat1.includes('transfers') || cat2.includes('transfers');
      const hasTransferKeywords = transferIndicators.some(k => desc1.includes(k) || desc2.includes(k));

      // We only consider it an internal transfer if:
      // A. They share a related/similar transaction ID (highly secure bank-matching!)
      // B. OR they have a transfer category or transfer keywords AND their dates are close
      // This strictly prevents matching random unrelated consumer transactions of the same amount (e.g., $10 coffee vs $10 refund)
      if (hasRelatedIds || (isCloseDate && (hasTransferCategory || hasTransferKeywords))) {
        transferIds.add(id1);
        transferIds.add(id2);
      }
    }
  }

  return transferIds;
}

export function calculateCategorySpending(
  transactions: any[],
  timeframe: 'current_month' | '3M' | '6M' | '1Y' | 'YTD' | 'all' = 'current_month',
  hiddenAccountsMap: Record<string, boolean> = {}
) {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Find all internal transfers using our utility
  const internalTransferIds = identifyInternalTransfersAndDuplicates(transactions);

  const filtered = (transactions || []).filter((tx) => {
    const txId = tx.id || tx.transaction_id;

    // 1. Exclude hidden accounts
    if (tx.accountId && hiddenAccountsMap[tx.accountId]) return false;

    // 2. Exclude known transfers or smart-detected internal transfer pairs
    if (isTransferTransaction(tx) || (txId && internalTransferIds.has(txId))) return false;

    // 3. Date filtering based on timeframe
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

  // Group by category, supporting negative values for expenses and positive values for refunds
  const grouped: Record<string, number> = {};
  for (const tx of filtered) {
    const rawCat = tx.category || 'Other';
    const cat = rawCat.trim() || 'Other';
    const amt = Number(tx.amount);
    if (isNaN(amt)) continue;

    const desc = (tx.description || tx.name || '').toLowerCase();
    const isRefund = amt > 0 && (
      desc.includes('refund') ||
      desc.includes('reimburse') ||
      desc.includes('returned') ||
      desc.includes('return') ||
      desc.includes('cashback') ||
      desc.includes('credit') ||
      (tx.accountName && (tx.accountName.toLowerCase().includes('credit') || tx.accountName.toLowerCase().includes('card')))
    );

    if (amt < 0) {
      // Regular expense: add absolute amount to category total
      grouped[cat] = (grouped[cat] || 0) + Math.abs(amt);
    } else if (isRefund) {
      // Refund: subtract/deduct the refund amount from this spending category
      grouped[cat] = (grouped[cat] || 0) - amt;
    }
  }

  return Object.entries(grouped)
    .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
    .filter(item => item.value > 0) // Only display positive net spending categories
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
