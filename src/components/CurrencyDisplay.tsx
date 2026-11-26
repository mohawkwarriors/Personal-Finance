import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { usePrefersReducedMotion, TabActivationContext } from '../lib/motionConfig';

interface CurrencyDisplayProps {
  value: number;
  showSign?: 'auto' | 'always' | 'never';
  showCents?: boolean;
  /** When true, automatically hides .cents on < 640px screens for values >= $100,000 to prevent wrapping in 2-up mobile cards */
  compactLargeOnMobile?: boolean;
  /** When true, renders place-value keyed vertical odometer digit reels so changed digits and tab reveals roll smoothly */
  animate?: boolean;
  /** When true (with animate), flashes a compact zero-reflow delta badge when the value updates after mount */
  showDeltaBadge?: boolean;
  className?: string;
  centsClassName?: string;
}

const ODO_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

const OdometerDigit: React.FC<{ digit: number; delayMs?: number; instant?: boolean }> = React.memo(function OdometerDigit({
  digit,
  delayMs = 0,
  instant = false,
}) {
  return (
    <span className="pf-odo-slot" aria-hidden="true">
      <span
        className="pf-odo-reel"
        style={{
          transform: `translate3d(0, -${digit * 1.2}em, 0)`,
          transition: instant ? 'none' : undefined,
          transitionDelay: !instant && delayMs ? `${delayMs}ms` : undefined,
        }}
      >
        {ODO_DIGITS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </span>
    </span>
  );
});

function renderOdometerSegment(
  text: string,
  keyPrefix: string,
  fromRight = true,
  isPrimingRoll = false
) {
  const chars = text.split('');
  let digitIdxFromRight = 0;
  const digitOrder = new Array<number>(chars.length).fill(-1);
  if (fromRight) {
    for (let i = chars.length - 1; i >= 0; i--) {
      if (chars[i] >= '0' && chars[i] <= '9') {
        digitOrder[i] = digitIdxFromRight++;
      }
    }
  } else {
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] >= '0' && chars[i] <= '9') {
        digitOrder[i] = i;
      }
    }
  }

  return chars.map((ch, idx) => {
    const isDigit = ch >= '0' && ch <= '9';
    if (!isDigit) {
      const staticKey = fromRight ? `${keyPrefix}-sep-${chars.length - 1 - idx}` : `${keyPrefix}-sep-${idx}`;
      return (
        <span key={staticKey} aria-hidden="true">
          {ch}
        </span>
      );
    }
    const place = digitOrder[idx];
    const targetDigit = Number(ch);
    // On mount or tab activation, prime digits 2 ticks below target so reels settle smoothly into place
    const primedDigit =
      isPrimingRoll && (fromRight ? place < 4 : true)
        ? (targetDigit + 8) % 10
        : targetDigit;
    const delayMs = fromRight ? Math.min(place, 5) * 24 : Math.min(place, 2) * 18;
    return (
      <OdometerDigit
        key={`${keyPrefix}-p${place}`}
        digit={primedDigit}
        delayMs={delayMs}
        instant={isPrimingRoll}
      />
    );
  });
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
  animate = false,
  showDeltaBadge = false,
  className,
  centsClassName,
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const tabActivationWave = useContext(TabActivationContext);
  const safeVal = Number.isFinite(value) ? value : 0;
  const absVal = Math.abs(safeVal);
  const useOdometer = animate && !prefersReducedMotion;

  // Prime a crisp 2-tick odometer settle-in on initial mount and each tab activation
  const [isPrimingRoll, setIsPrimingRoll] = useState<boolean>(() => useOdometer);

  useLayoutEffect(() => {
    if (!useOdometer) {
      setIsPrimingRoll(false);
      return;
    }
    setIsPrimingRoll(true);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setIsPrimingRoll(false);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [tabActivationWave, useOdometer]);

  const prevValRef = useRef<number>(safeVal);
  const [deltaFlash, setDeltaFlash] = useState<{ key: number; diff: number } | null>(null);

  useEffect(() => {
    const prev = prevValRef.current;
    prevValRef.current = safeVal;
    if (!animate || !showDeltaBadge || prefersReducedMotion) {
      setDeltaFlash(null);
      return;
    }
    const diff = safeVal - prev;
    if (Math.abs(diff) < 0.01) return;
    const nextKey = Date.now();
    setDeltaFlash({ key: nextKey, diff });
    const timer = window.setTimeout(() => {
      setDeltaFlash((cur) => (cur && cur.key === nextKey ? null : cur));
    }, 1700);
    return () => {
      window.clearTimeout(timer);
      setDeltaFlash((cur) => (cur && cur.key === nextKey ? null : cur));
    };
  }, [safeVal, animate, showDeltaBadge, prefersReducedMotion]);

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
  const fullAccessibleLabel = `${prefix}$${formatted}`;

  return (
    <span
      className={clsx('relative kpi-hero tabular-nums whitespace-nowrap inline-flex items-baseline', className)}
    >
      {useOdometer ? (
        <>
          <span className="sr-only">{fullAccessibleLabel}</span>
          <span className="inline-flex items-baseline select-none" aria-hidden="true">
            <span>{prefix}$</span>
            {renderOdometerSegment(wholePart, 'w', true, isPrimingRoll)}
          </span>
          {showCents && centsPart && (
            <span
              aria-hidden="true"
              className={clsx(
                'opacity-65 text-[0.72em] font-medium inline-flex items-baseline select-none',
                hideCentsMobile && 'hidden sm:inline-flex',
                centsClassName
              )}
            >
              {renderOdometerSegment(centsPart, 'c', false, isPrimingRoll)}
            </span>
          )}
        </>
      ) : (
        <>
          <span>
            {prefix}${wholePart}
          </span>
          {showCents && centsPart && (
            <span
              className={clsx(
                'opacity-65 text-[0.72em] font-medium',
                hideCentsMobile && 'hidden sm:inline',
                centsClassName
              )}
            >
              {centsPart}
            </span>
          )}
        </>
      )}

      {deltaFlash && (
        <span
          key={deltaFlash.key}
          aria-hidden="true"
          className={clsx(
            'pf-delta-pop pointer-events-none absolute -top-4 right-0 text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-[4px] border shadow-xs',
            deltaFlash.diff > 0
              ? 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)]'
              : 'bg-[var(--pf-neg-bg)] border-[var(--pf-neg)]/30 text-[var(--pf-neg-ink)]'
          )}
        >
          {formatCompactBalance(deltaFlash.diff, true)}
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
