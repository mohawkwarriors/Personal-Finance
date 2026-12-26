import {
  AccountHoldingSnapshot,
  DedicatedAccountSourceBucket,
  DedicatedAccountSubtypeTag,
  DedicatedAccountTaxMode,
  DetectedLiveIncomeStream,
  FinancialGoal,
  FundingBucket,
  GoalSimulationResult,
  GoalsPlanState,
  GoalsSimulationOutput,
  IncomeOwnerTag,
  LiveBaselineSnapshot,
  LiveFundingAccountSnapshot,
  LiveTaxableAccountSnapshot,
  LongTermTargetResult,
  MonteCarloBandPoint,
  MonteCarloConfidenceBands,
  ScenarioComparisonSeries,
  ScenarioPreset,
  TimelinePoint,
  WhatIfOverrides,
} from '../types/goals';
import {
  AccountClassificationMap,
  AccountOwnershipMap,
  getAccountCategory,
  getAccountOwnership,
  getOwnerDisplayName,
  matchOwnerByPayrollDescription,
} from './accountClassification';
import { isTrueIncomeTransaction } from './transactionUtils';
import { DEFAULT_WHAT_IF_OVERRIDES } from './goalsStorage';

export const MAX_HORIZON_MONTHS = 480; // 40-year upper cap

const PRESET_DELTAS: Record<
  ScenarioPreset,
  { returnDelta: number; incomeGrowthDelta: number; inflationDelta: number; spendTrimPct: number }
> = {
  conservative: {
    returnDelta: -1.5,
    incomeGrowthDelta: -1.0,
    inflationDelta: 0.5,
    spendTrimPct: 0,
  },
  baseline: {
    returnDelta: 0,
    incomeGrowthDelta: 0,
    inflationDelta: 0,
    spendTrimPct: 0,
  },
  stretch: {
    returnDelta: 0.5,
    incomeGrowthDelta: 0.5,
    inflationDelta: 0,
    spendTrimPct: 5,
  },
};

export function formatMonthKeyFromOffset(baseYear: number, baseMonthZeroIdx: number, monthOffset: number): string {
  const total = baseYear * 12 + baseMonthZeroIdx + monthOffset;
  const y = Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function monthKeyToOffset(monthKey: string | undefined, baseYear: number, baseMonthZeroIdx: number): number | null {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return null;
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr) - 1;
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 0 || m > 11) return null;
  return y * 12 + m - (baseYear * 12 + baseMonthZeroIdx);
}

export function formatMonthKeyLabel(monthKey: string | null | undefined): string {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return '—';
  const [yStr, mStr] = monthKey.split('-');
  const monthIdx = Number(mStr) - 1;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${names[monthIdx]} ${yStr}`;
}

export function computeMonthlyMortgagePI(
  principal: number,
  annualRatePct: number,
  termYears: number = 30
): number {
  const p = Math.max(0, principal);
  const n = Math.max(1, Math.round(termYears * 12));
  const r = Math.max(0, annualRatePct) / 100 / 12;
  if (p <= 0) return 0;
  if (r <= 0) return p / n;
  const factor = Math.pow(1 + r, n);
  return (p * r * factor) / (factor - 1);
}

export interface HoldingLiquidationSlice {
  id: string;
  symbol: string;
  description: string;
  allocatedValue: number;
  allocatedCostBasis: number;
  /** Cost basis as % of market value (e.g. 40 means 40% basis / 60% embedded gain) */
  basisPct: number;
  /** Unrealized return % over cost basis: (value - basis) / basis * 100 */
  gainPct: number;
}

export interface DedicatedCostBasisResolution {
  hasSyncedBasis: boolean;
  hasHoldingsWithoutBasis: boolean;
  effectiveCostBasisPct: number;
  effectiveCostBasisDollars: number;
  coveredDollars: number;
  earmarkedDollars: number;
  totalHoldingsMarketValue: number;
  totalHoldingsCostBasis: number;
  selectedSlices: HoldingLiquidationSlice[];
}

/**
 * Computes exact starting cost basis for an earmarked slice of a linked investment
 * account assuming the user liquidates their MOST APPRECIATED holdings first
 * (lowest costBasis / marketValue ratio = highest unrealized capital gain per dollar sold).
 * Never rounds intermediate values.
 */
export function computeMostAppreciatedCostBasis(params: {
  earmarkedDollars: number;
  accountBalance: number;
  holdings?: AccountHoldingSnapshot[] | null;
  fallbackCostBasisPct: number;
  /** Optional mutable tracker of dollars already consumed from each holding ID by higher-priority goals */
  consumedByHoldingId?: Map<string, number>;
}): DedicatedCostBasisResolution {
  const earmarked = Math.max(0, Number(params.earmarkedDollars) || 0);
  const accountBalance = Math.max(0, Number(params.accountBalance) || 0);
  const fallbackPct = Math.min(100, Math.max(0, Number(params.fallbackCostBasisPct) || 0));
  const rawHoldings = Array.isArray(params.holdings) ? params.holdings : [];

  const validHoldings = rawHoldings.filter(
    (h) => h && Number.isFinite(Number(h.marketValue)) && Number(h.marketValue) > 0
  );
  const knownBasisHoldings = validHoldings.filter(
    (h) => h.costBasis !== null && h.costBasis !== undefined && Number.isFinite(Number(h.costBasis)) && Number(h.costBasis) > 0
  );
  const unknownBasisValue = validHoldings
    .filter((h) => !(h.costBasis !== null && h.costBasis !== undefined && Number.isFinite(Number(h.costBasis)) && Number(h.costBasis) > 0))
    .reduce((sum, h) => sum + Number(h.marketValue), 0);

  const totalHoldingsMarketValue = validHoldings.reduce((sum, h) => sum + Number(h.marketValue), 0);
  const totalHoldingsCostBasis = knownBasisHoldings.reduce((sum, h) => sum + Number(h.costBasis), 0);

  if (knownBasisHoldings.length === 0 || earmarked <= 0) {
    const fallbackDollars = earmarked * (fallbackPct / 100);
    return {
      hasSyncedBasis: false,
      hasHoldingsWithoutBasis: validHoldings.length > 0 && knownBasisHoldings.length === 0,
      effectiveCostBasisPct: fallbackPct,
      effectiveCostBasisDollars: fallbackDollars,
      coveredDollars: 0,
      earmarkedDollars: earmarked,
      totalHoldingsMarketValue,
      totalHoldingsCostBasis,
      selectedSlices: [],
    };
  }

  // Sort most-appreciated first: lowest costBasis/marketValue ratio (highest unrealized gain per $ sold).
  // Tie-break by largest unrealized dollar gain descending.
  const ranked = [...knownBasisHoldings].sort((a, b) => {
    const ratioA = Number(a.costBasis) / Number(a.marketValue);
    const ratioB = Number(b.costBasis) / Number(b.marketValue);
    if (Math.abs(ratioA - ratioB) > 1e-9) return ratioA - ratioB;
    const gainA = Number(a.marketValue) - Number(a.costBasis);
    const gainB = Number(b.marketValue) - Number(b.costBasis);
    return gainB - gainA;
  });

  let remaining = earmarked;
  let usedBasis = 0;
  let coveredDollars = 0;
  const selectedSlices: HoldingLiquidationSlice[] = [];

  for (const h of ranked) {
    if (remaining <= 0.005) break;
    const mv = Number(h.marketValue);
    const cb = Number(h.costBasis);
    const alreadyConsumed = params.consumedByHoldingId?.get(h.id) || 0;
    const availMv = Math.max(0, mv - alreadyConsumed);
    if (availMv <= 0.005) continue;

    const take = Math.min(availMv, remaining);
    const basisRatio = cb / mv;
    const basisForTake = take * basisRatio;

    if (params.consumedByHoldingId) {
      params.consumedByHoldingId.set(h.id, alreadyConsumed + take);
    }

    usedBasis += basisForTake;
    coveredDollars += take;
    remaining -= take;

    const sym = (h.symbol || '').trim().toUpperCase() || h.description.slice(0, 14);
    selectedSlices.push({
      id: h.id,
      symbol: sym,
      description: h.description,
      allocatedValue: take,
      allocatedCostBasis: basisForTake,
      basisPct: basisRatio * 100,
      gainPct: cb > 0 ? ((mv - cb) / cb) * 100 : 0,
    });
  }

  // Handle any earmarked tail beyond holdings with reported cost basis:
  // 1) Holdings whose broker omitted cost_basis use fallbackCostBasisPct
  // 2) Positive uninvested cash gap (accountBalance - totalHoldingsMarketValue) has 100% basis
  // 3) Any tiny residual uses weighted average of known holdings
  if (remaining > 0.005) {
    let tail = remaining;
    if (unknownBasisValue > 0) {
      const fromUnknown = Math.min(tail, unknownBasisValue);
      usedBasis += fromUnknown * (fallbackPct / 100);
      tail -= fromUnknown;
    }
    const impliedUninvestedCash = Math.max(0, accountBalance - totalHoldingsMarketValue);
    if (tail > 0.005 && impliedUninvestedCash > 0) {
      const fromCash = Math.min(tail, impliedUninvestedCash);
      usedBasis += fromCash; // Cash carries 100% basis (0% capital gain)
      tail -= fromCash;
    }
    if (tail > 0.005) {
      const weightedKnownRatio =
        coveredDollars > 0 ? usedBasis / (earmarked - tail) : fallbackPct / 100;
      usedBasis += tail * weightedKnownRatio;
    }
  }

  const effectiveCostBasisPct = earmarked > 0 ? (usedBasis / earmarked) * 100 : fallbackPct;

  return {
    hasSyncedBasis: selectedSlices.length > 0,
    hasHoldingsWithoutBasis: false,
    effectiveCostBasisPct,
    effectiveCostBasisDollars: usedBasis,
    coveredDollars,
    earmarkedDollars: earmarked,
    totalHoldingsMarketValue,
    totalHoldingsCostBasis,
    selectedSlices,
  };
}

export interface DedicatedAccountProjection {
  startingGross: number;
  startingCostBasis: number;
  totalContributions: number;
  projectedGross: number;
  projectedGrowth: number;
  estimatedTax: number;
  projectedNet: number;
}

/**
 * Deterministic month-by-month compounding and tax estimator for a dedicated
 * investment account (e.g. vested RSUs with cost basis, or unvested stock plans).
 * Used identically inside simulateMonthlyCore and GoalEditorModal previews.
 */
export function projectDedicatedAccount(params: {
  startingGross: number;
  annualReturnPct: number;
  taxMode: DedicatedAccountTaxMode;
  costBasisPct: number;
  /** Optional exact unrounded starting cost basis in dollars (from synced holdings); overrides costBasisPct when provided */
  startingCostBasisDollars?: number;
  taxRatePct: number;
  annualContribution?: number;
  months: number;
}): DedicatedAccountProjection {
  const safeStart = Math.max(0, Number(params.startingGross) || 0);
  const safeMonths = Math.max(0, Math.round(Number(params.months) || 0));
  const safeReturn = Math.max(-20, Number(params.annualReturnPct) || 0);
  const monthlyRate = safeReturn / 100 / 12;
  const monthlyContrib = Math.max(0, Number(params.annualContribution) || 0) / 12;
  const basisFrac = Math.min(100, Math.max(0, Number(params.costBasisPct) || 0)) / 100;
  const taxRate = Math.min(60, Math.max(0, Number(params.taxRatePct) || 0)) / 100;

  let gross = safeStart;
  const startingBasis =
    params.taxMode === 'ordinary_income'
      ? 0
      : params.startingCostBasisDollars !== undefined && Number.isFinite(params.startingCostBasisDollars)
        ? Math.max(0, params.startingCostBasisDollars)
        : safeStart * basisFrac;
  let basis = startingBasis;
  let totalContributions = 0;

  for (let m = 1; m <= safeMonths; m++) {
    gross = Math.max(0, gross * (1 + monthlyRate));
    if (monthlyContrib > 0) {
      gross += monthlyContrib;
      totalContributions += monthlyContrib;
      if (params.taxMode === 'capital_gains') {
        basis += monthlyContrib;
      }
    }
  }

  const taxableAmt = params.taxMode === 'ordinary_income' ? gross : Math.max(0, gross - basis);
  const estimatedTax = taxableAmt * taxRate;
  const projectedNet = Math.max(0, gross - estimatedTax);
  const projectedGrowth = gross - safeStart - totalContributions;

  return {
    startingGross: safeStart,
    startingCostBasis: startingBasis,
    totalContributions,
    projectedGross: gross,
    projectedGrowth,
    estimatedTax,
    projectedNet,
  };
}

/**
 * Computes a goal's exact upfront cash outlay and protected reserve requirement.
 * Works uniformly for any goal kind (Home Purchase, Vehicle, Sabbatical, Expense, Milestone).
 */
export function computeGoalFundingRequirement(
  goal: FinancialGoal,
  effectiveMonthlyExpenses: number
): { upfront: number; reserve: number; totalRequired: number } {
  let upfront = 0;
  let explicitReserve = 0;

  if (Array.isArray(goal.costComponents) && goal.costComponents.length > 0) {
    for (const c of goal.costComponents) {
      const amt = Math.max(0, Number(c.amount) || 0);
      if (c.kind === 'reserve') explicitReserve += amt;
      else upfront += amt;
    }
  }
  if (upfront <= 0) {
    upfront = Math.max(0, Number(goal.targetAmount) || 0);
  }

  let reserve = explicitReserve;
  if (goal.postPurchaseReserveMonths && goal.postPurchaseReserveMonths > 0) {
    const postSpend = Math.max(
      0,
      effectiveMonthlyExpenses + Math.max(0, Number(goal.postCompletionMonthlyDelta) || 0)
    );
    const dynamicReserve = postSpend * goal.postPurchaseReserveMonths;
    reserve = Math.max(explicitReserve, dynamicReserve);
  }

  return {
    upfront,
    reserve,
    totalRequired: upfront + reserve,
  };
}

/**
 * Resolves live trailing monthly income streams from connected accounts/transactions,
 * supporting single-earner, dual-earner (ownership-tagged), or empty/disconnected setups gracefully.
 */
function detectLiveIncomeStreams(params: {
  accounts: any[];
  transactions: any[];
  classifications?: AccountClassificationMap;
  ownership?: AccountOwnershipMap;
  fallbackMonthlyIncome: number;
}): DetectedLiveIncomeStream[] {
  const { accounts, transactions, classifications, ownership, fallbackMonthlyIncome } = params;

  const accountById = new Map<string, any>();
  const accountByName = new Map<string, any>();
  for (const a of accounts || []) {
    if (a?.id) accountById.set(String(a.id), a);
    if (a?.name) accountByName.set(String(a.name).toLowerCase(), a);
  }

  const incomeTxs = (transactions || []).filter((t: any) =>
    isTrueIncomeTransaction(t, accounts || [], classifications, transactions || [])
  );

  if (incomeTxs.length === 0) {
    if (fallbackMonthlyIncome > 1) {
      return [
        {
          id: 'live_primary',
          label: 'Primary Income',
          ownerTag: 'joint',
          monthlyNet: fallbackMonthlyIncome,
        },
      ];
    }
    return [];
  }

  // Scope to trailing 12 calendar months of available transaction history
  const allMonths = Array.from(
    new Set(
      incomeTxs
        .map((t: any) => String(t.date || '').slice(0, 7))
        .filter((ym: string) => /^\d{4}-\d{2}$/.test(ym))
    )
  ).sort();
  const trailingMonths = new Set(allMonths.slice(-12));

  const bucketSums: Record<string, { sum: number; months: Set<string>; ownerTag: IncomeOwnerTag; label: string }> = {};

  const resolveOwner = (tx: any): { key: string; ownerTag: IncomeOwnerTag; label: string } => {
    const acc =
      (tx.accountId && accountById.get(String(tx.accountId))) ||
      (tx.accountName && accountByName.get(String(tx.accountName).toLowerCase())) ||
      null;
    const own = acc ? getAccountOwnership(acc, ownership) : null;
    if (own === 'primary') return { key: 'live_primary_earner', ownerTag: 'primary', label: getOwnerDisplayName('primary') };
    if (own === 'partner') return { key: 'live_partner_earner', ownerTag: 'partner', label: getOwnerDisplayName('partner') };

    const desc = String(tx.description || tx.name || '').toLowerCase();
    const matchedOwner = matchOwnerByPayrollDescription(desc);
    if (matchedOwner === 'partner') {
      return { key: 'live_partner_earner', ownerTag: 'partner', label: getOwnerDisplayName('partner') };
    }
    if (matchedOwner === 'primary') {
      return { key: 'live_primary_earner', ownerTag: 'primary', label: getOwnerDisplayName('primary') };
    }
    return { key: 'live_primary', ownerTag: 'joint', label: 'Primary Income' };
  };

  for (const tx of incomeTxs) {
    const ym = String(tx.date || '').slice(0, 7);
    if (trailingMonths.size > 0 && !trailingMonths.has(ym)) continue;
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (amt <= 0) continue;
    const resolved = resolveOwner(tx);
    if (!bucketSums[resolved.key]) {
      bucketSums[resolved.key] = {
        sum: 0,
        months: new Set<string>(),
        ownerTag: resolved.ownerTag,
        label: resolved.label,
      };
    }
    bucketSums[resolved.key].sum += amt;
    if (ym) bucketSums[resolved.key].months.add(ym);
  }

  const totalWindowMonths = Math.max(1, trailingMonths.size);
  const detected: DetectedLiveIncomeStream[] = Object.entries(bucketSums)
    .map(([id, data]) => {
      const denom = Math.max(1, Math.min(totalWindowMonths, data.months.size || totalWindowMonths));
      return {
        id,
        label: data.label,
        ownerTag: data.ownerTag,
        monthlyNet: data.sum / denom,
      };
    })
    .filter((s) => s.monthlyNet > 1)
    .sort((a, b) => b.monthlyNet - a.monthlyNet);

  // If named streams exist alongside tiny untagged residual, keep all meaningful streams
  if (detected.length === 0 && fallbackMonthlyIncome > 1) {
    return [
      {
        id: 'live_primary',
        label: 'Primary Income',
        ownerTag: 'joint',
        monthlyNet: fallbackMonthlyIncome,
      },
    ];
  }
  return detected;
}

export interface DeriveLiveBaselineParams {
  plan: GoalsPlanState;
  accounts: any[];
  transactions: any[];
  classifications?: AccountClassificationMap;
  ownership?: AccountOwnershipMap;
  computedRollups?: {
    realLiquidCash: number;
    investTotal: number;
    retirementTotal: number;
    totalRentalNetCashflow: number;
    realInflow: number;
    realSpending: number;
  };
  avgMonthlySpend?: number;
  retirementTotalMonthlyContribution?: number;
}

export function deriveLiveBaselineSnapshot(params: DeriveLiveBaselineParams): LiveBaselineSnapshot {
  const {
    plan,
    accounts,
    transactions,
    classifications,
    ownership,
    computedRollups,
    avgMonthlySpend,
    retirementTotalMonthlyContribution,
  } = params;

  const liveLiquidCash = Math.max(0, Number(computedRollups?.realLiquidCash) || 0);
  const liveTaxableInvestments = Math.max(0, Number(computedRollups?.investTotal) || 0);
  const liveRetirementBalance = Math.max(0, Number(computedRollups?.retirementTotal) || 0);
  const liveRentalNetCashflow = Number(computedRollups?.totalRentalNetCashflow) || 0;
  const liveMonthlyRetirementContribution = Math.max(0, Number(retirementTotalMonthlyContribution) || 0);

  const liveMonthlySpending = Math.max(
    0,
    Number(avgMonthlySpend) > 0
      ? Number(avgMonthlySpend)
      : Number(computedRollups?.realSpending) || 0
  );

  const fallbackIncome = Math.max(
    0,
    (Number(computedRollups?.realInflow) || 0) - Math.max(0, liveRentalNetCashflow)
  );

  const liveDetectedStreams = detectLiveIncomeStreams({
    accounts,
    transactions,
    classifications,
    ownership,
    fallbackMonthlyIncome: fallbackIncome,
  });

  const liveFundingAccounts: LiveFundingAccountSnapshot[] = (accounts || [])
    .filter((acc) => {
      if (!acc || acc.id == null) return false;
      const cat = getAccountCategory(acc, classifications);
      return (
        (cat === 'cash' || cat === 'investment_taxable' || cat === 'investment_retirement') &&
        (Number(acc.balance) || 0) > 0
      );
    })
    .map((acc) => {
      const cat = getAccountCategory(acc, classifications);
      const accountBucket: DedicatedAccountSourceBucket =
        cat === 'cash' ? 'cash' : cat === 'investment_retirement' ? 'retirement' : 'taxable';
      const hay = `${acc.name || ''} ${acc.type || ''} ${acc.subtype || ''} ${acc.institution || acc.orgName || ''}`;
      const isLikelyRsu =
        accountBucket === 'taxable' &&
        /\b(rsus?|espp|stock\s*plans?|equit(?:y|ies)|grants?|vest(?:ed|ing)?|shareworks|carta|morgan\s*stanley)\b/i.test(hay);
      const isCrypto =
        accountBucket === 'taxable' && /\b(crypto|coinbase|bitcoin|btc|eth|kraken|gemini)\b/i.test(hay);
      const isRoth = accountBucket === 'retirement' && /\broth\b/i.test(hay);
      const isHsa = /\bhsa\b|health\s*savings/i.test(hay);
      const is529 = /\b529\b|college\s*savings|education\s*savings/i.test(hay);
      const isCd = accountBucket === 'cash' && /\b(cd|certificate\s*of\s*deposit)\b/i.test(hay);
      const isHysa =
        accountBucket === 'cash' &&
        /\b(hysa|high[\s-]*yield|marcus|ally|wealthfront|sofi|amex\s*savings|money\s*market)\b/i.test(hay);
      const isSavings = accountBucket === 'cash' && /\bsavings?\b/i.test(hay);

      const subtypeTag: DedicatedAccountSubtypeTag =
        accountBucket === 'cash'
          ? isCd
            ? 'CD'
            : isHysa
              ? 'HYSA'
              : isSavings
                ? 'Savings'
                : 'Checking'
          : accountBucket === 'retirement'
            ? isRoth
              ? 'Roth'
              : isHsa
                ? 'HSA'
                : is529
                  ? '529'
                  : '401k / IRA'
            : isLikelyRsu
              ? 'RSU'
              : isCrypto
                ? 'Crypto'
                : is529
                  ? '529'
                  : 'Brokerage';

      const isTaxFreeAccount = accountBucket === 'cash' || isRoth || isHsa || is529;

      const rawHoldings = Array.isArray(acc.holdings) ? acc.holdings : [];
      const holdings: AccountHoldingSnapshot[] = rawHoldings
        .filter((h: any) => h && Number(h.marketValue ?? h.market_value) > 0)
        .map((h: any, hIdx: number) => {
          const mv = Number(h.marketValue ?? h.market_value) || 0;
          const rawCb = h.costBasis ?? h.cost_basis;
          const cbNum = rawCb != null && rawCb !== '' ? Number(rawCb) : NaN;
          return {
            id: String(h.id || `${acc.id}_h_${hIdx}`),
            symbol: typeof h.symbol === 'string' && h.symbol.trim() ? h.symbol.trim().toUpperCase() : null,
            description: String(h.description || h.symbol || `Holding ${hIdx + 1}`),
            shares: h.shares != null && Number.isFinite(Number(h.shares)) ? Number(h.shares) : null,
            marketValue: mv,
            costBasis: Number.isFinite(cbNum) && cbNum > 0 ? cbNum : null,
          };
        });
      return {
        id: String(acc.id),
        name: String(acc.name || (accountBucket === 'cash' ? 'Cash Account' : 'Investment Account')),
        institution: String(acc.institution || acc.orgName || ''),
        balance: Math.max(0, Number(acc.balance) || 0),
        ownership: getAccountOwnership(acc, ownership),
        isLikelyRsu,
        accountBucket,
        subtypeTag,
        isRoth,
        isTaxFreeAccount,
        holdings,
      };
    })
    .sort((x, y) => y.balance - x.balance);

  const liveTaxableAccounts: LiveTaxableAccountSnapshot[] = liveFundingAccounts.filter(
    (acc) => acc.accountBucket === 'taxable'
  );

  const a = plan.assumptions;
  const liquidCash = a.liquidCashOverride !== null ? a.liquidCashOverride : liveLiquidCash;
  const taxableInvestments =
    a.taxableInvestmentsOverride !== null ? a.taxableInvestmentsOverride : liveTaxableInvestments;
  const retirementBalance =
    a.retirementBalanceOverride !== null ? a.retirementBalanceOverride : liveRetirementBalance;
  const monthlySpending =
    a.monthlySpendingOverride !== null ? a.monthlySpendingOverride : liveMonthlySpending;
  const monthlyRetirementContribution =
    a.monthlyRetirementContributionOverride !== null
      ? a.monthlyRetirementContributionOverride
      : liveMonthlyRetirementContribution;
  const rentalNetCashflow =
    a.rentalNetCashflowOverride !== null ? a.rentalNetCashflowOverride : liveRentalNetCashflow;

  // Build effective dynamic income streams:
  // If the user has configured incomeStreams, match each to live detected streams (by id or ownerTag) when monthlyNetOverride === null.
  // If user has not saved any custom incomeStreams yet, expose the liveDetectedStreams directly with default 3.5% growth.
  const detectedById = new Map<string, DetectedLiveIncomeStream>();
  const detectedByOwner = new Map<IncomeOwnerTag, DetectedLiveIncomeStream>();
  for (const ds of liveDetectedStreams) {
    detectedById.set(ds.id, ds);
    if (!detectedByOwner.has(ds.ownerTag)) detectedByOwner.set(ds.ownerTag, ds);
  }

  let effectiveStreams: LiveBaselineSnapshot['effectiveStreams'];

  if (plan.incomeStreams.length > 0) {
    effectiveStreams = plan.incomeStreams.map((stream) => {
      const matched =
        detectedById.get(stream.id) ||
        (stream.ownerTag && stream.ownerTag !== 'custom' ? detectedByOwner.get(stream.ownerTag) : undefined);
      const liveMonthlyNet = matched ? matched.monthlyNet : 0;
      const isOverridden = stream.monthlyNetOverride !== null;
      const effectiveMonthlyNet = isOverridden ? Math.max(0, stream.monthlyNetOverride || 0) : liveMonthlyNet;
      return {
        id: stream.id,
        label: stream.label,
        ownerTag: stream.ownerTag || 'custom',
        sourceKind: stream.sourceKind,
        liveMonthlyNet,
        effectiveMonthlyNet,
        isOverridden,
        annualGrowthPct: stream.annualGrowthPct,
        annualBonus: stream.annualBonus,
        bonusMonth: stream.bonusMonth,
        enabled: stream.enabled,
      };
    });
  } else if (liveDetectedStreams.length > 0) {
    effectiveStreams = liveDetectedStreams.map((ds) => ({
      id: ds.id,
      label: ds.label,
      ownerTag: ds.ownerTag,
      sourceKind: 'salary' as const,
      liveMonthlyNet: ds.monthlyNet,
      effectiveMonthlyNet: ds.monthlyNet,
      isOverridden: false,
      annualGrowthPct: 3.5,
      annualBonus: 0,
      bonusMonth: 12,
      enabled: true,
    }));
  } else {
    effectiveStreams = [];
  }

  const enabledStreamIncome = effectiveStreams
    .filter((s) => s.enabled)
    .reduce((sum, s) => sum + s.effectiveMonthlyNet, 0);

  const totalMonthlyIncome = enabledStreamIncome + rentalNetCashflow;
  const monthlySurplus = totalMonthlyIncome - monthlySpending;
  const savingsRatePct = totalMonthlyIncome > 0 ? (monthlySurplus / totalMonthlyIncome) * 100 : 0;
  const baseEmergencyFloor = monthlySpending * Math.max(0, a.emergencyReserveMonths);

  const hasLiveData =
    liveLiquidCash > 0 ||
    liveTaxableInvestments > 0 ||
    liveRetirementBalance > 0 ||
    liveMonthlySpending > 0 ||
    liveDetectedStreams.length > 0;

  const hasOverrides =
    a.liquidCashOverride !== null ||
    a.taxableInvestmentsOverride !== null ||
    a.retirementBalanceOverride !== null ||
    a.monthlySpendingOverride !== null ||
    a.monthlyRetirementContributionOverride !== null ||
    a.rentalNetCashflowOverride !== null ||
    effectiveStreams.some((s) => s.isOverridden);

  return {
    hasLiveData,
    hasOverrides,
    liveLiquidCash,
    liveTaxableInvestments,
    liveRetirementBalance,
    liveMonthlySpending,
    liveMonthlyRetirementContribution,
    liveRentalNetCashflow,
    liveDetectedStreams,
    liveTaxableAccounts,
    liveFundingAccounts,
    liquidCash,
    taxableInvestments,
    retirementBalance,
    monthlySpending,
    monthlyRetirementContribution,
    rentalNetCashflow,
    effectiveStreams,
    totalMonthlyIncome,
    monthlySurplus,
    savingsRatePct,
    baseEmergencyFloor,
  };
}

interface InternalSimConfig {
  baseYear: number;
  baseMonthZeroIdx: number;
  horizonMonths: number;
  extraMonthlySavings: number;
  spendReductionPct: number;
  cashYieldAnnual: number;
  taxableReturnAnnual: number;
  retirementReturnAnnual: number;
  returnRateShiftPct: number;
  inflationAnnual: number;
  incomeGrowthDeltaPct: number;
  collectTimeline: boolean;
}

interface InternalSimResult {
  finalInvestableAtTarget: number;
  finalTaxablePlusCashAtTarget: number;
  goalResults: GoalSimulationResult[];
  annualTimeline: TimelinePoint[];
  milestoneMarkers: GoalsSimulationOutput['milestoneMarkers'];
  hasCashflowDeficit: boolean;
  effectiveMonthlyIncome0: number;
  effectiveMonthlyExpenses0: number;
  effectiveMonthlySurplus0: number;
  earliestTargetCrossMonth: number | null;
}

function getTargetMonths(plan: GoalsPlanState, baseYear: number): { targetAge: number; targetYear: number; monthsToTarget: number } {
  const lt = plan.longTermTarget;
  const currentAge = Math.max(16, Math.min(95, lt.currentAge || 32));
  if (lt.horizonMode === 'by_year') {
    const years = Math.max(0, Math.min(40, (lt.targetYear || baseYear) - baseYear));
    return {
      targetAge: currentAge + years,
      targetYear: baseYear + years,
      monthsToTarget: Math.round(years * 12),
    };
  }
  const years = Math.max(0, Math.min(40, (lt.targetAge || currentAge) - currentAge));
  return {
    targetAge: currentAge + years,
    targetYear: baseYear + years,
    monthsToTarget: Math.round(years * 12),
  };
}

function annualToMonthlyRate(annualRate: number): number {
  const safeAnnual = Number.isFinite(annualRate) ? Math.max(-0.99, annualRate) : 0;
  return Math.pow(1 + safeAnnual, 1 / 12) - 1;
}

function getRequiredCorpusNominalAtMonth(
  plan: GoalsPlanState,
  baseline: LiveBaselineSnapshot,
  inflationAnnual: number,
  monthIndex: number
): { requiredCorpusNominal: number; netMonthlyPassiveNeededNominal: number; targetMonthlyPassiveNominal: number } {
  const lt = plan.longTermTarget;
  const years = monthIndex / 12;
  const inflFactor = lt.expressInTodaysDollars
    ? Math.pow(1 + annualToMonthlyRate(inflationAnnual), monthIndex)
    : 1;

  if (lt.mode === 'target_corpus') {
    const requiredCorpusNominal = Math.max(0, lt.targetCorpusAmount) * inflFactor;
    const swr = Math.max(0.01, lt.safeWithdrawalRatePct / 100);
    const impliedMonthly = (requiredCorpusNominal * swr) / 12;
    return {
      requiredCorpusNominal,
      netMonthlyPassiveNeededNominal: impliedMonthly,
      targetMonthlyPassiveNominal: impliedMonthly,
    };
  }

  const targetMonthlyPassiveNominal = Math.max(0, lt.targetMonthlyPassiveIncome) * inflFactor;
  const ageAtMonth = lt.currentAge + years;
  const otherStartOk =
    lt.otherPassiveStartAge === null ||
    lt.otherPassiveStartAge === undefined ||
    ageAtMonth >= lt.otherPassiveStartAge;
  const otherPassiveNominal = otherStartOk ? Math.max(0, lt.otherMonthlyPassiveIncome) * inflFactor : 0;
  const rentalOffsetNominal = lt.creditRentalCashflow
    ? Math.max(0, baseline.rentalNetCashflow) * inflFactor
    : 0;

  const netMonthlyPassiveNeededNominal = Math.max(
    0,
    targetMonthlyPassiveNominal - otherPassiveNominal - rentalOffsetNominal
  );
  const swr = Math.max(0.01, lt.safeWithdrawalRatePct / 100);
  const requiredCorpusNominal = (netMonthlyPassiveNeededNominal * 12) / swr;

  return {
    requiredCorpusNominal,
    netMonthlyPassiveNeededNominal,
    targetMonthlyPassiveNominal,
  };
}

/**
 * Core high-speed numeric month-by-month simulation pass (single nominal internal clock).
 * Safe to invoke inside bisection loops (~0.1ms per 480-month pass).
 */
function simulateMonthlyCore(
  plan: GoalsPlanState,
  baseline: LiveBaselineSnapshot,
  cfg: InternalSimConfig,
  targetMonthIndex: number
): InternalSimResult {
  const {
    baseYear,
    baseMonthZeroIdx,
    horizonMonths,
    extraMonthlySavings,
    spendReductionPct,
    cashYieldAnnual,
    taxableReturnAnnual,
    retirementReturnAnnual,
    inflationAnnual,
    incomeGrowthDeltaPct,
    collectTimeline,
  } = cfg;

  const a = plan.assumptions;
  const lt = plan.longTermTarget;

  const cashRateM = annualToMonthlyRate(cashYieldAnnual);
  const taxRateM = annualToMonthlyRate(taxableReturnAnnual);
  const retRateM = annualToMonthlyRate(retirementReturnAnnual);
  const inflRateM = annualToMonthlyRate(inflationAnnual);
  const swr = Math.max(0.01, lt.safeWithdrawalRatePct / 100);
  const liqTaxRate = Math.min(0.4, Math.max(0, a.taxableLiquidationTaxPct / 100));
  const taxableGrossUp = liqTaxRate < 0.99 ? 1 / (1 - liqTaxRate) : 1;
  const surplusToTaxableFrac = Math.min(1, Math.max(0, a.surplusToTaxablePct / 100));

  let cash = Math.max(0, baseline.liquidCash);
  let taxable = Math.max(0, baseline.taxableInvestments);
  let retirement = Math.max(0, baseline.retirementBalance);

  const spendMultiplier = Math.max(0.1, 1 - Math.min(80, Math.max(0, spendReductionPct)) / 100);
  const baseMonthlySpend0 = Math.max(0, baseline.monthlySpending) * spendMultiplier;
  const baseEmergencyFloor0 = baseMonthlySpend0 * Math.max(0, a.emergencyReserveMonths);

  // Prepare enabled income streams (pure numeric state)
  const streams = baseline.effectiveStreams
    .filter((s) => s.enabled)
    .map((s) => ({
      id: s.id,
      monthly: Math.max(0, s.effectiveMonthlyNet),
      annualGrowthFactor: Math.max(0.5, 1 + (s.annualGrowthPct + incomeGrowthDeltaPct) / 100),
      annualBonus: Math.max(0, s.annualBonus),
      bonusMonth: Math.max(1, Math.min(12, Math.round(s.bonusMonth || 12))),
    }));
  const streamById = new Map(streams.map((s) => [s.id, s]));

  // Prepare life events with precomputed month indices (preserving optional streamId for linked raises)
  const events = plan.lifeEvents
    .map((ev) => {
      const startIdx = monthKeyToOffset(ev.effectiveMonth, baseYear, baseMonthZeroIdx);
      const endIdx = ev.endMonth ? monthKeyToOffset(ev.endMonth, baseYear, baseMonthZeroIdx) : null;
      return {
        type: ev.type,
        streamId: ev.streamId || null,
        startIdx: startIdx ?? -9999,
        endIdx,
        monthlyDelta: Number(ev.monthlyDelta) || 0,
        oneTimeAmount: Math.max(0, Number(ev.oneTimeAmount) || 0),
        bucket: ev.bucket || 'cash',
      };
    })
    .filter((e) => e.startIdx > -9999);

  // Prepare active goals sorted strictly by priority & carve out linked dedicated accounts (zero double-counting!)
  interface DedicatedGoalLotState {
    isLinked: boolean;
    sourceBucket: DedicatedAccountSourceBucket;
    startingGross: number;
    grossBalance: number;
    costBasis: number;
    totalContributions: number;
    monthlyRate: number;
    monthlyContribution: number;
    taxMode: DedicatedAccountTaxMode;
    taxRate: number;
  }

  const liveFundingList =
    Array.isArray(baseline.liveFundingAccounts) && baseline.liveFundingAccounts.length > 0
      ? baseline.liveFundingAccounts
      : baseline.liveTaxableAccounts || [];
  const liveFundingById = new Map<string, LiveFundingAccountSnapshot>(
    liveFundingList.map((acc) => [acc.id, acc])
  );
  const remainingPctByAccountId = new Map<string, number>();
  const consumedHoldingsByAccountId = new Map<string, Map<string, number>>();

  const sortedGoals = [...plan.goals].sort((x, y) => x.priority - y.priority);
  const goalStates = sortedGoals.map((g) => {
    const req = computeGoalFundingRequirement(g, baseMonthlySpend0);
    const targetIdx = g.targetMode === 'fixed_date' ? monthKeyToOffset(g.targetDate, baseYear, baseMonthZeroIdx) : null;
    const isPastDue = Boolean(!g.completed && g.targetMode === 'fixed_date' && targetIdx !== null && targetIdx < 0);

    const dedicatedLots: DedicatedGoalLotState[] = [];
    if (!g.completed && Array.isArray(g.dedicatedAccounts) && g.dedicatedAccounts.length > 0) {
      for (const d of g.dedicatedAccounts) {
        const liveAcc = d.accountId ? liveFundingById.get(d.accountId) : undefined;
        let startGross = 0;
        let isLinked = false;
        const sourceBucket: DedicatedAccountSourceBucket = liveAcc?.accountBucket || 'taxable';

        if (liveAcc) {
          const availPct = remainingPctByAccountId.get(liveAcc.id) ?? 100;
          const grantedPct = Math.min(availPct, Math.max(0, Math.min(100, d.allocationPct)));
          remainingPctByAccountId.set(liveAcc.id, Math.max(0, availPct - grantedPct));
          const requestedGross = liveAcc.balance * (grantedPct / 100);
          isLinked = true;
          // Cap startGross to the carved pool amount so bucket overrides (e.g. taxableInvestmentsOverride) are never exceeded
          if (sourceBucket === 'cash') {
            const carve = Math.min(cash, requestedGross);
            cash -= carve;
            startGross = carve;
          } else if (sourceBucket === 'retirement') {
            const carve = Math.min(retirement, requestedGross);
            retirement -= carve;
            startGross = carve;
          } else {
            const carve = Math.min(taxable, requestedGross);
            taxable -= carve;
            startGross = carve;
          }
        } else if (!d.accountId) {
          startGross = Math.max(0, Number(d.manualBalance) || 0);
          isLinked = false;
        } else if (!baseline.hasLiveData && (d.manualBalance || 0) > 0) {
          startGross =
            Math.max(0, Number(d.manualBalance) || 0) *
            (Math.min(100, Math.max(0, d.allocationPct)) / 100);
          isLinked = false;
        }

        const defaultBucketReturnPct =
          sourceBucket === 'cash'
            ? a.cashYieldPct
            : sourceBucket === 'retirement'
              ? a.retirementReturnPct
              : a.taxableReturnPct;
        const baseReturnPct =
          d.expectedReturnPct !== null && d.expectedReturnPct !== undefined
            ? d.expectedReturnPct
            : defaultBucketReturnPct;
        const effectiveReturnPct = Math.max(-20, baseReturnPct + cfg.returnRateShiftPct);
        const basisFrac = Math.min(100, Math.max(0, Number(d.costBasisPct) || 0)) / 100;

        let initialCostBasis = d.taxMode === 'ordinary_income' ? 0 : startGross * basisFrac;
        if (
          d.taxMode === 'capital_gains' &&
          liveAcc &&
          sourceBucket !== 'cash' &&
          d.costBasisSource !== 'manual' &&
          Array.isArray(liveAcc.holdings) &&
          liveAcc.holdings.length > 0 &&
          startGross > 0
        ) {
          let consumedMap = consumedHoldingsByAccountId.get(liveAcc.id);
          if (!consumedMap) {
            consumedMap = new Map<string, number>();
            consumedHoldingsByAccountId.set(liveAcc.id, consumedMap);
          }
          const basisRes = computeMostAppreciatedCostBasis({
            earmarkedDollars: startGross,
            accountBalance: liveAcc.balance,
            holdings: liveAcc.holdings,
            fallbackCostBasisPct: d.costBasisPct,
            consumedByHoldingId: consumedMap,
          });
          if (basisRes.hasSyncedBasis) {
            initialCostBasis = basisRes.effectiveCostBasisDollars;
          }
        }

        dedicatedLots.push({
          isLinked,
          sourceBucket,
          startingGross: startGross,
          grossBalance: startGross,
          costBasis: initialCostBasis,
          totalContributions: 0,
          monthlyRate: annualToMonthlyRate(effectiveReturnPct / 100),
          monthlyContribution: Math.max(0, Number(d.annualContribution) || 0) / 12,
          taxMode: d.taxMode,
          taxRate: Math.min(0.6, Math.max(0, (Number(d.taxRatePct) || 0) / 100)),
        });
      }
    }

    return {
      goal: g,
      upfrontToday: req.upfront,
      reserveToday: req.reserve,
      targetIdx,
      isPastDue,
      completed: Boolean(g.completed),
      completionMonth: g.completed ? 0 : (null as number | null),
      upfrontAtEvent: req.upfront,
      reserveAtEvent: req.reserve,
      shortfallAtDate: 0,
      postSavingsRate: null as number | null,
      allocatedNow: 0,
      dedicatedLots,
      dedicatedStartingGross: 0,
      dedicatedTaxNow: 0,
      dedicatedNetNow: 0,
      dedicatedTotalContributions: 0,
      dedicatedProjectedGross: 0,
      dedicatedProjectedGrowth: 0,
      dedicatedEstimatedTax: 0,
      dedicatedProjectedNet: 0,
      dedicatedLeftoverGross: 0,
    };
  });

  const evaluateDedicatedLots = (lots: DedicatedGoalLotState[]) => {
    let gross = 0;
    let tax = 0;
    let startingGross = 0;
    let totalContributions = 0;
    for (const lot of lots) {
      const lotTax =
        lot.taxMode === 'ordinary_income'
          ? lot.grossBalance * lot.taxRate
          : Math.max(0, lot.grossBalance - lot.costBasis) * lot.taxRate;
      gross += lot.grossBalance;
      tax += lotTax;
      startingGross += lot.startingGross;
      totalContributions += lot.totalContributions;
    }
    return {
      gross,
      tax,
      net: Math.max(0, gross - tax),
      startingGross,
      totalContributions,
    };
  };

  const liquidateDedicatedLots = (lots: DedicatedGoalLotState[], amountNeeded: number) => {
    const evalRes = evaluateDedicatedLots(lots);
    const { gross, tax, net, startingGross, totalContributions } = evalRes;
    const growthBeforeSale = gross - startingGross - totalContributions;

    if (lots.length === 0 || (gross <= 0 && net <= 0)) {
      return {
        grossBeforeSale: 0,
        growthBeforeSale: 0,
        totalContributions: 0,
        taxPaid: 0,
        netPaid: 0,
        leftoverGross: 0,
      };
    }

    const returnToSourceBucket = (bucket: DedicatedAccountSourceBucket, amount: number) => {
      if (amount <= 0) return;
      if (bucket === 'cash') cash += amount;
      else if (bucket === 'retirement') retirement += amount;
      else taxable += amount;
    };

    if (amountNeeded <= 0) {
      for (const lot of lots) {
        if (lot.isLinked) {
          returnToSourceBucket(lot.sourceBucket, lot.grossBalance);
        }
        lot.grossBalance = 0;
        lot.costBasis = 0;
      }
      return {
        grossBeforeSale: gross,
        growthBeforeSale,
        totalContributions,
        taxPaid: 0,
        netPaid: 0,
        leftoverGross: gross,
      };
    }

    if (net >= amountNeeded && net > 0) {
      const frac = Math.min(1, Math.max(0, amountNeeded / net));
      const remFrac = 1 - frac;
      const taxPaid = tax * frac;
      const netPaid = amountNeeded;
      const leftoverGross = gross * remFrac;

      for (const lot of lots) {
        const lotTax =
          lot.taxMode === 'ordinary_income'
            ? lot.grossBalance * lot.taxRate
            : Math.max(0, lot.grossBalance - lot.costBasis) * lot.taxRate;
        if (lot.isLinked) {
          returnToSourceBucket(lot.sourceBucket, lot.grossBalance * remFrac);
        } else {
          taxable += Math.max(0, lot.grossBalance - lotTax) * remFrac;
        }
        lot.grossBalance = 0;
        lot.costBasis = 0;
      }

      return {
        grossBeforeSale: gross,
        growthBeforeSale,
        totalContributions,
        taxPaid,
        netPaid,
        leftoverGross,
      };
    }

    for (const lot of lots) {
      lot.grossBalance = 0;
      lot.costBasis = 0;
    }

    return {
      grossBeforeSale: gross,
      growthBeforeSale,
      totalContributions,
      taxPaid: tax,
      netPaid: net,
      leftoverGross: 0,
    };
  };

  // Priority Waterfall Allocation at Month 0 (zero double-counting!)
  {
    let freeCash = Math.max(0, cash - baseEmergencyFloor0);
    let freeTaxable = Math.max(0, taxable);
    // First credit ring-fenced dedicated investment accounts + explicit cash/taxable earmarks
    for (const gs of goalStates) {
      if (gs.completed) {
        gs.allocatedNow = gs.upfrontToday;
        continue;
      }
      const dedNow = evaluateDedicatedLots(gs.dedicatedLots);
      gs.dedicatedStartingGross = dedNow.startingGross;
      gs.dedicatedTaxNow = dedNow.tax;
      gs.dedicatedNetNow = dedNow.net;
      gs.dedicatedProjectedGross = dedNow.startingGross;
      gs.dedicatedEstimatedTax = dedNow.tax;
      gs.dedicatedProjectedNet = dedNow.net;
      gs.allocatedNow = Math.min(gs.upfrontToday, dedNow.net);

      const remAfterDedicated = Math.max(0, gs.upfrontToday - gs.allocatedNow);
      const earmark = Math.min(remAfterDedicated, Math.max(0, gs.goal.dedicatedSaved || 0));
      if (earmark > 0) {
        if (gs.goal.fundingBucket === 'cash') {
          const take = Math.min(freeCash, earmark);
          freeCash -= take;
          gs.allocatedNow += take;
        } else if (gs.goal.fundingBucket === 'taxable') {
          const take = Math.min(freeTaxable, earmark);
          freeTaxable -= take;
          gs.allocatedNow += take;
        } else {
          const takeCash = Math.min(freeCash, earmark);
          freeCash -= takeCash;
          const rem = earmark - takeCash;
          const takeTax = Math.min(freeTaxable, rem);
          freeTaxable -= takeTax;
          gs.allocatedNow += takeCash + takeTax;
        }
      }
    }
    // Then waterfall remaining unencumbered funds in priority order
    for (const gs of goalStates) {
      if (gs.completed) continue;
      const need = Math.max(0, gs.upfrontToday - gs.allocatedNow);
      if (need <= 0) continue;
      if (gs.goal.fundingBucket === 'cash') {
        const take = Math.min(freeCash, need);
        freeCash -= take;
        gs.allocatedNow += take;
      } else if (gs.goal.fundingBucket === 'taxable') {
        const take = Math.min(freeTaxable, need);
        freeTaxable -= take;
        gs.allocatedNow += take;
      } else {
        const takeCash = Math.min(freeCash, need);
        freeCash -= takeCash;
        const rem = need - takeCash;
        const takeTax = Math.min(freeTaxable, rem);
        freeTaxable -= takeTax;
        gs.allocatedNow += takeCash + takeTax;
      }
    }
  }

  // Active post-completion expense shifts triggered by completed goals during simulation
  const activePostGoalDeltas: Array<{ startM: number; endM: number | null; monthlyDelta: number }> = [];

  const annualTimeline: TimelinePoint[] = [];
  const milestoneMarkers: GoalsSimulationOutput['milestoneMarkers'] = [];
  let hasCashflowDeficit = false;
  let effectiveMonthlyIncome0 = 0;
  let effectiveMonthlyExpenses0 = 0;
  let effectiveMonthlySurplus0 = 0;
  const sumLinkedDedicatedByBucket = () => {
    let linkedCash = 0;
    let linkedTaxable = 0;
    let linkedRetirement = 0;
    for (const gs of goalStates) {
      if (gs.completed || gs.dedicatedLots.length === 0) continue;
      for (const lot of gs.dedicatedLots) {
        if (!lot.isLinked) continue;
        if (lot.sourceBucket === 'cash') linkedCash += lot.grossBalance;
        else if (lot.sourceBucket === 'retirement') linkedRetirement += lot.grossBalance;
        else linkedTaxable += lot.grossBalance;
      }
    }
    return { linkedCash, linkedTaxable, linkedRetirement };
  };
  const initLinked = sumLinkedDedicatedByBucket();
  let finalInvestableAtTarget =
    cash + initLinked.linkedCash + taxable + initLinked.linkedTaxable + (lt.includeRetirement ? retirement + initLinked.linkedRetirement : 0);
  let finalTaxablePlusCashAtTarget = cash + initLinked.linkedCash + taxable + initLinked.linkedTaxable;
  let earliestTargetCrossMonth: number | null = null;

  // Helper to disburse upfront amount from a funding bucket while preserving floor
  const getAvailableForBucket = (bucket: FundingBucket, protectedCashFloor: number): number => {
    const availCash = Math.max(0, cash - protectedCashFloor);
    const availTaxNet = Math.max(0, taxable) * (1 - liqTaxRate);
    if (bucket === 'cash') return availCash;
    if (bucket === 'taxable') return availTaxNet;
    return availCash + availTaxNet;
  };

  const disburseFromBucket = (bucket: FundingBucket, amountNeeded: number, protectedCashFloor: number): number => {
    if (amountNeeded <= 0) return 0;
    let paid = 0;
    if (bucket === 'cash') {
      const avail = Math.max(0, cash - protectedCashFloor);
      paid = Math.min(avail, amountNeeded);
      cash -= paid;
    } else if (bucket === 'taxable') {
      const grossNeeded = amountNeeded * taxableGrossUp;
      const grossTaken = Math.min(Math.max(0, taxable), grossNeeded);
      taxable -= grossTaken;
      paid = grossTaken * (1 - liqTaxRate);
    } else {
      // Blended: draw cash above reserve floor first, then taxable
      const availCash = Math.max(0, cash - protectedCashFloor);
      const fromCash = Math.min(availCash, amountNeeded);
      cash -= fromCash;
      paid += fromCash;
      const rem = amountNeeded - fromCash;
      if (rem > 0) {
        const grossNeeded = rem * taxableGrossUp;
        const grossTaken = Math.min(Math.max(0, taxable), grossNeeded);
        taxable -= grossTaken;
        paid += grossTaken * (1 - liqTaxRate);
      }
    }
    return paid;
  };

  let inflCumulative = 1;
  const maxFixedGoalIdx = goalStates.reduce((acc, gs) => {
    if (!gs.completed && !gs.isPastDue && gs.goal.targetMode === 'fixed_date' && gs.targetIdx !== null) {
      return Math.max(acc, gs.targetIdx);
    }
    return acc;
  }, 0);
  const effectiveHorizon = Math.min(
    MAX_HORIZON_MONTHS,
    Math.max(horizonMonths, targetMonthIndex, maxFixedGoalIdx)
  );

  for (let m = 0; m <= effectiveHorizon; m++) {
    if (m > 0) {
      inflCumulative *= 1 + inflRateM;
      // Annual stream raises step cleanly on anniversary months (12, 24, 36...)
      if (m % 12 === 0) {
        for (const s of streams) {
          s.monthly *= s.annualGrowthFactor;
        }
      }
    }

    const calendarMonthNum = ((baseMonthZeroIdx + m) % 12) + 1;
    let monthlyIncome = baseline.rentalNetCashflow * inflCumulative;
    for (const s of streams) {
      monthlyIncome += s.monthly;
      if (m > 0 && s.annualBonus > 0 && calendarMonthNum === s.bonusMonth) {
        monthlyIncome += s.annualBonus;
      }
    }

    let monthlyExpenses = baseMonthlySpend0 * inflCumulative;

    // Apply dated life events (honoring ev.streamId for promotions/raises linked to an income stream)
    for (const ev of events) {
      if (ev.type === 'one_time_inflow') {
        if (m === ev.startIdx && ev.oneTimeAmount > 0) {
          if (ev.bucket === 'taxable') taxable += ev.oneTimeAmount;
          else cash += ev.oneTimeAmount;
        }
      } else if (m >= ev.startIdx && (ev.endIdx === null || m <= ev.endIdx)) {
        if (ev.type === 'income_change') {
          if (ev.streamId) {
            const linkedStream = streamById.get(ev.streamId);
            if (!linkedStream) continue; // Skip promotion/event when linked income stream is disabled
            const yearsSinceEvent = Math.floor(Math.max(0, m - ev.startIdx) / 12);
            monthlyIncome += ev.monthlyDelta * Math.pow(linkedStream.annualGrowthFactor, yearsSinceEvent);
          } else {
            monthlyIncome += ev.monthlyDelta;
          }
        } else if (ev.type === 'recurring_expense_shift') {
          monthlyExpenses += ev.monthlyDelta;
        }
      }
    }

    // Apply post-completion monthly deltas from previously completed goals
    for (const pg of activePostGoalDeltas) {
      if (m >= pg.startM && (pg.endM === null || m <= pg.endM)) {
        monthlyExpenses += pg.monthlyDelta;
      }
    }

    monthlyIncome = Math.max(0, monthlyIncome);
    monthlyExpenses = Math.max(0, monthlyExpenses);

    const monthlySurplus = monthlyIncome - monthlyExpenses + extraMonthlySavings;
    if (m === 0) {
      effectiveMonthlyIncome0 = monthlyIncome;
      effectiveMonthlyExpenses0 = monthlyExpenses;
      effectiveMonthlySurplus0 = monthlySurplus;
    }
    if (monthlySurplus < -1) hasCashflowDeficit = true;

    const currentEmergencyFloor = monthlyExpenses * Math.max(0, a.emergencyReserveMonths);

    // Month > 0: compound balances and route cashflow
    if (m > 0) {
      cash *= 1 + cashRateM;
      taxable *= 1 + taxRateM;
      retirement *= 1 + retRateM;

      // Compound ring-fenced dedicated investment lots (RSUs / brokerage earmarks)
      for (const gs of goalStates) {
        if (gs.completed || gs.dedicatedLots.length === 0) continue;
        for (const lot of gs.dedicatedLots) {
          lot.grossBalance = Math.max(0, lot.grossBalance * (1 + lot.monthlyRate));
          if (lot.monthlyContribution > 0) {
            lot.grossBalance += lot.monthlyContribution;
            lot.totalContributions += lot.monthlyContribution;
            if (lot.taxMode === 'capital_gains') {
              lot.costBasis += lot.monthlyContribution;
            }
          }
        }
      }

      if (monthlySurplus >= 0) {
        const retContrib = Math.min(monthlySurplus, Math.max(0, baseline.monthlyRetirementContribution));
        retirement += retContrib;
        let remSurplus = monthlySurplus - retContrib;

        // First protect emergency floor
        if (cash < currentEmergencyFloor && remSurplus > 0) {
          const topUp = Math.min(remSurplus, currentEmergencyFloor - cash);
          cash += topUp;
          remSurplus -= topUp;
        }

        // Direct surplus toward highest-priority incomplete goal's bucket
        if (remSurplus > 0) {
          const nextGoal = goalStates.find((gs) => !gs.completed && !gs.isPastDue);
          if (nextGoal && nextGoal.goal.fundingBucket === 'cash') {
            cash += remSurplus;
          } else if (nextGoal && nextGoal.goal.fundingBucket === 'taxable') {
            taxable += remSurplus;
          } else {
            const toTaxable = remSurplus * surplusToTaxableFrac;
            taxable += toTaxable;
            cash += remSurplus - toTaxable;
          }
        }
      } else {
        // Deficit: draw down cash first, then taxable (clamped at 0)
        let deficit = -monthlySurplus;
        const fromCash = Math.min(cash, deficit);
        cash -= fromCash;
        deficit -= fromCash;
        if (deficit > 0) {
          const fromTax = Math.min(taxable, deficit);
          taxable -= fromTax;
        }
      }
    }

    // Evaluate goals in strict priority order:
    // - An unfunded projected goal blocks lower-priority projected goals (blockProjected = true),
    //   but NEVER blocks lower-priority fixed_date goals due this month!
    const monthMilestones: string[] = [];
    let blockProjected = false;
    for (const gs of goalStates) {
      if (gs.completed || gs.isPastDue) continue;
      const g = gs.goal;
      const goalInfl = g.inflationAdjusted ? inflCumulative : 1;
      const upfrontNeed = gs.upfrontToday * goalInfl;
      const reserveFloorForGoal = Math.max(
        currentEmergencyFloor,
        g.postPurchaseReserveMonths && g.postPurchaseReserveMonths > 0
          ? (monthlyExpenses + Math.max(0, g.postCompletionMonthlyDelta || 0)) * g.postPurchaseReserveMonths
          : gs.reserveToday * goalInfl
      );

      if (g.targetMode === 'fixed_date' && gs.targetIdx !== null) {
        if (m === gs.targetIdx) {
          const dedEval = evaluateDedicatedLots(gs.dedicatedLots);
          const bucketAvail = getAvailableForBucket(g.fundingBucket, reserveFloorForGoal);
          const totalAvail = dedEval.net + bucketAvail;
          const shortfall = Math.max(0, upfrontNeed - totalAvail);
          const liq = liquidateDedicatedLots(gs.dedicatedLots, upfrontNeed);
          const remNeed = Math.max(0, upfrontNeed - liq.netPaid);
          if (remNeed > 0) {
            disburseFromBucket(g.fundingBucket, remNeed, reserveFloorForGoal);
          }
          gs.dedicatedTotalContributions = liq.totalContributions;
          gs.dedicatedProjectedGross = liq.grossBeforeSale;
          gs.dedicatedProjectedGrowth = liq.growthBeforeSale;
          gs.dedicatedEstimatedTax = liq.taxPaid;
          gs.dedicatedProjectedNet = liq.netPaid;
          gs.dedicatedLeftoverGross = liq.leftoverGross;

          gs.completed = true;
          gs.completionMonth = m;
          gs.upfrontAtEvent = upfrontNeed;
          gs.reserveAtEvent = reserveFloorForGoal;
          gs.shortfallAtDate = shortfall;
          const postSpend = Math.max(0, monthlyExpenses + (g.postCompletionMonthlyDelta || 0));
          gs.postSavingsRate =
            monthlyIncome > 0 ? ((monthlyIncome - postSpend + extraMonthlySavings) / monthlyIncome) * 100 : 0;

          if (g.postCompletionMonthlyDelta && g.postCompletionMonthlyDelta !== 0) {
            activePostGoalDeltas.push({
              startM: m + 1,
              endM: g.postCompletionDeltaMonths ? m + g.postCompletionDeltaMonths : null,
              monthlyDelta: g.postCompletionMonthlyDelta,
            });
          }
          monthMilestones.push(g.title);
          if (collectTimeline) {
            milestoneMarkers.push({
              monthIndex: m,
              monthKey: formatMonthKeyFromOffset(baseYear, baseMonthZeroIdx, m),
              year: baseYear + Math.floor((baseMonthZeroIdx + m) / 12),
              age: Number((lt.currentAge + m / 12).toFixed(1)),
              label: g.title,
              amount: upfrontNeed,
            });
          }
        }
      } else {
        // Projected mode: only allow lower-priority projected goals after higher-priority incomplete projected goals
        if (blockProjected) continue;
        const dedEval = evaluateDedicatedLots(gs.dedicatedLots);
        const bucketAvail = getAvailableForBucket(g.fundingBucket, reserveFloorForGoal);
        const totalAvail = dedEval.net + bucketAvail;
        if (totalAvail >= upfrontNeed) {
          const liq = liquidateDedicatedLots(gs.dedicatedLots, upfrontNeed);
          const remNeed = Math.max(0, upfrontNeed - liq.netPaid);
          if (remNeed > 0) {
            disburseFromBucket(g.fundingBucket, remNeed, reserveFloorForGoal);
          }
          gs.dedicatedTotalContributions = liq.totalContributions;
          gs.dedicatedProjectedGross = liq.grossBeforeSale;
          gs.dedicatedProjectedGrowth = liq.growthBeforeSale;
          gs.dedicatedEstimatedTax = liq.taxPaid;
          gs.dedicatedProjectedNet = liq.netPaid;
          gs.dedicatedLeftoverGross = liq.leftoverGross;

          gs.completed = true;
          gs.completionMonth = m;
          gs.upfrontAtEvent = upfrontNeed;
          gs.reserveAtEvent = reserveFloorForGoal;
          gs.shortfallAtDate = 0;
          const postSpend = Math.max(0, monthlyExpenses + (g.postCompletionMonthlyDelta || 0));
          gs.postSavingsRate =
            monthlyIncome > 0 ? ((monthlyIncome - postSpend + extraMonthlySavings) / monthlyIncome) * 100 : 0;

          if (g.postCompletionMonthlyDelta && g.postCompletionMonthlyDelta !== 0) {
            activePostGoalDeltas.push({
              startM: m + 1,
              endM: g.postCompletionDeltaMonths ? m + g.postCompletionDeltaMonths : null,
              monthlyDelta: g.postCompletionMonthlyDelta,
            });
          }
          monthMilestones.push(g.title);
          if (collectTimeline) {
            milestoneMarkers.push({
              monthIndex: m,
              monthKey: formatMonthKeyFromOffset(baseYear, baseMonthZeroIdx, m),
              year: baseYear + Math.floor((baseMonthZeroIdx + m) / 12),
              age: Number((lt.currentAge + m / 12).toFixed(1)),
              label: g.title,
              amount: upfrontNeed,
            });
          }
        } else {
          // Block lower-priority projected goals this month without skipping fixed_date goals due at month m
          blockProjected = true;
          continue;
        }
      }
    }

    const activeLinked = sumLinkedDedicatedByBucket();
    const effectiveCash = cash + activeLinked.linkedCash;
    const effectiveTaxable = taxable + activeLinked.linkedTaxable;
    const effectiveRetirement = retirement + activeLinked.linkedRetirement;
    const totalInvestable =
      effectiveCash + effectiveTaxable + (lt.includeRetirement ? effectiveRetirement : 0);
    const totalNetLiquid = effectiveCash + effectiveTaxable;

    if (m === targetMonthIndex) {
      finalInvestableAtTarget = totalInvestable;
      finalTaxablePlusCashAtTarget = totalNetLiquid;
    }

    if (earliestTargetCrossMonth === null) {
      const reqAtM = getRequiredCorpusNominalAtMonth(plan, baseline, inflationAnnual, m);
      const hasValidTarget =
        lt.mode === 'passive_income' ? lt.targetMonthlyPassiveIncome > 0 : lt.targetCorpusAmount > 0;
      if (hasValidTarget && totalInvestable >= reqAtM.requiredCorpusNominal) {
        earliestTargetCrossMonth = m;
      }
    }

    if (
      collectTimeline &&
      (m === 0 || m % 12 === 0 || m === targetMonthIndex || m === effectiveHorizon || monthMilestones.length > 0)
    ) {
      const deflator = inflCumulative > 0 ? 1 / inflCumulative : 1;
      const otherStartOk =
        lt.otherPassiveStartAge === null ||
        lt.otherPassiveStartAge === undefined ||
        lt.currentAge + m / 12 >= lt.otherPassiveStartAge;
      const supplementalNominal =
        (otherStartOk ? Math.max(0, lt.otherMonthlyPassiveIncome) * inflCumulative : 0) +
        (lt.creditRentalCashflow ? Math.max(0, baseline.rentalNetCashflow) * inflCumulative : 0);
      const nominalPassiveIncome = (totalInvestable * swr) / 12 + supplementalNominal;

      // Avoid duplicate monthIndex entries if milestone coincides with annual tick
      const prev = annualTimeline[annualTimeline.length - 1];
      if (!prev || prev.monthIndex !== m) {
        annualTimeline.push({
          monthIndex: m,
          monthKey: formatMonthKeyFromOffset(baseYear, baseMonthZeroIdx, m),
          year: baseYear + Math.floor((baseMonthZeroIdx + m) / 12),
          age: Number((lt.currentAge + m / 12).toFixed(1)),
          cash: effectiveCash,
          taxable: effectiveTaxable,
          retirement: effectiveRetirement,
          totalInvestable,
          totalNetLiquid,
          totalAllBuckets: effectiveCash + effectiveTaxable + effectiveRetirement,
          realTotalInvestable: totalInvestable * deflator,
          monthlyIncome,
          monthlyExpenses,
          monthlySurplus,
          realMonthlyIncome: monthlyIncome * deflator,
          realMonthlyExpenses: monthlyExpenses * deflator,
          nominalPassiveIncome,
          realPassiveIncome: nominalPassiveIncome * deflator,
          milestoneEvents: monthMilestones,
        });
      }
    }
  }

  // Finalize per-goal simulation results
  const goalResults: GoalSimulationResult[] = goalStates.map((gs) => {
    const g = gs.goal;
    const progressPct =
      gs.upfrontToday > 0 ? Math.min(100, Math.max(0, (gs.allocatedNow / gs.upfrontToday) * 100)) : 100;

    let status: GoalSimulationResult['status'];
    let requiredExtraMonthly = 0;

    if (g.completed) {
      status = 'completed';
    } else if (gs.isPastDue) {
      status = 'past_due';
      requiredExtraMonthly = Math.max(0, gs.upfrontToday - gs.allocatedNow);
    } else if (g.targetMode === 'fixed_date') {
      if (!gs.completed) {
        status = 'unreachable';
        const months = Math.max(1, gs.targetIdx ?? effectiveHorizon);
        requiredExtraMonthly = Math.max(0, gs.upfrontToday - gs.allocatedNow) / months;
      } else if (gs.shortfallAtDate > 1) {
        status = 'behind';
        const months = Math.max(1, gs.targetIdx ?? 1);
        requiredExtraMonthly = gs.shortfallAtDate / months;
      } else {
        status = progressPct >= 100 ? 'ahead' : 'on_track';
      }
    } else {
      if (gs.completionMonth !== null) {
        status = gs.completionMonth === 0 ? 'ahead' : 'projected';
      } else {
        status = 'unreachable';
        // Compute rough monthly savings needed to achieve within 10 years (120 months)
        const remaining = Math.max(0, gs.upfrontToday - gs.allocatedNow);
        requiredExtraMonthly = remaining / 120;
      }
    }

    const dedicatedAccountsCount = Array.isArray(g.dedicatedAccounts) ? g.dedicatedAccounts.length : 0;
    const monthsForHorizonCheck =
      g.targetMode === 'fixed_date' ? gs.targetIdx : gs.completionMonth;
    const shortHorizonTaxableWarning = Boolean(
      !g.completed &&
        (g.fundingBucket === 'taxable' || g.fundingBucket === 'blended' || dedicatedAccountsCount > 0) &&
        monthsForHorizonCheck !== null &&
        monthsForHorizonCheck >= 0 &&
        monthsForHorizonCheck < 36
    );

    return {
      goalId: g.id,
      title: g.title,
      kind: g.kind,
      templateId: g.templateId,
      category: g.category,
      priority: g.priority,
      targetMode: g.targetMode,
      purchaseMode: g.purchaseMode,
      fundingBucket: g.fundingBucket,
      status,
      upfrontToday: gs.upfrontToday,
      upfrontAtEvent: gs.upfrontAtEvent,
      reserveRequired: gs.reserveAtEvent,
      allocatedNow: gs.allocatedNow,
      progressPct,
      targetDate: g.targetDate,
      projectedCompletionMonth:
        gs.completionMonth !== null
          ? formatMonthKeyFromOffset(baseYear, baseMonthZeroIdx, gs.completionMonth)
          : null,
      monthsToCompletion: gs.completionMonth,
      shortfallAtDate: gs.shortfallAtDate,
      requiredExtraMonthly,
      shortHorizonTaxableWarning,
      postCompletionMonthlyDelta: Number(g.postCompletionMonthlyDelta) || 0,
      postCompletionDeltaMonths: g.postCompletionDeltaMonths ?? null,
      postCompletionSavingsRatePct: gs.postSavingsRate,
      dedicatedAccountsCount,
      dedicatedStartingGross: gs.dedicatedStartingGross,
      dedicatedNetNow: gs.dedicatedNetNow,
      dedicatedTotalContributions: gs.dedicatedTotalContributions,
      dedicatedProjectedGross: gs.dedicatedProjectedGross,
      dedicatedProjectedGrowth: gs.dedicatedProjectedGrowth,
      dedicatedEstimatedTax: gs.dedicatedEstimatedTax,
      dedicatedProjectedNet: gs.dedicatedProjectedNet,
      dedicatedLeftoverGross: gs.dedicatedLeftoverGross,
    };
  });

  return {
    finalInvestableAtTarget,
    finalTaxablePlusCashAtTarget,
    goalResults,
    annualTimeline,
    milestoneMarkers,
    hasCashflowDeficit,
    effectiveMonthlyIncome0,
    effectiveMonthlyExpenses0,
    effectiveMonthlySurplus0,
    earliestTargetCrossMonth,
  };
}

function buildEffectiveConfig(
  plan: GoalsPlanState,
  whatIf: WhatIfOverrides,
  baseYear: number,
  baseMonthZeroIdx: number,
  targetMonthIndex: number,
  collectTimeline: boolean
): InternalSimConfig {
  const preset = PRESET_DELTAS[whatIf.preset] || PRESET_DELTAS.baseline;
  const a = plan.assumptions;
  const returnRateShiftPct = preset.returnDelta + (whatIf.returnRateDeltaPct || 0);

  const cashYieldAnnual = Math.max(0, (a.cashYieldPct + preset.returnDelta * 0.25) / 100);
  const taxableReturnAnnual = Math.max(
    -0.05,
    (a.taxableReturnPct + returnRateShiftPct) / 100
  );
  const retirementReturnAnnual = Math.max(
    -0.05,
    (a.retirementReturnPct + returnRateShiftPct) / 100
  );
  const inflationAnnual = Math.max(
    0,
    (a.inflationRatePct + preset.inflationDelta + whatIf.inflationDeltaPct) / 100
  );

  // Horizon extends at least 20 years, or target + 5 years, capped at 480 months
  const horizonMonths = Math.min(MAX_HORIZON_MONTHS, Math.max(240, targetMonthIndex + 60));

  return {
    baseYear,
    baseMonthZeroIdx,
    horizonMonths,
    extraMonthlySavings: Math.max(0, whatIf.extraMonthlySavings || 0),
    spendReductionPct: Math.min(60, Math.max(0, (whatIf.spendReductionPct || 0) + preset.spendTrimPct)),
    cashYieldAnnual,
    taxableReturnAnnual,
    retirementReturnAnnual,
    returnRateShiftPct,
    inflationAnnual,
    incomeGrowthDeltaPct: preset.incomeGrowthDelta,
    collectTimeline,
  };
}

/**
 * Full deterministic simulation + exact Long-Term Target bisection solver.
 */
export function runGoalsSimulation(
  plan: GoalsPlanState,
  baseline: LiveBaselineSnapshot,
  whatIf: WhatIfOverrides = DEFAULT_WHAT_IF_OVERRIDES,
  nowDate: Date = new Date()
): GoalsSimulationOutput {
  const baseYear = nowDate.getFullYear();
  const baseMonthZeroIdx = nowDate.getMonth();
  const { targetAge, targetYear, monthsToTarget } = getTargetMonths(plan, baseYear);

  const cfg = buildEffectiveConfig(plan, whatIf, baseYear, baseMonthZeroIdx, monthsToTarget, true);
  const sim = simulateMonthlyCore(plan, baseline, cfg, monthsToTarget);

  const lt = plan.longTermTarget;
  const inflFactorAtTarget = Math.pow(1 + annualToMonthlyRate(cfg.inflationAnnual), monthsToTarget);
  const deflatorAtTarget = lt.expressInTodaysDollars && inflFactorAtTarget > 0 ? 1 / inflFactorAtTarget : 1;

  const { requiredCorpusNominal, targetMonthlyPassiveNominal } = getRequiredCorpusNominalAtMonth(
    plan,
    baseline,
    cfg.inflationAnnual,
    monthsToTarget
  );

  const projectedCorpusNominal = sim.finalInvestableAtTarget;
  const requiredCorpusDisplay = requiredCorpusNominal * deflatorAtTarget;
  const projectedCorpusDisplay = projectedCorpusNominal * deflatorAtTarget;

  const swr = Math.max(0.01, lt.safeWithdrawalRatePct / 100);
  const otherStartOk =
    lt.otherPassiveStartAge === null ||
    lt.otherPassiveStartAge === undefined ||
    targetAge >= lt.otherPassiveStartAge;
  const supplementalNominal =
    (otherStartOk ? Math.max(0, lt.otherMonthlyPassiveIncome) * (lt.expressInTodaysDollars ? inflFactorAtTarget : 1) : 0) +
    (lt.creditRentalCashflow ? Math.max(0, baseline.rentalNetCashflow) * (lt.expressInTodaysDollars ? inflFactorAtTarget : 1) : 0);

  const projectedMonthlyPassiveNominal = (projectedCorpusNominal * swr) / 12 + supplementalNominal;
  const projectedMonthlyPassiveReal = inflFactorAtTarget > 0 ? projectedMonthlyPassiveNominal / inflFactorAtTarget : projectedMonthlyPassiveNominal;
  const projectedMonthlyPassiveDisplay = lt.expressInTodaysDollars
    ? projectedMonthlyPassiveReal
    : projectedMonthlyPassiveNominal;
  const targetMonthlyPassiveDisplay = lt.expressInTodaysDollars
    ? targetMonthlyPassiveNominal / inflFactorAtTarget
    : targetMonthlyPassiveNominal;

  const fundedPct =
    requiredCorpusNominal > 0 ? (projectedCorpusNominal / requiredCorpusNominal) * 100 : 100;
  const corpusGapNominal = requiredCorpusNominal - projectedCorpusNominal;
  const corpusGapDisplay = corpusGapNominal * deflatorAtTarget;

  let status: LongTermTargetResult['status'] = 'action_needed';
  if (fundedPct >= 99.5) status = 'on_track';
  else if (fundedPct >= 85) status = 'close';

  // Exact goal-aware bisection solver for additionalMonthlySavingsNeeded (when behind)
  // or monthlyCushionWhenAhead (when ahead)
  let additionalMonthlySavingsNeeded = 0;
  let monthlyCushionWhenAhead = 0;
  let equivalentSpendTrimPct: number | null = null;

  if (monthsToTarget > 0 && requiredCorpusNominal > 0) {
    const fastCfg: InternalSimConfig = {
      ...cfg,
      horizonMonths: monthsToTarget,
      collectTimeline: false,
    };

    if (corpusGapNominal > 1) {
      // Dynamic upper bracket so short-horizon large targets never saturate
      let lo = 0;
      let hi = Math.max(500, corpusGapNominal / monthsToTarget);
      const maxHi = Math.max(250_000, (requiredCorpusNominal / monthsToTarget) * 2);
      for (let step = 0; step < 12 && hi < maxHi; step++) {
        const test = simulateMonthlyCore(
          plan,
          baseline,
          { ...fastCfg, extraMonthlySavings: cfg.extraMonthlySavings + hi },
          monthsToTarget
        );
        if (test.finalInvestableAtTarget >= requiredCorpusNominal) break;
        hi = Math.min(maxHi, hi * 2);
      }

      for (let iter = 0; iter < 26; iter++) {
        const mid = (lo + hi) / 2;
        const test = simulateMonthlyCore(
          plan,
          baseline,
          { ...fastCfg, extraMonthlySavings: cfg.extraMonthlySavings + mid },
          monthsToTarget
        );
        if (test.finalInvestableAtTarget >= requiredCorpusNominal) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      additionalMonthlySavingsNeeded = hi;

      // Equivalent spend trim solver (in 0..50% band)
      if (baseline.monthlySpending > 100) {
        const maxTrimTest = simulateMonthlyCore(
          plan,
          baseline,
          { ...fastCfg, spendReductionPct: Math.min(60, cfg.spendReductionPct + 50) },
          monthsToTarget
        );
        if (maxTrimTest.finalInvestableAtTarget >= requiredCorpusNominal) {
          let sLo = 0;
          let sHi = 50;
          for (let iter = 0; iter < 18; iter++) {
            const sMid = (sLo + sHi) / 2;
            const test = simulateMonthlyCore(
              plan,
              baseline,
              { ...fastCfg, spendReductionPct: Math.min(60, cfg.spendReductionPct + sMid) },
              monthsToTarget
            );
            if (test.finalInvestableAtTarget >= requiredCorpusNominal) sHi = sMid;
            else sLo = sMid;
          }
          equivalentSpendTrimPct = sHi;
        }
      }
    } else {
      // Ahead of target: estimate monthly contribution cushion via annuity factor
      const rM = annualToMonthlyRate(cfg.taxableReturnAnnual);
      const fvFactor =
        rM > 0.00001
          ? (Math.pow(1 + rM, monthsToTarget) - 1) / rM
          : monthsToTarget;
      monthlyCushionWhenAhead = fvFactor > 0 ? Math.abs(corpusGapNominal) / fvFactor : 0;
    }
  }

  // Early-retirement taxable liquidity bridge check (when retirement accounts included & targetAge < 59.5)
  const bridgeApplicable = Boolean(lt.includeRetirement && targetAge < 59.5);
  const bridgeYears = bridgeApplicable ? Math.max(0, 59.5 - targetAge) : 0;
  const annualDrawAtTargetNominal =
    lt.mode === 'passive_income'
      ? Math.max(0, targetMonthlyPassiveNominal - supplementalNominal) * 12
      : requiredCorpusNominal * swr;
  // Simple conservative bridge estimate: bridgeYears of annual draws (assuming modest real return during bridge)
  const requiredBridgeNominal = bridgeApplicable ? annualDrawAtTargetNominal * bridgeYears : 0;
  const requiredBridgeCorpusDisplay = requiredBridgeNominal * deflatorAtTarget;
  const projectedTaxablePlusCashDisplay = sim.finalTaxablePlusCashAtTarget * deflatorAtTarget;
  const bridgeGapDisplay = Math.max(0, requiredBridgeCorpusDisplay - projectedTaxablePlusCashDisplay);

  const earliestAchievableAge =
    sim.earliestTargetCrossMonth !== null
      ? Number((lt.currentAge + sim.earliestTargetCrossMonth / 12).toFixed(1))
      : null;
  const earliestAchievableYear =
    sim.earliestTargetCrossMonth !== null
      ? baseYear + Math.floor((baseMonthZeroIdx + sim.earliestTargetCrossMonth) / 12)
      : null;

  const effectiveSavingsRatePct =
    sim.effectiveMonthlyIncome0 > 0
      ? (sim.effectiveMonthlySurplus0 / sim.effectiveMonthlyIncome0) * 100
      : 0;

  return {
    baseline,
    effectiveMonthlyIncome: sim.effectiveMonthlyIncome0,
    effectiveMonthlyExpenses: sim.effectiveMonthlyExpenses0,
    effectiveMonthlySurplus: sim.effectiveMonthlySurplus0,
    effectiveSavingsRatePct,
    hasCashflowDeficit: sim.hasCashflowDeficit,
    horizonMonths: cfg.horizonMonths,
    goalResults: sim.goalResults,
    annualTimeline: sim.annualTimeline,
    milestoneMarkers: sim.milestoneMarkers,
    longTermResult: {
      mode: lt.mode,
      horizonMode: lt.horizonMode,
      currentAge: lt.currentAge,
      targetAge,
      targetYear,
      monthsToTarget,
      expressInTodaysDollars: lt.expressInTodaysDollars,
      safeWithdrawalRatePct: lt.safeWithdrawalRatePct,
      requiredCorpusDisplay,
      requiredCorpusNominal,
      projectedCorpusDisplay,
      projectedCorpusNominal,
      targetMonthlyPassiveDisplay,
      projectedMonthlyPassiveDisplay,
      projectedMonthlyPassiveNominal,
      projectedMonthlyPassiveReal,
      fundedPct,
      corpusGapDisplay,
      status,
      additionalMonthlySavingsNeeded,
      monthlyCushionWhenAhead,
      earliestAchievableAge,
      earliestAchievableYear,
      equivalentSpendTrimPct,
      earlyRetirementBridge: {
        applicable: bridgeApplicable,
        bridgeYears,
        requiredBridgeCorpusDisplay,
        projectedTaxablePlusCashDisplay,
        covered: !bridgeApplicable || bridgeGapDisplay <= 1,
        gapDisplay: bridgeGapDisplay,
      },
    },
  };
}

/**
 * Precomputes Conservative / Baseline / Stretch curves independently of live What-If slider drags
 * so dragging sliders never recomputes static comparison baselines.
 */
export function runScenarioComparison(
  plan: GoalsPlanState,
  baseline: LiveBaselineSnapshot,
  nowDate: Date = new Date()
): ScenarioComparisonSeries {
  const baseYear = nowDate.getFullYear();
  const baseMonthZeroIdx = nowDate.getMonth();
  const { monthsToTarget } = getTargetMonths(plan, baseYear);

  const runPreset = (preset: ScenarioPreset): TimelinePoint[] => {
    const cfg = buildEffectiveConfig(
      plan,
      { ...DEFAULT_WHAT_IF_OVERRIDES, preset },
      baseYear,
      baseMonthZeroIdx,
      monthsToTarget,
      true
    );
    return simulateMonthlyCore(plan, baseline, cfg, monthsToTarget).annualTimeline;
  };

  return {
    conservative: runPreset('conservative'),
    baseline: runPreset('baseline'),
    stretch: runPreset('stretch'),
  };
}

/** Fast deterministic PRNG (Mulberry32) so Monte Carlo bands never jitter across renders. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function boxMullerNormal(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

/**
 * Computes deterministic seeded P10 / P50 / P90 wealth confidence bands around
 * the active simulation trajectory using annual log-normal equity return shocks
 * centered on the plan's baseline expected return.
 */
export function runMonteCarloConfidenceBands(
  plan: GoalsPlanState,
  simulation: GoalsSimulationOutput,
  whatIf: WhatIfOverrides = DEFAULT_WHAT_IF_OVERRIDES,
  options: { trials?: number; annualVolatilityPct?: number; seed?: number } = {}
): MonteCarloConfidenceBands {
  const trials = Math.max(20, Math.min(1000, Math.round(options.trials ?? 200)));
  const annualVolatilityPct = Math.max(0, Math.min(45, Number(options.annualVolatilityPct ?? 14)));
  const seed = Number.isFinite(options.seed) ? Math.floor(options.seed as number) : 20260420;
  const timeline = simulation.annualTimeline || [];
  if (timeline.length === 0) {
    return { trials, annualVolatilityPct, seed, points: [] };
  }

  const preset = PRESET_DELTAS[whatIf.preset] || PRESET_DELTAS.baseline;
  const expectedAnnual = Math.max(
    -0.05,
    (plan.assumptions.taxableReturnPct + preset.returnDelta + (whatIf.returnRateDeltaPct || 0)) / 100
  );
  const inflAnnual = Math.max(
    0,
    (plan.assumptions.inflationRatePct + preset.inflationDelta + (whatIf.inflationDeltaPct || 0)) / 100
  );
  const sigma = annualVolatilityPct / 100;
  const includeRet = plan.longTermTarget.includeRetirement;

  // Derive deterministic net cashflow contributions (excluding expected return) between timeline points
  const stepCount = timeline.length;
  const stepContributions: number[] = [0];
  const stepDts: number[] = [0];
  for (let i = 1; i < stepCount; i++) {
    const prev = timeline[i - 1];
    const curr = timeline[i];
    const dtMonths = Math.max(1, curr.monthIndex - prev.monthIndex);
    const dtYears = dtMonths / 12;
    stepDts.push(dtYears);
    const expectedFactor = Math.pow(1 + expectedAnnual, dtYears);
    const prevTotal = includeRet ? prev.totalInvestable : prev.totalNetLiquid;
    const currTotal = includeRet ? curr.totalInvestable : curr.totalNetLiquid;
    stepContributions.push(currTotal - prevTotal * expectedFactor);
  }

  const rng = mulberry32(seed);
  const startBal = Math.max(0, includeRet ? timeline[0].totalInvestable : timeline[0].totalNetLiquid);
  const samplesAtStep: number[][] = Array.from({ length: stepCount }, () => new Array(trials));

  for (let t = 0; t < trials; t++) {
    let bal = startBal;
    samplesAtStep[0][t] = bal;
    for (let i = 1; i < stepCount; i++) {
      const dt = stepDts[i];
      // Log-normal drift adjusted so mean return matches expectedAnnual
      const z = boxMullerNormal(rng);
      const mu = Math.log(Math.max(0.01, 1 + expectedAnnual)) - 0.5 * sigma * sigma;
      const growthFactor = Math.exp(mu * dt + sigma * Math.sqrt(dt) * z);
      bal = Math.max(0, bal * growthFactor + stepContributions[i]);
      samplesAtStep[i][t] = bal;
    }
  }

  const inflRateM = annualToMonthlyRate(inflAnnual);
  const points: MonteCarloBandPoint[] = timeline.map((p, i) => {
    const sorted = samplesAtStep[i].sort((a, b) => a - b);
    const p10Nominal = Math.round(quantileSorted(sorted, 0.1));
    const p50Nominal = Math.round(quantileSorted(sorted, 0.5));
    const p90Nominal = Math.round(quantileSorted(sorted, 0.9));
    const inflFactor = Math.pow(1 + inflRateM, p.monthIndex);
    const deflator = inflFactor > 0 ? 1 / inflFactor : 1;
    return {
      monthIndex: p.monthIndex,
      monthKey: p.monthKey,
      year: p.year,
      age: p.age,
      p10Nominal,
      p50Nominal,
      p90Nominal,
      p10Real: Math.round(p10Nominal * deflator),
      p50Real: Math.round(p50Nominal * deflator),
      p90Real: Math.round(p90Nominal * deflator),
    };
  });

  return { trials, annualVolatilityPct, seed, points };
}

