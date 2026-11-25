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
  onDismiss: (id: string) => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toasts, colorMode, onDismiss }) => {
  const isLight = colorMode === 'light';

  return (
    <div
      className="fixed bottom-20 md:bottom-6 right-1/2 translate-x-1/2 md:translate-x-0 md:right-6 z-[90] flex flex-col items-center md:items-end gap-2 pointer-events-none"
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
              ? 'text-amber-500'
              : toast.tone === 'info'
                ? 'text-blue-500'
                : 'text-emerald-500';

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
              className={clsx(
                'pointer-events-auto flex items-center gap-2.5 px-3.5 py-2 rounded-full border backdrop-blur-xl text-xs font-medium shadow-lg cursor-pointer',
                isLight
                  ? 'bg-white/90 border-black/[0.08] text-zinc-900 shadow-[0_10px_30px_-6px_rgba(0,0,0,0.12)]'
                  : 'bg-[#18181B]/90 border-white/[0.1] text-zinc-100 shadow-[0_10px_30px_-6px_rgba(0,0,0,0.65)]'
              )}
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
