import React from 'react';
import { twMerge } from 'tailwind-merge';
import clsx from 'clsx';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import {
  CardHeight,
  getCardPadding,
  getKpiAmountOffsetClass,
  getKpiHeroSizeClass,
  normalizeDensity,
} from '../../layoutConfig';
import {
  CARD_DESIGN_RULES,
  getBarSegmentRadiusPx,
  getCardHeaderTitleClass,
  getCardIconBadgeClass,
} from '../../cardDesignRules';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { getActiveOwnerProfiles, getOwnerDisplayName } from '../../lib/accountClassification';

export interface CardFrameProps {
  height: CardHeight;
  density?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Outer card body contract enforced across all 5 card archetypes:
 * - Applies canonical `getCardPadding(height, density)`
 * - Guarantees `w-full h-full flex flex-col min-h-0 overflow-hidden` (zero nested scroll)
 * - Preserves flex sizing so nested Recharts `ResponsiveContainer` never collapses to 0×0
 */
export const CardFrame: React.FC<CardFrameProps> = ({
  height,
  density,
  className,
  children,
}) => {
  const padding = getCardPadding(height, density);
  return (
    <div
      className={clsx(
        'w-full h-full flex flex-col min-h-0 overflow-hidden select-text',
        padding,
        className
      )}
    >
      {children}
    </div>
  );
};

export interface CardIconBadgeProps {
  height?: CardHeight;
  className?: string;
  children: React.ReactNode;
}

/**
 * Canonical Band 1 circular icon badge shared across every dashboard card (`rounded-full`).
 */
export const CardIconBadge: React.FC<CardIconBadgeProps> = ({
  height = 2,
  className,
  children,
}) => (
  <div
    data-card-header-icon="true"
    aria-hidden="true"
    className={clsx(
      getCardIconBadgeClass(height),
      CARD_DESIGN_RULES.header.iconBadgeSurfaceClass,
      className
    )}
  >
    {children}
  </div>
);

export interface CardHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  iconBgClassName?: string;
  right?: React.ReactNode;
  height: CardHeight;
  className?: string;
  titleClassName?: string;
}

/**
 * Canonical Band 1 Card Header:
 * - Uniform icon badge sizing (`getCardIconBadgeClass`)
 * - Strict `min-w-0 flex-1` on title container so `.truncate` always works on narrow/micro cards
 * - `shrink-0` right slot for metadata badges or archetype toolbars
 */
export const CardHeader: React.FC<CardHeaderProps> = ({
  title,
  subtitle,
  icon,
  iconBgClassName = 'bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]',
  right,
  height,
  className,
  titleClassName,
}) => {
  return (
    <div className={clsx('flex items-center justify-between gap-2 shrink-0 min-w-0', className)}>
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {icon && (
          <div
            data-card-header-icon="true"
            aria-hidden="true"
            className={clsx(
              getCardIconBadgeClass(height),
              'flex items-center justify-center shrink-0',
              iconBgClassName
            )}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h2 className={clsx(getCardHeaderTitleClass(height), titleClassName)}>
            {title}
          </h2>
          {subtitle && height > 1 && (
            <div className="text-[10px] leading-tight text-[var(--pf-ink-muted)] truncate mt-0.5">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      {right && <div className="flex items-center gap-1.5 shrink-0">{right}</div>}
    </div>
  );
};

export interface CardHeroMetricProps {
  value?: number;
  customDisplay?: React.ReactNode;
  showCents?: boolean;
  showSign?: 'auto' | 'always' | 'never';
  animate?: boolean;
  compactLargeOnMobile?: boolean;
  suffix?: React.ReactNode;
  rightMeta?: React.ReactNode;
  height: CardHeight;
  density?: string;
  valueClassName?: string;
  className?: string;
}

/**
 * Canonical Band 2 KPI Hero Metric:
 * - Aligns every KPI, stat, and breakdown card on the exact same horizontal baseline
 *   via `getKpiAmountOffsetClass(density)` and `getKpiHeroSizeClass(height)`.
 */
export const CardHeroMetric: React.FC<CardHeroMetricProps> = ({
  value,
  customDisplay,
  showCents = false,
  showSign = 'auto',
  animate = true,
  compactLargeOnMobile = CARD_DESIGN_RULES.mobile.compactLargeCurrency,
  suffix,
  rightMeta,
  height,
  density,
  valueClassName = 'text-[var(--pf-ink)]',
  className,
}) => {
  return (
    <div
      className={clsx(
        getKpiAmountOffsetClass(density),
        'flex items-baseline justify-between gap-2 shrink-0 min-w-0',
        className
      )}
    >
      <div className="inline-flex items-baseline min-w-0 max-w-full">
        {customDisplay !== undefined ? (
          customDisplay
        ) : (
          <CurrencyDisplay
            value={value ?? 0}
            showCents={showCents}
            showSign={showSign}
            animate={animate}
            compactLargeOnMobile={compactLargeOnMobile}
            className={clsx(getKpiHeroSizeClass(height), 'font-semibold', valueClassName)}
          />
        )}
        {suffix && (
          <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-muted)] ml-1 shrink-0">
            {suffix}
          </span>
        )}
      </div>
      {rightMeta && <div className="shrink-0 min-w-0">{rightMeta}</div>}
    </div>
  );
};

export interface CardMetricStripItem {
  id?: string;
  label: React.ReactNode;
  value: React.ReactNode;
  /** Inline suffix next to the label (e.g. "(68%)") */
  sublabel?: React.ReactNode;
  /** Secondary caption line below the value (e.g. "At 3.2% CAGR") */
  subLabel?: React.ReactNode;
  subLabelClassName?: string;
  dotColor?: string;
  valueClassName?: string;
  labelClassName?: string;
  cellClassName?: string;
}

export interface CardMetricStripProps {
  items: CardMetricStripItem[];
  divided?: boolean;
  /** Optional explicit column count override */
  columns?: number;
  /** Compact vertical padding for H1/H2 tight cards */
  compact?: boolean;
  /** Override global CARD_DESIGN_RULES.statStrip.showDots only when semantically required */
  showDots?: boolean;
  align?: 'center' | 'start';
  /** Automatically collapse columns on narrow/micro card container widths */
  responsiveCols?: boolean;
  className?: string;
  cellClassName?: string;
}

/**
 * Canonical Multi-Column Stat Strip:
 * - Structurally prevents inline-flex vs. block baseline drift (the "Fixed Share" bug):
 *   every sibling cell is a uniform `flex flex-col` whose label always sits inside a
 *   `flex items-center min-h-[1.125rem]` container (compatible with `<640px` mobile font lifting).
 * - Automatically reads `CARD_DESIGN_RULES.statStrip.showDots` and `.align` so changing the
 *   rule updates all cards simultaneously.
 * - Uses `@container/card` breakpoints so `small` cards on 1024px/1280px desktop collapse cleanly.
 */
export const CardMetricStrip: React.FC<CardMetricStripProps> = ({
  items,
  divided = true,
  columns,
  compact = false,
  showDots = CARD_DESIGN_RULES.statStrip.showDots,
  align = CARD_DESIGN_RULES.statStrip.align,
  responsiveCols = true,
  className,
  cellClassName,
}) => {
  const count = columns ?? items.length;
  const isCentered = align === 'center';

  const gridColsClass = (() => {
    if (!responsiveCols) {
      if (count <= 1) return 'grid-cols-1';
      if (count === 2) return 'grid-cols-2';
      if (count === 3) return 'grid-cols-3';
      if (count === 4) return 'grid-cols-4';
      return 'grid-cols-5';
    }
    if (count <= 1) return 'grid-cols-1';
    if (count === 2) return 'grid-cols-2';
    if (count === 3) return 'grid-cols-3';
    if (count === 4) return 'grid-cols-2 @card-std:grid-cols-4';
    return 'grid-cols-2 @card-narrow:grid-cols-3 @card-wide:grid-cols-5';
  })();

  return (
    <div
      data-card-metric-strip="true"
      className={clsx(
        'grid w-full tabular-nums',
        gridColsClass,
        divided && count <= 3 && 'divide-x divide-[var(--pf-border)]',
        !divided && 'gap-x-2 gap-y-1.5',
        isCentered ? 'text-center' : 'text-left',
        className
      )}
    >
      {items.map((item, idx) => (
        <div
          key={item.id ?? (typeof item.label === 'string' ? item.label : idx)}
          data-metric-cell="true"
          className={clsx(
            'px-1 min-w-0 flex flex-col justify-center',
            compact ? 'py-0.5' : 'py-1',
            isCentered ? 'items-center' : 'items-start',
            cellClassName,
            item.cellClassName
          )}
        >
          <div
            data-metric-label="true"
            className={clsx(
              'flex items-center gap-1 min-h-[1.125rem] max-w-full',
              isCentered ? 'justify-center' : 'justify-start',
              CARD_DESIGN_RULES.statStrip.labelClass,
              item.labelClassName
            )}
          >
            {showDots && item.dotColor && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: item.dotColor }}
              />
            )}
            <span className="truncate">{item.label}</span>
            {item.sublabel && (
              <span className="text-[10px] text-[var(--pf-ink-muted)] opacity-80 tabular-nums shrink-0">
                {item.sublabel}
              </span>
            )}
          </div>
          <div
            data-metric-value="true"
            className={clsx(
              compact ? 'mt-0 text-xs @card-std:text-sm font-semibold tabular-nums leading-tight' : clsx('mt-0.5', CARD_DESIGN_RULES.statStrip.valueClass),
              'truncate max-w-full',
              item.valueClassName || 'text-[var(--pf-ink)]'
            )}
          >
            {item.value}
          </div>
          {item.subLabel && (
            <div
              className={clsx(
                'text-[10px] leading-tight truncate max-w-full mt-0.5',
                item.subLabelClassName || 'text-[var(--pf-ink-muted)]'
              )}
            >
              {item.subLabel}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export interface CardFooterProps {
  left?: React.ReactNode;
  right?: React.ReactNode;
  density?: string;
  className?: string;
}

/**
 * Canonical Band 4 Card Footer:
 * - Single-line `shrink-0` footer with guaranteed non-clipped line-height.
 */
export const CardFooter: React.FC<CardFooterProps> = ({
  left,
  right,
  density,
  className,
}) => {
  const isCompact = normalizeDensity(density) === 'compact';
  return (
    <div
      data-card-footer="true"
      className={clsx(
        CARD_DESIGN_RULES.footer.containerClass,
        isCompact ? 'pt-1' : 'pt-1.5',
        className
      )}
    >
      <div className="min-w-0 truncate">{left}</div>
      {right && <div className="shrink-0 flex items-center gap-1">{right}</div>}
    </div>
  );
};

export interface CardSegmentedBarItem {
  id: string;
  /** Proportional percentage share (0–100) */
  pct: number;
  /** CSS color token or Nordic hex fill */
  color: string;
  /** Optional native hover tooltip */
  title?: string;
  /** Optional accessible label */
  ariaLabel?: string;
}

export interface CardSegmentedBarProps {
  items: CardSegmentedBarItem[];
  density?: string;
  /** 'standard' = locked 10px/12px height for H2–H4 cards; 'micro' = locked 8px height for compact H1 tiles */
  size?: 'standard' | 'micro';
  /** Optional measured container width (px) for ultra-precise thin-segment radius clamping */
  containerWidthPx?: number;
  hoveredId?: string | null;
  spotlightId?: string | null;
  onHoverChange?: (id: string | null) => void;
  onSelect?: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Canonical Horizontal Segmented Bar (`CARD_DESIGN_RULES.barGeometry`):
 * - Guarantees identical physical bar thickness (`12px` comfortable/spacious, `10px` compact,
 *   or `8px` micro H1), `3px` breathing gaps (`2.5px` micro), and proportional corner radii
 *   via `getBarSegmentRadiusPx(heightPx, segWidthPx)` across EVERY card in the dashboard.
 */
export const CardSegmentedBar: React.FC<CardSegmentedBarProps> = ({
  items,
  density,
  size = 'standard',
  containerWidthPx = 0,
  hoveredId = null,
  spotlightId = null,
  onHoverChange,
  onSelect,
  ariaLabel = 'Category breakdown',
  className,
}) => {
  const activeItems = items.filter((item) => Number.isFinite(item.pct) && item.pct > 0);
  if (activeItems.length === 0) return null;

  const normalizedDensity = normalizeDensity(density);
  const { horizontalBarHeightPx, microBarHeightPx, segmentGapPx, microGapPx } =
    CARD_DESIGN_RULES.barGeometry;
  const barHeightPx = size === 'micro' ? microBarHeightPx : horizontalBarHeightPx[normalizedDensity];
  const gapPx = size === 'micro' ? microGapPx : segmentGapPx;
  const minSegWidthPx = size === 'micro' ? 4 : 6;
  const totalGapPx = Math.max(0, activeItems.length - 1) * gapPx;
  const usableWidthPx = containerWidthPx > 0 ? Math.max(0, containerWidthPx - totalGapPx) : 0;
  const isInteractive = Boolean(onSelect || onHoverChange);

  return (
    <div
      data-segmented-bar={size}
      className={clsx('pf-meter-bar w-full flex items-center shrink-0', className)}
      style={{ height: `${barHeightPx}px`, gap: `${gapPx}px` }}
      role="group"
      aria-label={ariaLabel}
    >
      {activeItems.map((item) => {
        const isSpotlight = spotlightId !== null && spotlightId === item.id;
        const isGhosted = spotlightId !== null && !isSpotlight;
        const isHoverDimmed = spotlightId === null && hoveredId !== null && hoveredId !== item.id;
        const estimatedSegWidthPx =
          usableWidthPx > 0 ? Math.max(minSegWidthPx, (item.pct / 100) * usableWidthPx) : undefined;
        const radiusPx = getBarSegmentRadiusPx(barHeightPx, estimatedSegWidthPx);

        const sharedStyle: React.CSSProperties = {
          width: `${item.pct}%`,
          minWidth: `${minSegWidthPx}px`,
          borderRadius: `${radiusPx}px`,
          backgroundColor: isGhosted ? 'var(--pf-bar-ghost)' : item.color,
          opacity: isHoverDimmed ? 0.32 : 0.96,
        };

        if (isInteractive) {
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={spotlightId !== null ? isSpotlight : undefined}
              aria-label={item.ariaLabel || item.title}
              title={item.title}
              onMouseEnter={onHoverChange ? () => { if (!spotlightId) onHoverChange(item.id); } : undefined}
              onMouseLeave={onHoverChange ? () => onHoverChange(null) : undefined}
              onClick={onSelect ? () => onSelect(item.id) : undefined}
              style={sharedStyle}
              className="h-full border-0 p-0 transition-all duration-150 cursor-pointer"
            />
          );
        }

        return (
          <div
            key={item.id}
            title={item.title}
            style={sharedStyle}
            className="h-full transition-all duration-150"
          />
        );
      })}
    </div>
  );
};

export interface CardProgressBarProps {
  /** Fill percentage (0–100) */
  pct: number;
  /** CSS color token or Nordic hex fill */
  color: string;
  /** 'standard' = 8px (H2–H4 cards); 'micro' = 6px (H1 cards & compact list rows) */
  size?: 'micro' | 'standard';
  /** Optional smooth scaleX spring reveal */
  animated?: boolean;
  ariaLabel?: string;
  className?: string;
}

/**
 * Canonical Single-Value Progress / Utilization Meter (`CARD_DESIGN_RULES.barGeometry.meterBarHeightPx`):
 * - Replaces ad-hoc `h-1`/`h-1.5`/`h-2`/`h-2.5` dark-only `bg-[#27272A]` strips with uniform
 *   theme-aware tracks (`var(--pf-surface-alt)`) and proportional rounded corners.
 */
export const CardProgressBar: React.FC<CardProgressBarProps> = ({
  pct,
  color,
  size = 'micro',
  animated = false,
  ariaLabel,
  className,
}) => {
  const heightPx = CARD_DESIGN_RULES.barGeometry.meterBarHeightPx[size];
  const radiusPx = getBarSegmentRadiusPx(heightPx);
  const clampedPct = Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));

  return (
    <div
      data-progress-bar={size}
      role={ariaLabel ? 'progressbar' : undefined}
      aria-label={ariaLabel}
      aria-valuenow={ariaLabel ? Math.round(clampedPct) : undefined}
      aria-valuemin={ariaLabel ? 0 : undefined}
      aria-valuemax={ariaLabel ? 100 : undefined}
      className={clsx('w-full bg-[var(--pf-surface-alt)] overflow-hidden shrink-0', className)}
      style={{ height: `${heightPx}px`, borderRadius: `${radiusPx}px` }}
    >
      <div className="pf-meter-bar w-full h-full">
        <div
          className={clsx(
            'h-full transition-all duration-300',
            animated && 'w-full origin-left ease-[var(--pf-ease-spring-meter)]'
          )}
          style={
            animated
              ? {
                  transform: `scaleX(${Math.min(1, Math.max(clampedPct > 0 ? 0.02 : 0, clampedPct / 100))})`,
                  backgroundColor: color,
                  borderRadius: `${radiusPx}px`,
                }
              : {
                  width: `${clampedPct}%`,
                  minWidth: clampedPct > 0 ? '4px' : undefined,
                  backgroundColor: color,
                  borderRadius: `${radiusPx}px`,
                }
          }
        />
      </div>
    </div>
  );
};

export interface OwnerBadgeProps {
  owner: 'primary' | 'partner' | 'joint';
  /** 'default' = 28px (h-7) card header chip; 'compact' = 22px inline list row tag */
  size?: 'default' | 'compact';
  label?: string;
  className?: string;
}

const OWNER_TONAL_CLASSES: Record<'primary' | 'partner' | 'joint', string> = {
  primary: 'bg-[var(--pf-owner-primary-bg)] text-[var(--pf-owner-primary-ink)]',
  partner: 'bg-[var(--pf-owner-partner-bg)] text-[var(--pf-owner-partner-ink)]',
  joint: 'bg-[var(--pf-owner-joint-bg)] text-[var(--pf-owner-joint-ink)]',
};

/**
 * Canonical Account Ownership Tag (`CARD_DESIGN_RULES.ownerBadge` — Option D2 Soft Borderless Tonal Capsule).
 * Matches the dashboard's 28px soft-tonal capsule graph controls and circular icon badges with zero pill outline glare.
 */
export const OwnerBadge: React.FC<OwnerBadgeProps> = ({
  owner,
  size = 'default',
  label,
  className,
}) => {
  const [profiles, setProfiles] = React.useState(() => getActiveOwnerProfiles());

  React.useEffect(() => {
    const onUpdated = () => setProfiles(getActiveOwnerProfiles());
    window.addEventListener('pf:owner-profiles-updated', onUpdated);
    return () => window.removeEventListener('pf:owner-profiles-updated', onUpdated);
  }, []);

  const displayLabel = label ?? getOwnerDisplayName(owner, profiles);
  return (
    <span
      data-owner-badge={owner}
      className={twMerge(
        clsx(
          'inline-flex items-center justify-center font-semibold tracking-[-0.01em] leading-none shrink-0 whitespace-nowrap select-none transition-colors',
          size === 'compact'
            ? 'h-[22px] px-2.5 rounded-full text-[11px]'
            : 'h-7 px-3 rounded-full text-[12.5px]',
          OWNER_TONAL_CLASSES[owner],
          className
        )
      )}
    >
      {displayLabel}
    </span>
  );
};

export interface UnifiedChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    dataKey?: string | number;
    value?: number | string;
    color?: string;
    stroke?: string;
    fill?: string;
    payload?: any;
  }>;
  label?: string | number;
  /** Optional custom header label formatter */
  labelFormatter?: (label: string, payload?: any[]) => string;
  /** Optional custom value formatter (defaults to currency formatting) */
  valueFormatter?: (value: number, name: string, entry: any) => string;
  /** Optional custom series name formatter */
  nameFormatter?: (name: string, entry: any) => string;
}

/**
 * Canonical Multi-Series Chart Tooltip with colored series dots, clean alignment, and tabular numerals.
 */
export const UnifiedChartTooltip: React.FC<UnifiedChartTooltipProps> = ({
  active,
  payload,
  label,
  labelFormatter,
  valueFormatter,
  nameFormatter,
}) => {
  if (!active || !payload || payload.length === 0) return null;

  const visibleEntries = payload.filter(
    (entry) => entry && entry.value !== undefined && entry.value !== null && entry.value !== ''
  );
  if (visibleEntries.length === 0) return null;

  const rawLabel = label !== undefined && label !== null ? String(label) : '';
  const headerText = labelFormatter ? labelFormatter(rawLabel, visibleEntries) : rawLabel;

  return (
    <div className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-xl px-3 py-2 shadow-xl text-xs min-w-[168px] max-w-[260px]">
      {headerText && (
        <div className="font-semibold text-[var(--pf-ink)] pb-1 mb-1 border-b border-[var(--pf-border)] truncate">
          {headerText}
        </div>
      )}
      <div className="space-y-1">
        {visibleEntries.map((entry, idx) => {
          const rawName = String(entry.name || entry.dataKey || 'Value');
          const displayName = nameFormatter ? nameFormatter(rawName, entry) : rawName;
          const numericVal = Number(entry.value);
          const displayVal = valueFormatter
            ? valueFormatter(numericVal, rawName, entry)
            : Number.isFinite(numericVal)
              ? `${numericVal < 0 ? '-' : ''}$${Math.abs(numericVal).toLocaleString(undefined, {
                  maximumFractionDigits: Math.abs(numericVal) < 1000 ? 2 : 0,
                })}`
              : String(entry.value);
          const dotColor = entry.stroke || entry.color || entry.fill || 'var(--pf-accent)';

          return (
            <div
              key={`${String(entry.dataKey || rawName)}_${idx}`}
              className="flex items-center justify-between gap-3 min-w-0"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                <span className="text-[var(--pf-ink-sec)] truncate">{displayName}</span>
              </span>
              <span className="tabular-nums font-semibold text-[var(--pf-ink)] shrink-0 whitespace-nowrap">
                {displayVal}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Canonical Option D Right-Edge Floating Min/Max Axis Labels (`CARD_DESIGN_RULES.areaChart.edgeMinMaxTicks`).
 * Keeps full-bleed AreaCharts visually aligned with KPI sparklines across Desktop & Mobile without
 * wasting 48px on a left Y-axis column or cluttered horizontal gridlines.
 */
export const ChartEdgeMinMaxTicks: React.FC<{
  minLabel?: string | null;
  maxLabel?: string | null;
  bottomOffsetClass?: string;
  className?: string;
}> = ({ minLabel, maxLabel, bottomOffsetClass = 'bottom-[32px]', className }) => {
  if (!maxLabel && !minLabel) return null;
  return (
    <div
      data-edge-minmax-ticks="true"
      aria-hidden="true"
      className={clsx('pointer-events-none absolute inset-0 z-10', className)}
    >
      {maxLabel && (
        <span
          style={{ fontSize: '10px' }}
          className="absolute right-0.5 top-0 leading-none font-medium tabular-nums px-1 py-0.5 rounded-[4px] bg-[var(--pf-surface)]/85 text-[var(--pf-ink-muted)]"
        >
          {maxLabel}
        </span>
      )}
      {minLabel && minLabel !== maxLabel && (
        <span
          style={{ fontSize: '10px' }}
          className={clsx(
            'absolute right-0.5 leading-none font-medium tabular-nums px-1 py-0.5 rounded-[4px] bg-[var(--pf-surface)]/85 text-[var(--pf-ink-muted)]',
            bottomOffsetClass
          )}
        >
          {minLabel}
        </span>
      )}
    </div>
  );
};

/**
 * Canonical Option D Minimalist Whisper Date Chip Tooltip for single-series inline-scrubbing AreaCharts.
 * Keeps the curve unobstructed while the card header displays the exact scrubbed balance.
 */
export const NordicDateChipTooltip: React.FC<{
  active?: boolean;
  label?: string | number;
  payload?: any[];
}> = ({ active, label, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const text = label != null && String(label).trim() !== '' ? String(label) : '';
  if (!text) return null;
  return (
    <div
      data-nordic-date-chip="true"
      className="px-1.5 py-0.5 rounded-[4px] bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[10px] leading-tight font-medium tabular-nums text-[var(--pf-ink-muted)] shadow-sm"
    >
      {text}
    </div>
  );
};

export interface ChartPeriodDeltaProps {
  /** Signed dollar change label, e.g. "+$65.6k", "+$69,922", "-$1,240" */
  amountLabel: string;
  /** Optional trailing detail (e.g. " (+20.4% 1Y)" or responsive span) */
  detail?: React.ReactNode;
  /** Uses Nordic --pf-pos-ink + ArrowUpRight when true, --pf-neg-ink + ArrowDownRight when false */
  isPositive: boolean;
  className?: string;
}

/**
 * Canonical Option A Period Delta anchored inline beside the Band 2 hero balance
 * (`CARD_DESIGN_RULES.areaChart.deltaPlacement === 'inline-hero'`).
 * Eliminates top-right stacking above `<ChartEdgeMinMaxTicks>` and rising curve peaks,
 * while unifying positive/negative ink on Nordic `--pf-pos-ink` / `--pf-neg-ink`.
 */
export const ChartPeriodDelta: React.FC<ChartPeriodDeltaProps> = ({
  amountLabel,
  detail,
  isPositive,
  className,
}) => (
  <span
    data-chart-period-delta={CARD_DESIGN_RULES.areaChart.deltaPlacement}
    className={clsx(
      !(className && /\bhidden\b/.test(className)) && 'inline-flex',
      'items-center gap-0.5 text-[11px] sm:text-xs font-medium tabular-nums shrink-0 whitespace-nowrap leading-none',
      isPositive ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]',
      className
    )}
  >
    {isPositive ? (
      <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDownRight className="w-3 h-3 shrink-0" aria-hidden="true" />
    )}
    <span className="kpi-value truncate">
      {amountLabel}
      {detail}
    </span>
  </span>
);

export {
  UNIFIED_CHART_CURSOR,
  UNIFIED_CHART_GRID_PROPS,
  getUnifiedActiveDot,
} from '../../cardDesignRules';

export {
  SegmentedPillControl,
  GraphToggleChip,
  type SegmentedPillOption,
  type SegmentedPillControlProps,
  type GraphToggleChipProps,
} from '../SegmentedPillControl';

export {
  usePieSliceInteraction,
  type PieSliceInteraction,
} from '../../hooks/usePieSliceInteraction';
