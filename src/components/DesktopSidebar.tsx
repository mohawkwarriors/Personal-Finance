import React, { useLayoutEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutGrid,
  TrendingUp,
  Wallet,
  LineChart,
  PiggyBank,
  Home,
  Target,
  CreditCard,
  ArrowDownLeft,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Settings,
  Eye,
  EyeOff,
} from 'lucide-react';
import clsx from 'clsx';
import { AppTabId } from '../types';
import { BrandIcon } from './BrandIcon';
import { EXIT_FAST, getPrefersReducedMotion } from '../lib/motionConfig';

export interface SidebarTabBalanceMap {
  overview?: string;
  networth?: string;
  cash?: string;
  investments?: string;
  retirement?: string;
  rentals?: string;
  goals?: string;
  spending?: string;
  income?: string;
  zakat?: string;
}

interface DesktopSidebarProps {
  activeTab: AppTabId;
  visibleTabs: { id: AppTabId; label: string }[];
  allTabs?: { id: AppTabId; label: string }[];
  hiddenTabs?: AppTabId[];
  onToggleTabVisibility?: (tab: AppTabId) => void;
  tabBalances?: SidebarTabBalanceMap;
  showLiveBalances?: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSelectTab: (tab: AppTabId) => void;
  colorMode: 'dark' | 'light';
  onToggleColorMode: () => void;
  isEditMode: boolean;
  onToggleEditMode: () => void;
  isSimpleFinConnected: boolean;
  isSyncing?: boolean;
  onOpenSimpleFinModal: () => void;
}

type NavGroup = {
  label: string;
  ids: AppTabId[];
};

const NAV_GROUPS: NavGroup[] = [
  { label: 'Core', ids: ['overview', 'networth', 'cash'] },
  { label: 'Wealth', ids: ['investments', 'retirement', 'rentals', 'goals'] },
  { label: 'Flow', ids: ['spending', 'income', 'zakat'] },
];

export function renderNavTabIcon(id: AppTabId, className = 'w-[19px] h-[19px]') {
  switch (id) {
    case 'overview':
      return <LayoutGrid className={className} />;
    case 'networth':
      return <TrendingUp className={className} />;
    case 'cash':
      return <Wallet className={className} />;
    case 'investments':
      return <LineChart className={className} />;
    case 'retirement':
      return <PiggyBank className={className} />;
    case 'rentals':
      return <Home className={className} />;
    case 'goals':
      return <Target className={className} />;
    case 'spending':
      return <CreditCard className={className} />;
    case 'income':
      return <ArrowDownLeft className={className} />;
    case 'zakat':
      return <Sparkles className={className} />;
    default:
      return <LayoutGrid className={className} />;
  }
}

/**
 * Collapsible grouped desktop navigation rail (Option A shapes + monochrome line icons,
 * Option H matte dark / Option A light surfaces, optional right-aligned live balances).
 *
 * Important performance note: Intentionally omits CSS width transitions so Recharts and
 * Sankey ResizeObservers trigger exactly one clean relayout frame on toggle.
 * Uses a local GPU-translated active indicator (zero global Framer Motion ProjectionNode scans).
 */
export const DesktopSidebar: React.FC<DesktopSidebarProps> = React.memo(function DesktopSidebar({
  activeTab,
  visibleTabs,
  allTabs,
  hiddenTabs = [],
  onToggleTabVisibility,
  tabBalances,
  showLiveBalances = true,
  collapsed,
  onToggleCollapsed,
  onSelectTab,
  colorMode,
  onToggleColorMode,
  isEditMode,
  onToggleEditMode,
  isSimpleFinConnected,
  isSyncing = false,
  onOpenSimpleFinModal,
}) {
  const hiddenSet = React.useMemo(() => new Set<AppTabId>(hiddenTabs), [hiddenTabs]);
  const tabsToRender = isEditMode && allTabs && allTabs.length > 0 ? allTabs : visibleTabs;
  const visibleCount = visibleTabs.length;

  const renderedMap = React.useMemo(() => {
    const map = new Map<AppTabId, string>();
    tabsToRender.forEach((t) => map.set(t.id, t.label));
    return map;
  }, [tabsToRender]);

  const navRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Map<AppTabId, HTMLElement>>(new Map());
  const positionsRef = useRef<Map<AppTabId, { top: number; height: number }>>(new Map());
  const indicatorRef = useRef<HTMLDivElement | null>(null);
  const activeTabRef = useRef<AppTabId>(activeTab);
  activeTabRef.current = activeTab;
  const prevCollapsedRef = useRef(collapsed);
  const hasMeasuredRef = useRef(false);

  const measureAndSyncIndicator = useCallback((animate: boolean) => {
    const map = new Map<AppTabId, { top: number; height: number }>();
    itemRefs.current.forEach((el, id) => {
      if (el.offsetHeight > 0) {
        map.set(id, { top: el.offsetTop, height: el.offsetHeight });
      }
    });
    positionsRef.current = map;

    const el = indicatorRef.current;
    const pos = map.get(activeTabRef.current);
    if (!el || !pos) {
      if (el) el.style.opacity = '0';
      return;
    }

    const useTransition = animate && hasMeasuredRef.current && !getPrefersReducedMotion();
    hasMeasuredRef.current = true;
    el.style.transition = useTransition
      ? 'transform 300ms cubic-bezier(0.34, 1.38, 0.64, 1)'
      : 'none';
    el.style.height = `${pos.height}px`;
    el.style.transform = `translate3d(0, ${pos.top}px, 0)`;
    el.style.opacity = '1';
  }, []);

  // Re-measure when layout structure changes or viewport crosses md/lg breakpoints (ResizeObserver on <nav>)
  useLayoutEffect(() => {
    measureAndSyncIndicator(false);
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      measureAndSyncIndicator(false);
    });
    ro.observe(navEl);
    return () => ro.disconnect();
  }, [collapsed, tabsToRender, isEditMode, hiddenTabs, measureAndSyncIndicator]);

  // Fast path on tab click: reads cached positionsRef (zero DOM layout read / zero forced reflow)
  useLayoutEffect(() => {
    const el = indicatorRef.current;
    const collapseChanged = prevCollapsedRef.current !== collapsed;
    prevCollapsedRef.current = collapsed;

    let pos = positionsRef.current.get(activeTab);
    if (!pos) {
      const itemEl = itemRefs.current.get(activeTab);
      if (itemEl && itemEl.offsetHeight > 0) {
        pos = { top: itemEl.offsetTop, height: itemEl.offsetHeight };
        positionsRef.current.set(activeTab, pos);
      }
    }

    if (!el || !pos) {
      if (el) el.style.opacity = '0';
      return;
    }

    const shouldAnimate = hasMeasuredRef.current && !collapseChanged && !getPrefersReducedMotion();
    hasMeasuredRef.current = true;
    el.style.transition = shouldAnimate
      ? 'transform 300ms cubic-bezier(0.34, 1.38, 0.64, 1)'
      : 'none';
    el.style.height = `${pos.height}px`;
    el.style.transform = `translate3d(0, ${pos.top}px, 0)`;
    el.style.opacity = '1';
  }, [activeTab, collapsed, tabsToRender, isEditMode]);

  return (
    <aside
      aria-label="Primary Navigation"
      className={clsx(
        'hidden md:flex flex-col justify-between shrink-0 sticky top-0 h-dvh select-none z-30 border-r',
        'bg-[var(--pf-sidebar)] border-[var(--pf-border)]',
        // Compact 60px rail on md (768–1023px); toggleable 256px ↔ 60px on lg+ (no width CSS transition to prevent chart jank)
        collapsed ? 'w-[60px]' : 'w-[60px] lg:w-[256px]'
      )}
    >
      {/* Top: Brand + Grouped Sections */}
      <div className="flex flex-col min-h-0 flex-1 overflow-y-auto no-scrollbar p-2.5">
        {/* Brand Header & Collapse Toggle — fixed single-row height so toggle stays locked at identical Y position */}
        <div
          className={clsx(
            'flex items-center pb-3 mb-2 border-b border-[var(--pf-border)]',
            collapsed ? 'justify-center' : 'justify-center lg:justify-between px-1 gap-1.5'
          )}
        >
          <div
            className={clsx(
              'flex items-center gap-2 min-w-0 h-7',
              collapsed && 'lg:hidden'
            )}
          >
            <div className="w-6 h-6 flex items-center justify-center shrink-0">
              <BrandIcon className="w-full h-full" />
            </div>
            {!collapsed && (
              <span className="hidden lg:inline font-semibold text-[13px] tracking-[-0.015em] text-[var(--pf-ink)] whitespace-nowrap">
                Personal Finance
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleCollapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="pf-pressable hidden lg:flex items-center justify-center w-7 h-7 rounded-[6px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Grouped Navigation Sections with single GPU-translated active rail indicator */}
        <nav ref={navRef} aria-label="Dashboard sections" className="relative space-y-4">
          <div
            ref={indicatorRef}
            aria-hidden="true"
            className="absolute left-0 right-0 top-0 rounded-[6px] bg-[var(--pf-active-bg)] border border-[var(--pf-border)] pointer-events-none z-0"
            style={{ opacity: 0 }}
          >
            <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--pf-accent)]" />
          </div>

          {NAV_GROUPS.map((group, groupIdx) => {
            const items = group.ids.filter((id) => renderedMap.has(id));
            if (items.length === 0) return null;

            return (
              <div key={group.label} className="space-y-0.5">
                {/* Fixed-height group header slot so tab icons stay at the exact same Y coordinate when collapsed */}
                <div className="hidden lg:flex items-center justify-between h-[22px] px-[10px] pb-1">
                  {!collapsed ? (
                    <>
                      <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--pf-ink-muted)] leading-none">
                        {group.label}
                      </span>
                      {isEditMode && groupIdx === 0 && (
                        <span className="text-[10px] font-medium text-[var(--pf-accent-ink)] leading-none">
                          Show / Hide
                        </span>
                      )}
                    </>
                  ) : groupIdx > 0 ? (
                    <span aria-hidden="true" className="w-[19px] h-px bg-[var(--pf-border)]" />
                  ) : null}
                </div>

                {items.map((id) => {
                  const label = renderedMap.get(id) || id;
                  const isActive = activeTab === id;
                  const isHiddenTab = hiddenSet.has(id);
                  const balanceText = showLiveBalances ? tabBalances?.[id] : undefined;
                  const canHide = isHiddenTab || visibleCount > 1;

                  if (isEditMode && onToggleTabVisibility) {
                    return (
                      <div
                        key={id}
                        ref={(el) => {
                          if (el) itemRefs.current.set(id, el);
                          else itemRefs.current.delete(id);
                        }}
                        className={clsx(
                          'relative z-10 w-full h-10 flex items-center rounded-[6px] transition-colors',
                          collapsed ? 'justify-center px-1' : 'justify-center lg:justify-between px-[6px] lg:pl-[10px] lg:pr-1.5',
                          isHiddenTab && 'opacity-55 hover:opacity-90 border border-dashed border-[var(--pf-border-strong)]',
                          !isHiddenTab && !isActive && 'hover:bg-[var(--pf-surface-alt)]/70'
                        )}
                      >
                        <button
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => {
                            if (isHiddenTab) {
                              onToggleTabVisibility(id);
                              onSelectTab(id);
                            } else {
                              onSelectTab(id);
                            }
                          }}
                          title={
                            isHiddenTab
                              ? `${label} (Hidden — click to show)`
                              : balanceText
                                ? `${label} (${balanceText})`
                                : label
                          }
                          className={clsx(
                            'pf-pressable flex-1 min-w-0 h-full flex items-center gap-2.5 text-[14.4px] leading-snug font-medium cursor-pointer',
                            collapsed ? 'justify-center' : 'justify-center lg:justify-start',
                            isActive
                              ? 'text-[var(--pf-active-ink)] font-semibold'
                              : isHiddenTab
                                ? 'text-[var(--pf-ink-muted)]'
                                : 'text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
                          )}
                        >
                          <span
                            className={clsx(
                              'shrink-0 transition-colors duration-150',
                              isActive ? 'text-[var(--pf-accent-ink)]' : 'text-[var(--pf-ink-muted)]'
                            )}
                          >
                            {renderNavTabIcon(id, 'w-[19px] h-[19px]')}
                          </span>
                          {!collapsed && (
                            <span className={clsx('hidden lg:inline truncate', isHiddenTab && 'line-through decoration-[var(--pf-ink-muted)]/60')}>
                              {label}
                            </span>
                          )}
                        </button>

                        {!collapsed && (
                          <button
                            type="button"
                            disabled={!canHide}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleTabVisibility(id);
                            }}
                            aria-label={isHiddenTab ? `Show ${label} tab` : `Hide ${label} tab`}
                            title={
                              !canHide
                                ? 'At least one tab must remain visible'
                                : isHiddenTab
                                  ? `Show ${label} tab`
                                  : `Hide ${label} tab`
                            }
                            className={clsx(
                              'pf-pressable hidden lg:flex items-center justify-center w-7 h-7 rounded-[6px] shrink-0 transition-colors',
                              !canHide
                                ? 'opacity-25 cursor-not-allowed text-[var(--pf-ink-muted)]'
                                : isHiddenTab
                                  ? 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] hover:bg-[var(--pf-pos-bg)] hover:text-[var(--pf-pos-ink)] cursor-pointer'
                                  : 'text-[var(--pf-ink-muted)] hover:bg-[var(--pf-neg-bg)] hover:text-[var(--pf-neg-ink)] cursor-pointer'
                            )}
                          >
                            {isHiddenTab ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={id}
                      ref={(el) => {
                        if (el) itemRefs.current.set(id, el);
                        else itemRefs.current.delete(id);
                      }}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => onSelectTab(id)}
                      title={balanceText ? `${label} (${balanceText})` : label}
                      className={clsx(
                        'pf-pressable relative z-10 w-full h-10 flex items-center gap-2 rounded-[6px] px-[10px] text-[14.4px] leading-snug font-medium transition-colors cursor-pointer',
                        'justify-center lg:justify-between',
                        isActive
                          ? 'text-[var(--pf-active-ink)] font-semibold'
                          : 'text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]/70'
                      )}
                    >
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <span
                          className={clsx(
                            'shrink-0 transition-colors duration-150',
                            isActive ? 'text-[var(--pf-accent-ink)]' : 'text-[var(--pf-ink-muted)]'
                          )}
                        >
                          {renderNavTabIcon(id, 'w-[19px] h-[19px]')}
                        </span>
                        {!collapsed && <span className="hidden lg:inline truncate">{label}</span>}
                      </span>

                      {!collapsed && balanceText && (
                        <span
                          className={clsx(
                            'relative z-10 hidden lg:inline tabular-nums text-[13.2px] font-medium shrink-0',
                            isActive ? 'text-[var(--pf-ink-sec)]' : 'text-[var(--pf-ink-muted)]'
                          )}
                        >
                          {balanceText}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom Utility Controls: Sync, Theme, Edit Layout */}
      <div className="p-2.5 border-t border-[var(--pf-border)] space-y-1.5">
        <button
          type="button"
          id="simplefin-config-btn"
          onClick={onOpenSimpleFinModal}
          title={isSimpleFinConnected ? 'Accounts — Synced' : 'Accounts — Connect Bank'}
          aria-label={isSimpleFinConnected ? 'Accounts — Synced' : 'Accounts — Connect Bank'}
          className={clsx(
            'pf-pressable w-full flex items-center gap-2 rounded-[6px] px-2 py-2 text-xs font-medium border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer',
            collapsed ? 'justify-center' : 'justify-center lg:justify-between'
          )}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="relative flex w-2 h-2 shrink-0">
              {isSyncing && (
                <span
                  className={clsx(
                    'absolute inset-0 rounded-full pf-sync-halo',
                    isSimpleFinConnected ? 'bg-[var(--pf-pos)]' : 'bg-[var(--pf-ochre)]'
                  )}
                />
              )}
              <span
                className={clsx(
                  'relative inline-flex w-2 h-2 rounded-full',
                  isSimpleFinConnected ? 'bg-[var(--pf-pos)]' : 'bg-[var(--pf-ochre)]'
                )}
              />
            </span>
            {!collapsed && (
              <span className="hidden lg:inline truncate">
                {isSyncing ? 'Syncing…' : 'Accounts'}
              </span>
            )}
          </span>
          {!collapsed && isSimpleFinConnected && !isSyncing && (
            <span className="hidden lg:inline text-[10px] font-mono text-[var(--pf-pos-ink)] shrink-0">
              Synced
            </span>
          )}
        </button>

        <div className={clsx('flex gap-1.5', collapsed ? 'flex-col' : 'flex-col lg:flex-row')}>
          <button
            type="button"
            onClick={onToggleColorMode}
            title={colorMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={colorMode === 'dark' ? 'Light — Switch to Light Mode' : 'Dark — Switch to Dark Mode'}
            className="pf-pressable flex-1 flex items-center justify-center gap-1.5 min-h-[34px] rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-xs font-medium transition-colors cursor-pointer"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={colorMode}
                initial={{ opacity: 0, rotate: -24, scale: 0.8 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 24, scale: 0.8 }}
                transition={EXIT_FAST}
                className="inline-flex items-center justify-center"
              >
                {colorMode === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </motion.span>
            </AnimatePresence>
            {!collapsed && <span className="hidden lg:inline">{colorMode === 'dark' ? 'Light' : 'Dark'}</span>}
          </button>

          <button
            type="button"
            id="layout-settings-toggle-btn"
            onClick={onToggleEditMode}
            title={isEditMode ? 'Layout Editing: ON (Click to lock & save)' : 'Customize Layout'}
            aria-label={isEditMode ? 'Done customizing layout' : 'Edit layout'}
            className={clsx(
              'pf-pressable flex-1 flex items-center justify-center gap-1.5 min-h-[34px] rounded-[6px] border text-xs font-medium transition-colors cursor-pointer',
              isEditMode
                ? 'bg-[var(--pf-accent)] border-[var(--pf-accent)] text-white font-semibold'
                : 'border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
            )}
          >
            <Settings className={clsx('w-3.5 h-3.5 transition-transform duration-300', isEditMode && 'rotate-90')} />
            {!collapsed && <span className="hidden lg:inline">{isEditMode ? 'Done' : 'Edit'}</span>}
          </button>
        </div>
      </div>
    </aside>
  );
});
