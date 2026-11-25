import React, { useMemo, useState } from 'react';
import { GitFork, Users, Calendar, Clock } from 'lucide-react';
import clsx from 'clsx';
import {
  CardHeight,
  CardSize,
  DisplayDensity,
  getCardPadding,
  normalizeDensity,
} from '../../layoutConfig';
import {
  calculateCategorySpending,
  calculateTrailingYearMonthlyBurn,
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
  kind?: 'inflow' | 'expense' | 'surplus' | 'deficit';
}

function formatCompactMoney(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1000000) return `$${(val / 1000000).toFixed(2)}M`;
  if (abs >= 10000) return `$${(val / 1000).toFixed(1)}k`;
  return `$${Math.round(val).toLocaleString()}`;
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
    const density = normalizeDensity(layoutDensity);
    const padding = getCardPadding(cardHeight, density);
    const isH1 = cardHeight === 1;
    const isH2 = cardHeight === 2;
    const isH3 = cardHeight === 3;
    const isH4 = cardHeight >= 4;
    const isWide = cardWidth === 'large';
    const isSmall = cardWidth === 'small';
    const isLight = THEME?.mode === 'light';

    const [periodMode, setPeriodMode] = useState<SankeyPeriodMode>('12m');
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

    // Filter out hidden accounts only when at least one account is hidden (preserves WeakMap cache ref otherwise)
    const visibleTransactions = useMemo(() => {
      const hasHidden = Object.values(visibility).some(Boolean);
      if (!hasHidden) return transactions;
      return transactions.filter((tx: any) => !tx?.accountId || !visibility[tx.accountId]);
    }, [transactions, visibility]);

    // Rental Properties gross monthly income
    const rentalPropsList = useMemo(() => {
      if (rentalProperties && rentalProperties.length > 0) return rentalProperties;
      return loadRentalProperties();
    }, [rentalProperties]);

    const rentalMonthlyIncome = useMemo(
      () =>
        rentalPropsList.reduce(
          (sum, prop) => sum + calculateRentalMetrics(prop).grossMonthlyRent,
          0
        ),
      [rentalPropsList]
    );

    // Compute combined household inflows (Saahir + Yasmeen + Dividends/Yield + Rental Income)
    // and outflows (by category + Net Cash Retained) for both 'live' (past month) and '12m' (12-month avg)
    const sankeyData = useMemo(() => {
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

      const allIncomeTxs = visibleTransactions.filter((tx: any) =>
        isTrueIncomeTransaction(tx, accounts, classifications, visibleTransactions)
      );

      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth();

      // Determine active target month for "Live (Past Month)" mode
      let liveYear = currentYear;
      let liveMonth = currentMonth;
      const hasCurrentMonthActivity = visibleTransactions.some((tx: any) => {
        if (!tx?.date) return false;
        const d = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
        return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonth;
      });

      if (!hasCurrentMonthActivity && visibleTransactions.length > 0) {
        let latestMs = -Infinity;
        for (const tx of visibleTransactions) {
          if (!tx?.date) continue;
          const d = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
          const ms = d.getTime();
          if (!isNaN(ms) && ms > latestMs) {
            latestMs = ms;
            liveYear = d.getFullYear();
            liveMonth = d.getMonth();
          }
        }
      }

      const liveMonthLabel = new Date(liveYear, liveMonth, 1).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      });

      let saahirIncome = 0;
      let yasmeenIncome = 0;
      let passiveYieldIncome = 0;
      let rawCategories: Array<{ category: string; amount: number }> = [];
      let activeMonthsLabel = liveMonthLabel;

      if (periodMode === 'live') {
        // 1. Live (Past Month) Inflows
        const liveIncomeTxs = allIncomeTxs.filter((tx: any) => {
          if (!tx?.date) return false;
          const d = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
          return !isNaN(d.getTime()) && d.getFullYear() === liveYear && d.getMonth() === liveMonth;
        });

        // If no income posted in the target month yet, fall back to trailing average per earner so household flow stays balanced
        const sourceTxs = liveIncomeTxs.length > 0 ? liveIncomeTxs : allIncomeTxs;
        const divisor =
          liveIncomeTxs.length > 0
            ? 1
            : Math.max(
                1,
                new Set(allIncomeTxs.map((t: any) => String(t.date || '').slice(0, 7)).filter(Boolean)).size
              );

        for (const tx of sourceTxs) {
          const amt = Number(tx.amount) || 0;
          if (amt <= 0) continue;
          if (isPassiveDividendOrInterest(tx)) {
            passiveYieldIncome += amt / divisor;
          } else if (resolveEarner(tx) === 'yasmeen') {
            yasmeenIncome += amt / divisor;
          } else {
            saahirIncome += amt / divisor;
          }
        }

        // Demo / unlinked fallback so combined household (Me + Wife) is always represented in Demo mode
        if (!isSimpleFinConnected) {
          if (saahirIncome === 0) saahirIncome = 5800;
          if (yasmeenIncome === 0) yasmeenIncome = 5300;
          if (passiveYieldIncome === 0) passiveYieldIncome = 400;
        }

        // 2. Live (Past Month) Outflows by Category
        let liveCatSpend = calculateCategorySpending(
          visibleTransactions,
          'current_month',
          visibility,
          accounts,
          classifications
        );
        let catDivisor = 1;
        if (
          liveCatSpend.length === 0 &&
          visibleTransactions.some((t: any) => Number(t.amount) < 0)
        ) {
          liveCatSpend = calculateCategorySpending(
            visibleTransactions,
            'all',
            visibility,
            accounts,
            classifications
          );
          catDivisor = Math.max(
            1,
            new Set(
              visibleTransactions
                .filter((t: any) => Number(t.amount) < 0 && t.date)
                .map((t: any) => String(t.date).slice(0, 7))
            ).size
          );
        }

        rawCategories = liveCatSpend.map((c) => ({
          category: c.name,
          amount: c.value / catDivisor,
        }));
      } else {
        // 1. 12-Month Average Inflows (Past 12 Months window)
        const oneYearStart = new Date(currentYear, currentMonth - 11, 1);
        const endOfCurrentMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

        let trailingIncomeTxs = allIncomeTxs.filter((tx: any) => {
          if (!tx?.date) return false;
          const d = new Date(String(tx.date).includes('T') ? tx.date : `${tx.date}T12:00:00`);
          return !isNaN(d.getTime()) && d >= oneYearStart && d <= endOfCurrentMonth;
        });

        if (trailingIncomeTxs.length === 0) {
          trailingIncomeTxs = allIncomeTxs;
        }

        const saahirMonths = new Set<string>();
        const yasmeenMonths = new Set<string>();
        const passiveMonths = new Set<string>();
        let saahirSum = 0;
        let yasmeenSum = 0;
        let passiveSum = 0;

        for (const tx of trailingIncomeTxs) {
          const amt = Number(tx.amount) || 0;
          if (amt <= 0) continue;
          const ym = String(tx.date || '').slice(0, 7);
          if (isPassiveDividendOrInterest(tx)) {
            passiveSum += amt;
            if (ym) passiveMonths.add(ym);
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
              .size || 1
          )
        );

        saahirIncome =
          saahirSum > 0 ? saahirSum / Math.max(1, saahirMonths.size || allActiveIncomeMonths) : 0;
        yasmeenIncome =
          yasmeenSum > 0 ? yasmeenSum / Math.max(1, yasmeenMonths.size || allActiveIncomeMonths) : 0;
        passiveYieldIncome =
          passiveSum > 0 ? passiveSum / Math.max(1, allActiveIncomeMonths) : 0;

        if (!isSimpleFinConnected) {
          if (saahirIncome === 0) saahirIncome = 5800;
          if (yasmeenIncome === 0) yasmeenIncome = 5300;
          if (passiveYieldIncome === 0) passiveYieldIncome = 400;
        }

        // 2. 12-Month Average Outflows by Category
        const trailingBurn = calculateTrailingYearMonthlyBurn(
          visibleTransactions,
          accounts,
          classifications,
          isSimpleFinConnected
        );

        rawCategories = trailingBurn.categories.map((c) => ({
          category: c.category,
          amount: c.monthlyAvg,
        }));
        activeMonthsLabel =
          trailingBurn.monthsCount >= 12
            ? '12-Mo Monthly Avg'
            : `${trailingBurn.monthsCount}-Mo Trailing Avg`;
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

      // Build Inflow Sources (Combined Household: Saahir + Yasmeen + Rental + Passive Yield)
      const rawInflows: Array<{ id: string; label: string; sublabel: string; amount: number; color: string }> = [];
      if (saahirIncome > 0) {
        rawInflows.push({
          id: 'in_saahir',
          label: 'Saahir (Me)',
          sublabel: 'Primary Payroll',
          amount: saahirIncome,
          color: '#10B981', // Emerald
        });
      }
      if (yasmeenIncome > 0) {
        rawInflows.push({
          id: 'in_yasmeen',
          label: 'Yasmeen (Wife)',
          sublabel: 'Partner Payroll',
          amount: yasmeenIncome,
          color: '#6366F1', // Indigo
        });
      }
      if (rentalMonthlyIncome > 0) {
        rawInflows.push({
          id: 'in_rental',
          label: 'Rental Properties',
          sublabel: 'Gross Rent Inflow',
          amount: rentalMonthlyIncome,
          color: '#06B6D4', // Cyan
        });
      }
      if (passiveYieldIncome > 0) {
        rawInflows.push({
          id: 'in_yield',
          label: 'Dividends & Yield',
          sublabel: 'Passive Income',
          amount: passiveYieldIncome,
          color: '#F59E0B', // Amber
        });
      }

      const totalInflow = rawInflows.reduce((sum, item) => sum + item.amount, 0);
      const totalOutflow = rawCategories.reduce((sum, item) => sum + item.amount, 0);
      const netCashFlow = totalInflow - totalOutflow;
      const savingsRatePct = totalInflow > 0 ? (netCashFlow / totalInflow) * 100 : 0;

      // Cap right-side category nodes based on card height so SVG labels never collide or scroll
      const maxExpenseNodes = isH4 ? 7 : isH3 ? 5 : 4;
      const sortedExpenses = [...rawCategories].sort((a, b) => b.amount - a.amount);
      const topExpenses = sortedExpenses.slice(0, maxExpenseNodes);
      const remainingExpenses = sortedExpenses.slice(maxExpenseNodes);

      if (remainingExpenses.length > 0) {
        const otherSum = remainingExpenses.reduce((sum, item) => sum + item.amount, 0);
        if (otherSum > 0) {
          topExpenses.push({
            category: `Other (${remainingExpenses.length} cats)`,
            amount: otherSum,
          });
        }
      }

      // Balance the Sankey flow:
      // - If totalInflow >= totalOutflow, add "Net Savings / Retained" on the right side
      // - If totalOutflow > totalInflow, add "Cash Reserve Drawdown" on the left side
      const totalFlowVolume = Math.max(totalInflow, totalOutflow, 1);

      const inflowItems: FlowItem[] = rawInflows.map((item) => ({
        id: item.id,
        label: item.label,
        sublabel: item.sublabel,
        amount: item.amount,
        pct: (item.amount / totalFlowVolume) * 100,
        color: item.color,
        kind: 'inflow',
      }));

      if (totalOutflow > totalInflow && totalOutflow - totalInflow > 1) {
        const deficit = totalOutflow - totalInflow;
        inflowItems.push({
          id: 'in_drawdown',
          label: 'Cash Drawdown',
          sublabel: 'Reserve Deficit',
          amount: deficit,
          pct: (deficit / totalFlowVolume) * 100,
          color: '#F43F5E',
          kind: 'deficit',
        });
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

      if (netCashFlow > 1) {
        outflowItems.push({
          id: 'out_retained_savings',
          label: 'Net Cash Retained',
          sublabel: 'Savings & Investments',
          amount: netCashFlow,
          pct: (netCashFlow / totalFlowVolume) * 100,
          color: '#10B981',
          kind: 'surplus',
        });
      }

      return {
        inflowItems,
        outflowItems,
        totalInflow,
        totalOutflow,
        netCashFlow,
        savingsRatePct,
        totalFlowVolume,
        activeMonthsLabel,
        saahirIncome,
        yasmeenIncome,
      };
    }, [
      accounts,
      classifications,
      isH3,
      isH4,
      isSimpleFinConnected,
      ownership,
      periodMode,
      rentalMonthlyIncome,
      visibility,
      visibleTransactions,
    ]);

    const {
      inflowItems,
      outflowItems,
      totalInflow,
      totalOutflow,
      netCashFlow,
      savingsRatePct,
      totalFlowVolume,
      activeMonthsLabel,
      saahirIncome,
      yasmeenIncome,
    } = sankeyData;

    // Precompute deterministic SVG Sankey node positions and cubic Bezier ribbon paths
    const svgLayout = useMemo(() => {
      const W = 1040;
      const H = isH2 ? 210 : isH4 ? 390 : 285;
      const padTop = 26;
      const padBottom = 14;
      const usableH = H - padTop - padBottom;
      const nodeW = 14;

      const leftX = isSmall ? 175 : 225;
      const centerX = Math.round(W * 0.48) - nodeW / 2;
      const rightX = W - (isSmall ? 205 : 275) - nodeW;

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

      const leftCol = layoutColumn(inflowItems, isH2 ? 10 : 12);
      const rightCol = layoutColumn(outflowItems, isH2 ? 7 : 9);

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

      // Left inflows -> Center Household Pool ribbons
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

      // Center Household Pool -> Right Outflows + Retained Savings ribbons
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
                <h3 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] truncate leading-tight">
                  {title}
                </h3>
                <span className="text-[11px] text-[#71717A] hidden sm:inline">·</span>
                <span className={clsx('text-[11px] truncate', THEME.textSecondary)}>
                  {activeMonthsLabel}
                </span>
              </div>
              {!isH1 && (
                <div className="flex items-center gap-2.5 text-xs tabular-nums mt-0.5 flex-wrap">
                  <span className="text-[#A1A1AA]">
                    Inflow{' '}
                    <strong className="text-emerald-400 font-semibold">
                      +${Math.round(totalInflow).toLocaleString()}/mo
                    </strong>
                  </span>
                  <span className="text-zinc-700">·</span>
                  <span className="text-[#A1A1AA]">
                    Outflow{' '}
                    <strong className="text-rose-400 font-semibold">
                      -${Math.round(totalOutflow).toLocaleString()}/mo
                    </strong>
                  </span>
                  <span className="text-zinc-700">·</span>
                  <span className="text-[#A1A1AA]">
                    Retained{' '}
                    <strong
                      className={clsx(
                        'font-semibold',
                        netCashFlow >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      )}
                    >
                      {netCashFlow >= 0 ? '+' : '-'}$
                      {Math.abs(Math.round(netCashFlow)).toLocaleString()}/mo (
                      {savingsRatePct.toFixed(0)}%)
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Segmented Toggle: Live (Past Month) vs 12M Average */}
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
              title="Show live cashflow from the past month"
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
              title="Show monthly average calculated over the past 12 months"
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
              Inflow: <strong className="text-emerald-400">+${Math.round(totalInflow).toLocaleString()}/mo</strong>
            </span>
            <span className="text-[#A1A1AA] truncate">
              Outflow: <strong className="text-rose-400">-${Math.round(totalOutflow).toLocaleString()}/mo</strong>
            </span>
            <span className={clsx('font-semibold shrink-0', netCashFlow >= 0 ? 'text-emerald-400' : 'text-rose-400')}>
              {netCashFlow >= 0 ? '+' : '-'}${Math.abs(Math.round(netCashFlow)).toLocaleString()} ({savingsRatePct.toFixed(0)}%)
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
                  <linearGradient key={`grad_${link.id}`} id={`grad_${link.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={link.color} stopOpacity={0.62} />
                    <stop offset="100%" stopColor={link.color} stopOpacity={0.28} />
                  </linearGradient>
                ))}
                {svgLayout.rightLinks.map((link) => (
                  <linearGradient key={`grad_${link.id}`} id={`grad_${link.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={link.color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={link.color} stopOpacity={0.62} />
                  </linearGradient>
                ))}
              </defs>

              {/* Left -> Center Ribbons */}
              {svgLayout.leftLinks.map((link) => {
                const isHovered = hoveredNodeId === link.nodeId;
                const isDimmed = hoveredNodeId !== null && !isHovered;
                return (
                  <path
                    key={link.id}
                    d={link.path}
                    fill={`url(#grad_${link.id})`}
                    fillOpacity={isHovered ? 1 : isDimmed ? 0.2 : 0.85}
                    stroke={link.color}
                    strokeOpacity={isHovered ? 0.9 : 0.25}
                    strokeWidth={isHovered ? 1.5 : 0.5}
                    onMouseEnter={() => setHoveredNodeId(link.nodeId)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer transition-opacity duration-150"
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
                    fill={`url(#grad_${link.id})`}
                    fillOpacity={isHovered ? 1 : isDimmed ? 0.2 : 0.85}
                    stroke={link.color}
                    strokeOpacity={isHovered ? 0.9 : 0.25}
                    strokeWidth={isHovered ? 1.5 : 0.5}
                    onMouseEnter={() => setHoveredNodeId(link.nodeId)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer transition-opacity duration-150"
                  />
                );
              })}

              {/* Center Household Pool Hub */}
              <g>
                <rect
                  x={svgLayout.centerX}
                  y={svgLayout.hubY}
                  width={svgLayout.nodeW}
                  height={svgLayout.hubH}
                  rx={4}
                  fill={isLight ? '#18181B' : '#F4F4F5'}
                  fillOpacity={0.92}
                />
                <text
                  x={svgLayout.centerX + svgLayout.nodeW / 2}
                  y={Math.max(14, svgLayout.hubY - 8)}
                  textAnchor="middle"
                  fill={isLight ? '#27272A' : '#E4E4E7'}
                  fontSize={12}
                  fontWeight={700}
                >
                  Household Pool · {formatCompactMoney(totalInflow)}/mo
                </text>
              </g>

              {/* Left Inflow Nodes & Labels */}
              {svgLayout.leftNodes.map((node) => {
                const isHovered = hoveredNodeId === node.id;
                return (
                  <g
                    key={node.id}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer"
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
                    <text
                      x={svgLayout.leftX - 10}
                      y={node.midY - 6}
                      textAnchor="end"
                      dominantBaseline="middle"
                      fill={isLight ? '#09090B' : '#F4F4F5'}
                      fontSize={12.5}
                      fontWeight={600}
                    >
                      {node.label}
                    </text>
                    <text
                      x={svgLayout.leftX - 10}
                      y={node.midY + 9}
                      textAnchor="end"
                      dominantBaseline="middle"
                      fill={node.color}
                      fontSize={11.5}
                      fontWeight={700}
                    >
                      ${Math.round(node.amount).toLocaleString()}/mo ({node.pct.toFixed(0)}%)
                    </text>
                  </g>
                );
              })}

              {/* Right Outflow + Retained Savings Nodes & Labels */}
              {svgLayout.rightNodes.map((node) => {
                const isHovered = hoveredNodeId === node.id;
                return (
                  <g
                    key={node.id}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer"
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
                      fill={
                        node.kind === 'surplus'
                          ? '#10B981'
                          : isLight
                          ? '#09090B'
                          : '#F4F4F5'
                      }
                      fontSize={12.5}
                      fontWeight={node.kind === 'surplus' ? 700 : 600}
                    >
                      {node.label}
                      <tspan
                        fill={node.kind === 'surplus' ? '#34D399' : '#A1A1AA'}
                        fontWeight={600}
                      >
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
