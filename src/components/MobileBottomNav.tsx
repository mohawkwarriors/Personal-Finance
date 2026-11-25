import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutGrid, TrendingUp, Wallet, CreditCard, MoreHorizontal,
  PiggyBank, Landmark, ArrowDownLeft, Home, Sparkles, X
} from 'lucide-react';
import clsx from 'clsx';
import { AppTabId } from './CommandPalette';

interface MobileBottomNavProps {
  activeTab: AppTabId;
  visibleTabs: { id: AppTabId; label: string }[];
  colorMode: 'dark' | 'light';
  onSelectTab: (tab: AppTabId) => void;
}

const PRIMARY_TAB_IDS: AppTabId[] = ['overview', 'networth', 'cash', 'spending'];

function getTabIcon(id: AppTabId, className = 'w-4 h-4') {
  switch (id) {
    case 'overview':
      return <LayoutGrid className={className} />;
    case 'networth':
      return <TrendingUp className={className} />;
    case 'cash':
      return <Wallet className={className} />;
    case 'spending':
      return <CreditCard className={className} />;
    case 'investments':
      return <Landmark className={className} />;
    case 'retirement':
      return <PiggyBank className={className} />;
    case 'income':
      return <ArrowDownLeft className={className} />;
    case 'rentals':
      return <Home className={className} />;
    case 'zakat':
      return <Sparkles className={className} />;
    default:
      return <LayoutGrid className={className} />;
  }
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  visibleTabs,
  colorMode,
  onSelectTab,
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const isLight = colorMode === 'light';

  const primaryTabs = visibleTabs.filter((t) => PRIMARY_TAB_IDS.includes(t.id));
  const secondaryTabs = visibleTabs.filter((t) => !PRIMARY_TAB_IDS.includes(t.id));
  const isSecondaryActive = secondaryTabs.some((t) => t.id === activeTab);

  return (
    <>
      {/* Secondary "More" Sheet */}
      <AnimatePresence>
        {isMoreOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMoreOpen(false)}
            className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-xs md:hidden flex items-end"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className={clsx(
                'w-full rounded-t-3xl border-t p-4 pb-safe shadow-2xl',
                isLight
                  ? 'bg-white border-black/[0.08] text-zinc-900'
                  : 'bg-[#141417] border-white/[0.08] text-zinc-100'
              )}
            >
              <div className="w-10 h-1 rounded-full bg-zinc-500/30 mx-auto mb-4" />
              <div className="flex items-center justify-between mb-3 px-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  More Sections
                </span>
                <button
                  type="button"
                  onClick={() => setIsMoreOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  aria-label="Close sections menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 pb-2">
                {secondaryTabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(tab.id);
                        setIsMoreOpen(false);
                      }}
                      className={clsx(
                        'flex items-center gap-2.5 px-3.5 py-3 rounded-2xl border text-left transition-colors cursor-pointer',
                        active
                          ? isLight
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white/[0.1] text-white border-white/[0.15]'
                          : isLight
                            ? 'bg-zinc-50 border-black/[0.06] text-zinc-700'
                            : 'bg-[#1B1B1F] border-white/[0.06] text-zinc-300'
                      )}
                    >
                      <span className={active ? 'text-emerald-400' : 'text-zinc-400'}>
                        {getTabIcon(tab.id, 'w-4 h-4')}
                      </span>
                      <span className="text-xs font-medium truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Frosted Glass Bottom Tab Bar (Mobile Only) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className={clsx(
          'fixed bottom-0 inset-x-0 z-50 md:hidden border-t backdrop-blur-xl px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom,0px),8px)]',
          isLight
            ? 'bg-white/88 border-black/[0.07]'
            : 'bg-[#09090B]/88 border-white/[0.07]'
        )}
      >
        <div className="flex items-center justify-around max-w-md mx-auto">
          {primaryTabs.map((tab) => {
            const active = activeTab === tab.id;
            const shortLabel = tab.id === 'networth' ? 'Net Worth' : tab.label;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  onSelectTab(tab.id);
                }}
                className={clsx(
                  'relative flex flex-col items-center justify-center gap-0.5 py-1 px-3 rounded-xl min-w-[58px] transition-colors cursor-pointer',
                  active
                    ? isLight
                      ? 'text-zinc-950'
                      : 'text-white'
                    : 'text-zinc-500'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-bottom-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={clsx(
                      'absolute inset-0 rounded-xl -z-10',
                      isLight ? 'bg-zinc-200/70' : 'bg-white/[0.08]'
                    )}
                  />
                )}
                {getTabIcon(tab.id, 'w-[18px] h-[18px]')}
                <span className="text-[10px] font-medium leading-tight">{shortLabel}</span>
              </button>
            );
          })}

          {secondaryTabs.length > 0 && (
            <button
              type="button"
              onClick={() => setIsMoreOpen((v) => !v)}
              className={clsx(
                'relative flex flex-col items-center justify-center gap-0.5 py-1 px-3 rounded-xl min-w-[58px] transition-colors cursor-pointer',
                isSecondaryActive || isMoreOpen
                  ? isLight
                    ? 'text-zinc-950'
                    : 'text-white'
                  : 'text-zinc-500'
              )}
            >
              {(isSecondaryActive || isMoreOpen) && (
                <span
                  className={clsx(
                    'absolute inset-0 rounded-xl -z-10',
                    isLight ? 'bg-zinc-200/70' : 'bg-white/[0.08]'
                  )}
                />
              )}
              <MoreHorizontal className="w-[18px] h-[18px]" />
              <span className="text-[10px] font-medium leading-tight">More</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
};
