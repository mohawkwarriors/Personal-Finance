import React, { useMemo, useState } from 'react';
import { Flame, Layers, PieChart, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import clsx from 'clsx';
import {
  CardHeight,
  CardSize,
  DisplayDensity,
  getCardPadding,
  getKpiAmountOffsetClass,
  getKpiHeroSizeClass,
  normalizeDensity,
} from '../../layoutConfig';
import {
  CARD_DESIGN_RULES,
  computeAreaYDomain,
  getCardHeaderTitleClass,
  getDynamicLookbackPillOptions,
  getEdgeMinMaxLabels,
  getNordicActiveDot,
  NORDIC_AREA_CHART_MARGIN,
  NORDIC_AREA_CURSOR,
  NORDIC_AREA_YAXIS_PADDING,
} from '../../cardDesignRules';
import {
  calculateTrailingYearMonthlyBurn,
  filterVisibleSanitizedTransactions,
  getCategoryPieColor,
  isEligibleSpendTransaction,
} from '../../lib/transactionUtils';
import { detectCategorySpendingSpikes } from '../../lib/cashflowForecast';
import {
  clampLookbackMonthsToProfile,
  computeTransactionHistoryProfile,
  formatLookbackWindowLabel,
  type DynamicLookbackMonths,
  type DynamicLookbackPillId,
} from '../../lib/historyWindowUtils';
import { AccountClassificationMap } from '../../lib/accountClassification';
import {
  makeCurrencyAxisFormatter,
  useStableGradientId,
} from '../../lib/chartPlottingUtils';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';
import { useChartReplayWave } from '../../lib/motionConfig';
import { CurrencyDisplay } from '../CurrencyDisplay';
import {
  CardFooter,
  CardIconBadge,
  CardMetricStrip,
  ChartEdgeMinMaxTicks,
  ChartPeriodDelta,
  NordicDateChipTooltip,
  SegmentedPillControl,
} from '../cards/CardPrimitives';
import {
  CardCategoryBreakdown,
  CategoryBreakdownItem,
} from '../cards/CardCategoryBreakdown';

const BURN_VIEW_MODE_STORAGE_KEY = 'finance_burn_rate_view_mode_v1';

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

type BurnViewMode = 'breakdown' | 'trend';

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
  isEditMode?: boolean;
  customTitle?: string;
}

function formatCurrencyCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (abs >= 10_000) return `$${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function formatDonutCenterBurn(value: number): string {
  const safe = Number.isFinite(value) ? Math.abs(value) : 0;
  if (safe >= 1_000_000) return `$${(safe / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (safe >= 10_000) return `$${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return `$${Math.round(safe).toLocaleString('en-US')}`;
}

function loadInitialBurnViewMode(): BurnViewMode {
  const fallback = CARD_DESIGN_RULES.categoryBreakdown.burnRateDefaultViewMode;
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const saved = window.localStorage.getItem(BURN_VIEW_MODE_STORAGE_KEY);
    if (saved === 'breakdown' || saved === 'trend') return saved;
  } catch {}
  return fallback;
}

export const MonthlyBurnRateCard: React.FC<MonthlyBurnRateCardProps> = React.memo(
  function MonthlyBurnRateCard({
    cardHeight,
    cardWidth,
    layoutDensity,
    accounts = [],
    transactions = [],
    classifications = {},
    visibility = {},
    isSimpleFinConnected = false,
    isEditMode = false,
    customTitle,
  }) {
    const density = normalizeDensity(layoutDensity);
    const isCompact = density === 'compact';
    const padding = getCardPadding(cardHeight, density);
    const isH1 = cardHeight === 1;
    const isH2 = cardHeight === 2;
    const isH4 = cardHeight >= 4;
    const isSmall = cardWidth === 'small';

    const [viewMode, setViewMode] = useState<BurnViewMode>(loadInitialBurnViewMode);
    const [selectedWindow, setSelectedWindow] = useState<DynamicLookbackMonths | 'auto'>('auto');
    const [filterType, setFilterType] = useState<'all' | 'fixed' | 'variable'>('all');
    const [scrubPoint, setScrubPoint] = useState<{
      label: string;
      fullLabel: string;
      amount: number;
    } | null>(null);

    const { cssColor: burnStroke } = useChartColor('spend_monthly_burn_rate', 'coral');
    const burnGradId = useStableGradientId('monthly_burn_trend');

    const handleChangeViewMode = (nextMode: BurnViewMode) => {
      setViewMode(nextMode);
      setScrubPoint(null);
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(BURN_VIEW_MODE_STORAGE_KEY, nextMode);
        } catch {}
      }
    };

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
    const chartReplayWave = useChartReplayWave(`${activeWindowMonths}_${viewMode}`);

    // Trailing dynamic milestone burn rate, per-category breakdown, and monthly trend series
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

    const {
      avgMonthlyBurn,
      fixedOutflow,
      variableOutflow,
      monthsCount,
      categories,
      monthlySeries,
    } = burnMetrics;

    const totalTrailingSpend = useMemo(
      () => categories.reduce((sum, item) => sum + item.total, 0),
      [categories]
    );

    const categorySpikes = useMemo(
      () => detectCategorySpendingSpikes(visibleTransactions, accounts, classifications),
      [visibleTransactions, accounts, classifications]
    );
    const topSpike = categorySpikes[0] || null;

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
    const filteredDailyBurn = filteredMonthlySum / 30.4375;

    // Option A Breakdown Items (capped to legend row budget with rolled-up neutral Other slice)
    const breakdownItems: CategoryBreakdownItem[] = useMemo(() => {
      if (filteredCategories.length === 0) return [];
      const cap = isH2 ? 4 : isH4 ? (isCompact ? 6 : 7) : isCompact || isSmall ? 4 : 5;
      const shouldRollUp = filteredCategories.length > cap;
      const directList = shouldRollUp
        ? filteredCategories.slice(0, cap - 1)
        : filteredCategories;

      const mapped: CategoryBreakdownItem[] = directList.map((item) => {
        const globalIdx = categories.findIndex((c) => c.category === item.category);
        const color = getCategoryPieColor(item.category, globalIdx >= 0 ? globalIdx : 0);
        const roundedVal = Math.round(item.monthlyAvg);
        return {
          id: item.category,
          label: item.category,
          value: item.monthlyAvg,
          color,
          formattedValue: `$${roundedVal.toLocaleString('en-US')}`,
          centerFormattedValue: formatDonutCenterBurn(item.monthlyAvg),
        };
      });

      if (shouldRollUp) {
        const rest = filteredCategories.slice(cap - 1);
        const restMonthly = rest.reduce((sum, item) => sum + item.monthlyAvg, 0);
        if (restMonthly > 0) {
          mapped.push({
            id: '__burn_other__',
            label: `Other (${rest.length})`,
            value: restMonthly,
            color: 'var(--pf-bar-other)',
            formattedValue: `$${Math.round(restMonthly).toLocaleString('en-US')}`,
            centerFormattedValue: formatDonutCenterBurn(restMonthly),
          });
        }
      }

      return mapped;
    }, [categories, filteredCategories, isCompact, isH2, isH4, isSmall]);

    // Option D Trend Chart Domain & Floating Right-Edge Ticks
    const trendValues = useMemo(
      () => monthlySeries.map((pt) => pt.amount),
      [monthlySeries]
    );

    const yAxisTickFormatter = useMemo(
      () => makeCurrencyAxisFormatter([...trendValues, avgMonthlyBurn]),
      [trendValues, avgMonthlyBurn]
    );

    const edgeTicks = useMemo(
      () => getEdgeMinMaxLabels(trendValues, yAxisTickFormatter),
      [trendValues, yAxisTickFormatter]
    );

    const trendYDomain = useMemo(
      () =>
        computeAreaYDomain([...trendValues, avgMonthlyBurn], {
          floorZero: true,
          padRatio: 0.08,
          minPad: 250,
        }),
      [trendValues, avgMonthlyBurn]
    );

    const topTrendDrivers = useMemo(() => categories.slice(0, 3), [categories]);
    const remainingDriverCount = Math.max(0, categories.length - topTrendDrivers.length);

    const windowLabel =
      monthsCount >= activeWindowMonths
        ? `Past ${activeWindowMonths} Months`
        : `Past ${activeWindowMonths} Mo Window (${monthsCount} active mo${monthsCount === 1 ? '' : 's'})`;

    const title = customTitle || 'Monthly Burn Rate';
    const hasData = categories.length > 0;
    const isBreakdownMode = viewMode === 'breakdown';
    const isTrendMode = viewMode === 'trend';

    const activeBreakdownMonthly =
      isBreakdownMode && filterType !== 'all' ? filteredMonthlySum : avgMonthlyBurn;
    const activeBreakdownDaily =
      isBreakdownMode && filterType !== 'all' ? filteredDailyBurn : dailyBurn;

    const displayedHeroValue =
      hasData && isTrendMode && scrubPoint
        ? Math.round(scrubPoint.amount)
        : hasData
          ? Math.round(activeBreakdownMonthly)
          : 0;

    const scrubDiff =
      isTrendMode && scrubPoint ? scrubPoint.amount - avgMonthlyBurn : 0;
    const scrubDiffPct =
      isTrendMode && scrubPoint && avgMonthlyBurn > 0
        ? (scrubDiff / avgMonthlyBurn) * 100
        : 0;

    const viewModeOptions = useMemo(
      () => [
        {
          id: 'breakdown' as const,
          title: 'Category donut breakdown',
          ariaLabel: 'Breakdown',
          icon: <PieChart className="w-3 h-3 shrink-0" aria-hidden="true" />,
          label: 'Breakdown',
          labelClassName: 'hidden @card-wide:inline',
        },
        {
          id: 'trend' as const,
          title: 'Monthly burn trend',
          ariaLabel: 'Trend',
          icon: <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />,
          label: 'Trend',
          labelClassName: 'hidden @card-wide:inline',
        },
      ],
      []
    );

    const renderHeroRow = (compactH2Slot: boolean) => (
      <div
        data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
        className={clsx(
          getKpiAmountOffsetClass(layoutDensity),
          'flex items-baseline justify-start flex-wrap shrink-0 min-w-0',
          CARD_DESIGN_RULES.areaChart.deltaGapClass,
          !isH1 && !compactH2Slot && (isBreakdownMode ? 'mb-0.5 @card-std:mb-1.5' : 'mb-1.5')
        )}
      >
        <div className="inline-flex items-baseline min-w-0 shrink-0">
          <CurrencyDisplay
            value={displayedHeroValue}
            showCents={false}
            animate
            instant={Boolean(isTrendMode && scrubPoint)}
            compactLargeOnMobile={false}
            className={clsx(
              getKpiHeroSizeClass(cardHeight),
              'font-semibold leading-none text-[var(--pf-ink)] shrink-0'
            )}
          />
          <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-muted)] ml-1 shrink-0">
            /mo
          </span>
        </div>

        {!isH1 && hasData && (
          isTrendMode && scrubPoint ? (
            <span className="inline-flex items-center gap-1.5 min-w-0 flex-wrap leading-none">
              <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-sec)] whitespace-nowrap">
                {scrubPoint.fullLabel}
              </span>
              <ChartPeriodDelta
                isPositive={scrubDiff <= 0}
                amountLabel={`${scrubDiff >= 0 ? '+' : '-'}$${Math.abs(Math.round(scrubDiff)).toLocaleString('en-US')}`}
                detail={` (${scrubDiffPct >= 0 ? '+' : ''}${scrubDiffPct.toFixed(0)}% vs avg)`}
              />
            </span>
          ) : (
            <span className="hidden @card-wide:inline text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate min-w-0">
              {isTrendMode ? (
                `$${Math.round(dailyBurn).toLocaleString('en-US')}/day · ${fixedSharePct.toFixed(0)}% fixed`
              ) : (
                <>
                  ${Math.round(activeBreakdownDaily).toLocaleString('en-US')}/day
                  {filterType === 'all' ? (
                    <span className="hidden @card-wide:inline">
                      {' '}· {formatCurrencyCompact(totalTrailingSpend)}/{monthsCount}m
                    </span>
                  ) : (
                    <span>
                      {' '}· {filterType === 'fixed' ? 'Fixed' : 'Variable'}
                    </span>
                  )}
                </>
              )}
            </span>
          )
        )}

        {/* Below @card-wide (<520px, including 390px mobile): show lookback pill in Band 2 so Band 1 title never crushes */}
        {!isH1 && hasMultipleTiers && (
          <div className="ml-auto @card-wide:hidden inline-flex shrink-0">
            <SegmentedPillControl
              options={windowPillOptions}
              value={String(activeWindowMonths) as DynamicLookbackPillId}
              onChange={(pill) => {
                setSelectedWindow(Number(pill) as DynamicLookbackMonths);
                setScrubPoint(null);
              }}
              tone="rose"
              ariaLabel="Burn rate lookback window"
            />
          </div>
        )}

        {/* H3/H4 Breakdown inline underline category filter links */}
        {!isH1 && !compactH2Slot && hasData && isBreakdownMode && (
          <div
            role="group"
            aria-label="Burn rate category filter"
            className="hidden @card-wide:inline-flex items-center gap-2.5 ml-auto text-[11px] shrink-0"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'fixed', label: 'Fixed' },
                { id: 'variable', label: 'Var' },
              ] as const
            ).map((opt) => {
              const active = filterType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilterType(opt.id)}
                  className={clsx(
                    'pf-pressable pb-0.5 border-b leading-tight cursor-pointer transition-colors',
                    active
                      ? 'border-[var(--pf-ink)] text-[var(--pf-ink)] font-semibold'
                      : 'border-transparent text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] font-medium'
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );

    return (
      <div
        className={clsx(
          'w-full h-full flex flex-col justify-between select-text overflow-hidden min-w-0',
          padding
        )}
      >
        {/* Band 1: Canonical Monochrome Icon Badge + Semantic H2 + Top-Right Controls */}
        <div
          className={clsx(
            'flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0',
            isH1 ? 'h-5 sm:h-6' : 'min-h-7'
          )}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <Flame className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              <span className="@card-wide:hidden">Burn Rate</span>
              <span className="hidden @card-wide:inline">{title}</span>
            </h2>
            {topSpike && !isH1 && (
              <span
                title={`${topSpike.category}: $${Math.round(topSpike.currentMonthSpend).toLocaleString()} this month vs $${Math.round(topSpike.trailingAvgSpend).toLocaleString()} 3M avg (${topSpike.ratio.toFixed(1)}x)`}
                className="hidden @card-std:inline-flex items-center px-1.5 py-0.5 rounded-full bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-[10px] font-semibold text-[var(--pf-ochre-ink)] shrink-0 whitespace-nowrap"
              >
                {topSpike.category} {topSpike.ratio.toFixed(1)}x
              </span>
            )}
            {isEditMode && !isH1 && isTrendMode && (
              <ChartColorPicker
                cardId="spend_monthly_burn_rate"
                defaultColorId="coral"
                label={title}
                compact
              />
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
            {isH1 ? (
              <span
                title={windowLabel}
                className="hidden @card-std:inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[10px] font-medium text-[var(--pf-ink-muted)] shrink-0 whitespace-nowrap"
              >
                {formatLookbackWindowLabel(activeWindowMonths, 'avg')}
              </span>
            ) : (
              <>
                <SegmentedPillControl
                  options={viewModeOptions}
                  value={viewMode}
                  onChange={handleChangeViewMode}
                  tone="rose"
                  ariaLabel="Monthly burn rate view mode"
                />
                {hasMultipleTiers && (
                  <div className="hidden @card-wide:inline-flex shrink-0">
                    <SegmentedPillControl
                      options={windowPillOptions}
                      value={String(activeWindowMonths) as DynamicLookbackPillId}
                      onChange={(pill) => {
                        setSelectedWindow(Number(pill) as DynamicLookbackMonths);
                        setScrubPoint(null);
                      }}
                      tone="rose"
                      ariaLabel="Burn rate lookback window"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Band 2 (rendered outside CardCategoryBreakdown unless H2 Breakdown mode delegates heroSlot) */}
        {(isH1 || !hasData || !isH2 || isTrendMode) && renderHeroRow(false)}

        {/* Empty State */}
        {!hasData ? (
          isH1 ? (
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
              No spending history yet
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-3 py-2 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] my-auto">
              <Layers className="w-5 h-5 text-[var(--pf-ink-muted)] mb-1.5" />
              <span className="text-xs font-medium text-[var(--pf-ink)]">
                No spending history yet
              </span>
              <span className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5 max-w-xs">
                Connect a bank account via SimpleFIN to calculate your trailing monthly burn rate and category breakdown.
              </span>
            </div>
          )
        ) : isH1 ? (
          /* Height 1: Ultra-compact Fixed vs. Variable summary */
          <div className="flex items-center justify-between gap-2 mt-auto text-[10.5px] @card-std:text-xs tabular-nums min-w-0 text-[var(--pf-ink-muted)]">
            <span className="truncate min-w-0">
              Fixed:{' '}
              <strong className="font-semibold text-[var(--pf-ink)]">
                ${Math.round(fixedOutflow).toLocaleString('en-US')}
              </strong>
              <span className="hidden @card-std:inline"> ({fixedSharePct.toFixed(0)}%)</span>
            </span>
            <span className="truncate min-w-0 text-right">
              Var:{' '}
              <strong className="font-semibold text-[var(--pf-ochre-ink)]">
                ${Math.round(variableOutflow).toLocaleString('en-US')}
              </strong>
              <span className="hidden @card-std:inline"> ({variableSharePct.toFixed(0)}%)</span>
            </span>
          </div>
        ) : isBreakdownMode ? (
          /* MODE A: Option A Hairline Donut Breakdown (<CardCategoryBreakdown>) */
          <>
            {breakdownItems.length === 0 ? (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-3 py-2 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] my-1">
                {isH2 && <div className="mb-1 w-full text-left">{renderHeroRow(true)}</div>}
                <span className="text-xs text-[var(--pf-ink-sec)]">
                  No {filterType} categories in the past {activeWindowMonths} months.
                </span>
                <button
                  type="button"
                  onClick={() => setFilterType('all')}
                  className="mt-1 text-[11px] font-medium text-[var(--pf-accent-ink)] hover:underline cursor-pointer"
                >
                  Show all categories
                </button>
              </div>
            ) : (
              <CardCategoryBreakdown
                items={breakdownItems}
                total={filteredMonthlySum}
                height={cardHeight}
                width={cardWidth}
                density={layoutDensity}
                centerLabel={
                  filterType === 'all'
                    ? `${activeWindowMonths}M Burn`
                    : filterType === 'fixed'
                      ? 'Fixed Burn'
                      : 'Var Burn'
                }
                centerSublabel={`$${Math.round(filteredDailyBurn).toLocaleString('en-US')}/day`}
                formatValue={formatDonutCenterBurn}
                minPieHeight={CARD_DESIGN_RULES.categoryBreakdown.burnRatePieMinHeight}
                minPieCategories={1}
                heroSlot={isH2 ? renderHeroRow(true) : undefined}
                className={isH2 ? 'mt-0.5' : 'mt-0 @card-std:mt-0.5'}
              />
            )}

            {!isH2 && (
              <CardFooter
                density={layoutDensity}
                left={
                  <span className="block truncate min-w-0">
                    <span className="@card-std:hidden">
                      Fixed <strong className="font-semibold text-[var(--pf-ink)]">{fixedSharePct.toFixed(0)}%</strong> · Var{' '}
                      <strong className="font-semibold text-[var(--pf-ink)]">{variableSharePct.toFixed(0)}%</strong>
                    </span>
                    <span className="hidden @card-std:inline">
                      Fixed{' '}
                      <strong className="font-semibold text-[var(--pf-ink)]">
                        ${Math.round(fixedOutflow).toLocaleString('en-US')}
                      </strong>
                      <span className="hidden @card-wide:inline"> ({fixedSharePct.toFixed(0)}%)</span> · Var{' '}
                      <strong className="font-semibold text-[var(--pf-ink)]">
                        ${Math.round(variableOutflow).toLocaleString('en-US')}
                      </strong>
                      <span className="hidden @card-wide:inline"> ({variableSharePct.toFixed(0)}%)</span>
                    </span>
                  </span>
                }
                right={
                  <span className="shrink-0 whitespace-nowrap">
                    <span className="@card-std:hidden">{monthsCount}m</span>
                    <span className="hidden @card-std:inline">{monthsCount}m trailing</span>
                  </span>
                }
              />
            )}
          </>
        ) : (
          /* MODE D: Option D Minimalist Nordic Hairline Trend + Top Drivers */
          <>
            <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 overflow-hidden min-w-0">
              {monthlySeries.length < 2 ? (
                <div className="flex-1 min-h-[76px] flex flex-col items-center justify-center text-center px-3 py-2 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)]">
                  <span className="text-xs font-medium text-[var(--pf-ink)] tabular-nums">
                    {monthlySeries[0]
                      ? `${monthlySeries[0].fullLabel}: $${Math.round(monthlySeries[0].amount).toLocaleString('en-US')}`
                      : 'Single active month recorded'}
                  </span>
                  <span className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                    Needs 2+ months of spending history to plot a trend curve.
                  </span>
                </div>
              ) : (
                <div
                  data-chart-wave={chartReplayWave}
                  role="img"
                  aria-label={`Monthly burn rate trend averaging $${Math.round(avgMonthlyBurn).toLocaleString('en-US')} per month over ${monthsCount} months`}
                  className="w-full flex-1 min-h-[76px] overflow-hidden relative"
                >
                  <ChartEdgeMinMaxTicks
                    minLabel={edgeTicks.minLabel}
                    maxLabel={edgeTicks.maxLabel}
                    bottomOffsetClass="bottom-[30px]"
                  />
                  <ResponsiveContainer width="100%" height="100%" debounce={60}>
                    <AreaChart
                      data={monthlySeries}
                      margin={NORDIC_AREA_CHART_MARGIN}
                      onMouseMove={(state: any) => {
                        if (!state || state.isTooltipActive === false) return;
                        const rawIdx = state.activeTooltipIndex;
                        const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
                        const pt =
                          state.activePayload?.[0]?.payload ??
                          (Number.isInteger(idx) && idx >= 0 && idx < monthlySeries.length
                            ? monthlySeries[idx]
                            : null);
                        if (pt && typeof pt.amount === 'number') {
                          setScrubPoint({
                            label: String(pt.label ?? ''),
                            fullLabel: String(pt.fullLabel ?? pt.label ?? ''),
                            amount: pt.amount,
                          });
                        }
                      }}
                      onMouseLeave={() => setScrubPoint(null)}
                    >
                      <defs>
                        <linearGradient id={burnGradId} x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="0%"
                            stopColor={burnStroke}
                            stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity}
                          />
                          <stop
                            offset="100%"
                            stopColor={burnStroke}
                            stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity}
                          />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="label"
                        stroke="var(--pf-border)"
                        tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={20}
                      />
                      <YAxis hide domain={trendYDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                      {avgMonthlyBurn > 0 && (
                        <ReferenceLine
                          y={avgMonthlyBurn}
                          stroke="var(--pf-border-strong)"
                          strokeDasharray="3 3"
                          strokeWidth={1}
                          ifOverflow="extendDomain"
                          label={{
                            value: 'Avg',
                            position: 'insideTopLeft',
                            fill: 'var(--pf-ink-muted)',
                            fontSize: 10,
                          }}
                        />
                      )}
                      <Tooltip
                        cursor={NORDIC_AREA_CURSOR}
                        content={<NordicDateChipTooltip />}
                      />
                      <Area
                        type="monotone"
                        dataKey="amount"
                        stroke={burnStroke}
                        strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                        fillOpacity={1}
                        fill={`url(#${burnGradId})`}
                        isAnimationActive={false}
                        dot={false}
                        activeDot={getNordicActiveDot(burnStroke)}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}

              {monthlySeries.length > 0 && (
                <div className="sr-only"><table>
                  <caption>Monthly burn rate trend</caption>
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Spend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlySeries.map((pt) => (
                      <tr key={pt.fullLabel || pt.label}>
                        <td>{pt.fullLabel || pt.label}</td>
                        <td>${Math.round(pt.amount).toLocaleString('en-US')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              )}

              {!isH2 && topTrendDrivers.length > 0 && (
                <CardMetricStrip
                  compact
                  divided
                  className="border-t border-[var(--pf-border)] pt-1 shrink-0"
                  items={topTrendDrivers.map((item, idx) => ({
                    id: item.category,
                    label: item.category,
                    sublabel: `${Math.round(item.pct)}%`,
                    dotColor: getCategoryPieColor(item.category, idx),
                    value: (
                      <>
                        ${Math.round(item.monthlyAvg).toLocaleString('en-US')}
                        <span className="hidden @card-std:inline text-[10px] font-normal text-[var(--pf-ink-muted)]">
                          /mo
                        </span>
                      </>
                    ),
                  }))}
                />
              )}
            </div>

            <CardFooter
              density={layoutDensity}
              left={
                <span className="block truncate min-w-0">
                  <span className="@card-std:hidden">
                    Fixed {fixedSharePct.toFixed(0)}% · Var {variableSharePct.toFixed(0)}%
                  </span>
                  <span className="hidden @card-std:inline">
                    Fixed ${Math.round(fixedOutflow).toLocaleString('en-US')} · Var $
                    {Math.round(variableOutflow).toLocaleString('en-US')}
                    {!isH2 && remainingDriverCount > 0 ? ` · +${remainingDriverCount} more` : ''}
                  </span>
                </span>
              }
              right={
                <span className="shrink-0 whitespace-nowrap">
                  {formatCurrencyCompact(totalTrailingSpend)} / {monthsCount}m
                </span>
              }
            />
          </>
        )}
      </div>
    );
  }
);
