import React, { useId, useMemo, useState } from 'react';
import { GitFork, Calendar, Clock } from 'lucide-react';
import clsx from 'clsx';
import {
  CardHeight,
  CardSize,
  DisplayDensity,
  getCardPadding,
  normalizeDensity,
} from '../../layoutConfig';
import {
  calculateCategorySpendingInWindow,
  calculateInvestmentCashflow,
  calculateTrailingYearMonthlyBurn,
  deduplicateAndSanitizeTransactions,
  filterVisibleSanitizedTransactions,
  getCategoryPieColor,
  isTrueIncomeTransaction,
} from '../../lib/transactionUtils';
import {
  AccountClassificationMap,
  AccountOwnershipMap,
  getAccountOwnership,
} from '../../lib/accountClassification';
import { RentalProperty } from '../../types/rental';
import { calculateRentalMetrics, loadRentalProperties } from '../../lib/rentalStorage';

type SankeyPeriodMode = 'live' | '12m';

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
}

interface FlowItem {
  id: string;
  label: string;
  sublabel?: string;
  amount: number;
  pct: number;
  color: string;
  kind?: 'inflow' | 'expense' | 'investment' | 'surplus' | 'deficit';
}

const DEFAULT_DEMO_RENTAL_ADDRESS = '742 Evergreen Terrace, Unit A & B';

function formatCompactMoney(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1000000) return `$${(val / 1000000).toFixed(2)}M`;
  if (abs >= 10000) return `$${(val / 1000).toFixed(1)}k`;
  return `$${Math.round(val).toLocaleString()}`;
}

function truncateLabel(label: string, maxLen: number): string {
  if (label.length <= maxLen) return label;
  if (label === 'Rental Property Expenses') return 'Rental Prop. Exp.';
  return `${label.slice(0, Math.max(4, maxLen - 1)).trimEnd()}…`;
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

    const [periodMode, setPeriodMode] = useState<SankeyPeriodMode>('12m');
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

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

    // Rental Properties gross monthly income (suppress untouched Simpsons demo duplex in live mode)
    const rentalPropsList = useMemo(() => {
      const list =
        rentalProperties && rentalProperties.length > 0
          ? rentalProperties
          : loadRentalProperties();
      if (isSimpleFinConnected) {
        return list.filter((prop) => prop.address !== DEFAULT_DEMO_RENTAL_ADDRESS);
      }
      return list;
    }, [rentalProperties, isSimpleFinConnected]);

    const configuredRentalMonthlyIncome = useMemo(
      () =>
        rentalPropsList.reduce(
          (sum, prop) => sum + calculateRentalMetrics(prop).grossMonthlyRent,
          0
        ),
      [rentalPropsList]
    );

    // Compute combined household inflows (Saahir + Yasmeen + Rental + Dividends/Yield)
    // and outflows (Consumption Categories + Explicit Investments + Net Cash Retained)
    const sankeyData = useMemo(() => {
      const sanitizedTxs = deduplicateAndSanitizeTransactions(
        visibleTransactions,
        accounts,
        classifications
      );

      const accountById = new Map<string, any>();
      const accountByName = new Map<string, any>();
      for (const acc of accounts) {
        if (acc?.id) accountById.set(String(acc.id), acc);
        if (acc?.name) accountByName.set(String(acc.name).toLowerCase(), acc);
      }

      const resolveEarner = (tx: any): 'saahir' | 'yasmeen' => {
        if (tx?.accountId && accountById.has(String(tx.accountId))) {
          const own = getAccountOwnership(accountById.get(String(tx.accountId)), ownership);
          if (own === 'saahir' || own === 'yasmeen') return own;
        }
        if (tx?.accountName && accountByName.has(String(tx.accountName).toLowerCase())) {
          const own = getAccountOwnership(
            accountByName.get(String(tx.accountName).toLowerCase()),
            ownership
          );
          if (own === 'saahir' || own === 'yasmeen') return own;
        }
        const desc = String(tx?.description || tx?.name || '').toLowerCase();
        if (
          desc.includes('yasmeen') ||
          desc.includes('medical') ||
          desc.includes('health') ||
          desc.includes('hospital') ||
          desc.includes('clinic') ||
          desc.includes('wife')
        ) {
          return 'yasmeen';
        }
        return 'saahir';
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

      let saahirIncome = 0;
      let yasmeenIncome = 0;
      let passiveYieldIncome = 0;
      let bankRentalIncome = 0;
      let netInvestedMonthly = 0;
      let rawCategories: Array<{ category: string; amount: number }> = [];
      let activeMonthsLabel = '';

      if (periodMode === 'live') {
        // Exact 1-calendar-month rolling window shared by Inflows, Expenses, and Investments
        const rollingWindow = getRollingOneMonthWindow(latestTxDate);
        activeMonthsLabel = rollingWindow.label;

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
            passiveYieldIncome += amt / incomeDivisor;
          } else if (isBankRentalIncome(tx)) {
            bankRentalIncome += amt / incomeDivisor;
          } else if (resolveEarner(tx) === 'yasmeen') {
            yasmeenIncome += amt / incomeDivisor;
          } else {
            saahirIncome += amt / incomeDivisor;
          }
        }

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

        // Investment contributions strictly in the exact same rolling 1M window
        const invFlow = calculateInvestmentCashflow(
          sanitizedTxs,
          rollingWindow.start,
          rollingWindow.end,
          visibility,
          accounts,
          classifications
        );
        netInvestedMonthly = invFlow.netInvested;

        // Demo mode fallbacks only when zero real/configured inflows exist (preserves Overview KPI parity)
        const totalDetectedInflow =
          saahirIncome + yasmeenIncome + passiveYieldIncome + bankRentalIncome + configuredRentalMonthlyIncome;
        if (!isSimpleFinConnected && totalDetectedInflow === 0) {
          saahirIncome = 5800;
          yasmeenIncome = 5300;
          passiveYieldIncome = 400;
          if (netInvestedMonthly === 0 && invFlow.contributionCount === 0) {
            netInvestedMonthly = 2400;
          }
        }
      } else {
        // 12-Month Trailing Average window aligned with MonthlyBurnRateCard
        const oneYearStart = new Date(currentYear, currentMonth - 11, 1, 0, 0, 0, 0);
        const endOfCurrentMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

        // 1. Outflows by Category (100% parity with Monthly Burn Rate card)
        const trailingBurn = calculateTrailingYearMonthlyBurn(
          sanitizedTxs,
          accounts,
          classifications,
          isSimpleFinConnected
        );

        rawCategories = trailingBurn.categories.map((c) => ({
          category: c.category,
          amount: c.monthlyAvg,
        }));

        const unifiedMonthsCount = Math.max(1, trailingBurn.monthsCount);

        // 2. Trailing 12M Inflows
        let trailingIncomeTxs = allIncomeTxs.filter((tx: any) => {
          const d = parseLocalTxDate(tx?.date);
          return d !== null && d >= oneYearStart && d <= endOfCurrentMonth;
        });

        const usedAllTimeFallback = trailingIncomeTxs.length === 0;
        if (usedAllTimeFallback) {
          trailingIncomeTxs = allIncomeTxs;
        }

        const saahirMonths = new Set<string>();
        const yasmeenMonths = new Set<string>();
        let saahirSum = 0;
        let yasmeenSum = 0;
        let passiveSum = 0;
        let bankRentalSum = 0;

        for (const tx of trailingIncomeTxs) {
          const amt = Number(tx.amount) || 0;
          if (amt <= 0) continue;
          const ym = String(tx.date || '').slice(0, 7);
          if (isPassiveDividendOrInterest(tx)) {
            passiveSum += amt;
          } else if (isBankRentalIncome(tx)) {
            bankRentalSum += amt;
          } else if (resolveEarner(tx) === 'yasmeen') {
            yasmeenSum += amt;
            if (ym) yasmeenMonths.add(ym);
          } else {
            saahirSum += amt;
            if (ym) saahirMonths.add(ym);
          }
        }

        const allActiveIncomeMonths = Math.max(
          1,
          Math.min(
            12,
            new Set(trailingIncomeTxs.map((t: any) => String(t.date || '').slice(0, 7)).filter(Boolean))
              .size || unifiedMonthsCount
          )
        );

        // Divide each earner's regular payroll by their own active payroll months (so a recently linked
        // spouse account isn't diluted across earlier unlinked months), while dividing passive yield,
        // bank rental income, expenses, and investments by the shared household window denominator.
        saahirIncome =
          saahirSum > 0
            ? saahirSum / Math.max(1, Math.min(unifiedMonthsCount, saahirMonths.size || allActiveIncomeMonths))
            : 0;
        yasmeenIncome =
          yasmeenSum > 0
            ? yasmeenSum / Math.max(1, Math.min(unifiedMonthsCount, yasmeenMonths.size || allActiveIncomeMonths))
            : 0;
        passiveYieldIncome = passiveSum > 0 ? passiveSum / unifiedMonthsCount : 0;
        bankRentalIncome = bankRentalSum > 0 ? bankRentalSum / unifiedMonthsCount : 0;

        // 3. Trailing 12M Net Investment Contributions over the exact same window & unified divisor
        let invFlow = calculateInvestmentCashflow(
          sanitizedTxs,
          oneYearStart,
          endOfCurrentMonth,
          visibility,
          accounts,
          classifications
        );
        if (invFlow.contributionCount === 0 && invFlow.withdrawalCount === 0 && usedAllTimeFallback) {
          invFlow = calculateInvestmentCashflow(
            sanitizedTxs,
            null,
            null,
            visibility,
            accounts,
            classifications
          );
        }
        netInvestedMonthly = invFlow.netInvested / unifiedMonthsCount;

        const totalDetectedInflow =
          saahirIncome + yasmeenIncome + passiveYieldIncome + bankRentalIncome + configuredRentalMonthlyIncome;
        if (!isSimpleFinConnected && totalDetectedInflow === 0) {
          saahirIncome = 5800;
          yasmeenIncome = 5300;
          passiveYieldIncome = 400;
          if (netInvestedMonthly === 0 && invFlow.contributionCount === 0) {
            netInvestedMonthly = 2400;
          }
        }

        activeMonthsLabel =
          unifiedMonthsCount >= 12
            ? '12-Mo Monthly Avg'
            : `${unifiedMonthsCount}-Mo Trailing Avg`;
      }

      // Demo fallback categories if no transactions are present in Demo mode
      if (rawCategories.length === 0 && !isSimpleFinConnected) {
        rawCategories = [
          { category: 'Rent', amount: 2100 },
          { category: 'Dining', amount: 680 },
          { category: 'Shopping', amount: 520 },
          { category: 'Travel', amount: 340 },
          { category: 'Car', amount: 290 },
          { category: 'Subscriptions', amount: 145 },
          { category: 'Health/Beauty', amount: 125 },
        ];
      }

      // Deduplicate rental income between Rental Tab config and bank feed
      const effectiveRentalIncome = Math.max(configuredRentalMonthlyIncome, bankRentalIncome);

      // Build Left-Side Inflow Sources
      const rawInflows: Array<{
        id: string;
        label: string;
        sublabel: string;
        amount: number;
        color: string;
        kind: 'inflow' | 'deficit';
      }> = [];

      if (saahirIncome > 1) {
        rawInflows.push({
          id: 'in_saahir',
          label: 'Saahir (Me)',
          sublabel: 'Primary Payroll',
          amount: saahirIncome,
          color: '#10B981', // Emerald
          kind: 'inflow',
        });
      }
      if (yasmeenIncome > 1) {
        rawInflows.push({
          id: 'in_yasmeen',
          label: 'Yasmeen (Wife)',
          sublabel: 'Partner Payroll',
          amount: yasmeenIncome,
          color: '#6366F1', // Indigo
          kind: 'inflow',
        });
      }
      if (effectiveRentalIncome > 1) {
        rawInflows.push({
          id: 'in_rental',
          label: 'Rental Properties',
          sublabel: 'Gross Rent Inflow',
          amount: effectiveRentalIncome,
          color: '#06B6D4', // Cyan
          kind: 'inflow',
        });
      }
      if (passiveYieldIncome > 1) {
        rawInflows.push({
          id: 'in_yield',
          label: 'Dividends & Yield',
          sublabel: 'Passive Income',
          amount: passiveYieldIncome,
          color: '#F59E0B', // Amber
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
          sublabel: 'Net Brokerage Withdrawal',
          amount: portfolioDrawdown,
          color: '#A855F7', // Purple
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
          color: '#F43F5E',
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

      if (remainingExpenses.length > 0) {
        const otherSum = remainingExpenses.reduce((sum, item) => sum + item.amount, 0);
        if (otherSum > 0) {
          topExpenses.push({
            category: `Other (${remainingExpenses.length})`,
            amount: otherSum,
          });
        }
      }

      const outflowItems: FlowItem[] = topExpenses.map((item, idx) => ({
        id: `out_${item.category}`,
        label: item.category,
        amount: item.amount,
        pct: (item.amount / totalFlowVolume) * 100,
        color: item.category.startsWith('Other (')
          ? '#64748B'
          : getCategoryPieColor(item.category, idx),
        kind: 'expense',
      }));

      // Dedicated Investments & Retirement Outflow Stream (never collapsed into "Other")
      if (hasInvestmentNode) {
        outflowItems.push({
          id: 'out_investments',
          label: 'Investments',
          sublabel: 'Brokerage & Retirement',
          amount: totalInvested,
          pct: (totalInvested / totalFlowVolume) * 100,
          color: '#38BDF8', // Crisp Sky Blue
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
          color: '#10B981', // Emerald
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
      classifications,
      configuredRentalMonthlyIncome,
      isH3,
      isH4,
      isSimpleFinConnected,
      ownership,
      periodMode,
      visibility,
      visibleTransactions,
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
      const H = isH2 ? 210 : isH4 ? 390 : 285;
      const padTop = 26;
      const padBottom = 14;
      const usableH = H - padTop - padBottom;
      const nodeW = 14;

      const leftX = isSmall ? 185 : 230;
      const centerX = Math.round(W * 0.475) - nodeW / 2;
      const rightX = W - (isSmall ? 225 : 290) - nodeW;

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
          usableH - 8,
          Math.max(
            leftCol.nodes.reduce((s, n) => s + n.h, 0),
            rightCol.nodes.reduce((s, n) => s + n.h, 0)
          ) * 0.92
        )
      );
      const hubY = padTop + (usableH - hubH) / 2;

      const makeRibbonPath = (
        x0: number,
        y0Top: number,
        y0Bot: number,
        x1: number,
        y1Top: number,
        y1Bot: number
      ) => {
        const cx = (x0 + x1) / 2;
        return `M ${x0} ${y0Top} C ${cx} ${y0Top}, ${cx} ${y1Top}, ${x1} ${y1Top} L ${x1} ${y1Bot} C ${cx} ${y1Bot}, ${cx} ${y0Bot}, ${x0} ${y0Bot} Z`;
      };

      const leftTotalH = Math.max(
        1,
        leftCol.nodes.reduce((s, n) => s + n.h, 0)
      );
      let hubLeftOffset = hubY;
      const leftLinks = leftCol.nodes.map((node) => {
        const targetH = (node.h / leftTotalH) * hubH;
        const path = makeRibbonPath(
          leftX + nodeW,
          node.y,
          node.y + node.h,
          centerX,
          hubLeftOffset,
          hubLeftOffset + targetH
        );
        hubLeftOffset += targetH;
        return {
          id: `link_${node.id}`,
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
      const rightLinks = rightCol.nodes.map((node) => {
        const sourceH = (node.h / rightTotalH) * hubH;
        const path = makeRibbonPath(
          centerX + nodeW,
          hubRightOffset,
          hubRightOffset + sourceH,
          rightX,
          node.y,
          node.y + node.h
        );
        hubRightOffset += sourceH;
        return {
          id: `link_${node.id}`,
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
    }, [inflowItems, outflowItems, isH2, isH4, isSmall, totalFlowVolume]);

    const title = customTitle || 'Household Cashflow Sankey';

    return (
      <div
        className={clsx(
          'w-full h-full flex flex-col justify-between select-text overflow-hidden',
          padding
        )}
      >
        {/* Streamlined Single-Row Header: Title + Inline KPI Summary + Live/12M Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 mb-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <GitFork className="w-4 h-4 text-emerald-400 rotate-90" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] truncate leading-tight">
                  {title}
                </h2>
                <span aria-hidden="true" className="text-[11px] text-[#71717A] hidden sm:inline">·</span>
                <span className={clsx('text-[11px] truncate', THEME.textSecondary)}>
                  {activeMonthsLabel}
                </span>
              </div>
              {!isH1 && (
                <div className="flex items-center gap-2 sm:gap-2.5 text-xs tabular-nums mt-0.5 flex-wrap">
                  <span className="text-[#A1A1AA]">
                    Inflow{' '}
                    <strong className="text-emerald-400 font-semibold kpi-value">
                      +${Math.round(totalInflow).toLocaleString()}/mo
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-zinc-700">·</span>
                  <span className="text-[#A1A1AA]">
                    Spend{' '}
                    <strong className="text-rose-400 font-semibold kpi-value">
                      -${Math.round(totalExpenses).toLocaleString()}/mo
                    </strong>
                  </span>
                  {totalInvested > 1 && (
                    <>
                      <span aria-hidden="true" className="text-zinc-700">·</span>
                      <span className="text-[#A1A1AA]">
                        Invested{' '}
                        <strong className="text-sky-400 font-semibold kpi-value">
                          ${Math.round(totalInvested).toLocaleString()}/mo
                        </strong>
                      </span>
                    </>
                  )}
                  <span className="text-zinc-700">·</span>
                  <span className="text-[#A1A1AA]">
                    Saved{' '}
                    <strong
                      className={clsx(
                        'font-semibold kpi-value',
                        totalWealthSaved >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      )}
                    >
                      {totalWealthSaved >= 0 ? '+' : '-'}$
                      {Math.abs(Math.round(totalWealthSaved)).toLocaleString()}/mo (
                      {savingsRatePct.toFixed(0)}%)
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Segmented Toggle: Live (Rolling 1M) vs 12M Average */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-[#18181B] border border-[#27272A] shrink-0">
            <button
              type="button"
              onClick={() => setPeriodMode('live')}
              className={clsx(
                'px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer',
                periodMode === 'live'
                  ? 'bg-emerald-500 text-black font-semibold shadow-xs'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              )}
              title="Show rolling 1-month live inflows, spending, and investment contributions"
            >
              <Clock className="w-3 h-3" />
              <span>Live (1M)</span>
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('12m')}
              className={clsx(
                'px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer',
                periodMode === '12m'
                  ? 'bg-emerald-500 text-black font-semibold shadow-xs'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              )}
              title="Show trailing 12-month monthly average inflows, spending, and investment contributions"
            >
              <Calendar className="w-3 h-3" />
              <span>12M Avg</span>
            </button>
          </div>
        </div>

        {/* Height 1 Compact KPI View */}
        {isH1 ? (
          <div className="flex items-center justify-between gap-2 my-auto text-xs tabular-nums">
            <span className="text-[#A1A1AA] truncate">
              In: <strong className="text-emerald-400 kpi-value">+${Math.round(totalInflow).toLocaleString()}</strong>
            </span>
            <span className="text-[#A1A1AA] truncate">
              Spend: <strong className="text-rose-400 kpi-value">-${Math.round(totalExpenses).toLocaleString()}</strong>
            </span>
            {totalInvested > 1 && (
              <span className="text-[#A1A1AA] truncate hidden sm:inline">
                Inv: <strong className="text-sky-400 kpi-value">${Math.round(totalInvested).toLocaleString()}</strong>
              </span>
            )}
            <span className={clsx('font-semibold shrink-0 kpi-value', totalWealthSaved >= 0 ? 'text-emerald-400' : 'text-rose-400')}>
              {totalWealthSaved >= 0 ? '+' : '-'}${Math.abs(Math.round(totalWealthSaved)).toLocaleString()} ({savingsRatePct.toFixed(0)}%)
            </span>
          </div>
        ) : (
          /* Heights 2, 3, 4: Full-Bleed Hero SVG Sankey Flow Diagram */
          <div className="w-full flex-1 min-h-0 relative flex items-center justify-center overflow-hidden">
            <svg
              viewBox={`0 0 ${svgLayout.W} ${svgLayout.H}`}
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-full max-h-full select-none"
            >
              <defs>
                {svgLayout.leftLinks.map((link) => (
                  <linearGradient key={`grad_${sankeyUid}_${link.id}`} id={`grad_${sankeyUid}_${link.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={link.color} stopOpacity={0.62} />
                    <stop offset="100%" stopColor={link.color} stopOpacity={0.28} />
                  </linearGradient>
                ))}
                {svgLayout.rightLinks.map((link) => (
                  <linearGradient key={`grad_${sankeyUid}_${link.id}`} id={`grad_${sankeyUid}_${link.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={link.color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={link.color} stopOpacity={0.62} />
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
                      fill={`url(#grad_${sankeyUid}_${link.id})`}
                      fillOpacity={isHovered ? 1 : isDimmed ? 0.18 : 0.85}
                      stroke={link.color}
                      strokeOpacity={isHovered ? 0.95 : isDimmed ? 0.12 : 0.25}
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
                      fill={`url(#grad_${sankeyUid}_${link.id})`}
                      fillOpacity={isHovered ? 1 : isDimmed ? 0.18 : 0.85}
                      stroke={link.color}
                      strokeOpacity={isHovered ? 0.95 : isDimmed ? 0.12 : 0.25}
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
                  rx={4}
                  fill="var(--pf-ink)"
                  fillOpacity={0.92}
                />
                <text
                  x={svgLayout.centerX + svgLayout.nodeW / 2}
                  y={Math.max(14, svgLayout.hubY - 8)}
                  textAnchor="middle"
                  fill="var(--pf-ink)"
                  fontSize={12}
                  fontWeight={700}
                >
                  Household Pool ·{' '}
                  <tspan className="kpi-value">{formatCompactMoney(totalFlowVolume)}/mo</tspan>
                </text>
              </g>

              {/* Left Inflow Nodes & Labels */}
              {svgLayout.leftNodes.map((node) => {
                const isHovered = hoveredNodeId === node.id;
                const isDimmed = hoveredNodeId !== null && !isHovered;
                const useSingleLine = node.h < 27;
                const shortLabel = truncateLabel(node.label, isSmall ? 14 : 18);
                const textColor =
                  node.id === 'in_saahir'
                    ? 'var(--pf-sankey-emerald)'
                    : node.id === 'in_rental'
                      ? 'var(--pf-sankey-cyan)'
                      : node.id === 'in_yield'
                        ? 'var(--pf-sankey-amber)'
                        : node.color;
                return (
                  <g
                    key={node.id}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer transition-opacity duration-200 ease-out"
                    opacity={isDimmed ? 0.42 : 1}
                  >
                    <rect
                      x={svgLayout.leftX}
                      y={node.y}
                      width={svgLayout.nodeW}
                      height={node.h}
                      rx={3.5}
                      fill={node.color}
                      stroke={isHovered ? '#FFFFFF' : 'none'}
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
                          ${Math.round(node.amount).toLocaleString()}/mo ({node.pct.toFixed(0)}%)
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
                    ? 'var(--pf-sankey-surplus)'
                    : node.kind === 'investment'
                    ? 'var(--pf-sankey-cyan)'
                    : 'var(--pf-ink)';
                const amountFill =
                  node.kind === 'surplus'
                    ? 'var(--pf-sankey-surplus)'
                    : node.kind === 'investment'
                    ? 'var(--pf-sankey-cyan)'
                    : 'var(--pf-ink-sec)';

                return (
                  <g
                    key={node.id}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer transition-opacity duration-200 ease-out"
                    opacity={isDimmed ? 0.42 : 1}
                  >
                    <rect
                      x={svgLayout.rightX}
                      y={node.y}
                      width={svgLayout.nodeW}
                      height={node.h}
                      rx={3.5}
                      fill={node.color}
                      stroke={isHovered ? '#FFFFFF' : 'none'}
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
      </div>
    );
  }
);
