import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import clsx from 'clsx';
import { twMerge } from 'tailwind-merge';
import { getPrefersReducedMotion } from '../lib/motionConfig';
import { GraphControlTone, resolveGraphControlTone } from '../cardDesignRules';

export interface SegmentedPillOption<T extends string> {
  id: T;
  label: React.ReactNode;
  /** Optional compact label shown on narrow containers / mobile (e.g. "1M" vs "Live (1M)") */
  shortLabel?: React.ReactNode;
  /** Optional class applied to the label span (e.g. "hidden @card-wide:inline" for icon-only narrow mode) */
  labelClassName?: string;
  /** Optional leading icon rendered inside the segment */
  icon?: React.ReactNode;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export interface SegmentedPillControlProps<T extends string> {
  options: readonly SegmentedPillOption<T>[];
  value: T;
  onChange: (value: NoInfer<T>) => void;
  /**
   * Semantic tone matching the host graph's primary series color.
   * Automatically adapts across Dark Mode & Light Mode with AA+ contrast.
   */
  tone?: GraphControlTone;
  /**
   * Optional raw color token or hex stroke (e.g. `#10B981`, `var(--pf-pos)`, `themeStroke`)
   * resolved automatically to its matching GraphControlTone.
   */
  accentColor?: string;
  /**
   * @deprecated All graph controls now share one locked Option D height (`28px` desktop / `32px` mobile).
   * Retained for backward compatibility.
   */
  size?: 'xs' | 'sm' | 'md';
  /**
   * @deprecated All graph controls now use the canonical Option D Soft Tonal Tint surface.
   * Retained for backward compatibility.
   */
  variant?: 'surface' | 'dark' | 'accent';
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string;
  /** Optional semantics mode: 'tabs' switches ARIA roles to tablist/tab/aria-selected */
  roleMode?: 'group' | 'tabs';
}

/**
 * Canonical Uniform Graph Segmented Slider (Option D — Soft Tonal Tint).
 *
 * Governed by `CARD_DESIGN_RULES.graphControls`:
 * - Borderless recessed ghost track (`var(--pf-control-track)`)
 * - Locked uniform height: `h-8 sm:h-7` (32px mobile touch target / 28px desktop)
 * - Smooth GPU-translated sliding tonal thumb matched to the graph's primary color
 * - Zero extra React re-renders; ResizeObserver keeps thumb locked across responsive label swaps
 */
function SegmentedPillControlInner<T extends string>({
  options,
  value,
  onChange,
  tone,
  accentColor,
  className,
  buttonClassName,
  ariaLabel,
  roleMode = 'group',
}: SegmentedPillControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const hasMeasuredRef = useRef(false);

  const resolvedTone: GraphControlTone = tone ?? resolveGraphControlTone(accentColor, 'blue');

  const measureIndicator = useCallback(
    (animate: boolean) => {
      const el = indicatorRef.current;
      const activeBtn = buttonRefs.current.get(value);
      if (!el || !activeBtn || activeBtn.offsetWidth <= 0) {
        if (el) el.style.opacity = '0';
        return;
      }

      const shouldAnimate = animate && hasMeasuredRef.current && !getPrefersReducedMotion();
      hasMeasuredRef.current = true;
      el.style.transition = shouldAnimate
        ? 'transform 200ms cubic-bezier(0.2, 0.9, 0.2, 1), width 200ms cubic-bezier(0.2, 0.9, 0.2, 1)'
        : 'none';
      el.style.width = `${activeBtn.offsetWidth}px`;
      el.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
      el.style.opacity = '1';
    },
    [value]
  );

  useLayoutEffect(() => {
    measureIndicator(true);
  }, [measureIndicator, options]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      measureIndicator(false);
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [measureIndicator]);

  const handleGroupKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const enabled = options.filter((o) => !o.disabled);
    if (enabled.length < 2) return;
    const idx = enabled.findIndex((o) => o.id === value);
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = enabled.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const target = enabled[nextIdx];
      onChange(target.id);
      buttonRefs.current.get(target.id)?.focus();
    }
  };

  const isTabs = roleMode === 'tabs';

  return (
    <div
      ref={containerRef}
      role={isTabs ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      onKeyDown={handleGroupKeyDown}
      data-pf-graph-control="segmented"
      data-pf-tone={resolvedTone}
      className={clsx(
        'relative inline-flex items-center gap-0.5 p-0.5 h-8 sm:h-7 rounded-full bg-[var(--pf-control-track)] select-none shrink-0',
        className
      )}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className="absolute top-0.5 bottom-0.5 left-0 pointer-events-none z-0 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-[0_1px_2px_rgba(0,0,0,0.14)]"
        style={{ opacity: 0 }}
      />

      {options.map((opt) => {
        const isActive = opt.id === value;
        const hasShortLabel = opt.shortLabel !== undefined;
        const isPrimitiveLabel = typeof opt.label === 'string' || typeof opt.label === 'number';
        const isPrimitiveShort = typeof opt.shortLabel === 'string' || typeof opt.shortLabel === 'number';
        return (
          <button
            key={opt.id}
            ref={(el) => {
              if (el) buttonRefs.current.set(opt.id, el);
              else buttonRefs.current.delete(opt.id);
            }}
            type="button"
            role={isTabs ? 'tab' : undefined}
            tabIndex={isTabs ? (isActive ? 0 : -1) : undefined}
            disabled={opt.disabled}
            aria-selected={isTabs ? isActive : undefined}
            aria-pressed={isTabs ? undefined : isActive}
            aria-label={opt.ariaLabel}
            title={opt.title}
            onClick={() => onChange(opt.id)}
            className={twMerge(clsx(
              'pf-pressable relative z-10 h-7 sm:h-6 px-2 sm:px-2.5 inline-flex items-center justify-center gap-1 rounded-full text-[11px] sm:text-[11.5px] leading-none font-medium whitespace-nowrap cursor-pointer tabular-nums transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed',
              isActive
                ? 'text-[var(--pf-ink)] font-semibold'
                : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]',
              buttonClassName
            ))}
          >
            {opt.icon && <span className="inline-flex items-center shrink-0">{opt.icon}</span>}
            {hasShortLabel ? (
              <>
                <span
                  className={clsx(
                    'relative z-10 @card-std:hidden',
                    !isPrimitiveShort && 'inline-flex items-center gap-1'
                  )}
                >
                  {opt.shortLabel}
                </span>
                <span
                  className={clsx(
                    'relative z-10 hidden',
                    isPrimitiveLabel ? '@card-std:inline' : '@card-std:inline-flex items-center gap-1',
                    opt.labelClassName
                  )}
                >
                  {opt.label}
                </span>
              </>
            ) : (
              <span
                className={clsx(
                  'relative z-10',
                  !isPrimitiveLabel && 'inline-flex items-center gap-1',
                  opt.labelClassName
                )}
              >
                {opt.label}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const SegmentedPillControl = React.memo(
  SegmentedPillControlInner
) as typeof SegmentedPillControlInner;

export interface GraphToggleChipProps {
  pressed: boolean;
  onClick: () => void;
  tone?: GraphControlTone;
  accentColor?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  title?: string;
  ariaLabel?: string;
  ariaExpanded?: boolean;
  className?: string;
}

/**
 * Companion Boolean Toggle Chip for Graph Headers (e.g. `Average`, `Options`, `Tune`).
 * Locked to the exact same `h-8 sm:h-7` height, `rounded-full` capsule geometry, and Option D2
 * Monochrome Elevated surface system as `SegmentedPillControl` so adjacent controls align seamlessly.
 */
export const GraphToggleChip: React.FC<GraphToggleChipProps> = React.memo(function GraphToggleChip({
  pressed,
  onClick,
  tone,
  accentColor,
  icon,
  children,
  title,
  ariaLabel,
  ariaExpanded,
  className,
}) {
  const resolvedTone: GraphControlTone = tone ?? resolveGraphControlTone(accentColor, 'blue');
  const iconOnly = children === undefined || children === null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-expanded={ariaExpanded}
      aria-label={ariaLabel}
      title={title}
      data-pf-graph-control="chip"
      data-pf-tone={resolvedTone}
      className={clsx(
        'pf-pressable h-8 sm:h-7 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-[11.5px] leading-none whitespace-nowrap cursor-pointer select-none shrink-0 border transition-colors duration-150',
        iconOnly ? 'w-8 sm:w-7 px-0' : 'px-2.5',
        pressed
          ? 'bg-[var(--pf-surface)] border-[var(--pf-border-strong)] text-[var(--pf-ink)] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
          : 'bg-[var(--pf-control-track)] border-transparent text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] font-medium',
        className
      )}
    >
      {icon && <span className="inline-flex items-center shrink-0">{icon}</span>}
      {typeof children === 'string' || typeof children === 'number' ? (
        <span>{children}</span>
      ) : (
        children
      )}
    </button>
  );
});
