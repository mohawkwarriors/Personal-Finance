import React, { useLayoutEffect, useRef } from 'react';
import clsx from 'clsx';
import { getPrefersReducedMotion } from '../lib/motionConfig';

export interface SegmentedPillOption<T extends string> {
  id: T;
  label: string;
  title?: string;
}

interface SegmentedPillControlProps<T extends string> {
  options: readonly SegmentedPillOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'surface' | 'dark' | 'accent';
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string;
}

/**
 * Reusable spring-animated segmented control using a purely local GPU-translated
 * pill indicator updated via ref in useLayoutEffect (zero extra React re-renders
 * and zero global Framer Motion ProjectionNodes across keep-alive tabs).
 */
function SegmentedPillControlInner<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  variant = 'surface',
  className,
  buttonClassName,
  ariaLabel,
}: SegmentedPillControlProps<T>) {
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const hasMeasuredRef = useRef(false);

  useLayoutEffect(() => {
    const el = indicatorRef.current;
    const activeBtn = buttonRefs.current.get(value);
    if (!el || !activeBtn || activeBtn.offsetWidth <= 0) {
      if (el) el.style.opacity = '0';
      return;
    }

    const shouldAnimate = hasMeasuredRef.current && !getPrefersReducedMotion();
    hasMeasuredRef.current = true;
    el.style.transition = shouldAnimate
      ? 'transform 280ms cubic-bezier(0.34, 1.28, 0.64, 1), width 280ms cubic-bezier(0.34, 1.28, 0.64, 1)'
      : 'none';
    el.style.width = `${activeBtn.offsetWidth}px`;
    el.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
    el.style.opacity = '1';
  }, [value, options]);

  const containerStyle =
    variant === 'dark'
      ? 'bg-[#18181B] border border-white/[0.07] rounded-lg p-0.5'
      : 'bg-[var(--pf-surface)] border border-[var(--pf-border)] rounded-[6px] p-0.5';

  const pillStyle =
    variant === 'accent'
      ? 'bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 rounded-[5px]'
      : variant === 'dark'
        ? 'bg-zinc-800 rounded-md shadow-xs'
        : 'bg-[var(--pf-active-bg)] border border-[var(--pf-border-strong)] rounded-[4px]';

  const paddingStyle =
    size === 'xs'
      ? 'min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 text-[11px]'
      : size === 'md'
        ? 'min-h-[40px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 text-xs'
        : 'min-h-[40px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 text-xs';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={clsx('relative inline-flex items-center gap-0.5 select-none', containerStyle, className)}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className={clsx('absolute top-0.5 bottom-0.5 left-0 pointer-events-none z-0', pillStyle)}
        style={{ opacity: 0 }}
      />

      {options.map((opt) => {
        const isActive = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              if (el) buttonRefs.current.set(opt.id, el);
              else buttonRefs.current.delete(opt.id);
            }}
            type="button"
            aria-pressed={isActive}
            title={opt.title}
            onClick={() => onChange(opt.id)}
            className={clsx(
              'pf-pressable relative z-10 font-medium cursor-pointer tabular-nums transition-colors duration-150 rounded-md',
              paddingStyle,
              isActive
                ? variant === 'accent'
                  ? 'text-[var(--pf-accent-ink)] font-semibold'
                  : variant === 'dark'
                    ? 'text-[#F4F4F5] font-semibold'
                    : 'text-[var(--pf-active-ink)] font-semibold'
                : variant === 'dark'
                  ? 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]',
              buttonClassName
            )}
          >
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export const SegmentedPillControl = React.memo(SegmentedPillControlInner) as typeof SegmentedPillControlInner;
