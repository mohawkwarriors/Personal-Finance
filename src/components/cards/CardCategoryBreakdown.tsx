import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Cell, Pie, PieChart, ResponsiveContainer, Sector } from 'recharts';
import {
  CARD_DESIGN_RULES,
  CardHeightUnit,
  getPieSliceCornerRadiusPx,
  shouldRenderCategoryPieChart,
} from '../../cardDesignRules';
import { CardSize, normalizeDensity } from '../../layoutConfig';
import { CardSegmentedBar, usePieSliceInteraction } from './CardPrimitives';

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
  /** Optional Band 2 hero element rendered cleanly beside enlarged H2 donuts on wide cards and stacked above pie/bar otherwise */
  heroSlot?: React.ReactNode;
  className?: string;
}

function defaultCompactCurrency(val: number): string {
  const safe = Number.isFinite(val) ? Math.abs(val) : 0;
  if (safe >= 1_000_000) return `$${(safe / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (safe >= 1_000) return `$${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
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
  heroSlot,
  className,
}) => {
  const [spotlightId, setSpotlightId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const setContainerNode = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node;
    setContainerEl(node);
  }, []);
  const {
    activeId: hoveredId,
    markTouch,
    handleEnter,
    handleLeave,
    handleClick,
    clearSelection,
  } = usePieSliceInteraction(containerRef);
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

  const reconciledIntPcts = useMemo(() => {
    if (activeItems.length === 0 || computedTotal <= 0) return [] as number[];
    const exact = activeItems.map((item) => (item.value / computedTotal) * 100);
    const sumExact = exact.reduce((s, v) => s + v, 0);
    // Only enforce 100% largest-remainder sum when items actually represent the full total (within 0.5%)
    if (Math.abs(sumExact - 100) > 0.5) {
      return exact.map((v) => Math.round(v));
    }
    const floors = exact.map((v) => Math.floor(v));
    let remainder = 100 - floors.reduce((s, v) => s + v, 0);
    const ranked = exact
      .map((v, idx) => ({ idx, frac: v - floors[idx] }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < ranked.length && remainder > 0; i++) {
      floors[ranked[i].idx] += 1;
      remainder -= 1;
    }
    return floors;
  }, [activeItems, computedTotal]);

  useEffect(() => {
    if (!containerEl || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const next = Math.round(containerEl.getBoundingClientRect().width);
      if (next > 0) {
        setContainerWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(containerEl);
    return () => ro.disconnect();
  }, [containerEl]);

  if (activeItems.length === 0 || computedTotal <= 0) {
    return null;
  }

  const usePieChart = shouldRenderCategoryPieChart(height, activeItems.length, minPieHeight, minPieCategories);
  const hoveredItem = hoveredId ? activeItems.find((item) => item.id === hoveredId) ?? null : null;

  // =========================================================================
  // MODE A: INTERACTIVE DONUT PIE CHART (Height > 2 or opted-in H2 & active)
  // Matches the Spending by Category card layout, hover physics, & aesthetics
  // =========================================================================
  if (usePieChart) {
    const pieData = activeItems.map((item, idx) => ({
      id: item.id,
      name: item.label,
      value: item.value,
      color: item.color,
      formattedValue: item.formattedValue ?? formatValue(item.value),
      compactValue: item.centerFormattedValue ?? formatValue(item.value),
      pct: (item.value / computedTotal) * 100,
      displayPct: reconciledIntPcts[idx] ?? Math.round((item.value / computedTotal) * 100),
    }));

    const effectiveWidth =
      containerWidth > 0 ? containerWidth : width === 'small' ? 320 : width === 'large' ? 960 : 500;
    const isNarrowContainer = !isH2 && effectiveWidth < 360;
    const isH2Narrow = isH2 && effectiveWidth < 360;
    const isH2UltraNarrow = isH2 && effectiveWidth < 250;
    const useHeroBesideDonut = Boolean(heroSlot) && isH2 && effectiveWidth >= 420;
    const isWideHorizontal = !isNarrowContainer && !isH2Narrow;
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

    const legendListContent = isWideHorizontal ? (
      <div
        className={clsx(
          'grid grid-cols-[minmax(0,max-content)_auto] w-fit max-w-full',
          CARD_DESIGN_RULES.categoryBreakdown.legendColumnGapClass
        )}
      >
        {pieData.slice(0, maxLegendRows).map((entry) => {
          const isHovered = hoveredId === entry.id;
          return (
            <div
              key={entry.id}
              role="button"
              tabIndex={0}
              aria-pressed={isHovered}
              onMouseEnter={() => handleEnter(entry.id)}
              onMouseLeave={handleLeave}
              onClick={() => handleClick(entry.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleClick(entry.id);
                }
              }}
              className={clsx(
                'col-span-2 grid grid-cols-subgrid items-center rounded-lg transition-colors cursor-pointer min-w-0 border-b border-[var(--pf-border)] last:border-b-0',
                isH2
                  ? (isCompact ? 'py-0.5 px-1.5 text-[11px]' : 'py-1 px-1.5 text-xs')
                  : (isCompact ? 'py-1 px-1.5 text-xs' : 'py-1.5 px-2 text-xs'),
                isHovered ? 'bg-[var(--pf-active-bg)]' : 'hover:bg-[var(--pf-surface-alt)]/60'
              )}
            >
              <div className="flex items-center gap-1.5 @card-std:gap-2 min-w-0">
                <span
                  className="rounded-full shrink-0 w-2.5 h-2.5"
                  style={{ backgroundColor: entry.color }}
                />
                <span className="font-medium text-[var(--pf-ink)] leading-snug truncate">
                  {entry.name}
                </span>
              </div>
              <div className="flex items-center justify-end gap-2 shrink-0 tabular-nums">
                <span className="font-semibold text-[var(--pf-ink)] whitespace-nowrap">
                  {entry.formattedValue}
                </span>
                <span className="text-[11px] text-[var(--pf-ink-muted)] w-8 text-right shrink-0">
                  {entry.displayPct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    ) : (
      <div
        className={clsx(
          'min-w-0 overflow-hidden flex flex-col justify-center divide-y divide-[var(--pf-border)]',
          isH2
            ? 'flex-1 min-w-0 h-full min-h-0'
            : 'w-full order-2 shrink-0 border-t border-[var(--pf-border)] pt-1'
        )}
      >
        {pieData.slice(0, maxLegendRows).map((entry) => {
          const isHovered = hoveredId === entry.id;
          return (
            <div
              key={entry.id}
              role="button"
              tabIndex={0}
              aria-pressed={isHovered}
              onMouseEnter={() => handleEnter(entry.id)}
              onMouseLeave={handleLeave}
              onClick={() => handleClick(entry.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleClick(entry.id);
                }
              }}
              className={clsx(
                'flex items-center justify-between rounded-lg transition-colors cursor-pointer min-w-0',
                isH2
                  ? (isH2UltraNarrow
                      ? 'py-0.5 px-1 text-[10.5px] leading-tight gap-1'
                      : 'py-0.5 px-1 text-[11px] leading-tight gap-2.5')
                  : clsx(
                      'gap-2.5 @card-std:gap-3',
                      isCompact ? 'py-0.5 px-1 text-[11px]' : 'py-1 px-1.5 text-xs'
                    ),
                isHovered ? 'bg-[var(--pf-active-bg)]' : 'hover:bg-[var(--pf-surface-alt)]/60'
              )}
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <span
                  className={clsx(
                    'rounded-full shrink-0',
                    isH2UltraNarrow ? 'w-1.5 h-1.5' : 'w-2 h-2'
                  )}
                  style={{ backgroundColor: entry.color }}
                />
                <span className="font-medium text-[var(--pf-ink)] leading-snug truncate">
                  {entry.name}
                </span>
              </div>
              <div className={clsx('flex items-center shrink-0 tabular-nums', isH2Narrow ? 'gap-1' : 'gap-1.5')}>
                {!isH2UltraNarrow && (
                  <span className="font-semibold text-[var(--pf-ink)] whitespace-nowrap">
                    {isH2Narrow ? entry.compactValue : entry.formattedValue}
                  </span>
                )}
                <span
                  className={clsx(
                    'text-[var(--pf-ink-muted)] text-right shrink-0',
                    isH2Narrow ? 'text-[10.5px] w-8' : 'text-[11px] w-8'
                  )}
                >
                  {entry.displayPct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );

    const donutContainerClass = useHeroBesideDonut
      ? (isCompact
          ? 'w-[136px] h-[136px] shrink-0'
          : normalizedDensity === 'spacious'
            ? 'w-[184px] h-[184px] shrink-0'
            : 'w-[154px] h-[154px] shrink-0')
      : isH2
        ? (isH2UltraNarrow
            ? 'w-[92px] h-[92px] shrink-0'
            : isH2Narrow
              ? (isCompact
                  ? 'w-[100px] h-[100px] shrink-0'
                  : normalizedDensity === 'spacious'
                    ? 'w-[132px] h-[132px] shrink-0'
                    : 'w-[116px] h-[116px] shrink-0')
              : (isCompact
                  ? 'w-[116px] h-[116px] shrink-0'
                  : normalizedDensity === 'spacious'
                    ? 'w-[164px] h-[164px] shrink-0'
                    : 'w-[134px] h-[134px] shrink-0'))
        : isNarrowContainer
          ? (isH4
              ? (isCompact ? 'w-full flex-1 min-h-[116px] max-h-[156px] order-1' : 'w-full flex-1 min-h-[164px] max-h-[208px] order-1')
              : (isCompact ? 'w-full flex-1 min-h-[94px] max-h-[126px] order-1' : 'w-full flex-1 min-h-[122px] max-h-[172px] order-1'))
          : (isH4 ? 'w-full h-full min-h-[156px] shrink-0' : 'w-full h-full min-h-[132px] shrink-0');

    const donutContent = (
      <div
        className={clsx(
          'relative flex items-center justify-center min-w-0 overflow-hidden',
          donutContainerClass
        )}
      >
        <div className="absolute inset-0">
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <PieChart
              accessibilityLayer={false}
              margin={
                isH2
                  ? { top: 2, right: 2, bottom: 2, left: 2 }
                  : isNarrowContainer
                    ? { top: 3, right: 3, bottom: 3, left: 3 }
                    : { top: 4, right: 4, bottom: 4, left: 4 }
              }
            >
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={
                  useHeroBesideDonut
                    ? '66%'
                    : isH2UltraNarrow
                      ? '68%'
                      : isH2Narrow
                        ? '71%'
                        : isH2
                          ? '67%'
                          : isNarrowContainer
                            ? '65%'
                            : '63%'
                }
                outerRadius={
                  isH2
                    ? (isH2UltraNarrow ? '92%' : '94%')
                    : isNarrowContainer
                      ? '92%'
                      : '88%'
                }
                paddingAngle={pieData.length > 1 ? 2.5 : 0}
                dataKey="value"
                nameKey="name"
                stroke="none"
                rootTabIndex={-1}
                isAnimationActive={false}
                shape={renderPieSlice(isH2 || isNarrowContainer ? 3 : 6)}
                onMouseEnter={(data: any) => {
                  const id = data?.id ?? data?.payload?.id;
                  if (id != null) handleEnter(String(id));
                }}
                onMouseLeave={handleLeave}
                onClick={(data: any) => {
                  const id = data?.id ?? data?.payload?.id;
                  if (id != null) handleClick(String(id));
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
              useHeroBesideDonut
                ? (isCompact ? 'max-w-[78px]' : 'max-w-[92px]')
                : isH2
                  ? (isH2UltraNarrow
                      ? 'max-w-[54px]'
                      : isH2Narrow
                        ? (isCompact ? 'max-w-[60px]' : 'max-w-[69px]')
                        : 'max-w-[82px]')
                  : isNarrowContainer
                    ? (isH4
                        ? (isCompact ? 'max-w-[74px]' : 'max-w-[98px]')
                        : (isCompact ? 'max-w-[60px]' : 'max-w-[84px]'))
                    : 'max-w-[48%] px-1'
            )}
          >
            {!isH2UltraNarrow && !(isH2Narrow && isCompact && !hoveredItem) && !(isNarrowContainer && isCompact && !isH4 && !hoveredItem) && (
              <span
                className={clsx(
                  'pf-donut-center-label uppercase font-semibold leading-tight max-w-full truncate',
                  useHeroBesideDonut
                    ? 'tracking-wider'
                    : isH2
                      ? (isH2Narrow ? 'pf-donut-center-label-sm tracking-tight' : 'tracking-wider')
                      : isNarrowContainer
                        ? 'text-[8px] tracking-wide'
                        : isH4
                          ? 'text-[10px] tracking-wider'
                          : 'text-[9.5px] tracking-wider'
                )}
                style={{ color: hoveredItem ? hoveredItem.color : 'var(--pf-ink-muted)' }}
              >
                {hoveredItem
                  ? hoveredItem.label
                  : (isH2 || isNarrowContainer) && centerLabel.length > 10 && /gross assets/i.test(centerLabel)
                    ? 'Assets'
                    : (isH2 || isNarrowContainer) && centerLabel.length > 10 && /total /i.test(centerLabel)
                      ? centerLabel.replace(/^total\s+/i, '')
                      : centerLabel}
              </span>
            )}
            <span
              className={clsx(
                'font-bold text-[var(--pf-ink)] tracking-tight tabular-nums leading-tight max-w-full truncate',
                isH2 && !useHeroBesideDonut ? 'my-0' : 'my-0.5',
                useHeroBesideDonut
                  ? (isCompact ? 'pf-donut-center-value-sm text-[14px]' : 'pf-donut-center-value-md text-[15px]')
                  : isH2
                    ? (isH2UltraNarrow
                        ? 'pf-donut-center-value-xs text-[11.5px]'
                        : isH2Narrow
                          ? (isCompact ? 'pf-donut-center-value-xs text-[12px]' : 'pf-donut-center-value-sm text-[13px]')
                          : (isWide ? 'pf-donut-center-value-md text-[15px]' : 'pf-donut-center-value-sm text-[14px]'))
                    : isNarrowContainer
                      ? (isCompact && !isH4 ? 'pf-donut-center-value-xs text-xs' : 'pf-donut-center-value-sm text-sm')
                      : isH4
                        ? (isWide ? 'text-xl @card-wide:text-2xl' : 'pf-donut-center-value-md @card-wide:text-xl')
                        : (isWide ? 'text-lg @card-wide:text-xl' : 'pf-donut-center-value-sm @card-wide:text-lg')
              )}
            >
              {centerDisplayValue}
            </span>
            {!isH2UltraNarrow && (
              <span
                className={clsx(
                  'pf-donut-center-sub text-[var(--pf-ink-muted)] tabular-nums leading-none max-w-full truncate',
                  isH2 && isH2Narrow ? 'pf-donut-center-sub-sm' : isNarrowContainer ? 'pf-donut-center-sub-sm' : 'text-[10px]'
                )}
              >
                {centerDisplaySub}
              </span>
            )}
          </div>
        </div>
      </div>
    );

    if (useHeroBesideDonut) {
      return (
        <div
          ref={setContainerNode}
          onTouchStartCapture={markTouch}
          data-category-breakdown="pie"
          className="w-full flex-1 min-h-0 min-w-0 flex flex-row items-center justify-start gap-3 @card-wide:gap-6 overflow-hidden py-0.5"
        >
          <div className="flex flex-col justify-between h-full min-h-0 min-w-0 max-w-[62%] @card-wide:max-w-[58%]">
            <div className="shrink-0">{heroSlot}</div>
            <div className="my-auto pt-1 min-w-0 max-w-full">{legendListContent}</div>
          </div>
          <div className="flex-1 min-w-[140px] max-w-[260px] h-full min-h-0 flex items-center justify-center">
            {donutContent}
          </div>
        </div>
      );
    }

    const legendSlot = isWideHorizontal ? (
      <div className="min-w-0 max-w-[62%] @card-wide:max-w-[58%] h-full min-h-0 flex flex-col justify-center">
        {legendListContent}
      </div>
    ) : (
      legendListContent
    );

    const donutSlot = isWideHorizontal ? (
      <div
        className={clsx(
          'flex-1 h-full min-h-0 flex items-center justify-center',
          isH2 ? 'min-w-[120px] max-w-[240px]' : 'min-w-[140px] max-w-[280px]'
        )}
      >
        {donutContent}
      </div>
    ) : (
      donutContent
    );

    if (heroSlot) {
      return (
        <div
          ref={setContainerNode}
          onTouchStartCapture={markTouch}
          className="w-full flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
        >
          <div className="shrink-0">{heroSlot}</div>
          <div
            data-category-breakdown="pie"
            className={clsx(
              'w-full flex-1 min-h-0 min-w-0 flex overflow-hidden',
              isH2
                ? (isH2UltraNarrow
                    ? 'flex-row items-center justify-between gap-1.5 py-0.5'
                    : isH2Narrow
                      ? 'flex-row items-center justify-between gap-2 py-0.5'
                      : 'flex-row items-center justify-start gap-5 @card-wide:gap-7 py-0.5')
                : isNarrowContainer
                  ? 'flex-col justify-between gap-1.5 py-0.5'
                  : 'flex-row items-center justify-start gap-5 @card-wide:gap-7 py-1',
              className
            )}
          >
            {legendSlot}
            {donutSlot}
          </div>
        </div>
      );
    }

    return (
      <div
        ref={setContainerNode}
        onTouchStartCapture={markTouch}
        data-category-breakdown="pie"
        className={clsx(
          'w-full flex-1 min-h-0 min-w-0 flex overflow-hidden',
          isH2
            ? (isH2UltraNarrow
                ? 'flex-row items-center justify-between gap-1.5 py-0.5'
                : isH2Narrow
                  ? 'flex-row items-center justify-between gap-2 py-0.5'
                  : 'flex-row items-center justify-start gap-5 @card-wide:gap-7 py-0.5')
            : isNarrowContainer
              ? 'flex-col justify-between gap-1.5 py-0.5'
              : 'flex-row items-center justify-start gap-5 @card-wide:gap-7 py-1',
          className
        )}
      >
        {legendSlot}
        {donutSlot}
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

  const barBody = (
    <div
      ref={heroSlot ? undefined : setContainerNode}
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
        onHoverChange={(id) => (id ? handleEnter(id) : handleLeave())}
        onSelect={(id) => {
          clearSelection();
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
                if (!validSpotlightId) handleEnter(item.id);
              }}
              onMouseLeave={handleLeave}
              onClick={() => {
                clearSelection();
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
                  {reconciledIntPcts[idx] ?? Math.round(pct)}%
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

  if (heroSlot) {
    return (
      <div ref={setContainerNode} className="w-full flex-1 min-h-0 min-w-0 flex flex-col justify-between">
        <div className="shrink-0">{heroSlot}</div>
        {barBody}
      </div>
    );
  }

  return barBody;
};
