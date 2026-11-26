import React from 'react';
import clsx from 'clsx';

interface CurrencyDisplayProps {
  value: number;
  showSign?: 'auto' | 'always' | 'never';
  showCents?: boolean;
  /** When true, automatically hides .cents on < 640px screens for values >= $100,000 to prevent wrapping in 2-up mobile cards */
  compactLargeOnMobile?: boolean;
  className?: string;
  centsClassName?: string;
}

/**
 * Shared institutional currency display enforcing tabular-nums, single-line alignment,
 * proper sign placement (-$1,234.56), and subdued decimal precision (.56).
 * Note: Only rounds the final rendered string; never alters underlying financial math.
 */
export const CurrencyDisplay: React.FC<CurrencyDisplayProps> = ({
  value,
  showSign = 'auto',
  showCents = true,
  compactLargeOnMobile = true,
  className,
  centsClassName,
}) => {
  const safeVal = Number.isFinite(value) ? value : 0;
  const absVal = Math.abs(safeVal);

  let prefix = '';
  if (showSign === 'always') {
    prefix = safeVal < 0 ? '-' : '+';
  } else if (showSign === 'auto' && safeVal < 0) {
    prefix = '-';
  }

  const formatted = absVal.toLocaleString('en-US', {
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  });

  const dotIdx = formatted.lastIndexOf('.');
  const wholePart = dotIdx >= 0 ? formatted.slice(0, dotIdx) : formatted;
  const centsPart = dotIdx >= 0 ? formatted.slice(dotIdx) : '';

  const hideCentsMobile = compactLargeOnMobile && absVal >= 100_000;

  return (
    <span className={clsx('kpi-hero tabular-nums whitespace-nowrap inline-flex items-baseline', className)}>
      <span>
        {prefix}${wholePart}
      </span>
      {showCents && centsPart && (
        <span
          className={clsx(
            'opacity-45 text-[0.72em] font-medium',
            hideCentsMobile && 'hidden sm:inline',
            centsClassName
          )}
        >
          {centsPart}
        </span>
      )}
    </span>
  );
};

/**
 * Compact currency formatter for sidebar live balance badges & mobile quick-jump pills.
 */
export function formatCompactBalance(value: number, showPlus = false): string {
  if (!Number.isFinite(value)) return '$0';
  const sign = value < 0 ? '-' : showPlus && value > 0 ? '+' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  }
  if (abs >= 100_000) {
    return `${sign}$${Math.round(abs / 1_000)}k`;
  }
  if (abs >= 1_000) {
    return `${sign}$${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}
