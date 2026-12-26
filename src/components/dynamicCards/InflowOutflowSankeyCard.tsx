import React, { useEffect, useId, useMemo, useState } from 'react';
import { GitFork } from 'lucide-react';
import clsx from 'clsx';
import {
  CardHeight,
  CardSize,
  DisplayDensity,
  getCardPadding,
  normalizeDensity,
} from '../../layoutConfig';
import { getCardHeaderTitleClass, getDynamicLookbackPillOptions } from '../../cardDesignRules';
import { CardMetricStrip, CardSegmentedBar, SegmentedPillControl } from '../cards/CardPrimitives';
import {
  calculateCategorySpendingInWindow,
  calculateInvestmentCashflow,
  calculateTrailingYearMonthlyBurn,
  deduplicateAndSanitizeTransactions,
  filterVisibleSanitizedTransactions,
  getCategoryPieColor,
  isEligibleSpendTransaction,
  isTransactionOnRetirementAccount,
  isTrueIncomeTransaction,
} from '../../lib/transactionUtils';
import {
  clampLookbackMonthsToProfile,
  computeTransactionHistoryProfile,
  formatLookbackWindowLabel,
  type DynamicLookbackMonths,
  type DynamicLookbackPillId,
} from '../../lib/historyWindowUtils';
import {
  AccountClassificationMap,
  AccountOwnershipMap,
  getAccountOwnership,
  getOwnerDisplayName,
  matchOwnerByPayrollDescription,
} from '../../lib/accountClassification';
import { RentalProperty } from '../../types/rental';
import { useChartReplayWave } from '../../lib/motionConfig';
import { calculateRentalMetrics, loadRentalProperties } from '../../lib/rentalStorage';
import { CollapsibleTray } from '../MotionPrimitives';

type SankeyViewMode = 'live' | 'avg' | 'total';

interface InflowOutflowSankeyCardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: DisplayDensity | string;
  THEME: {
    mode?: 'dark' | 'light';
    bg: string;
    card: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    alert: string;
  };
  accounts?: any[];
  transactions?: any[];
  classifications?: AccountClassificationMap;
  ownership?: AccountOwnershipMap;
  visibility?: Record<string, boolean>;
  rentalProperties?: RentalProperty[];
  isSimpleFinConnected?: boolean;
  customTitle?: string;
  isMobile?: boolean;
}

interface FlowItem {
  id: string;
  label: string;
  sublabel?: string;
  amount: number;
  pct: number;
  color: string;
  kind?: 'inflow' | 'expense' | 'investment' | 'surplus' | 'deficit';
  details?: FlowItem[];
}

interface MobileFlowItem extends FlowItem {
  shortLabel: string;
}

const DEFAULT_DEMO_RENTAL_ADDRESS = '742 Evergreen Terrace, Unit A & B';

function formatCompactMoney(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1000000) return `$${(val / 1000000).toFixed(2)}M`;
  if (abs >= 10000) return `$${(val / 1000).toFixed(1)}k`;
  return `$${Math.round(val).toLocaleString()}`;
}

function formatMobileNodeMoney(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1000000) return `$${(val / 1000000).toFixed(1)}M`;
  if (abs >= 100000) return `$${Math.round(val / 1000)}k`;
  if (abs >= 1000) return `$${(val / 1000).toFixed(1)}k`;
  return `$${Math.round(val)}`;
}

function truncateLabel(label: string, maxLen: number): string {
  if (label.length <= maxLen) return label;
  if (label === 'Rental Property Expenses') return 'Rental Prop. Exp.';
  return `${label.slice(0, Math.max(4, maxLen - 1)).trimEnd()}…`;
}

function getMobileShortLabel(item: FlowItem): string {
  switch (item.id) {
    case 'in_primary':
      return truncateLabel(getOwnerDisplayName('primary'), 11);
    case 'in_partner':
      return truncateLabel(getOwnerDisplayName('partner'), 11);
    case 'in_rental':
      return 'Rentals';
    case 'in_yield':
      return 'Yield';
    case 'in_portfolio_drawdown':
      return 'Drawdown';
    case 'in_drawdown':
      return 'Cash Draw';
    case 'out_retained_savings':
      return 'Cash Saved';
    case 'out_investments':
      return 'Invested';
    case 'out_other_spend':
      return 'Other Spend';
    default:
      return truncateLabel(item.label, 11);
  }
}

function parseLocalTxDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const d = new Date(String(dateStr).includes('T') ? dateStr : `${dateStr}T12:00:00`);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Computes an exact rolling 1-calendar-month window anchored to `latestDate`.
 * Guarantees we never double-count 1st-of-the-month bills (Rent/Auto-Invest) and never
 * distort mid-month cashflow with partial paychecks.
 */
function getRollingOneMonthWindow(latestDate: Date): { start: Date; end: Date; label: string } {
  const y = latestDate.getFullYear();
  const m = latestDate.getMonth();
  const d = latestDate.getDate();
  const daysInCurrentMonth = new Date(y, m + 1, 0).getDate();

  let start: Date;
  let isFullCalendarMonth = false;
  if (d >= daysInCurrentMonth) {
    start = new Date(y, m, 1, 0, 0, 0, 0);
    isFullCalendarMonth = true;
  } else {
    const prevMonthYear = m === 0 ? y - 1 : y;
    const prevMonthIdx = m === 0 ? 11 : m - 1;
    const daysInPrevMonth = new Date(prevMonthYear, prevMonthIdx + 1, 0).getDate();
    const clampedDay = Math.min(d, daysInPrevMonth);
    start = new Date(prevMonthYear, prevMonthIdx, clampedDay + 1, 0, 0, 0, 0);
  }

  const end = new Date(y, m, d, 23, 59, 59, 999);

  const label = isFullCalendarMonth
    ? start.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

  return { start, end, label };
}

/**
 * Builds a node bar SVG path with independent outer (`rLeft` / `rRight`) corner radii so
 * ribbon-facing edges remain flush 90-degree corners with zero corner-radius gaps.
 */
function makeSankeyNodeBarPath(
  x: number,
  y: number,
  w: number,
  h: number,
  rLeft: number,
  rRight: number
): string {
  const maxR = Math.max(0, h / 2);
  const rl = Math.max(0, Math.min(rLeft, rRight > 0 ? w / 2 : w, maxR));
  const rr = Math.max(0, Math.min(rRight, rLeft > 0 ? w / 2 : w, maxR));
  const xR = x + w;
  const yB = y + h;
  return [
    `M ${x + rl} ${y}`,
    `L ${xR - rr} ${y}`,
    rr > 0 ? `A ${rr} ${rr} 0 0 1 ${xR} ${y + rr}` : '',
    `L ${xR} ${yB - rr}`,
    rr > 0 ? `A ${rr} ${rr} 0 0 1 ${xR - rr} ${yB}` : '',
    `L ${x + rl} ${yB}`,
    rl > 0 ? `A ${rl} ${rl} 0 0 1 ${x} ${yB - rl}` : '',
    `L ${x} ${y + rl}`,
    rl > 0 ? `A ${rl} ${rl} 0 0 1 ${x + rl} ${y}` : '',
    'Z',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Builds a cubic Bezier ribbon between `(x0 -> x1)` while extending flat `overlap` stubs
 * behind the connecting bars so subpixel anti-aliasing never shows hairline seams.
 */
function makeSankeyRibbonPath(
  x0: number,
  y0Top: number,
  y0Bot: number,
  x1: number,
  y1Top: number,
  y1Bot: number,
  overlap = 0.6
): string {
  const cx = (x0 + x1) / 2;
  const x0In = x0 - overlap;
  const x1In = x1 + overlap;
  return `M ${x0In} ${y0Top} L ${x0} ${y0Top} C ${cx} ${y0Top}, ${cx} ${y1Top}, ${x1} ${y1Top} L ${x1In} ${y1Top} L ${x1In} ${y1Bot} L ${x1} ${y1Bot} C ${cx} ${y1Bot}, ${cx} ${y0Bot}, ${x0} ${y0Bot} L ${x0In} ${y0Bot} Z`;
}

export const InflowOutflowSankeyCard: React.FC<InflowOutflowSankeyCardProps> = React.memo(
  function InflowOutflowSankeyCard({
    cardHeight,
    cardWidth,
    layoutDensity,
    THEME,
    accounts = [],
    transactions = [],
    classifications = {},
    ownership = {},
    visibility = {},
    rentalProperties,
    isSimpleFinConnected = false,
    customTitle,
    isMobile = false,
  }) {
    const sankeyUid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const density = normalizeDensity(layoutDensity);
    const padding = getCardPadding(cardHeight, density);
    const isH1 = cardHeight === 1;
    const isH2 = cardHeight === 2;
    const isH3 = cardHeight === 3;
    const isH4 = cardHeight >= 4;
    const isSmall = cardWidth === 'small';
    const isLight = THEME?.mode === 'light';

    const [viewMode, setViewMode] = useState<SankeyViewMode>('avg');
    const [selectedWindow, setSelectedWindow] = useState<DynamicLookbackMonths | 'auto'>('auto');
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
    const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
      typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false
    );

    useEffect(() => {
      if (typeof window === 'undefined') return;
      const mq = window.matchMedia('(max-width: 1023px)');
      const handleChange = () => setIsNarrowViewport(mq.matches);
      handleChange();
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }, []);

    const [profileTick, setProfileTick] = useState(0);
    useEffect(() => {
      const onProfiles = () => setProfileTick((n) => n + 1);
      window.addEventListener('pf:owner-profiles-updated', onProfiles);
      return () => window.removeEventListener('pf:owner-profiles-updated', onProfiles);
    }, []);

    const useCompactFlow = isMobile || isNarrowViewport;

    // Preserve WeakMap cache reference when transactions are already pre-filtered at root
    const visibleTransactions = useMemo(
      () =>
        filterVisibleSanitizedTransactions(
          transactions,
          accounts,
          accounts,
          visibility,
          classifications
        ),
      [transactions, visibility, accounts, classifications]
    );

    const sanitizedTxs = useMemo(
      () =>
        deduplicateAndSanitizeTransactions(
          visibleTransactions,
          accounts,
          classifications
        ),
      [visibleTransactions, accounts, classifications]
    );

    const historyProfile = useMemo(
      () =>
        computeTransactionHistoryProfile({
          transactions: sanitizedTxs,
          isLiveMode: isSimpleFinConnected,
          filterFn: (tx) =>
            isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitizedTxs) ||
            isTrueIncomeTransaction(tx, accounts, classifications, sanitizedTxs),
        }),
      [sanitizedTxs, accounts, classifications, isSimpleFinConnected]
    );

    const activeWindowMonths = clampLookbackMonthsToProfile(selectedWindow, historyProfile);
    const sankeyReplayWave = useChartReplayWave(`${viewMode}|${activeWindowMonths}`);

    // Rental Properties gross monthly income (suppress untouched default template duplex)
    const rentalPropsList = useMemo(() => {
      const list =
        rentalProperties && rentalProperties.length > 0
          ? rentalProperties
          : loadRentalProperties();
      return list.filter((prop) => prop.address !== DEFAULT_DEMO_RENTAL_ADDRESS);
    }, [rentalProperties]);

    const configuredRentalMonthlyIncome = useMemo(
      () =>
        rentalPropsList.reduce(
          (sum, prop) => sum + calculateRentalMetrics(prop).grossMonthlyRent,
          0
        ),
      [rentalPropsList]
    );

    // Compute combined household inflows (Primary + Partner + Rental + Dividends/Yield)
    // and outflows (Consumption Categories + Explicit Investments + Net Cash Retained)
    const sankeyData = useMemo(() => {
      const accountById = new Map<string, any>();
      const accountByName = new Map<string, any>();
      for (const acc of accounts) {
        if (acc?.id) accountById.set(String(acc.id), acc);
        if (acc?.name) accountByName.set(String(acc.name).toLowerCase(), acc);
      }

      const resolveEarner = (tx: any): 'primary' | 'partner' => {
        if (tx?.accountId && accountById.has(String(tx.accountId))) {
          const own = getAccountOwnership(accountById.get(String(tx.accountId)), ownership);
          if (own === 'primary' || own === 'partner') return own;
        }
        if (tx?.accountName && accountByName.has(String(tx.accountName).toLowerCase())) {
          const own = getAccountOwnership(
            accountByName.get(String(tx.accountName).toLowerCase()),
            ownership
          );
          if (own === 'primary' || own === 'partner') return own;
        }
        const desc = String(tx?.description || tx?.name || '').toLowerCase();
        const matched = matchOwnerByPayrollDescription(desc);
        if (matched) return matched;
        return 'primary';
      };

      const isPassiveDividendOrInterest = (tx: any): boolean => {
        const desc = String(tx?.description || tx?.name || '').toLowerCase();
        const cat = String(tx?.category || '').toLowerCase();
        return (
          desc.includes('dividend') ||
          desc.includes('interest') ||
          desc.includes('yield') ||
          cat === 'dividend' ||
          cat === 'dividends' ||
          cat === 'interest'
        );
      };

      const isBankRentalIncome = (tx: any): boolean => {
        const desc = String(tx?.description || tx?.name || '').toLowerCase();
        const cat = String(tx?.category || '').toLowerCase();
        return (
          desc.includes('rental income') ||
          desc.includes('tenant rent') ||
          cat === 'rental income'
        );
      };

      const isSmallBusinessIncome = (tx: any): boolean => {
        const desc = String(tx?.description || tx?.name || '').toLowerCase();
        const cat = String(tx?.category || '').toLowerCase();
        return (
          desc.includes('small business') ||
          desc.includes('business revenue') ||
          desc.includes('shopify') ||
          desc.includes('stripe') ||
          desc.includes('square payout') ||
          desc.includes('etsy') ||
          desc.includes('consulting') ||
          desc.includes('freelance') ||
          cat === 'small business' ||
          cat === 'business income'
        );
      };

      const allIncomeTxs = sanitizedTxs.filter((tx: any) =>
        isTrueIncomeTransaction(tx, accounts, classifications, sanitizedTxs)
      );

      const now = new Date();
      const maxReasonableMs = now.getTime() + 2 * 86400000;
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth();

      // Anchor latest transaction date cleanly (ignoring future-dated anomalies)
      let latestTxDate: Date = now;
      let latestMs = -Infinity;
      for (const tx of sanitizedTxs) {
        const d = parseLocalTxDate(tx?.date);
        if (!d) continue;
        const ms = d.getTime();
        if (ms <= maxReasonableMs && ms > latestMs) {
          latestMs = ms;
          latestTxDate = d;
        }
      }

      let primaryIncome = 0;
      let partnerIncome = 0;
      let passiveYieldIncome = 0;
      let bankRentalIncome = 0;
      let smallBusinessIncome = 0;
      let netInvestedMonthly = 0;
      let rentalMultiplier = 1;
      let rawCategories: Array<{ category: string; amount: number }> = [];
      let activeMonthsLabel = '';

      if (viewMode === 'live') {
        // Exact 1-calendar-month rolling window shared by Inflows, Expenses, and Investments
        const rollingWindow = getRollingOneMonthWindow(latestTxDate);
        activeMonthsLabel = rollingWindow.label;

        // Investment contributions, recurring withdrawals & cash-distribution dividend sweeps in the rolling 1M window
        const invFlow = calculateInvestmentCashflow(
          sanitizedTxs,
          rollingWindow.start,
          rollingWindow.end,
          visibility,
          accounts,
          classifications
        );

        const liveIncomeTxs = allIncomeTxs.filter((tx: any) => {
          const d = parseLocalTxDate(tx?.date);
          return d !== null && d >= rollingWindow.start && d <= rollingWindow.end;
        });

        const incomeSourceTxs = liveIncomeTxs.length > 0 ? liveIncomeTxs : allIncomeTxs;
        const incomeDivisor =
          liveIncomeTxs.length > 0
            ? 1
            : Math.max(
                1,
                new Set(allIncomeTxs.map((t: any) => String(t.date || '').slice(0, 7)).filter(Boolean)).size
              );

        for (const tx of incomeSourceTxs) {
          const amt = Number(tx.amount) || 0;
          if (amt <= 0) continue;
          if (isPassiveDividendOrInterest(tx)) {
            if (
              isTransactionOnRetirementAccount(tx, accounts, classifications) ||
              invFlow.excludedDividendTxs.has(tx)
            ) {
              continue;
            }
            passiveYieldIncome += amt / incomeDivisor;
          } else if (isBankRentalIncome(tx)) {
            bankRentalIncome += amt / incomeDivisor;
          } else if (isSmallBusinessIncome(tx)) {
            smallBusinessIncome += amt / incomeDivisor;
          } else if (resolveEarner(tx) === 'partner') {
            partnerIncome += amt / incomeDivisor;
          } else {
            primaryIncome += amt / incomeDivisor;
          }
        }
        passiveYieldIncome += invFlow.cashDividendDistributions;

        // Expenses strictly in the exact same rolling 1M window
        const liveCatSpend = calculateCategorySpendingInWindow(
          sanitizedTxs,
          rollingWindow.start,
          rollingWindow.end,
          visibility,
          accounts,
          classifications
        );

        rawCategories = liveCatSpend.map((c) => ({
          category: c.name,
          amount: c.value,
        }));

        netInvestedMonthly = invFlow.netInvested;
      } else {
        // Trailing dynamic milestone window (3M / 6M / 9M / 12M, Monthly Avg or Cumulative Total) aligned with MonthlyBurnRateCard
        const isCumulativeTotal = viewMode === 'total';
        const windowStart = new Date(currentYear, currentMonth - (activeWindowMonths - 1), 1, 0, 0, 0, 0);
        const endOfCurrentMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

        // 1. Outflows by Category (100% parity with Monthly Burn Rate card)
        const trailingBurn = calculateTrailingYearMonthlyBurn(
          sanitizedTxs,
          accounts,
          classifications,
          isSimpleFinConnected,
          activeWindowMonths
        );

        rawCategories = trailingBurn.categories.map((c) => ({
          category: c.category,
          amount: isCumulativeTotal ? c.total : c.monthlyAvg,
        }));

        const unifiedMonthsCount = Math.max(1, trailingBurn.monthsCount);
        rentalMultiplier = isCumulativeTotal ? unifiedMonthsCount : 1;

        // 2. Trailing Window Inflows & Investment Cashflow over the exact same window
        let trailingIncomeTxs = allIncomeTxs.filter((tx: any) => {
          const d = parseLocalTxDate(tx?.date);
          return d !== null && d >= windowStart && d <= endOfCurrentMonth;
        });

        const usedAllTimeFallback = trailingIncomeTxs.length === 0;
        if (usedAllTimeFallback) {
          trailingIncomeTxs = allIncomeTxs;
        }

        let invFlow = calculateInvestmentCashflow(
          sanitizedTxs,
          windowStart,
          endOfCurrentMonth,
          visibility,
          accounts,
          classifications
        );
        if (
          invFlow.contributionCount === 0 &&
          invFlow.recurringWithdrawalCount === 0 &&
          invFlow.cashDividendDistributions === 0 &&
          usedAllTimeFallback
        ) {
          invFlow = calculateInvestmentCashflow(
            sanitizedTxs,
            null,
            null,
            visibility,
            accounts,
            classifications
          );
        }

        const primaryMonths = new Set<string>();
        const partnerMonths = new Set<string>();
        let primarySum = 0;
        let partnerSum = 0;
        let passiveSum = 0;
        let bankRentalSum = 0;
        let smallBusinessSum = 0;

        for (const tx of trailingIncomeTxs) {
          const amt = Number(tx.amount) || 0;
          if (amt <= 0) continue;
          const ym = String(tx.date || '').slice(0, 7);
          if (isPassiveDividendOrInterest(tx)) {
            if (
              isTransactionOnRetirementAccount(tx, accounts, classifications) ||
              invFlow.excludedDividendTxs.has(tx)
            ) {
              continue;
            }
            passiveSum += amt;
          } else if (isBankRentalIncome(tx)) {
            bankRentalSum += amt;
          } else if (isSmallBusinessIncome(tx)) {
            smallBusinessSum += amt;
          } else if (resolveEarner(tx) === 'partner') {
            partnerSum += amt;
            if (ym) partnerMonths.add(ym);
          } else {
            primarySum += amt;
            if (ym) primaryMonths.add(ym);
          }
        }
        passiveSum += invFlow.cashDividendDistributions;

        const rawAllIncomeMonths = new Set(
          trailingIncomeTxs.map((t: any) => String(t.date || '').slice(0, 7)).filter(Boolean)
        ).size;
        const allActiveIncomeMonths = Math.max(
          1,
          usedAllTimeFallback
            ? rawAllIncomeMonths || unifiedMonthsCount
            : Math.min(activeWindowMonths, rawAllIncomeMonths || unifiedMonthsCount)
        );

        const primaryDenom = usedAllTimeFallback
          ? Math.max(1, primaryMonths.size || allActiveIncomeMonths)
          : Math.max(1, Math.min(unifiedMonthsCount, primaryMonths.size || allActiveIncomeMonths));
        const partnerDenom = usedAllTimeFallback
          ? Math.max(1, partnerMonths.size || allActiveIncomeMonths)
          : Math.max(1, Math.min(unifiedMonthsCount, partnerMonths.size || allActiveIncomeMonths));
        const sharedIncomeDenom = usedAllTimeFallback ? allActiveIncomeMonths : unifiedMonthsCount;

        if (isCumulativeTotal) {
          if (usedAllTimeFallback) {
            // Scale all-time fallback income to the active window rather than dumping multi-year sums into a short window
            primaryIncome = primarySum > 0 ? (primarySum / primaryDenom) * unifiedMonthsCount : 0;
            partnerIncome = partnerSum > 0 ? (partnerSum / partnerDenom) * unifiedMonthsCount : 0;
            passiveYieldIncome = passiveSum > 0 ? (passiveSum / sharedIncomeDenom) * unifiedMonthsCount : 0;
            bankRentalIncome = bankRentalSum > 0 ? (bankRentalSum / sharedIncomeDenom) * unifiedMonthsCount : 0;
            smallBusinessIncome = smallBusinessSum > 0 ? (smallBusinessSum / sharedIncomeDenom) * unifiedMonthsCount : 0;
          } else {
            // Exact cumulative dollar totals across the selected trailing window
            primaryIncome = primarySum;
            partnerIncome = partnerSum;
            passiveYieldIncome = passiveSum;
            bankRentalIncome = bankRentalSum;
            smallBusinessIncome = smallBusinessSum;
          }
        } else {
          // Divide each earner's regular payroll by their own active payroll months (so a recently linked
          // partner account isn't diluted across earlier unlinked months), while dividing passive yield,
          // bank rental income, expenses, and investments by the shared household window denominator.
          primaryIncome = primarySum > 0 ? primarySum / primaryDenom : 0;
          partnerIncome = partnerSum > 0 ? partnerSum / partnerDenom : 0;
          passiveYieldIncome = passiveSum > 0 ? passiveSum / sharedIncomeDenom : 0;
          bankRentalIncome = bankRentalSum > 0 ? bankRentalSum / sharedIncomeDenom : 0;
          smallBusinessIncome = smallBusinessSum > 0 ? smallBusinessSum / sharedIncomeDenom : 0;
        }

        netInvestedMonthly = isCumulativeTotal
          ? invFlow.netInvested
          : invFlow.netInvested / unifiedMonthsCount;

        if (isCumulativeTotal) {
          activeMonthsLabel =
            unifiedMonthsCount >= activeWindowMonths
              ? `Past ${activeWindowMonths} Months Total`
              : `${unifiedMonthsCount}-Mo Trailing Total`;
        } else {
          activeMonthsLabel =
            unifiedMonthsCount >= activeWindowMonths
              ? `${activeWindowMonths}-Mo Monthly Avg`
              : `${unifiedMonthsCount}-Mo Trailing Avg`;
        }
      }

      // Deduplicate rental income between Rental Tab config and bank feed
      const effectiveRentalIncome = Math.max(
        configuredRentalMonthlyIncome * rentalMultiplier,
        bankRentalIncome
      );

      // Build Left-Side Inflow Sources
      const rawInflows: Array<{
        id: string;
        label: string;
        sublabel: string;
        amount: number;
        color: string;
        kind: 'inflow' | 'deficit';
      }> = [];

      if (primaryIncome > 1) {
        rawInflows.push({
          id: 'in_primary',
          label: getOwnerDisplayName('primary'),
          sublabel: 'Primary Payroll',
          amount: primaryIncome,
          color: 'var(--pf-owner-primary)',
          kind: 'inflow',
        });
      }
      if (partnerIncome > 1) {
        rawInflows.push({
          id: 'in_partner',
          label: getOwnerDisplayName('partner'),
          sublabel: 'Partner Payroll',
          amount: partnerIncome,
          color: 'var(--pf-owner-partner)',
          kind: 'inflow',
        });
      }
      if (smallBusinessIncome > 1) {
        rawInflows.push({
          id: 'in_business',
          label: 'Small Business',
          sublabel: 'Business Revenue',
          amount: smallBusinessIncome,
          color: isLight ? '#0E7490' : '#4FA8A6', // Nordic Teal
          kind: 'inflow',
        });
      }
      if (effectiveRentalIncome > 1) {
        rawInflows.push({
          id: 'in_rental',
          label: 'Rental Properties',
          sublabel: 'Gross Rent Inflow',
          amount: effectiveRentalIncome,
          color: isLight ? '#0E7490' : '#4FA8A6', // Nordic Teal
          kind: 'inflow',
        });
      }
      if (passiveYieldIncome > 1) {
        rawInflows.push({
          id: 'in_yield',
          label: 'Dividends & Yield',
          sublabel: 'Cash Distributions',
          amount: passiveYieldIncome,
          color: isLight ? '#A36F22' : '#D9A760', // Nordic Ochre
          kind: 'inflow',
        });
      }

      const totalEarnedAndPassiveInflow = rawInflows.reduce((sum, item) => sum + item.amount, 0);
      const totalExpenses = rawCategories.reduce((sum, item) => sum + item.amount, 0);
      const totalInvested = netInvestedMonthly > 1 ? netInvestedMonthly : 0;
      const portfolioDrawdown = netInvestedMonthly < -1 ? Math.abs(netInvestedMonthly) : 0;

      if (portfolioDrawdown > 1) {
        rawInflows.push({
          id: 'in_portfolio_drawdown',
          label: 'Portfolio Drawdown',
          sublabel: 'Recurring Withdrawal',
          amount: portfolioDrawdown,
          color: isLight ? '#6D4C9E' : '#9B82C9', // Muted Nordic Plum
          kind: 'deficit',
        });
      }

      const totalCashSources = totalEarnedAndPassiveInflow + portfolioDrawdown;
      const totalAllocatedOut = totalExpenses + totalInvested;
      const uninvestedCashRetained = totalCashSources - totalAllocatedOut;
      const cashDrawdown = uninvestedCashRetained < -1 ? Math.abs(uninvestedCashRetained) : 0;

      // True Wealth Retained = Earned/Passive Inflow minus Consumption Spend
      // (Investments count as wealth saved, NOT consumption burned)
      const totalWealthSaved = totalEarnedAndPassiveInflow - totalExpenses;
      const savingsRatePct =
        totalEarnedAndPassiveInflow > 0
          ? (totalWealthSaved / totalEarnedAndPassiveInflow) * 100
          : 0;

      // Exact Flow Conservation: sum(left) === totalFlowVolume === sum(right)
      const totalFlowVolume = Math.max(totalCashSources, totalAllocatedOut, 1);

      const inflowItems: FlowItem[] = rawInflows.map((item) => ({
        id: item.id,
        label: item.label,
        sublabel: item.sublabel,
        amount: item.amount,
        pct: (item.amount / totalFlowVolume) * 100,
        color: item.color,
        kind: item.kind,
      }));

      if (cashDrawdown > 1) {
        inflowItems.push({
          id: 'in_drawdown',
          label: 'Cash Drawdown',
          sublabel: 'Savings / Reserve Used',
          amount: cashDrawdown,
          pct: (cashDrawdown / totalFlowVolume) * 100,
          color: isLight ? '#B0352B' : '#E07A70', // Nordic Terracotta
          kind: 'deficit',
        });
      }

      // Cap right-side consumption expense nodes based on card height & whether Investments node is shown
      const hasInvestmentNode = totalInvested > 1;
      const maxExpenseNodes = isH4
        ? hasInvestmentNode ? 6 : 7
        : isH3
        ? hasInvestmentNode ? 4 : 5
        : hasInvestmentNode ? 3 : 4;

      const sortedExpenses = [...rawCategories].sort((a, b) => b.amount - a.amount);
      const topExpenses = sortedExpenses.slice(0, maxExpenseNodes);
      const remainingExpenses = sortedExpenses.slice(maxExpenseNodes);

      const remainingExpenseDetails: FlowItem[] = remainingExpenses.map((rem, rIdx) => ({
        id: `out_${rem.category}`,
        label: rem.category,
        amount: rem.amount,
        pct: (rem.amount / totalFlowVolume) * 100,
        color: getCategoryPieColor(rem.category, maxExpenseNodes + rIdx),
        kind: 'expense',
      }));

      if (remainingExpenses.length > 0) {
        const otherSum = remainingExpenses.reduce((sum, item) => sum + item.amount, 0);
        if (otherSum > 0) {
          topExpenses.push({
            category: `Other (${remainingExpenses.length})`,
            amount: otherSum,
          });
        }
      }

      const outflowItems: FlowItem[] = topExpenses.map((item, idx) => {
        const isOtherRollup = item.category.startsWith('Other (');
        return {
          id: `out_${item.category}`,
          label: item.category,
          amount: item.amount,
          pct: (item.amount / totalFlowVolume) * 100,
          color: isOtherRollup
            ? (isLight ? '#64748B' : '#7E8B9A') // Lifted Nordic Steel Slate
            : getCategoryPieColor(item.category, idx),
          kind: 'expense',
          ...(isOtherRollup && remainingExpenseDetails.length > 0 ? { details: remainingExpenseDetails } : {}),
        };
      });

      // Dedicated Investments & Retirement Outflow Stream (never collapsed into "Other")
      if (hasInvestmentNode) {
        outflowItems.push({
          id: 'out_investments',
          label: 'Investments',
          sublabel: 'Brokerage & Retirement',
          amount: totalInvested,
          pct: (totalInvested / totalFlowVolume) * 100,
          color: isLight ? '#2563EB' : '#5C9CE6', // Nordic Cobalt
          kind: 'investment',
        });
      }

      // Remaining uninvested cash staying in Checking/Savings
      if (uninvestedCashRetained > 1) {
        outflowItems.push({
          id: 'out_retained_savings',
          label: 'Net Cash Retained',
          sublabel: 'Liquid Cash Surplus',
          amount: uninvestedCashRetained,
          pct: (uninvestedCashRetained / totalFlowVolume) * 100,
          color: isLight ? '#1E6B47' : '#64B88E', // Nordic Sage
          kind: 'surplus',
        });
      }

      return {
        inflowItems,
        outflowItems,
        totalInflow: totalEarnedAndPassiveInflow,
        totalExpenses,
        totalInvested,
        uninvestedCashRetained,
        totalWealthSaved,
        savingsRatePct,
        totalFlowVolume,
        activeMonthsLabel,
      };
    }, [
      accounts,
      activeWindowMonths,
      classifications,
      configuredRentalMonthlyIncome,
      isH3,
      isH4,
      isLight,
      isSimpleFinConnected,
      ownership,
      profileTick,
      sanitizedTxs,
      viewMode,
      visibility,
    ]);

    const {
      inflowItems,
      outflowItems,
      totalInflow,
      totalExpenses,
      totalInvested,
      uninvestedCashRetained,
      totalWealthSaved,
      savingsRatePct,
      totalFlowVolume,
      activeMonthsLabel,
    } = sankeyData;

    // Precompute deterministic SVG Sankey node positions and cubic Bezier ribbon paths
    const svgLayout = useMemo(() => {
      const W = 1040;
      const H = isH2 ? 222 : isH4 ? 404 : 298;
      const padY = isH2 ? 12 : 14;
      const padTop = padY;
      const padBottom = padY;
      const usableH = H - padTop - padBottom;
      const nodeW = 14;

      const leftX = isSmall ? 200 : 252;
      const centerX = Math.round(W * 0.49) - nodeW / 2;
      const rightX = W - (isSmall ? 225 : 288) - nodeW;

      const layoutColumn = (items: FlowItem[], gap: number) => {
        if (items.length === 0) return { nodes: [], totalH: 0, startY: padTop };
        const totalGap = Math.max(0, items.length - 1) * gap;
        const availH = Math.max(50, usableH - totalGap);
        const minNodeH = isH2 ? 15 : 19;

        const rawHeights = items.map((it) =>
          Math.max(minNodeH, (it.amount / totalFlowVolume) * availH)
        );
        const rawSum = rawHeights.reduce((s, h) => s + h, 0);
        const scale = rawSum > availH ? availH / rawSum : 1;
        const heights = rawHeights.map((h) => h * scale);
        const totalColH = heights.reduce((s, h) => s + h, 0) + totalGap;
        const startY = padTop + Math.max(0, (usableH - totalColH) / 2);

        let curY = startY;
        const nodes = items.map((it, idx) => {
          const h = heights[idx];
          const node = {
            ...it,
            y: curY,
            h,
            midY: curY + h / 2,
          };
          curY += h + gap;
          return node;
        });

        return { nodes, totalH: totalColH, startY };
      };

      const leftCol = layoutColumn(inflowItems, isH2 ? 8 : 11);
      const rightCol = layoutColumn(outflowItems, isH2 ? 6 : 9);

      const hubH = Math.max(
        70,
        Math.min(
          usableH - 4,
          Math.max(leftCol.totalH, rightCol.totalH) * 0.96
        )
      );
      const hubY = padTop + (usableH - hubH) / 2;

      const leftTotalH = Math.max(
        1,
        leftCol.nodes.reduce((s, n) => s + n.h, 0)
      );
      let hubLeftOffset = hubY;
      const leftLinks = leftCol.nodes.map((node, idx) => {
        const targetH = (node.h / leftTotalH) * hubH;
        const path = makeSankeyRibbonPath(
          leftX + nodeW,
          node.y,
          node.y + node.h,
          centerX,
          hubLeftOffset,
          hubLeftOffset + targetH,
          0.6
        );
        hubLeftOffset += targetH;
        return {
          id: `link_${node.id}`,
          gradId: `grad_${sankeyUid}_l_${idx}`,
          nodeId: node.id,
          color: node.color,
          path,
        };
      });

      const rightTotalH = Math.max(
        1,
        rightCol.nodes.reduce((s, n) => s + n.h, 0)
      );
      let hubRightOffset = hubY;
      const rightLinks = rightCol.nodes.map((node, idx) => {
        const sourceH = (node.h / rightTotalH) * hubH;
        const path = makeSankeyRibbonPath(
          centerX + nodeW,
          hubRightOffset,
          hubRightOffset + sourceH,
          rightX,
          node.y,
          node.y + node.h,
          0.6
        );
        hubRightOffset += sourceH;
        return {
          id: `link_${node.id}`,
          gradId: `grad_${sankeyUid}_r_${idx}`,
          nodeId: node.id,
          color: node.color,
          path,
        };
      });

      return {
        W,
        H,
        nodeW,
        leftX,
        centerX,
        rightX,
        hubY,
        hubH,
        leftNodes: leftCol.nodes,
        rightNodes: rightCol.nodes,
        leftLinks,
        rightLinks,
      };
    }, [inflowItems, outflowItems, isH2, isH4, isSmall, sankeyUid, totalFlowVolume]);

    // Portrait-native Left-to-Right SVG Sankey layout for Mobile (<768px) — Simple E
    const mobileSvgLayout = useMemo(() => {
      const W = 352;
      const H = isH2 ? 196 : 224;
      const padY = 8;
      const usableH = H - padY * 2;
      const nodeW = 8;
      const leftX = 98;
      const centerX = 172;
      const rightX = 244;

      const leftItems: MobileFlowItem[] = inflowItems.map((item) => ({
        ...item,
        shortLabel: getMobileShortLabel(item),
      }));

      // Group right-side destinations cleanly so Cash Saved & Invested are always visible
      // and small expense slivers never crush on narrow mobile screens
      const surplusNode = outflowItems.find((item) => item.kind === 'surplus');
      const investNode = outflowItems.find((item) => item.kind === 'investment');
      const expenseNodes = outflowItems
        .filter((item) => item.kind !== 'surplus' && item.kind !== 'investment')
        .sort((a, b) => b.amount - a.amount);

      const rightItems: MobileFlowItem[] = [];
      if (surplusNode) {
        rightItems.push({
          ...surplusNode,
          shortLabel: getMobileShortLabel(surplusNode),
        });
      }

      const directExpenseSlots = !surplusNode && !investNode ? 2 : 1;
      const directExpenses = expenseNodes.slice(0, directExpenseSlots);
      const remainingExpenses = expenseNodes.slice(directExpenseSlots);

      for (const exp of directExpenses) {
        rightItems.push({
          ...exp,
          shortLabel: getMobileShortLabel(exp),
        });
      }

      if (remainingExpenses.length === 1) {
        const single = remainingExpenses[0];
        rightItems.push({
          ...single,
          shortLabel: single.label.startsWith('Other (') ? 'Other Spend' : getMobileShortLabel(single),
        });
      } else if (remainingExpenses.length > 1) {
        const otherSum = remainingExpenses.reduce((sum, item) => sum + item.amount, 0);
        const flattenedDetails = remainingExpenses
          .flatMap((item) => (item.details && item.details.length > 0 ? item.details : [item]))
          .sort((a, b) => b.amount - a.amount);
        if (otherSum > 0) {
          rightItems.push({
            id: 'out_other_spend',
            label: 'Other Spend',
            shortLabel: 'Other Spend',
            amount: otherSum,
            pct: (otherSum / totalFlowVolume) * 100,
            color: isLight ? '#B0352B' : '#E07A70',
            kind: 'expense',
            details: flattenedDetails,
          });
        }
      }

      if (investNode) {
        rightItems.push({
          ...investNode,
          shortLabel: getMobileShortLabel(investNode),
        });
      }

      const layoutColumn = (items: MobileFlowItem[], gap: number, minNodeH: number) => {
        if (items.length === 0) return { nodes: [] as Array<MobileFlowItem & { y: number; h: number; midY: number }>, totalH: 0 };
        const totalGap = Math.max(0, items.length - 1) * gap;
        const availH = Math.max(40, usableH - totalGap);
        const rawHeights = items.map((it) =>
          Math.max(minNodeH, (it.amount / totalFlowVolume) * availH)
        );
        const rawSum = rawHeights.reduce((s, h) => s + h, 0);
        const scale = rawSum > availH ? availH / rawSum : 1;
        const heights = rawHeights.map((h) => h * scale);
        const totalColH = heights.reduce((s, h) => s + h, 0) + totalGap;
        let curY = padY + Math.max(0, (usableH - totalColH) / 2);

        const nodes = items.map((it, idx) => {
          const h = heights[idx];
          const node = {
            ...it,
            y: curY,
            h,
            midY: curY + h / 2,
          };
          curY += h + gap;
          return node;
        });

        return { nodes, totalH: totalColH };
      };

      const leftCol = layoutColumn(leftItems, 9, 17);
      const rightCol = layoutColumn(rightItems, 10, 22);

      const hubH = Math.max(
        60,
        Math.min(usableH - 10, Math.max(leftCol.totalH, rightCol.totalH) * 0.96)
      );
      const hubY = padY + (usableH - hubH) / 2;

      const leftTotalH = Math.max(1, leftCol.nodes.reduce((s, n) => s + n.h, 0));
      let hubLeftOffset = hubY;
      const leftLinks = leftCol.nodes.map((node, idx) => {
        const targetH = (node.h / leftTotalH) * hubH;
        const path = makeSankeyRibbonPath(
          leftX + nodeW,
          node.y,
          node.y + node.h,
          centerX,
          hubLeftOffset,
          hubLeftOffset + targetH,
          0.5
        );
        hubLeftOffset += targetH;
        return {
          id: `mlink_${node.id}`,
          gradId: `grad_${sankeyUid}_ml_${idx}`,
          nodeId: node.id,
          color: node.color,
          path,
        };
      });

      const rightTotalH = Math.max(1, rightCol.nodes.reduce((s, n) => s + n.h, 0));
      let hubRightOffset = hubY;
      const rightLinks = rightCol.nodes.map((node, idx) => {
        const sourceH = (node.h / rightTotalH) * hubH;
        const path = makeSankeyRibbonPath(
          centerX + nodeW,
          hubRightOffset,
          hubRightOffset + sourceH,
          rightX,
          node.y,
          node.y + node.h,
          0.5
        );
        hubRightOffset += sourceH;
        return {
          id: `mlink_${node.id}`,
          gradId: `grad_${sankeyUid}_mr_${idx}`,
          nodeId: node.id,
          color: node.color,
          path,
        };
      });

      return {
        W,
        H,
        nodeW,
        leftX,
        centerX,
        rightX,
        hubY,
        hubH,
        leftNodes: leftCol.nodes,
        rightNodes: rightCol.nodes,
        leftLinks,
        rightLinks,
      };
    }, [inflowItems, isH2, isLight, outflowItems, sankeyUid, totalFlowVolume]);

    const title = customTitle || 'Household Cashflow Sankey';
    const unitSuffix = viewMode === 'total' ? '' : '/mo';
    const hasMultipleTiers = historyProfile.unlockedTiers.length > 1;
    const windowPillOptions = getDynamicLookbackPillOptions(historyProfile);

    return (
      <div
        className={clsx(
          'w-full h-full flex flex-col justify-between min-h-0 select-text overflow-hidden',
          padding
        )}
      >
        {/* Streamlined Header: Canonical Row 1 (Title + Top-Right Timeframe Slider) + Row 2 Telemetry */}
        <div className={clsx('flex flex-col gap-1 shrink-0 min-w-0', !isH1 && 'mb-1')}>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-6 h-6 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <GitFork className="w-3.5 h-3.5 text-[var(--pf-pos-ink)] rotate-90" />
              </div>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {title}
              </h2>
              <span aria-hidden="true" className="text-[11px] text-[var(--pf-ink-muted)] hidden @card-wide:inline shrink-0">·</span>
              <span className={clsx('text-[11px] truncate hidden @card-wide:inline', THEME.textSecondary)}>
                {activeMonthsLabel}
              </span>
            </div>

            {/* Segmented Controls: 1M | Avg | Total (+ Progressive 3M -> 6M -> 9M -> 12M Tiers) */}
            {isH1 ? (
              <span className="hidden @card-narrow:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] shrink-0">
                {viewMode === 'live'
                  ? '1M'
                  : viewMode === 'total'
                    ? formatLookbackWindowLabel(activeWindowMonths, 'total')
                    : formatLookbackWindowLabel(activeWindowMonths, 'avg')}
              </span>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
                <SegmentedPillControl
                  options={[
                    {
                      id: 'live' as const,
                      label: '1M',
                      title: 'Show rolling 1-month live inflows, spending, and investment contributions',
                    },
                    {
                      id: 'avg' as const,
                      label: hasMultipleTiers ? 'Avg' : formatLookbackWindowLabel(activeWindowMonths, 'avg'),
                      title: `Show trailing ${activeWindowMonths}-month monthly average cashflow`,
                    },
                    {
                      id: 'total' as const,
                      label: hasMultipleTiers ? 'Total' : formatLookbackWindowLabel(activeWindowMonths, 'total'),
                      title: `Show cumulative total cashflow across the past ${activeWindowMonths} months`,
                    },
                  ]}
                  value={viewMode}
                  onChange={(mode) => {
                    setViewMode(mode);
                    setHoveredNodeId(null);
                  }}
                  tone="emerald"
                  ariaLabel="Cash flow view mode"
                />
                {viewMode !== 'live' && hasMultipleTiers && (
                  <div className="hidden @card-wide:inline-flex shrink-0">
                    <SegmentedPillControl
                      options={windowPillOptions}
                      value={String(activeWindowMonths) as DynamicLookbackPillId}
                      onChange={(pill) => {
                        setSelectedWindow(Number(pill) as DynamicLookbackMonths);
                        setHoveredNodeId(null);
                      }}
                      tone="emerald"
                      ariaLabel="Cash flow lookback window"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {!isH1 && (
            <div
              className={clsx(
                'items-center justify-between flex-wrap gap-x-2 gap-y-1 text-[11px] sm:text-xs tabular-nums min-w-0',
                isH2 && (viewMode === 'live' || !hasMultipleTiers) ? 'hidden @card-wide:flex' : 'flex'
              )}
            >
              <div className="flex items-center gap-1.5 @card-wide:gap-2 min-w-0 shrink-0 whitespace-nowrap">
                <span className="text-[var(--pf-ink-sec)]">
                  In{' '}
                  <strong className="text-[var(--pf-pos-ink)] font-semibold kpi-value">
                    <span className="@card-wide:hidden">+{formatMobileNodeMoney(totalInflow)}</span>
                    <span className="hidden @card-wide:inline">+${Math.round(totalInflow).toLocaleString()}{unitSuffix}</span>
                  </strong>
                </span>
                <span aria-hidden="true" className="text-[var(--pf-border-strong)] shrink-0">·</span>
                <span className="text-[var(--pf-ink-sec)]">
                  Spend{' '}
                  <strong className="text-[var(--pf-neg-ink)] font-semibold kpi-value">
                    <span className="@card-wide:hidden">-{formatMobileNodeMoney(totalExpenses)}</span>
                    <span className="hidden @card-wide:inline">-${Math.round(totalExpenses).toLocaleString()}{unitSuffix}</span>
                  </strong>
                </span>
                {totalInvested > 1 && (
                  <span className="hidden @card-wide:inline-flex items-center gap-2 text-[var(--pf-ink-sec)] shrink-0">
                    <span aria-hidden="true" className="text-[var(--pf-border-strong)]">·</span>
                    <span>
                      Inv{' '}
                      <strong className="text-[var(--pf-accent-ink)] font-semibold kpi-value">
                        ${Math.round(totalInvested).toLocaleString()}{unitSuffix}
                      </strong>
                    </span>
                  </span>
                )}
                <span className="hidden @card-wide:inline-flex items-center gap-2 text-[var(--pf-ink-sec)] shrink-0">
                  <span aria-hidden="true" className="text-[var(--pf-border-strong)]">·</span>
                  <span>
                    Saved{' '}
                    <strong
                      className={clsx(
                        'font-semibold kpi-value',
                        totalWealthSaved >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'
                      )}
                    >
                      {totalWealthSaved >= 0 ? '+' : '-'}$
                      {Math.abs(Math.round(totalWealthSaved)).toLocaleString()}{unitSuffix} ({savingsRatePct.toFixed(0)}%)
                    </strong>
                  </span>
                </span>
              </div>

              {viewMode !== 'live' && hasMultipleTiers ? (
                <div className="inline-flex @card-wide:hidden shrink-0 max-w-full overflow-x-auto no-scrollbar">
                  <SegmentedPillControl
                    options={windowPillOptions}
                    value={String(activeWindowMonths) as DynamicLookbackPillId}
                    onChange={(pill) => {
                      setSelectedWindow(Number(pill) as DynamicLookbackMonths);
                      setHoveredNodeId(null);
                    }}
                    tone="emerald"
                    ariaLabel="Cash flow lookback window"
                  />
                </div>
              ) : (
                <span
                  className={clsx(
                    'text-[11px] font-semibold tabular-nums shrink-0 @card-wide:hidden',
                    totalWealthSaved >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'
                  )}
                >
                  {savingsRatePct.toFixed(0)}% saved
                </span>
              )}
            </div>
          )}
        </div>

        {/* Height 1 Compact KPI View */}
        {isH1 ? (
          <CardMetricStrip
            className="my-auto"
            divided
            items={[
              {
                id: 'in',
                label: 'Inflow',
                value: `+$${Math.round(totalInflow).toLocaleString()}`,
                valueClassName: 'text-emerald-400',
              },
              {
                id: 'out',
                label: 'Spend',
                value: `-$${Math.round(totalExpenses).toLocaleString()}`,
                valueClassName: 'text-rose-400',
              },
              {
                id: 'saved',
                label: 'Saved',
                value: `${savingsRatePct.toFixed(0)}%`,
                valueClassName: totalWealthSaved >= 0 ? 'text-emerald-400' : 'text-rose-400',
              },
            ]}
          />
        ) : useCompactFlow ? (
          /* Mobile (<768px) Simple E Left-to-Right Sankey & Tablet (768–1023px) Compact Layout */
          (() => {
            const isTabletCompact = !isMobile && useCompactFlow;

            if (isTabletCompact) {
              const isCompactDensity = density === 'compact';
              const tabletMaxIn = isH2 ? 2 : isH4 ? (isCompactDensity ? 4 : 5) : (isCompactDensity ? 3 : 4);
              const tabletMaxOut = isH2 ? 2 : isH4 ? (isCompactDensity ? 4 : 5) : (isCompactDensity ? 3 : 4);
              const tabletOutflows = outflowItems.slice(0, tabletMaxOut);
              const tabletHiddenCount = Math.max(0, outflowItems.length - tabletOutflows.length);
              return (
                <div className="w-full flex-1 min-h-0 overflow-hidden flex flex-col justify-between gap-1.5 pt-0.5">
                  {/* Compact Flow Summary Strip */}
                  <div className="flex items-center gap-2 shrink-0">
                    <CardSegmentedBar
                      className="flex-1"
                      size="micro"
                      hoveredId={hoveredNodeId}
                      items={inflowItems.map((item) => ({
                        id: item.id,
                        pct: Math.max(3, item.pct),
                        color: item.color,
                      }))}
                      ariaLabel="Inflow summary"
                    />
                    <CardSegmentedBar
                      className="flex-1"
                      size="micro"
                      hoveredId={hoveredNodeId}
                      items={outflowItems.map((item) => ({
                        id: item.id,
                        pct: Math.max(2.5, item.pct),
                        color: item.color,
                      }))}
                      ariaLabel="Outflow summary"
                    />
                  </div>

                  {/* 2-Column Side-by-Side Inflows & Outflows (fits cleanly inside fixed H2-H4 tablet card heights) */}
                  <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-0 overflow-hidden items-start">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider font-semibold text-[var(--pf-ink-muted)] min-w-0">
                        <span className="truncate">Inflows</span>
                        <span className="text-[var(--pf-pos-ink)] tabular-nums shrink-0">+${Math.round(totalInflow).toLocaleString()}</span>
                      </div>
                      <div className="space-y-1">
                        {inflowItems.slice(0, tabletMaxIn).map((item) => {
                          const isActive = hoveredNodeId === item.id;
                          const isDimmed = hoveredNodeId !== null && !isActive;
                          return (
                            <button
                              key={`tab_in_${item.id}`}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() => setHoveredNodeId((prev) => (prev === item.id ? null : item.id))}
                              className={clsx(
                                'w-full flex items-center justify-between gap-1.5 px-2 py-0.5 rounded-[6px] border text-left transition-opacity cursor-pointer min-w-0',
                                isActive
                                  ? 'bg-[var(--pf-surface-alt)] border-[var(--pf-border-strong)]'
                                  : 'bg-[var(--pf-surface-alt)]/55 border-[var(--pf-border)]',
                                isDimmed && 'opacity-45'
                              )}
                            >
                              <span className="flex items-center gap-1.5 min-w-0">
                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span className="text-[11px] font-medium text-[var(--pf-ink)] truncate">{item.label}</span>
                              </span>
                              <span className="text-[11px] font-semibold tabular-nums text-[var(--pf-ink)] shrink-0">
                                ${Math.round(item.amount).toLocaleString()}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider font-semibold text-[var(--pf-ink-muted)] min-w-0">
                        <span className="truncate">Outflows</span>
                        <span className={clsx('tabular-nums shrink-0', totalWealthSaved >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
                          {savingsRatePct.toFixed(0)}% saved
                        </span>
                      </div>
                      <div className="space-y-1">
                        {tabletOutflows.map((item) => {
                          const isActive = hoveredNodeId === item.id;
                          const isDimmed = hoveredNodeId !== null && !isActive;
                          return (
                            <button
                              key={`tab_out_${item.id}`}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() => setHoveredNodeId((prev) => (prev === item.id ? null : item.id))}
                              className={clsx(
                                'w-full flex items-center justify-between gap-1.5 px-2 py-0.5 rounded-[6px] border text-left transition-opacity cursor-pointer min-w-0',
                                isActive
                                  ? 'bg-[var(--pf-surface-alt)] border-[var(--pf-border-strong)]'
                                  : 'bg-[var(--pf-surface-alt)]/55 border-[var(--pf-border)]',
                                isDimmed && 'opacity-45'
                              )}
                            >
                              <span className="flex items-center gap-1.5 min-w-0">
                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span
                                  className={clsx(
                                    'text-[11px] truncate',
                                    item.kind === 'surplus'
                                      ? 'font-semibold text-[var(--pf-pos-ink)]'
                                      : item.kind === 'investment'
                                      ? 'font-semibold text-[var(--pf-accent-ink)]'
                                      : 'font-medium text-[var(--pf-ink)]'
                                  )}
                                >
                                  {item.label}
                                </span>
                              </span>
                              <span className="text-[11px] font-semibold tabular-nums text-[var(--pf-ink)] shrink-0">
                                ${Math.round(item.amount).toLocaleString()}
                              </span>
                            </button>
                          );
                        })}
                        {tabletHiddenCount > 0 && !isH2 && (
                          <div className="text-[10px] text-[var(--pf-ink-muted)] text-right pr-1 truncate">
                            +{tabletHiddenCount} more
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            // Mobile (<768px): Simple E — Portrait-Tuned Native Left-to-Right SVG Sankey
            const activeMobileNode =
              hoveredNodeId
                ? [...mobileSvgLayout.leftNodes, ...mobileSvgLayout.rightNodes].find(
                    (n) => n.id === hoveredNodeId
                  ) || null
                : null;

            const toggleMobileNode = (nodeId: string) =>
              setHoveredNodeId((prev) => (prev === nodeId ? null : nodeId));

            const handleNodeKeyDown = (e: React.KeyboardEvent, nodeId: string) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleMobileNode(nodeId);
              }
            };

            if (mobileSvgLayout.leftNodes.length === 0 && mobileSvgLayout.rightNodes.length === 0) {
              return (
                <div className="w-full py-6 text-center text-xs text-[var(--pf-ink-muted)]">
                  No cashflow data for this window
                </div>
              );
            }

            return (
              <div data-chart-wave={sankeyReplayWave} className="w-full flex flex-col pt-1">
                <svg
                  viewBox={`0 0 ${mobileSvgLayout.W} ${mobileSvgLayout.H}`}
                  preserveAspectRatio="xMidYMid meet"
                  style={{ aspectRatio: `${mobileSvgLayout.W} / ${mobileSvgLayout.H}` }}
                  className="w-full h-auto block select-none"
                  role="img"
                  aria-label="Household cashflow sankey diagram"
                >
                  <defs>
                    {mobileSvgLayout.leftLinks.map((link) => (
                      <linearGradient key={link.gradId} id={link.gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor={link.color} stopOpacity={isLight ? 0.56 : 0.68} />
                        <stop offset="100%" stopColor={link.color} stopOpacity={isLight ? 0.18 : 0.22} />
                      </linearGradient>
                    ))}
                    {mobileSvgLayout.rightLinks.map((link) => (
                      <linearGradient key={link.gradId} id={link.gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor={link.color} stopOpacity={isLight ? 0.18 : 0.22} />
                        <stop offset="100%" stopColor={link.color} stopOpacity={isLight ? 0.58 : 0.72} />
                      </linearGradient>
                    ))}
                  </defs>

                  <g className="pf-sankey-flow">
                    {mobileSvgLayout.leftLinks.map((link) => {
                      const isActive = hoveredNodeId === link.nodeId;
                      const isDimmed = hoveredNodeId !== null && !isActive;
                      return (
                        <path
                          key={link.id}
                          d={link.path}
                          fill={`url(#${link.gradId})`}
                          fillOpacity={isActive ? 1 : isDimmed ? 0.18 : 0.88}
                          stroke={link.color}
                          strokeOpacity={isActive ? 0.9 : isDimmed ? 0.08 : 0.22}
                          strokeWidth={isActive ? 1.2 : 0.4}
                          onClick={() => toggleMobileNode(link.nodeId)}
                          className="cursor-pointer transition-[fill-opacity,stroke-opacity] duration-150 ease-out"
                        />
                      );
                    })}

                    {mobileSvgLayout.rightLinks.map((link) => {
                      const isActive = hoveredNodeId === link.nodeId;
                      const isDimmed = hoveredNodeId !== null && !isActive;
                      return (
                        <path
                          key={link.id}
                          d={link.path}
                          fill={`url(#${link.gradId})`}
                          fillOpacity={isActive ? 1 : isDimmed ? 0.18 : 0.88}
                          stroke={link.color}
                          strokeOpacity={isActive ? 0.9 : isDimmed ? 0.08 : 0.22}
                          strokeWidth={isActive ? 1.2 : 0.4}
                          onClick={() => toggleMobileNode(link.nodeId)}
                          className="cursor-pointer transition-[fill-opacity,stroke-opacity] duration-150 ease-out"
                        />
                      );
                    })}
                  </g>

                  {/* Center Household Pool Hub */}
                  <rect
                    x={mobileSvgLayout.centerX}
                    y={mobileSvgLayout.hubY}
                    width={mobileSvgLayout.nodeW}
                    height={mobileSvgLayout.hubH}
                    fill="var(--pf-surface)"
                  />
                  <rect
                    x={mobileSvgLayout.centerX}
                    y={mobileSvgLayout.hubY}
                    width={mobileSvgLayout.nodeW}
                    height={mobileSvgLayout.hubH}
                    fill="var(--pf-ink)"
                    fillOpacity={0.88}
                  />

                  {/* Left Inflow Nodes & Crisp 2-Line Labels */}
                  {mobileSvgLayout.leftNodes.map((node) => {
                    const isActive = hoveredNodeId === node.id;
                    const isDimmed = hoveredNodeId !== null && !isActive;
                    const compact = node.h < 27;
                    return (
                      <g
                        key={`mob_l_${node.id}`}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isActive}
                        aria-label={`${node.label}: $${Math.round(node.amount).toLocaleString()} (${node.pct.toFixed(0)}%)`}
                        onClick={() => toggleMobileNode(node.id)}
                        onKeyDown={(e) => handleNodeKeyDown(e, node.id)}
                        opacity={isDimmed ? 0.35 : 1}
                        className="cursor-pointer transition-opacity duration-150 ease-out focus:outline-none"
                      >
                        <path
                          d={makeSankeyNodeBarPath(
                            mobileSvgLayout.leftX,
                            node.y,
                            mobileSvgLayout.nodeW,
                            node.h,
                            3,
                            0
                          )}
                          fill={node.color}
                          stroke={isActive ? 'var(--pf-ink)' : 'none'}
                          strokeWidth={isActive ? 1.2 : 0}
                        />
                        {compact ? (
                          <text
                            x={mobileSvgLayout.leftX - 7}
                            y={node.midY}
                            textAnchor="end"
                            dominantBaseline="middle"
                            fill="var(--pf-ink)"
                            fontSize={10.5}
                            fontWeight={600}
                          >
                            {node.shortLabel}{' '}
                            <tspan fill="var(--pf-ink-muted)" fontWeight={500} className="kpi-value">
                              {formatMobileNodeMoney(node.amount)}
                            </tspan>
                          </text>
                        ) : (
                          <>
                            <text
                              x={mobileSvgLayout.leftX - 7}
                              y={node.midY - 6.5}
                              textAnchor="end"
                              dominantBaseline="middle"
                              fill="var(--pf-ink)"
                              fontSize={11.5}
                              fontWeight={600}
                            >
                              {node.shortLabel}
                            </text>
                            <text
                              x={mobileSvgLayout.leftX - 7}
                              y={node.midY + 7.5}
                              textAnchor="end"
                              dominantBaseline="middle"
                              fill="var(--pf-ink-sec)"
                              fontSize={10.5}
                              fontWeight={600}
                              className="kpi-value"
                            >
                              {formatMobileNodeMoney(node.amount)} · {node.pct.toFixed(0)}%
                            </text>
                          </>
                        )}
                      </g>
                    );
                  })}

                  {/* Right Outflow & Savings Nodes & Crisp 2-Line Labels */}
                  {mobileSvgLayout.rightNodes.map((node) => {
                    const isActive = hoveredNodeId === node.id;
                    const isDimmed = hoveredNodeId !== null && !isActive;
                    const compact = node.h < 27;
                    const labelFill =
                      node.kind === 'surplus'
                        ? 'var(--pf-pos-ink)'
                        : node.kind === 'investment'
                          ? 'var(--pf-accent-ink)'
                          : 'var(--pf-ink)';
                    return (
                      <g
                        key={`mob_r_${node.id}`}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isActive}
                        aria-label={`${node.label}: $${Math.round(node.amount).toLocaleString()} (${node.pct.toFixed(0)}%)`}
                        onClick={() => toggleMobileNode(node.id)}
                        onKeyDown={(e) => handleNodeKeyDown(e, node.id)}
                        opacity={isDimmed ? 0.35 : 1}
                        className="cursor-pointer transition-opacity duration-150 ease-out focus:outline-none"
                      >
                        <path
                          d={makeSankeyNodeBarPath(
                            mobileSvgLayout.rightX,
                            node.y,
                            mobileSvgLayout.nodeW,
                            node.h,
                            0,
                            3
                          )}
                          fill={node.color}
                          stroke={isActive ? 'var(--pf-ink)' : 'none'}
                          strokeWidth={isActive ? 1.2 : 0}
                        />
                        {compact ? (
                          <text
                            x={mobileSvgLayout.rightX + mobileSvgLayout.nodeW + 7}
                            y={node.midY}
                            textAnchor="start"
                            dominantBaseline="middle"
                            fill={labelFill}
                            fontSize={10.5}
                            fontWeight={600}
                          >
                            {node.shortLabel}{' '}
                            <tspan fill="var(--pf-ink-muted)" fontWeight={500} className="kpi-value">
                              {formatMobileNodeMoney(node.amount)}
                            </tspan>
                          </text>
                        ) : (
                          <>
                            <text
                              x={mobileSvgLayout.rightX + mobileSvgLayout.nodeW + 7}
                              y={node.midY - 6.5}
                              textAnchor="start"
                              dominantBaseline="middle"
                              fill={labelFill}
                              fontSize={11.5}
                              fontWeight={node.kind === 'surplus' || node.kind === 'investment' ? 700 : 600}
                            >
                              {node.shortLabel}
                            </text>
                            <text
                              x={mobileSvgLayout.rightX + mobileSvgLayout.nodeW + 7}
                              y={node.midY + 7.5}
                              textAnchor="start"
                              dominantBaseline="middle"
                              fill="var(--pf-ink-sec)"
                              fontSize={10.5}
                              fontWeight={600}
                              className="kpi-value"
                            >
                              {formatMobileNodeMoney(node.amount)} · {node.pct.toFixed(0)}%
                            </text>
                          </>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Optional 1-Line Tap-to-Peek Detail Strip (M11 smooth height reveal) */}
                <CollapsibleTray isOpen={Boolean(activeMobileNode)}>
                  {activeMobileNode && (
                    <div className="mt-2 pt-2 border-t border-[var(--pf-border)] text-[11.5px] text-[var(--pf-ink-sec)]">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pf-ink)] min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: activeMobileNode.color }}
                          />
                          <span className="truncate">{activeMobileNode.label}</span>
                        </span>
                        <span className="font-semibold tabular-nums text-[var(--pf-ink)] shrink-0">
                          ${Math.round(activeMobileNode.amount).toLocaleString()}{unitSuffix}{' '}
                          <span className="font-normal text-[var(--pf-ink-muted)]">
                            ({activeMobileNode.pct.toFixed(0)}%)
                          </span>
                        </span>
                      </div>
                      {activeMobileNode.details && activeMobileNode.details.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                          {activeMobileNode.details.map((detail) => (
                            <span key={`mob_det_${detail.id}`} className="inline-flex items-center gap-1">
                              <span>{detail.label}</span>
                              <strong className="font-semibold text-[var(--pf-ink-sec)]">
                                ${Math.round(detail.amount).toLocaleString()}
                              </strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </CollapsibleTray>
              </div>
            );
          })()
        ) : (
          /* Desktop Heights 2, 3, 4: Full-Bleed Hero SVG Sankey Flow Diagram */
          <div data-chart-wave={sankeyReplayWave} className="w-full flex-1 min-h-0 relative flex items-center justify-center overflow-hidden">
            <svg
              viewBox={`0 0 ${svgLayout.W} ${svgLayout.H}`}
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-full max-h-full select-none"
              role="img"
              aria-label={`Household cashflow sankey diagram: ${inflowItems.length} inflow sources and ${outflowItems.length} outflow destinations totaling $${Math.round(totalFlowVolume).toLocaleString()}`}
            >
              <defs>
                {svgLayout.leftLinks.map((link) => (
                  <linearGradient key={link.gradId} id={link.gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={link.color} stopOpacity={isLight ? 0.48 : 0.62} />
                    <stop offset="100%" stopColor={link.color} stopOpacity={isLight ? 0.2 : 0.28} />
                  </linearGradient>
                ))}
                {svgLayout.rightLinks.map((link) => (
                  <linearGradient key={link.gradId} id={link.gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={link.color} stopOpacity={isLight ? 0.2 : 0.28} />
                    <stop offset="100%" stopColor={link.color} stopOpacity={isLight ? 0.48 : 0.62} />
                  </linearGradient>
                ))}
              </defs>

              <g className="pf-sankey-flow">
                {/* Left -> Center Ribbons */}
                {svgLayout.leftLinks.map((link) => {
                  const isHovered = hoveredNodeId === link.nodeId;
                  const isDimmed = hoveredNodeId !== null && !isHovered;
                  return (
                    <path
                      key={link.id}
                      d={link.path}
                      fill={`url(#${link.gradId})`}
                      fillOpacity={isHovered ? 1 : isDimmed ? 0.18 : 0.88}
                      stroke={link.color}
                      strokeOpacity={isHovered ? 0.95 : isDimmed ? 0.12 : 0.26}
                      strokeWidth={isHovered ? 1.75 : 0.5}
                      onMouseEnter={() => setHoveredNodeId(link.nodeId)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      className="cursor-pointer transition-[fill-opacity,stroke-opacity,stroke-width] duration-200 ease-out"
                    />
                  );
                })}

                {/* Center -> Right Ribbons */}
                {svgLayout.rightLinks.map((link) => {
                  const isHovered = hoveredNodeId === link.nodeId;
                  const isDimmed = hoveredNodeId !== null && !isHovered;
                  return (
                    <path
                      key={link.id}
                      d={link.path}
                      fill={`url(#${link.gradId})`}
                      fillOpacity={isHovered ? 1 : isDimmed ? 0.18 : 0.88}
                      stroke={link.color}
                      strokeOpacity={isHovered ? 0.95 : isDimmed ? 0.12 : 0.26}
                      strokeWidth={isHovered ? 1.75 : 0.5}
                      onMouseEnter={() => setHoveredNodeId(link.nodeId)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      className="cursor-pointer transition-[fill-opacity,stroke-opacity,stroke-width] duration-200 ease-out"
                    />
                  );
                })}
              </g>

              {/* Center Household Pool Hub */}
              <g>
                <rect
                  x={svgLayout.centerX}
                  y={svgLayout.hubY}
                  width={svgLayout.nodeW}
                  height={svgLayout.hubH}
                  fill="var(--pf-surface)"
                />
                <rect
                  x={svgLayout.centerX}
                  y={svgLayout.hubY}
                  width={svgLayout.nodeW}
                  height={svgLayout.hubH}
                  fill="var(--pf-ink)"
                  fillOpacity={0.92}
                />
              </g>

              {/* Left Inflow Nodes & Labels */}
              {svgLayout.leftNodes.map((node) => {
                const isHovered = hoveredNodeId === node.id;
                const isDimmed = hoveredNodeId !== null && !isHovered;
                const useSingleLine = node.h < 27;
                const shortLabel = truncateLabel(node.label, useSingleLine ? (isSmall ? 12 : 17) : (isSmall ? 14 : 18));
                const textColor =
                  node.id === 'in_primary'
                    ? 'var(--pf-owner-primary-ink)'
                    : node.id === 'in_partner'
                      ? 'var(--pf-owner-partner-ink)'
                      : node.id === 'in_yield'
                        ? 'var(--pf-ochre-ink)'
                        : node.color;
                return (
                  <g
                    key={node.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isHovered}
                    aria-label={`${node.label}: $${Math.round(node.amount).toLocaleString()} (${node.pct.toFixed(0)}%)`}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onFocus={() => setHoveredNodeId(node.id)}
                    onBlur={() => setHoveredNodeId((prev) => (prev === node.id ? null : prev))}
                    onClick={() => setHoveredNodeId((prev) => (prev === node.id ? null : node.id))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setHoveredNodeId((prev) => (prev === node.id ? null : node.id));
                      } else if (e.key === 'Escape') {
                        setHoveredNodeId(null);
                      }
                    }}
                    className="cursor-pointer transition-opacity duration-200 ease-out"
                    opacity={isDimmed ? 0.42 : 1}
                  >
                    <path
                      d={makeSankeyNodeBarPath(
                        svgLayout.leftX,
                        node.y,
                        svgLayout.nodeW,
                        node.h,
                        3.5,
                        0
                      )}
                      fill={node.color}
                      stroke={isHovered ? 'var(--pf-ink)' : 'none'}
                      strokeWidth={isHovered ? 1.5 : 0}
                    />
                    {useSingleLine ? (
                      <text
                        x={svgLayout.leftX - 10}
                        y={node.midY}
                        textAnchor="end"
                        dominantBaseline="middle"
                        fill="var(--pf-ink)"
                        fontSize={11.5}
                        fontWeight={600}
                      >
                        {shortLabel}
                        <tspan fill={textColor} fontWeight={700} className="kpi-value">
                          {' · '}${Math.round(node.amount).toLocaleString()} ({node.pct.toFixed(0)}%)
                        </tspan>
                      </text>
                    ) : (
                      <>
                        <text
                          x={svgLayout.leftX - 10}
                          y={node.midY - 6}
                          textAnchor="end"
                          dominantBaseline="middle"
                          fill="var(--pf-ink)"
                          fontSize={12.5}
                          fontWeight={600}
                        >
                          {shortLabel}
                        </text>
                        <text
                          x={svgLayout.leftX - 10}
                          y={node.midY + 9}
                          textAnchor="end"
                          dominantBaseline="middle"
                          fill={textColor}
                          fontSize={11.5}
                          fontWeight={700}
                          className="kpi-value"
                        >
                          ${Math.round(node.amount).toLocaleString()}{unitSuffix} ({node.pct.toFixed(0)}%)
                        </text>
                      </>
                    )}
                  </g>
                );
              })}

              {/* Right Outflow (Expenses + Investments + Net Cash Retained) Nodes & Labels */}
              {svgLayout.rightNodes.map((node) => {
                const isHovered = hoveredNodeId === node.id;
                const isDimmed = hoveredNodeId !== null && !isHovered;
                const shortLabel = truncateLabel(node.label, isSmall ? 15 : 20);
                const labelFill =
                  node.kind === 'surplus'
                    ? 'var(--pf-pos-ink)'
                    : node.kind === 'investment'
                    ? 'var(--pf-accent-ink)'
                    : 'var(--pf-ink)';
                const amountFill =
                  node.kind === 'surplus'
                    ? 'var(--pf-pos-ink)'
                    : node.kind === 'investment'
                    ? 'var(--pf-accent-ink)'
                    : 'var(--pf-ink-sec)';

                return (
                  <g
                    key={node.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isHovered}
                    aria-label={`${node.label}: $${Math.round(node.amount).toLocaleString()} (${node.pct.toFixed(0)}%)`}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onFocus={() => setHoveredNodeId(node.id)}
                    onBlur={() => setHoveredNodeId((prev) => (prev === node.id ? null : prev))}
                    onClick={() => setHoveredNodeId((prev) => (prev === node.id ? null : node.id))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setHoveredNodeId((prev) => (prev === node.id ? null : node.id));
                      } else if (e.key === 'Escape') {
                        setHoveredNodeId(null);
                      }
                    }}
                    className="cursor-pointer transition-opacity duration-200 ease-out"
                    opacity={isDimmed ? 0.42 : 1}
                  >
                    <path
                      d={makeSankeyNodeBarPath(
                        svgLayout.rightX,
                        node.y,
                        svgLayout.nodeW,
                        node.h,
                        0,
                        3.5
                      )}
                      fill={node.color}
                      stroke={isHovered ? 'var(--pf-ink)' : 'none'}
                      strokeWidth={isHovered ? 1.5 : 0}
                    />
                    <text
                      x={svgLayout.rightX + svgLayout.nodeW + 10}
                      y={node.midY}
                      textAnchor="start"
                      dominantBaseline="middle"
                      fill={labelFill}
                      fontSize={12.5}
                      fontWeight={node.kind === 'surplus' || node.kind === 'investment' ? 700 : 600}
                    >
                      {shortLabel}
                      <tspan fill={amountFill} fontWeight={600} className="kpi-value">
                        {' · '}${Math.round(node.amount).toLocaleString()} ({node.pct.toFixed(0)}%)
                      </tspan>
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
        <div className="sr-only"><table>
          <caption>Household cashflow summary</caption>
          <thead>
            <tr>
              <th>Category</th>
              <th>Type</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {inflowItems.map((n) => (
              <tr key={`in_${n.id}`}>
                <td>{n.label}</td>
                <td>Inflow</td>
                <td>${Math.round(n.amount).toLocaleString()}</td>
              </tr>
            ))}
            {outflowItems.map((n) => (
              <tr key={`out_${n.id}`}>
                <td>{n.label}</td>
                <td>Outflow</td>
                <td>${Math.round(n.amount).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    );
  }
);
