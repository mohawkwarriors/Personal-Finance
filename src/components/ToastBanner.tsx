import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import clsx from 'clsx';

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
}

export const ToastBanner: React.FC<ToastBannerProps> = ({
  toasts,
  isEditMode = false,
  onDismiss,
}) => {
  return (
    <div
      className={clsx(
        'fixed right-1/2 translate-x-1/2 md:translate-x-0 md:right-6 z-[90] flex flex-col items-center md:items-end gap-2 pointer-events-none',
        isEditMode ? 'bottom-[136px] md:bottom-20' : 'bottom-20 md:bottom-6'
      )}
      aria-live="polite"
    >
      <AnimatePresence mode="popLayout">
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

          return (
            <motion.button
              key={toast.id}
              type="button"
              layout
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onClick={() => onDismiss(toast.id)}
              className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2 rounded-[8px] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]/95 text-[var(--pf-ink)] backdrop-blur-xl text-xs font-medium shadow-lg cursor-pointer"
            >
              <Icon className={clsx('w-3.5 h-3.5 shrink-0', iconColor)} />
              <span>{toast.message}</span>
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
