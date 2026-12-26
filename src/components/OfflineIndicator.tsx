import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WifiOff } from 'lucide-react';
import { SPRING_SNAPPY, EXIT_FAST } from '../lib/motionConfig';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 14, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
          exit={{ opacity: 0, y: 8, scale: 0.96, transition: EXIT_FAST }}
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] md:bottom-4 left-3 md:left-[76px] lg:left-[272px] z-[60] flex items-center gap-2 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface)]/95 backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-[var(--pf-ochre-ink)] shadow-xl border border-[var(--pf-ochre)]/45 max-w-[calc(100vw-24px)]"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Offline — Reconnect to refresh live data</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
