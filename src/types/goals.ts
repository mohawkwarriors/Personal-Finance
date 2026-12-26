export type GoalKind = 'major_purchase' | 'upcoming_expense' | 'savings_milestone';

export type GoalTemplateId =
  | 'home_purchase'
  | 'vehicle'
  | 'wedding_event'
  | 'education'
  | 'sabbatical'
  | 'business_launch'
  | 'renovation'
  | 'debt_payoff'
  | 'custom';

export type FundingBucket = 'cash' | 'taxable' | 'blended';

export type GoalPurchaseMode = 'financed' | 'all_cash';

export type DedicatedAccountTaxMode = 'capital_gains' | 'ordinary_income';

export type DedicatedCostBasisSource = 'auto_holdings' | 'manual';

export interface AccountHoldingSnapshot {
  id: string;
  symbol?: string | null;
  description: string;
  shares?: number | null;
  marketValue: number;
  /** Normalized TOTAL position cost basis in dollars (null if broker omitted or reported 0) */
  costBasis: number | null;
}

export interface DedicatedGoalAccount {
  id: string;
  /** Linked live taxable investment account ID; null/undefined = manual/unlinked (e.g. unvested RSUs) */
  accountId?: string | null;
  label: string;
  /** Percentage of linked account balance earmarked toward this goal (1..100) */
  allocationPct: number;
  /** Manual balance used when unlinked/manual, or fallback when offline/demo */
  manualBalance?: number;
  /** Expected annual growth rate %; null inherits plan.assumptions.taxableReturnPct */
  expectedReturnPct: number | null;
  /** Capital gains (gain above cost basis) vs ordinary income (full gross proceeds taxed) */
  taxMode: DedicatedAccountTaxMode;
  /** Manual/fallback cost basis as % of starting value (0..100); used when taxMode === 'capital_gains' */
  costBasisPct: number;
  /** 'auto_holdings' (default for linked accounts) pulls live synced holdings cost basis using most-appreciated-first liquidation; 'manual' forces costBasisPct */
  costBasisSource?: DedicatedCostBasisSource;
  /** Combined Federal + State liquidation/vest tax rate % (0..60) */
  taxRatePct: number;
  /** Optional future RSU vests / annual additions ($/yr) outside monthly salary surplus */
  annualContribution?: number;
}

export type DedicatedAccountSourceBucket = 'cash' | 'taxable' | 'retirement';

export type DedicatedAccountSubtypeTag =
  | 'Checking'
  | 'Savings'
  | 'HYSA'
  | 'CD'
  | 'RSU'
  | 'Crypto'
  | 'Brokerage'
  | 'Roth'
  | 'HSA'
  | '529'
  | '401k / IRA';

export interface LiveTaxableAccountSnapshot {
  id: string;
  name: string;
  institution: string;
  balance: number;
  ownership: 'joint' | 'primary' | 'partner';
  isLikelyRsu: boolean;
  /** Asset bucket this account belongs to (for zero double-counting carve & default return rate) */
  accountBucket?: DedicatedAccountSourceBucket;
  /** Friendly badge label (e.g. HYSA, Savings, Checking, RSU, Brokerage, Roth, 401k / IRA, HSA, 529) */
  subtypeTag?: DedicatedAccountSubtypeTag;
  /** True for Roth IRA / Roth 401(k) accounts */
  isRoth?: boolean;
  /** True for accounts with 0% default liquidation tax (Cash/HYSA/CD, Roth, HSA, 529) */
  isTaxFreeAccount?: boolean;
  /** Synced holdings from SimpleFIN (if reported by institution) */
  holdings?: AccountHoldingSnapshot[];
}

export type LiveFundingAccountSnapshot = LiveTaxableAccountSnapshot;

export type GoalTargetMode = 'fixed_date' | 'projected';

export type GoalCostComponentKind = 'upfront' | 'reserve';

export interface GoalCostComponent {
  id: string;
  label: string;
  amount: number;
  kind: GoalCostComponentKind;
  color?: string;
}

export interface FinancialGoal {
  id: string;
  title: string;
  kind: GoalKind;
  templateId?: GoalTemplateId;
  category: string;
  priority: number;
  targetMode: GoalTargetMode;
  /** YYYY-MM target date (used when targetMode === 'fixed_date') */
  targetDate?: string;
  /** Fallback lump sum when costComponents is empty; otherwise sum of upfront costComponents */
  targetAmount: number;
  /** Optional itemized breakdown (upfront cash outlay + protected reserve floor) */
  costComponents?: GoalCostComponent[];
  /** Optional purchase financing mode ('financed' vs 'all_cash') for home/vehicle purchase goals */
  purchaseMode?: GoalPurchaseMode;
  /** Dedicated investment accounts (e.g. RSUs, brokerage) earmarked to this goal with growth & tax modeling */
  dedicatedAccounts?: DedicatedGoalAccount[];
  /** Optional dynamic reserve floor override upon goal completion (months of post-goal monthly spend) */
  postPurchaseReserveMonths?: number;
  /** Optional ongoing monthly expense delta once completed (+ = higher spend e.g. mortgage/childcare, - = freed cashflow e.g. loan payoff) */
  postCompletionMonthlyDelta?: number;
  /** Duration in months for postCompletionMonthlyDelta (null/undefined = ongoing for rest of horizon) */
  postCompletionDeltaMonths?: number | null;
  fundingBucket: FundingBucket;
  /** Optional explicit earmark already set aside toward this goal */
  dedicatedSaved: number;
  inflationAdjusted: boolean;
  completed?: boolean;
  notes?: string;
  /** Optional calculator inputs (e.g. homePrice, downPaymentPct, closingPct, mortgageRatePct) preserved for smooth re-editing */
  templateMeta?: Record<string, number>;
}

export type IncomeOwnerTag = 'primary' | 'partner' | 'joint' | 'custom';
export type IncomeSourceKind = 'salary' | 'business' | 'rental' | 'other';

export interface IncomeStream {
  id: string;
  label: string;
  ownerTag?: IncomeOwnerTag;
  sourceKind: IncomeSourceKind;
  /** null = auto-sync from live detected stream when available; number = manual monthly net override */
  monthlyNetOverride: number | null;
  /** Nominal annual raise / growth rate (%) */
  annualGrowthPct: number;
  /** Additional annual bonus NOT already reflected in live monthly net average */
  annualBonus: number;
  /** 1..12 calendar month bonus lands */
  bonusMonth: number;
  enabled: boolean;
}

export type LifeEventType = 'income_change' | 'one_time_inflow' | 'recurring_expense_shift';

export interface LifeEvent {
  id: string;
  title: string;
  type: LifeEventType;
  /** YYYY-MM start month */
  effectiveMonth: string;
  /** Optional YYYY-MM inclusive end month for temporary shifts (e.g., childcare, sabbatical, car lease) */
  endMonth?: string | null;
  /** Optional linked IncomeStream ID for income_change events (null = household-level) */
  streamId?: string | null;
  /** Signed monthly net delta (for income_change or recurring_expense_shift) */
  monthlyDelta?: number;
  /** Positive lump-sum amount (for one_time_inflow) */
  oneTimeAmount?: number;
  /** Destination bucket for one_time_inflow */
  bucket?: 'cash' | 'taxable';
  notes?: string;
}

export type LongTermTargetMode = 'passive_income' | 'target_corpus';
export type LongTermHorizonMode = 'by_age' | 'by_year';

export interface LongTermTarget {
  mode: LongTermTargetMode;
  horizonMode: LongTermHorizonMode;
  currentAge: number;
  targetAge: number;
  targetYear: number;
  /** Desired monthly passive income (interpreted in today's dollars when expressInTodaysDollars === true) */
  targetMonthlyPassiveIncome: number;
  /** Desired investable portfolio corpus (used when mode === 'target_corpus') */
  targetCorpusAmount: number;
  /** Safe withdrawal rate (%) e.g. 4.0 */
  safeWithdrawalRatePct: number;
  /** True = Real (today's purchasing power); False = Nominal future dollars */
  expressInTodaysDollars: boolean;
  /** Include retirement accounts (401k/IRA) alongside taxable & cash in total investable corpus */
  includeRetirement: boolean;
  /** Opt-in: credit live rental property net cashflow toward passive income target */
  creditRentalCashflow: boolean;
  /** Optional supplemental monthly passive income (pension, SS, business distributions, etc.) */
  otherMonthlyPassiveIncome: number;
  /** Optional age when supplemental passive income begins */
  otherPassiveStartAge?: number | null;
  /** True on fresh auto-initialized draft until customized by the user */
  isDraft?: boolean;
}

export interface PlanAssumptions {
  cashYieldPct: number;
  taxableReturnPct: number;
  retirementReturnPct: number;
  inflationRatePct: number;
  emergencyReserveMonths: number;
  /** Share of unallocated positive surplus routed to taxable investments vs. cash (0..100) */
  surplusToTaxablePct: number;
  /** Optional effective tax drag (%) when liquidating taxable investments to fund a goal */
  taxableLiquidationTaxPct: number;
  /** Manual baseline overrides (null = live synced from connected accounts/transactions) */
  liquidCashOverride: number | null;
  taxableInvestmentsOverride: number | null;
  retirementBalanceOverride: number | null;
  monthlySpendingOverride: number | null;
  monthlyRetirementContributionOverride: number | null;
  rentalNetCashflowOverride: number | null;
}

export type ScenarioPreset = 'conservative' | 'baseline' | 'stretch';

export interface WhatIfOverrides {
  preset: ScenarioPreset;
  /** Additional monthly savings/contributions (+$0 to +$5,000+) */
  extraMonthlySavings: number;
  /** Percentage reduction in baseline monthly spending (0..40) */
  spendReductionPct: number;
  /** Delta applied to investment/retirement annual return rates (percentage points, e.g. -2 to +3) */
  returnRateDeltaPct: number;
  /** Delta applied to annual inflation assumption (percentage points, e.g. -1.5 to +2.5) */
  inflationDeltaPct: number;
}

export interface SavedGoalScenario {
  id: string;
  name: string;
  savedAt: number;
  assumptions: PlanAssumptions;
  whatIf: WhatIfOverrides;
  /** Cached summary metrics for instant side-by-side comparison */
  summary: {
    projectedCorpusDisplay: number;
    fundedPct: number;
    earliestAchievableAge: number | null;
    targetAge: number;
    expressInTodaysDollars: boolean;
  };
}

export interface GoalsPlanState {
  version: 1;
  incomeStreams: IncomeStream[];
  assumptions: PlanAssumptions;
  goals: FinancialGoal[];
  lifeEvents: LifeEvent[];
  longTermTarget: LongTermTarget;
  savedScenarios?: SavedGoalScenario[];
  updatedAt: number;
}

export interface DetectedLiveIncomeStream {
  id: string;
  label: string;
  ownerTag: IncomeOwnerTag;
  monthlyNet: number;
}

export interface LiveBaselineSnapshot {
  hasLiveData: boolean;
  hasOverrides: boolean;
  /** Raw live balances & flows before user overrides */
  liveLiquidCash: number;
  liveTaxableInvestments: number;
  liveRetirementBalance: number;
  liveMonthlySpending: number;
  liveMonthlyRetirementContribution: number;
  liveRentalNetCashflow: number;
  liveDetectedStreams: DetectedLiveIncomeStream[];
  /** Individual live taxable investment / RSU accounts eligible for dedicated goal earmarking */
  liveTaxableAccounts: LiveTaxableAccountSnapshot[];
  /** All positive live asset accounts (Cash/HYSA, Taxable/RSU/Crypto, Retirement/Roth/HSA/529) eligible for dedicated goal funding */
  liveFundingAccounts: LiveFundingAccountSnapshot[];
  /** Effective starting values after applying overrides & active income streams */
  liquidCash: number;
  taxableInvestments: number;
  retirementBalance: number;
  monthlySpending: number;
  monthlyRetirementContribution: number;
  rentalNetCashflow: number;
  effectiveStreams: Array<{
    id: string;
    label: string;
    ownerTag: IncomeOwnerTag;
    sourceKind: IncomeSourceKind;
    liveMonthlyNet: number;
    effectiveMonthlyNet: number;
    isOverridden: boolean;
    annualGrowthPct: number;
    annualBonus: number;
    bonusMonth: number;
    enabled: boolean;
  }>;
  totalMonthlyIncome: number;
  monthlySurplus: number;
  savingsRatePct: number;
  baseEmergencyFloor: number;
}

export type GoalSimulationStatus =
  | 'completed'
  | 'on_track'
  | 'ahead'
  | 'behind'
  | 'projected'
  | 'past_due'
  | 'unreachable';

export interface GoalSimulationResult {
  goalId: string;
  title: string;
  kind: GoalKind;
  templateId?: GoalTemplateId;
  category: string;
  priority: number;
  targetMode: GoalTargetMode;
  purchaseMode?: GoalPurchaseMode;
  fundingBucket: FundingBucket;
  status: GoalSimulationStatus;
  /** Today's upfront outlay (before future inflation) */
  upfrontToday: number;
  /** Upfront outlay at target/projected month (inflation-adjusted when enabled) */
  upfrontAtEvent: number;
  /** Protected reserve floor required alongside upfront outlay */
  reserveRequired: number;
  /** Current waterfall-allocated funds (never double-counted across sibling goals) */
  allocatedNow: number;
  /** Progress percentage (0..100) against upfrontToday */
  progressPct: number;
  /** Target date (YYYY-MM) if fixed_date */
  targetDate?: string;
  /** Exact projected completion month (YYYY-MM) or null if unreachable within 40Y */
  projectedCompletionMonth: string | null;
  /** Months from today until completion (or target month for fixed_date) */
  monthsToCompletion: number | null;
  /** Positive = shortfall at targetDate; 0 = fully funded */
  shortfallAtDate: number;
  /** Extra monthly savings required to hit targetDate (or 10Y benchmark if unreachable) */
  requiredExtraMonthly: number;
  /** Short-horizon equity risk advisory (<36 months funded from taxable investments) */
  shortHorizonTaxableWarning: boolean;
  postCompletionMonthlyDelta: number;
  postCompletionDeltaMonths: number | null;
  /** Estimated post-completion savings rate (%) at the month of completion */
  postCompletionSavingsRatePct: number | null;
  /** Dedicated investment account telemetry (RSUs / brokerage lots earmarked to this goal) */
  dedicatedAccountsCount: number;
  dedicatedStartingGross: number;
  dedicatedNetNow: number;
  dedicatedTotalContributions: number;
  dedicatedProjectedGross: number;
  dedicatedProjectedGrowth: number;
  dedicatedEstimatedTax: number;
  dedicatedProjectedNet: number;
  dedicatedLeftoverGross: number;
}

export interface TimelinePoint {
  monthIndex: number;
  monthKey: string; // YYYY-MM
  year: number;
  age: number;
  cash: number;
  taxable: number;
  retirement: number;
  totalInvestable: number; // cash + taxable + (retirement if includeRetirement)
  totalNetLiquid: number; // cash + taxable
  totalAllBuckets: number; // cash + taxable + retirement
  /** Real (today's dollar) total investable portfolio */
  realTotalInvestable: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySurplus: number;
  realMonthlyIncome: number;
  realMonthlyExpenses: number;
  /** Sustainable monthly passive income at configured SWR (nominal) */
  nominalPassiveIncome: number;
  /** Sustainable monthly passive income at configured SWR (today's dollars) */
  realPassiveIncome: number;
  /** Goal titles completed/disbursed in this month */
  milestoneEvents: string[];
}

export interface LongTermTargetResult {
  mode: LongTermTargetMode;
  horizonMode: LongTermHorizonMode;
  currentAge: number;
  targetAge: number;
  targetYear: number;
  monthsToTarget: number;
  expressInTodaysDollars: boolean;
  safeWithdrawalRatePct: number;
  /** Required portfolio corpus in display dollars (real if expressInTodaysDollars, else nominal) */
  requiredCorpusDisplay: number;
  /** Required portfolio corpus in nominal dollars at target month */
  requiredCorpusNominal: number;
  /** Projected investable corpus at target month in display dollars */
  projectedCorpusDisplay: number;
  /** Projected investable corpus at target month in nominal dollars */
  projectedCorpusNominal: number;
  /** Target monthly passive income in display dollars */
  targetMonthlyPassiveDisplay: number;
  /** Projected sustainable monthly passive income at target month in display dollars */
  projectedMonthlyPassiveDisplay: number;
  /** Projected monthly passive income in nominal dollars at target month */
  projectedMonthlyPassiveNominal: number;
  /** Projected monthly passive income in today's dollars at target month */
  projectedMonthlyPassiveReal: number;
  /** Percentage of target funded (0..200+) */
  fundedPct: number;
  /** Display corpus gap (>0 = shortfall, <=0 = surplus) */
  corpusGapDisplay: number;
  /** Status classification */
  status: 'on_track' | 'close' | 'action_needed';
  /** Exact additional monthly savings needed on the full goal-aware timeline (0 when on track) */
  additionalMonthlySavingsNeeded: number;
  /** Monthly cushion above requirement when already on track */
  monthlyCushionWhenAhead: number;
  /** Earliest age on the current trajectory where the target is crossed (null if > currentAge + 40) */
  earliestAchievableAge: number | null;
  earliestAchievableYear: number | null;
  /** Equivalent monthly spending trim (%) that closes the gap (null if not solvable via spend trim alone) */
  equivalentSpendTrimPct: number | null;
  /** Early-retirement taxable liquidity bridge diagnostics (only active when includeRetirement && targetAge < 59.5) */
  earlyRetirementBridge: {
    applicable: boolean;
    bridgeYears: number;
    requiredBridgeCorpusDisplay: number;
    projectedTaxablePlusCashDisplay: number;
    covered: boolean;
    gapDisplay: number;
  };
}

export interface GoalsSimulationOutput {
  baseline: LiveBaselineSnapshot;
  effectiveMonthlyIncome: number;
  effectiveMonthlyExpenses: number;
  effectiveMonthlySurplus: number;
  effectiveSavingsRatePct: number;
  hasCashflowDeficit: boolean;
  horizonMonths: number;
  goalResults: GoalSimulationResult[];
  /** Annualized sampled timeline points (month 0, 12, 24, ... + exact target month) for snappy charts */
  annualTimeline: TimelinePoint[];
  /** Milestone events plotted on charts */
  milestoneMarkers: Array<{
    monthIndex: number;
    monthKey: string;
    year: number;
    age: number;
    label: string;
    amount: number;
  }>;
  longTermResult: LongTermTargetResult;
}

export interface ScenarioComparisonSeries {
  conservative: TimelinePoint[];
  baseline: TimelinePoint[];
  stretch: TimelinePoint[];
}

export interface MonteCarloBandPoint {
  monthIndex: number;
  monthKey: string;
  year: number;
  age: number;
  p10Nominal: number;
  p50Nominal: number;
  p90Nominal: number;
  p10Real: number;
  p50Real: number;
  p90Real: number;
}

export interface MonteCarloConfidenceBands {
  trials: number;
  annualVolatilityPct: number;
  seed: number;
  points: MonteCarloBandPoint[];
}

