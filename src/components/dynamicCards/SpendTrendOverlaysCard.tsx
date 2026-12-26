import React from 'react';
import { TrendingUp } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid } from 'recharts';
import clsx from 'clsx';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { getCategoryPieColor } from '../../lib/transactionUtils';
import {
  CARD_DESIGN_RULES,
  getBarSegmentRadiusPx,
  getCardHeaderTitleClass,
  getDynamicTrendTimeframeOptions,
} from '../../cardDesignRules';
import { buildFullYearProfile } from '../../lib/historyWindowUtils';
import { CardHeight, CardSize, DisplayDensity, getCardPadding, getKpiHeroSizeClass } from '../../layoutConfig';
import { GraphToggleChip, SegmentedPillControl } from '../SegmentedPillControl';
import { CardIconBadge, CardMetricStrip, UNIFIED_CHART_GRID_PROPS } from '../cards/CardPrimitives';
import { getShortCategoryLabel } from '../cards/InlineCategoryPillRail';
import { makeCurrencyAxisFormatter } from '../../lib/chartPlottingUtils';
import { useChartReplayWave } from '../../lib/motionConfig';
import type { CardRenderProps } from '../CardRegistry';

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

export const SpendTrendOverlaysCard: React.FC<{
  props: CardRenderProps;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  padding?: string;
  THEME: any;
  getTitle: (id: string, fallback: string) => string;
}> = ({ props, cardHeight, padding, getTitle }) => {
  const effectivePadding = padding ?? getCardPadding(cardHeight, props.layoutDensity as DisplayDensity);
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

    const normalizedMonths = (props.filteredSpendingMonthlyData || []).map((d: any) => {
      const rawCatMap: Record<string, number> = d.categories || {};
      const hasCategoryBreakdown = Object.keys(rawCatMap).length > 0;
      const entries = Object.entries(rawCatMap)
        .filter(([cat, amt]) => Number(amt) > 0.01 && !obligationSet.has(cat))
        .sort((a, b) => Number(b[1]) - Number(a[1]) || a[0].localeCompare(b[0]));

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
      categoryTotals: { ...totalsByCat, Other: totalOtherAcrossPeriod } as Record<string, number>,
    };
  }, [props.filteredSpendingMonthlyData]);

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
    return new Set<string>(Object.keys(activeMonthRow.categoryMap || {}));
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

  const chartAriaLabel = `Monthly spending trend over ${props.spendingTimeframe}. Average $${Math.round(coreAvgMonthlySpend).toLocaleString()} per month excluding taxes and giving.`;

  return (
    <div className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', effectivePadding)}>
      <div className={clsx('flex flex-col gap-1 shrink-0 min-w-0', isH1 ? 'mb-1' : 'mb-1.5')}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <TrendingUp className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              <span className="@card-wide:hidden">Spending Trend</span>
              <span className="hidden @card-wide:inline">{getTitle('spend_trend_overlays', 'Monthly Spending Trend')}</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
            {!isH1 && (
              <GraphToggleChip
                pressed={showAverageLine}
                onClick={() => setShowAverageLine(!showAverageLine)}
                tone="rose"
                icon={<TrendingUp className="w-3 h-3" />}
                title="Toggle monthly spending average line"
              >
                <span className="hidden @card-wide:inline">Average</span>
              </GraphToggleChip>
            )}

            <div className={clsx(isH1 && 'hidden @card-std:block', 'shrink-0')}>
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
                'flex items-baseline justify-start flex-wrap tabular-nums min-w-0',
                CARD_DESIGN_RULES.areaChart.deltaGapClass
              )}
            >
              <CurrencyDisplay
                value={Math.round(spotlightTotal)}
                showCents={false}
                instant
                className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold text-[var(--pf-ink)] leading-none shrink-0')}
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
                'flex items-baseline justify-start flex-wrap tabular-nums min-w-0',
                CARD_DESIGN_RULES.areaChart.deltaGapClass
              )}
            >
              <CurrencyDisplay
                value={Math.round(Number(activeMonthRow.current) || 0)}
                showCents={false}
                instant
                className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold text-[var(--pf-ink)] leading-none shrink-0')}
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
                'flex items-baseline justify-start flex-wrap tabular-nums min-w-0',
                CARD_DESIGN_RULES.areaChart.deltaGapClass
              )}
            >
              <span className="inline-flex items-baseline min-w-0 shrink-0">
                <CurrencyDisplay
                  value={Math.round(coreAvgMonthlySpend)}
                  showCents={false}
                  animate
                  className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold text-[var(--pf-ink)] leading-none')}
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
          <div
            data-chart-wave={spendChartWave}
            role="img"
            aria-label={chartAriaLabel}
            className="w-full flex-1 min-h-[120px] @card-std:min-h-[72px] relative z-30 min-w-0"
          >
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

          <div className="sr-only"><table>
            <caption>Monthly core spending trend summary</caption>
            <thead>
              <tr>
                <th>Month</th>
                <th>Total Spend</th>
              </tr>
            </thead>
            <tbody>
              {stackedData.map((row: any, i: number) => (
                <tr key={row.month || i}>
                  <td>{row.month}</td>
                  <td>${Math.round(Number(row.current) || 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table></div>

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
