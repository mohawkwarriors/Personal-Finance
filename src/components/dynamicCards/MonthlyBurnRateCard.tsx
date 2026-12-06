import React, { useMemo, useState } from 'react';
import { Flame, Calendar, Layers } from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, DisplayDensity, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, normalizeDensity } from '../../layoutConfig';
import { getDynamicLookbackPillOptions } from '../../cardDesignRules';
import {
  calculateTrailingYearMonthlyBurn,
  filterVisibleSanitizedTransactions,
  getCategoryPieColor,
  isEligibleSpendTransaction,
} from '../../lib/transactionUtils';
import {
  clampLookbackMonthsToProfile,
  computeTransactionHistoryProfile,
  formatLookbackWindowLabel,
  type DynamicLookbackMonths,
  type DynamicLookbackPillId,
} from '../../lib/historyWindowUtils';
import { AccountClassificationMap } from '../../lib/accountClassification';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { SegmentedPillControl } from '../SegmentedPillControl';
import { CardProgressBar, CardSegmentedBar } from '../cards/CardPrimitives';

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

interface MonthlyBurnRateCardProps {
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
  visibility?: Record<string, boolean>;
  isSimpleFinConnected?: boolean;
  customTitle?: string;
}

function formatCurrencyCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000000) return `$${(value / 1000000).toFixed(2)}M`;
  if (abs >= 10000) return `$${(value / 1000).toFixed(1)}k`;
  return `$${Math.round(value).toLocaleString()}`;
}

export const MonthlyBurnRateCard: React.FC<MonthlyBurnRateCardProps> = React.memo(
  function MonthlyBurnRateCard({
    cardHeight,
    cardWidth,
    layoutDensity,
    THEME,
    accounts = [],
    transactions = [],
    classifications = {},
    visibility = {},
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

    const [selectedWindow, setSelectedWindow] = useState<DynamicLookbackMonths | 'auto'>('auto');
    const [filterType, setFilterType] = useState<'all' | 'fixed' | 'variable'>('all');
    const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);

    // Filter out hidden accounts while preserving WeakMap cache hits (O(1) identity when pre-filtered at root)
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

    const historyProfile = useMemo(
      () =>
        computeTransactionHistoryProfile({
          transactions: visibleTransactions,
          isLiveMode: isSimpleFinConnected,
          filterFn: (tx) =>
            Number(tx?.amount) < 0 &&
            isEligibleSpendTransaction(tx, accounts, classifications),
        }),
      [visibleTransactions, accounts, classifications, isSimpleFinConnected]
    );

    const activeWindowMonths = clampLookbackMonthsToProfile(selectedWindow, historyProfile);
    const windowPillOptions = useMemo(
      () => getDynamicLookbackPillOptions(historyProfile),
      [historyProfile]
    );
    const hasMultipleTiers = historyProfile.unlockedTiers.length > 1;

    // Trailing dynamic milestone burn rate and per-category breakdown (exact unrounded intermediate math)
    const burnMetrics = useMemo(
      () =>
        calculateTrailingYearMonthlyBurn(
          visibleTransactions,
          accounts,
          classifications,
          isSimpleFinConnected,
          activeWindowMonths
        ),
      [visibleTransactions, accounts, classifications, isSimpleFinConnected, activeWindowMonths]
    );

    const { avgMonthlyBurn, fixedOutflow, variableOutflow, monthsCount, categories } = burnMetrics;

    const totalTrailingSpend = useMemo(
      () => categories.reduce((sum, item) => sum + item.total, 0),
      [categories]
    );

    const dailyBurn = avgMonthlyBurn / 30.4375;
    const fixedSharePct = avgMonthlyBurn > 0 ? (fixedOutflow / avgMonthlyBurn) * 100 : 0;
    const variableSharePct = avgMonthlyBurn > 0 ? (variableOutflow / avgMonthlyBurn) * 100 : 0;

    const filteredCategories = useMemo(() => {
      if (filterType === 'all') return categories;
      if (filterType === 'fixed') {
        return categories.filter((c) => FIXED_CATEGORY_SET.has(c.category));
      }
      return categories.filter((c) => !FIXED_CATEGORY_SET.has(c.category));
    }, [categories, filterType]);

    const filteredMonthlySum = useMemo(
      () => filteredCategories.reduce((sum, item) => sum + item.monthlyAvg, 0),
      [filteredCategories]
    );

    // Dynamically size visible category count to guarantee Zero Nested Scrolling across every height, width & density
    const useTwoColumns = isWide && !isH1;
    const maxVisibleCategories = useMemo(() => {
      if (isH1) return 1;
      if (isH2) {
        if (useTwoColumns) return density === 'spacious' ? 2 : 4;
        return 2;
      }
      if (isH3) {
        if (useTwoColumns) return density === 'spacious' ? 6 : 6;
        return density === 'compact' ? 3 : 3;
      }
      // H4
      if (useTwoColumns) return density === 'spacious' ? 8 : 10;
      return density === 'compact' ? 5 : 5;
    }, [isH1, isH2, isH3, useTwoColumns, density]);

    const visibleSlice = useMemo(
      () => filteredCategories.slice(0, maxVisibleCategories),
      [filteredCategories, maxVisibleCategories]
    );

    const remainingCategories = useMemo(() => {
      if (filteredCategories.length <= maxVisibleCategories) return null;
      const rest = filteredCategories.slice(maxVisibleCategories);
      const restMonthly = rest.reduce((sum, item) => sum + item.monthlyAvg, 0);
      const restTotal = rest.reduce((sum, item) => sum + item.total, 0);
      const restPct = rest.reduce((sum, item) => sum + item.pct, 0);
      return {
        count: rest.length,
        monthlyAvg: restMonthly,
        total: restTotal,
        pct: restPct,
      };
    }, [filteredCategories, maxVisibleCategories]);

    const hoveredItem = hoveredCategory
      ? categories.find((c) => c.category === hoveredCategory) || null
      : null;

    const windowLabel =
      monthsCount >= activeWindowMonths
        ? `Past ${activeWindowMonths} Months`
        : `Past ${activeWindowMonths} Mo Window (${monthsCount} active mo${monthsCount === 1 ? '' : 's'})`;

    const title = customTitle || 'Monthly Burn Rate';
    const hasData = categories.length > 0;

    return (
      <div className={clsx('w-full h-full flex flex-col justify-between select-text overflow-hidden min-w-0', padding)}>
        {/* Band 1: Single-line Header */}
        <div className={clsx('flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0', isH1 ? 'h-5 sm:h-6' : 'min-h-6')}>
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
              <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-400" />
            </div>
            <h2 className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] leading-tight truncate whitespace-nowrap">
              <span className="@card-std:hidden">Burn Rate</span>
              <span className="hidden @card-std:inline">{title}</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
            {!isH1 && hasMultipleTiers ? (
              <SegmentedPillControl
                options={windowPillOptions}
                value={String(activeWindowMonths) as DynamicLookbackPillId}
                onChange={(pill) => setSelectedWindow(Number(pill) as DynamicLookbackMonths)}
                tone="rose"
                ariaLabel="Burn rate lookback window"
              />
            ) : (
              <span title={windowLabel} className="hidden @card-std:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06] text-[10px] font-medium text-[#A1A1AA] shrink-0 whitespace-nowrap">
                <Calendar className="w-2.5 h-2.5 text-rose-400" />
                <span>{formatLookbackWindowLabel(activeWindowMonths, 'avg')}</span>
              </span>
            )}
            <span className={clsx('text-[10px] truncate hidden @card-wide:inline', THEME.textSecondary)}>
              {categories.length} {categories.length === 1 ? 'category' : 'categories'}
            </span>
          </div>
        </div>

        {/* Band 2: Canonical Top-Left Hero Burn Rate */}
        <div className={clsx(getKpiAmountOffsetClass(layoutDensity), 'flex items-baseline justify-between gap-1.5 shrink-0 min-w-0', !isH1 && (isH2 ? 'mb-1' : 'mb-1.5'))}>
          <div className="inline-flex items-baseline min-w-0">
            <CurrencyDisplay
              value={hasData ? Math.round(avgMonthlyBurn) : 0}
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold', hasData ? 'text-rose-400' : 'text-[var(--pf-ink)]')}
            />
            <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-muted)] ml-1 shrink-0">/mo</span>
          </div>
          {!isH1 && hasData && (
            <span className="hidden @card-std:inline text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums truncate shrink-0">
              ${Math.round(dailyBurn).toLocaleString()}/day · {formatCurrencyCompact(totalTrailingSpend)}/{monthsCount}m
            </span>
          )}
        </div>

        {/* Empty State */}
        {!hasData ? (
          isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
              No spending history yet
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-3 py-2 rounded-xl bg-[#18181B]/60 border border-[#27272A]/70 my-auto">
              <Layers className="w-5 h-5 text-zinc-500 mb-1.5" />
              <span className="text-xs font-medium text-zinc-300">No spending history yet</span>
              <span className="text-[11px] text-zinc-500 mt-0.5 max-w-xs">
                Connect a bank account via SimpleFIN to calculate your trailing monthly burn rate and category breakdown.
              </span>
            </div>
          )
        ) : isH1 ? (
          /* Height 1: Ultra-compact KPI strip */
          <div className="flex items-center justify-between gap-1.5 mt-auto text-[10.5px] @card-std:text-xs tabular-nums min-w-0">
            <span className="text-[#A1A1AA] truncate min-w-0">
              Fixed: <strong className="text-[#F4F4F5]">${Math.round(fixedOutflow).toLocaleString()}</strong>
              <span className="hidden @card-std:inline"> ({fixedSharePct.toFixed(0)}%)</span>
            </span>
            <span className="text-[#A1A1AA] truncate min-w-0 text-right">
              Var: <strong className="text-amber-400">${Math.round(variableOutflow).toLocaleString()}</strong>
              <span className="hidden @card-std:inline"> ({variableSharePct.toFixed(0)}%)</span>
            </span>
          </div>
        ) : (
          /* Heights 2, 3, 4: Segmented Proportion Bar + Filter Pills + Category Breakdown */
          <div className={clsx('flex-1 min-h-0 flex flex-col justify-between overflow-hidden min-w-0', isH2 ? 'gap-1' : 'gap-1.5')}>
            {/* Top Summary Strip + Segmented Category Share Bar */}
            <div className={clsx(isH2 ? 'space-y-1' : 'space-y-1.5', 'shrink-0 min-w-0')}>
              {/* Summary Metrics + Filter Toggle (H3/H4) */}
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] @card-std:text-[11px] tabular-nums min-w-0 flex-1 overflow-hidden">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-[#18181B] border border-[#27272A] min-w-0 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                    <span className="text-[#A1A1AA] hidden @card-std:inline">Fixed:</span>
                    <span className="font-semibold text-[#F4F4F5] truncate">${Math.round(fixedOutflow).toLocaleString()}/mo</span>
                    <span className="text-[#71717A] hidden @card-wide:inline">({fixedSharePct.toFixed(0)}%)</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-[#18181B] border border-[#27272A] min-w-0 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                    <span className="text-[#A1A1AA] hidden @card-std:inline">Var:</span>
                    <span className="font-semibold text-amber-400 truncate">${Math.round(variableOutflow).toLocaleString()}/mo</span>
                    <span className="text-[#71717A] hidden @card-wide:inline">({variableSharePct.toFixed(0)}%)</span>
                  </span>
                </div>

                {(isH3 || isH4) && (
                  <div className="hidden @card-std:inline-flex shrink-0">
                    <SegmentedPillControl
                      options={[
                        { id: 'all' as const, label: 'All' },
                        { id: 'fixed' as const, label: 'Fixed' },
                        { id: 'variable' as const, label: 'Variable' },
                      ]}
                      value={filterType}
                      onChange={setFilterType}
                      tone="rose"
                      ariaLabel="Burn rate category filter"
                    />
                  </div>
                )}
              </div>

              {/* Segmented Dynamic Category Distribution Bar */}
              <div className="space-y-1">
                <CardSegmentedBar
                  items={categories.map((item, idx) => ({
                    id: item.category,
                    pct: Math.max(1.5, item.pct),
                    color: getCategoryPieColor(item.category, idx),
                    title: `${item.category}: $${item.monthlyAvg.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo (${item.pct.toFixed(1)}%) · ${activeWindowMonths}M total: $${Math.round(item.total).toLocaleString()}`,
                  }))}
                  density={layoutDensity}
                  size="standard"
                  hoveredId={hoveredCategory}
                  onHoverChange={setHoveredCategory}
                  onSelect={(cat) => setHoveredCategory((curr) => (curr === cat ? null : cat))}
                  ariaLabel="Monthly burn rate category distribution"
                />
                {hoveredItem && !isH2 && (
                  <div className="flex items-center justify-between gap-2 text-[10px] px-0.5 tabular-nums min-w-0">
                    <span className="font-semibold text-[#F4F4F5] truncate">{hoveredItem.category}</span>
                    <span className="text-[#A1A1AA] shrink-0 truncate">
                      ${hoveredItem.monthlyAvg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo · {hoveredItem.pct.toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Category Breakdown List (Adaptive 1 or 2 Columns on @card-wide; Zero Nested Scrolling) */}
            <div
              className={clsx(
                'flex-1 min-h-0 overflow-hidden grid content-start',
                useTwoColumns ? 'grid-cols-1 @card-wide:grid-cols-2 gap-x-2.5 gap-y-1' : 'grid-cols-1 gap-1'
              )}
            >
              {visibleSlice.length === 0 ? (
                <div className="col-span-full py-3 text-center text-xs text-zinc-500">
                  No {filterType} categories in the past {activeWindowMonths} months.
                </div>
              ) : (
                visibleSlice.map((item) => {
                  const globalIdx = categories.findIndex((c) => c.category === item.category);
                  const color = getCategoryPieColor(item.category, globalIdx >= 0 ? globalIdx : 0);
                  const isFixed = FIXED_CATEGORY_SET.has(item.category);
                  const isHovered = hoveredCategory === item.category;

                  return (
                    <div
                      key={item.category}
                      onMouseEnter={() => setHoveredCategory(item.category)}
                      onMouseLeave={() => setHoveredCategory(null)}
                      className={clsx(
                        'rounded-xl border transition-colors duration-150 min-w-0',
                        isH2 ? 'px-2 py-1' : 'px-2.5 py-1.5',
                        isHovered
                          ? 'bg-white/[0.06] border-white/[0.14]'
                          : 'bg-[#18181B]/80 border-[#27272A]/70 hover:bg-white/[0.03]'
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <span className="text-[11px] sm:text-xs font-medium text-[#F4F4F5] truncate">
                            {item.category}
                          </span>
                          {!isH2 && (
                            <span
                              className={clsx(
                                'text-[9px] px-1.5 py-0.5 rounded font-medium shrink-0 hidden @card-wide:inline',
                                isFixed
                                  ? 'bg-rose-500/10 text-rose-300 border border-rose-500/20'
                                  : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                              )}
                            >
                              {isFixed ? 'Fixed' : 'Var'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0 tabular-nums text-[10.5px] @card-std:text-[11px]">
                          <span className="font-semibold text-[#F4F4F5] whitespace-nowrap">
                            ${item.monthlyAvg.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo
                          </span>
                          {!isH2 && (
                            <span className="text-[10px] text-[#71717A] hidden @card-wide:inline">
                              ({formatCurrencyCompact(item.total)})
                            </span>
                          )}
                          <span className="text-[10px] text-[#A1A1AA] w-7 text-right">
                            {item.pct.toFixed(0)}%
                          </span>
                        </div>
                      </div>

                      <CardProgressBar
                        pct={Math.min(100, Math.max(3, item.pct))}
                        color={color}
                        size="micro"
                        ariaLabel={`${item.category} burn share`}
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Summary Row */}
            <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-[#A1A1AA] shrink-0 tabular-nums min-w-0">
              {remainingCategories ? (
                <span className="truncate min-w-0">
                  +{remainingCategories.count} more:{' '}
                  <strong className="text-[#F4F4F5] font-semibold">
                    ${Math.round(remainingCategories.monthlyAvg).toLocaleString()}/mo
                  </strong>{' '}
                  ({remainingCategories.pct.toFixed(0)}%)
                </span>
              ) : (
                <span className="truncate min-w-0">
                  Showing all {filteredCategories.length} {filterType === 'all' ? '' : `${filterType} `}
                  {filteredCategories.length === 1 ? 'category' : 'categories'}
                  {filterType !== 'all' && ` · $${Math.round(filteredMonthlySum).toLocaleString()}/mo`}
                </span>
              )}
              <span className="hidden @card-std:inline text-[#71717A] shrink-0 whitespace-nowrap">
                {monthsCount}m trailing
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }
);
