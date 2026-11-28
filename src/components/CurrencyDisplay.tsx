import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { usePrefersReducedMotion, CardRevealContext } from '../lib/motionConfig';

interface CurrencyDisplayProps {
  value: number;
  showSign?: 'auto' | 'always' | 'never';
  showCents?: boolean;
  /** When true, automatically hides .cents on < 640px screens for values >= $100,000 to prevent wrapping in 2-up mobile cards */
  compactLargeOnMobile?: boolean;
  /** When true, renders place-value keyed vertical odometer digit reels so changed digits and tab reveals roll smoothly */
  animate?: boolean;
  /** When true (e.g. during live pointer chart scrubbing), updates reels immediately without unmounting them */
  instant?: boolean;
  /** When true (with animate), flashes a compact zero-reflow delta badge when the value updates after mount */
  showDeltaBadge?: boolean;
  className?: string;
  centsClassName?: string;
}

// 20-digit unidirectional strip (0..9 repeated twice) so every digit 0..9 rolls 5 full slots
// in the exact same downward slot-machine direction without wrap discontinuities.
const ODO_DIGITS = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
] as const;

const ODO_ROLL_STEPS = 5;
const ODO_ROLL_DURATION_MS = 760;
const ODO_STEP_EM = 1.15;

const OdometerDigit: React.FC<{
  digit: number;
  rollWave: 'a' | 'b' | undefined;
  rollDelayMs: number;
  liveDelayMs: number;
  instant: boolean;
}> = React.memo(function OdometerDigit({
  digit,
  rollWave,
  rollDelayMs,
  liveDelayMs,
  instant,
}) {
  const toTransform = `translate3d(0, -${digit * ODO_STEP_EM}em, 0)`;
  const fromTransform = `translate3d(0, -${(digit + ODO_ROLL_STEPS) * ODO_STEP_EM}em, 0)`;

  return (
    <span className="pf-odo-slot" aria-hidden="true">
      <span className="pf-odo-phantom" aria-hidden="true">0</span>
      <span
        className="pf-odo-reel"
        data-odo-wave={instant ? undefined : rollWave}
        style={
          {
            transform: toTransform,
            transitionProperty: instant ? 'none' : undefined,
            transitionDelay: !instant && liveDelayMs ? `${liveDelayMs}ms` : undefined,
            '--odo-from': fromTransform,
            '--odo-to': toTransform,
            '--odo-delay': `${rollDelayMs}ms`,
          } as React.CSSProperties
        }
      >
        {ODO_DIGITS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </span>
    </span>
  );
});

function renderOdometerSegment(
  text: string,
  keyPrefix: string,
  fromRight: boolean,
  rollWave: 'a' | 'b' | undefined,
  baseDelayMs: number,
  instant: boolean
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
    const placeDelayMs = fromRight ? Math.min(place, 6) * 28 : Math.min(place, 2) * 22;
    const liveDelayMs = fromRight ? Math.min(place, 5) * 18 : 0;
    return (
      <OdometerDigit
        key={`${keyPrefix}-p${place}`}
        digit={targetDigit}
        rollWave={rollWave}
        rollDelayMs={baseDelayMs + placeDelayMs}
        liveDelayMs={liveDelayMs}
        instant={instant}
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
  instant = false,
  showDeltaBadge = false,
  className,
  centsClassName,
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const { wave: cardRevealWave, delayMs: cardRevealDelayMs } = useContext(CardRevealContext);
  const safeVal = Number.isFinite(value) ? value : 0;
  const absVal = Math.abs(safeVal);
  const useOdometer = animate && !prefersReducedMotion;

  // Track transient active roll wave so keyframe roll plays once per card reveal and then
  // clears, allowing subsequent live value updates (and newly added digit places like $999 -> $1,000)
  // to smoothly transition without replaying a 5-slot roll.
  const settledWaveRef = useRef<number>(0);
  const [activeRollWave, setActiveRollWave] = useState<number>(() =>
    useOdometer && !instant && cardRevealWave > 0 ? cardRevealWave : 0
  );

  useLayoutEffect(() => {
    if (!useOdometer || cardRevealWave <= 0) {
      settledWaveRef.current = 0;
      setActiveRollWave(0);
      return;
    }
    if (instant) {
      // Cancel any in-flight reveal roll immediately so mouseLeave after an early scrub never replays
      settledWaveRef.current = cardRevealWave;
      setActiveRollWave(0);
      return;
    }
    if (settledWaveRef.current === cardRevealWave) {
      return;
    }
    setActiveRollWave(cardRevealWave);
    const settleMs = cardRevealDelayMs + 6 * 28 + ODO_ROLL_DURATION_MS + 90;
    const timer = window.setTimeout(() => {
      settledWaveRef.current = cardRevealWave;
      setActiveRollWave((cur) => (cur === cardRevealWave ? 0 : cur));
    }, settleMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [cardRevealWave, cardRevealDelayMs, useOdometer, instant]);

  const rollWaveAttr: 'a' | 'b' | undefined =
    useOdometer && !instant && activeRollWave > 0 ? (activeRollWave % 2 === 1 ? 'a' : 'b') : undefined;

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
            {renderOdometerSegment(wholePart, 'w', true, rollWaveAttr, cardRevealDelayMs, instant)}
          </span>
          {showCents && centsPart && (
            <span
              aria-hidden="true"
              className={clsx(
                !(centsClassName && /\bopacity-/.test(centsClassName)) && 'opacity-65',
                'text-[0.72em] font-medium items-baseline select-none',
                hideCentsMobile ? 'hidden sm:inline-flex' : 'inline-flex',
                centsClassName
              )}
            >
              {renderOdometerSegment(centsPart, 'c', false, rollWaveAttr, cardRevealDelayMs, instant)}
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
                !(centsClassName && /\bopacity-/.test(centsClassName)) && 'opacity-65',
                'text-[0.72em] font-medium',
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
            'pf-delta-pop hidden sm:inline-block pointer-events-none absolute left-full ml-2 top-1/2 -translate-y-1/2 whitespace-nowrap text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-[4px] border shadow-xs',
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
