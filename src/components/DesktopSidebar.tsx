import React from 'react';
import {
  LayoutGrid,
  TrendingUp,
  Wallet,
  LineChart,
  PiggyBank,
  Home,
  CreditCard,
  ArrowDownLeft,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Settings,
} from 'lucide-react';
import clsx from 'clsx';
import { AppTabId } from '../types';
import { BrandIcon } from './BrandIcon';

export interface SidebarTabBalanceMap {
  overview?: string;
  networth?: string;
  cash?: string;
  investments?: string;
  retirement?: string;
  rentals?: string;
  spending?: string;
  income?: string;
  zakat?: string;
}

interface DesktopSidebarProps {
  activeTab: AppTabId;
  visibleTabs: { id: AppTabId; label: string }[];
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
  onOpenSimpleFinModal: () => void;
}

type NavGroup = {
  label: string;
  ids: AppTabId[];
};

const NAV_GROUPS: NavGroup[] = [
  { label: 'Core', ids: ['overview', 'networth', 'cash'] },
  { label: 'Wealth', ids: ['investments', 'retirement', 'rentals'] },
  { label: 'Flow', ids: ['spending', 'income', 'zakat'] },
];

export function renderNavTabIcon(id: AppTabId, className = 'w-4 h-4') {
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
 * Below `lg` (768–1023px tablets), automatically stays in compact 60px icon-rail mode.
 */
export const DesktopSidebar: React.FC<DesktopSidebarProps> = React.memo(function DesktopSidebar({
  activeTab,
  visibleTabs,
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
  onOpenSimpleFinModal,
}) {
  const visibleMap = React.useMemo(() => {
    const map = new Map<AppTabId, string>();
    visibleTabs.forEach((t) => map.set(t.id, t.label));
    return map;
  }, [visibleTabs]);

  return (
    <aside
      aria-label="Primary Navigation"
      className={clsx(
        'hidden md:flex flex-col justify-between shrink-0 sticky top-0 h-dvh select-none z-30 border-r',
        'bg-[var(--pf-sidebar)] border-[var(--pf-border)]',
        // Compact 60px rail on md (768–1023px); toggleable 236px ↔ 60px on lg+ (no width CSS transition to prevent chart jank)
        collapsed ? 'w-[60px]' : 'w-[60px] lg:w-[236px]'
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
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-[6px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Grouped Navigation Sections */}
        <nav aria-label="Dashboard sections" className="space-y-4">
          {NAV_GROUPS.map((group) => {
            const items = group.ids.filter((id) => visibleMap.has(id));
            if (items.length === 0) return null;

            return (
              <div key={group.label} className="space-y-0.5">
                {!collapsed && (
                  <div className="hidden lg:block px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pf-ink-muted)]">
                    {group.label}
                  </div>
                )}

                {items.map((id) => {
                  const label = visibleMap.get(id) || id;
                  const isActive = activeTab === id;
                  const balanceText = showLiveBalances ? tabBalances?.[id] : undefined;

                  return (
                    <button
                      key={id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => onSelectTab(id)}
                      title={balanceText ? `${label} (${balanceText})` : label}
                      className={clsx(
                        'w-full flex items-center gap-2 rounded-[6px] px-2 py-2 text-xs font-medium transition-colors cursor-pointer',
                        collapsed ? 'justify-center' : 'justify-center lg:justify-between',
                        isActive
                          ? 'bg-[var(--pf-active-bg)] text-[var(--pf-active-ink)] font-semibold'
                          : 'text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]/70'
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={clsx(
                            'shrink-0 transition-colors',
                            isActive ? 'text-[var(--pf-accent-ink)]' : 'text-[var(--pf-ink-muted)]'
                          )}
                        >
                          {renderNavTabIcon(id, 'w-4 h-4')}
                        </span>
                        {!collapsed && <span className="hidden lg:inline truncate">{label}</span>}
                      </span>

                      {!collapsed && balanceText && (
                        <span
                          className={clsx(
                            'hidden lg:inline tabular-nums text-[11px] font-medium shrink-0',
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
          title={isSimpleFinConnected ? 'SimpleFIN Bridge: Connected' : 'Configure SimpleFIN Bridge'}
          aria-label={isSimpleFinConnected ? 'Synced — Configure SimpleFIN Bridge' : 'Connect Bank — Configure SimpleFIN Bridge'}
          className={clsx(
            'w-full flex items-center gap-2 rounded-[6px] px-2 py-2 text-xs font-medium border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer',
            collapsed ? 'justify-center' : 'justify-center lg:justify-between'
          )}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span
              className={clsx(
                'w-2 h-2 rounded-full shrink-0',
                isSimpleFinConnected ? 'bg-[var(--pf-pos)]' : 'bg-[var(--pf-ochre)]'
              )}
            />
            {!collapsed && (
              <span className="hidden lg:inline truncate">
                {isSimpleFinConnected ? 'Synced' : 'Connect Bank'}
              </span>
            )}
          </span>
        </button>

        <div className={clsx('flex gap-1.5', collapsed ? 'flex-col' : 'flex-col lg:flex-row')}>
          <button
            type="button"
            onClick={onToggleColorMode}
            title={colorMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={colorMode === 'dark' ? 'Light — Switch to Light Mode' : 'Dark — Switch to Dark Mode'}
            className="flex-1 flex items-center justify-center gap-1.5 min-h-[34px] rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-xs font-medium transition-colors cursor-pointer"
          >
            {colorMode === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {!collapsed && <span className="hidden lg:inline">{colorMode === 'dark' ? 'Light' : 'Dark'}</span>}
          </button>

          <button
            type="button"
            id="layout-settings-toggle-btn"
            onClick={onToggleEditMode}
            title={isEditMode ? 'Layout Editing: ON (Click to lock & save)' : 'Customize Layout'}
            aria-label={isEditMode ? 'Done customizing layout' : 'Edit layout'}
            className={clsx(
              'flex-1 flex items-center justify-center gap-1.5 min-h-[34px] rounded-[6px] border text-xs font-medium transition-colors cursor-pointer',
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
