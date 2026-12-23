import React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Wallet, Banknote, LineChart, PiggyBank, ArrowDownCircle, ArrowUpCircle,
  ExternalLink, ArrowRightLeft, TrendingUp, Briefcase, AlertTriangle, ChevronDown,
  CreditCard, ChevronLeft, ChevronRight, Repeat, Calendar, ShieldCheck, CheckCircle2,
  PieChart as PieIcon, Activity, Sparkles, Clock, DollarSign, Target, HeartPulse,
  Gauge, Percent, Compass, Receipt, Flame, Layers, Award, Scale, Zap, Sliders,
  ShoppingBag, GitFork, ArrowUpRight, Check, X, Tag, Brain, Filter
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Sector, BarChart, Bar, ReferenceLine, CartesianGrid } from 'recharts';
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
} from '../lib/transactionUtils';
import {
  CARD_DESIGN_RULES,
  UNIFIED_BAR_RADIUS_TUPLE,
  getBarSegmentRadiusPx,
  getCardHeaderTitleClass,
  getPieSliceCornerRadiusPx,
  type DynamicTrendTimeframe,
  getDynamicTrendTimeframeOptions,
} from '../cardDesignRules';
import {
  buildFullYearProfile,
  computeTransactionHistoryProfile,
  type HistoryWindowProfile,
} from '../lib/historyWindowUtils';
import { ChartColorPicker, useChartColor } from '../lib/chartColorUtils';
import { useModalBehavior } from '../hooks/useModalBehavior';
import type { LearnedCategoryRule } from './modals/MonthlyExpenseTaggingModal';
const MonthlyExpenseTaggingModal = React.lazy(() =>
  import('./modals/MonthlyExpenseTaggingModal').then(m => ({ default: m.MonthlyExpenseTaggingModal }))
);
import { CardHeight, CardSize, getCardPadding as getGlobalCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, DisplayDensity } from '../layoutConfig';
import { getAccountCategory, getAccountOwnership, getOwnerDisplayName, matchOwnerByPayrollDescription, isAssetAccount, isLiabilityAccount, AccountClassificationMap, AccountOwnershipMap } from '../lib/accountClassification';
import { aggregateAccountSnapshots, makeCurrencyAxisFormatter } from '../lib/chartPlottingUtils';
import { GraphToggleChip, SegmentedPillControl } from './SegmentedPillControl';
import { CardIconBadge, CardMetricStrip, CardSegmentedBar, UNIFIED_CHART_GRID_PROPS, usePieSliceInteraction } from './cards/CardPrimitives';
import { InlineCategoryPillRail, getShortCategoryLabel } from './cards/InlineCategoryPillRail';
import { useChartReplayWave } from '../lib/motionConfig';
import { useScrollEdgeMask } from '../hooks/useScrollEdgeMask';
import { CollapsibleTray, AnimatedReviewedState } from './MotionPrimitives';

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

// Eagerly loaded Overview core cards
import {
  GroupedCreditCardsCard,
  GroupedIncomeCard,
  GroupedInvestmentsCard,
  GroupedRetirementCard,
  GroupedCashCard,
} from './dynamicCards/OverviewGroupedCards';
import { DynamicAccountCard } from './dynamicCards/DynamicAccountCard';
import { AccountHistoryDeepDiveCard } from './dynamicCards/AccountHistoryDeepDiveCard';
import { InflowOutflowSankeyCard } from './dynamicCards/InflowOutflowSankeyCard';
import { WealthStatTelemetryCard } from './dynamicCards/WealthStatTelemetryCard';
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
}

/**
 * Returns uniform padding class based on card height and density to ensure consistent spacing
 * around all 4 borders with zero cutoff.
 */
function getCardPadding(height: CardHeight, density?: DisplayDensity) {
  return getGlobalCardPadding(height, density);
}

type RankedSpendSegment = {
  category: string;
  amount: number;
  color: string;
  pct: number;
};

type SpendStackSegment = {
  key: string;
  amount: number;
  color: string;
};

const MonthlySpendColumnShape: React.FC<{
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: any;
  activeMonth: string | null;
  hoveredTier: string | null;
}> = ({ x = 0, y = 0, width = 0, height = 0, payload, activeMonth, hoveredTier }) => {
  if (!Number.isFinite(height) || height <= 0.25 || !Number.isFinite(width) || width <= 0) {
    return null;
  }
  const monthTotal = Number(payload?.current) || 0;
  if (monthTotal <= 0) return null;

  const { segmentGapPx } = CARD_DESIGN_RULES.barGeometry;
  const { isolateHoveredMonth, expandOtherOnMonthHover, inactiveMonthOpacity } =
    CARD_DESIGN_RULES.spendingTrendChart;

  const rowMonth = String(payload?.month || '');
  const isActiveMonth = Boolean(activeMonth && rowMonth === activeMonth);
  const isDimmedMonth = Boolean(isolateHoveredMonth && activeMonth && !isActiveMonth);

  const segments: SpendStackSegment[] =
    isActiveMonth && expandOtherOnMonthHover
      ? payload?.expandedSegments || payload?.restSegments || []
      : payload?.restSegments || [];

  if (segments.length === 0) return null;

  // Stack bottom-to-top inside Recharts' exact column box [y, y + height]
  let yCursor = y + height;
  const renderedRects = segments.map((seg, idx) => {
    const rawH = Math.max(0, (seg.amount / monthTotal) * height);
    const segBottom = yCursor;
    yCursor -= rawH;
    if (rawH <= 0.25) return null;

    const hasBelow = idx > 0;
    const hasAbove = idx < segments.length - 1;
    const insetTop = hasAbove ? segmentGapPx / 2 : 0;
    const insetBottom = hasBelow ? segmentGapPx / 2 : 0;
    const maxUsableInset = Math.max(0, rawH - 2.5);
    const totalInset = insetTop + insetBottom;
    const scale = totalInset > maxUsableInset && totalInset > 0 ? maxUsableInset / totalInset : 1;

    const drawY = segBottom - rawH + insetTop * scale;
    const drawH = Math.max(2.5, rawH - totalInset * scale);
    const rx = getBarSegmentRadiusPx(width, drawH);

    const isTierDimmed = !isActiveMonth && hoveredTier !== null && seg.key !== hoveredTier;
    const fillOpacity = isTierDimmed ? 0.28 : isActiveMonth ? 1 : 0.96;

    return (
      <rect
        key={`${rowMonth}_${seg.key}_${idx}`}
        x={x}
        y={drawY}
        width={width}
        height={drawH}
        rx={rx}
        ry={rx}
        fill={seg.color}
        fillOpacity={fillOpacity}
        stroke={isActiveMonth ? 'var(--pf-bar-active-stroke)' : 'none'}
        strokeWidth={isActiveMonth ? 1 : 0}
        style={{ transition: 'fill-opacity 150ms ease, stroke-opacity 150ms ease' }}
      />
    );
  });

  return (
    <g
      className={isActiveMonth ? 'pf-spend-bar-active' : undefined}
      opacity={isDimmedMonth ? inactiveMonthOpacity : 1}
      style={{ transition: 'opacity 160ms var(--pf-ease-expressive), filter 160ms ease', cursor: 'pointer' }}
    >
      {renderedRects}
    </g>
  );
};

const SpotlightSpendBarShape: React.FC<{
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: any;
  spotlightCategory: string;
  spotlightColor: string;
  activeMonth: string | null;
}> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  payload,
  spotlightCategory,
  spotlightColor,
  activeMonth,
}) => {
  if (!Number.isFinite(height) || height <= 0.25 || !Number.isFinite(width) || width <= 0) {
    return null;
  }
  const { ghostBarFill, isolateHoveredMonth, inactiveMonthOpacity } =
    CARD_DESIGN_RULES.spendingTrendChart;
  const monthTotal = Number(payload?.current) || 0;
  if (monthTotal <= 0) return null;

  const rowMonth = String(payload?.month || '');
  const isActiveMonth = Boolean(activeMonth && rowMonth === activeMonth);
  const isDimmedMonth = Boolean(isolateHoveredMonth && activeMonth && !isActiveMonth);

  const catTotals: Record<string, number> = payload?.categoryMap || {};
  const spotAmount =
    spotlightCategory === 'Other'
      ? Number(payload?.monthOtherAmount) || 0
      : Number(catTotals[spotlightCategory]) || 0;

  const rxGhost = getBarSegmentRadiusPx(width, height);
  const ratio = Math.min(1, Math.max(0, spotAmount / monthTotal));
  const spotH = spotAmount > 0.01 ? Math.max(4, Math.min(height, height * ratio)) : 0;
  const spotY = y + height - spotH;
  const rxSpot = getBarSegmentRadiusPx(width, spotH);

  return (
    <g
      className={isActiveMonth ? 'pf-spend-bar-active' : undefined}
      opacity={isDimmedMonth ? inactiveMonthOpacity : 1}
      style={{ transition: 'opacity 160ms var(--pf-ease-expressive), filter 160ms ease', cursor: 'pointer' }}
    >
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={rxGhost}
        ry={rxGhost}
        fill={ghostBarFill}
      />
      {spotH > 0 && (
        <rect
          x={x}
          y={spotY}
          width={width}
          height={spotH}
          rx={rxSpot}
          ry={rxSpot}
          fill={spotlightColor}
          fillOpacity={isActiveMonth ? 1 : 0.96}
          stroke={isActiveMonth ? 'var(--pf-bar-active-stroke)' : 'none'}
          strokeWidth={isActiveMonth ? 1 : 0}
          style={{ transition: 'height 180ms ease, y 180ms ease' }}
        />
      )}
    </g>
  );
};

const SpendTrendOverlaysCard: React.FC<{
  props: CardRenderProps;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  padding: string;
  THEME: any;
  getTitle: (id: string, fallback: string) => string;
}> = ({ props, cardHeight, padding, THEME, getTitle }) => {
  const [showAverageLine, setShowAverageLine] = React.useState<boolean>(true);
  const [spotlightCategory, setSpotlightCategory] = React.useState<string | null>(null);
  const [hoveredTier, setHoveredTier] = React.useState<string | null>(null);
  const [hoveredMonth, setHoveredMonth] = React.useState<string | null>(null);
  const [pinnedMonth, setPinnedMonth] = React.useState<string | null>(null);
  const spendChartWave = useChartReplayWave(props.spendingTimeframe);

  const isH1 = cardHeight === 1;
  const showLegend = cardHeight >= 3;

  const {
    stackedData,
    primaryLegendItems,
    extraLegendItems,
    categoryColorMap,
    categoryTotals,
  } = React.useMemo(() => {
    const {
      topCategoryCount,
      excludedTopCategories,
      obligationCategories,
      otherSegmentFill,
    } = CARD_DESIGN_RULES.spendingTrendChart;
    const excludedSet = new Set<string>(excludedTopCategories);
    const obligationSet = new Set<string>(obligationCategories);
    const totalsByCat: Record<string, number> = {};

    // Pass 1: Normalize per-month category maps (excluding non-discretionary obligations) and aggregate totals
    const normalizedMonths = (props.filteredSpendingMonthlyData || []).map((d: any) => {
      const rawCatMap: Record<string, number> = d.categories || {};
      const hasCategoryBreakdown = Object.keys(rawCatMap).length > 0;
      const entries = Object.entries(rawCatMap)
        .filter(([cat, amt]) => Number(amt) > 0.01 && !obligationSet.has(cat))
        .sort((a, b) => Number(b[1]) - Number(a[1]) || a[0].localeCompare(b[0]));

      // Fallback only when mock/legacy data provides scalar `current` without any category map
      const effectiveEntries: Array<[string, number]> =
        hasCategoryBreakdown
          ? entries.map(([cat, amt]) => [cat, Number(amt)])
          : Number(d.current) > 0.01
            ? [['Other', Number(d.current)]]
            : [];

      const categoryMap: Record<string, number> = {};
      const monthTotal = effectiveEntries.reduce((sum, [, amt]) => sum + amt, 0);
      const rankedCategories: RankedSpendSegment[] = effectiveEntries.map(([cat, amt], idx) => {
        categoryMap[cat] = amt;
        totalsByCat[cat] = (totalsByCat[cat] || 0) + amt;
        return {
          category: cat,
          amount: amt,
          color: getCategoryPieColor(cat, idx),
          pct: monthTotal > 0 ? (amt / monthTotal) * 100 : 0,
        };
      });

      return {
        raw: d,
        monthTotal: hasCategoryBreakdown ? monthTotal : (monthTotal > 0 ? monthTotal : Number(d.current) || 0),
        categoryMap,
        rankedCategories,
      };
    });

    const colorMap: Record<string, string> = { Other: otherSegmentFill };
    Object.keys(totalsByCat).forEach((cat, idx) => {
      colorMap[cat] = getCategoryPieColor(cat, idx);
    });

    // Pass 2: Build per-month Top 3 (+ neutral Other) at rest AND full expanded stack on hover
    const appearedInAnyTop3 = new Set<string>();
    let totalOtherAcrossPeriod = 0;

    const rows = normalizedMonths.map(({ raw, monthTotal, categoryMap, rankedCategories }) => {
      const eligibleRanked = rankedCategories.filter((seg) => !excludedSet.has(seg.category));
      const monthTopSegments = eligibleRanked.slice(0, topCategoryCount);
      const monthTopNames = monthTopSegments.map((seg) => seg.category);
      const monthTopSet = new Set(monthTopNames);
      monthTopNames.forEach((cat) => appearedInAnyTop3.add(cat));

      const monthOtherSegments = rankedCategories.filter((seg) => !monthTopSet.has(seg.category));
      const monthOtherAmount = monthOtherSegments.reduce((sum, seg) => sum + seg.amount, 0);
      totalOtherAcrossPeriod += monthOtherAmount;

      const restSegments: SpendStackSegment[] = [
        ...monthTopSegments.map((seg) => ({
          key: seg.category,
          amount: seg.amount,
          color: colorMap[seg.category] || seg.color,
        })),
        ...(monthOtherAmount > 0.01
          ? [{ key: 'Other', amount: monthOtherAmount, color: otherSegmentFill }]
          : []),
      ];

      const expandedSegments: SpendStackSegment[] = rankedCategories.map((seg) => ({
        key: seg.category,
        amount: seg.amount,
        color: seg.category === 'Other' ? otherSegmentFill : (colorMap[seg.category] || seg.color),
      }));

      return {
        ...raw,
        current: monthTotal,
        categoryMap,
        rankedCategories,
        monthTopNames,
        monthOtherAmount,
        restSegments,
        expandedSegments,
      };
    });

    const primaryCats = Array.from(appearedInAnyTop3)
      .sort((a, b) => (totalsByCat[b] || 0) - (totalsByCat[a] || 0) || a.localeCompare(b));

    const primaryLegend = [
      ...primaryCats.map((category) => ({
        category,
        total: totalsByCat[category] || 0,
        color: colorMap[category],
        isPrimary: true,
      })),
      ...(totalOtherAcrossPeriod > 0.01
        ? [
            {
              category: 'Other',
              total: totalOtherAcrossPeriod,
              color: otherSegmentFill,
              isPrimary: true,
            },
          ]
        : []),
    ];

    const extraLegend = Object.entries(totalsByCat)
      .filter(([cat]) => !appearedInAnyTop3.has(cat) && cat !== 'Other')
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([category, total]) => ({
        category,
        total,
        color: colorMap[category],
        isPrimary: false,
      }));

    return {
      stackedData: rows,
      primaryLegendItems: primaryLegend,
      extraLegendItems: extraLegend,
      categoryColorMap: colorMap,
      categoryTotals: { ...totalsByCat, Other: totalOtherAcrossPeriod },
    };
  }, [props.filteredSpendingMonthlyData]);

  // Clear spotlight & pinned month when timeframe shifts and item disappears
  React.useEffect(() => {
    if (spotlightCategory) {
      const stillExists =
        primaryLegendItems.some((item) => item.category === spotlightCategory) ||
        extraLegendItems.some((item) => item.category === spotlightCategory);
      if (!stillExists) {
        setSpotlightCategory(null);
      }
    }
    if (pinnedMonth && !stackedData.some((row: any) => String(row.month) === pinnedMonth)) {
      setPinnedMonth(null);
    }
  }, [spotlightCategory, primaryLegendItems, extraLegendItems, pinnedMonth, stackedData]);

  const activeMonth = hoveredMonth ?? pinnedMonth;
  const activeMonthRow = React.useMemo(
    () => (activeMonth ? stackedData.find((row: any) => String(row.month) === activeMonth) || null : null),
    [activeMonth, stackedData]
  );
  const activeMonthCategorySet = React.useMemo(() => {
    if (!activeMonthRow) return null;
    const set = new Set<string>(Object.keys(activeMonthRow.categoryMap || {}));
    return set;
  }, [activeMonthRow]);

  const firstActiveSpendIdx = React.useMemo(
    () => stackedData.findIndex((row: any) => Number(row.current) > 0.01),
    [stackedData]
  );
  const monthCount = Math.max(
    1,
    firstActiveSpendIdx >= 0 ? stackedData.length - firstActiveSpendIdx : stackedData.length
  );
  const spendTfOptions = React.useMemo(
    () =>
      getDynamicTrendTimeframeOptions(
        props.spendingHistoryProfile ?? buildFullYearProfile(false)
      ),
    [props.spendingHistoryProfile]
  );
  const coreTotalInWindow = React.useMemo(
    () => stackedData.reduce((sum: number, row: any) => sum + (Number(row.current) || 0), 0),
    [stackedData]
  );
  const coreAvgMonthlySpend = coreTotalInWindow / monthCount;
  const coreCurrentMonthSpend =
    stackedData.length > 0 ? Number(stackedData[stackedData.length - 1]?.current) || 0 : 0;

  const spotlightTotal = spotlightCategory ? categoryTotals[spotlightCategory] || 0 : 0;
  const spotlightAvg = spotlightCategory ? spotlightTotal / monthCount : coreAvgMonthlySpend;
  const spotlightColor = spotlightCategory
    ? categoryColorMap[spotlightCategory] || CARD_DESIGN_RULES.spendingTrendChart.averageLineStroke
    : CARD_DESIGN_RULES.spendingTrendChart.averageLineStroke;
  const activeReferenceAvg = spotlightCategory ? spotlightAvg : coreAvgMonthlySpend;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className={clsx('flex flex-col gap-1 shrink-0 min-w-0', isH1 ? 'mb-1' : 'mb-1.5')}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <TrendingUp className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>{getTitle('spend_trend_overlays', 'Monthly Spending Trend')}</h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
            {/* Average Line Toggle Chip (locked to same height & rose primary graph tone) */}
            {!isH1 && (
              <GraphToggleChip
                pressed={showAverageLine}
                onClick={() => setShowAverageLine(!showAverageLine)}
                tone="rose"
                icon={<TrendingUp className="w-3 h-3" />}
                title="Toggle monthly spending average line"
              >
                <span className="hidden @card-std:inline">Average</span>
              </GraphToggleChip>
            )}

            <div className={clsx(isH1 && "hidden @card-std:block", "shrink-0")}>
              <SegmentedPillControl
                options={spendTfOptions}
                value={props.spendingTimeframe}
                onChange={props.setSpendingTimeframe}
                tone="rose"
                ariaLabel="Spending timeframe"
              />
            </div>
          </div>
        </div>

        {!isH1 && (
          spotlightCategory ? (
            <div
              data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
              className={clsx(
                "flex items-baseline justify-start flex-wrap tabular-nums min-w-0",
                CARD_DESIGN_RULES.areaChart.deltaGapClass
              )}
            >
              <CurrencyDisplay
                value={Math.round(spotlightTotal)}
                showCents={false}
                instant
                className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
              />
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[var(--pf-ink-sec)] min-w-0 truncate leading-none">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: spotlightColor }}
                />
                <span className="truncate">
                  {getShortCategoryLabel(spotlightCategory)} · ${Math.round(spotlightAvg).toLocaleString()}/mo
                </span>
              </span>
              <button
                type="button"
                onClick={() => setSpotlightCategory(null)}
                className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] underline underline-offset-2 cursor-pointer shrink-0 leading-none"
              >
                Reset
              </button>
            </div>
          ) : activeMonthRow ? (
            <div
              data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
              className={clsx(
                "flex items-baseline justify-start flex-wrap tabular-nums min-w-0",
                CARD_DESIGN_RULES.areaChart.deltaGapClass
              )}
            >
              <CurrencyDisplay
                value={Math.round(Number(activeMonthRow.current) || 0)}
                showCents={false}
                instant
                className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
              />
              <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-sec)] truncate leading-none">
                {activeMonthRow.month} · {(activeMonthRow.rankedCategories || []).length}{' '}
                {(activeMonthRow.rankedCategories || []).length === 1 ? 'cat' : 'cats'}
                {(activeMonthRow.rankedCategories || []).length > CARD_DESIGN_RULES.spendingTrendChart.topCategoryCount && (
                  <span className="text-[var(--pf-pos-ink)]">
                    {' · +'}{(activeMonthRow.rankedCategories || []).length - CARD_DESIGN_RULES.spendingTrendChart.topCategoryCount} expanded
                  </span>
                )}
              </span>
            </div>
          ) : (
            <div
              data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
              className={clsx(
                "flex items-baseline justify-start flex-wrap tabular-nums min-w-0",
                CARD_DESIGN_RULES.areaChart.deltaGapClass
              )}
            >
              <span className="inline-flex items-baseline min-w-0 shrink-0">
                <CurrencyDisplay
                  value={Math.round(coreAvgMonthlySpend)}
                  showCents={false}
                  animate
                  className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none")}
                />
                <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-0.5 leading-none">/mo</span>
              </span>
              <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-muted)] truncate leading-none">
                avg spend<span className="hidden @card-std:inline"> · excl. taxes &amp; giving</span>
              </span>
            </div>
          )
        )}
      </div>

      {isH1 ? (
        <CardMetricStrip
          className="my-auto"
          columns={3}
          compact
          items={[
            {
              label: 'Current',
              value: `$${Math.round(coreCurrentMonthSpend).toLocaleString()}`,
              valueClassName: 'text-[var(--pf-ink)]',
            },
            {
              label: 'Mo Avg',
              value: `$${Math.round(coreAvgMonthlySpend).toLocaleString()}`,
              valueClassName: 'text-[var(--pf-ink)]',
            },
            {
              label: 'YoY',
              value: `${props.totalYoYDiff.pct}%`,
              valueClassName: 'text-[var(--pf-pos-ink)]',
            },
          ]}
        />
      ) : (
        <>
          <div data-chart-wave={spendChartWave} className="w-full h-[185px] md:h-auto md:flex-1 md:min-h-[72px] relative z-30 min-w-0">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart
                data={stackedData}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                onMouseMove={(state: any) => {
                  const lbl = state?.activeLabel;
                  const next = lbl != null && lbl !== '' ? String(lbl) : null;
                  setHoveredMonth((prev) => (prev === next ? prev : next));
                }}
                onMouseLeave={() => setHoveredMonth(null)}
                onClick={(state: any) => {
                  const lbl = state?.activeLabel;
                  if (lbl != null && lbl !== '') {
                    const m = String(lbl);
                    setPinnedMonth((prev) => (prev === m ? null : m));
                  }
                }}
              >
                <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
                <XAxis
                  dataKey="month"
                  stroke="var(--pf-border)"
                  tick={{ fill: 'var(--pf-ink-muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis
                  width={46}
                  tickCount={4}
                  domain={[
                    0,
                    (dataMax: number) => {
                      const safeMax = Math.max(
                        Number.isFinite(dataMax) ? dataMax : 0,
                        Number.isFinite(coreAvgMonthlySpend) ? coreAvgMonthlySpend : 0
                      );
                      return Math.max(100, Math.ceil((safeMax * 1.2) / 100) * 100);
                    },
                  ]}
                  stroke="var(--pf-border)"
                  tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }}
                  tickFormatter={makeCurrencyAxisFormatter(stackedData.map((d: any) => Number(d.current) || 0))}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={false}
                  position={{ y: 2 }}
                  wrapperStyle={{ zIndex: 40, pointerEvents: 'none' }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0]?.payload;
                    const ranked: RankedSpendSegment[] = row?.rankedCategories || [];
                    const total = Number(row?.current) || 0;
                    if (total <= 0 || ranked.length === 0) return null;

                    const monthTopSet = new Set<string>(row?.monthTopNames || []);

                    if (spotlightCategory) {
                      const displaySegments =
                        spotlightCategory === 'Other'
                          ? ranked.filter((seg) => !monthTopSet.has(seg.category))
                          : ranked.filter((seg) => seg.category === spotlightCategory);
                      const headerAmount = displaySegments.reduce((sum, seg) => sum + seg.amount, 0);
                      const useTwoColSpot = displaySegments.length > 4;

                      return (
                        <div
                          className={clsx(
                            'bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-xl px-2.5 py-2 shadow-xl text-xs',
                            useTwoColSpot ? 'min-w-[260px] max-w-[330px]' : 'min-w-[175px] max-w-[240px]'
                          )}
                        >
                          <div className="flex items-center justify-between gap-3 pb-1 mb-1 border-b border-[var(--pf-border)]">
                            <span className="font-semibold text-[var(--pf-ink)] truncate">
                              {label} · {getShortCategoryLabel(spotlightCategory)}
                            </span>
                            <span className="font-semibold tabular-nums text-[var(--pf-ink)] shrink-0">
                              ${Math.round(headerAmount).toLocaleString()}
                            </span>
                          </div>
                          {displaySegments.length > 0 ? (
                            <div className={useTwoColSpot ? 'grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]' : 'space-y-1'}>
                              {displaySegments.map((seg) => (
                                <div key={seg.category} className="flex items-center justify-between gap-2 min-w-0">
                                  <span className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: seg.color }}
                                    />
                                    <span className="text-[var(--pf-ink-sec)] truncate">
                                      {getShortCategoryLabel(seg.category)}
                                    </span>
                                  </span>
                                  <span className="tabular-nums font-medium text-[var(--pf-ink)] shrink-0">
                                    ${Math.round(seg.amount).toLocaleString()}
                                    {!useTwoColSpot && (
                                      <span className="text-[10px] text-[var(--pf-ink-muted)]">
                                        {' '}({Math.round(seg.pct)}%)
                                      </span>
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[11px] text-[var(--pf-ink-muted)]">
                              No {getShortCategoryLabel(spotlightCategory)} spend
                            </div>
                          )}
                        </div>
                      );
                    }

                    const topSegments = ranked.filter((seg) => monthTopSet.has(seg.category));
                    const expandedOtherSegments = ranked.filter((seg) => !monthTopSet.has(seg.category));
                    const useTwoColOther = expandedOtherSegments.length > 4;

                    return (
                      <div
                        className={clsx(
                          'bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-xl px-2.5 py-2 shadow-xl text-xs',
                          useTwoColOther ? 'min-w-[265px] max-w-[335px]' : 'min-w-[185px] max-w-[248px]'
                        )}
                      >
                        <div className="flex items-center justify-between gap-3 pb-1 mb-1 border-b border-[var(--pf-border)]">
                          <span className="font-semibold text-[var(--pf-ink)] truncate">
                            {label} Breakdown
                          </span>
                          <span className="font-semibold tabular-nums text-[var(--pf-ink)] shrink-0">
                            ${Math.round(total).toLocaleString()}
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {topSegments.map((seg) => (
                            <div key={seg.category} className="flex items-center justify-between gap-2.5">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: seg.color }}
                                />
                                <span className="text-[var(--pf-ink)] truncate">
                                  {getShortCategoryLabel(seg.category)}
                                </span>
                              </span>
                              <span className="tabular-nums font-medium text-[var(--pf-ink)] shrink-0">
                                ${Math.round(seg.amount).toLocaleString()}{' '}
                                <span className="text-[10px] text-[var(--pf-ink-muted)]">
                                  ({Math.round(seg.pct)}%)
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                        {expandedOtherSegments.length > 0 && (
                          <div className="mt-1.5 pt-1 border-t border-[var(--pf-border)] space-y-1">
                            <div className="text-[10px] uppercase tracking-wider text-[var(--pf-ink-muted)] font-medium">
                              Other Categories ({expandedOtherSegments.length})
                            </div>
                            <div className={useTwoColOther ? 'grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]' : 'space-y-0.5 text-[11px]'}>
                              {expandedOtherSegments.map((seg) => (
                                <div key={seg.category} className="flex items-center justify-between gap-1.5 min-w-0">
                                  <span className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: seg.color }}
                                    />
                                    <span className="text-[var(--pf-ink-sec)] truncate">
                                      {getShortCategoryLabel(seg.category)}
                                    </span>
                                  </span>
                                  <span className="tabular-nums text-[var(--pf-ink-sec)] shrink-0">
                                    ${Math.round(seg.amount).toLocaleString()}
                                    {!useTwoColOther && (
                                      <span className="text-[10px] text-[var(--pf-ink-muted)]">
                                        {' '}({Math.round(seg.pct)}%)
                                      </span>
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  }}
                />

                {spotlightCategory ? (
                  <Bar
                    key="spend_spotlight"
                    dataKey="current"
                    isAnimationActive={false}
                    shape={(shapeProps: any) => (
                      <SpotlightSpendBarShape
                        {...shapeProps}
                        spotlightCategory={spotlightCategory}
                        spotlightColor={spotlightColor}
                        activeMonth={activeMonth}
                      />
                    )}
                  />
                ) : (
                  <Bar
                    key="spend_monthly_stack"
                    dataKey="current"
                    isAnimationActive={false}
                    shape={(shapeProps: any) => (
                      <MonthlySpendColumnShape
                        {...shapeProps}
                        activeMonth={activeMonth}
                        hoveredTier={hoveredTier}
                      />
                    )}
                  />
                )}

                {showAverageLine && activeReferenceAvg > 0 && (
                  <ReferenceLine
                    y={activeReferenceAvg}
                    stroke={spotlightColor}
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    strokeOpacity={activeMonth ? 0.35 : 0.82}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>

          {showLegend && (primaryLegendItems.length > 0 || extraLegendItems.length > 0) && (
            <div className="mt-1.5 pt-1.5 border-t border-[var(--pf-border)] flex items-center gap-1 overflow-x-auto overflow-y-hidden no-scrollbar pf-scroll-fade-r pr-5 max-w-full shrink-0">
              {primaryLegendItems.map((item) => {
                const isActive = spotlightCategory === item.category;
                const isMonthFiltered =
                  !spotlightCategory &&
                  activeMonthCategorySet !== null &&
                  (item.category === 'Other'
                    ? (activeMonthRow?.monthOtherAmount || 0) <= 0.01
                    : !activeMonthCategorySet.has(item.category));
                const isDimmed = (spotlightCategory !== null && !isActive) || isMonthFiltered;
                return (
                  <button
                    key={item.category}
                    type="button"
                    aria-pressed={isActive}
                    onMouseEnter={() => {
                      if (!spotlightCategory) setHoveredTier(item.category);
                    }}
                    onMouseLeave={() => setHoveredTier(null)}
                    onClick={() => {
                      setHoveredTier(null);
                      setPinnedMonth(null);
                      setSpotlightCategory((curr) => (curr === item.category ? null : item.category));
                    }}
                    className={clsx(
                      'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 border transition-all cursor-pointer',
                      isActive
                        ? 'bg-[var(--pf-surface-alt)] border-[var(--pf-border-strong)] text-[var(--pf-ink)]'
                        : 'border-transparent text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]',
                      isDimmed && 'opacity-35'
                    )}
                    title={`Click to spotlight ${item.category} ($${Math.round(item.total).toLocaleString()} total)`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{getShortCategoryLabel(item.category)}</span>
                  </button>
                );
              })}

              {extraLegendItems.length > 0 && (
                <span
                  className="h-3.5 w-px mx-1 bg-[var(--pf-border-strong)] shrink-0"
                  aria-hidden="true"
                />
              )}

              {extraLegendItems.map((item) => {
                const isActive = spotlightCategory === item.category;
                const isMonthFiltered =
                  !spotlightCategory &&
                  activeMonthCategorySet !== null &&
                  !activeMonthCategorySet.has(item.category);
                const isDimmed = (spotlightCategory !== null && !isActive) || isMonthFiltered;
                return (
                  <button
                    key={item.category}
                    type="button"
                    aria-pressed={isActive}
                    onMouseEnter={() => {
                      if (!spotlightCategory) setHoveredTier(item.category);
                    }}
                    onMouseLeave={() => setHoveredTier(null)}
                    onClick={() => {
                      setHoveredTier(null);
                      setPinnedMonth(null);
                      setSpotlightCategory((curr) => (curr === item.category ? null : item.category));
                    }}
                    className={clsx(
                      'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 border transition-all cursor-pointer',
                      isActive
                        ? 'bg-[var(--pf-surface-alt)] border-[var(--pf-border-strong)] text-[var(--pf-ink)]'
                        : 'border-transparent text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]',
                      isDimmed && 'opacity-35'
                    )}
                    title={`Click to spotlight ${item.category} ($${Math.round(item.total).toLocaleString()} total)`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{getShortCategoryLabel(item.category)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};

const SpendRecentExpensesCard: React.FC<{
  props: CardRenderProps;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  padding: string;
}> = ({ props, cardHeight, padding }) => {
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const cardRootRef = React.useRef<HTMLDivElement | null>(null);
  const listScrollRef = React.useRef<HTMLDivElement | null>(null);
  const feedbackTimerRef = React.useRef<number | null>(null);
  const flashTimerRef = React.useRef<number | null>(null);

  const [selectedMonthIdx, setSelectedMonthIdx] = React.useState<number | null>(null);
  const [editingTxId, setEditingTxId] = React.useState<string | null>(null);
  const [, setIsGridExpandedAll] = React.useState(false);
  const [filterNeedsReview, setFilterNeedsReview] = React.useState(false);
  const [updatingTxId, setUpdatingTxId] = React.useState<string | null>(null);
  const [justTaggedTxId, setJustTaggedTxId] = React.useState<string | null>(null);
  const [optimisticCategories, setOptimisticCategories] = React.useState<Record<string, AppCategory>>({});
  const [tagFeedback, setTagFeedback] = React.useState<{
    txId: string;
    merchantLabel: string;
    previousCategory: AppCategory;
    newCategory: AppCategory;
    updatedMatchingCount: number;
    isUndo?: boolean;
  } | null>(null);
  const [isBulkTaggingOpen, setIsBulkTaggingOpen] = React.useState(false);
  const [bulkTaggingInitialMode, setBulkTaggingInitialMode] = React.useState<'table' | 'rapid'>('table');

  const [fallbackLearnedRules] = React.useState<LearnedCategoryRule[]>(() => {
    if (props.learnedRules !== undefined) return [];
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const cached = localStorage.getItem('finance_learned_category_rules');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            return parsed.filter((r): r is LearnedCategoryRule => Boolean(r && typeof r === 'object' && typeof (r as any).keyword === 'string'));
          }
        }
      } catch {}
    }
    return [];
  });
  const learnedRules = props.learnedRules ?? fallbackLearnedRules;

  // Cleanup timers on unmount
  React.useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Collapse active inline pill-rail when clicking outside the card
  React.useEffect(() => {
    if (!editingTxId) return;
    const handleOutsidePointerDown = (e: MouseEvent) => {
      if (cardRootRef.current && !cardRootRef.current.contains(e.target as Node)) {
        setEditingTxId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsidePointerDown);
    return () => document.removeEventListener('mousedown', handleOutsidePointerDown);
  }, [editingTxId]);

  // User requirement: For the transactions card, only include zelle / venmo transfers and credit card expenses.
  // Not transfers to buy stocks or dividends (that should go under income tab), nor internal transfers / credit card bill payoffs / self-Zelles.
  const eligibleTransactions = React.useMemo(() => {
    const sanitized = deduplicateAndSanitizeTransactions(
      props.transactions || [],
      props.accounts,
      props.classifications
    );
    const internalTransferIds = identifyInternalTransfersAndDuplicates(
      sanitized,
      props.accounts,
      props.classifications
    );
    return sanitized.filter((tx: any) => {
      const txId = tx.id || tx.transaction_id;
      if (tx._isInternalTransfer || (txId && internalTransferIds.has(String(txId)))) return false;
      return isEligibleSpendTransaction(tx, props.accounts, props.classifications, {}, sanitized);
    });
  }, [props.transactions, props.accounts, props.classifications]);

  const monthsList = React.useMemo(() => {
    const dates = new Set<string>();
    eligibleTransactions.forEach((t: any) => {
      if (t.date) {
        dates.add(t.date.slice(0, 7));
      }
    });
    if (dates.size === 0) {
      dates.add(getLocalYearMonth());
    }
    return Array.from(dates).sort((a, b) => a.localeCompare(b)); // Ascending (older first, newer last)
  }, [eligibleTransactions]);

  const effectiveMonthIdx =
    selectedMonthIdx === null || selectedMonthIdx < 0 || selectedMonthIdx >= monthsList.length
      ? monthsList.length - 1
      : selectedMonthIdx;

  const activeEditingRowRef = React.useRef<HTMLElement | null>(null);
  const [monthSlideDir, setMonthSlideDir] = React.useState<-1 | 0 | 1>(0);
  const [monthSlideSeq, setMonthSlideSeq] = React.useState<number>(0);

  React.useEffect(() => {
    if (monthSlideDir === 0) return;
    const t = window.setTimeout(() => setMonthSlideDir(0), 230);
    return () => window.clearTimeout(t);
  }, [monthSlideDir, monthSlideSeq]);

  const handlePrevMonth = () => {
    setEditingTxId(null);
    setMonthSlideDir(-1);
    setMonthSlideSeq((s) => s + 1);
    setSelectedMonthIdx((prev) => {
      const current = prev === null || prev < 0 || prev >= monthsList.length ? monthsList.length - 1 : prev;
      return Math.max(0, current - 1);
    });
  };

  const handleNextMonth = () => {
    setEditingTxId(null);
    setMonthSlideDir(1);
    setMonthSlideSeq((s) => s + 1);
    setSelectedMonthIdx((prev) => {
      const current = prev === null || prev < 0 || prev >= monthsList.length ? monthsList.length - 1 : prev;
      return Math.min(monthsList.length - 1, current + 1);
    });
  };

  const currentMonthStr = monthsList[effectiveMonthIdx] || getLocalYearMonth();

  // Reset vertical scroll position to top when switching months or toggling Needs Review filter
  React.useEffect(() => {
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
    }
  }, [currentMonthStr, filterNeedsReview]);

  const monthlyTransactions = React.useMemo(() => {
    const rawTxs = eligibleTransactions.filter((t: any) => t.date && t.date.startsWith(currentMonthStr));

    // Exclude BOTH legs of any matching opposite-sign transfer pairs between accounts
    const toExclude = new Set<string>();
    for (let i = 0; i < rawTxs.length; i++) {
      const tx1 = rawTxs[i];
      if (toExclude.has(tx1.id)) continue;

      const isTx1Transfer = isTransferTransaction(tx1, props.accounts, props.classifications) || tx1.category === 'Transfers';
      if (!isTx1Transfer) continue;

      for (let j = i + 1; j < rawTxs.length; j++) {
        const tx2 = rawTxs[j];
        if (toExclude.has(tx2.id)) continue;

        const isTx2Transfer = isTransferTransaction(tx2, props.accounts, props.classifications) || tx2.category === 'Transfers';
        if (!isTx2Transfer) continue;

        const sameAmount = Math.abs(Math.abs(Number(tx1.amount)) - Math.abs(Number(tx2.amount))) < 0.005;
        const oppositeSigns = Number(tx1.amount) * Number(tx2.amount) < 0;

        if (sameAmount && oppositeSigns) {
          toExclude.add(tx1.id);
          toExclude.add(tx2.id);
          break;
        }
      }
    }

    return rawTxs
      .filter((t) => !toExclude.has(t.id))
      .map((t) => ({
        ...t,
        category: optimisticCategories[t.id] ?? resolveTransactionCategory(t, learnedRules),
      }))
      .filter((t) => normalizeCategory(t.category) !== 'Rental Property Expenses')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [eligibleTransactions, currentMonthStr, props.accounts, props.classifications, learnedRules, optimisticCategories]);

  const isRowNeedsReview = React.useCallback(
    (t: any): boolean => {
      const optimistic = optimisticCategories[t.id];
      if (optimistic) {
        return optimistic === 'Needs Review';
      }
      return (
        isUnsureTransaction(t, learnedRules, monthlyTransactions) ||
        normalizeCategory(t.category) === 'Needs Review'
      );
    },
    [optimisticCategories, learnedRules, monthlyTransactions]
  );

  const unsureTransactions = React.useMemo(
    () => monthlyTransactions.filter((t) => isRowNeedsReview(t)),
    [monthlyTransactions, isRowNeedsReview]
  );

  const unsureCount = unsureTransactions.length;

  // Auto-exit review filter once all unsure expenses in this month are resolved
  React.useEffect(() => {
    if (filterNeedsReview && unsureCount === 0) {
      setFilterNeedsReview(false);
    }
  }, [filterNeedsReview, unsureCount]);

  const activeTransactions = filterNeedsReview ? unsureTransactions : monthlyTransactions;

  // M10: Dynamic top/bottom scroll-edge fade vignette on monthly transaction list
  useScrollEdgeMask(listScrollRef, [currentMonthStr, monthSlideSeq, filterNeedsReview, activeTransactions.length, isH1]);

  const formatMonthNameOnly = (yearMonthStr: string) => {
    if (!yearMonthStr) return '';
    const [year, month] = yearMonthStr.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long' });
  };

  const scheduleFeedbackClear = () => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setTagFeedback(null);
      feedbackTimerRef.current = null;
    }, CARD_DESIGN_RULES.transactionTagging.inlineUndoDurationMs);
  };

  const handleInlineCategorySelect = async (
    tx: any,
    newCategory: AppCategory,
    options?: { isUndo?: boolean }
  ) => {
    const txId = String(tx.id);
    const previousCategory = normalizeCategory(tx.category);
    const isUndo = Boolean(options?.isUndo);

    setEditingTxId(null);

    if (!isUndo && previousCategory === newCategory) {
      return;
    }

    const cleanedMerchant = cleanTransactionName(tx.description || tx.name || 'Expense');
    const merchantLabel = cleanedMerchant.split(' - ')[0] || cleanedMerchant;

    // 1. Instant optimistic UI update + subtle confirmation flash
    setOptimisticCategories((prev) => ({ ...prev, [txId]: newCategory }));
    setJustTaggedTxId(txId);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setJustTaggedTxId((curr) => (curr === txId ? null : curr));
      flashTimerRef.current = null;
    }, 900);

    setTagFeedback({
      txId,
      merchantLabel,
      previousCategory,
      newCategory,
      updatedMatchingCount: 1,
      isUndo,
    });
    scheduleFeedbackClear();

    // Persist localStorage override immediately so cached lookups & Rentals tab stay in sync
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const overrides = JSON.parse(localStorage.getItem('finance_transaction_category_overrides') || '{}');
        if (isUndo && newCategory === 'Needs Review') {
          delete overrides[txId];
        } else {
          overrides[txId] = newCategory;
        }
        localStorage.setItem('finance_transaction_category_overrides', JSON.stringify(overrides));
      } catch {}
      window.dispatchEvent(new CustomEvent('category-rules-updated'));
    }

    setUpdatingTxId(txId);
    try {
      const res = await fetch(`/api/transactions/${encodeURIComponent(txId)}/category`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: newCategory, isUndo }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const updatedMatchingCount = Number(data?.updatedMatchingCount) || 1;

        setTagFeedback((prev) =>
          prev && prev.txId === txId
            ? { ...prev, updatedMatchingCount }
            : prev
        );
        scheduleFeedbackClear();

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('category-rules-updated'));
        }
        if ((props as any).fetchTransactions) {
          await (props as any).fetchTransactions();
        }
        if ((props as any).fetchAccounts) {
          await (props as any).fetchAccounts();
        }
        setOptimisticCategories((prev) => {
          if (!(txId in prev)) return prev;
          const next = { ...prev };
          delete next[txId];
          return next;
        });
      } else {
        // Roll back optimistic override on server failure
        setOptimisticCategories((prev) => {
          const next = { ...prev };
          delete next[txId];
          return next;
        });
        setTagFeedback(null);
      }
    } catch (e) {
      console.error(e);
      setOptimisticCategories((prev) => {
        const next = { ...prev };
        delete next[txId];
        return next;
      });
      setTagFeedback(null);
    } finally {
      setUpdatingTxId((curr) => (curr === txId ? null : curr));
    }
  };

  const handleUndoLastTag = async () => {
    if (!tagFeedback) return;
    const { txId, previousCategory } = tagFeedback;
    const targetTx = monthlyTransactions.find((t) => String(t.id) === txId) || {
      id: txId,
      description: tagFeedback.merchantLabel,
      category: tagFeedback.newCategory,
    };
    await handleInlineCategorySelect(targetTx, previousCategory, { isUndo: true });
  };

  const headerTitle = `${formatMonthNameOnly(currentMonthStr)} Transactions`;
  const visibleTransactions = isH1 ? activeTransactions.slice(0, 1) : activeTransactions;

  const revealRowInScroll = (rowEl: HTMLElement | null) => {
    if (!rowEl || isH1) return;
    window.requestAnimationFrame(() => {
      rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  };

  return (
    <div
      ref={cardRootRef}
      className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', padding)}
    >
      {/* Header */}
      <div
        className={clsx(
          'flex items-center justify-between gap-2 shrink-0 min-w-0',
          isH1
            ? 'mb-1'
            : isH2
              ? 'mb-1 border-b border-[var(--pf-border)] pb-1.5'
              : 'mb-2 border-b border-[var(--pf-border)] pb-2'
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Receipt className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={CARD_DESIGN_RULES.header.titleClassDefault}>
              {headerTitle}
            </h2>
            {!isH1 && (
              tagFeedback ? (
                <div
                  className="flex items-center gap-1.5 mt-0.5 text-[11px] @card-std:text-xs text-[var(--pf-pos-ink)] font-medium min-w-0"
                  role="status"
                  aria-live="polite"
                >
                  <Check className="w-3 h-3 shrink-0" />
                  <span className="truncate min-w-0">
                    {tagFeedback.isUndo
                      ? `Reverted ${tagFeedback.merchantLabel} → ${getShortCategoryLabel(tagFeedback.newCategory)}`
                      : tagFeedback.newCategory === 'Rental Property Expenses'
                        ? `Moved ${tagFeedback.merchantLabel} → Rentals${tagFeedback.updatedMatchingCount > 1 ? ` (+${tagFeedback.updatedMatchingCount - 1})` : ''}`
                        : `Rule learned: ${tagFeedback.merchantLabel} → ${getShortCategoryLabel(tagFeedback.newCategory)}${tagFeedback.updatedMatchingCount > 1 ? ` (+${tagFeedback.updatedMatchingCount - 1})` : ''}`}
                  </span>
                  {!tagFeedback.isUndo && tagFeedback.newCategory === 'Rental Property Expenses' && props.setActiveTab && (
                    <button
                      type="button"
                      onClick={() => props.setActiveTab('rentals')}
                      className="underline font-semibold shrink-0 hover:opacity-80 cursor-pointer"
                    >
                      View Rentals
                    </button>
                  )}
                  {!tagFeedback.isUndo && (
                    <button
                      type="button"
                      onClick={handleUndoLastTag}
                      className="underline font-semibold shrink-0 hover:opacity-80 cursor-pointer"
                    >
                      Undo
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-[11px] @card-std:text-xs text-[var(--pf-ink-muted)] mt-0.5 tabular-nums truncate">
                  {monthlyTransactions.length} items <span aria-hidden="true">·</span> {currentMonthStr}
                  {filterNeedsReview && (
                    <span className="text-[var(--pf-ochre-ink)] font-medium"> · Needs Review</span>
                  )}
                </p>
              )
            )}
          </div>
        </div>

        {/* Inline Review Filter, Analysis Link & Month Selector */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 select-none">
          {/* Zero-popup inline Needs Review toggle pill */}
          {unsureCount > 0 && (
            <button
              type="button"
              aria-pressed={filterNeedsReview}
              aria-label={
                filterNeedsReview
                  ? 'Show all monthly transactions'
                  : `Filter ${unsureCount} transactions needing review inline`
              }
              onClick={() => {
                setFilterNeedsReview((prev) => !prev);
                setEditingTxId(null);
                setIsGridExpandedAll(false);
              }}
              className={clsx(
                'inline-flex items-center gap-1 px-2.5 py-1 md:px-2 md:py-0.5 rounded-full text-xs md:text-[11px] font-semibold tabular-nums border transition-colors shrink-0 cursor-pointer',
                filterNeedsReview
                  ? 'bg-[var(--pf-ochre)] text-[#16181A] border-[var(--pf-ochre)]'
                  : 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border-[var(--pf-ochre)]/30 hover:border-[var(--pf-ochre)]/60'
              )}
              title={filterNeedsReview ? 'Show all expenses' : `Review ${unsureCount} uncertain expenses inline`}
            >
              <span className="hidden @card-wide:inline">Review</span>
              <span>{unsureCount}</span>
            </button>
          )}

          {/* Analysis Button opening full analytics/bulk workbench */}
          <button
            type="button"
            aria-label="Open full expense analysis and rules"
            onClick={() => {
              setBulkTaggingInitialMode('table');
              setIsBulkTaggingOpen(true);
            }}
            className="group pf-interactive-row pf-pressable text-xs text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center gap-1 min-h-[28px] min-w-[28px] sm:min-h-0 sm:min-w-0 px-1 sm:px-0 rounded-lg shrink-0 cursor-pointer"
            title="Open full expense analysis & bulk tagging"
          >
            <span className="hidden @card-wide:inline">Analysis</span>
            <span className="pf-nudge-diag">
              <ExternalLink className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
            </span>
          </button>

          {/* Month Selector Buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={effectiveMonthIdx <= 0}
              aria-label="Previous month"
              className="pf-pressable p-1 min-h-[30px] min-w-[30px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={effectiveMonthIdx >= monthsList.length - 1}
              aria-label="Next month"
              className="pf-pressable p-1 min-h-[30px] min-w-[30px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Monthly Transaction List with Inline Wrapping Tag Grid (zero popups, zero pagination arrows) */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col justify-between min-w-0">
        {activeTransactions.length === 0 ? (
          filterNeedsReview ? (
            <AnimatedReviewedState
              title="All transactions reviewed"
              subtitle="Nothing left to categorize for this month."
              compact={isH1}
              className="my-auto"
            />
          ) : (
            <div className={clsx('pf-content-fade text-center text-xs text-[var(--pf-ink-muted)] my-auto', isH1 ? 'py-1' : 'py-6')}>
              No transactions found for this month.
            </div>
          )
        ) : (
          <>
            <div
              key={`${currentMonthStr}_${monthSlideSeq}`}
              ref={listScrollRef}
              data-allow-vertical-scroll={!isH1 ? 'true' : undefined}
              className={clsx(
                'divide-y divide-[var(--pf-border)] min-w-0',
                monthSlideSeq > 0 && (monthSlideDir > 0 ? 'pf-slide-next' : monthSlideDir < 0 ? 'pf-slide-prev' : ''),
                isH1
                  ? 'overflow-hidden'
                  : clsx(
                      'flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain card-scroll-container pf-scroll-fade-y pr-1',
                      isH2
                        ? 'max-h-[240px] md:max-h-none'
                        : isH3
                          ? 'max-h-[340px] md:max-h-none'
                          : 'max-h-[460px] md:max-h-none'
                    )
              )}
            >
              {visibleTransactions.map((tx: any, idx: number) => {
                const txId = String(tx.id || idx);
                const isPositive = Number(tx.amount) > 0;
                const cat = normalizeCategory(tx.category);
                const needsRev = isRowNeedsReview(tx);
                const displayCat: AppCategory = needsRev ? 'Needs Review' : cat;
                const catStyle = getCategoryStyle(displayCat);
                const taxInfo = isTaxDeductibleCategory(cat);
                const isEditing = editingTxId === txId;
                const isFlashing = justTaggedTxId === txId;
                const isUpdating = updatingTxId === txId;
                const merchantName = cleanTransactionName(tx.description || tx.name);

                return (
                  <div
                    key={txId}
                    onClick={(e) => {
                      const rowEl = e.currentTarget;
                      activeEditingRowRef.current = rowEl;
                      setIsGridExpandedAll(false);
                      setEditingTxId((curr) => {
                        const next = curr === txId ? null : txId;
                        if (next) revealRowInScroll(rowEl);
                        return next;
                      });
                    }}
                    className={clsx(
                      'px-1.5 rounded-lg transition-colors cursor-pointer group min-w-0',
                      isH1 ? 'py-1' : isH2 ? 'py-2 md:py-1' : 'py-2.5 md:py-1.5',
                      isEditing
                        ? 'bg-[var(--pf-surface-alt)]/70'
                        : 'hover:bg-[var(--pf-active-bg)]/55',
                      isFlashing && 'pf-row-just-tagged'
                    )}
                  >
                    {/* Top Row: Merchant + Amount (never shifts when inline grid opens) */}
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="font-medium text-[15px] md:text-sm text-[var(--pf-ink)] truncate block leading-snug md:leading-tight">
                          {merchantName}
                        </span>
                        {!isH1 && taxInfo.isTaxDeductible && !needsRev && (
                          <span className="hidden @card-std:inline px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] border border-[var(--pf-border)] shrink-0">
                            {taxInfo.schedule}
                          </span>
                        )}
                      </div>

                      <span
                        className={clsx(
                          'tabular-nums font-semibold text-[15px] md:text-sm shrink-0 whitespace-nowrap',
                          isPositive ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]'
                        )}
                      >
                        {isPositive ? '+' : '-'}$
                        {Math.abs(Number(tx.amount)).toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>

                    {/* Sub-line: Morphs in-place into InlineCategoryPillRail wrapping grid (M7 smooth height expand) */}
                    {!isEditing && (
                      <div className="flex items-center justify-between md:justify-start gap-2 md:gap-1.5 mt-1 md:mt-0.5 min-w-0 overflow-hidden">
                        <span className="text-xs md:text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate min-w-0">
                          {tx.date}
                          {tx.accountName ? ` · ${tx.accountName}` : ''}
                        </span>
                        <button
                          type="button"
                          aria-expanded={false}
                          aria-label={`Change category for ${merchantName}, currently ${displayCat}`}
                          title="Click to re-tag inline"
                          onClick={(e) => {
                            e.stopPropagation();
                            const rowEl = e.currentTarget.closest('[data-allow-vertical-scroll="true"] > div') as HTMLElement | null;
                            activeEditingRowRef.current = rowEl;
                            setIsGridExpandedAll(false);
                            setEditingTxId(txId);
                            revealRowInScroll(rowEl);
                          }}
                          className={clsx(
                            'inline-flex items-center gap-1.5 md:gap-1 min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium md:min-h-0 md:px-1.5 md:py-0.5 md:rounded md:text-[10px] border shrink-0 whitespace-nowrap transition-all cursor-pointer hover:border-[var(--pf-border-strong)] hover:brightness-110 active:scale-[0.97]',
                            catStyle.bg,
                            catStyle.text,
                            catStyle.border
                          )}
                        >
                          <span
                            className="w-2 h-2 md:w-1.5 md:h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: catStyle.dot }}
                          />
                          <span>{getShortCategoryLabel(displayCat)}</span>
                        </button>
                      </div>
                    )}
                    <CollapsibleTray
                      isOpen={isEditing}
                      onOpenComplete={() => revealRowInScroll(activeEditingRowRef.current)}
                    >
                      <InlineCategoryPillRail
                        tx={tx}
                        currentCategory={displayCat}
                        compact={isH1 || isH2}
                        disabled={isUpdating}
                        onShowAllChange={setIsGridExpandedAll}
                        onSelect={(selectedCategory) => {
                          setIsGridExpandedAll(false);
                          handleInlineCategorySelect(tx, selectedCategory);
                        }}
                        onCancel={() => {
                          setIsGridExpandedAll(false);
                          setEditingTxId(null);
                        }}
                      />
                    </CollapsibleTray>
                  </div>
                );
              })}
            </div>

            {!isH1 && (
              <div className="mt-1 pt-1 border-t border-[var(--pf-border)] w-full flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 tabular-nums min-w-0">
                <span className="truncate min-w-0">
                  {activeTransactions.length}{' '}
                  {filterNeedsReview
                    ? 'to review'
                    : activeTransactions.length === 1
                      ? 'expense'
                      : 'expenses'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBulkTaggingInitialMode('table');
                    setIsBulkTaggingOpen(true);
                  }}
                  className="group pf-interactive-row text-[var(--pf-pos-ink)] hover:opacity-85 font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition-opacity"
                >
                  <span>View All</span>
                  <span className="pf-nudge-diag">
                    <ExternalLink className="w-3 h-3" />
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Full Monthly Expense Analysis & Bulk Workbench (opened via Analysis / View All) */}
      {isBulkTaggingOpen && (
        <React.Suspense fallback={null}>
          <MonthlyExpenseTaggingModal
            isOpen={isBulkTaggingOpen}
            onClose={() => setIsBulkTaggingOpen(false)}
            transactions={props.transactions || []}
            accounts={props.accounts || []}
            classifications={props.classifications || {}}
            initialMonth={currentMonthStr}
            initialMode={bulkTaggingInitialMode}
            fetchTransactions={(props as any).fetchTransactions}
            fetchAccounts={(props as any).fetchAccounts}
          />
        </React.Suspense>
      )}
    </div>
  );
};

const SpendCategoryBreakdownCardComponent: React.FC<{
  props: CardRenderProps;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  padding: string;
  THEME: any;
}> = ({ props, cardHeight, cardWidth, padding, THEME }) => {
  const [isCategoryFilterOpen, setIsCategoryFilterOpen] = React.useState(false);
  const closeCategoryFilter = React.useCallback(() => setIsCategoryFilterOpen(false), []);
  const categoryFilterRef = useModalBehavior(isCategoryFilterOpen, closeCategoryFilter);
  const spendPieContainerRef = React.useRef<HTMLDivElement | null>(null);
  const {
    activeId: hoveredCategory,
    markTouch,
    handleEnter,
    handleLeave,
    handleClick,
  } = usePieSliceInteraction(spendPieContainerRef);
  const [isMobileExpanded, setIsMobileExpanded] = React.useState(false);
  const allAvailableCategories = React.useMemo(() => {
    return APP_CATEGORIES.filter((c) => c !== 'Transfers' && c !== 'Rental Property Expenses' && c !== 'Investment');
  }, []);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;
  const isWide = cardWidth === 'large';
  const isMedium = cardWidth === 'medium';
  const isSmall = cardWidth === 'small';
  const isMobile = Boolean(props.isMobile ?? (typeof window !== 'undefined' ? window.innerWidth < 768 : false));
  const hoveredItem = hoveredCategory
    ? props.spendingData.find((d) => d.name === hoveredCategory)
    : null;
  const hoveredIndex = hoveredItem ? props.spendingData.indexOf(hoveredItem) : -1;
  const hoveredColor = hoveredItem ? getCategoryPieColor(hoveredItem.name, hoveredIndex) : '#10B981';
  const renderPieSlice = (popPx: number) => (sectorProps: any) => {
    const isSliceActive = Boolean(hoveredCategory && sectorProps?.name === hoveredCategory);
    const isDimmed = Boolean(hoveredCategory && !isSliceActive);
    const baseOuter = Number(sectorProps?.outerRadius) || 0;
    const baseInner = Number(sectorProps?.innerRadius) || 0;
    const cx = Number(sectorProps?.cx) || 0;
    const cy = Number(sectorProps?.cy) || 0;
    const scaleFactor = popPx <= 3 ? 1.04 : 1.05;
    const sliceRadius = getPieSliceCornerRadiusPx(
      baseInner,
      baseOuter,
      Number(sectorProps?.startAngle) || 0,
      Number(sectorProps?.endAngle) || 0
    );
    return (
      <Sector
        cx={sectorProps.cx}
        cy={sectorProps.cy}
        innerRadius={baseInner}
        outerRadius={baseOuter}
        startAngle={sectorProps.startAngle}
        endAngle={sectorProps.endAngle}
        fill={sectorProps.fill}
        opacity={isDimmed ? 0.35 : 1}
        cornerRadius={sliceRadius}
        stroke={isSliceActive ? 'rgba(255,255,255,0.72)' : 'none'}
        strokeWidth={isSliceActive ? 1.5 : 0}
        className="pf-donut-slice"
        style={{
          transformOrigin: `${cx}px ${cy}px`,
          transform: isSliceActive ? `scale(${scaleFactor})` : 'scale(1)',
          cursor: 'pointer',
        }}
      />
    );
  };
  const effectivePadding = padding;
      return (
        <div
          ref={spendPieContainerRef}
          onTouchStartCapture={markTouch}
          key="ov_spending_category"
          className={clsx("w-full h-full flex flex-col select-text min-w-0", effectivePadding)}
        >
          {/* Header */}
          <div className={clsx("flex items-start justify-between gap-x-2 gap-y-1 shrink-0 min-w-0", isH1 ? "mb-1" : "mb-2")}>
            <div className="min-w-0 flex-1">
              <div className="h-5 sm:h-6 flex items-center gap-1.5 sm:gap-2 min-w-0">
                <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                  <PieIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
                </div>
                <h2 className={clsx(CARD_DESIGN_RULES.header.titleClassDefault, 'min-w-0')}>
                  {props.currentMonthName} Spending by Category
                </h2>
                {props.isEditMode && (
                  <div className="relative inline-block text-left">
                    <button
                      onClick={() => setIsCategoryFilterOpen(!isCategoryFilterOpen)}
                      className={clsx(
                        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-medium border transition-all cursor-pointer",
                        isCategoryFilterOpen
                          ? "bg-[var(--pf-accent-bg)] border-[var(--pf-tone-blue-border)] text-[var(--pf-accent-ink)]"
                          : "bg-[var(--pf-surface-alt)]/60 hover:bg-[var(--pf-surface-alt)] border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
                      )}
                      title="Select categories to display on the chart"
                    >
                      <Filter className="w-3 h-3 text-[var(--pf-accent-ink)]" />
                      <span>
                        Categories ({allAvailableCategories.length - (props.spendingHiddenCategories?.length || 0)}/{allAvailableCategories.length})
                      </span>
                      <ChevronDown className="w-3 h-3 opacity-60" />
                    </button>

                    {isCategoryFilterOpen && typeof document !== 'undefined' && createPortal(
                      <div
                        ref={categoryFilterRef}
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
                        onClick={() => setIsCategoryFilterOpen(false)}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Filter Chart Categories"
                      >
                        <div
                          className="w-full max-w-xs bg-[#18181B] border border-[#27272A] rounded-2xl shadow-2xl p-4 flex flex-col gap-2 select-none"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-between border-b border-[#27272A] pb-2">
                            <div className="flex items-center gap-1.5">
                              <Filter className="w-3.5 h-3.5 text-blue-400" />
                              <span className="text-xs font-semibold text-white">Filter Chart Categories</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  (props.spendingHiddenCategories || []).forEach((c) => props.onToggleSpendingCategory?.(c));
                                }}
                                className="text-[10px] text-blue-400 hover:underline cursor-pointer"
                              >
                                Show All
                              </button>
                              <span className="text-[10px] text-zinc-600">·</span>
                              <button
                                onClick={() => {
                                  allAvailableCategories.forEach((c) => {
                                    if (!props.spendingHiddenCategories?.includes(c)) {
                                      props.onToggleSpendingCategory?.(c);
                                    }
                                  });
                                }}
                                className="text-[10px] text-blue-400 hover:underline cursor-pointer"
                              >
                                Hide All
                              </button>
                              <button
                                onClick={() => setIsCategoryFilterOpen(false)}
                                aria-label="Close category filter"
                                className="text-zinc-400 hover:text-white ml-1"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p className="text-[10px] text-zinc-400 px-0.5">
                            Toggle categories to include or exclude them from the pie chart (e.g. uncheck Taxes to hide anomalies).
                          </p>

                          <div className="max-h-60 overflow-y-auto space-y-1 pr-1 mt-1 card-scroll-container">
                            {allAvailableCategories.map((catName) => {
                              const isShown = !(props.spendingHiddenCategories || []).includes(catName);
                              const catStyle = getCategoryStyle(catName);
                              return (
                                <label
                                  key={catName}
                                  className={clsx(
                                    "flex items-center justify-between p-1.5 rounded-lg border transition-all cursor-pointer text-xs",
                                    isShown
                                      ? "bg-[#27272A]/50 border-[#3F3F46]/50 text-white hover:bg-[#27272A]"
                                      : "bg-[#18181B] border-[#27272A]/40 text-zinc-500 opacity-60 hover:opacity-80"
                                  )}
                                >
                                  <div className="flex items-center gap-2 min-w-0 pr-2">
                                    <input
                                      type="checkbox"
                                      checked={isShown}
                                      onChange={() => props.onToggleSpendingCategory?.(catName)}
                                      className="rounded border-[#3F3F46] bg-[#18181B] text-emerald-500 focus:ring-emerald-500/20 cursor-pointer w-3.5 h-3.5"
                                    />
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ backgroundColor: catStyle?.dot || "#71717A" }}
                                    />
                                    <span className="font-medium truncate">
                                      {getCategoryEmoji(catName)} {catName}
                                    </span>
                                  </div>
                                  <span className={clsx("text-[10px] tabular-nums shrink-0 px-1.5 py-0.5 rounded", isShown ? "bg-emerald-500/10 text-emerald-400" : "bg-zinc-800 text-zinc-500")}>
                                    {isShown ? "Shown" : "Hidden"}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}
                  </div>
                )}
              </div>
              <p className="text-[11px] @card-std:text-xs mt-1 tabular-nums text-[var(--pf-ink-muted)]">
                Total Spend:{' '}
                <span className="font-semibold text-[var(--pf-ink)]">
                  ${props.totalSpending.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => props.setActiveTab("spending")}
              className="group pf-interactive-row pf-pressable text-xs text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] flex items-center gap-1 shrink-0 cursor-pointer pt-0.5"
            >
              <span className="hidden @card-std:inline">Analysis</span>
              <span className="pf-nudge-diag">
                <ExternalLink className="w-3 h-3" />
              </span>
            </button>
          </div>

          {/* Dynamic Content based on Height & Width and Mobile vs Desktop */}
          {props.spendingData.length === 0 ? (
            isH1 ? (
              <div className="flex-1 min-h-0 flex items-center justify-center text-center px-2 py-1 rounded-lg bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-muted)] truncate">
                <span className="truncate">No categorized spending</span>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center p-3 rounded-xl bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] my-auto text-xs text-[var(--pf-ink-muted)] space-y-1">
                <span className="text-[var(--pf-ink)] font-medium">No Categorized Spending</span>
                <span className="text-[11px] text-[var(--pf-ink-muted)] max-w-xs">
                  No expense transactions recorded for this period. Use the Monthly Expense Tagging Center to review and tag expenses.
                </span>
              </div>
            )
          ) : isMobile ? (
            /* MOBILE VIEW: Theme-aware compact H1 bar or Unified Interactive Donut + Hairline Legend (H2–H4) */
            isH1 ? (
              <div className="flex flex-col justify-between w-full flex-1 min-h-0 my-auto gap-1.5 min-w-0">
                <div className="grid grid-cols-2 gap-1.5 w-full overflow-hidden min-w-0">
                  {props.spendingData.slice(0, 2).map((entry, idx) => {
                    const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                    return (
                      <div key={entry.name} className="flex flex-col justify-center bg-[var(--pf-surface-alt)]/60 px-2 py-1 rounded-md border border-[var(--pf-border)] text-xs min-w-0 overflow-hidden">
                        <div className="flex items-center gap-1.5 min-w-0 w-full">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: getCategoryPieColor(entry.name, idx) }}
                          />
                          <span className="text-[var(--pf-ink-sec)] text-[10.5px] truncate font-medium">{entry.name}</span>
                        </div>
                        <div className="flex items-center gap-1 mt-0.5 min-w-0">
                          <span className="font-semibold text-[var(--pf-ink)] text-[11px] whitespace-nowrap tabular-nums truncate">${Math.round(entry.value).toLocaleString()}</span>
                          <span className="text-[10px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">({pct.toFixed(0)}%)</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <CardSegmentedBar
                  items={props.spendingData.map((entry, idx) => {
                    const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                    return {
                      id: entry.name,
                      pct,
                      color: getCategoryPieColor(entry.name, idx),
                      title: `${entry.name}: $${entry.value} (${pct.toFixed(0)}%)`,
                      ariaLabel: `${entry.name}: $${entry.value.toLocaleString()} (${pct.toFixed(0)}%)`,
                    };
                  })}
                  size="micro"
                  hoveredId={hoveredCategory}
                  onSelect={(name) => handleClick(name)}
                  ariaLabel="Monthly spending by category"
                />
              </div>
            ) : (() => {
              const defaultVisibleCount = isH2 ? 4 : isH4 ? 6 : 5;
              const primaryCategories = props.spendingData.slice(0, defaultVisibleCount);
              const overflowCategories = props.spendingData.slice(defaultVisibleCount);
              const hiddenCount = overflowCategories.length;
              const hoveredPct = hoveredItem && props.totalSpending > 0
                ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(1)
                : null;
              const renderMobileCategoryRow = (entry: { name: string; value: number }, idx: number) => {
                const color = getCategoryPieColor(entry.name, idx);
                const pctVal = props.totalSpending > 0 ? Math.round((entry.value / props.totalSpending) * 100) : 0;
                const isActive = hoveredCategory === entry.name;
                const isDimmed = hoveredCategory !== null && !isActive;
                return (
                  <button
                    key={entry.name}
                    type="button"
                    aria-pressed={isActive}
                    onMouseEnter={() => handleEnter(entry.name)}
                    onMouseLeave={handleLeave}
                    onClick={() => handleClick(entry.name)}
                    className={clsx(
                      'w-full flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-md text-left transition-colors cursor-pointer min-w-0',
                      isActive ? 'bg-[var(--pf-active-bg)]' : 'hover:bg-[var(--pf-surface-alt)]/50',
                      isDimmed && 'opacity-45'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{entry.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs tabular-nums shrink-0">
                      <span className="font-semibold text-[var(--pf-ink)]">
                        ${Math.round(entry.value).toLocaleString()}
                      </span>
                      <span className="text-[11px] text-[var(--pf-ink-muted)] w-8 text-right">
                        {pctVal}%
                      </span>
                    </span>
                  </button>
                );
              };

              return (
                <div className="flex flex-col w-full gap-2.5 pt-0.5 min-w-0">
                  {/* Interactive Donut Ring with Center KPI Readout */}
                  <div className={clsx('w-full relative flex items-center justify-center shrink-0', isH2 ? 'h-[156px]' : 'h-[178px]')}>
                    <div className="absolute inset-0">
                      <ResponsiveContainer width="100%" height="100%" debounce={60}>
                        <PieChart accessibilityLayer={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
                          <Pie
                            data={props.spendingData}
                            cx="50%"
                            cy="50%"
                            innerRadius="66%"
                            outerRadius="86%"
                            paddingAngle={props.spendingData.length > 1 ? 2.5 : 0}
                            dataKey="value"
                            nameKey="name"
                            stroke="none"
                            rootTabIndex={-1}
                            isAnimationActive={false}
                            shape={renderPieSlice(4)}
                            onMouseEnter={(data: any) => handleEnter(data?.name || null)}
                            onMouseLeave={handleLeave}
                            onClick={(data: any) => {
                              const name = data?.name;
                              if (name) handleClick(String(name));
                            }}
                          >
                            {props.spendingData.map((entry, idx) => (
                              <Cell
                                key={`mob-spend-cell-${entry.name}`}
                                fill={getCategoryPieColor(entry.name, idx)}
                              />
                            ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div
                      className={clsx(
                        'pointer-events-none flex flex-col items-center justify-center text-center px-1',
                        isH2 ? 'max-w-[84px]' : 'max-w-[96px]'
                      )}
                    >
                      <span
                        className="pf-donut-center-label font-semibold uppercase truncate max-w-full"
                        style={{ color: hoveredItem ? hoveredColor : 'var(--pf-ink-muted)' }}
                      >
                        {hoveredItem ? hoveredItem.name : 'Total Spend'}
                      </span>
                      <span className="pf-donut-center-value font-bold text-[var(--pf-ink)] tabular-nums mt-0.5 truncate max-w-full">
                        ${Math.round(hoveredItem ? hoveredItem.value : props.totalSpending).toLocaleString()}
                      </span>
                      <span className="pf-donut-center-sub text-[var(--pf-ink-sec)] tabular-nums mt-0.5 truncate max-w-full">
                        {hoveredPct ? `${hoveredPct}% of spend` : `${props.spendingData.length} categories`}
                      </span>
                    </div>
                  </div>

                  {/* Clean Theme-Aware Hairline Legend */}
                  <div className="w-full border-t border-[var(--pf-border)] pt-1.5">
                    <div className="divide-y divide-[var(--pf-border)]">
                      {primaryCategories.map((entry, idx) => renderMobileCategoryRow(entry, idx))}
                    </div>
                    {hiddenCount > 0 && (
                      <CollapsibleTray isOpen={isMobileExpanded}>
                        <div className="divide-y divide-[var(--pf-border)] border-t border-[var(--pf-border)]">
                          {overflowCategories.map((entry, idx) => renderMobileCategoryRow(entry, defaultVisibleCount + idx))}
                        </div>
                      </CollapsibleTray>
                    )}
                  </div>

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      aria-expanded={isMobileExpanded}
                      onClick={() => setIsMobileExpanded((prev) => !prev)}
                      className="pf-pressable w-full py-1 text-[11px] font-medium text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                    >
                      <span>
                        {isMobileExpanded
                          ? 'Show fewer categories'
                          : `+${hiddenCount} more ${hiddenCount === 1 ? 'category' : 'categories'}`}
                      </span>
                      <ChevronDown
                        className={clsx(
                          'w-3 h-3 transition-transform duration-150',
                          isMobileExpanded && 'rotate-180'
                        )}
                      />
                    </button>
                  )}
                </div>
              );
            })()
          ) : (
            /* NON-MOBILE VIEW: Categories on LEFT (Single Column) + Classic Recharts Donut Pie on RIGHT */
            isH1 ? (
              <div className="flex flex-row items-center justify-between gap-2 w-full flex-1 min-h-0 my-auto min-w-0">
                <div className="flex-1 flex flex-col gap-1 min-w-0 overflow-hidden">
                  {props.spendingData.slice(0, 2).map((entry, idx) => {
                    const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                    const isHovered = hoveredCategory === entry.name;
                    return (
                      <div
                        key={entry.name}
                        onMouseEnter={() => handleEnter(entry.name)}
                        onMouseLeave={handleLeave}
                        onClick={() => handleClick(entry.name)}
                        className={clsx(
                          "flex items-center justify-between px-1.5 py-0.5 rounded-md border text-[11px] min-w-0 gap-1.5 cursor-pointer transition-colors",
                          isHovered ? "bg-white/[0.08] border-white/20" : "bg-[#18181B] border-[#27272A]"
                        )}
                      >
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: getCategoryPieColor(entry.name, idx) }}
                          />
                          <span className="text-[#A1A1AA] text-[10.5px] truncate font-medium">{entry.name}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-semibold text-[#F4F4F5] text-[10.5px] whitespace-nowrap tabular-nums">${Math.round(entry.value).toLocaleString()}</span>
                          <span className="hidden @card-std:inline text-[10px] text-[#71717A] tabular-nums">({pct.toFixed(0)}%)</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="w-[54px] @card-std:w-1/3 h-[48px] relative flex items-center justify-center shrink-0">
                  <ResponsiveContainer width="100%" height="100%" debounce={60}>
                    <PieChart accessibilityLayer={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
                      <Pie
                        data={props.spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius="50%"
                        outerRadius="76%"
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                        stroke="none"
                        rootTabIndex={-1}
                        isAnimationActive={false}
                        shape={renderPieSlice(3)}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) handleEnter(String(data.name));
                        }}
                        onMouseLeave={handleLeave}
                        onClick={(data: any) => {
                          if (data && data.name != null) handleClick(String(data.name));
                        }}
                      >
                        {props.spendingData.map((entry, index) => (
                          <Cell
                            key={`cell-h1-${index}`}
                            fill={getCategoryPieColor(entry.name, index)}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                    <span
                      className="text-[9px] font-bold leading-none tabular-nums"
                      style={{ color: hoveredItem ? hoveredColor : '#F4F4F5' }}
                    >
                      ${Math.round(hoveredItem ? hoveredItem.value : props.totalSpending).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            ) : isH2 ? (
              <div className="w-full flex-1 min-h-0 flex flex-row items-center justify-between gap-3 py-1">
                {/* Categories on the Left Side - Clean list with hairline dividers */}
                <div className="w-1/2 h-full flex flex-col justify-center overflow-hidden pr-1.5">
                  <div className="divide-y divide-white/[0.06] w-full">
                    {props.spendingData.slice(0, 4).map((entry, idx) => {
                      const color = getCategoryPieColor(entry.name, idx);
                      const percentage = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0';
                      const isHovered = hoveredCategory === entry.name;
                      return (
                        <div
                          key={entry.name}
                          onMouseEnter={() => handleEnter(entry.name)}
                          onMouseLeave={handleLeave}
                          onClick={() => handleClick(entry.name)}
                          className={clsx(
                            "flex items-center justify-between py-2 px-2 rounded-lg transition-colors cursor-pointer text-xs min-w-0 gap-2",
                            isHovered ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <span className="font-medium text-[#F4F4F5] text-xs leading-tight truncate">{entry.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                            <span className="font-semibold text-xs text-[#F4F4F5] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                            <span className="text-[11px] text-[#A1A1AA] w-10 text-right">{percentage}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Pie graph on the Right Side */}
                <div className="w-1/2 h-full min-h-[110px] relative flex items-center justify-center shrink-0">
                  <ResponsiveContainer width="100%" height="100%" debounce={60}>
                    <PieChart accessibilityLayer={false} margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
                      <Pie
                        data={props.spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius="58%"
                        outerRadius="78%"
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                        stroke="none"
                        rootTabIndex={-1}
                        isAnimationActive={false}
                        shape={renderPieSlice(5)}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) handleEnter(String(data.name));
                        }}
                        onMouseLeave={handleLeave}
                        onClick={(data: any) => {
                          if (data && data.name != null) handleClick(String(data.name));
                        }}
                      >
                        {props.spendingData.map((entry, index) => (
                          <Cell
                            key={`cell-h2-${index}`}
                            fill={getCategoryPieColor(entry.name, index)}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  {/* Center text inside Donut (single always-mounted CurrencyDisplay so hover transitions smoothly without replaying tab roll) */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                    <div className="flex flex-col items-center justify-center">
                      {hoveredItem ? (
                        <span
                          className="text-[10px] font-semibold uppercase leading-snug px-1 text-center whitespace-normal"
                          style={{ color: hoveredColor }}
                        >
                          {hoveredItem.name}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#A1A1AA] uppercase tracking-wider font-medium leading-snug whitespace-nowrap">
                          Total
                        </span>
                      )}
                      <CurrencyDisplay
                        value={hoveredItem ? hoveredItem.value : Math.round(props.totalSpending)}
                        showCents={false}
                        animate
                        compactLargeOnMobile={false}
                        className="text-sm font-bold text-[#F4F4F5] my-0.5"
                      />
                      {hoveredItem ? (
                        <span className="text-[10px] text-[#A1A1AA] tabular-nums leading-none whitespace-nowrap">
                          {props.totalSpending > 0 ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(0) : 0}%
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#71717A] leading-none whitespace-nowrap">
                          {props.spendingData.length} cats
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Height 3 & 4: Categories on LEFT (Clean Hairline Rows) + Donut Chart on RIGHT */
              <div className="w-full flex-1 min-h-0 flex flex-row items-center justify-between gap-4 py-1">
                <div className="w-1/2 h-full min-h-0 overflow-hidden pr-1.5 flex flex-col justify-center divide-y divide-white/[0.06] py-1">
                  {props.spendingData.slice(0, isH4 ? 7 : 5).map((entry, idx) => {
                      const color = getCategoryPieColor(entry.name, idx);
                      const percentage = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0';
                      const isHovered = hoveredCategory === entry.name;
                      return (
                        <div
                          key={entry.name}
                          onMouseEnter={() => handleEnter(entry.name)}
                          onMouseLeave={handleLeave}
                          onClick={() => handleClick(entry.name)}
                          className={clsx(
                            "flex items-center justify-between py-2.5 px-2 rounded-lg transition-colors cursor-pointer min-w-0 gap-2",
                            isHovered
                              ? "bg-white/[0.06]"
                              : "hover:bg-white/[0.03]"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <span className="font-medium text-[#F4F4F5] text-xs sm:text-sm leading-snug truncate">{entry.name}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
                            <span className="font-semibold text-xs sm:text-sm text-[#F4F4F5] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                            <span className="text-xs text-[#A1A1AA] w-11 text-right">{percentage}%</span>
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* Pie Chart on the Right Side */}
                <div className="w-1/2 h-full min-h-[160px] sm:min-h-[200px] relative flex items-center justify-center shrink-0">
                  <ResponsiveContainer width="100%" height="100%" debounce={60}>
                    <PieChart accessibilityLayer={false} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                      <Pie
                        data={props.spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius="58%"
                        outerRadius="78%"
                        paddingAngle={2.5}
                        dataKey="value"
                        nameKey="name"
                        stroke="none"
                        rootTabIndex={-1}
                        isAnimationActive={false}
                        shape={renderPieSlice(6)}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) handleEnter(String(data.name));
                        }}
                        onMouseLeave={handleLeave}
                        onClick={(data: any) => {
                          if (data && data.name != null) handleClick(String(data.name));
                        }}
                      >
                        {props.spendingData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={getCategoryPieColor(entry.name, index)}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Center text inside Donut (single always-mounted CurrencyDisplay) */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                    <div className="flex flex-col items-center justify-center">
                      {hoveredItem ? (
                        <span
                          className={clsx(
                            "pf-donut-center-label font-semibold uppercase tracking-wider leading-snug px-1 text-center whitespace-normal",
                            isH4 ? "text-xs sm:text-sm" : "text-[10px] sm:text-xs"
                          )}
                          style={{ color: hoveredColor }}
                        >
                          {hoveredItem.name}
                        </span>
                      ) : (
                        <span className={clsx(
                          "pf-donut-center-label text-[#A1A1AA] uppercase tracking-wider font-medium leading-snug whitespace-nowrap",
                          isH4 ? "text-xs sm:text-sm" : "text-[10px] sm:text-xs"
                        )}>
                          {props.currentMonthName || 'Monthly'} Total
                        </span>
                      )}
                      <CurrencyDisplay
                        value={hoveredItem ? hoveredItem.value : Math.round(props.totalSpending)}
                        showCents={false}
                        secondary
                        animate
                        compactLargeOnMobile={false}
                        className={clsx(
                          "font-bold text-[#F4F4F5] tracking-tight my-1",
                          isH4
                            ? (isWide ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")
                            : (isWide ? "text-xl sm:text-2xl" : "text-lg sm:text-xl")
                        )}
                      />
                      {hoveredItem ? (
                        <span
                          className={clsx(
                            "pf-donut-center-sub font-medium px-2 py-0.5 rounded-full border leading-tight whitespace-nowrap",
                            isH4 ? "text-xs" : "text-[10px]"
                          )}
                          style={{
                            color: hoveredColor,
                            borderColor: `${hoveredColor}40`,
                            backgroundColor: `${hoveredColor}15`
                          }}
                        >
                          {props.totalSpending > 0 ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(1) : 0}% of spend
                        </span>
                      ) : (
                        <span className={clsx(
                          "pf-donut-center-sub text-[#71717A] font-medium leading-tight whitespace-nowrap",
                          isH4 ? "text-xs" : "text-[10px]"
                        )}>
                          {props.spendingData.length} Categories
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      );
};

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

interface PayrollEarnerChartDatum {
  month: string;
  fullLabel: string;
  amount: number;
}

const PayrollEarnerInflowsCard: React.FC<{
  cardId: string;
  cardTitle: string;
  orgName: string;
  earnerName: string;
  isPrimary: boolean;
  themeColor: string;
  badgeClass: string;
  textAccent: string;
  padding: string;
  amountOffset: string;
  heroSizeClass: string;
  isH1: boolean;
  isH2: boolean;
  monthlyAvg: number;
  ytdAmount: number;
  chartData: PayrollEarnerChartDatum[];
  salaryYAxisFormatter: (value: number) => string;
  recentTxDate: string | null;
  isEditMode?: boolean;
}> = ({
  cardId,
  cardTitle,
  orgName,
  earnerName,
  isPrimary,
  themeColor: _themeColor,
  badgeClass,
  textAccent,
  padding,
  amountOffset,
  heroSizeClass,
  isH1,
  isH2,
  monthlyAvg,
  ytdAmount,
  chartData,
  salaryYAxisFormatter,
  recentTxDate,
  isEditMode = false,
}) => {
  const defaultColorId = isPrimary ? 'emerald' : 'purple';
  const { cssColor: resolvedThemeColor } = useChartColor(cardId, defaultColorId);
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = React.useState<number | null>(null);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;
  const activeDatum =
    activeIdx !== null && activeIdx >= 0 && activeIdx < chartData.length
      ? chartData[activeIdx]
      : null;

  const pillBg = isPrimary ? 'var(--pf-owner-primary-bg)' : 'var(--pf-owner-partner-bg)';
  const pillInk = isPrimary ? 'var(--pf-owner-primary-ink)' : 'var(--pf-owner-partner-ink)';

  const handleChartMouseMove = React.useCallback((state: any) => {
    const idx = state?.activeTooltipIndex;
    if (typeof idx === 'number' && Number.isFinite(idx) && idx >= 0 && idx < chartData.length) {
      setHoveredIdx(idx);
    }
  }, [chartData.length]);

  const handleChartMouseLeave = React.useCallback(() => {
    setHoveredIdx(null);
  }, []);

  const handleBarClick = React.useCallback((_data: any, idx: number) => {
    if (typeof idx !== 'number') return;
    setPinnedIdx((prev) => (prev === idx ? null : idx));
  }, []);

  return (
    <div key={cardId} className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <CardIconBadge height={isH1 ? 1 : 2}>
            <Briefcase className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(isH1 ? 1 : 2)}>
            {cardTitle}
          </h2>
          {isEditMode && !isH1 && (
            <ChartColorPicker
              cardId={cardId}
              defaultColorId={defaultColorId}
              label={cardTitle}
              compact
            />
          )}
        </div>
        <span className={clsx("hidden @card-std:inline-block text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap", badgeClass)}>
          {orgName}
        </span>
      </div>

      {/* Band 2: Hero Salary & Live Inline Header Scrub Readout (Option A — zero floating tooltip overlap) */}
      <div
        data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
        className={clsx(amountOffset, "flex items-baseline justify-start flex-wrap min-w-0 shrink-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}
      >
        <div className="inline-flex items-baseline min-w-0">
          {activeDatum ? (
            <CurrencyDisplay
              value={activeDatum.amount}
              showSign="always"
              showCents={false}
              animate={false}
              compactLargeOnMobile={false}
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          ) : (
            <>
              <CurrencyDisplay
                value={monthlyAvg}
                showSign="always"
                animate
                compactLargeOnMobile={false}
                className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
              />
              <span className="text-[11px] sm:text-xs font-normal text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/mo</span>
            </>
          )}
        </div>

        {activeDatum ? (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold tabular-nums shrink-0 whitespace-nowrap transition-opacity duration-150 self-center"
            style={{ backgroundColor: pillBg, color: pillInk }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: resolvedThemeColor }}
            />
            {activeDatum.fullLabel}
          </span>
        ) : (
          <span className={clsx("hidden @card-std:inline text-[11px] sm:text-xs font-medium tabular-nums truncate shrink-0 leading-none", textAccent)}>
            +${ytdAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} YTD
          </span>
        )}
      </div>

      {/* Band 3: Graphical Inflow Trend (Zero floating tooltip — scrubs cleanly into Band 2) */}
      {!isH1 && (
        <div
          className={clsx("w-full md:h-auto md:flex-1 relative min-w-0", isH2 ? "h-[110px] md:min-h-[48px] my-1" : "h-[150px] md:min-h-[65px] my-2")}
          onMouseLeave={handleChartMouseLeave}
        >
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <BarChart
              data={chartData}
              margin={{ top: 6, right: 6, left: 0, bottom: 0 }}
              onMouseMove={handleChartMouseMove}
              onMouseLeave={handleChartMouseLeave}
            >
              <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
              <XAxis
                dataKey="month"
                stroke="var(--pf-border)"
                axisLine={false}
                tickLine={false}
                tick={(tickProps: any) => {
                  const { x, y, payload, index } = tickProps;
                  const isTickActive = activeIdx === index;
                  return (
                    <text
                      x={x}
                      y={y + 11}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={isTickActive ? 600 : 400}
                      fill={isTickActive ? 'var(--pf-ink)' : 'var(--pf-ink-muted)'}
                    >
                      {payload?.value}
                    </text>
                  );
                }}
              />
              <YAxis
                width={42}
                tickCount={4}
                stroke="var(--pf-border)"
                tick={{ fill: 'var(--pf-ink-muted)', fontSize: 9 }}
                tickFormatter={salaryYAxisFormatter}
                axisLine={false}
                tickLine={false}
              />
              {/* Silent tooltip keeps Recharts column hit-tracking active without rendering any floating box over the cursor */}
              <Tooltip
                cursor={false}
                content={() => null}
                wrapperStyle={{ display: 'none', pointerEvents: 'none' }}
              />
              <Bar
                dataKey="amount"
                name={`${earnerName} Inflow`}
                fill={resolvedThemeColor}
                radius={UNIFIED_BAR_RADIUS_TUPLE}
                isAnimationActive={false}
                onClick={handleBarClick}
              >
                {chartData.map((entry, idx) => {
                  const isBarActive = activeIdx === idx;
                  const isDimmed = activeIdx !== null && !isBarActive;
                  return (
                    <Cell
                      key={`${cardId}_bar_${entry.month}_${idx}`}
                      fill={resolvedThemeColor}
                      fillOpacity={isDimmed ? 0.34 : 1}
                      stroke={isBarActive ? 'var(--pf-bar-active-stroke)' : 'none'}
                      strokeWidth={isBarActive ? 1 : 0}
                      style={{
                        cursor: 'pointer',
                        transition: 'fill-opacity 140ms var(--pf-ease-expressive)',
                      }}
                      onMouseEnter={() => setHoveredIdx(idx)}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Band 4: Footer Metrics */}
      {isH1 ? (
        <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">{orgName} Direct Deposit</span>
          <span className="hidden @card-std:inline font-medium text-[var(--pf-ink-sec)] shrink-0 whitespace-nowrap">Bi-weekly</span>
        </div>
      ) : (
        <CardMetricStrip
          className="mt-auto shrink-0"
          columns={3}
          compact
          items={[
            {
              label: 'Schedule',
              value: 'Bi-weekly',
              valueClassName: 'text-zinc-300',
            },
            {
              label: 'Annual',
              value: `+$${Math.round(monthlyAvg * 12).toLocaleString()}`,
              valueClassName: textAccent,
            },
            {
              label: 'Last',
              value: recentTxDate ? recentTxDate.slice(5) : '24x/yr',
              valueClassName: 'text-zinc-300',
            },
          ]}
        />
      )}
    </div>
  );
};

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
    return !(t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage'));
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

  const getSnapshotsWithOffset = (targetAccounts: any[], extraOffset = 0) => {
    const snaps = props.accountSnapshots || [];
    const snapIdSet = new Set(snaps.map((s: any) => String(s.accountId)));
    const snapshottedIds: string[] = [];
    let unsnapshottedSum = 0;
    for (const a of targetAccounts) {
      const idStr = String(a.id);
      if (snapIdSet.has(idStr)) {
        snapshottedIds.push(idStr);
      } else {
        unsnapshottedSum += Number(a.balance) || 0;
      }
    }
    return {
      snapshots: aggregateAccountSnapshots(snapshottedIds, snaps),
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
        return !(t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage'));
      });
      const { snapshots: nwSnapshots, baselineOffset: nwBaselineOffset } = getSnapshotsWithOffset(
        nwBankAccounts,
        rentalEquityOffset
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

      const rawBuckets = [
        { id: 'nw_ret', name: 'Retirement', amount: props.retirementTotalBalance || retirementTotal, dotColor: 'var(--pf-pos)' },
        { id: 'nw_inv', name: 'Investments', amount: investTotal, dotColor: 'var(--pf-accent)' },
        { id: 'nw_cash', name: 'Liquid Cash', amount: realLiquidCash, dotColor: 'var(--pf-ochre)' },
        ...(rentalTotal > 0 ? [{ id: 'nw_rent', name: 'Rental Real Estate', amount: rentalTotal, dotColor: 'var(--pf-ink-muted)' }] : []),
      ]
        .filter((b) => b.amount > 0)
        .sort((a, b) => b.amount - a.amount)
        .map((b) => ({
          ...b,
          sharePct: assetsVal > 0 ? (b.amount / assetsVal) * 100 : undefined,
        }));

      return (
        <WealthStatTelemetryCard
          key="ov_stat_networth"
          cardId="ov_stat_networth"
          title={getTitle('ov_stat_networth', 'Net Worth')}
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

      return (
        <div key="spend_credit_card_snapshot" className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
          <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                <CreditCard className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
              </div>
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
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-zinc-800/70 text-zinc-300 border border-white/[0.06] tabular-nums whitespace-nowrap">
                {props.totalCreditUtilization.toFixed(1)}%<span className="hidden @card-std:inline"> util</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  props.setCreditCardCarouselIndex((props.creditCardCarouselIndex - 1 + props.creditCardAccounts.length) % props.creditCardAccounts.length)
                }
                aria-label="Previous credit card"
                className="pf-pressable p-0.5 rounded-md bg-zinc-800/60 border border-white/[0.05] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  props.setCreditCardCarouselIndex((props.creditCardCarouselIndex + 1) % props.creditCardAccounts.length)
                }
                aria-label="Next credit card"
                className="pf-pressable p-0.5 rounded-md bg-zinc-800/60 border border-white/[0.05] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Band 2: Canonical Top-Left Hero Balance (kept mounted so CurrencyDisplay rolls smoothly) */}
          <div className={clsx(amountOffset, "flex items-baseline justify-between gap-2 min-w-0 shrink-0")}>
            <CurrencyDisplay
              value={card.balance}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            {!isH1 && card.paymentDueDate && (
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
              {card.name || card.bank} (•••• {card.last4}) · {props.creditCardAccounts.length} active {props.creditCardAccounts.length === 1 ? 'card' : 'cards'}
            </div>

            {/* Recent Card Transactions for H2, H3, H4 */}
            {!isH1 && (
              <div
                className={clsx("border-t border-white/[0.06] space-y-1 text-xs overflow-hidden flex-1 min-h-0 flex flex-col justify-start", isH2 ? "mt-1.5 pt-1.5" : "mt-2 pt-2")}
              >
                <div className="flex items-center justify-between text-[10px] uppercase font-semibold text-zinc-500 tracking-wider mb-0.5 shrink-0">
                  <span>Recent Card Activity</span>
                  <span className="tabular-nums text-zinc-400 font-normal">{cardTxs.length} items</span>
                </div>
                {cardTxs.length > 0 ? (
                  <div className="divide-y divide-white/[0.05] overflow-hidden flex-1 min-h-0 pr-0.5">
                    {cardTxs.slice(0, isH4 ? 5 : isH3 ? 3 : 1).map((tx: any) => (
                      <div key={tx.id} className={clsx("flex items-center justify-between text-zinc-300 hover:text-[#F4F4F5] transition-colors", isH2 ? "py-1" : "py-1.5")}>
                        <div className="min-w-0 pr-2">
                          <span className="text-xs truncate block font-medium text-[#F4F4F5]">{cleanTransactionName(tx.description)}</span>
                          <span className="text-[11px] text-zinc-500">{formatSmartDate(tx.date)} · {normalizeCategory(tx.category)}</span>
                        </div>
                        <span className={clsx(
                          "text-xs tabular-nums font-semibold shrink-0",
                          Number(tx.amount) > 0 ? "text-emerald-400" : "text-[#F4F4F5]"
                        )}>
                          {Number(tx.amount) > 0 ? '+' : ''}${Math.abs(Number(tx.amount)).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-zinc-500 italic py-1">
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
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
          computedNetWorth={computedNetWorth}
        />
      );

    // Net Worth Cards
    case 'nw_debt_payoff_snowball':
      return <DebtPayoffSnowballCard key="nw_debt_payoff_snowball" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} />;

    case 'nw_liquid_vs_illiquid_ratio':
      return <LiquidVsIlliquidRatioCard key="nw_liquid_vs_illiquid_ratio" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} />;

    case 'nw_net_worth_velocity':
      return <NetWorthVelocityCard key="nw_net_worth_velocity" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} transactions={props.transactions} />;

    // Cash Cards
    case 'cash_runway_emergency_fund':
    case 'ov_runway_emergency_fund':
      return <EmergencyRunwayCard key="cash_runway_emergency_fund" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} transactions={props.transactions} classifications={classifications} isSimpleFinConnected={isSimpleFinConnected} isEditMode={props.isEditMode} />;

    case 'cash_burn_breakdown_detail':
      return <CashBurnBreakdownDetailCard key="cash_burn_breakdown_detail" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} transactions={props.transactions} isSimpleFinConnected={isSimpleFinConnected} setActiveTab={props.setActiveTab} />;

    case 'cash_inflow_vs_burn_mini':
      return <NetCashVelocityCard key="cash_inflow_vs_burn_mini" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} transactions={props.transactions} isSimpleFinConnected={isSimpleFinConnected} />;

    case 'cash_hysa_yield_calculator':
      return <HysaYieldCalculatorCard key="cash_hysa_yield_calculator" cardHeight={cardHeight} cardWidth={cardWidth} layoutDensity={props.layoutDensity} THEME={THEME} accounts={props.accounts} />;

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
      return (
        <OverviewStatZakatCard
          key="ov_stat_zakat"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          setActiveTab={props.setActiveTab}
          cashTotal={realLiquidCash}
          investmentsTotal={investTotal}
          retirementTotal={retirementTotal}
          liabilitiesTotal={realBankLiabilities}
          netWorthTotal={realNetWorth}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_stat_obligation':
      return (
        <ZakatStatObligationCard
          key="zakat_stat_obligation"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          setActiveTab={props.setActiveTab}
          cashTotal={realLiquidCash}
          investmentsTotal={investTotal}
          retirementTotal={retirementTotal}
          liabilitiesTotal={realBankLiabilities}
          netWorthTotal={realNetWorth}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_stat_net_zakatable':
      return (
        <ZakatStatNetZakatableCard
          key="zakat_stat_net_zakatable"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          cashTotal={realLiquidCash}
          investmentsTotal={investTotal}
          retirementTotal={retirementTotal}
          liabilitiesTotal={realBankLiabilities}
          netWorthTotal={realNetWorth}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_stat_nisab':
      return (
        <ZakatStatNisabCard
          key="zakat_stat_nisab"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          cashTotal={realLiquidCash}
          investmentsTotal={investTotal}
          retirementTotal={retirementTotal}
          liabilitiesTotal={realBankLiabilities}
          netWorthTotal={realNetWorth}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_stat_pacing':
      return (
        <ZakatStatPacingCard
          key="zakat_stat_pacing"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          cashTotal={realLiquidCash}
          investmentsTotal={investTotal}
          retirementTotal={retirementTotal}
          liabilitiesTotal={realBankLiabilities}
          netWorthTotal={realNetWorth}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_calculator_card':
      return (
        <ZakatCalculatorCard
          key="zakat_calculator_card"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          cashTotal={realLiquidCash}
          investmentsTotal={investTotal}
          retirementTotal={retirementTotal}
          liabilitiesTotal={realBankLiabilities}
          netWorthTotal={realNetWorth}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_distribution_planner':
      return (
        <ZakatDistributionPlannerCard
          key="zakat_distribution_planner"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          cashTotal={realLiquidCash}
          investmentsTotal={investTotal}
          retirementTotal={retirementTotal}
          liabilitiesTotal={realBankLiabilities}
          netWorthTotal={realNetWorth}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_asset_breakdown_chart':
      return (
        <ZakatAssetBreakdownChartCard
          key="zakat_asset_breakdown_chart"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          layoutDensity={props.layoutDensity}
          THEME={THEME}
          cashTotal={realLiquidCash}
          investmentsTotal={investTotal}
          retirementTotal={retirementTotal}
          liabilitiesTotal={realBankLiabilities}
          netWorthTotal={realNetWorth}
          isSimpleFinConnected={isSimpleFinConnected}
          isMobile={isMobile}
        />
      );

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
