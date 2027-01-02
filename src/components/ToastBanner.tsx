import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import clsx from 'clsx';
import { SPRING_SNAPPY, EXIT_FAST } from '../lib/motionConfig';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'success' | 'info' | 'warning';
}

interface ToastBannerProps {
  toasts: ToastItem[];
  colorMode: 'dark' | 'light';
  isEditMode?: boolean;
  onDismiss: (id: string) => void;
  onPauseToast?: (id: string) => void;
  onResumeToast?: (id: string) => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({
  toasts,
  onDismiss,
  onPauseToast,
  onResumeToast,
}) => {
  return (
    <div
      className={clsx(
        'fixed inset-x-3 md:inset-x-auto md:right-6 z-[210] flex flex-col items-center md:items-end gap-2 pointer-events-none',
        'bottom-[calc(76px+env(safe-area-inset-bottom,0px))] md:bottom-6'
      )}
      aria-live="polite"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {toasts.map((toast) => {
          const Icon =
            toast.tone === 'warning'
              ? AlertTriangle
              : toast.tone === 'info'
                ? Info
                : CheckCircle2;

          const iconColor =
            toast.tone === 'warning'
              ? 'text-[var(--pf-ochre-ink)]'
              : toast.tone === 'info'
                ? 'text-[var(--pf-accent-ink)]'
                : 'text-[var(--pf-pos-ink)]';

          const barColor =
            toast.tone === 'warning'
              ? 'bg-[var(--pf-ochre)]'
              : toast.tone === 'info'
                ? 'bg-[var(--pf-accent)]'
                : 'bg-[var(--pf-pos)]';

          return (
            <motion.button
              key={toast.id}
              layout
              type="button"
              initial={{ opacity: 0, y: 12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
              exit={{ opacity: 0, y: 6, scale: 0.96, transition: EXIT_FAST }}
              transition={{ layout: SPRING_SNAPPY }}
              onClick={() => onDismiss(toast.id)}
              onMouseEnter={() => onPauseToast?.(toast.id)}
              onMouseLeave={() => onResumeToast?.(toast.id)}
              onFocus={() => onPauseToast?.(toast.id)}
              onBlur={() => onResumeToast?.(toast.id)}
              aria-label={`Dismiss notification: ${toast.message}`}
              className="pf-toast-item pf-pressable pointer-events-auto relative overflow-hidden flex items-center gap-2.5 px-3.5 py-2 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]/95 text-[var(--pf-ink)] backdrop-blur-xl text-xs font-medium shadow-lg cursor-pointer"
            >
              <Icon className={clsx('w-3.5 h-3.5 shrink-0', iconColor)} />
              <span>{toast.message}</span>
              <span
                aria-hidden="true"
                className={clsx('pf-toast-drain absolute bottom-0 left-0 right-0 h-[2px]', barColor)}
              />
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
