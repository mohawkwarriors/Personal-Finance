import React, { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Cell, Pie, PieChart, ResponsiveContainer, Sector } from 'recharts';
import {
  CARD_DESIGN_RULES,
  CardHeightUnit,
  getPieSliceCornerRadiusPx,
  shouldRenderCategoryPieChart,
} from '../../cardDesignRules';
import { CardSize, normalizeDensity } from '../../layoutConfig';
import { CardSegmentedBar } from './CardPrimitives';

export interface CategoryBreakdownItem {
  id: string;
  label: string;
  /** Numeric positive amount used for proportional bar widths and donut pie slices */
  value: number;
  /** Hex or CSS color token for both bar segment and pie slice */
  color: string;
  /** Optional formatted display value (defaults to smart compact currency) */
  formattedValue?: string;
  /** Optional compact formatted value specifically for donut-hole hover readout */
  centerFormattedValue?: string;
  /** Optional secondary line below value in bar mode (e.g. "Tgt 50%") */
  subLabel?: string;
  /** Optional value text color class */
  valueClassName?: string;
}

export interface CardCategoryBreakdownProps {
  items: CategoryBreakdownItem[];
  height: CardHeightUnit;
  width?: CardSize;
  density?: string;
  /** Optional explicit total override (defaults to sum of active item values) */
  total?: number;
  /** Center donut caption when not hovering a slice (e.g. "Total Assets") */
  centerLabel?: string;
  /** Center donut sub-caption when not hovering (defaults to `${n} categories`) */
  centerSublabel?: string;
  /** Optional formatter for donut center / legend values */
  formatValue?: (val: number) => string;
  /** Optional negative sign prefix for liabilities display in donut center */
  valuePrefix?: string;
  /** Optional minimum height threshold to promote to donut pie mode (defaults to CARD_DESIGN_RULES.categoryBreakdown.pieChartMinHeight) */
  minPieHeight?: CardHeightUnit;
  /** Optional minimum active item count to promote to donut pie mode (defaults to CARD_DESIGN_RULES.categoryBreakdown.pieChartMinCategories) */
  minPieCategories?: number;
  className?: string;
}

function defaultCompactCurrency(val: number): string {
  const safe = Number.isFinite(val) ? Math.abs(val) : 0;
  if (safe >= 1_000_000) return `$${(safe / 1_000_000).toFixed(2)}M`;
  if (safe >= 10_000) return `$${(safe / 1_000).toFixed(1)}k`;
  if (safe >= 1_000) return `$${(safe / 1_000).toFixed(1)}k`;
  return `$${Math.round(safe).toLocaleString('en-US')}`;
}

/**
 * Computes water-filling proportional column track percentages (summing to 100%)
 * so every category label aligns directly beneath the center of its respective
 * bar segment, while guaranteeing per-item minimum readable width so labels
 * like "Retirement 17%" do not clip unnecessarily when neighbors have room.
 */
function computeAlignedTrackPcts(rawPcts: number[], minTrackPcts: number[]): number[] {
  const n = rawPcts.length;
  if (n === 0) return [];
  if (n === 1) return [100];

  const rawMinSum = minTrackPcts.reduce((s, v) => s + Math.max(0, v), 0);
  const minScale = rawMinSum > 100 ? 100 / rawMinSum : 1;
  const effectiveMins = minTrackPcts.map((v) => Math.max(0, v) * minScale);

  const tracks = rawPcts.map((p) => Math.max(0, p));
  const fixed = new Array<boolean>(n).fill(false);

  for (let pass = 0; pass < n; pass++) {
    let lockedSum = 0;
    let freeSum = 0;
    let changed = false;

    for (let i = 0; i < n; i++) {
      if (fixed[i]) {
        lockedSum += tracks[i];
      } else {
        freeSum += tracks[i];
      }
    }

    const remaining = Math.max(0, 100 - lockedSum);
    for (let i = 0; i < n; i++) {
      if (!fixed[i]) {
        const scaled = freeSum > 0 ? (tracks[i] / freeSum) * remaining : remaining / Math.max(1, n - pass);
        if (scaled < effectiveMins[i]) {
          tracks[i] = effectiveMins[i];
          fixed[i] = true;
          changed = true;
        } else {
          tracks[i] = scaled;
        }
      }
    }
    if (!changed) break;
  }

  return tracks;
}

/**
 * Shared Dynamic Multi-Category Breakdown Visualization (`CARD_DESIGN_RULES.categoryBreakdown`):
 * - When `height > 2` (H3/H4) AND `activeItems.length > 1`: renders an interactive Spending-style
 *   donut pie chart with left hairline category list, hover slice pop-out, and dynamic center readout.
 * - When `height <= 2` (or `activeItems.length <= 1`): renders a crisp horizontal stacked bar with
 *   independently rounded segments (`getBarSegmentRadiusPx`), `3px` gaps, click-to-spotlight ghosting,
 *   and category titles & amounts aligned directly beneath each segment.
 */
export const CardCategoryBreakdown: React.FC<CardCategoryBreakdownProps> = ({
  items,
  height,
  width = 'medium',
  density,
  total: totalOverride,
  centerLabel = 'Total',
  centerSublabel,
  formatValue = defaultCompactCurrency,
  valuePrefix = '',
  minPieHeight,
  minPieCategories,
  className,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [spotlightId, setSpotlightId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  const normalizedDensity = normalizeDensity(density);
  const isCompact = normalizedDensity === 'compact';
  const isH2 = height === 2;
  const isH4 = height === 4;
  const isWide = width === 'large';

  const activeItems = useMemo(
    () => items.filter((item) => Number.isFinite(item.value) && item.value > 0),
    [items]
  );

  const computedTotal = useMemo(() => {
    if (totalOverride !== undefined && Number.isFinite(totalOverride) && totalOverride > 0) {
      return totalOverride;
    }
    return activeItems.reduce((sum, item) => sum + item.value, 0);
  }, [activeItems, totalOverride]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      setContainerWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (activeItems.length === 0 || computedTotal <= 0) {
    return null;
  }

  const usePieChart = shouldRenderCategoryPieChart(height, activeItems.length, minPieHeight, minPieCategories);
  const hoveredItem = hoveredId ? activeItems.find((item) => item.id === hoveredId) ?? null : null;

  // =========================================================================
  // MODE A: INTERACTIVE DONUT PIE CHART (Height > 2 & > 1 active category)
  // Matches the Spending by Category card layout, hover physics, & aesthetics
  // =========================================================================
  if (usePieChart) {
    const pieData = activeItems.map((item) => ({
      id: item.id,
      name: item.label,
      value: item.value,
      color: item.color,
      formattedValue: item.formattedValue ?? formatValue(item.value),
      compactValue: item.centerFormattedValue ?? formatValue(item.value),
      pct: (item.value / computedTotal) * 100,
    }));

    const isNarrowContainer = !isH2 && containerWidth > 0 && containerWidth < 360;
    const isH2Narrow = isH2 && containerWidth > 0 && containerWidth < 360;
    const isH2UltraNarrow = isH2 && containerWidth > 0 && containerWidth < 250;
    const maxLegendRows = isH2
      ? 4
      : isNarrowContainer
        ? (isH4 ? (isCompact ? 4 : 5) : (isCompact ? 3 : 4))
        : (isH4 ? (isCompact ? 6 : 7) : (isCompact ? 4 : 5));

    const renderPieSlice = (popPx: number) => (sectorProps: any) => {
      const sliceId = sectorProps?.payload?.id ?? sectorProps?.id;
      const isSliceActive = Boolean(hoveredId && sliceId === hoveredId);
      const isDimmed = Boolean(hoveredId && !isSliceActive);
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

    const centerDisplayValue = hoveredItem
      ? `${valuePrefix}${hoveredItem.centerFormattedValue ?? hoveredItem.formattedValue ?? formatValue(hoveredItem.value)}`
      : `${valuePrefix}${formatValue(computedTotal)}`;

    const centerDisplaySub = hoveredItem
      ? `${((hoveredItem.value / computedTotal) * 100).toFixed(1)}%`
      : (centerSublabel ?? `${activeItems.length} categories`);

    return (
      <div
        ref={containerRef}
        data-category-breakdown="pie"
        className={clsx(
          'w-full flex-1 min-h-0 min-w-0 flex overflow-hidden',
          isH2
            ? (isH2UltraNarrow
                ? 'flex-row items-center justify-between gap-1.5 py-0.5'
                : isH2Narrow
                  ? 'flex-row items-center justify-between gap-2 py-0.5'
                  : 'flex-row items-center justify-between gap-3 @card-wide:gap-4 py-0.5')
            : isNarrowContainer
              ? 'flex-col justify-between gap-1.5 py-0.5'
              : 'flex-row items-center justify-between gap-3 @card-wide:gap-4 py-1',
          className
        )}
      >
        {/* Category Legend List */}
        <div
          className={clsx(
            'min-w-0 overflow-hidden flex flex-col justify-center divide-y divide-[var(--pf-border)]',
            isH2
              ? 'flex-1 min-w-0 h-full min-h-0'
              : isNarrowContainer
                ? 'w-full order-2 shrink-0 border-t border-[var(--pf-border)] pt-1'
                : 'w-1/2 h-full min-h-0 pr-1'
          )}
        >
          {pieData.slice(0, maxLegendRows).map((entry) => {
            const isHovered = hoveredId === entry.id;
            return (
              <div
                key={entry.id}
                onMouseEnter={() => setHoveredId(entry.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => setHoveredId(isHovered ? null : entry.id)}
                className={clsx(
                  'flex items-center justify-between rounded-lg transition-colors cursor-pointer min-w-0',
                  isH2
                    ? (isH2UltraNarrow
                        ? 'py-0.5 px-1 text-[10.5px] leading-tight gap-1'
                        : isH2Narrow
                          ? 'py-0.5 px-1 text-[11px] leading-tight gap-1.5'
                          : isCompact
                            ? 'py-0.5 px-1.5 text-[11px] gap-1.5 @card-std:gap-2'
                            : 'py-1 px-1.5 text-xs gap-1.5 @card-std:gap-2')
                    : clsx(
                        'gap-1.5 @card-std:gap-2',
                        isNarrowContainer
                          ? (isCompact ? 'py-0.5 px-1 text-[11px]' : 'py-1 px-1.5 text-xs')
                          : isCompact
                            ? 'py-1.5 px-1.5 text-xs'
                            : 'py-2 px-2 text-xs'
                      ),
                  isHovered ? 'bg-[var(--pf-active-bg)]' : 'hover:bg-[var(--pf-surface-alt)]/60'
                )}
              >
                <div className={clsx('flex items-center min-w-0 flex-1', isH2Narrow ? 'gap-1.5' : 'gap-1.5 @card-std:gap-2')}>
                  <span
                    className={clsx(
                      'rounded-full shrink-0',
                      isH2UltraNarrow ? 'w-1.5 h-1.5' : (isH2Narrow || isNarrowContainer) ? 'w-2 h-2' : 'w-2.5 h-2.5'
                    )}
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="font-medium text-[var(--pf-ink)] leading-snug truncate">
                    {entry.name}
                  </span>
                </div>
                <div className={clsx('flex items-center shrink-0 tabular-nums', isH2Narrow ? 'gap-1' : 'gap-1.5 @card-wide:gap-2')}>
                  {!isH2UltraNarrow && (
                    <span className="font-semibold text-[var(--pf-ink)] whitespace-nowrap">
                      {isH2Narrow ? entry.compactValue : entry.formattedValue}
                    </span>
                  )}
                  <span
                    className={clsx(
                      'text-[var(--pf-ink-muted)] text-right shrink-0',
                      isH2Narrow ? 'text-[10.5px] w-8' : 'text-[11px] w-9 @card-wide:w-10'
                    )}
                  >
                    {entry.pct.toFixed(0)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Interactive Donut Pie Chart */}
        <div
          className={clsx(
            'relative flex items-center justify-center min-w-0 overflow-hidden',
            isH2
              ? (isH2UltraNarrow
                  ? 'w-[90px] h-[90px] shrink-0'
                  : isH2Narrow
                    ? (isCompact
                        ? 'w-[98px] h-[98px] shrink-0'
                        : normalizedDensity === 'spacious'
                          ? 'w-[128px] h-[128px] shrink-0'
                          : 'w-[116px] h-[116px] shrink-0')
                    : (isCompact
                        ? 'w-[112px] h-[112px] shrink-0'
                        : isWide
                          ? 'w-[132px] h-[132px] shrink-0'
                          : 'w-[124px] h-[124px] shrink-0'))
              : isNarrowContainer
                ? (isH4
                    ? (isCompact ? 'w-full flex-1 min-h-[104px] max-h-[144px] order-1' : 'w-full flex-1 min-h-[156px] max-h-[184px] order-1')
                    : (isCompact ? 'w-full flex-1 min-h-[84px] max-h-[116px] order-1' : 'w-full flex-1 min-h-[108px] max-h-[156px] order-1'))
                : (isH4 ? 'w-1/2 h-full min-h-[112px] shrink-0' : 'w-1/2 h-full min-h-[96px] shrink-0')
          )}
        >
          <div className="absolute inset-0">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <PieChart
                margin={
                  isH2
                    ? { top: 2, right: 2, bottom: 2, left: 2 }
                    : isNarrowContainer
                      ? { top: 4, right: 4, bottom: 4, left: 4 }
                      : { top: 6, right: 6, bottom: 6, left: 6 }
                }
              >
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={
                    isH2UltraNarrow ? '68%' : isH2 ? '70%' : isNarrowContainer ? '64%' : '58%'
                  }
                  outerRadius={
                    isH2 ? '90%' : isNarrowContainer ? '86%' : '78%'
                  }
                  paddingAngle={pieData.length > 1 ? 2.5 : 0}
                  dataKey="value"
                  nameKey="name"
                  stroke="none"
                  isAnimationActive={false}
                  shape={renderPieSlice(isH2 || isNarrowContainer ? 3 : 6)}
                  onMouseEnter={(data: any) => {
                    const id = data?.id ?? data?.payload?.id;
                    if (id != null) setHoveredId(String(id));
                  }}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={(data: any) => {
                    const id = data?.id ?? data?.payload?.id;
                    if (id != null) setHoveredId((prev) => (prev === String(id) ? null : String(id)));
                  }}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Center Donut Readout — strictly bounded inside the donut hole */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-center">
            <div
              className={clsx(
                'flex flex-col items-center justify-center min-w-0',
                isH2
                  ? (isH2UltraNarrow
                      ? 'max-w-[54px]'
                      : isH2Narrow
                        ? (isCompact ? 'max-w-[58px]' : 'max-w-[68px]')
                        : 'max-w-[78px]')
                  : isNarrowContainer
                    ? (isH4
                        ? (isCompact ? 'max-w-[70px]' : 'max-w-[92px]')
                        : (isCompact ? 'max-w-[56px]' : 'max-w-[76px]'))
                    : 'max-w-[46%] px-1'
              )}
            >
              {!isH2UltraNarrow && !(isH2Narrow && isCompact && !hoveredItem) && !(isNarrowContainer && isCompact && !isH4 && !hoveredItem) && (
                <span
                  className={clsx(
                    'pf-donut-center-label uppercase font-semibold leading-tight max-w-full truncate',
                    isH2
                      ? 'pf-donut-center-label-sm tracking-tight'
                      : isNarrowContainer
                        ? 'text-[8px] tracking-wide'
                        : isH4
                          ? 'text-[10px] tracking-wider'
                          : 'text-[9.5px] tracking-wider'
                  )}
                  style={{ color: hoveredItem ? hoveredItem.color : 'var(--pf-ink-muted)' }}
                >
                  {hoveredItem ? hoveredItem.label : centerLabel}
                </span>
              )}
              <span
                className={clsx(
                  'font-bold text-[var(--pf-ink)] tracking-tight tabular-nums leading-tight max-w-full truncate',
                  isH2 ? 'my-0' : 'my-0.5',
                  isH2
                    ? (isH2UltraNarrow
                        ? 'text-[11.5px]'
                        : isH2Narrow
                          ? (isCompact ? 'text-[12px]' : 'text-[13px]')
                          : (isWide ? 'text-[15px]' : 'text-[14px]'))
                    : isNarrowContainer
                      ? (isCompact && !isH4 ? 'text-xs' : 'text-sm')
                      : isH4
                        ? (isWide ? 'text-xl @card-wide:text-2xl' : 'text-base @card-wide:text-xl')
                        : (isWide ? 'text-lg @card-wide:text-xl' : 'text-sm @card-wide:text-lg')
                )}
              >
                {centerDisplayValue}
              </span>
              {!isH2UltraNarrow && (
                <span
                  className={clsx(
                    'pf-donut-center-sub text-[var(--pf-ink-muted)] tabular-nums leading-none max-w-full truncate',
                    isH2 ? 'pf-donut-center-sub-sm' : isNarrowContainer ? 'text-[9px]' : 'text-[10px]'
                  )}
                >
                  {centerDisplaySub}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODE B: PROPORTIONAL SEGMENTED BAR + SEGMENT-CENTERED LABELS (H2 or <=1 cat)
  // Shares proportional corner radii, 3px gaps, and click-to-spotlight ghosting
  // with Monthly Spending Trend via CARD_DESIGN_RULES.barGeometry.
  // =========================================================================
  const rawPcts = activeItems.map((item) => (item.value / computedTotal) * 100);
  const minPx = CARD_DESIGN_RULES.categoryBreakdown.minSingleRowLabelPx;
  const canFitSingleRow =
    activeItems.length <= 2 ||
    containerWidth === 0 ||
    containerWidth >= activeItems.length * minPx;

  const minTrackPcts = activeItems.map((item) => {
    // Estimate readable single-line label width (`Label 17%`) so longer names like
    // "Retirement 17%" stay untruncated while keeping segment centers aligned.
    const estimatedPx = Math.min(110, Math.max(58, (item.label.length + 5) * 6.4));
    if (containerWidth > 0) {
      return Math.min(100 / activeItems.length, (estimatedPx / containerWidth) * 100);
    }
    return Math.min(100 / activeItems.length, 16);
  });

  const alignedTracks =
    CARD_DESIGN_RULES.categoryBreakdown.alignLabelsToBarSegments && canFitSingleRow
      ? computeAlignedTrackPcts(rawPcts, minTrackPcts)
      : null;

  const { segmentGapPx } = CARD_DESIGN_RULES.barGeometry;
  const validSpotlightId =
    spotlightId && activeItems.some((item) => item.id === spotlightId) ? spotlightId : null;

  return (
    <div
      ref={containerRef}
      data-category-breakdown="bar"
      className={clsx('w-full shrink-0 flex flex-col min-w-0', isCompact ? 'space-y-2' : 'space-y-2.5', className)}
    >
      {/* Canonical Horizontal Segmented Bar (shared thickness, proportional radii, 3px gap, spotlight) */}
      <CardSegmentedBar
        items={activeItems.map((item, idx) => ({
          id: item.id,
          pct: rawPcts[idx],
          color: item.color,
          title: `${item.label}: ${item.formattedValue ?? formatValue(item.value)} (${rawPcts[idx].toFixed(1)}%) — click to spotlight`,
        }))}
        density={density}
        size="standard"
        containerWidthPx={containerWidth}
        hoveredId={hoveredId}
        spotlightId={validSpotlightId}
        onHoverChange={setHoveredId}
        onSelect={(id) => {
          setHoveredId(null);
          setSpotlightId((curr) => (curr === id ? null : id));
        }}
        ariaLabel={`${centerLabel} breakdown`}
      />

      {/* Category Labels Aligned Directly Beneath the Center of Each Bar Segment */}
      <div
        className={clsx(
          'grid w-full pt-0.5 tabular-nums',
          alignedTracks ? '' : 'grid-cols-2 gap-x-2.5 gap-y-1.5'
        )}
        style={
          alignedTracks
            ? {
                gridTemplateColumns: alignedTracks.map((w) => `minmax(0, ${w.toFixed(3)}fr)`).join(' '),
                columnGap: `${segmentGapPx}px`,
              }
            : undefined
        }
      >
        {activeItems.map((item, idx) => {
          const pct = rawPcts[idx];
          const isSpotlight = validSpotlightId === item.id;
          const isDimmed =
            (validSpotlightId !== null && !isSpotlight) ||
            (!validSpotlightId && Boolean(hoveredId && hoveredId !== item.id));
          return (
            <button
              key={item.id}
              type="button"
              data-metric-cell="true"
              aria-pressed={isSpotlight}
              onMouseEnter={() => {
                if (!validSpotlightId) setHoveredId(item.id);
              }}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => {
                setHoveredId(null);
                setSpotlightId((curr) => (curr === item.id ? null : item.id));
              }}
              style={{ opacity: isDimmed ? 0.42 : 1 }}
              className={clsx(
                'flex flex-col items-center justify-center text-center min-w-0 px-1 py-0.5 rounded-[6px] border transition-all duration-150 cursor-pointer',
                isSpotlight
                  ? 'bg-[var(--pf-surface-alt)] border-[var(--pf-border-strong)]'
                  : 'border-transparent hover:bg-[var(--pf-surface-alt)]/50'
              )}
            >
              <div className="flex items-center justify-center gap-1 min-h-[1.125rem] max-w-full">
                <span
                  className={clsx(
                    'text-[11px] font-medium truncate leading-tight',
                    isSpotlight ? 'text-[var(--pf-ink)]' : 'text-[var(--pf-ink-sec)]'
                  )}
                >
                  {item.label}
                </span>
                <span className="text-[10px] text-[var(--pf-ink-muted)] opacity-85 tabular-nums shrink-0 leading-tight">
                  {Math.round(pct)}%
                </span>
              </div>
              <span
                className={clsx(
                  'tabular-nums font-semibold text-xs sm:text-sm leading-tight truncate max-w-full mt-0.5',
                  item.valueClassName || 'text-[var(--pf-ink)]'
                )}
              >
                {item.formattedValue ?? formatValue(item.value)}
              </span>
              {item.subLabel && (
                <span className="text-[10px] text-[var(--pf-ink-muted)] leading-tight truncate max-w-full mt-0.5">
                  {item.subLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
