import React, { useCallback, useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  CARD_DESIGN_RULES,
  STANDARD_TREND_TIMEFRAME_OPTIONS,
  getCardHeaderTitleClass,
  shouldRenderCategoryPieChart,
  type DynamicTrendTimeframe,
  getDynamicTrendTimeframeOptions,
} from '../../cardDesignRules';
import {
  clampTimeframeToProfile,
  computeBalanceHistoryProfile,
} from '../../lib/historyWindowUtils';
import {
  CardHeight,
  CardSize,
  getCardPadding,
  getKpiAmountOffsetClass,
  getKpiHeroSizeClass,
  normalizeDensity,
} from '../../layoutConfig';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { SegmentedPillControl } from '../SegmentedPillControl';
import { CardIconBadge, CardSegmentedBar, ChartPeriodDelta } from '../cards/CardPrimitives';
import { CardCategoryBreakdown, CategoryBreakdownItem } from '../cards/CardCategoryBreakdown';
import {
  AccountSnapshotPoint,
  buildRealBalanceSparklineSeries,
  useStableGradientId,
} from '../../lib/chartPlottingUtils';
import { useChartReplayWave } from '../../lib/motionConfig';
import {
  ChartColorPicker,
  accentTokenToGraphColorId,
  useChartColor,
} from '../../lib/chartColorUtils';

export interface TelemetrySplitBucket {
  label: string;
  amount: number;
  /** Semantic theme CSS token (e.g. 'var(--pf-pos)', 'var(--pf-accent)', 'var(--pf-neg)') */
  colorToken: string;
  /** Optional formatted string override (e.g. '-$4.3k' for liabilities) */
  displayValue?: string;
}

export interface TelemetryLedgerRow {
  id: string;
  name: string;
  sharePct?: number;
  amount: number;
  /** Semantic theme CSS token (e.g. 'var(--pf-pos)', 'var(--pf-accent)', 'var(--pf-ochre)') */
  dotColor?: string;
}

export interface WealthStatTelemetryCardProps {
  cardId: string;
  title: string;
  icon: React.ReactNode;
  value: number;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  isEditMode?: boolean;
  /** Real aggregated daily snapshots for the card's accounts */
  snapshots?: AccountSnapshotPoint[];
  /** Filtered real bank ledger transactions (used when reconstructFromTransactions is true) */
  transactions?: any[];
  /** Enable exact backward balance reconstruction from real transactions (cash & credit cards only) */
  reconstructFromTransactions?: boolean;
  /** Enable dynamic progressive 3M->6M->9M->12M lookback window (applied to Cash sparkline only) */
  enableDynamicLookback?: boolean;
  /** Optional constant equity offset added to bank snapshots (e.g. rental real estate equity) */
  baselineOffset?: number;
  /** Two-bucket Option A hairline split bar + footer legend */
  splitPair: [TelemetrySplitBucket, TelemetrySplitBucket];
  /** Top accounts or breakdown rows shown at H3 and H4 */
  ledgerRows: TelemetryLedgerRow[];
  /** Semantic theme CSS token for the positive sparkline stroke (defaults to 'var(--pf-pos)') */
  accentColorToken?: string;
  /** Unit noun displayed in donut center sub-caption (e.g. 'accounts' | 'buckets') */
  breakdownUnitLabel?: string;
  /** Optional short label inside the donut ring when card title would clip (defaults to title) */
  pieCenterLabel?: string;
}

const NORDIC_SLICE_PALETTE_BLUE = ['#5C9CE6', '#64B88E', '#9B82C9', '#D9A760', '#4FA8A6', '#E07A70', '#7C85C9', '#C88B6E'] as const;
const NORDIC_SLICE_PALETTE_SAGE = ['#64B88E', '#5C9CE6', '#9B82C9', '#D9A760', '#4FA8A6', '#E07A70', '#7C85C9', '#C88B6E'] as const;

type SparkTimeframe = DynamicTrendTimeframe;

const SPARK_TF_OPTIONS = STANDARD_TREND_TIMEFRAME_OPTIONS;

function formatCompactMoney(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(2)}k`;
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

/**
 * Fritsch-Carlson monotone cubic spline so the SVG curve faithfully passes through
 * every real data point without overshooting peaks or dipping below real minimums.
 */
function buildMonotonePath(points: { x: number; y: number }[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)} L${points[1].x.toFixed(1)},${points[1].y.toFixed(1)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dxi = points[i + 1].x - points[i].x || 1;
    const dyi = points[i + 1].y - points[i].y;
    dx.push(dxi);
    dy.push(dyi);
    slopes.push(dyi / dxi);
  }

  const m: number[] = new Array(n).fill(0);
  m[0] = slopes[0];
  m[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / slopes[i];
      const b = m[i + 1] / slopes[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        m[i] = t * a * slopes[i];
        m[i + 1] = t * b * slopes[i];
      }
    }
  }

  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const step = dx[i] / 3;
    const cp1x = points[i].x + step;
    const cp1y = points[i].y + m[i] * step;
    const cp2x = points[i + 1].x - step;
    const cp2y = points[i + 1].y - m[i + 1] * step;
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${points[i + 1].x.toFixed(1)},${points[i + 1].y.toFixed(1)}`;
  }
  return d;
}

export const WealthStatTelemetryCard: React.FC<WealthStatTelemetryCardProps> = React.memo(
  function WealthStatTelemetryCard({
    cardId,
    title,
    icon,
    value,
    cardHeight,
    cardWidth,
    layoutDensity,
    isEditMode = false,
    snapshots,
    transactions,
    reconstructFromTransactions = false,
    enableDynamicLookback = false,
    baselineOffset = 0,
    splitPair,
    ledgerRows,
    accentColorToken = 'var(--pf-pos)',
    breakdownUnitLabel = 'accounts',
    pieCenterLabel,
  }) {
    const defaultColorId = accentTokenToGraphColorId(accentColorToken);
    const { cssColor: customCssColor, isCustomized: isCustomChartColor } = useChartColor(
      cardId,
      defaultColorId
    );
    const useDynamicWindow = enableDynamicLookback && reconstructFromTransactions;
    const [tf, setTf] = useState<SparkTimeframe>(() => (useDynamicWindow ? '1Y' : 'YTD'));
    const [hoverIdx, setHoverIdx] = useState<number | null>(null);
    const density = normalizeDensity(layoutDensity);
    const isCompact = density === 'compact';
    const padding = getCardPadding(cardHeight, layoutDensity);
    const amountOffset = getKpiAmountOffsetClass(layoutDensity);
    const heroSizeClass = getKpiHeroSizeClass(cardHeight, { tier: 'summary' });
    const isH1 = cardHeight === 1;
    const isH2 = cardHeight === 2;
    const isH3 = cardHeight === 3;
    const isH4 = cardHeight === 4;
    const isSmall = cardWidth === 'small';
    const gradId = useStableGradientId(`wealthStatSpark_${cardId}`);

    const historyProfile = useMemo(
      () =>
        useDynamicWindow
          ? computeBalanceHistoryProfile({
              transactions,
              snapshots,
              reconstructFromTransactions: true,
              isLiveMode: true,
            })
          : null,
      [useDynamicWindow, transactions, snapshots]
    );

    const tfOptions = useMemo(
      () => (historyProfile ? getDynamicTrendTimeframeOptions(historyProfile) : SPARK_TF_OPTIONS),
      [historyProfile]
    );

    const effectiveTf: SparkTimeframe = historyProfile
      ? clampTimeframeToProfile(tf, historyProfile, { allowYtd: false })
      : (tf === '9M' ? '1Y' : tf);

    const chartReplayWave = useChartReplayWave(effectiveTf);

    const { pieBreakdownItems, pieTotal, pieCount } = useMemo(() => {
      const positiveRows = ledgerRows.filter(
        (row) => Number.isFinite(Number(row.amount)) && Number(row.amount) > 0
      );
      const basePalette =
        accentColorToken === 'var(--pf-accent)' ? NORDIC_SLICE_PALETTE_BLUE : NORDIC_SLICE_PALETTE_SAGE;
      const palette = isCustomChartColor
        ? [customCssColor, ...basePalette.filter((c) => c.toLowerCase() !== customCssColor.toLowerCase())]
        : basePalette;
      const fmtFull = (amt: number) =>
        `$${Math.abs(amt).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

      const capped = positiveRows.length > 5 ? positiveRows.slice(0, 4) : positiveRows;
      const items: CategoryBreakdownItem[] = capped.map((row, idx) => ({
        id: row.id,
        label: row.name,
        value: Number(row.amount),
        color: palette[idx % palette.length],
        formattedValue: fmtFull(Number(row.amount)),
        centerFormattedValue: formatCompactMoney(Number(row.amount)),
      }));

      if (positiveRows.length > 5) {
        const otherSum = positiveRows.slice(4).reduce((s, r) => s + Number(r.amount), 0);
        if (otherSum > 0) {
          items.push({
            id: `${cardId}_other`,
            label: 'Other',
            value: otherSum,
            color: 'var(--pf-bar-other)',
            formattedValue: fmtFull(otherSum),
            centerFormattedValue: formatCompactMoney(otherSum),
          });
        }
      }

      const totalAmt = positiveRows.reduce((s, r) => s + Number(r.amount), 0);
      return {
        pieBreakdownItems: items,
        pieTotal: totalAmt,
        pieCount: positiveRows.length,
      };
    }, [accentColorToken, cardId, customCssColor, isCustomChartColor, ledgerRows]);

    const wealthPieMinHeight = CARD_DESIGN_RULES.categoryBreakdown.wealthTelemetryPieMinHeight;
    const usePieMode =
      Boolean(CARD_DESIGN_RULES.categoryBreakdown.promoteWealthTelemetryToPieAtMinHeight) &&
      shouldRenderCategoryPieChart(cardHeight, pieBreakdownItems.length, wealthPieMinHeight);

    // Build strictly real, zero-fabrication historical curve from snapshots + transactions
    const {
      linePath,
      areaPath,
      coords,
      rawPoints,
      lastPoint,
      deltaVal,
      deltaPct,
      hasTrend,
      isRealData,
      spanLabel,
    } = useMemo(() => {
      const realSeries = buildRealBalanceSparklineSeries({
        currentBalance: value,
        timeframe: effectiveTf,
        snapshots,
        transactions,
        reconstructFromTransactions,
        baselineOffset,
      });

      const pts = realSeries.points;
      const W = 420;
      const H = 56;
      const padTop = 7;
      const padBottom = 7;

      if (!realSeries.isRealData || pts.length < 2) {
        const midY = H * 0.55;
        const flatCoords = [
          { x: 0, y: midY },
          { x: W, y: midY },
        ];
        const flatLine = `M0,${midY.toFixed(1)} L${W},${midY.toFixed(1)}`;
        return {
          linePath: flatLine,
          areaPath: `${flatLine} L${W},${H} L0,${H} Z`,
          coords: flatCoords,
          rawPoints: pts,
          lastPoint: { x: W, y: midY },
          deltaVal: 0,
          deltaPct: 0,
          hasTrend: false,
          isRealData: false,
          spanLabel: realSeries.spanLabel,
        };
      }

      const firstVal = pts[0].value;
      const lastVal = pts[pts.length - 1].value;
      const diff = lastVal - firstVal;
      const pct = Math.abs(firstVal) > 0.01 ? (diff / Math.abs(firstVal)) * 100 : 0;
      const hasRealMovement = Math.abs(diff) >= 0.5;

      let minVal = Infinity;
      let maxVal = -Infinity;
      for (const p of pts) {
        if (p.value < minVal) minVal = p.value;
        if (p.value > maxVal) maxVal = p.value;
      }
      const span = maxVal - minVal;

      const mappedCoords = pts.map((p, idx) => {
        const x = (idx / (pts.length - 1)) * W;
        const norm = span > 0.01 ? (p.value - minVal) / span : 0.5;
        const y = H - padBottom - norm * (H - padTop - padBottom);
        return { x, y };
      });

      const line = buildMonotonePath(mappedCoords);
      const area = `${line} L${W},${H} L0,${H} Z`;
      const lastPt = mappedCoords[mappedCoords.length - 1] || { x: W, y: H / 2 };

      return {
        linePath: line,
        areaPath: area,
        coords: mappedCoords,
        rawPoints: pts,
        lastPoint: lastPt,
        deltaVal: diff,
        deltaPct: pct,
        hasTrend: hasRealMovement,
        isRealData: true,
        spanLabel: realSeries.spanLabel,
      };
    }, [baselineOffset, effectiveTf, reconstructFromTransactions, snapshots, transactions, value]);

    const updateSparkIndexFromClientX = useCallback(
      (clientX: number, el: HTMLElement) => {
        if (!isRealData || rawPoints.length < 2) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const idx = Math.round(ratio * (rawPoints.length - 1));
        setHoverIdx(idx);
      },
      [isRealData, rawPoints.length]
    );

    const handleSparkPointer = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        updateSparkIndexFromClientX(e.clientX, e.currentTarget);
      },
      [updateSparkIndexFromClientX]
    );

    const handleSparkLeave = useCallback(() => {
      setHoverIdx(null);
    }, []);

    // Height 1: Tier 1 Summary KPI tile (consistent 30px mobile / 32px desktop across H1–H4)
    if (isH1) {
      return (
        <div key={cardId} className={clsx('w-full h-full flex flex-col select-text', padding)}>
          <div className="h-5 sm:h-6 flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <CardIconBadge height={cardHeight}>
              {icon}
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              {title}
            </h2>
          </div>

          <div className="flex-1 flex items-center min-w-0 pt-1">
            <CurrencyDisplay
              value={value}
              animate
              className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)] leading-none')}
            />
          </div>
        </div>
      );
    }

    const strokeToken = isCustomChartColor
      ? customCssColor
      : (hasTrend && deltaVal < 0 ? 'var(--pf-neg)' : accentColorToken);
    const maxLedgerRows = isH4 ? (isCompact ? 4 : 5) : isH3 ? (isCompact ? 2 : 3) : 0;
    const visibleRows = maxLedgerRows > 0 ? ledgerRows.slice(0, maxLedgerRows) : [];
    const showTightH2 = isH2 && density !== 'spacious';

    const hoveredPoint =
      hoverIdx !== null && isRealData && rawPoints[hoverIdx] ? rawPoints[hoverIdx] : null;
    const hoveredCoord =
      hoverIdx !== null && isRealData && coords[hoverIdx] ? coords[hoverIdx] : null;
    const activePinCoord = hoveredCoord ?? lastPoint;
    const activePinLeftPct = Math.max(0, Math.min(100, (activePinCoord.x / 420) * 100));
    const activePinTopPct = Math.max(0, Math.min(100, (activePinCoord.y / 56) * 100));

    // Exact deterministic proportions for Option A hairline split bar
    const [leftBucket, rightBucket] = splitPair;
    const absLeft = Math.max(0, Math.abs(Number(leftBucket.amount) || 0));
    const absRight = Math.max(0, Math.abs(Number(rightBucket.amount) || 0));
    const splitSum = absLeft + absRight;
    const exactLeftPct = splitSum > 0 ? (absLeft / splitSum) * 100 : 100;
    const exactRightPct = splitSum > 0 ? (absRight / splitSum) * 100 : 0;
    const displayLeftPct = splitSum > 0 ? Math.round(exactLeftPct) : 0;
    const displayRightPct = splitSum > 0 ? 100 - displayLeftPct : 0;

    return (
      <div
        key={cardId}
        className={clsx(
          'w-full h-full flex flex-col justify-between select-text min-w-0',
          usePieMode && 'overflow-hidden',
          padding
        )}
      >
        {/* Band 1 & Band 2: Canonical Top-Left Header + Hero & Real Period Gain / Hover Readout */}
        <div className="shrink-0 min-w-0">
          <div className={clsx('flex items-center justify-between gap-2 min-w-0', usePieMode ? 'min-h-6' : 'min-h-8 sm:min-h-7')}>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <CardIconBadge height={cardHeight}>
                {icon}
              </CardIconBadge>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {title}
              </h2>
              {isEditMode && (
                <ChartColorPicker
                  cardId={cardId}
                  defaultColorId={defaultColorId}
                  label={title}
                  compact
                />
              )}
            </div>

            {/* Uniform Option D Timeframe Slider matched to sparkline stroke color (sparkline mode only) */}
            {!usePieMode && (
              <div className={clsx('shrink-0', isSmall ? 'hidden @card-std:inline-flex' : 'inline-flex')}>
                <SegmentedPillControl
                  options={tfOptions}
                  value={effectiveTf}
                  onChange={(opt) => {
                    setTf(opt);
                    setHoverIdx(null);
                  }}
                  accentColor={strokeToken}
                  ariaLabel={`${title} timeframe`}
                />
              </div>
            )}
          </div>

          <div
            data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
            className={clsx(amountOffset, 'flex items-baseline justify-start flex-wrap min-w-0', CARD_DESIGN_RULES.areaChart.deltaGapClass)}
          >
            <CurrencyDisplay
              value={value}
              animate
              className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
            />
            {hoveredPoint ? (
              <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium tabular-nums shrink-0 whitespace-nowrap leading-none text-[var(--pf-ink-sec)]">
                <span>{hoveredPoint.label}</span>
                <span className="text-[var(--pf-ink-muted)]">·</span>
                <span className="font-semibold text-[var(--pf-ink)]">
                  ${hoveredPoint.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </span>
            ) : hasTrend ? (
              <ChartPeriodDelta
                isPositive={deltaVal >= 0}
                amountLabel={`${deltaVal >= 0 ? '+' : ''}${formatCompactMoney(deltaVal)}`}
                detail={` (${deltaVal >= 0 ? '+' : ''}${deltaPct.toFixed(1)}% ${spanLabel})`}
              />
            ) : !isRealData ? (
              <span className="text-[10.5px] font-medium text-[var(--pf-ink-muted)] shrink-0 whitespace-nowrap leading-none">
                Tracking daily snapshots
              </span>
            ) : (
              <span className="text-[11px] sm:text-xs font-medium tabular-nums text-[var(--pf-ink-muted)] shrink-0 whitespace-nowrap leading-none">
                $0 (0.0% {spanLabel})
              </span>
            )}
          </div>
        </div>

        {/* Option A (H2–H4 with >= 2 positive accounts/buckets): Interactive Donut Breakdown + Account Legend */}
        {usePieMode ? (
          <CardCategoryBreakdown
            items={pieBreakdownItems}
            total={pieTotal}
            height={cardHeight}
            width={cardWidth}
            density={layoutDensity}
            centerLabel={pieCenterLabel ?? title}
            centerSublabel={`${pieCount} ${breakdownUnitLabel}`}
            formatValue={formatCompactMoney}
            minPieHeight={wealthPieMinHeight}
            className={isH2 ? 'mt-0.5' : 'mt-1'}
          />
        ) : (
          <>
            {/* Band 3: Option A Trajectory Sparkline (Strictly Real Data + Pointer/Touch Scrubbing + True Circular Pin) */}
            <div
              data-chart-wave={chartReplayWave}
              onPointerDown={handleSparkPointer}
              onPointerMove={handleSparkPointer}
              onPointerUp={handleSparkLeave}
              onPointerCancel={handleSparkLeave}
              onPointerLeave={handleSparkLeave}
              className={clsx(
                'w-full relative min-w-0 touch-pan-y select-none',
                isRealData && 'cursor-crosshair',
                showTightH2
                  ? isSmall
                    ? 'h-9 md:h-7 xl:h-9 my-0.5 shrink-0'
                    : 'h-9 my-0.5 shrink-0'
                  : isH2
                    ? 'h-12 my-1 shrink-0'
                    : 'h-14 my-1.5 shrink-0'
              )}
            >
              <svg
                viewBox="0 0 420 56"
                preserveAspectRatio="none"
                className="w-full h-full overflow-visible pointer-events-none block"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      style={{
                        stopColor: strokeToken,
                        stopOpacity: isRealData ? CARD_DESIGN_RULES.areaChart.gradientTopOpacity : 0.06,
                      }}
                    />
                    <stop
                      offset="100%"
                      style={{
                        stopColor: strokeToken,
                        stopOpacity: CARD_DESIGN_RULES.areaChart.gradientBottomOpacity,
                      }}
                    />
                  </linearGradient>
                </defs>
                <g className="pf-sankey-flow">
                  {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      style={{ stroke: strokeToken }}
                      strokeWidth={isRealData ? CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx : CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx}
                      strokeDasharray={isRealData ? undefined : '4 4'}
                      strokeOpacity={isRealData ? 1 : 0.55}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </g>
              </svg>

              {/* Hairline Vertical Scrub Guide (rendered outside stretched SVG so dash spacing stays uniform) */}
              {hoveredCoord && (
                <div
                  aria-hidden="true"
                  style={{ left: `${activePinLeftPct}%` }}
                  className="pointer-events-none absolute top-1 bottom-0.5 border-l border-dashed border-[var(--pf-border-strong)]"
                />
              )}

              {/* True 1:1 Circular Endpoint / Active Scrub Pin (7px solid ink core + 2px surface halo, identical to Recharts getNordicActiveDot) */}
              <div
                aria-hidden="true"
                style={{
                  left: `${activePinLeftPct}%`,
                  top: `${activePinTopPct}%`,
                  backgroundColor: strokeToken,
                }}
                className={clsx(
                  'pointer-events-none absolute rounded-full -translate-x-1/2 -translate-y-1/2 ring-2 ring-[var(--pf-surface)] transition-[width,height] duration-150',
                  hoveredCoord ? 'w-[7px] h-[7px]' : 'w-1.5 h-1.5'
                )}
              />

              {/* Option D Whisper Date Chip anchored cleanly at bottom of crosshair during scrub */}
              {hoveredPoint && hoveredCoord && (
                <div
                  aria-hidden="true"
                  style={{ left: `${Math.max(10, Math.min(90, activePinLeftPct))}%` }}
                  className="pointer-events-none absolute -bottom-0.5 -translate-x-1/2 px-1.5 py-0.5 rounded-[4px] bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[9.5px] leading-none font-medium tabular-nums text-[var(--pf-ink-muted)] shadow-sm whitespace-nowrap"
                >
                  {hoveredPoint.label}
                </div>
              )}
            </div>

            {/* Band 4: Canonical Segmented Allocation Bar + 2-Item Legend */}
            <div
              className={clsx(
                'border-t border-[var(--pf-border)] shrink-0 min-w-0',
                showTightH2 ? 'pt-1.5 space-y-1.5' : 'pt-2.5 space-y-2'
              )}
            >
              <CardSegmentedBar
                items={[
                  ...(absLeft > 0
                    ? [
                        {
                          id: 'left',
                          pct: exactLeftPct,
                          color: leftBucket.colorToken,
                          title: `${leftBucket.label}: ${leftBucket.displayValue ?? formatCompactMoney(leftBucket.amount)} (${displayLeftPct}%)`,
                        },
                      ]
                    : []),
                  ...(absRight > 0
                    ? [
                        {
                          id: 'right',
                          pct: exactRightPct,
                          color: rightBucket.colorToken,
                          title: `${rightBucket.label}: ${rightBucket.displayValue ?? formatCompactMoney(rightBucket.amount)} (${displayRightPct}%)`,
                        },
                      ]
                    : []),
                ]}
                density={layoutDensity}
                size="standard"
                ariaLabel={`${title} allocation split`}
              />

              <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs tabular-nums min-w-0">
                <div
                  className={clsx(
                    'flex min-w-0',
                    isSmall
                      ? 'flex-row items-center gap-1.5 md:flex-col md:items-start md:gap-0.5 xl:flex-row xl:items-center xl:gap-1.5'
                      : 'flex-row items-center gap-1.5'
                  )}
                >
                  <div className="flex items-center gap-1.5 min-w-0 leading-tight">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: leftBucket.colorToken }}
                    />
                    <span className="text-[var(--pf-ink-muted)] truncate">{leftBucket.label}</span>
                  </div>
                  <div className="flex items-baseline gap-1 shrink-0 leading-tight">
                    <span className="font-semibold text-[var(--pf-ink)] whitespace-nowrap">
                      {leftBucket.displayValue ?? formatCompactMoney(leftBucket.amount)}
                    </span>
                    {splitSum > 0 && (
                      <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)]">
                        {displayLeftPct}%
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className={clsx(
                    'flex min-w-0',
                    isSmall
                      ? 'flex-row items-center gap-1.5 md:flex-col md:items-end md:gap-0.5 xl:flex-row xl:items-center xl:gap-1.5'
                      : 'flex-row items-center gap-1.5'
                  )}
                >
                  <div className="flex items-center gap-1.5 min-w-0 leading-tight">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: rightBucket.colorToken }}
                    />
                    <span className="text-[var(--pf-ink-muted)] truncate">{rightBucket.label}</span>
                  </div>
                  <div className="flex items-baseline gap-1 shrink-0 leading-tight">
                    <span className="font-semibold text-[var(--pf-ink)] whitespace-nowrap">
                      {rightBucket.displayValue ?? formatCompactMoney(rightBucket.amount)}
                    </span>
                    {splitSum > 0 && (
                      <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)]">
                        {displayRightPct}%
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Band 5 (H3 & H4 Only, <= 1 active category fallback): Hairline Account Ledger */}
            {visibleRows.length > 0 && (
              <div className="mt-2 pt-1.5 border-t border-[var(--pf-border)] divide-y divide-[var(--pf-border)]/70 shrink-0 min-w-0">
                {visibleRows.map((row) => (
                  <div
                    key={row.id}
                    className={clsx(
                      'flex items-center justify-between gap-2 text-[11px] sm:text-xs tabular-nums min-w-0',
                      isCompact ? 'py-1' : 'py-1.5'
                    )}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {row.dotColor && (
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: row.dotColor }}
                        />
                      )}
                      <span className="font-medium text-[var(--pf-ink-sec)] truncate">{row.name}</span>
                      {row.sharePct !== undefined && (
                        <span className="text-[10px] text-[var(--pf-ink-muted)] shrink-0">
                          {Math.round(row.sharePct)}%
                        </span>
                      )}
                    </div>
                    <span className="font-semibold text-[var(--pf-ink)] shrink-0 whitespace-nowrap">
                      ${Math.abs(row.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    );
  }
);
