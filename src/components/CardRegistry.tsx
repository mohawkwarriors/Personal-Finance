import React from 'react';
import { motion } from 'framer-motion';
import {
  Wallet, Banknote, LineChart, PiggyBank, ArrowDownCircle, ArrowUpCircle,
  ExternalLink, ArrowRightLeft, TrendingUp, Briefcase, AlertTriangle, ChevronDown,
  CreditCard, ChevronLeft, ChevronRight, Repeat, Calendar, ShieldCheck, CheckCircle2,
  PieChart as PieIcon, Activity, Sparkles, Clock, DollarSign, Target, HeartPulse,
  Gauge, Percent, Compass, Receipt, Flame, Layers, Award, Scale, Zap, Sliders,
  ShoppingBag, GitFork, ArrowUpRight, Check, X
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, ReferenceLine } from 'recharts';
import clsx from 'clsx';
import { format } from 'date-fns';
import { cleanTransactionName, formatSmartDate, isTransferTransaction, isTransactionMatchForAccount, isEligibleSpendTransaction, normalizeCategory } from '../lib/transactionUtils';
import { CardHeight, CardSize } from '../layoutConfig';
import { getAccountCategory, getAccountOwnership, AccountClassificationMap, AccountOwnershipMap } from '../lib/accountClassification';
import {
  FinancialHealthScoreCard,
  BudgetPacingMeterCard,
  SavingsRateCard,
  CreditScoreMonitorCard,
  FireMilestoneTrackerCard,
} from './dynamicCards/OverviewDynamicCards';
import {
  DebtPayoffSnowballCard,
  LiquidVsIlliquidRatioCard,
  NetWorthVelocityCard,
  EmergencyRunwayCard,
  NetCashVelocityCard,
  HysaYieldCalculatorCard,
} from './dynamicCards/BalanceCashDynamicCards';
import {
  TotalAssetsBreakdownCard,
  TotalLiabilitiesBreakdownCard,
  NetWorthProjectionCard,
} from './dynamicCards/AssetsLiabilitiesBreakdownCards';
import {
  AssetsLiabilitiesHistoryCard,
  CashMonthlyTrendCard,
  InvestPortfolioTrendCard,
  RetirementMonthlyTrendCard,
  RetirementProjectionCard,
} from './dynamicCards/TrendChartCards';
import {
  AssetAllocationTargetsCard,
  DividendCalendarCard,
  CapitalGainsTaxLossCard,
  SubscriptionsOptimizerCard,
  DiscretionaryAllowanceCard,
  MerchantLeaderboardCard,
  TaxWithholdingTrackerCard,
  IncomeDiversificationCard,
  PaycheckSplitterCard,
} from './dynamicCards/InvestSpendIncomeCards';
import {
  CategoryBudgetGuardCard,
  BudgetRule503020Card,
  MicroTransactionsRadarCard,
  SinkingFundsPlannerCard,
  WeekendVelocityMeterCard,
} from './dynamicCards/FinancialAwarenessCards';
import {
  RentalPropertyOverviewCard,
  RentalCashflowPnlCard,
  RentalInvestmentMetricsCard,
  RentalTenantLeasesCard,
  RentalMaintenanceCapexCard,
  RentalTaxDepreciationCard,
  RentalStatCashflowCard,
  RentalStatEquityCard,
  RentalStatOccupancyCard,
  RentalStatGrossIncomeCard,
  RentalCashflowTrendCard,
  RentalEquityOverTimeCard,
} from './dynamicCards/RentalPropertyCards';
import {
  RentalUpgradesReceiptsCard,
  RentalStatUpgradesTaxCard,
} from './dynamicCards/RentalUpgradesReceiptsCard';
import {
  ZakatStatObligationCard,
  ZakatStatNetZakatableCard,
  ZakatStatNisabCard,
  ZakatStatPacingCard,
  ZakatCalculatorCard,
  ZakatDistributionPlannerCard,
  ZakatAssetBreakdownChartCard,
  OverviewStatZakatCard,
} from './dynamicCards/ZakatCalculatorCards';
import {
  GroupedCreditCardsCard,
  GroupedIncomeCard,
  GroupedInvestmentsCard,
  GroupedRetirementCard,
  GroupedCashCard,
} from './dynamicCards/OverviewGroupedCards';
import { DynamicAccountCard } from './dynamicCards/DynamicAccountCard';
import { RentalProperty, MaintenanceExpense, PropertyUpgrade } from '../types/rental';
import { loadRentalProperties, calculateRentalMetrics } from '../lib/rentalStorage';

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
  customTitles?: Record<string, string>;
  classifications?: AccountClassificationMap;
  ownership?: AccountOwnershipMap;
  transactions: any[];
  netWorthData: any[];
  netWorthTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setNetWorthTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
  cashTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setCashTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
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
  retirementPersonFilter: 'joint' | 'saahir' | 'yasmeen';
  setRetirementPersonFilter: (filter: 'joint' | 'saahir' | 'yasmeen') => void;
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
  spendingTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setSpendingTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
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
  isSimpleFinConnected?: boolean;
}

/**
 * Returns uniform padding class based on card height to ensure consistent spacing
 * around all 4 borders with zero cutoff.
 */
function getCardPadding(height: CardHeight) {
  switch (height) {
    case 1:
      return 'p-3 sm:p-3.5';
    case 2:
      return 'p-4 sm:p-5';
    case 3:
      return 'p-5 sm:p-6';
    case 4:
      return 'p-6 sm:p-7';
    default:
      return 'p-4 sm:p-5';
  }
}

const SpendTrendOverlaysCard: React.FC<{
  props: CardRenderProps;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  padding: string;
  THEME: any;
  getTitle: (id: string, fallback: string) => string;
}> = ({ props, cardHeight, cardWidth, padding, THEME, getTitle }) => {
  const [showAverageLine, setShowAverageLine] = React.useState<boolean>(true);

  const isH1 = cardHeight === 1;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 shrink-0">
        <div>
          <h3 className="font-medium text-sm sm:text-base">{getTitle('spend_trend_overlays', 'Monthly Spending Trend')}</h3>
          <p className={clsx("text-xs mt-0.5", THEME.textSecondary)}>
            Average: ${Math.round(props.avgMonthlySpend).toLocaleString()} / mo
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          {/* Average Line Toggle Button */}
          {!isH1 && (
            <button
              onClick={() => setShowAverageLine(!showAverageLine)}
              className={clsx(
                "px-2 py-1 text-[10px] sm:text-xs font-medium rounded-lg border transition-all flex items-center gap-1 cursor-pointer select-none",
                showAverageLine
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 font-semibold"
                  : "bg-[#1C1C1E] border-[#2C2C2E] text-stone-500 hover:text-stone-300"
              )}
            >
              <TrendingUp className="w-3 h-3" />
              <span>Average</span>
            </button>
          )}

          <div className="flex items-center bg-[#27272A] p-0.5 rounded-lg border border-[#3F3F46]/60">
            {(['YTD', '3M', '6M', '1Y'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => props.setSpendingTimeframe(tf)}
                className={clsx(
                  "px-2 py-0.5 text-xs font-medium rounded-md transition-all cursor-pointer",
                  props.spendingTimeframe === tf ? "bg-[#10B981] text-[#0A0A0A] font-semibold" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isH1 ? (
        <div className="grid grid-cols-3 gap-2 my-auto text-center">
          <div className="bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Current Spend</span>
            <span className="text-sm font-semibold text-[#F43F5E]">${props.totalSpending.toLocaleString()}</span>
          </div>
          <div className="bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Monthly Avg</span>
            <span className="text-sm font-semibold text-sky-400">${Math.round(props.avgMonthlySpend).toLocaleString()}</span>
          </div>
          <div className="bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">YoY Variance</span>
            <span className="text-sm font-semibold text-emerald-400">{props.totalYoYDiff.pct}%</span>
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 min-h-0 relative">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={props.filteredSpendingMonthlyData} margin={{ top: 15, right: 10, left: -15, bottom: 0 }}>
              <XAxis dataKey="month" stroke="#27272A" tick={{ fill: '#A1A1AA', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis stroke="#27272A" tick={{ fill: '#A1A1AA', fontSize: 10 }} tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '8px', color: '#F4F4F5' }}
                formatter={(val: number) => [`$${val.toLocaleString()}`, 'Total Spend']}
              />
              <Bar dataKey="current" fill="#F43F5E" radius={[4, 4, 0, 0]} />
              
              {showAverageLine && (
                <ReferenceLine
                  y={props.avgMonthlySpend}
                  stroke="#10B981"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  label={{
                    value: `Avg: $${Math.round(props.avgMonthlySpend).toLocaleString()}`,
                    position: 'top',
                    fill: '#10B981',
                    fontSize: 10,
                    fontWeight: 'semibold'
                  }}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

const STANDARD_CATEGORIES = [
  'Groceries',
  'Restaurants',
  'Rent',
  'Subscriptions',
  'Entertainment',
  'Car',
  'Travel',
  'Shopping',
  'Health',
  'Transfers',
  'Other',
];

const SpendRecentExpensesCard: React.FC<{
  props: CardRenderProps;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  padding: string;
}> = ({ props, cardHeight, cardWidth, padding }) => {
  const [selectedMonthIdx, setSelectedMonthIdx] = React.useState<number>(-1);
  const [selectedTx, setSelectedTx] = React.useState<any | null>(null);
  const [updatingTxId, setUpdatingTxId] = React.useState<string | null>(null);
  const [isBulkCategorizing, setIsBulkCategorizing] = React.useState(false);
  const [bulkMessage, setBulkMessage] = React.useState<string | null>(null);
  const [isBulkTaggingOpen, setIsBulkTaggingOpen] = React.useState(false);

  const handleBulkCategorize = async () => {
    setIsBulkCategorizing(true);
    setBulkMessage(null);
    try {
      const res = await fetch('/api/categories/apply-rules', {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setBulkMessage(data.message);
        if ((props as any).fetchTransactions) {
          await (props as any).fetchTransactions();
        }
        if ((props as any).fetchAccounts) {
          await (props as any).fetchAccounts();
        }
        setTimeout(() => setBulkMessage(null), 4000);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsBulkCategorizing(false);
    }
  };

  // User requirement: For the transactions card, only include zelle / venmo transfers and credit card expenses.
  // Not transfers to buy stocks or dividends (that should go under income tab).
  const eligibleTransactions = React.useMemo(() => {
    return (props.transactions || []).filter((tx: any) =>
      isEligibleSpendTransaction(tx, props.accounts, props.classifications)
    );
  }, [props.transactions, props.accounts, props.classifications]);

  const monthsList = React.useMemo(() => {
    const dates = new Set<string>();
    eligibleTransactions.forEach((t: any) => {
      if (t.date) {
        dates.add(t.date.slice(0, 7));
      }
    });
    if (dates.size === 0) {
      dates.add(new Date().toISOString().slice(0, 7));
    }
    return Array.from(dates).sort((a, b) => a.localeCompare(b)); // Ascending (older first, newer last)
  }, [eligibleTransactions]);

  React.useEffect(() => {
    if (selectedMonthIdx === -1 || selectedMonthIdx >= monthsList.length) {
      setSelectedMonthIdx(monthsList.length - 1);
    }
  }, [monthsList]);

  const handlePrevMonth = () => {
    setSelectedMonthIdx((prev) => Math.max(0, prev - 1));
  };

  const handleNextMonth = () => {
    setSelectedMonthIdx((prev) => Math.min(monthsList.length - 1, prev + 1));
  };

  const currentMonthStr = monthsList[selectedMonthIdx] || new Date().toISOString().slice(0, 7);
  
  const monthlyTransactions = React.useMemo(() => {
    const rawTxs = eligibleTransactions.filter((t: any) => t.date && t.date.startsWith(currentMonthStr));
    
    // Deduplicate matching transfer pairs (done between accounts)
    const toExclude = new Set<string>();
    for (let i = 0; i < rawTxs.length; i++) {
      const tx1 = rawTxs[i];
      if (toExclude.has(tx1.id)) continue;
      
      const isTx1Transfer = isTransferTransaction(tx1) || tx1.category === 'Transfers';
      if (!isTx1Transfer) continue;

      for (let j = i + 1; j < rawTxs.length; j++) {
        const tx2 = rawTxs[j];
        if (toExclude.has(tx2.id)) continue;

        const isTx2Transfer = isTransferTransaction(tx2) || tx2.category === 'Transfers';
        if (!isTx2Transfer) continue;

        // Check if same absolute amount and opposite signs, and date matches exactly
        const sameAmount = Math.abs(Number(tx1.amount)) === Math.abs(Number(tx2.amount));
        const oppositeSigns = Number(tx1.amount) * Number(tx2.amount) < 0;
        const sameDate = tx1.date === tx2.date;

        if (sameAmount && oppositeSigns && sameDate) {
          // Exclude the positive leg (the credit/deposit leg) of the internal transfer to avoid duplication
          const positiveLegId = Number(tx1.amount) > 0 ? tx1.id : tx2.id;
          toExclude.add(positiveLegId);
          break;
        }
      }
    }

    return rawTxs
      .filter(t => !toExclude.has(t.id))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [eligibleTransactions, currentMonthStr]);

  const formatMonthNameOnly = (yearMonthStr: string) => {
    if (!yearMonthStr) return '';
    const [year, month] = yearMonthStr.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long' });
  };

  const formatMonthYear = (yearMonthStr: string) => {
    if (!yearMonthStr) return '';
    const [year, month] = yearMonthStr.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const handleCategoryChange = async (txId: string, newCategory: string) => {
    setUpdatingTxId(txId);
    try {
      const res = await fetch(`/api/transactions/${txId}/category`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: newCategory }),
      });
      if (res.ok) {
        if ((props as any).fetchTransactions) {
          await (props as any).fetchTransactions();
        }
        if ((props as any).fetchAccounts) {
          await (props as any).fetchAccounts();
        }
        
        // Dynamically update the selectedTx visual representation in the modal
        setSelectedTx(prev => prev && prev.id === txId ? { ...prev, category: newCategory } : prev);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setUpdatingTxId(null);
    }
  };

  const headerTitle = `${formatMonthNameOnly(currentMonthStr)} Transactions`;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-2 shrink-0 border-b border-[#27272A]/60 pb-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] uppercase tracking-wider leading-tight truncate">
            {headerTitle}
          </h3>
          {bulkMessage ? (
            <p className="text-[10px] text-emerald-400 mt-0.5 font-semibold animate-pulse truncate" title={bulkMessage}>
              {bulkMessage}
            </p>
          ) : (
            <p className="text-[10px] text-[#A1A1AA] mt-0.5 font-mono">
              {monthlyTransactions.length} items • {currentMonthStr}
            </p>
          )}
        </div>

        {/* Month & Smart Actions Selector */}
        <div className="flex items-center gap-2 shrink-0 select-none">
          {/* Analysis / Bulk Categorize Button */}
          <button
            onClick={() => setIsBulkTaggingOpen(true)}
            className="text-xs text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors flex items-center gap-1 shrink-0 cursor-pointer select-none font-medium"
            title="Open quick tagging center to review and assign categories"
          >
            <span>Analysis</span>
            <ExternalLink className="w-3 h-3" />
          </button>

          {/* Month Selector Buttons */}
          <div className="flex items-center gap-1">
            <button
              onClick={handlePrevMonth}
              disabled={selectedMonthIdx <= 0}
              className="p-1 rounded-md bg-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleNextMonth}
              disabled={selectedMonthIdx >= monthsList.length - 1}
              className="p-1 rounded-md bg-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Transaction List with Scroll */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5">
        {monthlyTransactions.length === 0 ? (
          <div className="text-center py-6 text-xs text-[#A1A1AA]">
            No transactions found for this month.
          </div>
        ) : (
          monthlyTransactions.map((tx: any, idx: number) => {
            const isPositive = Number(tx.amount) > 0;
            return (
              <div
                key={tx.id || idx}
                onClick={() => setSelectedTx(tx)}
                className="flex items-center justify-between p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:bg-[#27272A]/40 hover:border-[#3F3F46] transition-all cursor-pointer"
              >
                <div className="min-w-0 pr-3 flex-1">
                  <span className="font-semibold text-xs text-[#F4F4F5] truncate block">
                    {tx.description || tx.name}
                  </span>
                  <span className="text-[10px] text-[#A1A1AA] block font-mono">
                    {tx.date} • {tx.accountName ? `${tx.accountName} • ` : ''}{normalizeCategory(tx.category)}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Amount */}
                  <span
                    className={clsx(
                      "font-mono font-bold text-xs shrink-0",
                      isPositive ? "text-emerald-400" : "text-[#F43F5E]"
                    )}
                  >
                    {isPositive ? '+' : ''}${Math.abs(Number(tx.amount)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Detailed View Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#18181B] border border-[#27272A] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
              <h4 className="text-sm font-semibold text-white uppercase tracking-wider">
                Transaction Detail
              </h4>
              <button
                onClick={() => setSelectedTx(null)}
                className="text-stone-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-[#A1A1AA] block uppercase tracking-wider text-[9px]">Merchant</span>
                <span className="text-[#F4F4F5] text-sm font-medium">{selectedTx.description || selectedTx.name}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[#A1A1AA] block uppercase tracking-wider text-[9px]">Date</span>
                  <span className="text-[#F4F4F5] font-mono">{selectedTx.date}</span>
                </div>
                <div>
                  <span className="text-[#A1A1AA] block uppercase tracking-wider text-[9px]">Account</span>
                  <span className="text-[#F4F4F5]">{selectedTx.accountName || 'Sync Wallet'}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[#A1A1AA] block uppercase tracking-wider text-[9px]">Amount</span>
                  <span className={clsx("font-mono font-bold text-sm", Number(selectedTx.amount) > 0 ? "text-emerald-400" : "text-[#F43F5E]")}>
                    {Number(selectedTx.amount) > 0 ? '+' : ''}${Math.abs(Number(selectedTx.amount)).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div>
                  <span className="text-[#A1A1AA] block uppercase tracking-wider text-[9px]">Status</span>
                  <span className="text-[#F4F4F5] font-mono">{selectedTx.status || 'POSTED'}</span>
                </div>
              </div>

              <div className="border-t border-[#27272A] pt-3">
                <label className="text-[#A1A1AA] block uppercase tracking-wider text-[9px] mb-1.5">
                  Category Label
                </label>
                <select
                  value={normalizeCategory(selectedTx.category)}
                  onChange={(e) => handleCategoryChange(selectedTx.id, e.target.value)}
                  disabled={updatingTxId === selectedTx.id}
                  className="w-full text-xs bg-[#1F1F23] border border-[#27272A] rounded-xl px-3 py-2 text-[#F4F4F5] focus:outline-none focus:border-[#10B981] cursor-pointer"
                >
                  {STANDARD_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {updatingTxId === selectedTx.id && (
                  <span className="text-[10px] text-amber-400 mt-1 block font-mono animate-pulse">
                    Learning smart rules and re-categorizing related transactions...
                  </span>
                )}
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={() => setSelectedTx(null)}
                className="w-full rounded-xl bg-[#27272A] hover:bg-[#3F3F46] py-2 text-xs font-medium text-[#F4F4F5] transition-colors cursor-pointer"
              >
                Close Detail
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Tagging Center Modal */}
      {isBulkTaggingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-[#121214] border border-[#27272A] p-6 shadow-2xl flex flex-col max-h-[80vh] space-y-4">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#27272A] pb-3 shrink-0">
              <div>
                <h4 className="text-sm font-semibold text-white uppercase tracking-wider">
                  Quick Tagging Center
                </h4>
                <p className="text-[10px] text-[#A1A1AA] mt-1 font-mono">
                  {formatMonthYear(currentMonthStr)} • {monthlyTransactions.length} items to review
                </p>
              </div>
              <button
                onClick={() => setIsBulkTaggingOpen(false)}
                className="text-stone-400 hover:text-white transition-colors cursor-pointer text-xs uppercase tracking-widest bg-stone-900 border border-stone-800 px-3 py-1 rounded-md"
              >
                Close
              </button>
            </div>

            {/* Modal Content - Scrollable List */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2">
              {monthlyTransactions.length === 0 ? (
                <div className="text-center py-12 text-xs text-[#A1A1AA]">
                  No transactions found for this month to tag.
                </div>
              ) : (
                <div className="divide-y divide-[#27272A]/40">
                  {monthlyTransactions.map((tx: any, idx: number) => {
                    const isPositive = Number(tx.amount) > 0;
                    const isUpdating = updatingTxId === tx.id;
                    return (
                      <div
                        key={tx.id || idx}
                        className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-2 first:pt-0"
                      >
                        {/* Transaction info */}
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-xs text-[#F4F4F5] truncate block">
                            {tx.description || tx.name}
                          </span>
                          <span className="text-[10px] text-[#A1A1AA] block font-mono mt-0.5">
                            {tx.date} • {tx.accountName || 'Sync Wallet'}
                          </span>
                        </div>

                        {/* Amount & Category Selector */}
                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                          {/* Amount */}
                          <span
                            className={clsx(
                              "font-mono font-bold text-xs shrink-0 w-24 text-right",
                              isPositive ? "text-emerald-400" : "text-[#F43F5E]"
                            )}
                          >
                            {isPositive ? '+' : ''}${Math.abs(Number(tx.amount)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>

                          {/* Selector */}
                          <div className="relative w-44">
                            <select
                              value={normalizeCategory(tx.category)}
                              onChange={(e) => handleCategoryChange(tx.id, e.target.value)}
                              disabled={isUpdating}
                              className={clsx(
                                "w-full text-[11px] bg-[#1A1A1E] border rounded-lg px-2 py-1.5 text-[#F4F4F5] focus:outline-none cursor-pointer transition-colors",
                                isUpdating ? "border-amber-500/50 text-amber-400" : "border-[#27272A] hover:border-[#3F3F46] focus:border-[#10B981]"
                              )}
                            >
                              {STANDARD_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            {isUpdating && (
                              <span className="absolute -top-3.5 right-1 text-[8px] text-amber-400 font-mono animate-pulse">
                                Learning...
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-[#27272A] pt-3 shrink-0">
              <span className="text-[9px] text-[#71717A] max-w-[70%]">
                Pro Tip: Changing a category automatically updates other matching transactions using our smart pattern learning engine!
              </span>
              <button
                onClick={() => setIsBulkTaggingOpen(false)}
                className="rounded-xl bg-[#10B981] hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#0A0A0A] transition-colors cursor-pointer"
              >
                Done Tagging
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export function renderCardComponent(
  cardId: string,
  props: CardRenderProps,
  cardHeight: CardHeight = 3,
  cardWidth: CardSize = 'large'
): React.ReactNode {
  const { THEME } = props;
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;
  const isWide = cardWidth === 'large';
  const isMedium = cardWidth === 'medium';
  const isSmall = cardWidth === 'small';
  const isMobile = Boolean(props.isMobile ?? (typeof window !== 'undefined' ? window.innerWidth < 768 : false));

  const getTitle = (id: string, fallback: string) => props.customTitles?.[id] || fallback;

  const accountsList = props.accounts || [];
  const hasLiveAccounts = accountsList.length > 0;
  const isSimpleFinConnected = Boolean(props.isSimpleFinConnected || hasLiveAccounts);

  const classifications = props.classifications || {};
  const ownership = props.ownership || {};

  // Rental properties calculation for net worth, assets, liabilities, and income
  const rentalPropsList = props.rentalProperties && props.rentalProperties.length > 0
    ? props.rentalProperties
    : (props.rentalProperty ? [props.rentalProperty] : loadRentalProperties());

  const totalRentalValue = rentalPropsList.reduce((sum: number, p: any) => sum + (Number(p.estimatedMarketValue) || 0), 0);
  const totalRentalMonthlyIncome = rentalPropsList.reduce((sum: number, p: any) => sum + calculateRentalMetrics(p).grossMonthlyRent, 0);
  const totalRentalLiabilities = rentalPropsList.reduce((sum: number, p: any) => {
    const mort = Number(p.mortgageBalance) || 0;
    if (mort > 0) return sum + mort;
    const annTax = p.annualPropertyTax !== undefined ? Number(p.annualPropertyTax) : (Number(p.monthlyPropertyTax) || 0) * 12;
    const annIns = p.annualInsurance !== undefined ? Number(p.annualInsurance) : (Number(p.monthlyInsurance) || 0) * 12;
    const annHoa = p.annualHoa !== undefined ? Number(p.annualHoa) : (Number(p.monthlyHoa) || 0) * 12;
    const annMaint = p.annualMaintenance !== undefined ? Number(p.annualMaintenance) : 2400;
    return sum + (annTax + annIns + annHoa + annMaint) / 12;
  }, 0);

  // Real liquid cash accounts (checking, savings, depository, cash)
  const liquidAccounts = accountsList.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'cash';
  });

  const realLiquidCash = liquidAccounts.length > 0
    ? liquidAccounts.reduce((sum: number, a: any) => sum + (Number(a.balance) || 0), 0)
    : (accountsList.some((a: any) => getAccountCategory(a, classifications) === 'cash')
      ? accountsList.filter((a: any) => getAccountCategory(a, classifications) === 'cash').reduce((sum: number, a: any) => sum + Number(a.balance), 0)
      : 0);

  // Real Assets and Liabilities from connected accounts + Rental Property Portfolio
  const realBankAssets = accountsList.filter((a: any) => {
    const bal = Number(a.balance);
    if (bal <= 0) return false;
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    const c = (a.category || '').toLowerCase();
    // Exclude liabilities if misclassified
    if (t.includes('credit') || n.includes('credit card') || c === 'credit_card' || t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage')) {
      return false;
    }
    return true;
  }).reduce((sum: number, a: any) => sum + Number(a.balance), 0);

  const realBankLiabilities = Math.abs(accountsList.filter((a: any) => {
    const bal = Number(a.balance);
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    const c = (a.category || '').toLowerCase();
    if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage')) {
      return false;
    }
    return bal < 0 || t.includes('credit') || n.includes('card') || t.includes('rent') || n.includes('rent') || c.includes('rent');
  }).reduce((sum: number, a: any) => sum + Number(a.balance), 0));

  const realTotalAssets = realBankAssets + totalRentalValue;
  const realTotalLiabilities = realBankLiabilities + totalRentalLiabilities;
  const realNetWorth = realTotalAssets - realTotalLiabilities;

  // Unified computed metrics matching Breakdown cards across Demo and Live modes
  const computedTotalAssets = hasLiveAccounts ? realTotalAssets : (147500 + totalRentalValue);
  const computedTotalLiabilities = hasLiveAccounts ? realTotalLiabilities : (4800 + totalRentalLiabilities);
  const computedNetWorth = computedTotalAssets - computedTotalLiabilities;

  // Real primary checking and secondary savings accounts
  const checkingAcc = liquidAccounts.find((a: any) => (a.type || '').toLowerCase() === 'checking' || (a.name || '').toLowerCase().includes('check')) || liquidAccounts[0] || null;
  const savingsAcc = liquidAccounts.find((a: any) => ((a.type || '').toLowerCase() === 'savings' || (a.name || '').toLowerCase().includes('sav')) && a.id !== checkingAcc?.id) ||
    (liquidAccounts.length > 1 ? liquidAccounts.find((a: any) => a.id !== checkingAcc?.id) : null) || null;

  // Real investments accounts (Taxable brokerage only - excludes cash and retirement)
  const investAccounts = accountsList.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'investment_taxable';
  });
  const investTotal = investAccounts.reduce((sum: number, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0);

  // Real retirement accounts (Tax-sheltered 401k, IRA, Roth, Pension only)
  const retirementAccounts = accountsList.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'investment_retirement';
  });
  const retirementTotal = props.retirementTotalBalance || retirementAccounts.reduce((sum: number, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0);

  // Real monthly inflow (including rental property gross rent)
  const bankInflow = props.transactions.filter((t: any) => Number(t.amount) > 0).reduce((sum: number, t: any) => sum + Number(t.amount), 0);
  const realInflow = bankInflow + totalRentalMonthlyIncome;

  // Real spending
  const realSpending = props.totalSpending || Math.abs(props.transactions.filter((t: any) => Number(t.amount) < 0).reduce((sum: number, t: any) => sum + Number(t.amount), 0));

  switch (cardId) {
    // ----------------------------------------------------
    // OVERVIEW TAB CARDS
    // ----------------------------------------------------
    case 'ov_stat_networth': {
      const netWorthVal = computedNetWorth;
      const assetsVal = computedTotalAssets;
      const liabVal = computedTotalLiabilities;

      return (
        <div key="ov_stat_networth" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                <Wallet className="w-3.5 h-3.5 text-[#10B981]" />
              </div>
              <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>
                {getTitle('ov_stat_networth', 'Net Worth')}
              </span>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-[#10B981] border border-emerald-500/20 shrink-0">
              {isSimpleFinConnected ? (hasLiveAccounts ? 'Live Balance' : 'SimpleFIN Connected') : '+4.2% MoM'}
            </span>
          </div>

          <div className={clsx(isWide && isH1 ? "flex items-baseline justify-between" : "space-y-1")}>
            <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold tracking-tight text-[#F4F4F5]")}>
              ${netWorthVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {isH1 ? (
              <div className={clsx("text-[11px] truncate", THEME.textSecondary)}>
                Assets: ${assetsVal.toLocaleString(undefined, { maximumFractionDigits: 0 })} · Liab: -${liabVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            ) : null}
          </div>

          {!isH1 && (
            <div className="pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Total Assets (incl. Real Estate)</span>
                <span className="font-medium text-emerald-400">
                  ${assetsVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Total Liabilities & Expenses</span>
                <span className="font-medium text-[#F43F5E]">
                  -${liabVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              {isH3 || isH4 ? (
                <div className="pt-1.5 space-y-1">
                  <div className="flex justify-between text-[10px] text-[#71717A]">
                    <span>Goal: $600k</span>
                    <span>{Math.min(100, Math.max(0, (netWorthVal / 600000) * 100)).toFixed(1)}% achieved</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, Math.max(0, (netWorthVal / 600000) * 100))}%` }} />
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      );
    }

    case 'ov_stat_cash': {
      const cashVal = isSimpleFinConnected ? realLiquidCash : 12400;

      return (
        <div key="ov_stat_cash" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                <Banknote className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>
                {getTitle('ov_stat_cash', 'Cash Balance')}
              </span>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 shrink-0">
              Liquid
            </span>
          </div>

          <div className={clsx(isWide && isH1 ? "flex items-baseline justify-between" : "space-y-1")}>
            <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold tracking-tight text-[#F4F4F5]")}>
              ${cashVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {isH1 ? (
              <div className={clsx("text-[11px] truncate", THEME.textSecondary)}>
                {hasLiveAccounts && checkingAcc ? (
                  `${checkingAcc.name}: $${checkingAcc.balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}` +
                  (savingsAcc ? ` · ${savingsAcc.name}: $${savingsAcc.balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '')
                ) : (
                  isSimpleFinConnected ? 'No liquid cash accounts detected' : 'Connected Cash Accounts'
                )}
              </div>
            ) : null}
          </div>

          {!isH1 && (
            <div className="pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
              {hasLiveAccounts ? (
                <>
                  {checkingAcc && (
                    <div className="flex justify-between items-center text-[#A1A1AA]">
                      <span className="truncate max-w-[180px]">{checkingAcc.name}</span>
                      <span className="font-medium text-[#F4F4F5]">
                        ${checkingAcc.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {savingsAcc ? (
                    <div className="flex justify-between items-center text-[#A1A1AA]">
                      <span className="truncate max-w-[180px]">{savingsAcc.name}</span>
                      <span className="font-medium text-[#F4F4F5]">
                        ${savingsAcc.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  ) : (
                    <div className="flex justify-between items-center text-[#71717A] text-[11px]">
                      <span>Secondary Savings</span>
                      <span>Not linked</span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span>Primary Cash Account</span>
                    <span className="font-medium text-[#F4F4F5]">$0.00</span>
                  </div>
                  <div className="flex justify-between items-center text-[#71717A] text-[11px]">
                    <span>Secondary Savings</span>
                    <span>Not linked</span>
                  </div>
                </>
              )}
              {isH3 || isH4 ? (
                <div className="pt-1.5 flex items-center justify-between text-[11px] text-blue-300/80 bg-blue-500/10 px-2.5 py-1.5 rounded-lg border border-blue-500/20">
                  <span>Emergency Runway</span>
                  <span className="font-semibold">
                    {realSpending > 0 ? (cashVal / (realSpending || 1)).toFixed(1) : '—'} Months
                  </span>
                </div>
              ) : null}
            </div>
          )}
        </div>
      );
    }

    case 'ov_stat_investments': {
      const displayTotal = isSimpleFinConnected ? investTotal : 85100;

      return (
        <div key="ov_stat_investments" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                <LineChart className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>
                {getTitle('ov_stat_investments', 'Investments')}
              </span>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
              {isSimpleFinConnected ? (investAccounts.length > 0 ? `${investAccounts.length} Connected` : 'Not Linked') : '+14.5% YTD'}
            </span>
          </div>

          <div className={clsx(isWide && isH1 ? "flex items-baseline justify-between" : "space-y-1")}>
            <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold tracking-tight text-[#F4F4F5]")}>
              ${displayTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {isH1 ? (
              <div className={clsx("text-[11px] truncate", THEME.textSecondary)}>
                {isSimpleFinConnected
                  ? (investAccounts.length > 0 ? investAccounts.map(a => `${a.name}: $${(a.balance/1000).toFixed(1)}k`).join(' · ') : 'No investment accounts connected')
                  : 'Vanguard: $62.5k · Fidelity: $22.6k'}
              </div>
            ) : null}
          </div>

          {!isH1 && (
            <div className="pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
              {isSimpleFinConnected ? (
                investAccounts.length > 0 ? (
                  investAccounts.slice(0, 3).map(a => (
                    <div key={a.id} className="flex justify-between items-center text-[#A1A1AA]">
                      <span className="truncate max-w-[180px]">{a.name}</span>
                      <span className="font-medium text-[#F4F4F5]">${Number(a.balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-[11px] text-zinc-400 py-1">
                    No brokerage or investment accounts linked in SimpleFIN.
                  </div>
                )
              ) : (
                <>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span>Vanguard Brokerage</span>
                    <span className="font-medium text-[#F4F4F5]">$62,500.00</span>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span>Fidelity Individual</span>
                    <span className="font-medium text-[#F4F4F5]">$22,600.00</span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      );
    }

    case 'ov_stat_retirement': {
      const retAccounts = props.filteredRetirementAccounts || [];
      const retTotal = props.retirementTotalBalance || 0;
      const displayTotal = isSimpleFinConnected ? retTotal : 45000;

      return (
        <div key="ov_stat_retirement" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
                <PiggyBank className="w-3.5 h-3.5 text-purple-400" />
              </div>
              <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>
                {getTitle('ov_stat_retirement', 'Retirement')}
              </span>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 shrink-0">
              {isSimpleFinConnected ? (retAccounts.length > 0 ? `${retAccounts.length} Linked` : 'Not Linked') : 'Tax-Advantaged'}
            </span>
          </div>

          <div className={clsx(isWide && isH1 ? "flex items-baseline justify-between" : "space-y-1")}>
            <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold tracking-tight text-[#F4F4F5]")}>
              ${displayTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {isH1 ? (
              <div className={clsx("text-[11px] truncate", THEME.textSecondary)}>
                {isSimpleFinConnected
                  ? (retAccounts.length > 0 ? retAccounts.map((a: any) => `${a.name}: $${(a.balance/1000).toFixed(1)}k`).join(' · ') : 'No retirement accounts connected')
                  : '401(k): $30k · IRA: $12k · HSA: $3k'}
              </div>
            ) : null}
          </div>

          {!isH1 && (
            <div className="pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
              {isSimpleFinConnected ? (
                retAccounts.length > 0 ? (
                  retAccounts.slice(0, 3).map((a: any) => (
                    <div key={a.id} className="flex justify-between items-center text-[#A1A1AA]">
                      <span className="truncate max-w-[180px]">{a.name}</span>
                      <span className="font-medium text-[#F4F4F5]">${Number(a.balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-[11px] text-zinc-400 py-1">
                    No 401(k), 403(b), or IRA accounts found in SimpleFIN.
                  </div>
                )
              ) : (
                <>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span>Employer 401(k)</span>
                    <span className="font-medium text-[#F4F4F5]">$30,000.00</span>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span>Roth IRA</span>
                    <span className="font-medium text-[#F4F4F5]">$12,000.00</span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      );
    }

    case 'ov_stat_inflow': {
      const inflowVal = isSimpleFinConnected ? realInflow : (6200 + totalRentalMonthlyIncome);

      return (
        <div key="ov_stat_inflow" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                <ArrowDownCircle className="w-3.5 h-3.5 text-[#10B981]" />
              </div>
              <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>
                {getTitle('ov_stat_inflow', 'Monthly Inflow')}
              </span>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-[#10B981] border border-emerald-500/20 shrink-0">
              Salary + Rental Income
            </span>
          </div>

          <div className={clsx(isWide && isH1 ? "flex items-baseline justify-between" : "space-y-1")}>
            <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold tracking-tight text-[#10B981]")}>
              +${inflowVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {isH1 ? (
              <div className={clsx("text-[11px] truncate", THEME.textSecondary)}>
                Includes ${totalRentalMonthlyIncome.toLocaleString()}/mo gross rental property income
              </div>
            ) : null}
          </div>

          {!isH1 && (
            <div className="pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Total Monthly Inflow</span>
                <span className="font-medium text-emerald-400">
                  +${inflowVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Rental Property Income</span>
                <span className="font-medium text-sky-400">
                  +${totalRentalMonthlyIncome.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo
                </span>
              </div>
            </div>
          )}
        </div>
      );
    }

    case 'ov_stat_spending': {
      const topCat1 = props.spendingData[0];
      const topCat2 = props.spendingData[1];

      return (
        <div key="ov_stat_spending" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-rose-500/10 flex items-center justify-center shrink-0">
                <ArrowUpCircle className="w-3.5 h-3.5 text-[#F43F5E]" />
              </div>
              <span className={clsx("text-xs md:text-sm font-medium truncate", THEME.textSecondary)}>
                {getTitle('ov_stat_spending', 'Monthly Spending')}
              </span>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-[#F43F5E] border border-rose-500/20 shrink-0">
              Expenses
            </span>
          </div>

          <div className={clsx(isWide && isH1 ? "flex items-baseline justify-between" : "space-y-1")}>
            <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold tracking-tight text-[#F43F5E]")}>
              -${realSpending.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {isH1 ? (
              <div className={clsx("text-[11px] truncate", THEME.textSecondary)}>
                {topCat1 ? `${topCat1.name}: -$${topCat1.value.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : 'Current Month Spending'}
              </div>
            ) : null}
          </div>

          {!isH1 && (
            <div className="pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
              {topCat1 && (
                <div className="flex justify-between items-center text-[#A1A1AA]">
                  <span className="truncate max-w-[180px]">{topCat1.name}</span>
                  <span className="font-medium text-[#F43F5E]">
                    -${topCat1.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}
              {topCat2 && (
                <div className="flex justify-between items-center text-[#A1A1AA]">
                  <span className="truncate max-w-[180px]">{topCat2.name}</span>
                  <span className="font-medium text-[#F43F5E]">
                    -${topCat2.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}
              {!topCat1 && (
                <div className="flex justify-between items-center text-[#71717A] text-[11px]">
                  <span>Tracked Outflows</span>
                  <span>$0.00</span>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    // Legacy grouped fallback
    case 'ov_metrics': {
      const netWorthVal = isSimpleFinConnected ? realNetWorth : 144500;
      const cashVal = isSimpleFinConnected ? realLiquidCash : 12400;
      const displayInvest = isSimpleFinConnected ? investTotal : 85100;
      const displayRet = isSimpleFinConnected ? props.retirementTotalBalance : 45000;
      const displayInflow = isSimpleFinConnected ? realInflow : 6200;

      return (
        <div key="ov_metrics" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 w-full h-full">
            <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A] flex flex-col justify-between">
              <span className="text-[11px] text-[#A1A1AA]">Net Worth</span>
              <span className="text-base font-semibold text-[#F4F4F5]">${(netWorthVal / 1000).toFixed(1)}k</span>
            </div>
            <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A] flex flex-col justify-between">
              <span className="text-[11px] text-[#A1A1AA]">Cash</span>
              <span className="text-base font-semibold text-[#F4F4F5]">${(cashVal / 1000).toFixed(1)}k</span>
            </div>
            <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A] flex flex-col justify-between">
              <span className="text-[11px] text-[#A1A1AA]">Investments</span>
              <span className="text-base font-semibold text-[#F4F4F5]">${(displayInvest / 1000).toFixed(1)}k</span>
            </div>
            <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A] flex flex-col justify-between">
              <span className="text-[11px] text-[#A1A1AA]">Retirement</span>
              <span className="text-base font-semibold text-[#F4F4F5]">${(displayRet / 1000).toFixed(1)}k</span>
            </div>
            <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A] flex flex-col justify-between">
              <span className="text-[11px] text-[#A1A1AA]">Inflow</span>
              <span className="text-base font-semibold text-emerald-400">+${(displayInflow / 1000).toFixed(1)}k</span>
            </div>
            <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A] flex flex-col justify-between">
              <span className="text-[11px] text-[#A1A1AA]">Spending</span>
              <span className="text-base font-semibold text-[#F43F5E]">-${(realSpending / 1000).toFixed(1)}k</span>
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
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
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
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={isSimpleFinConnected}
          classifications={classifications}
          setActiveTab={props.setActiveTab}
        />
      );

    case 'ov_spending_category': {
      const hoveredItem = props.hoveredCategory
        ? props.spendingData.find((d) => d.name === props.hoveredCategory)
        : null;

      const hoveredIndex = hoveredItem ? props.spendingData.indexOf(hoveredItem) : -1;
      const hoveredColor = hoveredIndex !== -1 ? props.PIE_COLORS[hoveredIndex % props.PIE_COLORS.length] : '#10B981';

      // Optimized padding to maximize chart and text viewing area without clipping
      const effectivePadding = isH4
        ? "p-4 sm:p-5"
        : isH3
        ? "p-3.5 sm:p-4"
        : padding;

      return (
        <div
          key="ov_spending_category"
          className={clsx("w-full h-full flex flex-col select-text", effectivePadding)}
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 shrink-0 mb-2">
            <div className="min-w-0">
              <h3 className="font-semibold text-sm sm:text-base leading-snug text-[#F4F4F5]">
                {props.currentMonthName} Spending by Category
              </h3>
              <p className={clsx("text-xs mt-0.5", THEME.textSecondary)}>
                Total Spend: ${props.totalSpending.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <button
              onClick={() => props.setActiveTab('spending')}
              className="text-xs text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors flex items-center gap-1 shrink-0"
            >
              <span>Analysis</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          {/* Dynamic Content based on Height & Width and Mobile vs Desktop */}
          {isMobile ? (
            /* MOBILE VIEW: Horizontal chart modeled after Total Assets + Categories at top */
            isH1 ? (
              <div className="flex flex-col justify-between w-full flex-1 min-h-0 my-auto gap-2">
                <div className="grid grid-cols-2 gap-1.5 w-full">
                  {props.spendingData.slice(0, 4).map((entry, idx) => {
                    const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                    return (
                      <div key={entry.name} className="flex flex-col justify-center bg-[#18181B] px-2 py-1 rounded-md border border-[#27272A] text-xs">
                        <div className="flex items-center gap-1.5 min-w-0 w-full">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: props.PIE_COLORS[idx % props.PIE_COLORS.length] }}
                          />
                          <span className="text-[#A1A1AA] text-[11px] truncate font-medium">{entry.name}</span>
                        </div>
                        <div className="flex items-center gap-1 pl-3 mt-0.5">
                          <span className="font-semibold text-[#F4F4F5] text-[11px] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                          <span className="text-[10px] text-[#71717A] font-mono">({pct.toFixed(0)}%)</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="w-full h-3 rounded-lg overflow-hidden flex bg-[#27272A] gap-0.5 shrink-0">
                  {props.spendingData.map((entry, idx) => {
                    const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                    return (
                      <div
                        key={entry.name}
                        style={{ width: `${pct}%`, backgroundColor: props.PIE_COLORS[idx % props.PIE_COLORS.length] }}
                        className="h-full hover:opacity-80 transition-opacity cursor-pointer"
                        title={`${entry.name}: $${entry.value} (${pct.toFixed(0)}%)`}
                        onMouseEnter={() => props.setHoveredCategory(entry.name)}
                        onMouseLeave={() => props.setHoveredCategory(null)}
                      />
                    );
                  })}
                </div>
              </div>
            ) : isH2 ? (
              <div className="flex flex-col w-full flex-1 min-h-0 justify-between gap-2.5 py-1">
                <div className="w-full grid grid-cols-2 gap-1.5 shrink-0">
                  {props.spendingData.slice(0, 4).map((entry, idx) => {
                    const color = props.PIE_COLORS[idx % props.PIE_COLORS.length];
                    const percentage = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0';
                    const isHovered = props.hoveredCategory === entry.name;
                    return (
                      <div
                        key={entry.name}
                        onMouseEnter={() => props.setHoveredCategory(entry.name)}
                        onMouseLeave={() => props.setHoveredCategory(null)}
                        className={clsx(
                          "flex flex-col justify-center p-1.5 px-2 rounded-xl border transition-all cursor-pointer text-xs min-w-0",
                          isHovered ? "bg-[#27272A] border-[#3F3F46] ring-1 ring-white/10" : "bg-[#18181B]/80 border-[#27272A]/70 hover:bg-[#27272A]/50"
                        )}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 w-full">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                          <span className="font-medium text-[#F4F4F5] text-xs leading-tight truncate">{entry.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 pl-3.5 mt-0.5">
                          <span className="font-semibold text-xs text-[#F4F4F5] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                          <span className="text-[10px] text-[#A1A1AA] font-mono">({percentage}%)</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden mt-1">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(4, Number(percentage)))}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="w-full flex flex-col gap-1.5 shrink-0">
                  <div className="w-full h-7 sm:h-8 rounded-xl overflow-hidden flex bg-[#27272A] gap-0.5 p-0.5 border border-[#3F3F46]/50">
                    {props.spendingData.map((entry, idx) => {
                      const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                      const color = props.PIE_COLORS[idx % props.PIE_COLORS.length];
                      const isHovered = props.hoveredCategory === entry.name;
                      return (
                        <div
                          key={entry.name}
                          style={{ width: `${pct}%`, backgroundColor: color }}
                          className={clsx(
                            "h-full transition-all cursor-pointer relative flex items-center justify-center overflow-hidden rounded-sm",
                            props.hoveredCategory && !isHovered ? "opacity-35" : "opacity-100 hover:brightness-110",
                            isHovered && "ring-2 ring-white z-10"
                          )}
                          title={`${entry.name}: $${entry.value.toLocaleString()} (${pct.toFixed(1)}%)`}
                          onMouseEnter={() => props.setHoveredCategory(entry.name)}
                          onMouseLeave={() => props.setHoveredCategory(null)}
                        >
                          {pct > 16 && (
                            <span className="text-[9px] font-bold text-white drop-shadow truncate px-0.5">
                              {pct.toFixed(0)}%
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] px-0.5">
                    {hoveredItem ? (
                      <>
                        <span className="font-semibold truncate" style={{ color: hoveredColor }}>
                          {hoveredItem.name}
                        </span>
                        <span className="font-mono text-zinc-200">
                          ${hoveredItem.value.toLocaleString()} ({props.totalSpending > 0 ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(1) : 0}%)
                        </span>
                      </>
                    ) : (
                      <>
                        <span>Horizontal Category Breakdown</span>
                        <span className="font-mono text-zinc-300">{props.spendingData.length} categories</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* MOBILE VIEW Height 3 & 4: Categories on Top + Horizontal Segmented Breakdown Bar at Bottom */
              <div className="flex flex-col w-full flex-1 min-h-0 justify-between gap-3 py-1">
                {/* Categories at Top: 2-column side by side arrangement */}
                <div className="w-full flex-1 min-h-0 overflow-hidden pr-0.5 space-y-2">
                  <div className="w-full grid grid-cols-2 gap-2">
                    {props.spendingData.slice(0, isH4 ? 10 : isH3 ? 6 : props.spendingData.length).map((entry, idx) => {
                      const color = props.PIE_COLORS[idx % props.PIE_COLORS.length];
                      const percentage = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0';
                      const isHovered = props.hoveredCategory === entry.name;
                      return (
                        <div
                          key={entry.name}
                          onMouseEnter={() => props.setHoveredCategory(entry.name)}
                          onMouseLeave={() => props.setHoveredCategory(null)}
                          className={clsx(
                            "flex flex-col justify-between p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer min-w-0",
                            isHovered
                              ? "bg-[#27272A] border-[#3F3F46] ring-1 ring-white/10"
                              : "bg-[#18181B]/80 border-[#27272A]/70 hover:bg-[#27272A]/50"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0 w-full">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <span className="font-medium text-[#F4F4F5] text-xs sm:text-sm leading-snug truncate">{entry.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 pl-4.5 mt-1 text-xs">
                            <span className="font-semibold text-xs sm:text-sm text-[#F4F4F5] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                            <span className="text-[11px] text-[#A1A1AA] font-mono">({percentage}%)</span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#27272A] overflow-hidden mt-1.5">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(3, Number(percentage)))}%`, backgroundColor: color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Horizontal Segmented Bar at Bottom */}
                <div className="w-full flex flex-col gap-1.5 shrink-0">
                  <div className={clsx(
                    "w-full overflow-hidden flex bg-[#27272A] gap-0.5 p-1 border border-[#3F3F46]/50 shadow-inner",
                    isH4 ? "h-11 sm:h-12 rounded-2xl" : "h-9 sm:h-10 rounded-xl"
                  )}>
                    {props.spendingData.map((entry, idx) => {
                      const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                      const color = props.PIE_COLORS[idx % props.PIE_COLORS.length];
                      const isHovered = props.hoveredCategory === entry.name;
                      return (
                        <div
                          key={entry.name}
                          style={{ width: `${pct}%`, backgroundColor: color }}
                          className={clsx(
                            "h-full transition-all cursor-pointer relative flex items-center justify-center overflow-hidden rounded",
                            props.hoveredCategory && !isHovered ? "opacity-35" : "opacity-100 hover:brightness-110",
                            isHovered && "ring-2 ring-white z-10"
                          )}
                          title={`${entry.name}: $${entry.value.toLocaleString()} (${pct.toFixed(1)}%)`}
                          onMouseEnter={() => props.setHoveredCategory(entry.name)}
                          onMouseLeave={() => props.setHoveredCategory(null)}
                        >
                          {pct > 12 && (
                            <div className="flex flex-col items-center justify-center leading-none px-1 text-center pointer-events-none">
                              <span className="text-[10px] sm:text-xs font-bold text-white drop-shadow truncate max-w-full">
                                {pct.toFixed(0)}%
                              </span>
                              {pct > 22 && isH4 && (
                                <span className="text-[9px] text-white/90 truncate max-w-full font-medium">
                                  {entry.name}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-xs px-1">
                    {hoveredItem ? (
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: hoveredColor }} />
                        <span className="font-semibold text-[#F4F4F5] truncate">{hoveredItem.name}:</span>
                        <span className="font-mono text-white font-bold">${hoveredItem.value.toLocaleString()}</span>
                        <span className="text-[#A1A1AA] font-mono">({props.totalSpending > 0 ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(1) : 0}%)</span>
                      </div>
                    ) : (
                      <span className="text-[#A1A1AA]">
                        Hover over segments or categories to inspect breakdown
                      </span>
                    )}
                    <span className="text-[#71717A] text-[11px] font-mono shrink-0 ml-2">
                      ${Math.round(props.totalSpending).toLocaleString()} Total
                    </span>
                  </div>
                </div>
              </div>
            )
          ) : (
            /* NON-MOBILE VIEW: Categories on LEFT (Single Column) + Classic Recharts Donut Pie on RIGHT */
            isH1 ? (
              <div className="flex flex-row items-center justify-between gap-3 w-full flex-1 min-h-0 my-auto">
                <div className="w-1/2 flex flex-col gap-1.5 min-w-0">
                  {props.spendingData.slice(0, 3).map((entry, idx) => {
                    const pct = props.totalSpending > 0 ? (entry.value / props.totalSpending) * 100 : 0;
                    return (
                      <div key={entry.name} className="flex items-center justify-between bg-[#18181B] px-2 py-1 rounded-md border border-[#27272A] text-xs min-w-0 gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: props.PIE_COLORS[idx % props.PIE_COLORS.length] }}
                          />
                          <span className="text-[#A1A1AA] text-[11px] truncate font-medium">{entry.name}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-semibold text-[#F4F4F5] text-[11px] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                          <span className="text-[10px] text-[#71717A] font-mono">({pct.toFixed(0)}%)</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="w-1/2 h-full min-h-[60px] relative flex items-center justify-center shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 1, right: 1, bottom: 1, left: 1 }}>
                      <Pie
                        data={props.spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius="50%"
                        outerRadius="80%"
                        paddingAngle={2}
                        dataKey="value"
                        nameKey="name"
                        stroke="#18181B"
                        strokeWidth={1}
                        isAnimationActive={false}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) props.setHoveredCategory(String(data.name));
                        }}
                        onMouseLeave={() => props.setHoveredCategory(null)}
                      >
                        {props.spendingData.map((entry, index) => (
                          <Cell
                            key={`cell-h1-${index}`}
                            fill={props.PIE_COLORS[index % props.PIE_COLORS.length]}
                            opacity={props.hoveredCategory && props.hoveredCategory !== entry.name ? 0.35 : 1}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '6px', color: '#F4F4F5', fontSize: '10px' }}
                        formatter={(val: number) => [`$${val.toLocaleString()}`, 'Amount']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                    <span className="text-[9px] font-bold text-[#F4F4F5] leading-none">
                      ${Math.round(props.totalSpending).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            ) : isH2 ? (
              <div className="w-full flex-1 min-h-0 flex flex-row items-center justify-between gap-3 py-1">
                {/* Categories on the Left Side - Single Column */}
                <div className="w-1/2 h-full flex flex-col justify-center overflow-hidden pr-1">
                  <div className="flex flex-col gap-1.5 w-full">
                    {props.spendingData.slice(0, 5).map((entry, idx) => {
                      const color = props.PIE_COLORS[idx % props.PIE_COLORS.length];
                      const percentage = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0';
                      const isHovered = props.hoveredCategory === entry.name;
                      return (
                        <div
                          key={entry.name}
                          onMouseEnter={() => props.setHoveredCategory(entry.name)}
                          onMouseLeave={() => props.setHoveredCategory(null)}
                          className={clsx(
                            "flex items-center justify-between p-1.5 px-2 rounded-xl border transition-all cursor-pointer text-xs min-w-0 gap-2",
                            isHovered ? "bg-[#27272A] border-[#3F3F46] ring-1 ring-white/10" : "bg-[#18181B]/80 border-[#27272A]/70 hover:bg-[#27272A]/50"
                          )}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <span className="font-medium text-[#F4F4F5] text-xs leading-tight truncate">{entry.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-semibold text-xs text-[#F4F4F5] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                            <span className="text-[10px] text-[#A1A1AA] font-mono">({percentage}%)</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Pie graph on the Right Side */}
                <div className="w-1/2 h-full min-h-[110px] relative flex items-center justify-center shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
                      <Pie
                        data={props.spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius="58%"
                        outerRadius="82%"
                        paddingAngle={2.5}
                        dataKey="value"
                        nameKey="name"
                        stroke="#18181B"
                        strokeWidth={2}
                        isAnimationActive={false}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) props.setHoveredCategory(String(data.name));
                        }}
                        onMouseLeave={() => props.setHoveredCategory(null)}
                      >
                        {props.spendingData.map((entry, index) => (
                          <Cell
                            key={`cell-h2-${index}`}
                            fill={props.PIE_COLORS[index % props.PIE_COLORS.length]}
                            opacity={props.hoveredCategory && props.hoveredCategory !== entry.name ? 0.35 : 1}
                            stroke={props.hoveredCategory === entry.name ? '#FFFFFF' : '#18181B'}
                            strokeWidth={props.hoveredCategory === entry.name ? 2 : 1}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '8px', color: '#F4F4F5' }}
                        formatter={(val: number) => [`$${val.toLocaleString()}`, 'Amount']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  {/* Center text inside Donut */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                    {hoveredItem ? (
                      <div className="flex flex-col items-center justify-center">
                        <span
                          className="text-[10px] font-semibold uppercase leading-snug px-1 text-center whitespace-normal"
                          style={{ color: hoveredColor }}
                        >
                          {hoveredItem.name}
                        </span>
                        <span className="text-sm font-bold text-[#F4F4F5] whitespace-nowrap leading-none my-0.5">
                          ${hoveredItem.value.toLocaleString()}
                        </span>
                        <span className="text-[9px] text-[#A1A1AA] leading-none whitespace-nowrap">
                          {props.totalSpending > 0 ? ((hoveredItem.value / props.totalSpending) * 100).toFixed(0) : 0}%
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-[9px] text-[#A1A1AA] uppercase tracking-wider font-medium leading-snug whitespace-nowrap">
                          Total
                        </span>
                        <span className="text-sm font-bold text-[#F4F4F5] whitespace-nowrap leading-none my-0.5">
                          ${Math.round(props.totalSpending).toLocaleString()}
                        </span>
                        <span className="text-[9px] text-[#71717A] leading-none whitespace-nowrap">
                          {props.spendingData.length} cats
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* Height 3 & 4: Categories on LEFT (Single Column) + Classic Pie Chart on RIGHT */
              <div className="w-full flex-1 min-h-0 flex flex-row items-center justify-between gap-4 py-1">
                {/* Categories on the Left Side: Single Column scrollable list with percentage & value */}
                <div className="w-1/2 h-full min-h-0 overflow-hidden pr-1.5 flex flex-col justify-start py-2">
                  <div className="flex flex-col gap-2 w-full">
                    {props.spendingData.slice(0, isH4 ? 8 : isH3 ? 5 : props.spendingData.length).map((entry, idx) => {
                      const color = props.PIE_COLORS[idx % props.PIE_COLORS.length];
                      const percentage = props.totalSpending > 0 ? ((entry.value / props.totalSpending) * 100).toFixed(1) : '0';
                      const isHovered = props.hoveredCategory === entry.name;
                      return (
                        <div
                          key={entry.name}
                          onMouseEnter={() => props.setHoveredCategory(entry.name)}
                          onMouseLeave={() => props.setHoveredCategory(null)}
                          className={clsx(
                            "flex items-center justify-between p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer min-w-0 gap-2",
                            isHovered
                              ? "bg-[#27272A] border-[#3F3F46] ring-1 ring-white/10"
                              : "bg-[#18181B]/80 border-[#27272A]/70 hover:bg-[#27272A]/50"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <span className="font-medium text-[#F4F4F5] text-xs sm:text-sm leading-snug truncate">{entry.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 text-xs">
                            <span className="font-semibold text-xs sm:text-sm text-[#F4F4F5] whitespace-nowrap">${entry.value.toLocaleString()}</span>
                            <span className="text-[11px] text-[#A1A1AA] font-mono">({percentage}%)</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Pie Chart on the Right Side */}
                <div className="w-1/2 h-full min-h-[160px] sm:min-h-[200px] relative flex items-center justify-center shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
                      <Pie
                        data={props.spendingData}
                        cx="50%"
                        cy="50%"
                        innerRadius="58%"
                        outerRadius="82%"
                        paddingAngle={2.5}
                        dataKey="value"
                        nameKey="name"
                        stroke="#18181B"
                        strokeWidth={2}
                        isAnimationActive={false}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) props.setHoveredCategory(String(data.name));
                        }}
                        onMouseLeave={() => props.setHoveredCategory(null)}
                      >
                        {props.spendingData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={props.PIE_COLORS[index % props.PIE_COLORS.length]}
                            opacity={props.hoveredCategory && props.hoveredCategory !== entry.name ? 0.35 : 1}
                            stroke={props.hoveredCategory === entry.name ? '#FFFFFF' : '#18181B'}
                            strokeWidth={props.hoveredCategory === entry.name ? 2.5 : 1.5}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '8px', color: '#F4F4F5' }}
                        formatter={(val: number) => [`$${val.toLocaleString()}`, 'Amount']}
                      />
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Center text inside Donut */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                    {hoveredItem ? (
                      <div className="flex flex-col items-center justify-center">
                        <span
                          className={clsx(
                            "font-semibold uppercase tracking-wider leading-snug px-1 text-center whitespace-normal",
                            isH4 ? "text-xs sm:text-sm" : "text-[10px] sm:text-xs"
                          )}
                          style={{ color: hoveredColor }}
                        >
                          {hoveredItem.name}
                        </span>
                        <span className={clsx(
                          "font-bold text-[#F4F4F5] tracking-tight whitespace-nowrap leading-none my-1",
                          isH4
                            ? (isWide ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")
                            : (isWide ? "text-xl sm:text-2xl" : "text-lg sm:text-xl")
                        )}>
                          ${hoveredItem.value.toLocaleString()}
                        </span>
                        <span
                          className={clsx(
                            "font-medium px-2 py-0.5 rounded-full border leading-tight whitespace-nowrap",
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
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center">
                        <span className={clsx(
                          "text-[#A1A1AA] uppercase tracking-wider font-medium leading-snug whitespace-nowrap",
                          isH4 ? "text-xs sm:text-sm" : "text-[10px] sm:text-xs"
                        )}>
                          {props.currentMonthName || 'Monthly'} Total
                        </span>
                        <span className={clsx(
                          "font-bold text-[#F4F4F5] tracking-tight whitespace-nowrap leading-none my-1",
                          isH4
                            ? (isWide ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")
                            : (isWide ? "text-xl sm:text-2xl" : "text-lg sm:text-xl")
                        )}>
                          ${Math.round(props.totalSpending).toLocaleString()}
                        </span>
                        <span className={clsx(
                          "text-[#71717A] font-medium leading-tight whitespace-nowrap",
                          isH4 ? "text-xs" : "text-[10px]"
                        )}>
                          {props.spendingData.length} Categories
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      );
    }

    case 'ov_recent_activity': {
      const itemsToShow = isH1 ? 2 : isH2 ? 3 : isH3 ? 4 : 6;
      const displayTx = props.transactions.length > 0 ? props.transactions.slice(0, itemsToShow) : [
        { id: 'm1', description: 'Whole Foods Market', date: new Date().toISOString(), category: 'Groceries', amount: -145.20 },
        { id: 'm2', description: 'Tech Corp Payroll', date: new Date().toISOString(), category: 'Income', amount: 2900.00 },
        { id: 'm3', description: 'Netflix Subscription', date: new Date().toISOString(), category: 'Entertainment', amount: -15.49 },
        { id: 'm4', description: 'Uber Rides', date: new Date().toISOString(), category: 'Transport', amount: -24.50 },
      ].slice(0, itemsToShow);

      return (
        <div key="ov_recent_activity" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex justify-between items-center mb-2 shrink-0">
            <div>
              <h3 className="font-semibold text-sm sm:text-base leading-tight text-[#F4F4F5]">
                {getTitle('ov_recent_activity', 'Recent Activity')}
              </h3>
              <p className={clsx("text-xs mt-0.5", THEME.textSecondary)}>Verified ledger records</p>
            </div>
            <button onClick={() => props.setActiveTab('cash')} className="text-xs text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors shrink-0">
              View All
            </button>
          </div>

          <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden my-auto">
            {displayTx.map((tx, idx) => {
              const cleanName = cleanTransactionName(tx.description);
              const smartDate = formatSmartDate(tx.date);
              const isPositive = tx.amount > 0;
              return (
                <div key={tx.id || idx} className="flex items-center justify-between p-2 rounded-xl bg-[#18181B]/60 border border-[#27272A]/70 hover:bg-[#27272A]/40 transition-colors">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-[#27272A] shrink-0">
                      {isPositive ? (
                        <ArrowDownCircle className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <ArrowRightLeft className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-xs sm:text-sm truncate text-[#F4F4F5]">{cleanName}</div>
                      <div className="text-[10px] text-[#A1A1AA] truncate">
                        {smartDate}
                      </div>
                    </div>
                  </div>
                  <div className={clsx("text-xs sm:text-sm font-semibold shrink-0 pl-2 font-mono", isPositive ? "text-[#10B981]" : "text-[#F4F4F5]")}>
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
          THEME={THEME}
          accounts={props.accounts}
          isSimpleFinConnected={isSimpleFinConnected}
          customTitles={props.customTitles}
          rentalProperties={rentalPropsList}
          rentalExpenses={props.rentalExpenses}
          computedNetWorth={computedNetWorth}
          computedTotalAssets={computedTotalAssets}
          computedTotalLiabilities={computedTotalLiabilities}
        />
      );

    case 'nw_assets_liabilities_history': {
      return (
        <AssetsLiabilitiesHistoryCard
          key="nw_assets_liabilities_history"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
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
        />
      );
    }

    // ----------------------------------------------------
    // CASH TAB CARDS
    // ----------------------------------------------------
    case 'cash_stat_total_balance':
      return renderCardComponent('ov_stat_cash', props, cardHeight, cardWidth);

    case 'cash_group_combined':
      return renderCardComponent('ov_group_cash', props, cardHeight, cardWidth);

    case 'cash_card_chase_checking': {
      const chkBalance = checkingAcc ? checkingAcc.balance : (hasLiveAccounts ? 0 : 8450);
      const chkTitle = getTitle('cash_card_chase_checking', checkingAcc?.name || 'Primary Cash Account');
      const chkOrg = checkingAcc?.orgName || (hasLiveAccounts ? 'Live Synced' : 'Cash Account');

      return (
        <div key="cash_card_chase_checking" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>{chkTitle}</span>
              <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold text-[#F4F4F5] mt-0.5")}>
                ${chkBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4 text-blue-400" />
            </div>
          </div>

          {isH1 ? (
            <div className="text-[11px] text-[#A1A1AA] truncate">
              {chkOrg} · Active liquidity
            </div>
          ) : (
            <div className="space-y-1.5 pt-2 border-t border-[#27272A]/80 text-xs">
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Status</span>
                <span className="text-emerald-400 font-medium">{hasLiveAccounts ? 'Active & Synchronized' : 'Ready to Sync'}</span>
              </div>
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Institution</span>
                <span className="text-[#F4F4F5] font-medium">{chkOrg}</span>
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
        <div key="cash_card_ally_savings" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>{savTitle}</span>
                <span className={clsx("text-[10px] font-semibold px-1.5 py-0.2 rounded border", isLinked ? "bg-purple-500/10 text-purple-400 border-purple-500/20" : "bg-zinc-800 text-zinc-400 border-zinc-700")}>
                  {isLinked ? (savingsAcc?.type === 'savings' ? 'Savings' : 'Linked') : 'Not Synced'}
                </span>
              </div>
              <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold text-[#F4F4F5] mt-0.5")}>
                ${savBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4 text-purple-400" />
            </div>
          </div>

          {isH1 ? (
            <div className="text-[11px] text-[#A1A1AA] truncate">
              {isLinked ? 'Emergency liquidity cushion' : 'No secondary savings account linked'}
            </div>
          ) : (
            <div className="space-y-1.5 pt-2 border-t border-[#27272A]/80 text-xs">
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Status</span>
                <span className={clsx("font-medium", isLinked ? "text-emerald-400" : "text-zinc-500")}>
                  {isLinked ? 'Synchronized' : 'None Detected'}
                </span>
              </div>
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Institution</span>
                <span className="text-[#F4F4F5] font-medium">{savingsAcc?.orgName || (isLinked ? 'Bank' : 'Connect via SimpleFIN')}</span>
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
        />
      );
    }

    case 'cash_recent_transactions': {
      const itemsToShow = isH1 ? 2 : isH2 ? 3 : isH3 ? 5 : 8;
      const txs = props.transactions.slice(0, itemsToShow);

      return (
        <div key="cash_recent_transactions" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between mb-2 shrink-0">
            <div>
              <h3 className="font-semibold text-sm sm:text-base text-[#F4F4F5]">
                {getTitle('cash_recent_transactions', 'Recent Cash Transactions')}
              </h3>
              <p className={clsx("text-xs mt-0.5", THEME.textSecondary)}>
                Showing {Math.min(itemsToShow, props.transactions.length)} cleared records
              </p>
            </div>
            <button
              onClick={() => props.setIsCashExpanded(!props.isCashExpanded)}
              className="text-xs text-[#A1A1AA] hover:text-[#F4F4F5] px-2 py-1 rounded bg-[#27272A]/50 border border-[#27272A]"
            >
              {props.isCashExpanded ? 'Collapse' : 'Expand'}
            </button>
          </div>

          <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden my-auto">
            {txs.map((tx, idx) => {
              const cleanName = cleanTransactionName(tx.description);
              const smartDate = formatSmartDate(tx.date);
              const isPositive = tx.amount > 0;
              return (
                <div key={tx.id || idx} className="flex items-center justify-between p-2 rounded-xl bg-[#18181B]/60 border border-[#27272A]/70">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-[#27272A] shrink-0">
                      {isPositive ? (
                        <ArrowDownCircle className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <ArrowRightLeft className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="font-medium text-xs truncate block text-[#F4F4F5]">{cleanName}</span>
                      <span className="text-[10px] text-[#A1A1AA] block">{smartDate}</span>
                    </div>
                  </div>
                  <span className={clsx("text-xs font-semibold shrink-0 pl-2 font-mono", isPositive ? "text-[#10B981]" : "text-[#F4F4F5]")}>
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
      return renderCardComponent('ov_stat_investments', props, cardHeight, cardWidth);

    case 'inv_group_combined':
      return renderCardComponent('ov_group_investments', props, cardHeight, cardWidth);

    case 'inv_card_vanguard': {
      const vgAcc = accountsList.find((a: any) => (a.name || '').toLowerCase().includes('vanguard') || (a.orgName || '').toLowerCase().includes('vanguard'));
      const isLinked = Boolean(vgAcc);
      const vgBal = vgAcc ? Number(vgAcc.balance) : (isSimpleFinConnected ? 0 : 62500);

      return (
        <div key="inv_card_vanguard" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>{getTitle('inv_card_vanguard', vgAcc?.name || 'Vanguard Brokerage')}</span>
                <span className={clsx("text-[10px] font-semibold px-1.5 py-0.2 rounded border", isLinked ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : isSimpleFinConnected ? "bg-zinc-800 text-zinc-400 border-zinc-700" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20")}>
                  {isLinked ? 'Taxable' : isSimpleFinConnected ? 'Not Linked' : 'Taxable'}
                </span>
              </div>
              <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold text-[#F4F4F5] mt-0.5")}>
                ${vgBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
              <LineChart className="w-4 h-4 text-emerald-400" />
            </div>
          </div>

          {isH1 ? (
            <div className="text-[11px] text-[#A1A1AA] flex items-center gap-1 truncate">
              {isLinked ? (
                <span className="text-emerald-400 flex items-center gap-1"><TrendingUp className="w-3 h-3 shrink-0" /> Live Synced ({vgAcc?.orgName || 'Vanguard'})</span>
              ) : isSimpleFinConnected ? (
                <span>No Vanguard account synced</span>
              ) : (
                <span className="text-emerald-400 flex items-center gap-1"><TrendingUp className="w-3 h-3 shrink-0" /> +$8,400.00 (+15.5%) YTD</span>
              )}
            </div>
          ) : (
            <div className="space-y-1.5 pt-2 border-t border-[#27272A]/80 text-xs">
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Status</span>
                <span className={clsx("font-medium", isLinked ? "text-emerald-400" : isSimpleFinConnected ? "text-zinc-500" : "text-emerald-400")}>
                  {isLinked ? 'Connected & Synced' : isSimpleFinConnected ? 'Not Linked in SimpleFIN' : '+$8,400.00 (+15.5%)'}
                </span>
              </div>
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Institution</span>
                <span className="text-[#F4F4F5] font-medium">{vgAcc?.orgName || (isSimpleFinConnected ? 'Connect via SimpleFIN' : 'Vanguard')}</span>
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
        <div key="inv_card_fidelity" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>{getTitle('inv_card_fidelity', fidAcc?.name || 'Fidelity Individual')}</span>
                <span className={clsx("text-[10px] font-semibold px-1.5 py-0.2 rounded border", isLinked ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/20" : isSimpleFinConnected ? "bg-zinc-800 text-zinc-400 border-zinc-700" : "bg-cyan-500/10 text-cyan-400 border-cyan-500/20")}>
                  {isLinked ? 'Individual' : isSimpleFinConnected ? 'Not Linked' : 'Individual'}
                </span>
              </div>
              <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold text-[#F4F4F5] mt-0.5")}>
                ${fidBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4 text-cyan-400" />
            </div>
          </div>

          {isH1 ? (
            <div className="text-[11px] text-[#A1A1AA] flex items-center gap-1 truncate">
              {isLinked ? (
                <span className="text-cyan-400 flex items-center gap-1"><TrendingUp className="w-3 h-3 shrink-0" /> Live Synced ({fidAcc?.orgName || 'Fidelity'})</span>
              ) : isSimpleFinConnected ? (
                <span>No Fidelity account synced</span>
              ) : (
                <span className="text-cyan-400 flex items-center gap-1"><TrendingUp className="w-3 h-3 shrink-0" /> +$2,350.00 (+11.6%) YTD</span>
              )}
            </div>
          ) : (
            <div className="space-y-1.5 pt-2 border-t border-[#27272A]/80 text-xs">
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Status</span>
                <span className={clsx("font-medium", isLinked ? "text-cyan-400" : isSimpleFinConnected ? "text-zinc-500" : "text-cyan-400")}>
                  {isLinked ? 'Connected & Synced' : isSimpleFinConnected ? 'Not Linked in SimpleFIN' : '+$2,350.00 (+11.6%)'}
                </span>
              </div>
              <div className="flex justify-between items-center text-[#A1A1AA]">
                <span>Institution</span>
                <span className="text-[#F4F4F5] font-medium">{fidAcc?.orgName || (isSimpleFinConnected ? 'Connect via SimpleFIN' : 'Fidelity Investments')}</span>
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
        />
      );
    }

    case 'inv_retirement_bento':
      return (
        <RetirementMonthlyTrendCard
          key="inv_retirement_bento"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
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
        />
      );

    case 'inv_retirement_projection':
      return (
        <RetirementProjectionCard
          key="inv_retirement_projection"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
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
      return renderCardComponent('ov_stat_retirement', props, cardHeight, cardWidth);

    case 'ret_group_combined':
      return renderCardComponent('ov_group_retirement', props, cardHeight, cardWidth);

    case 'ret_stat_projected_fire': {
      const currentYear = new Date().getFullYear();
      const targetYear = props.retirementTargetYear || 2055;
      const yearsRemaining = Math.max(1, targetYear - currentYear);
      const terminalData = props.retirementProjectionData ? props.retirementProjectionData[props.retirementProjectionData.length - 1] : null;
      const terminalBalance = terminalData?.balance || 0;

      return (
        <div key="ret_stat_projected_fire" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>Target Retirement Balance ({targetYear})</span>
              <div className={clsx(isH1 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl", "font-semibold text-amber-400 mt-0.5")}>
                ${terminalBalance.toLocaleString()}
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
            </div>
          </div>
          <div className="text-[11px] text-[#A1A1AA] flex items-center justify-between">
            <span>{yearsRemaining} years remaining</span>
            <span className="text-amber-400 font-semibold">Target {targetYear}</span>
          </div>
        </div>
      );
    }

    case 'ret_stat_annual_contributions': {
      const monthly = props.retirementTotalMonthlyContribution || 0;
      const annual = monthly * 12;

      return (
        <div key="ret_stat_annual_contributions" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>Annual Savings Pace</span>
              <div className={clsx(isH1 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl", "font-semibold text-emerald-400 mt-0.5")}>
                +${annual.toLocaleString()}/yr
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
              <PiggyBank className="w-4 h-4 text-emerald-400" />
            </div>
          </div>
          <div className="text-[11px] text-[#A1A1AA]">
            +${monthly.toLocaleString()}/mo employee + employer match
          </div>
        </div>
      );
    }

    case 'ret_portfolio_trend':
    case 'ret_bento_breakdown':
      return renderCardComponent('inv_retirement_bento', props, cardHeight, cardWidth);

    case 'ret_projection_calculator':
      return renderCardComponent('inv_retirement_projection', props, cardHeight, cardWidth);

    case 'ret_withdrawal_4percent_rule': {
      const totalRet = props.retirementTotalBalance || 0;
      const annual4pct = totalRet * 0.04;
      const monthly4pct = annual4pct / 12;

      return (
        <div key="ret_withdrawal_4percent_rule" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="font-semibold text-xs sm:text-sm text-[#F4F4F5]">4% Safe Withdrawal Rule</h3>
              <p className="text-[11px] text-zinc-400">Trinity study sustainable passive paycheck</p>
            </div>
            <div className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 font-bold text-xs border border-emerald-500/20">
              4.0% SWR
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 my-auto">
            <div className="p-3 bg-[#121214] border border-[#27272A] rounded-xl">
              <span className="text-[10px] text-zinc-400 block">Annual Passive Income</span>
              <span className="text-base font-bold text-emerald-400">${Math.round(annual4pct).toLocaleString()}/yr</span>
            </div>
            <div className="p-3 bg-[#121214] border border-[#27272A] rounded-xl">
              <span className="text-[10px] text-zinc-400 block">Monthly Passive Paycheck</span>
              <span className="text-base font-bold text-cyan-400">+${Math.round(monthly4pct).toLocaleString()}/mo</span>
            </div>
          </div>
          <p className="text-[10px] text-zinc-500 pt-2 border-t border-[#27272A]">
            Based on current accumulated tax-sheltered retirement balance (${totalRet.toLocaleString()}).
          </p>
        </div>
      );
    }

    // ----------------------------------------------------
    // SPENDING TAB CARDS
    // ----------------------------------------------------
    case 'spend_kpi_anomalous': {
      return (
        <div key="spend_kpi_anomalous" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>{getTitle('spend_kpi_anomalous', 'Anomalous Spend')}</span>
          </div>
          <div>
            <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold text-amber-400")}>
              Restaurants
            </div>
            <div className="text-xs text-amber-300/80 mt-0.5">+42% vs 3mo historical avg</div>
          </div>
          {!isH1 && (
            <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA]">
              $620.00 spent this month (+$185 above regular monthly pace)
            </div>
          )}
        </div>
      );
    }

    case 'spend_kpi_top_category': {
      return (
        <div key="spend_kpi_top_category" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center gap-2 mb-1">
            <ArrowUpCircle className="w-4 h-4 text-[#A1A1AA] shrink-0" />
            <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>{getTitle('spend_kpi_top_category', 'Top Category')}</span>
          </div>
          <div>
            <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold text-[#F4F4F5]")}>
              Rent
            </div>
            <div className="text-xs text-[#A1A1AA] mt-0.5">$2,100.00 this month (56.0% of total)</div>
          </div>
          {!isH1 && (
            <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA]">
              Fixed monthly lease commitment due on 1st of month
            </div>
          )}
        </div>
      );
    }

    case 'spend_category_pie': {
      return renderCardComponent('ov_spending_category', props, cardHeight, cardWidth);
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

    case 'spend_credit_card_snapshot': {
      const card = props.currentCard;
      const ccTitle = getTitle('spend_credit_card_snapshot', 'Credit Cards Snapshot');
      if (!card) {
        return (
          <div key="spend_credit_card_snapshot" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
            <div className="flex items-center gap-2 mb-2 shrink-0">
              <div className="w-6 h-6 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                <CreditCard className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <div>
                <h3 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] leading-tight">{ccTitle}</h3>
                <span className="text-[10px] text-[#A1A1AA]">0 active cards</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] my-auto text-xs text-[#A1A1AA] space-y-1">
              <span className="text-white font-medium block">No Credit Cards Synced</span>
              <span className="text-[11px] block">
                {props.accounts?.length ? "No credit card accounts found among your synced institutions." : "Connect credit cards via SimpleFIN to track balances and auto-pay dates."}
              </span>
            </div>
          </div>
        );
      }

      // Filter transactions for this credit card
      const cardTxs = (props.transactions || []).filter((tx: any) =>
        isTransactionMatchForAccount(tx, card)
      );

      return (
        <div key="spend_credit_card_snapshot" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                <CreditCard className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <div>
                <h3 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] leading-tight">{ccTitle}</h3>
                <span className="text-[10px] text-[#A1A1AA]">{props.creditCardAccounts.length} active cards</span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                {props.totalCreditUtilization.toFixed(1)}% utilization
              </span>
              <button
                onClick={() => props.setCreditCardCarouselIndex((props.creditCardCarouselIndex - 1 + props.creditCardAccounts.length) % props.creditCardAccounts.length)}
                className="p-1 rounded-md bg-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => props.setCreditCardCarouselIndex((props.creditCardCarouselIndex + 1) % props.creditCardAccounts.length)}
                className="p-1 rounded-md bg-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-gradient-to-r from-blue-900/40 via-zinc-900 to-zinc-900 p-3 rounded-xl border border-blue-500/30 shrink-0">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-white tracking-wide">{card.name || card.bank}</span>
              <span className="text-[10px] font-mono text-zinc-300">•••• {card.last4}</span>
            </div>

            <div className="flex items-end justify-between mt-2">
              <div>
                <span className="text-[10px] text-zinc-400 block">Balance</span>
                <span className="text-base sm:text-lg font-bold text-white">${card.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-zinc-400 block">Due Date</span>
                <span className="text-xs font-semibold text-white">{card.paymentDueDate}</span>
              </div>
            </div>
          </div>

          {/* Recent Card Transactions for H2, H3, H4 */}
          {!isH1 && (
            <div className="mt-2 pt-2 border-t border-[#27272A]/80 space-y-1 text-xs overflow-hidden flex-1 min-h-0 flex flex-col justify-start">
              <div className="flex items-center justify-between text-[10px] uppercase font-bold text-zinc-500 tracking-wider mb-0.5 shrink-0">
                <span>Recent Card Activity</span>
                <span className="font-mono text-zinc-400 font-normal">{cardTxs.length} items</span>
              </div>
              {cardTxs.length > 0 ? (
                <div className="space-y-1 overflow-y-auto no-scrollbar flex-1 min-h-0 pr-0.5">
                  {cardTxs.slice(0, isH4 ? 6 : isH3 ? 4 : 2).map((tx: any) => (
                    <div key={tx.id} className="flex items-center justify-between text-zinc-300 py-0.5 hover:text-white transition-colors">
                      <div className="min-w-0 pr-2">
                        <span className="text-xs truncate block font-medium">{cleanTransactionName(tx.description)}</span>
                        <span className="text-[10px] text-zinc-500 font-mono">{formatSmartDate(tx.date)} • {normalizeCategory(tx.category)}</span>
                      </div>
                      <span className={clsx(
                        "text-xs font-mono font-semibold shrink-0",
                        Number(tx.amount) > 0 ? "text-emerald-400" : "text-zinc-200"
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
        </div>
      );
    }

    case 'spend_recurring_expenses': {
      const isAutoDetected = props.recurringExpensesList.some((e: any) => e.isAutoDetected);
      return (
        <div key="spend_recurring_expenses" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
                <Repeat className="w-3.5 h-3.5 text-purple-400" />
              </div>
              <div>
                <h3 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] leading-tight">{getTitle('spend_recurring_expenses', 'Recurring Obligations')}</h3>
                <span className="text-[10px] text-[#A1A1AA]">${props.totalMonthlyRecurring.toFixed(2)}/mo total</span>
              </div>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 shrink-0">
              {isAutoDetected ? 'Bank Detected' : 'Scheduled'}
            </span>
          </div>

          {isH1 ? (
            <div className="space-y-1 my-auto">
              <div className="flex justify-between text-xs text-[#A1A1AA]">
                <span>Top Obligation</span>
                <span className="font-semibold text-white">${props.recurringExpensesList[0]?.amount.toFixed(2)}/mo</span>
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                {props.recurringExpensesList.slice(0, 3).map((e: any) => e.name).join(' · ')}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden my-auto">
              {props.recurringExpensesList.slice(0, isH2 ? 3 : 6).map((exp: any) => (
                <div key={exp.id} className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] transition-colors">
                  <div className="min-w-0 pr-2">
                    <span className="font-semibold text-xs text-[#F4F4F5] block truncate">{exp.name}</span>
                    <span className="text-[10px] text-[#A1A1AA] block truncate">
                      {exp.category} {exp.paidFrom ? `· ${exp.paidFrom}` : ''} {exp.dueDay ? `(Due ${exp.dueDay})` : ''}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-xs text-purple-300 shrink-0">${exp.amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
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
    // INCOME TAB CARDS
    // ----------------------------------------------------
    case 'income_card_salary': {
      const salaryTxs = props.transactions.filter((t: any) => {
        const d = (t.description || '').toLowerCase();
        const c = (t.category || '').toLowerCase();
        return Number(t.amount) > 0 && (c.includes('income') || d.includes('payroll') || d.includes('salary') || d.includes('direct dep') || d.includes('employer') || d.includes('stripe'));
      });

      const getTransactionOwner = (tx: any) => {
        if (tx.accountId && accountsList.length > 0) {
          const acc = accountsList.find((a: any) => String(a.id) === String(tx.accountId));
          if (acc) {
            const own = getAccountOwnership(acc, ownership);
            if (own === 'saahir' || own === 'yasmeen') return own;
          }
        }
        const desc = (tx.description || tx.name || '').toLowerCase();
        if (desc.includes('saahir') || desc.includes('tech corp')) return 'saahir';
        if (desc.includes('yasmeen') || desc.includes('medical') || desc.includes('health') || desc.includes('hospital') || desc.includes('clinic')) return 'yasmeen';
        return 'saahir'; // Default fallback
      };

      const currentYear = new Date().getFullYear();
      const currentMonthIndex = new Date().getMonth(); // 0-11
      const activeMonthsCount = currentMonthIndex + 1; // 1-12

      let saahirYtd = 0;
      let saahirMonthlyAvg = 0;
      let yasmeenYtd = 0;
      let yasmeenMonthlyAvg = 0;

      if (salaryTxs.length > 0) {
        const saahirPayrollTxs = salaryTxs.filter(t => getTransactionOwner(t) === 'saahir');
        const yasmeenPayrollTxs = salaryTxs.filter(t => getTransactionOwner(t) === 'yasmeen');

        const saahirYtdTxs = saahirPayrollTxs.filter((t: any) => t.date && new Date(t.date).getFullYear() === currentYear);
        const yasmeenYtdTxs = yasmeenPayrollTxs.filter((t: any) => t.date && new Date(t.date).getFullYear() === currentYear);

        saahirYtd = saahirYtdTxs.reduce((sum, t) => sum + Number(t.amount), 0);
        yasmeenYtd = yasmeenYtdTxs.reduce((sum, t) => sum + Number(t.amount), 0);

        const getMonthsWithPay = (txs: any[]) => {
          const months = new Set(txs.map(t => t.date ? t.date.slice(0, 7) : ''));
          return Math.max(1, months.size);
        };

        saahirMonthlyAvg = saahirPayrollTxs.reduce((sum, t) => sum + Number(t.amount), 0) / getMonthsWithPay(saahirPayrollTxs);
        yasmeenMonthlyAvg = yasmeenPayrollTxs.reduce((sum, t) => sum + Number(t.amount), 0) / getMonthsWithPay(yasmeenPayrollTxs);
      } else {
        // High fidelity Demo Mode fallback
        saahirMonthlyAvg = 5800.00;
        yasmeenMonthlyAvg = 5300.00;
        saahirYtd = saahirMonthlyAvg * activeMonthsCount;
        yasmeenYtd = yasmeenMonthlyAvg * activeMonthsCount;
      }

      const totalYtdPayrolls = saahirYtd + yasmeenYtd;
      const combinedMonthlyAvg = saahirMonthlyAvg + yasmeenMonthlyAvg;
      const saahirSharePct = combinedMonthlyAvg > 0 ? (saahirMonthlyAvg / combinedMonthlyAvg) * 100 : 50;
      const yasmeenSharePct = combinedMonthlyAvg > 0 ? (yasmeenMonthlyAvg / combinedMonthlyAvg) * 100 : 50;

      const cardTitle = getTitle('income_card_salary', 'Household Payroll Inflows');

      return (
        <div key="income_card_salary" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          {/* Header */}
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <span className={clsx("text-xs md:text-sm font-medium block truncate", THEME.textSecondary)}>{cardTitle}</span>
              <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-bold text-emerald-400 mt-0.5 tracking-tight")}>
                +${totalYtdPayrolls.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                <span className="text-xs font-semibold text-zinc-500 ml-1.5 uppercase tracking-wider">YTD</span>
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4 text-emerald-400" />
            </div>
          </div>

          {/* Comparison Progress Bar */}
          <div className="space-y-1.5 shrink-0 my-1">
            <div className="flex justify-between text-[10px] text-[#A1A1AA] font-semibold uppercase tracking-wider">
              <span className="text-emerald-400">Saahir ({saahirSharePct.toFixed(0)}%)</span>
              <span className="text-purple-400">Yasmeen ({yasmeenSharePct.toFixed(0)}%)</span>
            </div>
            <div className="w-full h-2 rounded-full overflow-hidden flex bg-[#27272A] p-0.5 border border-zinc-850">
              <div className="h-full bg-emerald-500 rounded-l" style={{ width: `${saahirSharePct}%` }} />
              <div className="h-full bg-purple-500 rounded-r" style={{ width: `${yasmeenSharePct}%` }} />
            </div>
          </div>

          {/* Profiles Breakdown (Hidden on H1) */}
          {!isH1 ? (
            <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-[#27272A]/80 flex-1 min-h-0">
              {/* Saahir Profile */}
              <div className="space-y-1 bg-[#18181B]/40 p-2 rounded-xl border border-zinc-850 hover:bg-[#18181B]/80 transition-all flex flex-col justify-center">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="font-bold text-xs text-white truncate">Saahir</span>
                </div>
                <div className="space-y-0.5">
                  <div className="text-[10px] text-zinc-400">YTD Income:</div>
                  <div className="font-semibold font-mono text-emerald-400 text-xs sm:text-sm">
                    +${saahirYtd.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">Monthly Avg:</div>
                  <div className="font-bold font-mono text-[#F4F4F5] text-xs">
                    +${saahirMonthlyAvg.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}/mo
                  </div>
                </div>
              </div>

              {/* Yasmeen Profile */}
              <div className="space-y-1 bg-[#18181B]/40 p-2 rounded-xl border border-zinc-850 hover:bg-[#18181B]/80 transition-all flex flex-col justify-center">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0" />
                  <span className="font-bold text-xs text-white truncate">Yasmeen</span>
                </div>
                <div className="space-y-0.5">
                  <div className="text-[10px] text-zinc-400">YTD Income:</div>
                  <div className="font-semibold font-mono text-purple-400 text-xs sm:text-sm">
                    +${yasmeenYtd.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">Monthly Avg:</div>
                  <div className="font-bold font-mono text-[#F4F4F5] text-xs">
                    +${yasmeenMonthlyAvg.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}/mo
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-[10px] text-[#A1A1AA] flex items-center justify-between mt-1 pt-1 border-t border-[#27272A]/50">
              <span>Combined Avg Inflows</span>
              <span className="font-bold font-mono text-[#F4F4F5]">+${combinedMonthlyAvg.toLocaleString(undefined, { minimumFractionDigits: 0 })}/mo</span>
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
      const displayTotal = isSimpleFinConnected ? realPassiveTotal : 400.0;
      const cardTitle = getTitle('income_card_dividends', 'Investments & Dividends');

      return (
        <div key="income_card_dividends" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className={clsx("text-xs md:text-sm font-medium", THEME.textSecondary)}>{cardTitle}</span>
              <div className={clsx(isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl", "font-semibold text-blue-400 mt-0.5")}>
                +${displayTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4 text-blue-400" />
            </div>
          </div>

          {isH1 ? (
            <div className="text-[11px] text-[#A1A1AA] truncate">
              {isSimpleFinConnected
                ? (passiveTxs.length > 0 ? `${passiveTxs.length} passive yield transaction${passiveTxs.length > 1 ? 's' : ''}` : 'No passive yield recorded')
                : 'Dividends & savings interest'}
            </div>
          ) : (
            <div className="space-y-1.5 pt-2 border-t border-[#27272A]/80 text-xs">
              {isSimpleFinConnected ? (
                passiveTxs.length > 0 ? (
                  passiveTxs.slice(0, 2).map((ptx: any, pIdx: number) => (
                    <div key={ptx.id || pIdx} className="flex justify-between items-center text-[#A1A1AA]">
                      <span className="truncate max-w-[170px]">{cleanTransactionName(ptx.description)}</span>
                      <span className="text-blue-400 font-medium">+${Number(ptx.amount).toFixed(2)}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-[11px] text-zinc-500 italic py-1">
                    No dividend or interest payments detected in synced transactions.
                  </div>
                )
              ) : (
                <>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span>Index Fund Dividends</span>
                    <span className="text-blue-400 font-medium">+$280.00</span>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span>Savings Interest</span>
                    <span className="text-blue-400 font-medium">+$14.32</span>
                  </div>
                </>
              )}
              {(isH3 || isH4) && (
                <div className="flex justify-between items-center text-[#A1A1AA] pt-1 border-t border-[#27272A]/50">
                  <span>Annualized Est.</span>
                  <span className="text-blue-400 font-medium">
                    ${(displayTotal * 12).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    case 'income_recent_inflows': {
      const itemsToShow = isH1 ? 2 : isH2 ? 3 : isH3 ? 5 : 8;
      const inflows = props.transactions.filter((t) => t.amount > 0).slice(0, itemsToShow);

      return (
        <div key="income_recent_inflows" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
          <div className="flex items-center justify-between mb-2 shrink-0">
            <div>
              <h3 className="font-semibold text-sm sm:text-base text-[#F4F4F5]">
                {props.customTitles?.['income_recent_inflows'] || 'Recent Inflows'}
              </h3>
              <p className={clsx("text-xs mt-0.5", THEME.textSecondary)}>Verified direct deposits and investment yield</p>
            </div>
          </div>

          <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden my-auto">
            {inflows.map((tx, idx) => {
              const cleanName = cleanTransactionName(tx.description);
              const smartDate = formatSmartDate(tx.date);
              return (
                <div key={tx.id || idx} className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-emerald-500/10 shrink-0">
                      <ArrowDownCircle className="w-3.5 h-3.5 text-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-semibold text-xs text-[#F4F4F5] truncate block">{cleanName}</span>
                      <span className="text-[10px] text-[#A1A1AA]">{smartDate} {tx.category ? `· ${tx.category}` : ''}</span>
                    </div>
                  </div>
                  <span className="font-semibold text-xs text-emerald-400 shrink-0 pl-2 font-mono">
                    +${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              );
            })}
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
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'ov_savings_rate_card':
      return (
        <SavingsRateCard
          key="ov_savings_rate_card"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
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
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    // Net Worth Cards
    case 'nw_debt_payoff_snowball':
      return <DebtPayoffSnowballCard key="nw_debt_payoff_snowball" cardHeight={cardHeight} cardWidth={cardWidth} THEME={THEME} accounts={props.accounts} />;

    case 'nw_liquid_vs_illiquid_ratio':
      return <LiquidVsIlliquidRatioCard key="nw_liquid_vs_illiquid_ratio" cardHeight={cardHeight} cardWidth={cardWidth} THEME={THEME} accounts={props.accounts} />;

    case 'nw_net_worth_velocity':
      return <NetWorthVelocityCard key="nw_net_worth_velocity" cardHeight={cardHeight} cardWidth={cardWidth} THEME={THEME} accounts={props.accounts} transactions={props.transactions} />;

    // Cash Cards
    case 'cash_runway_emergency_fund':
    case 'ov_runway_emergency_fund':
      return <EmergencyRunwayCard key="cash_runway_emergency_fund" cardHeight={cardHeight} cardWidth={cardWidth} THEME={THEME} accounts={props.accounts} transactions={props.transactions} />;

    case 'cash_inflow_vs_burn_mini':
      return <NetCashVelocityCard key="cash_inflow_vs_burn_mini" cardHeight={cardHeight} cardWidth={cardWidth} THEME={THEME} transactions={props.transactions} />;

    case 'cash_hysa_yield_calculator':
      return <HysaYieldCalculatorCard key="cash_hysa_yield_calculator" cardHeight={cardHeight} cardWidth={cardWidth} THEME={THEME} accounts={props.accounts} />;

    // Investments Cards
    case 'inv_asset_allocation_targets':
      return (
        <AssetAllocationTargetsCard
          key="inv_asset_allocation_targets"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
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
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    case 'inv_capital_gains_tax_loss':
      return (
        <CapitalGainsTaxLossCard
          key="inv_capital_gains_tax_loss"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    // Spending Cards
    case 'spend_subscriptions_optimizer':
      return (
        <SubscriptionsOptimizerCard
          key="spend_subscriptions_optimizer"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={props.isSimpleFinConnected}
          totalSpending={props.totalSpending}
        />
      );

    case 'spend_discretionary_allowance':
      return (
        <DiscretionaryAllowanceCard
          key="spend_discretionary_allowance"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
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
          THEME={THEME}
          accounts={props.accounts}
          transactions={props.transactions}
          isSimpleFinConnected={props.isSimpleFinConnected}
        />
      );

    case 'income_paycheck_splitter':
      return (
        <PaycheckSplitterCard
          key="income_paycheck_splitter"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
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
        <RentalStatCashflowCard key="rental_stat_cashflow" property={props.rentalProperty} THEME={THEME} />
      ) : null;

    case 'rental_stat_equity':
      return props.rentalProperty ? (
        <RentalStatEquityCard key="rental_stat_equity" property={props.rentalProperty} THEME={THEME} />
      ) : null;

    case 'rental_stat_occupancy':
      return props.rentalProperty ? (
        <RentalStatOccupancyCard key="rental_stat_occupancy" property={props.rentalProperty} THEME={THEME} />
      ) : null;

    case 'rental_stat_gross_income':
      return props.rentalProperty ? (
        <RentalStatGrossIncomeCard key="rental_stat_gross_income" property={props.rentalProperty} THEME={THEME} />
      ) : null;

    case 'ov_stat_rental_cashflow':
      return props.rentalProperty ? (
        <RentalStatCashflowCard key="ov_stat_rental_cashflow" property={props.rentalProperty} THEME={THEME} />
      ) : null;

    case 'rental_property_overview':
      return props.rentalProperty ? (
        <RentalPropertyOverviewCard
          key="rental_property_overview"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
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
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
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
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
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
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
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
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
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
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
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
          THEME={THEME}
        />
      ) : null;

    case 'rental_stat_upgrades_tax':
      return props.rentalProperty ? (
        <RentalStatUpgradesTaxCard
          key="rental_stat_upgrades_tax"
          property={props.rentalProperty}
          upgrades={props.rentalUpgrades || []}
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
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          THEME={THEME}
        />
      ) : null;

    case 'rental_equity_over_time':
      return props.rentalProperty ? (
        <RentalEquityOverTimeCard
          key="rental_equity_over_time"
          property={props.rentalProperty}
          onUpdateProperty={props.onUpdateRentalProperty || (() => {})}
          maintenanceExpenses={props.rentalExpenses || []}
          onAddExpense={props.onAddRentalExpense || (() => {})}
          height={cardHeight}
          size={cardWidth}
          THEME={THEME}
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
          THEME={THEME}
          setActiveTab={props.setActiveTab}
          cashTotal={isSimpleFinConnected ? realLiquidCash : undefined}
          investmentsTotal={isSimpleFinConnected ? investTotal : undefined}
          retirementTotal={isSimpleFinConnected ? retirementTotal : undefined}
          liabilitiesTotal={isSimpleFinConnected ? realTotalLiabilities : undefined}
          netWorthTotal={isSimpleFinConnected ? realNetWorth : undefined}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_stat_obligation':
      return (
        <ZakatStatObligationCard
          key="zakat_stat_obligation"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          setActiveTab={props.setActiveTab}
          cashTotal={isSimpleFinConnected ? realLiquidCash : undefined}
          investmentsTotal={isSimpleFinConnected ? investTotal : undefined}
          retirementTotal={isSimpleFinConnected ? retirementTotal : undefined}
          liabilitiesTotal={isSimpleFinConnected ? realTotalLiabilities : undefined}
          netWorthTotal={isSimpleFinConnected ? realNetWorth : undefined}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_stat_net_zakatable':
      return (
        <ZakatStatNetZakatableCard
          key="zakat_stat_net_zakatable"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          cashTotal={isSimpleFinConnected ? realLiquidCash : undefined}
          investmentsTotal={isSimpleFinConnected ? investTotal : undefined}
          retirementTotal={isSimpleFinConnected ? retirementTotal : undefined}
          liabilitiesTotal={isSimpleFinConnected ? realTotalLiabilities : undefined}
          netWorthTotal={isSimpleFinConnected ? realNetWorth : undefined}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_stat_nisab':
      return (
        <ZakatStatNisabCard
          key="zakat_stat_nisab"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          cashTotal={isSimpleFinConnected ? realLiquidCash : undefined}
          investmentsTotal={isSimpleFinConnected ? investTotal : undefined}
          retirementTotal={isSimpleFinConnected ? retirementTotal : undefined}
          liabilitiesTotal={isSimpleFinConnected ? realTotalLiabilities : undefined}
          netWorthTotal={isSimpleFinConnected ? realNetWorth : undefined}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_stat_pacing':
      return (
        <ZakatStatPacingCard
          key="zakat_stat_pacing"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          cashTotal={isSimpleFinConnected ? realLiquidCash : undefined}
          investmentsTotal={isSimpleFinConnected ? investTotal : undefined}
          retirementTotal={isSimpleFinConnected ? retirementTotal : undefined}
          liabilitiesTotal={isSimpleFinConnected ? realTotalLiabilities : undefined}
          netWorthTotal={isSimpleFinConnected ? realNetWorth : undefined}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_calculator_card':
      return (
        <ZakatCalculatorCard
          key="zakat_calculator_card"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          cashTotal={isSimpleFinConnected ? realLiquidCash : undefined}
          investmentsTotal={isSimpleFinConnected ? investTotal : undefined}
          retirementTotal={isSimpleFinConnected ? retirementTotal : undefined}
          liabilitiesTotal={isSimpleFinConnected ? realTotalLiabilities : undefined}
          netWorthTotal={isSimpleFinConnected ? realNetWorth : undefined}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_distribution_planner':
      return (
        <ZakatDistributionPlannerCard
          key="zakat_distribution_planner"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          cashTotal={isSimpleFinConnected ? realLiquidCash : undefined}
          investmentsTotal={isSimpleFinConnected ? investTotal : undefined}
          retirementTotal={isSimpleFinConnected ? retirementTotal : undefined}
          liabilitiesTotal={isSimpleFinConnected ? realTotalLiabilities : undefined}
          netWorthTotal={isSimpleFinConnected ? realNetWorth : undefined}
          isSimpleFinConnected={isSimpleFinConnected}
        />
      );

    case 'zakat_asset_breakdown_chart':
      return (
        <ZakatAssetBreakdownChartCard
          key="zakat_asset_breakdown_chart"
          cardHeight={cardHeight}
          cardWidth={cardWidth}
          THEME={THEME}
          cashTotal={isSimpleFinConnected ? realLiquidCash : undefined}
          investmentsTotal={isSimpleFinConnected ? investTotal : undefined}
          retirementTotal={isSimpleFinConnected ? retirementTotal : undefined}
          liabilitiesTotal={isSimpleFinConnected ? realTotalLiabilities : undefined}
          netWorthTotal={isSimpleFinConnected ? realNetWorth : undefined}
          isSimpleFinConnected={isSimpleFinConnected}
          isMobile={isMobile}
        />
      );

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
              THEME={THEME}
              transactions={props.transactions}
              setActiveTab={props.setActiveTab}
              customTitles={props.customTitles}
            />
          );
        }
      }
      return null;
    }
  }
}
