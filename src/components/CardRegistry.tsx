import React from 'react';
import {
  Wallet, Banknote, LineChart, PiggyBank, ArrowDownCircle, ArrowUpCircle,
  ExternalLink, ArrowRightLeft, TrendingUp, Briefcase, AlertTriangle, ChevronDown,
  CreditCard, ChevronLeft, ChevronRight, Repeat, Calendar, ShieldCheck, CheckCircle2,
  PieChart as PieIcon, Activity, Sparkles, Clock, DollarSign, Target, HeartPulse,
  Gauge, Percent, Compass, Receipt, Flame, Layers, Award, Scale, Zap, Sliders,
  ShoppingBag, GitFork, ArrowUpRight, Check, X, Tag, Brain, Filter
} from 'lucide-react';
import clsx from 'clsx';
import { format } from 'date-fns';
import { CurrencyDisplay } from './CurrencyDisplay';
import {
  cleanTransactionName,
  formatSmartDate,
  isTransferTransaction,
  isTrueIncomeTransaction,
  isTransactionMatchForAccount,
  isEligibleSpendTransaction,
  identifyInternalTransfersAndDuplicates,
  deduplicateAndSanitizeTransactions,
  computeNetSpendOutflow,
  normalizeCategory,
  resolveTransactionCategory,
  APP_CATEGORIES,
  AppCategory,
  getCategoryStyle,
  getCategoryPieColor,
  isTaxDeductibleCategory,
  isUnsureTransaction,
  getCategoryEmoji,
  getLocalYearMonth,
  type TransactionSplitRecord,
} from '../lib/transactionUtils';
import {
  UNIFIED_BAR_RADIUS_TUPLE,
  getCardHeaderTitleClass,
  type DynamicTrendTimeframe,
  getDynamicTrendTimeframeOptions,
} from '../cardDesignRules';
import {
  buildFullYearProfile,
  computeTransactionHistoryProfile,
  type HistoryWindowProfile,
} from '../lib/historyWindowUtils';
import type { LearnedCategoryRule } from './modals/MonthlyExpenseTaggingModal';
import { CardHeight, CardSize, getCardPadding as getGlobalCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, DisplayDensity } from '../layoutConfig';
import { getAccountCategory, getAccountOwnership, getOwnerDisplayName, matchOwnerByPayrollDescription, isAssetAccount, isLiabilityAccount, AccountClassificationMap, AccountOwnershipMap, type OwnerProfiles } from '../lib/accountClassification';
import { aggregateAccountSnapshots, buildAccountFallbackMap, makeCurrencyAxisFormatter } from '../lib/chartPlottingUtils';
import { GraphToggleChip, SegmentedPillControl } from './SegmentedPillControl';
import { CardIconBadge, CardMetricStrip, CardSegmentedBar, UNIFIED_CHART_GRID_PROPS } from './cards/CardPrimitives';
import { useChartReplayWave } from '../lib/motionConfig';

const CreditCardCarouselSlide: React.FC<{
  index: number;
  count: number;
  className?: string;
  children: React.ReactNode;
}> = ({ index, count, className, children }) => {
  const prevRef = React.useRef<number>(index);
  const [slideState, setSlideState] = React.useState<{ dir: -1 | 0 | 1; seq: number }>({ dir: 0, seq: 0 });

  React.useLayoutEffect(() => {
    const prev = prevRef.current;
    if (prev === index || count <= 1) {
      prevRef.current = index;
      return;
    }
    const isForward = (prev + 1) % count === index;
    const isBackward = (prev - 1 + count) % count === index;
    const dir: -1 | 1 = isForward ? 1 : isBackward ? -1 : index > prev ? 1 : -1;
    prevRef.current = index;
    setSlideState((s) => ({ dir, seq: s.seq + 1 }));
  }, [index, count]);

  React.useEffect(() => {
    if (slideState.dir === 0) return;
    const t = window.setTimeout(() => setSlideState((s) => ({ ...s, dir: 0 })), 230);
    return () => window.clearTimeout(t);
  }, [slideState.dir, slideState.seq]);

  const animClass =
    slideState.dir > 0 ? 'pf-slide-next' : slideState.dir < 0 ? 'pf-slide-prev' : '';

  return (
    <div key={slideState.seq} className={clsx(className, animClass)}>
      {children}
    </div>
  );
};
const lazyNamed = <T extends React.ComponentType<any>>(
  loader: () => Promise<Record<string, any>>,
  exportName: string
) => React.lazy(() => loader().then((m) => ({ default: m[exportName] as T })));

// Non-Overview dynamic cards split into on-demand chunks (Overview core cards remain eager for zero-flash first paint)
const loadOverviewDynamic = () => import('./dynamicCards/OverviewDynamicCards');
const FinancialHealthScoreCard = lazyNamed(loadOverviewDynamic, 'FinancialHealthScoreCard');
const BudgetPacingMeterCard = lazyNamed(loadOverviewDynamic, 'BudgetPacingMeterCard');
const SavingsRateCard = lazyNamed(loadOverviewDynamic, 'SavingsRateCard');
const CreditScoreMonitorCard = lazyNamed(loadOverviewDynamic, 'CreditScoreMonitorCard');
const FireMilestoneTrackerCard = lazyNamed(loadOverviewDynamic, 'FireMilestoneTrackerCard');

const loadBalanceCash = () => import('./dynamicCards/BalanceCashDynamicCards');
const DebtPayoffSnowballCard = lazyNamed(loadBalanceCash, 'DebtPayoffSnowballCard');
const LiquidVsIlliquidRatioCard = lazyNamed(loadBalanceCash, 'LiquidVsIlliquidRatioCard');
const NetWorthVelocityCard = lazyNamed(loadBalanceCash, 'NetWorthVelocityCard');
const EmergencyRunwayCard = lazyNamed(loadBalanceCash, 'EmergencyRunwayCard');
const NetCashVelocityCard = lazyNamed(loadBalanceCash, 'NetCashVelocityCard');
const CashBurnBreakdownDetailCard = lazyNamed(loadBalanceCash, 'CashBurnBreakdownDetailCard');
const HysaYieldCalculatorCard = lazyNamed(loadBalanceCash, 'HysaYieldCalculatorCard');

const loadAssetsLiab = () => import('./dynamicCards/AssetsLiabilitiesBreakdownCards');
const TotalAssetsBreakdownCard = lazyNamed(loadAssetsLiab, 'TotalAssetsBreakdownCard');
const TotalLiabilitiesBreakdownCard = lazyNamed(loadAssetsLiab, 'TotalLiabilitiesBreakdownCard');
const NetWorthProjectionCard = lazyNamed(loadAssetsLiab, 'NetWorthProjectionCard');

const loadTrendCharts = () => import('./dynamicCards/TrendChartCards');
const AssetsLiabilitiesHistoryCard = lazyNamed(loadTrendCharts, 'AssetsLiabilitiesHistoryCard');
const CashMonthlyTrendCard = lazyNamed(loadTrendCharts, 'CashMonthlyTrendCard');
const NetWorthMonthlyTrendCard = lazyNamed(loadTrendCharts, 'NetWorthMonthlyTrendCard');
const InvestPortfolioTrendCard = lazyNamed(loadTrendCharts, 'InvestPortfolioTrendCard');
const RetirementMonthlyTrendCard = lazyNamed(loadTrendCharts, 'RetirementMonthlyTrendCard');
const RetirementProjectionCard = lazyNamed(loadTrendCharts, 'RetirementProjectionCard');

const loadInvestSpendIncome = () => import('./dynamicCards/InvestSpendIncomeCards');
const AssetAllocationTargetsCard = lazyNamed(loadInvestSpendIncome, 'AssetAllocationTargetsCard');
const DividendCalendarCard = lazyNamed(loadInvestSpendIncome, 'DividendCalendarCard');
const CapitalGainsTaxLossCard = lazyNamed(loadInvestSpendIncome, 'CapitalGainsTaxLossCard');
const SubscriptionsOptimizerCard = lazyNamed(loadInvestSpendIncome, 'SubscriptionsOptimizerCard');
const DiscretionaryAllowanceCard = lazyNamed(loadInvestSpendIncome, 'DiscretionaryAllowanceCard');
const MerchantLeaderboardCard = lazyNamed(loadInvestSpendIncome, 'MerchantLeaderboardCard');
const TaxWithholdingTrackerCard = lazyNamed(loadInvestSpendIncome, 'TaxWithholdingTrackerCard');
const IncomeDiversificationCard = lazyNamed(loadInvestSpendIncome, 'IncomeDiversificationCard');
const PaycheckSplitterCard = lazyNamed(loadInvestSpendIncome, 'PaycheckSplitterCard');

const loadAwareness = () => import('./dynamicCards/FinancialAwarenessCards');
const CategoryBudgetGuardCard = lazyNamed(loadAwareness, 'CategoryBudgetGuardCard');
const BudgetRule503020Card = lazyNamed(loadAwareness, 'BudgetRule503020Card');
const MicroTransactionsRadarCard = lazyNamed(loadAwareness, 'MicroTransactionsRadarCard');
const SinkingFundsPlannerCard = lazyNamed(loadAwareness, 'SinkingFundsPlannerCard');
const WeekendVelocityMeterCard = lazyNamed(loadAwareness, 'WeekendVelocityMeterCard');

const loadObligations = () => import('./dynamicCards/ObligationsCard');
const ObligationsCard = lazyNamed(loadObligations, 'ObligationsCard');

const loadRentalCards = () => import('./dynamicCards/RentalPropertyCards');
const RentalPropertyOverviewCard = lazyNamed(loadRentalCards, 'RentalPropertyOverviewCard');
const RentalCashflowPnlCard = lazyNamed(loadRentalCards, 'RentalCashflowPnlCard');
const RentalInvestmentMetricsCard = lazyNamed(loadRentalCards, 'RentalInvestmentMetricsCard');
const RentalTenantLeasesCard = lazyNamed(loadRentalCards, 'RentalTenantLeasesCard');
const RentalMaintenanceCapexCard = lazyNamed(loadRentalCards, 'RentalMaintenanceCapexCard');
const RentalTaxDepreciationCard = lazyNamed(loadRentalCards, 'RentalTaxDepreciationCard');
const RentalStatCashflowCard = lazyNamed(loadRentalCards, 'RentalStatCashflowCard');
const RentalStatEquityCard = lazyNamed(loadRentalCards, 'RentalStatEquityCard');
const RentalStatOccupancyCard = lazyNamed(loadRentalCards, 'RentalStatOccupancyCard');
const RentalStatGrossIncomeCard = lazyNamed(loadRentalCards, 'RentalStatGrossIncomeCard');
const RentalCashflowTrendCard = lazyNamed(loadRentalCards, 'RentalCashflowTrendCard');
const RentalEquityOverTimeCard = lazyNamed(loadRentalCards, 'RentalEquityOverTimeCard');

const loadRentalUpgrades = () => import('./dynamicCards/RentalUpgradesReceiptsCard');
const RentalUpgradesReceiptsCard = lazyNamed(loadRentalUpgrades, 'RentalUpgradesReceiptsCard');
const RentalStatUpgradesTaxCard = lazyNamed(loadRentalUpgrades, 'RentalStatUpgradesTaxCard');

const loadRentalTaggedExpenses = () => import('./dynamicCards/RentalTaggedExpensesCard');
const RentalTaggedExpensesCard = lazyNamed(loadRentalTaggedExpenses, 'RentalTaggedExpensesCard');

const loadZakatCards = () => import('./dynamicCards/ZakatCalculatorCards');
const ZakatStatObligationCard = lazyNamed(loadZakatCards, 'ZakatStatObligationCard');
const ZakatStatNetZakatableCard = lazyNamed(loadZakatCards, 'ZakatStatNetZakatableCard');
const ZakatStatNisabCard = lazyNamed(loadZakatCards, 'ZakatStatNisabCard');
const ZakatStatPacingCard = lazyNamed(loadZakatCards, 'ZakatStatPacingCard');
const ZakatCalculatorCard = lazyNamed(loadZakatCards, 'ZakatCalculatorCard');
const ZakatDistributionPlannerCard = lazyNamed(loadZakatCards, 'ZakatDistributionPlannerCard');
const ZakatGoldSilverCard = lazyNamed(loadZakatCards, 'ZakatGoldSilverCard');
const ZakatHistoryCard = lazyNamed(loadZakatCards, 'ZakatHistoryCard');
const ZakatAssetBreakdownChartCard = lazyNamed(loadZakatCards, 'ZakatAssetBreakdownChartCard');
const OverviewStatZakatCard = lazyNamed(loadZakatCards, 'OverviewStatZakatCard');

const RecurringSubscriptionsCard = lazyNamed(
  () => import('./dynamicCards/RecurringSubscriptionsCard'),
  'RecurringSubscriptionsCard'
);
const HomeResidenceSpendingCard = lazyNamed(
  () => import('./dynamicCards/HomeResidenceSpendingCard'),
  'HomeResidenceSpendingCard'
);
const MonthlyBurnRateCard = lazyNamed(
  () => import('./dynamicCards/MonthlyBurnRateCard'),
  'MonthlyBurnRateCard'
);
const GoalsMonthlySurplusStatCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsMonthlySurplusStatCard'
);
const GoalsNextMilestoneStatCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsNextMilestoneStatCard'
);
const GoalsLongTermTargetStatCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsLongTermTargetStatCard'
);
const GoalsMilestoneRoadmapCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsMilestoneRoadmapCard'
);
const GoalsFreedomTargetCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsFreedomTargetCard'
);
const GoalsProjectionTrajectoryCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsProjectionTrajectoryCard'
);
const GoalsWhatIfLeversCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsWhatIfLeversCard'
);
const GoalsGoalBreakdownCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsGoalBreakdownCard'
);
const GoalsIncomeEventsCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsIncomeEventsCard'
);
const GoalsOverviewStatCard = lazyNamed(
  () => import('./dynamicCards/GoalsPlanningCards'),
  'GoalsOverviewStatCard'
);

const SpendTrendOverlaysCard = lazyNamed(
  () => import('./dynamicCards/SpendTrendOverlaysCard'),
  'SpendTrendOverlaysCard'
);
const SpendRecentExpensesCard = lazyNamed(
  () => import('./dynamicCards/SpendRecentExpensesCard'),
  'SpendRecentExpensesCard'
);
const SpendCategoryBreakdownCardComponent = lazyNamed(
  () => import('./dynamicCards/SpendCategoryBreakdownCard'),
  'SpendCategoryBreakdownCardComponent'
);
const PayrollEarnerInflowsCard = lazyNamed(
  () => import('./dynamicCards/PayrollEarnerInflowsCard'),
  'PayrollEarnerInflowsCard'
);

const loadOverviewGrouped = () => import('./dynamicCards/OverviewGroupedCards');
const GroupedCreditCardsCard = lazyNamed(loadOverviewGrouped, 'GroupedCreditCardsCard');
const GroupedIncomeCard = lazyNamed(loadOverviewGrouped, 'GroupedIncomeCard');
const GroupedInvestmentsCard = lazyNamed(loadOverviewGrouped, 'GroupedInvestmentsCard');
const GroupedRetirementCard = lazyNamed(loadOverviewGrouped, 'GroupedRetirementCard');
const GroupedCashCard = lazyNamed(loadOverviewGrouped, 'GroupedCashCard');

const AccountHistoryDeepDiveCard = lazyNamed(
  () => import('./dynamicCards/AccountHistoryDeepDiveCard'),
  'AccountHistoryDeepDiveCard'
);
const InflowOutflowSankeyCard = lazyNamed(
  () => import('./dynamicCards/InflowOutflowSankeyCard'),
  'InflowOutflowSankeyCard'
);
const WealthStatTelemetryCard = lazyNamed(
  () => import('./dynamicCards/WealthStatTelemetryCard'),
  'WealthStatTelemetryCard'
);
const DynamicAccountCard = lazyNamed(
  () => import('./dynamicCards/DynamicAccountCard'),
  'DynamicAccountCard'
);
const loadCardRewards = () => import('./dynamicCards/CardRewardsCards');
const SpendRewardsPerksCard = lazyNamed(loadCardRewards, 'SpendRewardsPerksCard');
const SpendRewardsPointsRoiCard = lazyNamed(loadCardRewards, 'SpendRewardsPointsRoiCard');
const OverviewRewardsReminderCard = lazyNamed(loadCardRewards, 'OverviewRewardsReminderCard');
import type { RewardsCardHandlers } from './dynamicCards/CardRewardsCards';
import type {
  CardRewardsState,
  EvaluatedPerk,
  PerkTxMatchSuggestion,
  RewardsBadgeCounts,
  RewardsPortfolioSummary,
} from '../types/rewards';
import type { DetectedCardSuggestion } from '../lib/rewardsEngine';
import { RentalProperty, MaintenanceExpense, PropertyUpgrade } from '../types/rental';
import { loadRentalProperties, calculateRentalMetrics } from '../lib/rentalStorage';
import type {
  FinancialGoal,
  GoalTemplateId,
  GoalsPlanState,
  GoalsSimulationOutput,
  ScenarioComparisonSeries,
  WhatIfOverrides,
} from '../types/goals';
import type { AssumptionsModalTab } from './modals/PlanningAssumptionsModal';

export interface CardRenderProps {
  THEME: {
    bg: string;
    card: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    alert: string;
  };
  accounts?: any[];
  allAccounts?: any[];
  accountSnapshots?: { accountId: string; date: string; balance: number }[];
  customTitles?: Record<string, string>;
  customIcons?: Record<string, string>;
  classifications?: AccountClassificationMap;
  ownership?: AccountOwnershipMap;
  ownerProfiles?: OwnerProfiles;
  transactions: any[];
  netWorthData: any[];
  netWorthTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setNetWorthTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
  cashTimeframe: DynamicTrendTimeframe;
  setCashTimeframe: (tf: DynamicTrendTimeframe) => void;
  cashHistoryProfile?: HistoryWindowProfile;
  cashMonthlyData: any[];
  isCashExpanded: boolean;
  setIsCashExpanded: (val: boolean) => void;
  assetsLiabilitiesMonthlyData: any[];
  totalSpending: number;
  currentMonthName: string;
  spendingData: any[];
  hoveredCategory: string | null;
  setHoveredCategory: (cat: string | null) => void;
  PIE_COLORS: string[];
  setActiveTab: (tab: any) => void;
  // Investments props (Non-Retirement)
  investmentsTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setInvestmentsTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
  investmentsViewMode: 'breakout' | 'total' | 'vanguard' | 'fidelity';
  setInvestmentsViewMode: (mode: any) => void;
  nonRetirementInvestmentsMonthlyData: any[];
  // Investments props (Retirement)
  retirementTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setRetirementTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
  retirementViewMode: 'breakout' | 'total';
  setRetirementViewMode: (mode: any) => void;
  retirementChartHorizon: 'trend' | 'projection';
  setRetirementChartHorizon: (horizon: 'trend' | 'projection') => void;
  retirementMonthlyData: any[];
  retirementPersonFilter: 'joint' | 'primary' | 'partner';
  setRetirementPersonFilter: (filter: 'joint' | 'primary' | 'partner') => void;
  retirementAnnualReturn: number;
  setRetirementAnnualReturn: (rate: number) => void;
  retirementTargetYear: number;
  setRetirementTargetYear: (year: number) => void;
  retirementAccountsList: any[];
  filteredRetirementAccounts: any[];
  retirementTotalBalance: number;
  retirementTotalMonthlyContribution: number;
  retirementProjectionData: any[];
  // Spending props
  totalYoYDiff: { diff: number; pct: string | number; isHigher: boolean };
  avgMonthlySpend: number;
  avgPriorYearSpend: number;
  showSpendAvgOverlay: boolean;
  showSpendPriorYearOverlay: boolean;
  isSpendOverlayMenuOpen: boolean;
  setIsSpendOverlayMenuOpen: (val: boolean) => void;
  spendingTimeframe: DynamicTrendTimeframe;
  setSpendingTimeframe: (tf: DynamicTrendTimeframe) => void;
  spendingHistoryProfile?: HistoryWindowProfile;
  filteredSpendingMonthlyData: any[];
  creditCardCarouselIndex: number;
  setCreditCardCarouselIndex: (idx: number) => void;
  isCreditCardDetailsOpen: boolean;
  setIsCreditCardDetailsOpen: (val: boolean) => void;
  creditCardAccounts: any[];
  currentCard: any;
  totalCreditCardBalance: number;
  totalCreditCardLimit: number;
  totalCreditUtilization: number;
  hoveredRecurringExpense: string | null;
  setHoveredRecurringExpense: (cat: string | null) => void;
  recurringExpensesList: any[];
  totalMonthlyRecurring: number;
  isExpensesExpanded: boolean;
  setIsExpensesExpanded: (val: boolean) => void;
  isMobile?: boolean;
  // Rental Property props
  rentalProperty?: RentalProperty;
  rentalProperties?: RentalProperty[];
  onUpdateRentalProperty?: (prop: RentalProperty) => void;
  rentalExpenses?: MaintenanceExpense[];
  onAddRentalExpense?: (exp: MaintenanceExpense) => void;
  // Rental Upgrades & Tax Receipts props
  rentalUpgrades?: PropertyUpgrade[];
  onAddRentalUpgrade?: (upg: PropertyUpgrade) => void;
  onUpdateRentalUpgrade?: (upg: PropertyUpgrade) => void;
  onDeleteRentalUpgrade?: (id: string) => void;
  isEditMode?: boolean;
  spendingHiddenCategories?: string[];
  onToggleSpendingCategory?: (category: string) => void;
  isSimpleFinConnected?: boolean;
  layoutDensity?: DisplayDensity;
  visibility?: Record<string, boolean>;
  fetchTransactions?: () => Promise<void>;
  fetchAccounts?: () => Promise<void>;
  learnedRules?: LearnedCategoryRule[];
  transactionSplits?: Record<string, TransactionSplitRecord[]>;
  onTransactionSplitsChange?: (txId: string, splits: TransactionSplitRecord[] | null) => void;
  transactionsByAccount?: Map<string, any[]>;
  computedRollups?: {
    totalRentalValue: number;
    totalRentalMonthlyIncome: number;
    totalRentalNetCashflow?: number;
    totalRentalLiabilities: number;
    liquidAccounts: any[];
    realLiquidCash: number;
    realBankAssets: number;
    realBankLiabilities: number;
    realTotalAssets: number;
    realTotalLiabilities: number;
    realNetWorth: number;
    checkingAcc: any;
    savingsAcc: any;
    investAccounts: any[];
    investTotal: number;
    retirementAccounts: any[];
    retirementTotal: number;
    realInflow: number;
    realSpending: number;
    incomeTransactions?: any[];
  };
  // Goals & Financial Planning props
  goalsPlan?: GoalsPlanState;
  goalsSimulation?: GoalsSimulationOutput;
  goalsScenarioComparison?: ScenarioComparisonSeries;
  goalsWhatIf?: WhatIfOverrides;
  selectedGoalId?: string | null;
  onSelectGoalId?: (goalId: string) => void;
  onUpdateGoalsPlan?: (updater: (prev: GoalsPlanState) => GoalsPlanState) => void;
  onUpdateGoalsWhatIf?: (updater: (prev: WhatIfOverrides) => WhatIfOverrides) => void;
  onResetGoalsWhatIf?: () => void;
  onOpenAddGoalModal?: (template?: GoalTemplateId) => void;
  onOpenEditGoalModal?: (goal: FinancialGoal) => void;
  onOpenGoalsAssumptionsModal?: (initialTab?: AssumptionsModalTab) => void;
  onLoadSampleGoalsPlan?: () => void;
  // Credit Card Rewards & Perks props
  rewardsBundle?: {
    state: CardRewardsState;
    evaluatedPerks: EvaluatedPerk[];
    matchSuggestions: PerkTxMatchSuggestion[];
    summary: RewardsPortfolioSummary;
    badgeCounts: RewardsBadgeCounts;
    detectedAccounts: DetectedCardSuggestion[];
    handlers: RewardsCardHandlers;
  };
}

/**
 * Returns uniform padding class based on card height and density to ensure consistent spacing
 * around all 4 borders with zero cutoff.
 */
function getCardPadding(height: CardHeight, density?: DisplayDensity) {
  return getGlobalCardPadding(height, density);
}

export interface CardRegistryComputedMetrics {
  accountsList: any[];
  hasLiveAccounts: boolean;
  isSimpleFinConnected: boolean;
  classifications: AccountClassificationMap;
  ownership: AccountOwnershipMap;
  rentalPropsList: RentalProperty[];
  totalRentalValue: number;
  totalRentalMonthlyIncome: number;
  totalRentalLiabilities: number;
  liquidAccounts: any[];
  realLiquidCash: number;
  realBankAssets: number;
  realBankLiabilities: number;
  realTotalAssets: number;
  realTotalLiabilities: number;
  realNetWorth: number;
  computedTotalAssets: number;
  computedTotalLiabilities: number;
  computedNetWorth: number;
  checkingAcc: any;
  savingsAcc: any;
  investAccounts: any[];
  investTotal: number;
  retirementAccounts: any[];
  retirementTotal: number;
  realInflow: number;
  realSpending: number;
}

export function computeCardRegistryMetrics(props: CardRenderProps): CardRegistryComputedMetrics {
  const accountsList = props.accounts || [];
  const hasLiveAccounts = accountsList.length > 0;
  const isSimpleFinConnected = Boolean(props.isSimpleFinConnected || hasLiveAccounts);

  const classifications = props.classifications || {};
  const ownership = props.ownership || {};

  const rollups = props.computedRollups;

  // Rental properties calculation for net worth, assets, liabilities, and income
  const rentalPropsList = props.rentalProperties !== undefined
    ? props.rentalProperties
    : (props.rentalProperty ? [props.rentalProperty] : loadRentalProperties());

  const totalRentalValue = rollups ? rollups.totalRentalValue : rentalPropsList.reduce((sum: number, p: any) => sum + (Number(p.estimatedMarketValue) || 0), 0);
  const totalRentalMonthlyIncome = rollups ? rollups.totalRentalMonthlyIncome : rentalPropsList.reduce((sum: number, p: any) => sum + calculateRentalMetrics(p, props.rentalUpgrades, props.rentalExpenses).grossMonthlyRent, 0);
  const totalRentalLiabilities = rollups ? rollups.totalRentalLiabilities : rentalPropsList.reduce((sum: number, p: any) => sum + (Number(p.mortgageBalance) || 0), 0);

  // Real liquid cash accounts (checking, savings, depository, cash)
  const liquidAccounts = rollups ? rollups.liquidAccounts : accountsList.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'cash';
  });

  const realLiquidCash = rollups ? rollups.realLiquidCash : (liquidAccounts.length > 0
    ? liquidAccounts.reduce((sum: number, a: any) => sum + (Number(a.balance) || 0), 0)
    : 0);

  // Real Assets and Liabilities from connected accounts + Rental Property Portfolio
  const realBankAssets = rollups ? rollups.realBankAssets : accountsList
    .filter((a: any) => isAssetAccount(a, classifications))
    .reduce((sum: number, a: any) => sum + Number(a.balance), 0);

  const realBankLiabilities = rollups ? rollups.realBankLiabilities : accountsList.filter((a: any) => {
    if (!isLiabilityAccount(a, classifications)) return false;
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    const resolvedCat = getAccountCategory(a, classifications);
    return !(t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt');
  }).reduce((sum: number, a: any) => sum + Math.abs(Number(a.balance) || 0), 0);

  const realTotalAssets = rollups ? rollups.realTotalAssets : (realBankAssets + totalRentalValue);
  const realTotalLiabilities = rollups ? rollups.realTotalLiabilities : (realBankLiabilities + totalRentalLiabilities);
  const realNetWorth = rollups ? rollups.realNetWorth : (realTotalAssets - realTotalLiabilities);

  // Unified computed metrics matching Breakdown cards
  const computedTotalAssets = realTotalAssets;
  const computedTotalLiabilities = realTotalLiabilities;
  const computedNetWorth = realNetWorth;

  // Real primary checking and secondary savings accounts
  const checkingAcc = rollups ? rollups.checkingAcc : (liquidAccounts.find((a: any) => (a.type || '').toLowerCase() === 'checking' || (a.name || '').toLowerCase().includes('check')) || liquidAccounts[0] || null);
  const savingsAcc = rollups ? rollups.savingsAcc : (liquidAccounts.find((a: any) => ((a.type || '').toLowerCase() === 'savings' || (a.name || '').toLowerCase().includes('sav')) && a.id !== checkingAcc?.id) ||
    (liquidAccounts.length > 1 ? liquidAccounts.find((a: any) => a.id !== checkingAcc?.id) : null) || null);

  // Real investments accounts (Taxable brokerage only - excludes cash and retirement)
  const investAccounts = rollups ? rollups.investAccounts : accountsList.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'investment_taxable';
  });
  const investTotal = rollups ? rollups.investTotal : investAccounts.reduce((sum: number, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0);

  // Real retirement accounts (Tax-sheltered 401k, IRA, Roth, Pension only)
  const retirementAccounts = rollups ? rollups.retirementAccounts : accountsList.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'investment_retirement';
  });
  const retirementTotal = rollups ? rollups.retirementTotal : (props.retirementTotalBalance || retirementAccounts.reduce((sum: number, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0));

  // Real monthly inflow (normalized per active month + monthly rental gross rent)
  const realInflow = rollups ? rollups.realInflow : (() => {
    const incomeTxs = props.transactions.filter((t: any) =>
      isTrueIncomeTransaction(t, accountsList, classifications, props.transactions)
    );
    const incomeMonthsCount = Math.max(1, new Set(incomeTxs.map((t: any) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
    const bankInflow = incomeTxs.reduce((sum: number, t: any) => sum + Number(t.amount), 0) / incomeMonthsCount;
    return bankInflow + totalRentalMonthlyIncome;
  })();

  // Real spending (excluding internal transfers/payments)
  const realSpending = rollups ? rollups.realSpending : (props.totalSpending || Math.max(0, computeNetSpendOutflow(props.transactions, accountsList, classifications)));

  return {
    accountsList,
    hasLiveAccounts,
    isSimpleFinConnected,
    classifications,
    ownership,
    rentalPropsList,
    totalRentalValue,
    totalRentalMonthlyIncome,
    totalRentalLiabilities,
    liquidAccounts,
    realLiquidCash,
    realBankAssets,
    realBankLiabilities,
    realTotalAssets,
    realTotalLiabilities,
    realNetWorth,
    computedTotalAssets,
    computedTotalLiabilities,
    computedNetWorth,
    checkingAcc,
    savingsAcc,
    investAccounts,
    investTotal,
    retirementAccounts,
    retirementTotal,
    realInflow,
    realSpending,
  };
}

export function renderCardComponent(
  cardId: string,
  props: CardRenderProps,
  cardHeight: CardHeight = 3,
  cardWidth: CardSize = 'large',
  precomputedMetrics?: CardRegistryComputedMetrics
): React.ReactNode {
  const { THEME } = props;
  const padding = getCardPadding(cardHeight, props.layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;
  const isWide = cardWidth === 'large';
  const isMedium = cardWidth === 'medium';
  const isSmall = cardWidth === 'small';
  const isMobile = Boolean(props.isMobile ?? (typeof window !== 'undefined' ? window.innerWidth < 768 : false));

  const getTitle = (id: string, fallback: string) => {
    const raw = props.customTitles?.[id];
    return (typeof raw === 'string' ? raw.trim() : '') || fallback;
  };

  const resolvedMetrics = precomputedMetrics || computeCardRegistryMetrics(props);
  const {
    accountsList,
    hasLiveAccounts,
    isSimpleFinConnected,
    classifications,
    ownership,
    rentalPropsList,
    liquidAccounts,
    realLiquidCash,
    realBankLiabilities,
    realTotalAssets,
    realTotalLiabilities,
    realNetWorth,
    computedTotalAssets,
    computedTotalLiabilities,
    computedNetWorth,
    checkingAcc,
    savingsAcc,
    investAccounts,
    investTotal,
    retirementAccounts,
    retirementTotal,
    realInflow,
    realSpending,
  } = resolvedMetrics;

  const amountOffset = getKpiAmountOffsetClass(props.layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  const getSnapshotsWithOffset = (targetAccounts: any[], extraOffset = 0, signLiabilities = false) => {
    const snaps = props.accountSnapshots || [];
    const snapIdSet = new Set(snaps.map((s: any) => String(s.accountId)));
    const liabilityIdSet = new Set<string>();
    const getSignedBal = (a: any) => {
      const raw = Number(a.balance) || 0;
      if (signLiabilities && isLiabilityAccount(a, classifications)) {
        return -Math.abs(raw);
      }
      return raw;
    };
    const snapshottedAccounts: any[] = [];
    let unsnapshottedSum = 0;
    for (const a of targetAccounts) {
      const idStr = String(a.id);
      if (signLiabilities && isLiabilityAccount(a, classifications)) {
        liabilityIdSet.add(idStr);
      }
      if (snapIdSet.has(idStr)) {
        snapshottedAccounts.push(a);
      } else {
        unsnapshottedSum += getSignedBal(a);
      }
    }
    const normalizedSnaps =
      signLiabilities && liabilityIdSet.size > 0
        ? snaps.map((s: any) =>
            liabilityIdSet.has(String(s.accountId))
              ? { ...s, balance: -Math.abs(Number(s.balance) || 0) }
              : s
          )
        : snaps;
    const snapshottedIds = snapshottedAccounts.map((a) => String(a.id));
    const fallbackMap = buildAccountFallbackMap(snapshottedAccounts, getSignedBal);
    return {
      snapshots: aggregateAccountSnapshots(snapshottedIds, normalizedSnaps, fallbackMap),
      baselineOffset: extraOffset + unsnapshottedSum,
    };
  };

  switch (cardId) {
    // ----------------------------------------------------
    // OVERVIEW TAB CARDS
    // ----------------------------------------------------
    case 'ov_stat_networth': {
      const netWorthVal = computedNetWorth;
      const assetsVal = computedTotalAssets;
      const liabVal = computedTotalLiabilities;
      const rentalTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.estimatedMarketValue) || 0), 0);
      const rentalLiabTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.mortgageBalance) || 0), 0);
      const rentalEquityOffset = rentalTotal - rentalLiabTotal;

      const nwBankAccounts = accountsList.filter((a: any) => {
        if (isAssetAccount(a, classifications)) return true;
        if (!isLiabilityAccount(a, classifications)) return false;
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        const resolvedCat = getAccountCategory(a, classifications);
        return !(t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt');
      });
      const { snapshots: nwSnapshots, baselineOffset: nwBaselineOffset } = getSnapshotsWithOffset(
        nwBankAccounts,
        rentalEquityOffset,
        true
      );
      const nwCashCreditAccs = nwBankAccounts.filter((a: any) => {
        const cat = getAccountCategory(a, classifications);
        return cat === 'cash' || cat === 'credit_card';
      });
      const nwCashCreditIds = new Set(nwCashCreditAccs.map((a: any) => String(a.id)));
      const nwCashCreditNames = new Set(
        nwCashCreditAccs.map((a: any) => String(a.name || '').toLowerCase()).filter(Boolean)
      );
      const nwCashCreditTxs = (props.transactions || []).filter((tx: any) => {
        if (tx.accountId != null && tx.accountId !== '') return nwCashCreditIds.has(String(tx.accountId));
        if (tx.accountName) return nwCashCreditNames.has(String(tx.accountName).toLowerCase());
        return false;
      });

      const fmtShort = (v: number) => {
        const s = v < 0 ? '-' : '';
        const a = Math.abs(v);
        if (a >= 1_000_000) return `${s}$${(a / 1_000_000).toFixed(2)}M`;
        if (a >= 1_000) return `${s}$${(a / 1_000).toFixed(1)}k`;
        return `${s}$${Math.round(a).toLocaleString('en-US')}`;
      };

      const sortedBuckets = [
        { id: 'nw_ret', name: 'Retirement', amount: props.retirementTotalBalance || retirementTotal, dotColor: 'var(--pf-pos)' },
        { id: 'nw_inv', name: 'Investments', amount: investTotal, dotColor: 'var(--pf-accent)' },
        { id: 'nw_cash', name: 'Liquid Cash', amount: realLiquidCash, dotColor: 'var(--pf-ochre)' },
        ...(rentalTotal > 0 ? [{ id: 'nw_rent', name: 'Rental Real Estate', amount: rentalTotal, dotColor: 'var(--pf-ink-muted)' }] : []),
      ]
        .filter((b) => b.amount > 0)
        .sort((a, b) => b.amount - a.amount);

      const bucketSum = sortedBuckets.reduce((s, b) => s + b.amount, 0);
      const rawPcts = sortedBuckets.map((b) => (bucketSum > 0 ? (b.amount / bucketSum) * 100 : 0));
      const flooredPcts = rawPcts.map((p) => Math.floor(p));
      let remPct = bucketSum > 0 ? 100 - flooredPcts.reduce((s, p) => s + p, 0) : 0;
      const fracOrder = rawPcts
        .map((p, i) => ({ i, frac: p - flooredPcts[i] }))
        .sort((a, b) => b.frac - a.frac);
      for (let k = 0; k < fracOrder.length && remPct > 0; k++) {
        flooredPcts[fracOrder[k].i] += 1;
        remPct -= 1;
      }

      const rawBuckets = sortedBuckets.map((b, idx) => ({
        ...b,
        sharePct: bucketSum > 0 ? flooredPcts[idx] : undefined,
      }));

      return (
        <WealthStatTelemetryCard
          key="ov_stat_networth"
          cardId="ov_stat_networth"
          title={getTitle('ov_stat_networth', 'Net Worth')}
          pieCenterLabel={getTitle('ov_stat_networth', 'Net Worth') === 'Net Worth' ? 'Gross Assets' : undefined}
          icon={<Wallet className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />}
          value={netWorthVal}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          snapshots={nwSnapshots}
          transactions={nwCashCreditTxs}
          reconstructFromTransactions={true}
          baselineOffset={nwBaselineOffset}
          accentColorToken="var(--pf-pos)"
          splitPair={[
            { label: 'Assets', amount: assetsVal, displayValue: fmtShort(assetsVal), colorToken: 'var(--pf-pos)' },
            { label: 'Debt', amount: liabVal, displayValue: liabVal > 0 ? `-${fmtShort(liabVal)}` : '$0', colorToken: 'var(--pf-neg)' },
          ]}
          ledgerRows={rawBuckets}
          breakdownUnitLabel="buckets"
          isEditMode={props.isEditMode}
        />
      );
    }

    case 'ov_stat_cash': {
      const cashVal = realLiquidCash;
      const checkingTotal = liquidAccounts
        .filter((a: any) => (a.type || '').toLowerCase().includes('checking') || (a.name || '').toLowerCase().includes('checking'))
        .reduce((s: number, a: any) => s + Math.max(0, Number(a.balance) || 0), 0);
      const savingsTotal = Math.max(0, cashVal - checkingTotal);

      const liquidIds = new Set(liquidAccounts.map((a: any) => String(a.id)));
      const liquidNames = new Set(
        liquidAccounts.map((a: any) => String(a.name || '').toLowerCase()).filter(Boolean)
      );
      const { snapshots: cashSnapshots, baselineOffset: cashBaselineOffset } =
        getSnapshotsWithOffset(liquidAccounts);
      const cashTxs = (props.transactions || []).filter((tx: any) => {
        if (tx.accountId != null && tx.accountId !== '') return liquidIds.has(String(tx.accountId));
        if (tx.accountName) return liquidNames.has(String(tx.accountName).toLowerCase());
        return false;
      });

      const fmtShort = (v: number) =>
        Math.abs(v) >= 1_000_000
          ? `$${(v / 1_000_000).toFixed(2)}M`
          : Math.abs(v) >= 1_000
            ? `$${(v / 1_000).toFixed(1)}k`
            : `$${Math.round(v).toLocaleString('en-US')}`;

      const sortedCash = [...liquidAccounts]
        .filter((a: any) => (Number(a.balance) || 0) > 0)
        .sort((a: any, b: any) => (Number(b.balance) || 0) - (Number(a.balance) || 0))
        .map((a: any, idx: number) => ({
          id: String(a.id || `cash_${idx}`),
          name: a.name || 'Cash Account',
          amount: Number(a.balance) || 0,
          sharePct: cashVal > 0 ? ((Number(a.balance) || 0) / cashVal) * 100 : undefined,
          dotColor: idx === 0 ? 'var(--pf-pos)' : 'var(--pf-accent)',
        }));

      return (
        <WealthStatTelemetryCard
          key="ov_stat_cash"
          cardId="ov_stat_cash"
          title={getTitle('ov_stat_cash', 'Cash Balance')}
          icon={<Banknote className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />}
          value={cashVal}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          snapshots={cashSnapshots}
          transactions={cashTxs}
          reconstructFromTransactions={true}
          enableDynamicLookback={props.isSimpleFinConnected}
          baselineOffset={cashBaselineOffset}
          accentColorToken="var(--pf-pos)"
          splitPair={[
            { label: 'Savings', amount: savingsTotal, displayValue: fmtShort(savingsTotal), colorToken: 'var(--pf-pos)' },
            { label: 'Checking', amount: checkingTotal, displayValue: fmtShort(checkingTotal), colorToken: 'var(--pf-accent)' },
          ]}
          ledgerRows={sortedCash}
          pieCenterLabel={getTitle('ov_stat_cash', 'Cash Balance') === 'Cash Balance' ? 'Total Cash' : undefined}
          isEditMode={props.isEditMode}
        />
      );
    }

    case 'ov_stat_investments': {
      const displayTotal = investTotal;
      const { snapshots: invSnapshots, baselineOffset: invBaselineOffset } =
        getSnapshotsWithOffset(investAccounts);
      const sortedInv = [...investAccounts]
        .filter((a: any) => (Number(a.balance) || 0) > 0)
        .sort((a: any, b: any) => (Number(b.balance) || 0) - (Number(a.balance) || 0));
      const topInv = sortedInv[0];
      const topInvVal = topInv ? Number(topInv.balance) || 0 : 0;
      const otherInvVal = Math.max(0, displayTotal - topInvVal);
      const fmtShort = (v: number) =>
        Math.abs(v) >= 1_000_000
          ? `$${(v / 1_000_000).toFixed(2)}M`
          : Math.abs(v) >= 1_000
            ? `$${(v / 1_000).toFixed(1)}k`
            : `$${Math.round(v).toLocaleString('en-US')}`;

      return (
        <WealthStatTelemetryCard
          key="ov_stat_investments"
          cardId="ov_stat_investments"
          title={getTitle('ov_stat_investments', 'Investments')}
          icon={<LineChart className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />}
          value={displayTotal}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          snapshots={invSnapshots}
          reconstructFromTransactions={false}
          baselineOffset={invBaselineOffset}
          accentColorToken="var(--pf-accent)"
          splitPair={[
            { label: 'Top Acct', amount: topInvVal, displayValue: fmtShort(topInvVal), colorToken: 'var(--pf-accent)' },
            { label: 'Other', amount: otherInvVal, displayValue: fmtShort(otherInvVal), colorToken: 'var(--pf-pos)' },
          ]}
          ledgerRows={sortedInv.map((a: any, idx: number) => ({
            id: String(a.id || `inv_${idx}`),
            name: a.name || 'Brokerage Account',
            amount: Number(a.balance) || 0,
            sharePct: displayTotal > 0 ? ((Number(a.balance) || 0) / displayTotal) * 100 : undefined,
            dotColor: idx === 0 ? 'var(--pf-accent)' : 'var(--pf-pos)',
          }))}
          isEditMode={props.isEditMode}
        />
      );
    }

    case 'ov_stat_retirement': {
      const retTotal = props.retirementTotalBalance || retirementTotal;
      const displayTotal = retTotal;
      const retAccts =
        Array.isArray(props.retirementAccountsList) && props.retirementAccountsList.length > 0
          ? props.retirementAccountsList
          : retirementAccounts;
      const { snapshots: retSnapshots, baselineOffset: retBaselineOffset } =
        getSnapshotsWithOffset(retAccts);
      const isRothAccount = (a: any) => {
        const t = `${a.type || ''} ${a.name || ''}`.toLowerCase();
        return t.includes('roth');
      };
      const rothTotal = retAccts
        .filter(isRothAccount)
        .reduce((s: number, a: any) => s + Math.max(0, Number(a.balance) || 0), 0);
      const employerTotal = Math.max(0, displayTotal - rothTotal);
      const fmtShort = (v: number) =>
        Math.abs(v) >= 1_000_000
          ? `$${(v / 1_000_000).toFixed(2)}M`
          : Math.abs(v) >= 1_000
            ? `$${(v / 1_000).toFixed(1)}k`
            : `$${Math.round(v).toLocaleString('en-US')}`;

      const sortedRet = [...retAccts]
        .filter((a: any) => (Number(a.balance) || 0) > 0)
        .sort((a: any, b: any) => (Number(b.balance) || 0) - (Number(a.balance) || 0))
        .map((a: any, idx: number) => ({
          id: String(a.id || `ret_${idx}`),
          name: a.name || 'Retirement Plan',
          amount: Number(a.balance) || 0,
          sharePct: displayTotal > 0 ? ((Number(a.balance) || 0) / displayTotal) * 100 : undefined,
          dotColor: isRothAccount(a) ? 'var(--pf-accent)' : 'var(--pf-pos)',
        }));

      return (
        <WealthStatTelemetryCard
          key="ov_stat_retirement"
          cardId="ov_stat_retirement"
          title={getTitle('ov_stat_retirement', 'Retirement')}
          icon={<PiggyBank className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />}
          value={displayTotal}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          snapshots={retSnapshots}
          reconstructFromTransactions={false}
          baselineOffset={retBaselineOffset}
          accentColorToken="var(--pf-pos)"
          splitPair={[
            { label: '401(k)', amount: employerTotal, displayValue: fmtShort(employerTotal), colorToken: 'var(--pf-pos)' },
            { label: 'Roth IRA', amount: rothTotal, displayValue: fmtShort(rothTotal), colorToken: 'var(--pf-accent)' },
          ]}
          ledgerRows={sortedRet}
          isEditMode={props.isEditMode}
        />
      );
    }

    case 'ov_stat_inflow': {
      const inflowVal = realInflow;
      const summaryHeroClass = getKpiHeroSizeClass(cardHeight, { tier: 'summary' });

      return (
        <div key="ov_stat_inflow" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/20 flex items-center justify-center shrink-0">
              <ArrowDownCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-pos-ink)]" />
            </div>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              {getTitle('ov_stat_inflow', 'Monthly Inflow')}
            </h2>
          </div>

          <div className="flex-1 flex items-center min-w-0 pt-1">
            <CurrencyDisplay
              value={inflowVal}
              showSign="always"
              animate
              className={clsx(summaryHeroClass, "font-semibold text-[var(--pf-ink)] leading-none")}
            />
          </div>
        </div>
      );
    }

    case 'ov_stat_spending': {
      const summaryHeroClass = getKpiHeroSizeClass(cardHeight, { tier: 'summary' });
      return (
        <div key="ov_stat_spending" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/20 flex items-center justify-center shrink-0">
              <ArrowUpCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-neg-ink)]" />
            </div>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              {getTitle('ov_stat_spending', 'Monthly Spending')}
            </h2>
          </div>

          <div className="flex-1 flex items-center min-w-0 pt-1">
            <CurrencyDisplay
              value={realSpending > 0 ? -Math.abs(realSpending) : 0}
              animate
              className={clsx(summaryHeroClass, "font-semibold text-[var(--pf-ink)] leading-none")}
            />
          </div>
        </div>
      );
    }

    // Legacy grouped fallback
    case 'ov_metrics': {
      const netWorthVal = computedNetWorth;
      const cashVal = realLiquidCash;
      const displayInvest = investTotal;
      const displayRet = props.retirementTotalBalance || retirementTotal;
      const displayInflow = realInflow;

      return (
        <div key="ov_metrics" className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
          <div className="grid grid-cols-2 @card-std:grid-cols-3 @card-wide:grid-cols-6 divide-x divide-white/[0.06] w-full h-full">
            <div className="px-3 py-2 flex flex-col justify-between">
              <span className="text-xs text-[#A1A1AA]">Net Worth</span>
              <span className="text-base font-semibold tabular-nums text-[#F4F4F5]">${(netWorthVal / 1000).toFixed(1)}k</span>
            </div>
            <div className="px-3 py-2 flex flex-col justify-between">
              <span className="text-xs text-[#A1A1AA]">Cash</span>
              <span className="text-base font-semibold tabular-nums text-[#F4F4F5]">${(cashVal / 1000).toFixed(1)}k</span>
            </div>
            <div className="px-3 py-2 flex flex-col justify-between">
              <span className="text-xs text-[#A1A1AA]">Investments</span>
              <span className="text-base font-semibold tabular-nums text-[#F4F4F5]">${(displayInvest / 1000).toFixed(1)}k</span>
            </div>
            <div className="px-3 py-2 flex flex-col justify-between">
              <span className="text-xs text-[#A1A1AA]">Retirement</span>
              <span className="text-base font-semibold tabular-nums text-[#F4F4F5]">${(displayRet / 1000).toFixed(1)}k</span>
            </div>
            <div className="px-3 py-2 flex flex-col justify-between">
              <span className="text-xs text-[#A1A1AA]">Inflow</span>
              <span className="text-base font-semibold tabular-nums text-emerald-400">+${(displayInflow / 1000).toFixed(1)}k</span>
            </div>
            <div className="px-3 py-2 flex flex-col justify-between">
              <span className="text-xs text-[#A1A1AA]">Spending</span>
              <span className="text-base font-semibold tabular-nums text-rose-400">-${(realSpending / 1000).toFixed(1)}k</span>
            </div>
          </div>
        </div>
      );
    }

    // Combined Grouped Overview Cards
    case 'ov_group_credit_cards':
      return (
        <GroupedCreditCardsCard
          key="ov_group_credit_cards"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={isSimpleFinConnected}
          classifications={classifications}
          setActiveTab={props.setActiveTab}
        />
      );

    case 'ov_group_income':
      return (
        <GroupedIncomeCard
          key="ov_group_income"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          incomeTransactions={props.computedRollups?.incomeTransactions}
          isSimpleFinConnected={isSimpleFinConnected}
          classifications={classifications}
          setActiveTab={props.setActiveTab}
          rentalProperties={rentalPropsList}
        />
      );

    case 'ov_group_investments':
      return (
        <GroupedInvestmentsCard
          key="ov_group_investments"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          isSimpleFinConnected={isSimpleFinConnected}
          classifications={classifications}
          setActiveTab={props.setActiveTab}
        />
      );

    case 'ov_group_retirement':
      return (
        <GroupedRetirementCard
          key="ov_group_retirement"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          isSimpleFinConnected={isSimpleFinConnected}
          classifications={classifications}
          setActiveTab={props.setActiveTab}
        />
      );

    case 'ov_group_cash':
      return (
        <GroupedCashCard
          key="ov_group_cash"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={isSimpleFinConnected}
          classifications={classifications}
          setActiveTab={props.setActiveTab}
        />
      );

    case 'ov_spending_category': {
      return (
        <SpendCategoryBreakdownCardComponent
          key="ov_spending_category"
          props={props}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          padding={padding}
          THEME={THEME}
        />
      );
    }
    case 'ov_recent_activity': {
      const itemsToShow = isH1 ? 1 : isH2 ? 3 : isH3 ? 4 : 6;
      const displayTx = props.transactions.length > 0
        ? props.transactions.slice(0, itemsToShow)
        : (isSimpleFinConnected ? [] : [
            { id: 'm1', description: 'Whole Foods Market', date: new Date().toISOString(), category: 'Groceries', amount: -145.20 },
            { id: 'm2', description: 'Tech Corp Payroll', date: new Date().toISOString(), category: 'Income', amount: 2900.00 },
            { id: 'm3', description: 'Netflix Subscription', date: new Date().toISOString(), category: 'Entertainment', amount: -15.49 },
            { id: 'm4', description: 'Uber Rides', date: new Date().toISOString(), category: 'Transport', amount: -24.50 },
          ].slice(0, itemsToShow));

      return (
        <div key="ov_recent_activity" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className={clsx("flex justify-between items-center gap-2 shrink-0", isH1 ? "mb-1" : "mb-2")}>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CardIconBadge height={cardHeight}>
                <Activity className="w-3.5 h-3.5" />
              </CardIconBadge>
              <div className="min-w-0 flex-1">
                <h2 className={getCardHeaderTitleClass(cardHeight)}>
                  {getTitle('ov_recent_activity', 'Recent Activity')}
                </h2>
                {!isH1 && <p className={clsx("text-xs mt-0.5 truncate", THEME.textSecondary)}>Verified ledger records</p>}
              </div>
            </div>
            <button onClick={() => props.setActiveTab('cash')} className="text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors shrink-0">
              View All
            </button>
          </div>

          <div className="divide-y divide-white/[0.06] flex-1 min-h-0 overflow-hidden md:my-auto flex flex-col justify-start md:justify-center">
            {displayTx.length === 0 ? (
              <div className={clsx("text-center text-xs text-zinc-500 italic", isH1 ? "py-1" : "py-6")}>
                No recent transactions recorded in synced accounts.
              </div>
            ) : displayTx.map((tx, idx) => {
              const cleanName = cleanTransactionName(tx.description);
              const smartDate = formatSmartDate(tx.date);
              const isPositive = tx.amount > 0;
              return (
                <div key={tx.id || idx} className={clsx("flex items-center justify-between px-1 hover:bg-white/[0.02] transition-colors", isH1 ? "py-1" : "py-2.5")}>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={clsx("rounded-lg flex items-center justify-center bg-zinc-800/60 border border-white/[0.05] shrink-0", isH1 ? "w-6 h-6" : "w-7 h-7")}>
                      {isPositive ? (
                        <ArrowDownCircle className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <ArrowRightLeft className="w-3.5 h-3.5 text-zinc-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-xs sm:text-sm truncate text-[#F4F4F5] leading-tight">{cleanName}</div>
                      <div className="text-[10px] sm:text-[11px] text-[#A1A1AA] truncate leading-tight">
                        {smartDate}
                      </div>
                    </div>
                  </div>
                  <div className={clsx("text-xs sm:text-sm font-semibold shrink-0 pl-2 tabular-nums", isPositive ? "text-emerald-400" : "text-[#F4F4F5]")}>
                    {isPositive ? '+' : '-'}${Math.abs(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // ----------------------------------------------------
    // NET WORTH TAB CARDS
    // ----------------------------------------------------
    case 'nw_card_total_assets':
      return (
        <TotalAssetsBreakdownCard
          key="nw_card_total_assets"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          isSimpleFinConnected={isSimpleFinConnected}
          customTitles={props.customTitles}
          rentalProperties={rentalPropsList}
          classifications={classifications}
        />
      );

    case 'nw_card_total_liabilities':
      return (
        <TotalLiabilitiesBreakdownCard
          key="nw_card_total_liabilities"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          isSimpleFinConnected={isSimpleFinConnected}
          customTitles={props.customTitles}
          rentalProperties={rentalPropsList}
          rentalExpenses={props.rentalExpenses}
          classifications={classifications}
        />
      );

    case 'nw_projection_10yr':
      return (
        <NetWorthProjectionCard
          key="nw_projection_10yr"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          isSimpleFinConnected={isSimpleFinConnected}
          customTitles={props.customTitles}
          rentalProperties={rentalPropsList}
          rentalExpenses={props.rentalExpenses}
          classifications={classifications}
          computedNetWorth={computedNetWorth}
          computedTotalAssets={computedTotalAssets}
          computedTotalLiabilities={computedTotalLiabilities}
          isEditMode={props.isEditMode}
        />
      );

    case 'nw_assets_liabilities_history': {
      return (
        <AssetsLiabilitiesHistoryCard
          key="nw_assets_liabilities_history"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accountsList={accountsList}
          classifications={classifications}
          ownership={ownership}
          isSimpleFinConnected={isSimpleFinConnected}
          padding={padding}
          isH1={isH1}
          getTitle={getTitle}
          isEditMode={props.isEditMode}
          assetsLiabilitiesMonthlyData={props.assetsLiabilitiesMonthlyData}
          netWorthTimeframe={props.netWorthTimeframe}
          setNetWorthTimeframe={props.setNetWorthTimeframe}
          accountSnapshots={props.accountSnapshots}
          rentalProperties={rentalPropsList}
        />
      );
    }

    case 'nw_monthly_trend': {
      return (
        <NetWorthMonthlyTrendCard
          key="nw_monthly_trend"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accountsList={accountsList}
          classifications={classifications}
          ownership={ownership}
          isSimpleFinConnected={isSimpleFinConnected}
          padding={padding}
          isH1={isH1}
          getTitle={getTitle}
          isEditMode={props.isEditMode}
          assetsLiabilitiesMonthlyData={props.assetsLiabilitiesMonthlyData}
          netWorthTimeframe={props.netWorthTimeframe}
          setNetWorthTimeframe={props.setNetWorthTimeframe}
          accountSnapshots={props.accountSnapshots}
          rentalProperties={rentalPropsList}
        />
      );
    }

    // ----------------------------------------------------
    // CASH TAB CARDS
    // ----------------------------------------------------
    case 'cash_stat_total_balance':
      return renderCardComponent('ov_stat_cash', props, cardHeight, cardWidth, resolvedMetrics);

    case 'cash_group_combined':
      return renderCardComponent('ov_group_cash', props, cardHeight, cardWidth, resolvedMetrics);

    case 'cash_card_chase_checking': {
      const chkBalance = checkingAcc ? checkingAcc.balance : (isSimpleFinConnected ? 0 : 8450);
      const chkTitle = getTitle('cash_card_chase_checking', checkingAcc?.name || 'Primary Cash Account');
      const chkOrg = checkingAcc?.orgName || (isSimpleFinConnected ? 'Not Linked' : 'Cash Account');

      return (
        <div key="cash_card_chase_checking" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <Banknote className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {chkTitle}
              </h2>
            </div>
          </div>

          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={chkBalance}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          {isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
              {chkOrg} · Active liquidity
            </div>
          ) : (
            <div className="mt-auto space-y-1.5 pt-2 border-t border-[var(--pf-border)] text-xs">
              <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                <span>Status</span>
                <span className="text-[var(--pf-pos-ink)] font-medium">{checkingAcc ? 'Connected' : isSimpleFinConnected ? 'None Detected' : 'Ready to Sync'}</span>
              </div>
              <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                <span>Institution</span>
                <span className="text-[var(--pf-ink)] font-medium">{chkOrg}</span>
              </div>
            </div>
          )}
        </div>
      );
    }

    case 'cash_card_ally_savings': {
      const savTitle = getTitle('cash_card_ally_savings', savingsAcc?.name || 'Secondary Savings Account');
      const savBalance = savingsAcc ? savingsAcc.balance : 0;
      const isLinked = Boolean(savingsAcc);

      return (
        <div key="cash_card_ally_savings" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <Briefcase className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {savTitle}
              </h2>
            </div>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] shrink-0">
              {isLinked ? (savingsAcc?.type === 'savings' ? 'Savings' : 'Linked') : 'Not Synced'}
            </span>
          </div>

          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={savBalance}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          {isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
              {isLinked ? 'Emergency liquidity cushion' : 'No secondary savings account linked'}
            </div>
          ) : (
            <div className="mt-auto space-y-1.5 pt-2 border-t border-[var(--pf-border)] text-xs">
              <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                <span>Status</span>
                <span className={clsx("font-medium", isLinked ? "text-[var(--pf-pos-ink)]" : "text-[var(--pf-ink-muted)]")}>
                  {isLinked ? 'Synchronized' : 'None Detected'}
                </span>
              </div>
              <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                <span>Institution</span>
                <span className="text-[var(--pf-ink)] font-medium">{savingsAcc?.orgName || (isLinked ? 'Bank' : 'Connect via SimpleFIN')}</span>
              </div>
            </div>
          )}
        </div>
      );
    }

    case 'cash_monthly_trend': {
      return (
        <CashMonthlyTrendCard
          key="cash_monthly_trend"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accountsList={accountsList}
          classifications={classifications}
          ownership={ownership}
          isSimpleFinConnected={isSimpleFinConnected}
          padding={padding}
          isH1={isH1}
          getTitle={getTitle}
          isEditMode={props.isEditMode}
          cashMonthlyData={props.cashMonthlyData}
          cashTimeframe={props.cashTimeframe}
          setCashTimeframe={props.setCashTimeframe}
          transactions={props.transactions}
          accountSnapshots={props.accountSnapshots}
        />
      );
    }

    case 'cash_recent_transactions': {
      const itemsToShow = isH1 ? 1 : isH2 ? 3 : isH3 ? 4 : 6;
      const txs = props.transactions.slice(0, itemsToShow);

      return (
        <div key="cash_recent_transactions" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className={clsx("flex items-center justify-between gap-2 shrink-0", isH1 ? "mb-1" : "mb-2")}>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CardIconBadge height={cardHeight}>
                <ArrowRightLeft className="w-3.5 h-3.5" />
              </CardIconBadge>
              <div className="min-w-0 flex-1">
                <h2 className={getCardHeaderTitleClass(cardHeight)}>
                  {getTitle('cash_recent_transactions', 'Recent Cash Transactions')}
                </h2>
                {!isH1 && (
                  <p className={clsx("text-xs mt-0.5 truncate", THEME.textSecondary)}>
                    Showing {Math.min(itemsToShow, props.transactions.length)} cleared records
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => props.setActiveTab('spending')}
              className="group pf-interactive-row pf-pressable text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] px-2 py-0.5 rounded-md bg-zinc-800/60 border border-white/[0.06] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <span>View All</span>
              <span className="pf-nudge-diag">
                <ExternalLink className="w-3 h-3" />
              </span>
            </button>
          </div>

          <div className="divide-y divide-white/[0.06] flex-1 min-h-0 overflow-hidden md:my-auto flex flex-col justify-start md:justify-center">
            {txs.map((tx, idx) => {
              const cleanName = cleanTransactionName(tx.description);
              const smartDate = formatSmartDate(tx.date);
              const isPositive = tx.amount > 0;
              return (
                <div key={tx.id || idx} className={clsx("flex items-center justify-between px-1 hover:bg-white/[0.02] transition-colors", isH1 ? "py-1" : "py-2.5")}>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={clsx("rounded-lg flex items-center justify-center bg-zinc-800/60 border border-white/[0.05] shrink-0", isH1 ? "w-6 h-6" : "w-7 h-7")}>
                      {isPositive ? (
                        <ArrowDownCircle className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <ArrowRightLeft className="w-3.5 h-3.5 text-zinc-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="font-medium text-xs sm:text-sm truncate block text-[#F4F4F5] leading-tight">{cleanName}</span>
                      <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block leading-tight">{smartDate}</span>
                    </div>
                  </div>
                  <span className={clsx("text-xs sm:text-sm font-semibold shrink-0 pl-2 tabular-nums", isPositive ? "text-emerald-400" : "text-[#F4F4F5]")}>
                    {isPositive ? '+' : '-'}${Math.abs(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // ----------------------------------------------------
    // INVESTMENTS TAB CARDS
    // ----------------------------------------------------
    case 'inv_stat_total_balance':
      return renderCardComponent('ov_stat_investments', props, cardHeight, cardWidth, resolvedMetrics);

    case 'inv_group_combined':
      return renderCardComponent('ov_group_investments', props, cardHeight, cardWidth, resolvedMetrics);

    case 'inv_card_vanguard': {
      const vgAcc = accountsList.find((a: any) => (a.name || '').toLowerCase().includes('vanguard') || (a.orgName || '').toLowerCase().includes('vanguard'));
      const isLinked = Boolean(vgAcc);
      const vgBal = vgAcc ? Number(vgAcc.balance) : (isSimpleFinConnected ? 0 : 62500);

      return (
        <div key="inv_card_vanguard" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <LineChart className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {getTitle('inv_card_vanguard', vgAcc?.name || 'Vanguard Brokerage')}
              </h2>
            </div>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] shrink-0">
              {isLinked ? 'Taxable' : isSimpleFinConnected ? 'Not Linked' : 'Taxable'}
            </span>
          </div>

          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={vgBal}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          {isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] flex items-center gap-1 truncate shrink-0">
              {isLinked ? (
                <span className="text-[var(--pf-pos-ink)] flex items-center gap-1 truncate"><TrendingUp className="w-3 h-3 shrink-0" /> Live Synced ({vgAcc?.orgName || 'Vanguard'})</span>
              ) : isSimpleFinConnected ? (
                <span>No Vanguard account synced</span>
              ) : (
                <span className="text-[var(--pf-pos-ink)] flex items-center gap-1 tabular-nums truncate"><TrendingUp className="w-3 h-3 shrink-0" /> +$8,400.00 (+15.5%) YTD</span>
              )}
            </div>
          ) : (
            <div className="mt-auto space-y-1.5 pt-2 border-t border-[var(--pf-border)] text-xs">
              <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                <span>Status</span>
                <span className={clsx("font-medium tabular-nums", isLinked ? "text-[var(--pf-pos-ink)]" : isSimpleFinConnected ? "text-[var(--pf-ink-muted)]" : "text-[var(--pf-pos-ink)]")}>
                  {isLinked ? 'Connected' : isSimpleFinConnected ? 'Not Linked in SimpleFIN' : '+$8,400.00 (+15.5%)'}
                </span>
              </div>
              <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                <span>Institution</span>
                <span className="text-[var(--pf-ink)] font-medium">{vgAcc?.orgName || (isSimpleFinConnected ? 'Connect via SimpleFIN' : 'Vanguard')}</span>
              </div>
            </div>
          )}
        </div>
      );
    }

    case 'inv_card_fidelity': {
      const fidAcc = accountsList.find((a: any) => (a.name || '').toLowerCase().includes('fidelity') || (a.orgName || '').toLowerCase().includes('fidelity'));
      const isLinked = Boolean(fidAcc);
      const fidBal = fidAcc ? Number(fidAcc.balance) : (isSimpleFinConnected ? 0 : 22600);

      return (
        <div key="inv_card_fidelity" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <Briefcase className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {getTitle('inv_card_fidelity', fidAcc?.name || 'Fidelity Individual')}
              </h2>
            </div>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] shrink-0">
              {isLinked ? 'Individual' : isSimpleFinConnected ? 'Not Linked' : 'Individual'}
            </span>
          </div>

          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={fidBal}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          {isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] flex items-center gap-1 truncate shrink-0">
              {isLinked ? (
                <span className="text-[var(--pf-pos-ink)] flex items-center gap-1 truncate"><TrendingUp className="w-3 h-3 shrink-0" /> Live Synced ({fidAcc?.orgName || 'Fidelity'})</span>
              ) : isSimpleFinConnected ? (
                <span>No Fidelity account synced</span>
              ) : (
                <span className="text-[var(--pf-pos-ink)] flex items-center gap-1 tabular-nums truncate"><TrendingUp className="w-3 h-3 shrink-0" /> +$2,350.00 (+11.6%) YTD</span>
              )}
            </div>
          ) : (
            <div className="mt-auto space-y-1.5 pt-2 border-t border-[var(--pf-border)] text-xs">
              <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                <span>Status</span>
                <span className={clsx("font-medium tabular-nums", isLinked ? "text-[var(--pf-pos-ink)]" : isSimpleFinConnected ? "text-[var(--pf-ink-muted)]" : "text-[var(--pf-pos-ink)]")}>
                  {isLinked ? 'Connected' : isSimpleFinConnected ? 'Not Linked in SimpleFIN' : '+$2,350.00 (+11.6%)'}
                </span>
              </div>
              <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                <span>Institution</span>
                <span className="text-[var(--pf-ink)] font-medium">{fidAcc?.orgName || (isSimpleFinConnected ? 'Connect via SimpleFIN' : 'Fidelity Investments')}</span>
              </div>
            </div>
          )}
        </div>
      );
    }

    case 'inv_portfolio_trend': {
      return (
        <InvestPortfolioTrendCard
          key="inv_portfolio_trend"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accountsList={accountsList}
          classifications={classifications}
          ownership={ownership}
          isSimpleFinConnected={isSimpleFinConnected}
          padding={padding}
          isH1={isH1}
          getTitle={getTitle}
          isEditMode={props.isEditMode}
          nonRetirementInvestmentsMonthlyData={props.nonRetirementInvestmentsMonthlyData}
          investmentsTimeframe={props.investmentsTimeframe}
          setInvestmentsTimeframe={props.setInvestmentsTimeframe}
          investmentsViewMode={props.investmentsViewMode}
          setInvestmentsViewMode={props.setInvestmentsViewMode}
          accountSnapshots={props.accountSnapshots}
        />
      );
    }

    case 'inv_retirement_bento':
      return (
        <RetirementMonthlyTrendCard
          key="inv_retirement_bento"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accountsList={accountsList}
          classifications={classifications}
          ownership={ownership}
          isSimpleFinConnected={isSimpleFinConnected}
          padding={padding}
          isH1={isH1}
          getTitle={getTitle}
          isEditMode={props.isEditMode}
          retirementMonthlyData={props.retirementMonthlyData}
          retirementTimeframe={props.retirementTimeframe}
          setRetirementTimeframe={props.setRetirementTimeframe}
          retirementViewMode={props.retirementViewMode}
          setRetirementViewMode={props.setRetirementViewMode}
          retirementChartHorizon={props.retirementChartHorizon}
          setRetirementChartHorizon={props.setRetirementChartHorizon}
          retirementTotalBalance={props.retirementTotalBalance}
          retirementTotalMonthlyContribution={props.retirementTotalMonthlyContribution}
          retirementPersonFilter={props.retirementPersonFilter}
          setRetirementPersonFilter={props.setRetirementPersonFilter}
          accountSnapshots={props.accountSnapshots}
        />
      );

    case 'inv_retirement_projection':
      return (
        <RetirementProjectionCard
          key="inv_retirement_projection"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accountsList={accountsList}
          classifications={classifications}
          ownership={ownership}
          isSimpleFinConnected={isSimpleFinConnected}
          padding={padding}
          isH1={isH1}
          getTitle={getTitle}
          isEditMode={props.isEditMode}
          retirementProjectionData={props.retirementProjectionData}
          retirementTargetYear={props.retirementTargetYear}
          setRetirementTargetYear={props.setRetirementTargetYear}
          retirementAnnualReturn={props.retirementAnnualReturn}
          setRetirementAnnualReturn={props.setRetirementAnnualReturn}
          retirementTotalMonthlyContribution={props.retirementTotalMonthlyContribution}
        />
      );

    // ----------------------------------------------------
    // DEDICATED RETIREMENT TAB CARDS
    // ----------------------------------------------------
    case 'ret_stat_total_balance':
    case 'ret_stat_total_nest_egg':
      return renderCardComponent('ov_stat_retirement', props, cardHeight, cardWidth, resolvedMetrics);

    case 'ret_group_combined':
      return renderCardComponent('ov_group_retirement', props, cardHeight, cardWidth, resolvedMetrics);

    case 'ret_stat_projected_fire': {
      const currentYear = new Date().getFullYear();
      const targetYear = props.retirementTargetYear || 2055;
      const yearsRemaining = Math.max(1, targetYear - currentYear);
      const terminalData = props.retirementProjectionData ? props.retirementProjectionData[props.retirementProjectionData.length - 1] : null;
      const terminalBalance = terminalData?.balance || 0;
      const customFireTitle = props.customTitles?.['ret_stat_projected_fire']?.trim();

      return (
        <div key="ret_stat_projected_fire" className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {customFireTitle || (
                  <>
                    <span className="@card-std:hidden">Target ({targetYear})</span>
                    <span className="hidden @card-std:inline">Target Retirement ({targetYear})</span>
                  </>
                )}
              </h2>
            </div>
            <span className="hidden @card-std:inline text-[11px] text-[var(--pf-ink-muted)] font-medium shrink-0 tabular-nums">
              {targetYear}
            </span>
          </div>

          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={terminalBalance}
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
            <span className="@card-std:hidden">{yearsRemaining} yrs left</span>
            <span className="hidden @card-std:inline">{yearsRemaining} years remaining</span>
          </div>
        </div>
      );
    }

    case 'ret_stat_annual_contributions': {
      const monthly = props.retirementTotalMonthlyContribution || 0;
      const annual = monthly * 12;
      const customContribTitle = props.customTitles?.['ret_stat_annual_contributions']?.trim();

      return (
        <div key="ret_stat_annual_contributions" className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <PiggyBank className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {customContribTitle || (
                  <>
                    <span className="@card-std:hidden">Savings Pace</span>
                    <span className="hidden @card-std:inline">Annual Savings Pace</span>
                  </>
                )}
              </h2>
            </div>
          </div>

          <div className={clsx(amountOffset, "inline-flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={annual}
              showSign="always"
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            <span className="text-[11px] sm:text-xs font-normal text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/yr</span>
          </div>

          <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight min-w-0 text-[var(--pf-pos-ink)] tabular-nums font-medium shrink-0">
            <span className="block @card-std:hidden truncate">+${monthly.toLocaleString()}/mo total</span>
            <span className="hidden @card-std:block truncate">+${monthly.toLocaleString()}/mo employee + employer match</span>
          </div>
        </div>
      );
    }

    case 'ret_portfolio_trend':
    case 'ret_bento_breakdown':
      return renderCardComponent('inv_retirement_bento', props, cardHeight, cardWidth, resolvedMetrics);

    case 'ret_projection_calculator':
      return renderCardComponent('inv_retirement_projection', props, cardHeight, cardWidth, resolvedMetrics);

    case 'ret_withdrawal_4percent_rule': {
      const totalRet = props.retirementTotalBalance || 0;
      const annual4pct = totalRet * 0.04;
      const monthly4pct = annual4pct / 12;

      return (
        <div key="ret_withdrawal_4percent_rule" className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
          <div className={clsx("flex items-center justify-between gap-2 shrink-0 min-w-0", !isH1 && (isH2 ? "mb-1" : "mb-2"))}>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CardIconBadge height={cardHeight}>
                <Percent className="w-3.5 h-3.5" />
              </CardIconBadge>
              <div className="min-w-0 flex-1">
                <h2 className={getCardHeaderTitleClass(cardHeight)}>4% Safe Withdrawal Rule</h2>
                {!isH1 && !isH2 && <p className="text-[11px] text-zinc-400 truncate">Trinity study sustainable passive paycheck</p>}
              </div>
            </div>
            <div className="px-1.5 @card-std:px-2 py-0.5 rounded-md bg-zinc-800/70 text-zinc-300 font-medium text-[10px] @card-std:text-[11px] border border-white/[0.06] shrink-0 whitespace-nowrap">
              4.0% SWR
            </div>
          </div>
          {isH1 ? (
            <div className="flex items-center justify-between gap-2 text-[11px] @card-std:text-xs my-auto tabular-nums min-w-0">
              <span className="text-[#A1A1AA] truncate">Yr: <strong className="text-[#F4F4F5]">${Math.round(annual4pct).toLocaleString()}</strong></span>
              <span className="text-[#A1A1AA] shrink-0 whitespace-nowrap">Mo: <strong className="text-emerald-400">+${Math.round(monthly4pct).toLocaleString()}</strong></span>
            </div>
          ) : (
            <>
              <CardMetricStrip
                className="my-auto"
                columns={2}
                compact={isH2}
                items={[
                  {
                    label: 'Annual (4%)',
                    value: `$${Math.round(annual4pct).toLocaleString()}/yr`,
                    valueClassName: 'text-[#F4F4F5]',
                  },
                  {
                    label: 'Monthly',
                    value: `+$${Math.round(monthly4pct).toLocaleString()}/mo`,
                    valueClassName: 'text-emerald-400',
                  },
                ]}
              />
              <p className="text-[11px] text-zinc-500 pt-1.5 border-t border-white/[0.06] truncate shrink-0">
                Based on ${totalRet.toLocaleString()} retirement balance.
              </p>
            </>
          )}
        </div>
      );
    }

    // ----------------------------------------------------
    // SPENDING TAB CARDS
    // ----------------------------------------------------
    case 'spend_kpi_anomalous': {
      const topCat = props.spendingData && props.spendingData.length > 0 ? props.spendingData[0] : null;
      const secondCat = props.spendingData && props.spendingData.length > 1 ? props.spendingData[1] : null;
      const displayCat = topCat ? topCat.name : 'None';
      const displayAmt = topCat ? topCat.value : 0;
      return (
        <div key="spend_kpi_anomalous" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)] shrink-0" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {getTitle('spend_kpi_anomalous', 'Highest Outflow')}
              </h2>
            </div>
            {topCat && (
              <span className="text-[10px] sm:text-[11px] font-medium text-[var(--pf-ink-muted)] truncate max-w-[42%] shrink-0">
                {displayCat}
              </span>
            )}
          </div>

          <div className={clsx(amountOffset, "flex items-baseline min-w-0 shrink-0")}>
            <CurrencyDisplay
              value={displayAmt}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          {isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums truncate shrink-0">
              {topCat
                ? (secondCat ? `${displayCat} · Next: ${secondCat.name} ($${secondCat.value.toLocaleString()})` : `${displayCat} · Top outflow this period`)
                : 'No expenses recorded'}
            </div>
          ) : (
            <>
              <div className="mt-1 text-xs text-[var(--pf-ink-muted)] tabular-nums shrink-0">
                {topCat ? `${displayCat} — top outflow category this period` : 'No expenses recorded'}
              </div>
              <div className="mt-auto pt-2 border-t border-[var(--pf-border)] text-xs text-[var(--pf-ink-sec)]">
                {secondCat ? `Followed by ${secondCat.name} at $${secondCat.value.toLocaleString()}` : 'Tracks primary category outflows'}
              </div>
            </>
          )}
        </div>
      );
    }

    case 'spend_kpi_top_category': {
      const topCat = props.spendingData && props.spendingData.length > 0 ? props.spendingData[0] : null;
      const topPct = props.totalSpending > 0 && topCat ? ((topCat.value / props.totalSpending) * 100).toFixed(1) : '0';
      return (
        <div key="spend_kpi_top_category" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <ArrowUpCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)] shrink-0" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {getTitle('spend_kpi_top_category', 'Top Category')}
              </h2>
            </div>
            {topCat && (
              <span className="text-[10px] sm:text-[11px] font-medium text-[var(--pf-ink-muted)] tabular-nums truncate max-w-[42%] shrink-0">
                {topCat.name} · {topPct}%
              </span>
            )}
          </div>

          <div className={clsx(amountOffset, "flex items-baseline min-w-0 shrink-0")}>
            <CurrencyDisplay
              value={topCat ? topCat.value : 0}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          {isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
              {topCat ? `${topCat.name} · ${topPct}% of ${props.currentMonthName} spend` : 'No expenses recorded'}
            </div>
          ) : (
            <>
              <div className="mt-1 text-xs text-[var(--pf-ink-muted)] tabular-nums shrink-0">
                {topCat ? `${topCat.name} (${topPct}% of total)` : 'No expenses recorded'}
              </div>
              {topCat && (
                <div className="mt-auto pt-2 border-t border-[var(--pf-border)] text-xs text-[var(--pf-ink-sec)]">
                  Top expenditure category for {props.currentMonthName}
                </div>
              )}
            </>
          )}
        </div>
      );
    }

    case 'spend_category_pie': {
      return renderCardComponent('ov_spending_category', props, cardHeight, cardWidth, resolvedMetrics);
    }

    case 'spend_trend_overlays': {
      return (
        <SpendTrendOverlaysCard
          key="spend_trend_overlays"
          props={props}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          padding={padding}
          THEME={THEME}
          getTitle={getTitle}
        />
      );
    }

    case 'spend_obligations_tracker': {
      return (
        <ObligationsCard
          key="spend_obligations_tracker"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          title={props.customTitles?.spend_obligations_tracker}
          filteredSpendingMonthlyData={props.filteredSpendingMonthlyData}
          spendingTimeframe={props.spendingTimeframe}
          setSpendingTimeframe={props.setSpendingTimeframe}
          spendingHistoryProfile={props.spendingHistoryProfile}
          transactions={props.transactions}
          accounts={props.accounts}
          classifications={classifications}
        />
      );
    }

    case 'spend_rewards_perks': {
      if (!props.rewardsBundle) return null;
      return (
        <SpendRewardsPerksCard
          key="spend_rewards_perks"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          title={props.customTitles?.spend_rewards_perks || 'Card Perks & Reminders'}
          {...props.rewardsBundle}
        />
      );
    }

    case 'spend_rewards_points_roi': {
      if (!props.rewardsBundle) return null;
      return (
        <SpendRewardsPointsRoiCard
          key="spend_rewards_points_roi"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          title={props.customTitles?.spend_rewards_points_roi || 'Rewards Value & Fee ROI'}
          {...props.rewardsBundle}
        />
      );
    }

    case 'ov_card_perks_reminders': {
      if (!props.rewardsBundle) return null;
      return (
        <OverviewRewardsReminderCard
          key="ov_card_perks_reminders"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          title={props.customTitles?.ov_card_perks_reminders || 'Card Perks & Reminders'}
          {...props.rewardsBundle}
        />
      );
    }

    case 'spend_credit_card_snapshot': {
      const card = props.currentCard;
      const ccTitle = getTitle('spend_credit_card_snapshot', 'Credit Cards Snapshot');
      if (!card) {
        return (
          <div key="spend_credit_card_snapshot" className={clsx("w-full h-full flex flex-col select-text", padding)}>
            <div className="h-5 sm:h-6 flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <CreditCard className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {ccTitle}
              </h2>
            </div>
            <div className={clsx(amountOffset, "flex items-baseline min-w-0 shrink-0")}>
              <CurrencyDisplay
                value={0}
                animate
                className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
              />
            </div>
            <div className={clsx("text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0", isH1 ? "mt-auto pt-0.5" : "mt-1")}>
              {props.accounts?.length ? "No credit card accounts found among synced institutions" : "Connect credit cards via SimpleFIN to track balances"}
            </div>
          </div>
        );
      }

      // Filter transactions for this credit card (O(1) lookup via pre-indexed map when available)
      const cardTxs =
        props.transactionsByAccount?.get(String(card.id)) ??
        (props.transactions || []).filter((tx: any) =>
          isTransactionMatchForAccount(tx, card)
        );

      const nameAlreadyHasLast4 = Boolean(
        card.last4 && String(card.name || '').replace(/\D/g, '').endsWith(String(card.last4))
      );
      const hasMultipleCards = props.creditCardAccounts.length > 1;

      return (
        <div key="spend_credit_card_snapshot" className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <CardIconBadge height={cardHeight}>
                <CreditCard className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </CardIconBadge>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {ccTitle === 'Credit Cards Snapshot' ? (
                  <>
                    <span className="hidden @card-std:inline">Credit Cards Snapshot</span>
                    <span className="@card-std:hidden">Credit Cards</span>
                  </>
                ) : ccTitle}
              </h2>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] tabular-nums whitespace-nowrap">
                {props.totalCreditUtilization.toFixed(1)}%<span className="hidden @card-std:inline"> util</span>
              </span>
              {hasMultipleCards && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      props.setCreditCardCarouselIndex((props.creditCardCarouselIndex - 1 + props.creditCardAccounts.length) % props.creditCardAccounts.length)
                    }
                    aria-label="Previous credit card"
                    className="pf-pressable w-6 h-6 sm:w-5 sm:h-5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      props.setCreditCardCarouselIndex((props.creditCardCarouselIndex + 1) % props.creditCardAccounts.length)
                    }
                    aria-label="Next credit card"
                    className="pf-pressable w-6 h-6 sm:w-5 sm:h-5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Band 2: Canonical Top-Left Hero Balance (kept mounted so CurrencyDisplay rolls smoothly) */}
          <div className={clsx(amountOffset, "flex items-baseline justify-between gap-2 min-w-0 shrink-0")}>
            <CurrencyDisplay
              value={card.balance}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            {!isH1 && card.paymentDueDate && card.paymentDueDate !== 'Auto-Pay' && (
              <span className="hidden @card-std:inline text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate shrink-0">
                Due {card.paymentDueDate}
              </span>
            )}
          </div>

          <CreditCardCarouselSlide
            index={props.creditCardCarouselIndex}
            count={props.creditCardAccounts.length}
            className="flex flex-col flex-1 min-h-0 min-w-0"
          >
            <div
              className={clsx(
                "text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums truncate shrink-0",
                isH1 ? "mt-auto pt-0.5" : "mt-1"
              )}
            >
              {card.name || card.bank}
              {!nameAlreadyHasLast4 && card.last4 ? ` (•••• ${card.last4})` : ''}
              {` · ${props.creditCardAccounts.length} active ${props.creditCardAccounts.length === 1 ? 'card' : 'cards'}`}
            </div>

            {/* Recent Card Transactions for H2, H3, H4 */}
            {!isH1 && (
              <div
                className={clsx("border-t border-[var(--pf-border)] space-y-1 text-xs overflow-hidden flex-1 min-h-0 flex flex-col justify-start", isH2 ? "mt-1.5 pt-1.5" : "mt-2 pt-2")}
              >
                <div className="flex items-center justify-between text-[10px] uppercase font-semibold text-[var(--pf-ink-muted)] tracking-wider mb-0.5 shrink-0">
                  <span>Recent Card Activity</span>
                  <span className="tabular-nums text-[var(--pf-ink-sec)] font-normal">{cardTxs.length} {cardTxs.length === 1 ? 'item' : 'items'}</span>
                </div>
                {cardTxs.length > 0 ? (
                  <div className="divide-y divide-[var(--pf-border)] overflow-hidden flex-1 min-h-0 pr-0.5">
                    {cardTxs.slice(0, isH4 ? 5 : isH3 ? 3 : 1).map((tx: any) => (
                      <div key={tx.id} className={clsx("flex items-center justify-between text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors", isH2 ? "py-1" : "py-1.5")}>
                        <div className="min-w-0 pr-2">
                          <span className="text-xs truncate block font-medium text-[var(--pf-ink)]">{cleanTransactionName(tx.description)}</span>
                          <span className="text-[11px] text-[var(--pf-ink-muted)]">{formatSmartDate(tx.date)} · {normalizeCategory(tx.category)}</span>
                        </div>
                        <span className={clsx(
                          "text-xs tabular-nums font-semibold shrink-0",
                          Number(tx.amount) > 0 ? "text-[var(--pf-pos-ink)]" : "text-[var(--pf-ink)]"
                        )}>
                          {Number(tx.amount) > 0 ? '+' : ''}${Math.abs(Number(tx.amount)).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-[var(--pf-ink-muted)] italic py-1">
                    No recent transactions recorded for this card.
                  </div>
                )}
              </div>
            )}
          </CreditCardCarouselSlide>
        </div>
      );
    }

    case 'spend_recurring_expenses': {
      return (
        <RecurringSubscriptionsCard
          key="spend_recurring_expenses"
          cardId="spend_recurring_expenses"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          recurringExpensesList={props.recurringExpensesList}
          totalMonthlyRecurring={props.totalMonthlyRecurring}
          isSimpleFinConnected={props.isSimpleFinConnected}
          getTitle={getTitle}
          customIcons={props.customIcons}
        />
      );
    }

    case 'spend_home_residence_spending': {
      return (
        <HomeResidenceSpendingCard
          key="spend_home_residence_spending"
          cardId="spend_home_residence_spending"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          recurringExpensesList={props.recurringExpensesList}
          isSimpleFinConnected={props.isSimpleFinConnected}
          getTitle={getTitle}
          customIcons={props.customIcons}
        />
      );
    }

    case 'spend_recent_expenses': {
      return (
        <SpendRecentExpensesCard
          key="spend_recent_expenses"
          props={props}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          padding={padding}
        />
      );
    }

    // ----------------------------------------------------
    // INCOME TAB CARDS - SEPARATED BY EARNER (PRIMARY & PARTNER)
    // ----------------------------------------------------
    case 'income_card_salary_primary':
    case 'income_card_salary_partner': {
      const isPrimary = cardId === 'income_card_salary_primary';
      const earnerKey = isPrimary ? 'primary' : 'partner';
      const earnerName = getOwnerDisplayName(earnerKey);
      const orgName = isPrimary ? 'Primary Payroll' : 'Partner Payroll';
      const themeColor = isPrimary ? 'var(--pf-owner-primary)' : 'var(--pf-owner-partner)';
      const badgeClass = 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border-[var(--pf-border)]';
      const textAccent = 'text-emerald-400';

      const accountsList = props.accounts || [];
      const baseIncomeTxs =
        props.computedRollups?.incomeTransactions ??
        props.transactions.filter((t: any) =>
          isTrueIncomeTransaction(t, accountsList, classifications, props.transactions)
        );
      const salaryTxs = baseIncomeTxs.filter((t: any) => {
        const d = (t.description || '').toLowerCase();
        const c = (t.category || '').toLowerCase();
        return (
          !d.includes('dividend') &&
          !d.includes('interest') &&
          !d.includes('yield') &&
          !d.includes('small business') &&
          !d.includes('business revenue') &&
          !d.includes('shopify') &&
          !d.includes('stripe') &&
          !d.includes('consulting') &&
          !d.includes('freelance') &&
          c !== 'small business' &&
          c !== 'business income'
        );
      });

      const getTransactionOwner = (tx: any): 'primary' | 'partner' => {
        if (tx.accountId && accountsList.length > 0) {
          const acc = accountsList.find((a: any) => String(a.id) === String(tx.accountId));
          if (acc) {
            const own = getAccountOwnership(acc, ownership);
            if (own === 'primary' || own === 'partner') return own;
          }
        }
        const desc = (tx.description || tx.name || '').toLowerCase();
        const matched = matchOwnerByPayrollDescription(desc);
        if (matched) return matched;
        return 'primary';
      };

      const currentYear = new Date().getFullYear();
      const currentMonthIndex = new Date().getMonth();
      const activeMonthsCount = currentMonthIndex + 1;

      const earnerTxs = salaryTxs.filter(t => getTransactionOwner(t) === earnerKey);
      const earnerYtdTxs = earnerTxs.filter((t: any) =>
        t.date && new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`).getFullYear() === currentYear
      );

      let monthlyAvg = isSimpleFinConnected ? 0 : (isPrimary ? 5000.00 : 4500.00);
      let ytdAmount = monthlyAvg * activeMonthsCount;

      if (earnerTxs.length > 0) {
        const currentMonthKey = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}`;
        const monthlyGroups = new Map<string, { total: number; count: number }>();
        earnerTxs.forEach((t: any) => {
          const mk = t.date ? String(t.date).slice(0, 7) : '';
          if (!mk) return;
          const prev = monthlyGroups.get(mk) || { total: 0, count: 0 };
          prev.total += Number(t.amount) || 0;
          prev.count += 1;
          monthlyGroups.set(mk, prev);
        });

        const sortedMonthKeys = Array.from(monthlyGroups.keys()).sort();
        const counts = sortedMonthKeys.map((k) => monthlyGroups.get(k)!.count).sort((a, b) => a - b);
        const typicalPaychecksPerMonth = counts.length > 0 ? counts[Math.floor(counts.length / 2)] : 1;
        const earliestMonthKey = sortedMonthKeys[0];

        // Exclude partial boundary months (e.g. first synced month capturing 1 of 2 bi-weekly paychecks,
        // or the in-progress current month before all paychecks land) when at least one complete month exists.
        const completeMonthKeys =
          sortedMonthKeys.length >= 2 && typicalPaychecksPerMonth >= 2
            ? sortedMonthKeys.filter((mk) => {
                const count = monthlyGroups.get(mk)!.count;
                const isBoundary = mk === earliestMonthKey || mk === currentMonthKey;
                return !(isBoundary && count < typicalPaychecksPerMonth);
              })
            : sortedMonthKeys;

        const avgMonthKeys = completeMonthKeys.length > 0 ? completeMonthKeys : sortedMonthKeys;
        const avgTotal = avgMonthKeys.reduce((sum, mk) => sum + (monthlyGroups.get(mk)?.total || 0), 0);
        monthlyAvg = avgMonthKeys.length > 0 ? avgTotal / avgMonthKeys.length : 0;

        ytdAmount = earnerYtdTxs.length > 0
          ? earnerYtdTxs.reduce((sum, t) => sum + Number(t.amount), 0)
          : monthlyAvg * activeMonthsCount;
      }

      const cardTitle = getTitle(cardId, `${earnerName} Payroll Inflows`);

      // Trim 6-month bar window to 3 months when a live earner feed has <6 months of payroll history
      const earnerHistory = isSimpleFinConnected
        ? computeTransactionHistoryProfile({ transactions: earnerTxs, isLiveMode: true })
        : null;
      const payrollWindowMonths = earnerHistory && earnerHistory.coveredMonths < 6 ? 3 : 6;

      // Generate dynamic 3M or 6M monthly trend data for this earner
      const monthlyDataMap: Record<string, { month: string; fullLabel: string; amount: number }> = {};
      const lastMonths: string[] = [];
      const tempDate = new Date();
      for (let i = payrollWindowMonths - 1; i >= 0; i--) {
        const d = new Date(tempDate.getFullYear(), tempDate.getMonth() - i, 1);
        const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthName = d.toLocaleDateString('en-US', { month: 'short' });
        const fullLabel = `${monthName} ${d.getFullYear()}`;
        monthlyDataMap[monthKey] = { month: monthName, fullLabel, amount: 0 };
        lastMonths.push(monthKey);
      }

      earnerTxs.forEach((t: any) => {
        if (!t.date) return;
        const monthKey = t.date.slice(0, 7);
        if (monthlyDataMap[monthKey]) {
          monthlyDataMap[monthKey].amount += Number(t.amount);
        }
      });

      const chartData = lastMonths.map(key => {
        const data = monthlyDataMap[key];
        if (data.amount === 0 && !isSimpleFinConnected) {
          return {
            month: data.month,
            fullLabel: data.fullLabel,
            amount: isPrimary ? 5000 : 4500
          };
        }
        return data;
      });

      const salaryYAxisFormatter = makeCurrencyAxisFormatter(chartData.map(d => d.amount));

      const recentEarnerTx = earnerTxs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];

      return (
        <PayrollEarnerInflowsCard
          key={cardId}
          cardId={cardId}
          cardTitle={cardTitle}
          orgName={orgName}
          earnerName={earnerName}
          isPrimary={isPrimary}
          themeColor={themeColor}
          badgeClass={badgeClass}
          textAccent={textAccent}
          padding={padding}
          amountOffset={amountOffset}
          heroSizeClass={heroSizeClass}
          isH1={isH1}
          isH2={isH2}
          monthlyAvg={monthlyAvg}
          ytdAmount={ytdAmount}
          chartData={chartData}
          salaryYAxisFormatter={salaryYAxisFormatter}
          recentTxDate={recentEarnerTx?.date || null}
          isEditMode={props.isEditMode}
        />
      );
    }

    case 'income_card_salary': {
      // Wide container: render both earner cards side by side; narrow/medium: render combined household summary to prevent clipping
      if (cardWidth === 'large') {
        return (
          <div key="income_card_salary" className="w-full h-full grid grid-cols-1 @card-wide:grid-cols-2 gap-3 min-w-0">
            {renderCardComponent('income_card_salary_primary', props, cardHeight, 'medium', resolvedMetrics)}
            {renderCardComponent('income_card_salary_partner', props, cardHeight, 'medium', resolvedMetrics)}
          </div>
        );
      }

      const accountsList = props.accounts || [];
      const baseIncomeTxs =
        props.computedRollups?.incomeTransactions ??
        props.transactions.filter((t: any) =>
          isTrueIncomeTransaction(t, accountsList, classifications, props.transactions)
        );
      const salaryTxs = baseIncomeTxs.filter((t: any) => {
        const d = (t.description || '').toLowerCase();
        const c = (t.category || '').toLowerCase();
        return (
          !d.includes('dividend') &&
          !d.includes('interest') &&
          !d.includes('yield') &&
          !d.includes('small business') &&
          !d.includes('business revenue') &&
          !d.includes('shopify') &&
          !d.includes('stripe') &&
          !d.includes('consulting') &&
          !d.includes('freelance') &&
          c !== 'small business' &&
          c !== 'business income'
        );
      });
      const monthsWithPay = Math.max(1, new Set(salaryTxs.map((t: any) => (t.date ? t.date.slice(0, 7) : ''))).size);
      const householdMonthly = salaryTxs.length > 0
        ? salaryTxs.reduce((sum: number, t: any) => sum + Number(t.amount), 0) / monthsWithPay
        : (isSimpleFinConnected ? 0 : 11100);

      return (
        <div key="income_card_salary" className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 shrink-0 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <Briefcase className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {getTitle('income_card_salary', 'Household Payroll')}
              </h2>
            </div>
            <span className="hidden @card-std:inline text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-800/70 text-zinc-300 border border-white/[0.06] shrink-0">
              2 Earners
            </span>
          </div>

          <div className={clsx(amountOffset, "inline-flex items-baseline min-w-0 shrink-0")}>
            <CurrencyDisplay
              value={householdMonthly}
              showSign="always"
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            <span className="text-[11px] sm:text-xs font-normal text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/mo</span>
          </div>

          {!isH1 ? (
            <CardMetricStrip
              className="mt-auto shrink-0"
              columns={2}
              compact={isH2}
              items={[
                {
                  label: 'Annualized',
                  value: `+$${Math.round(householdMonthly * 12).toLocaleString()}`,
                  valueClassName: 'text-emerald-400',
                },
                {
                  label: 'Schedule',
                  value: 'Bi-weekly',
                  valueClassName: 'text-zinc-300',
                },
              ]}
            />
          ) : (
            <div className="mt-auto pt-0.5 text-[10.5px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
              +${Math.round(householdMonthly * 12).toLocaleString()}/yr combined payroll
            </div>
          )}
        </div>
      );
    }

    case 'income_card_dividends': {
      const passiveTxs = props.transactions.filter((t: any) => {
        const d = (t.description || '').toLowerCase();
        const c = (t.category || '').toLowerCase();
        return Number(t.amount) > 0 && (d.includes('dividend') || d.includes('interest') || d.includes('yield') || c.includes('investment'));
      });
      const realPassiveTotal = passiveTxs.reduce((sum: number, t: any) => sum + Number(t.amount), 0);
      const distinctMonths = Math.max(1, new Set(passiveTxs.map((t: any) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
      const displayTotal = passiveTxs.length > 0 ? realPassiveTotal : (isSimpleFinConnected ? 0 : 400.0);
      const annualizedEst = passiveTxs.length > 0 ? (realPassiveTotal / distinctMonths) * 12 : (isSimpleFinConnected ? 0 : displayTotal * 12);
      const cardTitle = getTitle('income_card_dividends', 'Investments & Dividends');

      return (
        <div key="income_card_dividends" className={clsx("w-full h-full flex flex-col select-text", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {cardTitle}
              </h2>
            </div>
          </div>

          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={displayTotal}
              showSign="always"
              animate
              compactLargeOnMobile={false}
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          {isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
              {isSimpleFinConnected || passiveTxs.length > 0
                ? (passiveTxs.length > 0 ? `${passiveTxs.length} passive yield transaction${passiveTxs.length > 1 ? 's' : ''}` : 'No passive yield recorded')
                : 'Dividends & savings interest'}
            </div>
          ) : (
            <div className="mt-auto space-y-1.5 pt-2 border-t border-[var(--pf-border)] text-xs">
              {isSimpleFinConnected || passiveTxs.length > 0 ? (
                passiveTxs.length > 0 ? (
                  passiveTxs.slice(0, 2).map((ptx: any, pIdx: number) => (
                    <div key={ptx.id || pIdx} className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                      <span className="truncate max-w-[170px]">{cleanTransactionName(ptx.description)}</span>
                      <span className="text-[var(--pf-pos-ink)] tabular-nums font-medium">+${Number(ptx.amount).toFixed(2)}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-[11px] text-[var(--pf-ink-muted)] italic py-1">
                    No dividend or interest payments detected in synced transactions.
                  </div>
                )
              ) : (
                <>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                    <span>Index Fund Dividends</span>
                    <span className="text-[var(--pf-pos-ink)] tabular-nums font-medium">+$280.00</span>
                  </div>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)]">
                    <span>Savings Interest</span>
                    <span className="text-[var(--pf-pos-ink)] tabular-nums font-medium">+$14.32</span>
                  </div>
                </>
              )}
              {(isH3 || isH4) && (
                <div className="flex justify-between items-center text-[var(--pf-ink-sec)] pt-1 border-t border-[var(--pf-border)]">
                  <span>Annualized Est.</span>
                  <span className="text-[var(--pf-ink)] tabular-nums font-medium">
                    ${annualizedEst.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    case 'income_recent_inflows': {
      const itemsToShow = isH1 ? 1 : isH2 ? 3 : isH3 ? 4 : 6;
      const allInflows =
        props.computedRollups?.incomeTransactions ??
        props.transactions.filter((t) => isTrueIncomeTransaction(t, accountsList, classifications, props.transactions));
      const inflows = allInflows.slice(0, itemsToShow);

      return (
        <div key="income_recent_inflows" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className={clsx("flex items-center justify-between gap-2 shrink-0", isH1 ? "mb-1" : "mb-2")}>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CardIconBadge height={cardHeight}>
                <ArrowDownCircle className="w-3.5 h-3.5" />
              </CardIconBadge>
              <div className="min-w-0 flex-1">
                <h2 className={getCardHeaderTitleClass(cardHeight)}>
                  {getTitle('income_recent_inflows', 'Recent Inflows')}
                </h2>
                {!isH1 && <p className={clsx("text-xs mt-0.5 truncate", THEME.textSecondary)}>Verified direct deposits and investment yield</p>}
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] flex-1 min-h-0 overflow-hidden md:my-auto flex flex-col justify-start md:justify-center">
            {inflows.length === 0 ? (
              isH1 ? (
                <div className="flex-1 flex items-center justify-center text-center px-2 text-[11px] text-[var(--pf-ink-muted)] truncate">
                  No verified inflows recorded
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-3 py-4 text-xs text-[var(--pf-ink-muted)]">
                  <ArrowDownCircle className="w-5 h-5 text-zinc-500 mb-1.5 opacity-70" />
                  <span className="font-medium text-[var(--pf-ink-sec)]">No verified inflows recorded</span>
                  <span className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                    Direct deposits, payroll, and dividends appear here automatically.
                  </span>
                </div>
              )
            ) : (
              inflows.map((tx, idx) => {
                const cleanName = cleanTransactionName(tx.description);
                const smartDate = formatSmartDate(tx.date);
                return (
                  <div key={tx.id || idx} className={clsx("flex items-center justify-between px-1 hover:bg-white/[0.02] transition-colors", isH1 ? "py-1" : "py-2.5")}>
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={clsx("rounded-lg flex items-center justify-center bg-zinc-800/60 border border-white/[0.05] shrink-0", isH1 ? "w-6 h-6" : "w-7 h-7")}>
                        <ArrowDownCircle className="w-3.5 h-3.5 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-medium text-xs sm:text-sm text-[#F4F4F5] truncate block leading-tight">{cleanName}</span>
                        <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block leading-tight">{smartDate} {tx.category ? `· ${tx.category}` : ''}</span>
                      </div>
                    </div>
                    <span className="font-semibold text-xs sm:text-sm text-emerald-400 shrink-0 pl-2 tabular-nums">
                      +${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      );
    }

    // ==========================================
    // NEW HELPFUL CARDS (PRE-CONFIGURED & HIDDEN)
    // ==========================================

    // ==========================================
    // DYNAMIC METRICS & SANDBOX CARDS (DYNAMIC RESIZING ACROSS H1-H4 & WIDTH)
    // ==========================================

    // Overview Cards
    case 'ov_financial_health_score':
      return (
        <FinancialHealthScoreCard
          key="ov_financial_health_score"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'ov_budget_pacing_meter':
      return (
        <BudgetPacingMeterCard
          key="ov_budget_pacing_meter"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
          isEditMode={props.isEditMode}
        />
      );

    case 'ov_savings_rate_card':
      return (
        <SavingsRateCard
          key="ov_savings_rate_card"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'ov_credit_score_monitor':
      return (
        <CreditScoreMonitorCard
          key="ov_credit_score_monitor"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    case 'ov_fire_milestone_tracker':
      return (
        <FireMilestoneTrackerCard
          key="ov_fire_milestone_tracker"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
          computedNetWorth={computedNetWorth}
        />
      );

    // Net Worth Cards
    case 'nw_debt_payoff_snowball':
      return <DebtPayoffSnowballCard key="nw_debt_payoff_snowball" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} classifications={classifications} />;

    case 'nw_liquid_vs_illiquid_ratio':
      return <LiquidVsIlliquidRatioCard key="nw_liquid_vs_illiquid_ratio" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} classifications={classifications} />;

    case 'nw_net_worth_velocity':
      return <NetWorthVelocityCard key="nw_net_worth_velocity" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} transactions={props.transactions} classifications={classifications} />;

    // Cash Cards
    case 'cash_runway_emergency_fund':
    case 'ov_runway_emergency_fund':
      return <EmergencyRunwayCard key="cash_runway_emergency_fund" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} transactions={props.transactions} classifications={classifications} isSimpleFinConnected={isSimpleFinConnected} isEditMode={props.isEditMode} />;

    case 'cash_burn_breakdown_detail':
      return <CashBurnBreakdownDetailCard key="cash_burn_breakdown_detail" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} transactions={props.transactions} classifications={classifications} isSimpleFinConnected={isSimpleFinConnected} setActiveTab={props.setActiveTab} />;

    case 'cash_inflow_vs_burn_mini':
      return <NetCashVelocityCard key="cash_inflow_vs_burn_mini" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} transactions={props.transactions} classifications={classifications} isSimpleFinConnected={isSimpleFinConnected} />;

    case 'cash_hysa_yield_calculator':
      return <HysaYieldCalculatorCard key="cash_hysa_yield_calculator" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} classifications={classifications} />;

    // Investments Cards
    case 'inv_asset_allocation_targets':
      return (
        <AssetAllocationTargetsCard
          key="inv_asset_allocation_targets"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    case 'inv_dividend_calendar':
      return (
        <DividendCalendarCard
          key="inv_dividend_calendar"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          isEditMode={props.isEditMode}
        />
      );

    case 'inv_capital_gains_tax_loss':
      return (
        <CapitalGainsTaxLossCard
          key="inv_capital_gains_tax_loss"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    // Spending & Household Cashflow Sankey Cards
    case 'ov_inflow_outflow_sankey':
    case 'spend_inflow_outflow_sankey':
    case 'income_inflow_outflow_sankey':
      return (
        <InflowOutflowSankeyCard
          key={cardId}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          ownership={ownership}
          visibility={(props as any).visibility}
          rentalProperties={rentalPropsList}
          isSimpleFinConnected={isSimpleFinConnected}
          customTitle={props.customTitles?.[cardId]}
          isMobile={isMobile}
        />
      );

    case 'spend_monthly_burn_rate':
      return (
        <MonthlyBurnRateCard
          key="spend_monthly_burn_rate"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          visibility={(props as any).visibility}
          isSimpleFinConnected={isSimpleFinConnected}
          isEditMode={props.isEditMode}
          customTitle={props.customTitles?.['spend_monthly_burn_rate']}
        />
      );

    case 'spend_subscriptions_optimizer':
      return (
        <RecurringSubscriptionsCard
          key="spend_subscriptions_optimizer"
          cardId="spend_subscriptions_optimizer"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          recurringExpensesList={props.recurringExpensesList}
          totalMonthlyRecurring={props.totalMonthlyRecurring}
          isSimpleFinConnected={props.isSimpleFinConnected}
          getTitle={getTitle}
        />
      );

    case 'spend_discretionary_allowance':
      return (
        <DiscretionaryAllowanceCard
          key="spend_discretionary_allowance"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'spend_merchant_leaderboard':
      return (
        <MerchantLeaderboardCard
          key="spend_merchant_leaderboard"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'spend_category_budget_guard':
      return (
        <CategoryBudgetGuardCard
          key="spend_category_budget_guard"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'spend_50_30_20_diagnostic':
      return (
        <BudgetRule503020Card
          key="spend_50_30_20_diagnostic"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'spend_micro_transactions_radar':
      return (
        <MicroTransactionsRadarCard
          key="spend_micro_transactions_radar"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'spend_sinking_funds_planner':
      return (
        <SinkingFundsPlannerCard
          key="spend_sinking_funds_planner"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'spend_weekend_velocity_meter':
      return (
        <WeekendVelocityMeterCard
          key="spend_weekend_velocity_meter"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    // Income Cards
    case 'income_tax_withholding_tracker':
      return (
        <TaxWithholdingTrackerCard
          key="income_tax_withholding_tracker"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    case 'income_streams_diversification':
      return (
        <IncomeDiversificationCard
          key="income_streams_diversification"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          rentalProperties={rentalPropsList}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    case 'income_paycheck_splitter':
      return (
        <PaycheckSplitterCard
          key="income_paycheck_splitter"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          classifications={classifications}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    // ==========================================
    // RENTAL PROPERTY CARDS
    // ==========================================
    case 'rental_stat_cashflow':
      return props.rentalProperty ? (
        <RentalStatCashflowCard
          key="rental_stat_cashflow"
          property={props.rentalProperty}
          upgrades={props.rentalUpgrades || []}
          maintenanceExpenses={props.rentalExpenses || []}
          height={cardHeight}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_stat_equity':
      return props.rentalProperty ? (
        <RentalStatEquityCard
          key="rental_stat_equity"
          property={props.rentalProperty}
          upgrades={props.rentalUpgrades || []}
          maintenanceExpenses={props.rentalExpenses || []}
          height={cardHeight}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_stat_occupancy':
      return props.rentalProperty ? (
        <RentalStatOccupancyCard
          key="rental_stat_occupancy"
          property={props.rentalProperty}
          upgrades={props.rentalUpgrades || []}
          maintenanceExpenses={props.rentalExpenses || []}
          height={cardHeight}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_stat_gross_income':
      return props.rentalProperty ? (
        <RentalStatGrossIncomeCard
          key="rental_stat_gross_income"
          property={props.rentalProperty}
          upgrades={props.rentalUpgrades || []}
          maintenanceExpenses={props.rentalExpenses || []}
          height={cardHeight}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'ov_stat_rental_cashflow':
      return props.rentalProperty ? (
        <RentalStatCashflowCard
          key="ov_stat_rental_cashflow"
          property={props.rentalProperty}
          upgrades={props.rentalUpgrades || []}
          maintenanceExpenses={props.rentalExpenses || []}
          height={cardHeight}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_property_overview':
      return props.rentalProperty ? (
        <RentalPropertyOverviewCard
          key="rental_property_overview"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          upgrades={props.rentalUpgrades || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          isEditMode={props.isEditMode}
          THEME={THEME}
        />
      ) : null;

    case 'rental_cashflow_pnl':
      return props.rentalProperty ? (
        <RentalCashflowPnlCard
          key="rental_cashflow_pnl"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          upgrades={props.rentalUpgrades || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_investment_metrics':
      return props.rentalProperty ? (
        <RentalInvestmentMetricsCard
          key="rental_investment_metrics"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          upgrades={props.rentalUpgrades || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_tenant_leases':
      return props.rentalProperty ? (
        <RentalTenantLeasesCard
          key="rental_tenant_leases"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          upgrades={props.rentalUpgrades || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_maintenance_capex':
      return props.rentalProperty ? (
        <RentalMaintenanceCapexCard
          key="rental_maintenance_capex"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          upgrades={props.rentalUpgrades || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_tax_depreciation':
      return props.rentalProperty ? (
        <RentalTaxDepreciationCard
          key="rental_tax_depreciation"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          upgrades={props.rentalUpgrades || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_upgrades_receipts':
      return props.rentalProperty ? (
        <RentalUpgradesReceiptsCard
          key="rental_upgrades_receipts"
          property={props.rentalProperty}
          upgrades={props.rentalUpgrades || []}
          onAddUpgrade={props.onAddRentalUpgrade || (() => {})}
          onUpdateUpgrade={props.onUpdateRentalUpgrade || (() => {})}
          onDeleteUpgrade={props.onDeleteRentalUpgrade || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_tagged_expenses':
      return (
        <RentalTaggedExpensesCard
          key="rental_tagged_expenses"
          transactions={props.transactions || []}
          accounts={props.accounts || []}
          classifications={props.classifications || {}}
          learnedRules={props.learnedRules || []}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          isMobile={props.isMobile}
          fetchTransactions={props.fetchTransactions}
          fetchAccounts={props.fetchAccounts}
          setActiveTab={props.setActiveTab}
        />
      );

    case 'rental_stat_upgrades_tax':
      return props.rentalProperty ? (
        <RentalStatUpgradesTaxCard
          key="rental_stat_upgrades_tax"
          property={props.rentalProperty}
          upgrades={props.rentalUpgrades || []}
          height={cardHeight}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
        />
      ) : null;

    case 'rental_cashflow_trend':
      return props.rentalProperty ? (
        <RentalCashflowTrendCard
          key="rental_cashflow_trend"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          upgrades={props.rentalUpgrades || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          isEditMode={props.isEditMode}
        />
      ) : null;

    case 'rental_equity_over_time':
      return props.rentalProperty ? (
        <RentalEquityOverTimeCard
          key="rental_equity_over_time"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          upgrades={props.rentalUpgrades || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          isEditMode={props.isEditMode}
        />
      ) : null;

    // ----------------------------------------------------
    // ZAKAT TAB CARDS & OVERVIEW ZAKAT STAT
    // ----------------------------------------------------
    case 'ov_stat_zakat':
    case 'zakat_stat_obligation':
    case 'zakat_stat_net_zakatable':
    case 'zakat_stat_nisab':
    case 'zakat_stat_pacing':
    case 'zakat_calculator_card':
    case 'zakat_distribution_planner':
    case 'zakat_gold_silver_card':
    case 'zakat_history_card':
    case 'zakat_asset_breakdown_chart': {
      const sharedZakatProps = {
        cardHeight,
        cardWidth,
        layoutDensity: props.layoutDensity,
        THEME,
        setActiveTab: props.setActiveTab,
        customTitle: props.customTitles?.[cardId]?.trim() || undefined,
        cashTotal: realLiquidCash,
        investmentsTotal: investTotal,
        retirementTotal: retirementTotal,
        liabilitiesTotal: realBankLiabilities,
        netWorthTotal: realNetWorth,
        accountsList,
        allAccounts: props.allAccounts,
        visibility: props.visibility,
        transactions: props.transactions,
        classifications,
        ownership,
        ownerProfiles: props.ownerProfiles,
        isSimpleFinConnected,
        isMobile,
        isEditMode: props.isEditMode,
      };
      switch (cardId) {
        case 'ov_stat_zakat':
          return <OverviewStatZakatCard key="ov_stat_zakat" {...sharedZakatProps} />;
        case 'zakat_stat_obligation':
          return <ZakatStatObligationCard key="zakat_stat_obligation" {...sharedZakatProps} />;
        case 'zakat_stat_net_zakatable':
          return <ZakatStatNetZakatableCard key="zakat_stat_net_zakatable" {...sharedZakatProps} />;
        case 'zakat_stat_nisab':
          return <ZakatStatNisabCard key="zakat_stat_nisab" {...sharedZakatProps} />;
        case 'zakat_stat_pacing':
          return <ZakatStatPacingCard key="zakat_stat_pacing" {...sharedZakatProps} />;
        case 'zakat_calculator_card':
          return <ZakatCalculatorCard key="zakat_calculator_card" {...sharedZakatProps} />;
        case 'zakat_distribution_planner':
          return <ZakatDistributionPlannerCard key="zakat_distribution_planner" {...sharedZakatProps} />;
        case 'zakat_gold_silver_card':
          return <ZakatGoldSilverCard key="zakat_gold_silver_card" {...sharedZakatProps} />;
        case 'zakat_history_card':
          return <ZakatHistoryCard key="zakat_history_card" {...sharedZakatProps} />;
        case 'zakat_asset_breakdown_chart':
          return <ZakatAssetBreakdownChartCard key="zakat_asset_breakdown_chart" {...sharedZakatProps} />;
      }
      return null;
    }

    // ----------------------------------------------------
    // GOALS & FUTURE FINANCIAL PLANNING CARDS
    // ----------------------------------------------------
    case 'goals_stat_monthly_surplus':
    case 'goals_stat_next_milestone':
    case 'goals_stat_long_term_target':
    case 'goals_milestone_roadmap':
    case 'goals_freedom_target':
    case 'goals_cashflow_projection_chart':
    case 'goals_whatif_levers':
    case 'goals_goal_breakdown':
    case 'goals_income_events_timeline':
    case 'ov_stat_goals_next': {
      if (!props.goalsPlan || !props.goalsSimulation || !props.goalsWhatIf) {
        return null;
      }
      const sharedGoalsProps = {
        cardHeight,
        cardWidth,
        layoutDensity: props.layoutDensity,
        title: props.customTitles?.[cardId] || undefined,
        plan: props.goalsPlan,
        simulation: props.goalsSimulation,
        scenarioComparison: props.goalsScenarioComparison,
        whatIf: props.goalsWhatIf,
        selectedGoalId: props.selectedGoalId,
        onSelectGoalId: props.onSelectGoalId,
        onUpdatePlan: props.onUpdateGoalsPlan || (() => {}),
        onUpdateWhatIf: props.onUpdateGoalsWhatIf || (() => {}),
        onResetWhatIf: props.onResetGoalsWhatIf || (() => {}),
        onOpenAddGoal: props.onOpenAddGoalModal || (() => {}),
        onOpenEditGoal: props.onOpenEditGoalModal || (() => {}),
        onOpenAssumptions: props.onOpenGoalsAssumptionsModal || (() => {}),
        onLoadSamplePlan: props.onLoadSampleGoalsPlan,
        onJumpToGoalsTab: () => props.setActiveTab('goals'),
        isEditMode: props.isEditMode,
      };
      switch (cardId) {
        case 'goals_stat_monthly_surplus':
          return <GoalsMonthlySurplusStatCard key={cardId} {...sharedGoalsProps} />;
        case 'goals_stat_next_milestone':
          return <GoalsNextMilestoneStatCard key={cardId} {...sharedGoalsProps} />;
        case 'goals_stat_long_term_target':
          return <GoalsLongTermTargetStatCard key={cardId} {...sharedGoalsProps} />;
        case 'goals_milestone_roadmap':
          return <GoalsMilestoneRoadmapCard key={cardId} {...sharedGoalsProps} />;
        case 'goals_freedom_target':
          return <GoalsFreedomTargetCard key={cardId} {...sharedGoalsProps} />;
        case 'goals_cashflow_projection_chart':
          return <GoalsProjectionTrajectoryCard key={cardId} {...sharedGoalsProps} />;
        case 'goals_whatif_levers':
          return <GoalsWhatIfLeversCard key={cardId} {...sharedGoalsProps} />;
        case 'goals_goal_breakdown':
          return <GoalsGoalBreakdownCard key={cardId} {...sharedGoalsProps} />;
        case 'goals_income_events_timeline':
          return <GoalsIncomeEventsCard key={cardId} {...sharedGoalsProps} />;
        case 'ov_stat_goals_next':
          return <GoalsOverviewStatCard key={cardId} {...sharedGoalsProps} />;
      }
      return null;
    }

    // ----------------------------------------------------
    // ACCOUNT BALANCE & PERFORMANCE INSPECTOR CARDS (PER TAB)
    // ----------------------------------------------------
    case 'ov_account_balance_history':
    case 'nw_account_balance_history':
    case 'cash_account_balance_history':
    case 'inv_account_balance_history':
    case 'ret_account_balance_history':
    case 'spend_account_balance_history':
    case 'income_account_balance_history':
    case 'rental_account_balance_history':
    case 'goals_account_balance_history':
    case 'zakat_account_balance_history': {
      const prefix = cardId.split('_')[0];
      const tabKey =
        prefix === 'ov' ? 'overview' :
        prefix === 'nw' ? 'networth' :
        prefix === 'inv' ? 'investments' :
        prefix === 'ret' ? 'retirement' :
        prefix === 'spend' ? 'spending' :
        prefix === 'rental' ? 'rentals' : prefix;
      return (
        <AccountHistoryDeepDiveCard
          key={cardId}
          cardId={cardId}
          tabKey={tabKey}
          accountsList={accountsList}
          classifications={classifications}
          ownership={ownership}
          isSimpleFinConnected={isSimpleFinConnected}
          transactions={props.transactions}
          accountSnapshots={props.accountSnapshots}
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          isEditMode={props.isEditMode}
          customTitles={props.customTitles}
          getTitle={getTitle}
        />
      );
    }

    default: {
      // Dynamic Individual Account Cards (e.g. acc_cash_123, acc_inv_456, acc_ret_789, acc_credit_012, acc_debt_345)
      if (cardId.startsWith('acc_')) {
        const parts = cardId.split('_');
        const accId = parts.slice(2).join('_');
        const account = accountsList.find(
          (a: any) => String(a.id) === accId || a.name === accId
        );
        if (account) {
          return (
            <DynamicAccountCard
              key={cardId}
              cardId={cardId}
              account={account}
              cardHeight={cardHeight}
              cardWidth={cardWidth}
              layoutDensity={props.layoutDensity}
              THEME={THEME}
              transactions={props.transactions}
              transactionsByAccount={props.transactionsByAccount}
              setActiveTab={props.setActiveTab}
              customTitles={props.customTitles}
              customIcons={props.customIcons}
              classifications={props.classifications}
            />
          );
        }
      }
      return null;
    }
  }
}
