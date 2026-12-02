import React from 'react';
import clsx from 'clsx';
import {
  CardHeight,
  getCardPadding,
  getKpiAmountOffsetClass,
  getKpiHeroSizeClass,
  normalizeDensity,
} from '../../layoutConfig';
import {
  CARD_DESIGN_RULES,
  getCardHeaderTitleClass,
  getCardIconBadgeClass,
} from '../../cardDesignRules';
import { CurrencyDisplay } from '../CurrencyDisplay';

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

export {
  SegmentedPillControl,
  GraphToggleChip,
  type SegmentedPillOption,
  type SegmentedPillControlProps,
  type GraphToggleChipProps,
} from '../SegmentedPillControl';
