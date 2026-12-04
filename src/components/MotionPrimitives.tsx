import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sun, Moon } from 'lucide-react';
import clsx from 'clsx';
import {
  COLLAPSE_ENTER,
  EXIT_FAST,
  SPRING_POPOVER,
  SPRING_SNAPPY,
} from '../lib/motionConfig';

/**
 * Shared Sun <-> Moon rotational spring crossfade (M6).
 * Keeps identical motion feel across Desktop Sidebar & Mobile Header.
 */
export const ThemeModeIcon: React.FC<{
  colorMode: 'dark' | 'light';
  className?: string;
}> = React.memo(function ThemeModeIcon({ colorMode, className = 'w-3.5 h-3.5' }) {
  return (
    <span className={clsx('relative inline-flex items-center justify-center shrink-0', className)}>
      <AnimatePresence mode="wait" initial={false}>
        {colorMode === 'dark' ? (
          <motion.span
            key="sun"
            initial={{ opacity: 0, rotate: -65, scale: 0.65 }}
            animate={{ opacity: 1, rotate: 0, scale: 1, transition: SPRING_SNAPPY }}
            exit={{ opacity: 0, rotate: 65, scale: 0.65, transition: EXIT_FAST }}
            className="inline-flex items-center justify-center"
          >
            <Sun className={className} />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ opacity: 0, rotate: 65, scale: 0.65 }}
            animate={{ opacity: 1, rotate: 0, scale: 1, transition: SPRING_SNAPPY }}
            exit={{ opacity: 0, rotate: -65, scale: 0.65, transition: EXIT_FAST }}
            className="inline-flex items-center justify-center"
          >
            <Moon className={className} />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
});

/**
 * Smooth inline vertical expand/collapse wrapper (M7 & M11).
 * Animates height `0 <-> auto` + opacity with unified `COLLAPSE_ENTER` / `EXIT_FAST`.
 */
export const CollapsibleTray: React.FC<{
  isOpen: boolean;
  className?: string;
  onOpenComplete?: () => void;
  children: React.ReactNode;
}> = ({ isOpen, className, onOpenComplete, children }) => (
  <AnimatePresence initial={false}>
    {isOpen && (
      <motion.div
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: 'auto', opacity: 1, transition: COLLAPSE_ENTER }}
        exit={{ height: 0, opacity: 0, transition: EXIT_FAST }}
        onAnimationComplete={() => {
          if (isOpen) onOpenComplete?.();
        }}
        className={clsx('overflow-hidden', className)}
      >
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);

/**
 * Smooth inline horizontal chip reveal (M11) for contextual toolbar chips
 * (e.g., Goals `Reset` chip, Rentals `Confirm Delete | Cancel`).
 */
export const InlineChipReveal: React.FC<{
  show: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ show, className, children }) => (
  <AnimatePresence initial={false}>
    {show && (
      <motion.div
        initial={{ opacity: 0, scale: 0.92, width: 0 }}
        animate={{ opacity: 1, scale: 1, width: 'auto', transition: SPRING_SNAPPY }}
        exit={{ opacity: 0, scale: 0.92, width: 0, transition: EXIT_FAST }}
        className={clsx('overflow-hidden inline-flex items-center shrink-0', className)}
      >
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);

/**
 * Anchored popover menu transition (M8) used by Edit Mode Position & Icon pickers.
 */
export const MotionPopoverPanel: React.FC<{
  panelRef?: React.Ref<HTMLDivElement>;
  role?: string;
  ariaLabel?: string;
  style?: React.CSSProperties;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}> = ({ panelRef, role = 'listbox', ariaLabel, style, className, onClick, children }) => (
  <motion.div
    ref={panelRef}
    role={role}
    aria-label={ariaLabel}
    onClick={onClick}
    style={style}
    initial={{ opacity: 0, scale: 0.95, y: -4 }}
    animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_POPOVER }}
    exit={{ opacity: 0, scale: 0.96, y: -3, transition: EXIT_FAST }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Animated SVG Checkmark Completion Empty State (M16) used when "Needs Review"
 * or filtered views resolve cleanly to zero remaining items.
 */
export const AnimatedReviewedState: React.FC<{
  title: string;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}> = ({ title, subtitle, compact = false, className }) => (
  <motion.div
    initial={{ opacity: 0, y: 5, scale: 0.98 }}
    animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
    className={clsx(
      'flex flex-col items-center justify-center text-center gap-1',
      compact ? 'py-1.5' : 'py-5',
      className
    )}
  >
    {!compact && (
      <div className="w-8 h-8 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 flex items-center justify-center mb-0.5">
        <svg
          viewBox="0 0 24 24"
          className="w-4 h-4 text-[var(--pf-pos-ink)]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path className="pf-check-draw" d="M5 13l4 4L19 7" />
        </svg>
      </div>
    )}
    <div className="text-xs font-medium text-[var(--pf-ink-sec)]">{title}</div>
    {subtitle && !compact && (
      <div className="text-[11px] text-[var(--pf-ink-muted)]">{subtitle}</div>
    )}
  </motion.div>
);
