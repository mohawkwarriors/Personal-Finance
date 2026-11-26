import React, { useState } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import {
  LayoutGrid,
  TrendingUp,
  Wallet,
  CreditCard,
  MoreHorizontal,
  PiggyBank,
  LineChart,
  ArrowDownLeft,
  Home,
  Sparkles,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import { AppTabId } from '../types';
import type { SidebarTabBalanceMap } from './DesktopSidebar';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { SPRING_PILL, SPRING_SHEET, BACKDROP_ENTER, EXIT_FAST, EASE_EXPRESSIVE } from '../lib/motionConfig';

interface MobileBottomNavProps {
  activeTab: AppTabId;
  visibleTabs: { id: AppTabId; label: string }[];
  tabBalances?: SidebarTabBalanceMap;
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
      return <LineChart className={className} />;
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

export const MobileBottomNav: React.FC<MobileBottomNavProps> = React.memo(function MobileBottomNav({
  activeTab,
  visibleTabs,
  tabBalances,
  onSelectTab,
}) {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreSheetRef = useModalBehavior(isMoreOpen, () => setIsMoreOpen(false));

  const primaryTabs = visibleTabs.filter((t) => PRIMARY_TAB_IDS.includes(t.id));
  const secondaryTabs = visibleTabs.filter((t) => !PRIMARY_TAB_IDS.includes(t.id));
  const isSecondaryActive = secondaryTabs.some((t) => t.id === activeTab);

  return (
    <>
      {/* Secondary "More" Sheet */}
      <AnimatePresence>
        {isMoreOpen && (
          <motion.div
            ref={moreSheetRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: BACKDROP_ENTER }}
            exit={{ opacity: 0, transition: EXIT_FAST }}
            onClick={() => setIsMoreOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="More Sections"
            className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-xs md:hidden flex items-end"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0, transition: SPRING_SHEET }}
              exit={{ y: '100%', transition: EXIT_FAST }}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-t-[16px] border-t border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-[var(--pf-ink)] p-4 pb-safe shadow-2xl"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--pf-ink-muted)]/30 mx-auto mb-3.5" />
              <div className="flex items-center justify-between mb-3 px-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                  More Sections
                </span>
                <button
                  type="button"
                  onClick={() => setIsMoreOpen(false)}
                  className="pf-pressable p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[6px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
                  aria-label="Close sections menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 pb-2">
                {secondaryTabs.map((tab, idx) => {
                  const active = activeTab === tab.id;
                  const bal = tabBalances?.[tab.id];
                  return (
                    <motion.button
                      key={tab.id}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: { duration: 0.2, delay: idx * 0.024, ease: EASE_EXPRESSIVE },
                      }}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        onSelectTab(tab.id);
                        setIsMoreOpen(false);
                      }}
                      className={clsx(
                        'pf-pressable flex items-center justify-between gap-2 px-3 py-3 min-h-[44px] rounded-[8px] border text-left transition-colors cursor-pointer',
                        active
                          ? 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border-[var(--pf-accent)]/40 font-semibold'
                          : 'bg-[var(--pf-surface-alt)] border-[var(--pf-border)] text-[var(--pf-ink)]'
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className={active ? 'text-[var(--pf-accent-ink)]' : 'text-[var(--pf-ink-muted)]'}>
                          {getTabIcon(tab.id, 'w-4 h-4')}
                        </span>
                        <span className="text-xs font-medium truncate">{tab.label}</span>
                      </span>
                      {bal && (
                        <span className="text-[11px] tabular-nums text-[var(--pf-ink-muted)] shrink-0">
                          {bal}
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Tab Bar (Mobile Only — Option A geometry + Option H/A semantic surfaces) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 inset-x-0 z-50 md:hidden border-t border-[var(--pf-border)] bg-[var(--pf-sidebar)]/92 backdrop-blur-xl px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom,0px),8px)]"
      >
        <LayoutGroup id="mobile-bottom-nav">
          <div className="flex items-center justify-around max-w-md mx-auto">
            {primaryTabs.map((tab) => {
              const active = !isMoreOpen && activeTab === tab.id;
              const shortLabel = tab.id === 'networth' ? 'Net Worth' : tab.label;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={activeTab === tab.id ? 'page' : undefined}
                  onClick={() => {
                    setIsMoreOpen(false);
                    onSelectTab(tab.id);
                  }}
                  className={clsx(
                    'pf-pressable relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-3 rounded-[6px] min-w-[58px] min-h-[44px] transition-colors cursor-pointer',
                    activeTab === tab.id ? 'text-[var(--pf-accent-ink)] font-semibold' : 'text-[var(--pf-ink-muted)]'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-bottom-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-[6px] -z-10 bg-[var(--pf-accent-bg)]"
                    />
                  )}
                  {getTabIcon(tab.id, 'w-[18px] h-[18px]')}
                  <span className="text-[10px] leading-tight">{shortLabel}</span>
                </button>
              );
            })}

            {secondaryTabs.length > 0 && (
              <button
                type="button"
                aria-expanded={isMoreOpen}
                aria-haspopup="dialog"
                onClick={() => setIsMoreOpen((v) => !v)}
                className={clsx(
                  'pf-pressable relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-3 rounded-[6px] min-w-[58px] min-h-[44px] transition-colors cursor-pointer',
                  isSecondaryActive || isMoreOpen
                    ? 'text-[var(--pf-accent-ink)] font-semibold'
                    : 'text-[var(--pf-ink-muted)]'
                )}
              >
                {(isSecondaryActive || isMoreOpen) && (
                  <motion.span
                    layoutId="mobile-bottom-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-[6px] -z-10 bg-[var(--pf-accent-bg)]"
                  />
                )}
                <MoreHorizontal className="w-[18px] h-[18px]" />
                <span className="text-[10px] leading-tight">More</span>
              </button>
            )}
          </div>
        </LayoutGroup>
      </nav>
    </>
  );
});
