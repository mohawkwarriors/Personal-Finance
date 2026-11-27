import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, LayoutGroup } from 'framer-motion';
import {
  LayoutGrid,
  TrendingUp,
  Wallet,
  CreditCard,
  PiggyBank,
  LineChart,
  ArrowDownLeft,
  Home,
  Sparkles,
} from 'lucide-react';
import clsx from 'clsx';
import { AppTabId } from '../types';
import type { SidebarTabBalanceMap } from './DesktopSidebar';
import { SPRING_PILL } from '../lib/motionConfig';

interface MobileBottomNavProps {
  activeTab: AppTabId;
  visibleTabs: { id: AppTabId; label: string }[];
  tabBalances?: SidebarTabBalanceMap;
  colorMode: 'dark' | 'light';
  onSelectTab: (tab: AppTabId) => void;
}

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

function getShortTabLabel(tab: { id: AppTabId; label: string }): string {
  switch (tab.id) {
    case 'networth':
      return 'Net Worth';
    case 'rentals':
      return 'Rentals';
    default:
      return tab.label;
  }
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = React.memo(function MobileBottomNav({
  activeTab,
  visibleTabs,
  onSelectTab,
}) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Partial<Record<AppTabId, HTMLButtonElement | null>>>({});
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    updateScrollEdges();
    el.addEventListener('scroll', updateScrollEdges, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollEdges);
      ro.observe(el);
    }
    return () => {
      el.removeEventListener('scroll', updateScrollEdges);
      ro?.disconnect();
    };
  }, [updateScrollEdges, visibleTabs.length]);

  // Keep the active tab smoothly centered in the scrollable bottom bar (including after page swipes or in-card jumps)
  useEffect(() => {
    const activeBtn = buttonRefs.current[activeTab];
    if (!activeBtn) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    activeBtn.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeTab]);

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      data-no-tab-swipe="true"
      className="fixed bottom-0 inset-x-0 z-50 md:hidden border-t border-[var(--pf-border)] bg-[var(--pf-sidebar)]/94 backdrop-blur-xl pt-1.5 pb-[max(env(safe-area-inset-bottom,0px),8px)]"
    >
      <div className="relative">
        {/* Subtle left/right edge fade indicators when additional tabs can be scrolled */}
        <div
          aria-hidden="true"
          className={clsx(
            'pointer-events-none absolute inset-y-0 left-0 w-7 z-20 transition-opacity duration-200 bg-gradient-to-r from-[var(--pf-sidebar)] to-transparent',
            canScrollLeft ? 'opacity-100' : 'opacity-0'
          )}
        />
        <div
          aria-hidden="true"
          className={clsx(
            'pointer-events-none absolute inset-y-0 right-0 w-7 z-20 transition-opacity duration-200 bg-gradient-to-l from-[var(--pf-sidebar)] to-transparent',
            canScrollRight ? 'opacity-100' : 'opacity-0'
          )}
        />

        <LayoutGroup id="mobile-bottom-nav">
          <div
            ref={scrollContainerRef}
            data-no-tab-swipe="true"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar touch-pan-x snap-x snap-proximity px-2"
          >
            {visibleTabs.map((tab) => {
              const active = activeTab === tab.id;
              const shortLabel = getShortTabLabel(tab);
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    buttonRefs.current[tab.id] = node;
                  }}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectTab(tab.id)}
                  className={clsx(
                    'pf-pressable relative shrink-0 snap-center flex flex-col items-center justify-center gap-0.5 py-1.5 px-2.5 rounded-[8px] min-w-[68px] min-h-[48px] transition-colors cursor-pointer',
                    active ? 'text-[var(--pf-accent-ink)] font-semibold' : 'text-[var(--pf-ink-muted)]'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-bottom-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-[8px] -z-10 bg-[var(--pf-accent-bg)]"
                    />
                  )}
                  {getTabIcon(tab.id, 'w-[18px] h-[18px] shrink-0')}
                  <span className="text-[10px] leading-tight whitespace-nowrap">{shortLabel}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>
    </nav>
  );
});
