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
  else if ((lower.includes('h-e-b') || lower.includes('heb')) && isFuel) brandName = 'H-E-B Fuel';
  else if (lower.includes('h-e-b') || lower.includes('heb')) brandName = 'H-E-B';
  else if (lower.includes('meijer') && isFuel) brandName = 'Meijer Gas';
  else if (lower.includes('meijer')) brandName = 'Meijer';
  else if ((lower.includes("bj's") || lower.includes('bjs')) && isFuel) brandName = "BJ's Gas";
  else if (lower.includes("bj's") || lower.includes('bjs')) brandName = "BJ's Wholesale";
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
  else if (lower.includes('cvs') && isPharm) brandName = 'CVS Pharmacy';
  else if (lower.includes('cvs')) brandName = 'CVS';
  else if (lower.includes('walgreens') && isPharm) brandName = 'Walgreens Pharmacy';
  else if (lower.includes('walgreens')) brandName = 'Walgreens';
  else if (lower.includes('uber') && isEats) brandName = 'Uber Eats';
  else if (lower.includes('uber')) brandName = 'Uber';
  else if (lower.includes('lyft')) brandName = 'Lyft';
  else if (lower.includes('doordash')) brandName = 'DoorDash';
  else if (lower.includes('instacart')) brandName = 'Instacart';
  else if (lower.includes('chevron')) brandName = 'Chevron';
  else if (lower.includes('shell')) brandName = 'Shell';
  else if (lower.includes('exxon') || (/\bmobil\b/i.test(lower) && !/\bmobile\b/i.test(lower))) brandName = 'ExxonMobil';
  else if (lower.includes('speedway')) brandName = 'Speedway Gas';
  else if (lower.includes('valero')) brandName = 'Valero Gas';
  else if (lower.includes('arco')) brandName = 'Arco Gas';
  else if (lower.includes('bp') && isFuel) brandName = 'BP Gas';
  else if (lower.includes('quiktrip') || lower.includes('qt')) brandName = 'QuikTrip Gas';
  else if (lower.includes('buc-ee') || lower.includes('bucees')) brandName = "Buc-ee's";
  else if (lower.includes('mcdonald')) brandName = "McDonald's";
  else if (lower.includes('chipotle')) brandName = 'Chipotle';
  else if (lower.includes('sweetgreen')) brandName = 'Sweetgreen';
  else if (lower.includes('payroll') || lower.includes('direct dep') || lower.includes('paycheck') || lower.includes('tech corp')) brandName = 'Payroll / Direct Deposit';
  else if (lower.includes('venmo')) brandName = 'Venmo Transfer';
  else if (lower.includes('zelle')) brandName = 'Zelle Transfer';
  else if (lower.includes('pg&e') || lower.includes('pge')) brandName = 'PG&E Electric & Gas';
  else if (lower.includes('con ed')) brandName = 'Con Edison';
  else if (lower.includes('verizon')) brandName = 'Verizon Wireless';
  else if (lower.includes('at&t') || lower.includes('att')) brandName = 'AT&T';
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
export function isTransferTransaction(tx: { id?: string; transaction_id?: string; description?: string; name?: string; category?: string }): boolean {
  const desc = (tx.description || tx.name || '').toLowerCase();
  const cat = (tx.category || '').toLowerCase();

  // 1. Always treat investment/brokerage purchases and credit card bill payoffs as transfers
  const hardTransferKeywords = [
    'credit card payment',
    'payment to chase',
    'payment to amex',
    'payment to citi',
    'payment to discover',
    'payment to capital one',
    'payment to apple',
    'card payment',
    'credit card payoff',
    'payment thank you',
    'payment - thank you',
    'payment received',
    'amex epayment',
    'chase credit crd',
    'citi card online',
    'internal transfer',
    'acct xfer',
    'transfer from',
    'transfer to',
    'tfr from',
    'tfr to',
    'account transfer',
    'stripe payout',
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
    cat.includes('investment') ||
    cat.includes('brokerage') ||
    cat.includes('securities')
  ) {
    return true;
  }

  for (const kw of hardTransferKeywords) {
    if (desc.includes(kw)) return true;
  }

  // 2. If the transaction has been resolved/assigned to a concrete spending category
  // (e.g., 'Rent', 'Utilities', 'Charity', 'Dining', 'Groceries', etc.), it is NOT a transfer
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
  if (cat === 'transfers' || cat === 'transfer' || cat.includes('payment')) {
    return true;
  }

  const softTransferKeywords = [
    'online transfer',
    'funds transfer',
    'transfer',
    'payoff',
  ];

  for (const kw of softTransferKeywords) {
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
  hiddenAccountsMap: Record<string, boolean> = {},
  accounts: any[] = [],
  classifications: Record<string, string> = {}
) {
  // Find all internal transfers using our utility
  const internalTransferIds = identifyInternalTransfersAndDuplicates(transactions);

  // Step 1: Filter to eligible spend transactions (100% parity with MonthlyTransactionsCard & MonthlyExpenseTaggingModal)
  const eligibleCandidates = (transactions || []).filter((tx) => {
    const txId = tx.id || tx.transaction_id;

    // 1. Exclude hidden accounts
    if (tx.accountId && hiddenAccountsMap[tx.accountId]) return false;

    // 2. Exclude smart-detected internal transfer pairs
    if (txId && internalTransferIds.has(txId)) return false;

    // 3. Must pass isEligibleSpendTransaction
    if (!isEligibleSpendTransaction(tx, accounts, classifications)) return false;

    // 4. Exclude items explicitly categorized as 'Transfers' (e.g. non-expense P2P transfers)
    const resolvedCat = resolveTransactionCategory(tx);
    if (resolvedCat === 'Transfers') return false;

    return true;
  });

  // Deduplicate same-day opposite-sign transfer pairs just like MonthlyTransactionsCard
  const toExclude = new Set<string>();
  for (let i = 0; i < eligibleCandidates.length; i++) {
    const tx1 = eligibleCandidates[i];
    const id1 = tx1.id || tx1.transaction_id;
    if (!id1 || toExclude.has(id1)) continue;
    const isTx1Transfer = isTransferTransaction(tx1) || tx1.category === 'Transfers';
    if (!isTx1Transfer) continue;

    for (let j = i + 1; j < eligibleCandidates.length; j++) {
      const tx2 = eligibleCandidates[j];
      const id2 = tx2.id || tx2.transaction_id;
      if (!id2 || toExclude.has(id2)) continue;
      const isTx2Transfer = isTransferTransaction(tx2) || tx2.category === 'Transfers';
      if (!isTx2Transfer) continue;

      const sameAmount = Math.abs(Number(tx1.amount)) === Math.abs(Number(tx2.amount));
      const oppositeSigns = Number(tx1.amount) * Number(tx2.amount) < 0;
      const sameDate = tx1.date === tx2.date;

      if (sameAmount && oppositeSigns && sameDate) {
        const positiveLegId = Number(tx1.amount) > 0 ? id1 : id2;
        toExclude.add(positiveLegId);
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
    } else if (timeframe === '1Y') {
      const oneYearStart = new Date(targetYear, targetMonth - 11, 1);
      return txDate >= oneYearStart && txDate <= endOfTargetMonth;
    } else if (timeframe === 'YTD') {
      return txDate.getFullYear() === targetYear && txDate <= endOfTargetMonth;
    }

    return true;
  });

  // Group by category, supporting negative values for expenses and positive values for refunds
  const grouped: Record<string, number> = {};
  for (const tx of filtered) {
    const resolvedCat = resolveTransactionCategory(tx);
    const assignedCat = (resolvedCat === 'Needs Review' || isUnsureTransaction(tx)) ? 'Needs Review' : resolvedCat;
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
      grouped[assignedCat] = (grouped[assignedCat] || 0) + Math.abs(amt);
    } else if (isRefund) {
      // Refund: subtract/deduct the refund amount from this spending category
      grouped[assignedCat] = (grouped[assignedCat] || 0) - amt;
    }
  }

  return Object.entries(grouped)
    .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
    .filter(item => item.value > 0) // Only display positive net spending categories
    .sort((a, b) => b.value - a.value);
}

export interface TrailingYearBurnRate {
  avgMonthlyBurn: number;
  fixedOutflow: number;
  variableOutflow: number;
  monthsCount: number;
  categories: Array<{
    category: string;
    total: number;
    monthlyAvg: number;
    pct: number;
  }>;
}

/**
 * Calculates accurate 1-year trailing average monthly burn rate and category outflows,
 * avoiding single-month or partial-month distortions.
 */
export function calculateTrailingYearMonthlyBurn(
  transactions: any[] = [],
  accounts: any[] = [],
  classifications: Record<string, string> = {},
  isLiveMode: boolean = false
): TrailingYearBurnRate {
  let categorySpending1Y = calculateCategorySpending(transactions, '1Y', {}, accounts, classifications);
  if (categorySpending1Y.length === 0 && (transactions || []).some((t: any) => Number(t.amount) < 0)) {
    categorySpending1Y = calculateCategorySpending(transactions, 'all', {}, accounts, classifications);
  }

  // Determine effective number of active months represented in the dataset (up to 12)
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const oneYearStart = new Date(currentYear, currentMonth - 11, 1);
  const endOfCurrentMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

  const distinctMonths = new Set<string>();
  (transactions || []).forEach((tx) => {
    if (!tx.date || Number(tx.amount) >= 0) return;
    const d = new Date(tx.date.includes('T') ? tx.date : `${tx.date}T12:00:00`);
    if (!isNaN(d.getTime()) && d >= oneYearStart && d <= endOfCurrentMonth) {
      distinctMonths.add(`${d.getFullYear()}-${d.getMonth()}`);
    }
  });

  const monthsCount = Math.max(1, Math.min(12, distinctMonths.size || 12));

  const totalYearExpenses = categorySpending1Y.reduce((sum, item) => sum + item.value, 0);
  const avgMonthlyBurn = totalYearExpenses > 0 ? totalYearExpenses / monthsCount : (isLiveMode ? 0 : 3850);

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

  const fixedYearTotal = categorySpending1Y
    .filter((item) => FIXED_CATEGORY_SET.has(item.name))
    .reduce((sum, item) => sum + item.value, 0);

  const fixedOutflow = totalYearExpenses > 0 ? fixedYearTotal / monthsCount : 0;
  const variableOutflow = Math.max(0, avgMonthlyBurn - fixedOutflow);

  const categories = categorySpending1Y
    .map((item) => ({
      category: item.name,
      total: item.value,
      monthlyAvg: item.value / monthsCount,
      pct: totalYearExpenses > 0 ? (item.value / totalYearExpenses) * 100 : 0,
    }))
    .sort((a, b) => b.monthlyAvg - a.monthlyAvg);

  return {
    avgMonthlyBurn,
    fixedOutflow,
    variableOutflow,
    monthsCount,
    categories,
  };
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
    { pattern: /rent|lease|housing|apartment|mortgage|landlord|property management|appfolio|buildium|yardi|rentpayment|bilt/i, category: 'Rent', defaultName: 'Housing / Rent / Mortgage' },
    { pattern: /electric|power|pge|pg&e|utility|water|gas|con edison|sewer|trash/i, category: 'Subscriptions', defaultName: 'Electric & Utilities' },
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

  for (const tx of transactions) {
    if (Number(tx.amount) >= 0) continue;
    if (tx.accountId && hiddenAccountsMap[tx.accountId]) continue;
    const resolvedCat = resolveTransactionCategory(tx);
    if (resolvedCat === 'Transfers' || (resolvedCat !== 'Rent' && isTransferTransaction(tx))) continue;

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
        amount: Number(effectiveAmount.toFixed(2)),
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
  if (!cat) return 'Needs Review';
  const c = cat.trim().toLowerCase();

  if (c === 'needs review' || c === 'needs_review' || c === 'needs tag' || c === 'unsure' || c === 'pending tag' || c === 'uncategorized' || c === '') return 'Needs Review';

  // 1. Rental Property Expenses (Specific to rental unit maintenance/repairs/Schedule E)
  if (c.includes('rental property') || c.includes('rental expense') || c.includes('rental repair') || c.includes('rental maint') || c.includes('schedule e')) return 'Rental Property Expenses';

  // 2. Groceries
  if (c.includes('grocer') || c.includes('supermarket') || c === 'food & groceries') return 'Groceries';

  // 3. Dining
  if (c.includes('dining') || c.includes('restaurant') || c.includes('food & drink') || c.includes('cafe') || c.includes('coffee') || c.includes('fast food') || c.includes('takeout') || c.includes('bar')) return 'Dining';

  // 4. Rent / Housing
  if (c === 'rent' || c.includes('housing') || c.includes('mortgage') || c.includes('apartment') || c.includes('lease') || c.includes('landlord') || c.includes('property management')) return 'Rent';

  // 5. Subscriptions
  if (c.includes('subscription') || c.includes('recurring') || c.includes('software')) return 'Subscriptions';

  // 6. Utilities
  if (c.includes('utilit') || c.includes('bill') || c.includes('electric') || c.includes('power') || c.includes('pge') || c.includes('pg&e') || c.includes('water') || c.includes('sewer') || c.includes('trash') || c.includes('internet') || c.includes('cable')) return 'Utilities';

  // 7. Entertainment
  if (c.includes('entertain') || c.includes('movie') || c.includes('gaming') || c.includes('recreation') || c.includes('leisure')) return 'Entertainment';

  // 8. Transportation
  if (c.includes('transport') || c.includes('auto') || c === 'car' || c.includes('gas') || c.includes('fuel') || c.includes('transit') || c.includes('parking') || c.includes('tolls') || c.includes('rideshare') || c.includes('vehicle')) return 'Transportation';

  // 9. Travel
  if (c.includes('travel') || c.includes('flight') || c.includes('hotel') || c.includes('vacation') || c.includes('lodging') || c.includes('airline')) return 'Travel';

  // 10. Shopping
  if (c.includes('shop') || c.includes('retail') || c.includes('clothing') || c.includes('apparel') || c.includes('merchandise') || c.includes('electronics') || c.includes('goods') || c.includes('store') || c.includes('home & garden') || c.includes('home improvement')) return 'Shopping';

  // 11. Health / Beauty
  if (c.includes('health') || c.includes('beauty') || c.includes('personal care') || c.includes('fitness') || c.includes('medical') || c.includes('pharmacy') || c.includes('wellness') || c.includes('salon') || c.includes('spa') || c.includes('barber') || c.includes('dental') || c.includes('vision') || c.includes('gym')) return 'Health / Beauty';

  // 12. Taxes
  if (c.includes('tax') || c.includes('irs') || c.includes('ftb') || c.includes('turbotax') || c.includes('h&r block')) return 'Taxes';

  // 13. Transfers
  if (c.includes('transfer') || c === 'zelle' || c === 'venmo' || c === 'paypal' || c === 'p2p' || c === 'cash app') return 'Transfers';

  // 14. Charity
  if (c.includes('charity') || c.includes('donation') || c.includes('nonprofit') || c.includes('non-profit') || c.includes('zakat') || c.includes('sadaqah') || c.includes('giving') || c.includes('philanthropy') || c.includes('tithe')) return 'Charity';

  // 15. Other (only for explicit other or misc strings)
  if (c === 'other' || c === 'misc' || c === 'miscellaneous') return 'Other';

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

function getCachedOverrides(): Record<string, string> {
  if (cachedOverrides !== null) return cachedOverrides;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem('finance_transaction_category_overrides');
      const parsed = raw ? JSON.parse(raw) : {};
      cachedOverrides = parsed && typeof parsed === 'object' ? parsed : {};
      return cachedOverrides;
    } catch {}
  }
  cachedOverrides = {};
  return cachedOverrides;
}

function getCachedSortedRules(): Array<{ keyword: string; category: string }> {
  if (cachedSortedLearnedRules !== null) return cachedSortedLearnedRules;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem('finance_learned_category_rules');
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        cachedSortedLearnedRules = [...parsed].sort((a, b) => (b.keyword?.length || 0) - (a.keyword?.length || 0));
        return cachedSortedLearnedRules;
      }
    } catch {}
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

  // 1. Check explicit per-transaction manual override
  const activeOverrides = overrides ?? getCachedOverrides();
  if (txId && activeOverrides && activeOverrides[txId]) {
    return normalizeCategory(activeOverrides[txId]);
  }

  // 2. Check if tx already has a specific assigned category (not Needs Review / Transfers)
  const rawCat = (tx.category || '').trim();
  const normalized = normalizeCategory(rawCat);
  if (rawCat && normalized !== 'Needs Review' && normalized !== 'Transfers') {
    return normalized;
  }

  // 3. Check user-learned rules (pre-sorted descending by keyword length)
  let sortedRules: Array<{ keyword: string; category: string }>;
  if (Array.isArray(learnedRules)) {
    let cached = sortedRulesWeakCache.get(learnedRules);
    if (!cached) {
      cached = [...learnedRules].sort((a, b) => (b.keyword?.length || 0) - (a.keyword?.length || 0));
      sortedRulesWeakCache.set(learnedRules, cached);
    }
    sortedRules = cached;
  } else {
    sortedRules = getCachedSortedRules();
  }

  if (sortedRules.length > 0) {
    const desc = (tx.description || tx.name || '').toLowerCase();
    const matched = sortedRules.find((r) => r.keyword && matchesMerchantKeyword(desc, r.keyword));
    if (matched && matched.category) {
      return normalizeCategory(matched.category);
    }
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
    localStorage.setItem('finance_transaction_category_overrides', JSON.stringify(current));
  } catch {}
}

/**
 * Determines whether a transaction should be shown in the Spending Transactions Card.
 * User requirement:
 * "for the transactions card, only include zelle / venmo transfers and credit card expenses. not transfers to buy stocks or dividends (that should go under income tab)"
 */
export function isEligibleSpendTransaction(
  tx: any,
  accounts: any[] = [],
  classifications: Record<string, string> = {},
  options: { includeVanguardInvestments?: boolean } = {}
): boolean {
  if (!tx) return false;

  const desc = (tx.description || tx.name || '').toLowerCase();
  const rawCat = (tx.category || '').toLowerCase();
  const rawAcc = (tx.accountName || '').toLowerCase();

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
    desc.includes('employer')
  ) {
    return false;
  }

  // 2. Exclude transfers to buy stocks / investment brokerages
  if (
    (!options?.includeVanguardInvestments && desc.includes("vanguard")) ||
    desc.includes('fidelity') ||
    desc.includes('schwab') ||
    desc.includes('charles schwab') ||
    desc.includes('robinhood') ||
    desc.includes('coinbase') ||
    desc.includes('brokerage') ||
    desc.includes('buy stock') ||
    desc.includes('stock purchase') ||
    desc.includes('stocks') ||
    desc.includes('investment transfer') ||
    desc.includes('etrade') ||
    desc.includes('e*trade') ||
    desc.includes('merrill') ||
    desc.includes('crypto') ||
    desc.includes('kraken') ||
    desc.includes('webull') ||
    desc.includes('interactive broker') ||
    desc.includes('ibkr') ||
    desc.includes('td ameritrade') ||
    desc.includes('wealthfront') ||
    desc.includes('betterment') ||
    desc.includes('acorns') ||
    desc.includes('stash') ||
    desc.includes('m1 finance') ||
    desc.includes('treasury') ||
    desc.includes('tbill') ||
    desc.includes('t-bill') ||
    desc.includes('bond purchase') ||
    rawCat === 'investment' ||
    rawCat === 'investments' ||
    rawCat === 'brokerage'
  ) {
    return false;
  }

  // Check if the account itself is classified as an investment or retirement account
  if (accounts && accounts.length > 0) {
    const matchedAccount = accounts.find((a: any) =>
      isTransactionMatchForAccount(tx, a)
    );
    if (matchedAccount) {
      const accCategory = classifications[matchedAccount.id] || matchedAccount.category || matchedAccount.type;
      if (
        accCategory === 'investment_taxable' ||
        accCategory === 'investment_retirement' ||
        accCategory === 'retirement' ||
        accCategory === 'brokerage' ||
        matchedAccount.type === 'investment'
      ) {
        return false;
      }
    }
  }

  // 3. Include Zelle / Venmo transfers
  const isZelleVenmo =
    desc.includes('zelle') ||
    desc.includes('venmo') ||
    ((rawCat === 'transfers' || rawCat === 'transfer') && (desc.includes('zelle') || desc.includes('venmo')));

  if (isZelleVenmo) {
    return true;
  }

  // 4. Include Credit Card expenses
  // Check if account is a credit card
  let isCreditCard = false;
  if (accounts && accounts.length > 0) {
    const matchedAccount = accounts.find((a: any) =>
      isTransactionMatchForAccount(tx, a)
    );
    if (matchedAccount) {
      const accCategory = classifications[matchedAccount.id] || matchedAccount.category || matchedAccount.type;
      if (accCategory === 'credit_card' || accCategory === 'credit' || matchedAccount.type === 'credit') {
        isCreditCard = true;
      }
    }
  }

  if (!isCreditCard) {
    if (
      (tx.accountId && String(tx.accountId).startsWith('demo_liab_')) ||
      rawAcc.includes('credit') ||
      rawAcc.includes('card') ||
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
      rawAcc.includes('capital one') ||
      rawAcc.includes('venture') ||
      rawAcc.includes('citi')
    ) {
      isCreditCard = true;
    }
  }

  // If it's a credit card bill payment from checking or credit card payment credit, exclude it
  const hasCardBrandOrCreditKeyword =
    desc.includes('credit card') ||
    desc.includes('card payment') ||
    desc.includes('chase credit') ||
    desc.includes('chase card') ||
    desc.includes('amex') ||
    desc.includes('american express') ||
    desc.includes('citi card') ||
    desc.includes('discover card') ||
    desc.includes('capital one') ||
    desc.includes('apple card');

  const isCardPaymentTransfer =
    desc.includes('payment thank you') ||
    desc.includes('payment - thank you') ||
    desc.includes('payment received') ||
    desc.includes('payment to chase') ||
    desc.includes('payment to amex') ||
    desc.includes('payment to citi') ||
    desc.includes('payment to discover') ||
    desc.includes('payment to capital one') ||
    desc.includes('payment to apple') ||
    desc.includes('credit card payment') ||
    desc.includes('chase credit crd') ||
    desc.includes('amex epayment') ||
    (hasCardBrandOrCreditKeyword && (desc.includes('autopay') || desc.includes('epay') || desc.includes('online payment') || desc.includes('bill pay') || desc.includes('payment')));

  if (isCreditCard && !isCardPaymentTransfer) {
    return true;
  }

  // 5. If user or learned rule assigned a concrete spending category (e.g., 'Rent', 'Utilities', 'Charity', etc.),
  // always include negative outflows unless it's a credit card bill payoff
  const amt = Number(tx.amount);
  const resolvedCat = resolveTransactionCategory(tx);
  if (
    amt < 0 &&
    !isCardPaymentTransfer &&
    resolvedCat &&
    resolvedCat !== 'Transfers' &&
    resolvedCat !== 'Needs Review' &&
    (resolvedCat as string) !== 'Income'
  ) {
    return true;
  }

  // 6. Checking / Cash account expenses (e.g. debit card purchases, ACH bills, rent, checks, CPA fees)
  // Include real expenditures from checking while excluding internal transfers between own accounts
  if (amt < 0 && !isCardPaymentTransfer && !isTransferTransaction(tx)) {
    return true;
  }

  return false;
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
  if (desc.includes(kw)) {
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
  const sortedRules = [...learnedRules].sort((a, b) => (b.keyword?.length || 0) - (a.keyword?.length || 0));
  const matchedRule = sortedRules.find((r) => r.keyword && matchesMerchantKeyword(desc, r.keyword));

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
    bg: 'bg-zinc-800/70',
    text: 'text-zinc-300',
    border: 'border-white/[0.06]',
  };
  switch (cat) {
    case 'Groceries':
      return { ...neutralBadge, dot: '#10B981' };
    case 'Dining':
      return { ...neutralBadge, dot: '#F59E0B' };
    case 'Rent':
      return { ...neutralBadge, dot: '#3B82F6' };
    case 'Rental Property Expenses':
      return { ...neutralBadge, dot: '#8B5CF6' };
    case 'Subscriptions':
      return { ...neutralBadge, dot: '#06B6D4' };
    case 'Entertainment':
      return { ...neutralBadge, dot: '#6366F1' };
    case 'Transportation':
      return { ...neutralBadge, dot: '#0EA5E9' };
    case 'Travel':
      return { ...neutralBadge, dot: '#38BDF8' };
    case 'Shopping':
      return { ...neutralBadge, dot: '#EC4899' };
    case 'Health / Beauty':
    case 'Health' as any:
      return { ...neutralBadge, dot: '#14B8A6' };
    case 'Transfers':
      return { ...neutralBadge, dot: '#64748B' };
    case 'Utilities':
      return { ...neutralBadge, dot: '#A1A1AA' };
    case 'Taxes':
      return { ...neutralBadge, dot: '#F43F5E' };
    case 'Charity':
      return { ...neutralBadge, dot: '#10B981' };
    case 'Needs Review':
      return { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20', dot: '#F59E0B' };
    case 'Other':
    default:
      return { ...neutralBadge, dot: '#71717A' };
  }
}

export function getCategoryPieColor(categoryName: string, fallbackIdx: number = 0): string {
  const style = getCategoryStyle(categoryName);
  return style ? style.dot : '#71717A';
}



