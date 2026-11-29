import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import {
  CardHeight,
  CardSize,
  getCardPadding,
  getKpiAmountOffsetClass,
  getKpiHeroSizeClass,
  normalizeDensity,
} from '../../layoutConfig';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { useStableGradientId } from '../../lib/chartPlottingUtils';
import { useChartReplayWave } from '../../lib/motionConfig';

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
  /** Ordered chronological numeric series (oldest -> newest) for the sparkline */
  seriesPoints: number[];
  /** Two-bucket Option A hairline split bar + footer legend */
  splitPair: [TelemetrySplitBucket, TelemetrySplitBucket];
  /** Top accounts or breakdown rows shown at H3 and H4 */
  ledgerRows: TelemetryLedgerRow[];
  /** Semantic theme CSS token for the positive sparkline stroke (defaults to 'var(--pf-pos)') */
  accentColorToken?: string;
}

type SparkTimeframe = 'YTD' | '1Y' | 'ALL';

function formatCompactMoney(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(2)}k`;
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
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
    seriesPoints,
    splitPair,
    ledgerRows,
    accentColorToken = 'var(--pf-pos)',
  }) {
    const [tf, setTf] = useState<SparkTimeframe>('YTD');
    const density = normalizeDensity(layoutDensity);
    const isCompact = density === 'compact';
    const padding = getCardPadding(cardHeight, layoutDensity);
    const amountOffset = getKpiAmountOffsetClass(layoutDensity);
    const heroSizeClass = getKpiHeroSizeClass(cardHeight);
    const isH1 = cardHeight === 1;
    const isH2 = cardHeight === 2;
    const isH3 = cardHeight === 3;
    const isH4 = cardHeight === 4;
    const isSmall = cardWidth === 'small';
    const gradId = useStableGradientId(`wealthStatSpark_${cardId}`);
    const chartReplayWave = useChartReplayWave(tf);

    // Slice & anchor chronological points to exact current live value
    const { linePath, areaPath, lastPoint, deltaVal, deltaPct, hasTrend } = useMemo(() => {
      const clean = seriesPoints.filter((n) => Number.isFinite(n));
      const nowMonthCount = Math.max(3, new Date().getMonth() + 1);
      let sliced: number[] = [];

      if (clean.length >= 2) {
        if (tf === 'YTD') {
          sliced = clean.slice(-Math.min(clean.length, nowMonthCount));
        } else if (tf === '1Y') {
          sliced = clean.slice(-Math.min(clean.length, 12));
        } else {
          sliced = clean;
        }
        // Anchor final point to exact live value so sparkline matches Band 2 currency readout
        const lastRaw = sliced[sliced.length - 1];
        if (Math.abs(lastRaw) > 0.01 && Number.isFinite(value)) {
          const ratio = value / lastRaw;
          if (Number.isFinite(ratio) && ratio > 0.25 && ratio < 4) {
            sliced = sliced.map((v, idx) => (idx === sliced.length - 1 ? value : v * ratio));
          } else {
            sliced = [...sliced.slice(0, -1), value];
          }
        } else {
          sliced = [...sliced.slice(0, -1), value];
        }
      } else {
        sliced = [value, value];
      }

      const first = sliced[0] ?? value;
      const last = sliced[sliced.length - 1] ?? value;
      const diff = last - first;
      const pct = Math.abs(first) > 0.01 ? (diff / Math.abs(first)) * 100 : 0;
      const hasRealMovement = clean.length >= 2 && Math.abs(diff) >= 0.5;

      const W = 420;
      const H = 56;
      const padTop = 7;
      const padBottom = 7;
      const minVal = Math.min(...sliced);
      const maxVal = Math.max(...sliced);
      const span = maxVal - minVal;

      const coords = sliced.map((v, idx) => {
        const x = sliced.length === 1 ? W : (idx / (sliced.length - 1)) * W;
        const norm = span > 0.0001 ? (v - minVal) / span : 0.5;
        const y = H - padBottom - norm * (H - padTop - padBottom);
        return { x, y };
      });

      const line = buildSmoothPath(coords);
      const area = coords.length > 0 ? `${line} L${W},${H} L0,${H} Z` : '';
      const lastPt = coords[coords.length - 1] || { x: W, y: H / 2 };

      return {
        linePath: line,
        areaPath: area,
        lastPoint: lastPt,
        deltaVal: diff,
        deltaPct: pct,
        hasTrend: hasRealMovement,
      };
    }, [seriesPoints, tf, value]);

    // Height 1: Preserve exact canonical ultra-compact Band 1 + Band 2 KPI tile
    if (isH1) {
      return (
        <div key={cardId} className={clsx('w-full h-full flex flex-col select-text', padding)}>
          <div className="h-5 sm:h-6 flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
              {icon}
            </div>
            <span className="text-[11px] sm:text-xs md:text-sm font-medium truncate whitespace-nowrap text-[var(--pf-ink-sec)]">
              {title}
            </span>
          </div>

          <div className={clsx(amountOffset, 'flex items-baseline shrink-0 min-w-0')}>
            <CurrencyDisplay
              value={value}
              animate
              showDeltaBadge
              className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
            />
          </div>
        </div>
      );
    }

    const strokeToken = hasTrend && deltaVal < 0 ? 'var(--pf-neg)' : accentColorToken;
    const maxLedgerRows = isH4 ? (isCompact ? 4 : 5) : isH3 ? (isCompact ? 2 : 3) : 0;
    const visibleRows = maxLedgerRows > 0 ? ledgerRows.slice(0, maxLedgerRows) : [];
    const showTightH2 = isH2 && isCompact;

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
        className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', padding)}
      >
        {/* Band 1 & Band 2: Canonical Top-Left Header + Hero & Period Gain */}
        <div className="shrink-0 min-w-0">
          <div className="h-5 sm:h-6 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                {icon}
              </div>
              <span className="text-[11px] sm:text-xs md:text-sm font-medium truncate whitespace-nowrap text-[var(--pf-ink-sec)]">
                {title}
              </span>
            </div>

            {/* Option A Timeframe Pill Strip (native Matte Slate / Editorial Light tokens) */}
            <div
              className={clsx(
                'items-center p-0.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] shrink-0',
                isSmall ? 'inline-flex md:hidden xl:inline-flex' : 'inline-flex'
              )}
              role="group"
              aria-label={`${title} timeframe`}
            >
              {(['YTD', '1Y', 'ALL'] as const).map((opt) => {
                const active = tf === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTf(opt)}
                    className={clsx(
                      'pf-pressable px-1.5 sm:px-2 py-0.5 rounded-[4px] text-[10px] sm:text-[11px] font-medium leading-none cursor-pointer transition-colors tabular-nums border',
                      active
                        ? 'bg-[var(--pf-active-bg)] text-[var(--pf-active-ink)] border-[var(--pf-border-strong)] font-semibold'
                        : 'border-transparent text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                    )}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={clsx(amountOffset, 'flex items-baseline justify-between gap-2 min-w-0 flex-wrap')}>
            <CurrencyDisplay
              value={value}
              animate
              showDeltaBadge
              className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
            />
            {hasTrend && (
              <span
                className={clsx(
                  'inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums shrink-0 whitespace-nowrap',
                  deltaVal >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'
                )}
              >
                {deltaVal >= 0 ? (
                  <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {deltaVal >= 0 ? '+' : ''}
                  {formatCompactMoney(deltaVal)} ({deltaVal >= 0 ? '+' : ''}
                  {deltaPct.toFixed(1)}% {tf})
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Band 3: Option A Whisper-Clean Trajectory Sparkline (Nordic Theme Tokens) */}
        <div
          data-chart-wave={chartReplayWave}
          className={clsx(
            'w-full relative min-w-0',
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
            className="w-full h-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: strokeToken, stopOpacity: 0.22 }} />
                <stop offset="100%" style={{ stopColor: strokeToken, stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <g className="pf-sankey-flow">
              {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  style={{ stroke: strokeToken }}
                  strokeWidth={2}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              <circle cx={lastPoint.x} cy={lastPoint.y} r={3} style={{ fill: strokeToken }} />
            </g>
          </svg>
        </div>

        {/* Band 4: Option A Hairline Split Footer (Segmented Allocation Bar + 2-Item Legend) */}
        <div
          className={clsx(
            'border-t border-[var(--pf-border)] shrink-0 min-w-0',
            showTightH2 ? 'pt-1.5 space-y-1.5' : 'pt-2.5 space-y-2'
          )}
        >
          <div className="w-full h-1.5 rounded-full overflow-hidden flex gap-0.5 bg-[var(--pf-surface-alt)]">
            {absLeft > 0 && (
              <div
                className={clsx('h-full transition-all duration-300', absRight > 0 ? 'rounded-l-full' : 'rounded-full')}
                style={{
                  width: `${exactLeftPct}%`,
                  minWidth: '4px',
                  backgroundColor: leftBucket.colorToken,
                }}
              />
            )}
            {absRight > 0 && (
              <div
                className={clsx('h-full transition-all duration-300', absLeft > 0 ? 'rounded-r-full' : 'rounded-full')}
                style={{
                  width: `${exactRightPct}%`,
                  minWidth: '4px',
                  backgroundColor: rightBucket.colorToken,
                }}
              />
            )}
          </div>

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

        {/* Band 5 (H3 & H4 Only): Hairline Account / Allocation Ledger (Zero Nested Scrolling) */}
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
      </div>
    );
  }
);
