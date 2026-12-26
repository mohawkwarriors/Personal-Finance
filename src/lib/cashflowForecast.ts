/**
 * Deterministic Cashflow Forecast (30 / 60 / 90-day) & Anomaly Detection Engine.
 *
 * All calculations are pure, deterministic, and safe against sparse/empty data.
 * Never mutates input arrays or uses nondeterministic randomness.
 */

import {
  cleanTransactionName,
  deduplicateAndSanitizeTransactions,
  identifyInternalTransfersAndDuplicates,
  isEligibleSpendTransaction,
  isTransferTransaction,
  isTrueIncomeTransaction,
  resolveTransactionCategory,
} from './transactionUtils';
import { getAccountCategory, type AccountClassificationMap } from './accountClassification';

export interface CashflowForecastBucket {
  horizonDays: 30 | 60 | 90;
  projectedBalance: number;
  expectedInflow: number;
  expectedOutflow: number;
  netChange: number;
}

export interface CashflowForecastResult {
  startingCheckingCash: number;
  monthlyIncomeEstimate: number;
  monthlyBillEstimate: number;
  monthlyNetEstimate: number;
  hasSufficientData: boolean;
  buckets: [CashflowForecastBucket, CashflowForecastBucket, CashflowForecastBucket];
}

export interface SubscriptionPriceHikeAlert {
  id: string;
  merchant: string;
  previousAmount: number;
  latestAmount: number;
  deltaAmount: number;
  deltaPct: number;
  latestDate: string;
  previousDate: string;
}

export interface DuplicateChargeAlert {
  id: string;
  merchant: string;
  amount: number;
  accountKey: string;
  dates: [string, string];
  txIds: [string, string];
}

export interface CategorySpikeAlert {
  id: string;
  category: string;
  currentMonthSpend: number;
  trailingAvgSpend: number;
  deltaAmount: number;
  ratio: number;
}

export interface CashflowAnomalyReport {
  priceHikes: SubscriptionPriceHikeAlert[];
  duplicateCharges: DuplicateChargeAlert[];
  categorySpikes: CategorySpikeAlert[];
  totalAlerts: number;
}

export interface RecurringBillLike {
  name?: string;
  amount?: number;
  frequency?: string;
  isActive?: boolean;
}

function normalizeMerchantKey(raw: string): string {
  return cleanTransactionName(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseDateMs(dateStr: unknown): number | null {
  if (!dateStr) return null;
  const s = String(dateStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

function billMonthlyEquivalent(bill: RecurringBillLike): number {
  if (bill.isActive === false) return 0;
  const amt = Math.abs(Number(bill.amount) || 0);
  if (amt <= 0) return 0;
  const freq = String(bill.frequency || 'Monthly').toLowerCase();
  if (freq.includes('annual') || freq.includes('year')) return amt / 12;
  if (freq.includes('quarter')) return amt / 3;
  if (freq.includes('bi-week') || freq.includes('biweek')) return (amt * 26) / 12;
  if (freq.includes('week')) return (amt * 52) / 12;
  return amt;
}

/**
 * Projects 30 / 60 / 90-day checking cashflow using current checking/liquid cash,
 * detected recurring bills, and recurring income/paychecks.
 */
export function computeCashflowForecast(params: {
  accounts?: any[];
  transactions?: any[];
  recurringBills?: RecurringBillLike[];
  classifications?: AccountClassificationMap;
}): CashflowForecastResult {
  const accounts = params.accounts || [];
  const rawTxs = params.transactions || [];
  const bills = params.recurringBills || [];
  const classifications = params.classifications || {};

  // Starting balance prefers checking accounts; falls back to all cash accounts if none tagged checking
  const cashAccounts = accounts.filter((a) => getAccountCategory(a, classifications) === 'cash');
  const checkingAccounts = cashAccounts.filter((a) => {
    const t = String(a?.type || '').toLowerCase();
    const n = String(a?.name || '').toLowerCase();
    return t.includes('check') || n.includes('check');
  });
  const baseAccounts = checkingAccounts.length > 0 ? checkingAccounts : cashAccounts;
  const startingCheckingCash = baseAccounts.reduce((sum, a) => sum + (Number(a?.balance) || 0), 0);

  // Estimate monthly income from true income transactions (average across observed months)
  const sanitized = deduplicateAndSanitizeTransactions(rawTxs, accounts, classifications);
  const internalIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);

  const incomeByMonth = new Map<string, number>();
  const spendByMonth = new Map<string, number>();

  for (const tx of sanitized) {
    const txId = tx?.id ?? tx?.transaction_id;
    if (tx?._isInternalTransfer || (txId && internalIds.has(String(txId)))) continue;
    const mk = String(tx?.date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    const amt = Number(tx?.amount) || 0;
    if (amt > 0 && isTrueIncomeTransaction(tx, accounts, classifications, sanitized)) {
      incomeByMonth.set(mk, (incomeByMonth.get(mk) || 0) + amt);
    } else if (amt < 0 && isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitized)) {
      spendByMonth.set(mk, (spendByMonth.get(mk) || 0) + Math.abs(amt));
    }
  }

  const incomeMonths = Array.from(incomeByMonth.values());
  const monthlyIncomeEstimate =
    incomeMonths.length > 0
      ? incomeMonths.reduce((a, b) => a + b, 0) / incomeMonths.length
      : 0;

  const recurringBillsMonthly = bills.reduce((sum, b) => sum + billMonthlyEquivalent(b), 0);
  const spendMonths = Array.from(spendByMonth.values());
  const historicalSpendMonthly =
    spendMonths.length > 0
      ? spendMonths.reduce((a, b) => a + b, 0) / spendMonths.length
      : 0;

  // Use the higher of known recurring bills or historical spend pace so discretionary outflow isn't understated
  const monthlyBillEstimate = Math.max(recurringBillsMonthly, historicalSpendMonthly);
  const monthlyNetEstimate = monthlyIncomeEstimate - monthlyBillEstimate;

  const hasSufficientData =
    cashAccounts.length > 0 && (monthlyIncomeEstimate > 0 || monthlyBillEstimate > 0);

  const makeBucket = (horizonDays: 30 | 60 | 90): CashflowForecastBucket => {
    const months = horizonDays / 30;
    const expectedInflow = monthlyIncomeEstimate * months;
    const expectedOutflow = monthlyBillEstimate * months;
    const netChange = expectedInflow - expectedOutflow;
    return {
      horizonDays,
      projectedBalance: startingCheckingCash + netChange,
      expectedInflow,
      expectedOutflow,
      netChange,
    };
  };

  return {
    startingCheckingCash,
    monthlyIncomeEstimate,
    monthlyBillEstimate,
    monthlyNetEstimate,
    hasSufficientData,
    buckets: [makeBucket(30), makeBucket(60), makeBucket(90)],
  };
}

/**
 * Detects subscription price hikes: same merchant, latest charge >= previous by >=5% and >=$1.
 */
export function detectSubscriptionPriceHikes(
  transactions: any[] = [],
  accounts: any[] = [],
  classifications: AccountClassificationMap = {}
): SubscriptionPriceHikeAlert[] {
  const sanitized = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
  const internalIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);

  const grouped = new Map<string, Array<{ merchant: string; amount: number; date: string; ms: number }>>();

  for (const tx of sanitized) {
    const txId = tx?.id ?? tx?.transaction_id;
    if (tx?._isInternalTransfer || (txId && internalIds.has(String(txId)))) continue;
    const amt = Number(tx?.amount) || 0;
    if (amt >= 0) continue;
    if (!isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitized)) continue;
    const cat = resolveTransactionCategory(tx);
    if (cat !== 'Subscriptions') continue;

    const ms = parseDateMs(tx?.date);
    if (ms === null) continue;
    const merchant = cleanTransactionName(tx?.description || tx?.name || '');
    const key = normalizeMerchantKey(merchant);
    if (!key) continue;

    const arr = grouped.get(key) || [];
    arr.push({ merchant, amount: Math.abs(amt), date: String(tx.date).slice(0, 10), ms });
    grouped.set(key, arr);
  }

  const alerts: SubscriptionPriceHikeAlert[] = [];
  for (const [key, charges] of grouped.entries()) {
    if (charges.length < 2) continue;
    charges.sort((a, b) => a.ms - b.ms);
    const latest = charges[charges.length - 1];
    // Compare against the immediately preceding distinct billing cycle (>= 14 days earlier if possible)
    let previous = charges[charges.length - 2];
    for (let i = charges.length - 2; i >= 0; i--) {
      if ((latest.ms - charges[i].ms) / 86_400_000 >= 14) {
        previous = charges[i];
        break;
      }
    }
    if (previous.amount <= 0) continue;
    const deltaAmount = latest.amount - previous.amount;
    const deltaPct = (deltaAmount / previous.amount) * 100;
    if (deltaAmount >= 1 && deltaPct >= 5) {
      alerts.push({
        id: `hike_${key}_${latest.date}`,
        merchant: latest.merchant,
        previousAmount: previous.amount,
        latestAmount: latest.amount,
        deltaAmount,
        deltaPct,
        latestDate: latest.date,
        previousDate: previous.date,
      });
    }
  }

  return alerts.sort((a, b) => b.deltaAmount - a.deltaAmount);
}

/**
 * Detects potential duplicate charges: same merchant + exact amount within 2 days on the same account (non-transfer).
 */
export function detectDuplicateCharges(
  transactions: any[] = [],
  accounts: any[] = [],
  classifications: AccountClassificationMap = {}
): DuplicateChargeAlert[] {
  const seenByKey = new Map<string, Array<{ id: string; merchant: string; amount: number; date: string; ms: number; accountKey: string }>>();
  const alerts: DuplicateChargeAlert[] = [];

  for (const tx of transactions) {
    if (!tx) continue;
    const amt = Number(tx?.amount) || 0;
    if (amt >= 0) continue;
    if (isTransferTransaction(tx, accounts, classifications)) continue;
    if (!isEligibleSpendTransaction(tx, accounts, classifications)) continue;

    const ms = parseDateMs(tx?.date);
    if (ms === null) continue;
    const merchant = cleanTransactionName(tx?.description || tx?.name || '');
    const mKey = normalizeMerchantKey(merchant);
    if (!mKey) continue;

    const absAmt = Math.abs(amt);
    const cents = Math.round(absAmt * 100);
    const accountKey = String(tx?.accountId ?? tx?.accountName ?? 'default');
    const id = String(tx?.id ?? tx?.transaction_id ?? `${accountKey}_${tx.date}_${cents}`);
    const dateStr = String(tx.date).slice(0, 10);

    const bucketKey = `${accountKey}::${mKey}::${cents}`;
    const existing = seenByKey.get(bucketKey) || [];
    for (const prev of existing) {
      if (prev.id === id) continue;
      const diffDays = Math.abs(ms - prev.ms) / 86_400_000;
      if (diffDays <= 2) {
        alerts.push({
          id: `dup_${prev.id}_${id}`,
          merchant,
          amount: absAmt,
          accountKey,
          dates: prev.ms <= ms ? [prev.date, dateStr] : [dateStr, prev.date],
          txIds: [prev.id, id],
        });
        break;
      }
    }
    existing.push({ id, merchant, amount: absAmt, date: dateStr, ms, accountKey });
    seenByKey.set(bucketKey, existing);
  }

  return alerts;
}

/**
 * Detects category spending spikes: current month >= 1.4x trailing 3-month average AND >= $75 delta.
 */
export function detectCategorySpendingSpikes(
  transactions: any[] = [],
  accounts: any[] = [],
  classifications: AccountClassificationMap = {},
  referenceDate: Date = new Date()
): CategorySpikeAlert[] {
  const sanitized = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
  const internalIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);

  const curYear = referenceDate.getFullYear();
  const curMonth = referenceDate.getMonth();
  const curMonthKey = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;

  const trailingKeys = new Set<string>();
  for (let i = 1; i <= 3; i++) {
    const d = new Date(curYear, curMonth - i, 1);
    trailingKeys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  const EXCLUDED = new Set(['Taxes', 'Charity', 'Zakat', 'Transfers', 'Rental Property Expenses', 'Investment']);
  const curByCat = new Map<string, number>();
  const trailingByCat = new Map<string, number>();

  for (const tx of sanitized) {
    const txId = tx?.id ?? tx?.transaction_id;
    if (tx?._isInternalTransfer || (txId && internalIds.has(String(txId)))) continue;
    const amt = Number(tx?.amount) || 0;
    if (amt >= 0) continue;
    if (!isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitized)) continue;

    const mk = String(tx?.date || '').slice(0, 7);
    if (!mk) continue;
    const cat = resolveTransactionCategory(tx);
    if (EXCLUDED.has(cat)) continue;

    const absAmt = Math.abs(amt);
    if (mk === curMonthKey) {
      curByCat.set(cat, (curByCat.get(cat) || 0) + absAmt);
    } else if (trailingKeys.has(mk)) {
      trailingByCat.set(cat, (trailingByCat.get(cat) || 0) + absAmt);
    }
  }

  const alerts: CategorySpikeAlert[] = [];
  for (const [category, currentMonthSpend] of curByCat.entries()) {
    const trailingTotal = trailingByCat.get(category) || 0;
    const trailingAvgSpend = trailingTotal / 3;
    if (trailingAvgSpend <= 0) continue;
    const deltaAmount = currentMonthSpend - trailingAvgSpend;
    const ratio = currentMonthSpend / trailingAvgSpend;
    if (ratio >= 1.4 && deltaAmount >= 75) {
      alerts.push({
        id: `spike_${category}_${curMonthKey}`,
        category,
        currentMonthSpend,
        trailingAvgSpend,
        deltaAmount,
        ratio,
      });
    }
  }

  return alerts.sort((a, b) => b.deltaAmount - a.deltaAmount);
}

export function detectCashflowAnomalies(params: {
  transactions?: any[];
  accounts?: any[];
  classifications?: AccountClassificationMap;
  referenceDate?: Date;
}): CashflowAnomalyReport {
  const transactions = params.transactions || [];
  const accounts = params.accounts || [];
  const classifications = params.classifications || {};

  const priceHikes = detectSubscriptionPriceHikes(transactions, accounts, classifications);
  const duplicateCharges = detectDuplicateCharges(transactions, accounts, classifications);
  const categorySpikes = detectCategorySpendingSpikes(
    transactions,
    accounts,
    classifications,
    params.referenceDate
  );

  return {
    priceHikes,
    duplicateCharges,
    categorySpikes,
    totalAlerts: priceHikes.length + duplicateCharges.length + categorySpikes.length,
  };
}
