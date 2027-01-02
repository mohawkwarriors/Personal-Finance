import React, { useLayoutEffect, useEffect, useRef, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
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
  Settings,
  Eye,
  EyeOff,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Pencil,
  Plus,
  Trash2,
  RotateCcw,
  Search,
  Upload,
  DatabaseBackup,
} from 'lucide-react';
import clsx from 'clsx';
import { AppTabId } from '../types';
import { ThemeModeIcon } from './MotionPrimitives';
import { BrandIcon } from './BrandIcon';
import { getPrefersReducedMotion, SPRING_POPOVER, EXIT_FAST } from '../lib/motionConfig';
import {
  DEFAULT_SIDEBAR_NAV_GROUPS,
  SidebarNavGroup,
  moveNavGroup,
  moveTabToGroup,
  stepTabInNavGroups,
} from '../lib/sidebarNavConfig';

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
  navGroups?: SidebarNavGroup[];
  onChangeNavGroups?: (updater: (prev: SidebarNavGroup[]) => SidebarNavGroup[]) => void;
  onResetNavGroups?: () => void;
  tabBalances?: SidebarTabBalanceMap;
  tabAlertCounts?: Partial<Record<AppTabId, number>>;
  tabAlertCritical?: Partial<Record<AppTabId, boolean>>;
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
  accountCount?: number;
  lastSyncedRelative?: string;
  lastSyncedFormatted?: string;
  onOpenSimpleFinModal: () => void;
  onOpenCommandPalette?: () => void;
  onOpenCsvImport?: () => void;
  onOpenBackupSecurity?: () => void;
}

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
 * In Edit Mode, supports:
 * - Hiding/showing any tab (including Zakat)
 * - Inline group renaming, creating/removing groups, and resetting to defaults
 * - Reordering groups and dragging/stepping tabs within and across groups
 */
export const DesktopSidebar: React.FC<DesktopSidebarProps> = React.memo(function DesktopSidebar({
  activeTab,
  visibleTabs,
  allTabs,
  hiddenTabs = [],
  onToggleTabVisibility,
  navGroups = DEFAULT_SIDEBAR_NAV_GROUPS,
  onChangeNavGroups,
  onResetNavGroups,
  tabBalances,
  tabAlertCounts,
  tabAlertCritical,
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
  accountCount,
  lastSyncedRelative,
  lastSyncedFormatted,
  onOpenSimpleFinModal,
  onOpenCommandPalette,
  onOpenCsvImport,
  onOpenBackupSecurity,
}) {
  const hiddenSet = React.useMemo(() => new Set<AppTabId>(hiddenTabs), [hiddenTabs]);
  const tabsToRender = isEditMode && allTabs && allTabs.length > 0 ? allTabs : visibleTabs;
  const visibleCount = visibleTabs.length;

  const renderedMap = React.useMemo(() => {
    const map = new Map<AppTabId, string>();
    tabsToRender.forEach((t) => map.set(t.id, t.label));
    return map;
  }, [tabsToRender]);

  // Inline group rename state
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupLabel, setEditingGroupLabel] = useState('');

  // Drag-and-drop state (supports dragging either a tab or an entire group)
  const [draggedTabId, setDraggedTabId] = useState<AppTabId | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<AppTabId | null>(null);
  const [draggedGroupId, setDraggedGroupId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);

  const commitGroupRename = useCallback(
    (groupId: string) => {
      const trimmed = editingGroupLabel.trim().slice(0, 28);
      if (trimmed && onChangeNavGroups) {
        onChangeNavGroups((prev) =>
          prev.map((g) => (g.id === groupId ? { ...g, label: trimmed } : g))
        );
      }
      setEditingGroupId(null);
      setEditingGroupLabel('');
    },
    [editingGroupLabel, onChangeNavGroups]
  );

  const handleAddGroup = useCallback(() => {
    if (!onChangeNavGroups) return;
    const newId = `group_${Date.now()}`;
    const defaultName = 'New Group';
    onChangeNavGroups((prev) => [...prev, { id: newId, label: defaultName, ids: [] }]);
    setEditingGroupId(newId);
    setEditingGroupLabel(defaultName);
  }, [onChangeNavGroups]);

  const handleDeleteEmptyGroup = useCallback(
    (groupId: string) => {
      if (!onChangeNavGroups) return;
      onChangeNavGroups((prev) => {
        if (prev.length <= 1) return prev;
        const target = prev.find((g) => g.id === groupId);
        if (!target || target.ids.length > 0) return prev;
        return prev.filter((g) => g.id !== groupId);
      });
    },
    [onChangeNavGroups]
  );

  const clearDragState = useCallback(() => {
    setDraggedTabId(null);
    setDragOverTabId(null);
    setDraggedGroupId(null);
    setDragOverGroupId(null);
  }, []);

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
  }, [collapsed, tabsToRender, isEditMode, hiddenTabs, navGroups, measureAndSyncIndicator]);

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
  }, [activeTab, collapsed, tabsToRender, isEditMode, navGroups]);

  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const handleChange = (e: MediaQueryListEvent) => setIsCompactViewport(e.matches);
    setIsCompactViewport(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const isRailMode = collapsed || isCompactViewport;
  const [railTooltip, setRailTooltip] = useState<{
    label: string;
    meta?: string;
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!isRailMode) setRailTooltip(null);
  }, [isRailMode]);

  const showRailTooltip = useCallback(
    (label: string, meta: string | undefined, el: HTMLElement | null) => {
      if (!isRailMode || !el) return;
      const rect = el.getBoundingClientRect();
      const rawTop = rect.top + rect.height / 2;
      const clampedTop =
        typeof window !== 'undefined'
          ? Math.max(24, Math.min(window.innerHeight - 24, rawTop))
          : rawTop;
      setRailTooltip({
        label,
        meta,
        top: clampedTop,
        left: rect.right + 10,
      });
    },
    [isRailMode]
  );

  const hideRailTooltip = useCallback(() => {
    setRailTooltip(null);
  }, []);

  return (
    <aside
      aria-label="Primary Navigation"
      onMouseLeave={hideRailTooltip}
      className={clsx(
        'hidden md:flex flex-col justify-between shrink-0 sticky top-0 h-dvh select-none z-30 border-r',
        'bg-[var(--pf-sidebar)] border-[var(--pf-border)]',
        // Compact 60px rail on md (768–1023px); toggleable 256px ↔ 60px on lg+ (no width CSS transition to prevent chart jank)
        collapsed ? 'w-[60px]' : 'w-[60px] lg:w-[256px]'
      )}
    >
      {/* Top: Brand + Grouped Sections */}
      <div
        onScroll={hideRailTooltip}
        className="flex flex-col min-h-0 flex-1 overflow-y-auto no-scrollbar p-2.5"
      >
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
            onClick={() => {
              hideRailTooltip();
              onToggleCollapsed();
            }}
            onMouseEnter={(e) => {
              if (collapsed) showRailTooltip('Expand sidebar', undefined, e.currentTarget);
            }}
            onMouseLeave={hideRailTooltip}
            onFocus={(e) => {
              if (collapsed) showRailTooltip('Expand sidebar', undefined, e.currentTarget);
            }}
            onBlur={hideRailTooltip}
            title={collapsed ? undefined : 'Collapse sidebar'}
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

          {navGroups.map((group, groupIdx) => {
            const items = group.ids.filter((id) => renderedMap.has(id));
            // Hide empty groups in normal mode; keep them visible in Edit Mode so users can drag tabs in or delete them
            if (items.length === 0 && !isEditMode) return null;

            const isEditingThisGroup = isEditMode && editingGroupId === group.id;
            const isGroupDropTarget =
              isEditMode &&
              ((draggedGroupId !== null && draggedGroupId !== group.id && dragOverGroupId === group.id) ||
                (draggedTabId !== null && dragOverGroupId === group.id && dragOverTabId === null));

            return (
              <div
                key={group.id}
                onDragOver={(e) => {
                  if (!isEditMode || !onChangeNavGroups) return;
                  if (draggedGroupId && draggedGroupId !== group.id) {
                    e.preventDefault();
                    setDragOverGroupId(group.id);
                  } else if (draggedTabId) {
                    e.preventDefault();
                    setDragOverTabId(null);
                    setDragOverGroupId(group.id);
                  }
                }}
                onDrop={(e) => {
                  if (!isEditMode || !onChangeNavGroups) return;
                  e.preventDefault();
                  if (draggedGroupId && draggedGroupId !== group.id) {
                    onChangeNavGroups((prev) => moveNavGroup(prev, draggedGroupId, groupIdx));
                  } else if (draggedTabId && !dragOverTabId) {
                    onChangeNavGroups((prev) => moveTabToGroup(prev, draggedTabId, group.id));
                  }
                  clearDragState();
                }}
                className={clsx(
                  'space-y-0.5 rounded-[7px] transition-colors',
                  isGroupDropTarget && 'ring-1 ring-[var(--pf-accent)]/60 bg-[var(--pf-accent-bg)]/25'
                )}
              >
                {/* Fixed-height group header slot (editable & reorderable in Edit Mode) */}
                <div
                  draggable={isEditMode && !collapsed && !isEditingThisGroup && Boolean(onChangeNavGroups)}
                  onDragStart={(e) => {
                    if (!isEditMode || isEditingThisGroup) return;
                    setDraggedGroupId(group.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', `group:${group.id}`);
                  }}
                  onDragEnd={clearDragState}
                  className={clsx(
                    'hidden lg:flex items-center justify-between gap-1 h-[24px] px-[8px] pb-0.5',
                    isEditMode && !collapsed && !isEditingThisGroup && 'cursor-grab active:cursor-grabbing'
                  )}
                >
                  {!collapsed ? (
                    isEditingThisGroup ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingGroupLabel}
                        maxLength={28}
                        aria-label={`Rename ${group.label} group`}
                        onChange={(e) => setEditingGroupLabel(e.target.value)}
                        onBlur={() => commitGroupRename(group.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitGroupRename(group.id);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setEditingGroupId(null);
                            setEditingGroupLabel('');
                          }
                        }}
                        className="w-full h-[22px] px-1.5 rounded-[4px] bg-[var(--pf-surface)] border border-[var(--pf-accent)] text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pf-ink)] focus:outline-none"
                      />
                    ) : (
                      <>
                        <div className="flex items-center gap-1 min-w-0">
                          {isEditMode && onChangeNavGroups ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroupId(group.id);
                                setEditingGroupLabel(group.label);
                              }}
                              title={`Rename "${group.label}" group`}
                              aria-label={`Rename ${group.label} group`}
                              className="group/gname inline-flex items-center gap-1 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] leading-none cursor-pointer truncate"
                            >
                              <GripVertical className="w-3 h-3 text-[var(--pf-ink-muted)] shrink-0 opacity-70" />
                              <span className="truncate">{group.label}</span>
                              <Pencil className="w-2.5 h-2.5 text-[var(--pf-ink-muted)] opacity-60 group-hover/gname:opacity-100 shrink-0" />
                            </button>
                          ) : (
                            <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--pf-ink-muted)] leading-none truncate">
                              {group.label}
                            </span>
                          )}
                        </div>

                        {isEditMode && onChangeNavGroups && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={groupIdx === 0}
                              onClick={() => onChangeNavGroups((prev) => moveNavGroup(prev, group.id, groupIdx - 1))}
                              aria-label={`Move ${group.label} group up`}
                              title="Move group up"
                              className="w-5 h-5 rounded-[4px] hover:bg-[var(--pf-surface-alt)] disabled:opacity-25 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={groupIdx >= navGroups.length - 1}
                              onClick={() => onChangeNavGroups((prev) => moveNavGroup(prev, group.id, groupIdx + 1))}
                              aria-label={`Move ${group.label} group down`}
                              title="Move group down"
                              className="w-5 h-5 rounded-[4px] hover:bg-[var(--pf-surface-alt)] disabled:opacity-25 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            {group.ids.length === 0 && navGroups.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteEmptyGroup(group.id)}
                                aria-label={`Delete empty ${group.label} group`}
                                title="Delete empty group"
                                className="w-5 h-5 rounded-[4px] hover:bg-[var(--pf-neg-bg)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    )
                  ) : groupIdx > 0 ? (
                    <span aria-hidden="true" className="w-[19px] h-px bg-[var(--pf-border)]" />
                  ) : null}
                </div>

                {/* Empty-group drop target in Edit Mode */}
                {isEditMode && !collapsed && items.length === 0 && (
                  <div className="hidden lg:flex items-center justify-center h-9 rounded-[6px] border border-dashed border-[var(--pf-border-strong)] text-[11px] text-[var(--pf-ink-muted)] px-2">
                    Drop a tab here
                  </div>
                )}

                {items.map((id, itemIdx) => {
                  const label = renderedMap.get(id) || id;
                  const isActive = activeTab === id;
                  const isHiddenTab = hiddenSet.has(id);
                  const balanceText = showLiveBalances ? tabBalances?.[id] : undefined;
                  const alertCount = tabAlertCounts?.[id] || 0;
                  const isAlertCritical = Boolean(tabAlertCritical?.[id]);
                  const canHide = isHiddenTab || visibleCount > 1;

                  if (isEditMode && onToggleTabVisibility) {
                    const isFirstOverall = groupIdx === 0 && itemIdx === 0;
                    const isLastOverall = groupIdx === navGroups.length - 1 && itemIdx === items.length - 1;
                    const isTabDropLine = draggedTabId !== null && draggedTabId !== id && dragOverTabId === id;

                    return (
                      <div
                        key={id}
                        ref={(el) => {
                          if (el) itemRefs.current.set(id, el);
                          else itemRefs.current.delete(id);
                        }}
                        draggable={!collapsed && Boolean(onChangeNavGroups)}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          setDraggedTabId(id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', `tab:${id}`);
                        }}
                        onDragOver={(e) => {
                          if (!draggedTabId || draggedTabId === id) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setDragOverTabId(id);
                          setDragOverGroupId(group.id);
                        }}
                        onDrop={(e) => {
                          if (!draggedTabId || !onChangeNavGroups) return;
                          e.preventDefault();
                          e.stopPropagation();
                          onChangeNavGroups((prev) => moveTabToGroup(prev, draggedTabId, group.id, id));
                          clearDragState();
                        }}
                        onDragEnd={clearDragState}
                        className={clsx(
                          'group/tabrow relative z-10 w-full h-10 flex items-center rounded-[6px] transition-colors',
                          collapsed ? 'justify-center px-1' : 'justify-center lg:justify-between px-[6px] lg:pl-1.5 lg:pr-1',
                          isHiddenTab && 'opacity-55 hover:opacity-90 border border-dashed border-[var(--pf-border-strong)]',
                          !isHiddenTab && !isActive && 'hover:bg-[var(--pf-surface-alt)]/70',
                          draggedTabId === id && 'opacity-35',
                          isTabDropLine && 'border-t-2 border-t-[var(--pf-accent)]'
                        )}
                      >
                        <button
                          type="button"
                          aria-current={isActive ? 'page' : undefined}
                          aria-label={[
                            isHiddenTab ? `${label} (Hidden — click to show)` : label,
                            alertCount > 0 ? `${alertCount} expiring perk ${alertCount === 1 ? 'reminder' : 'reminders'}` : '',
                          ].filter(Boolean).join(', ')}
                          onClick={() => {
                            if (isHiddenTab) {
                              onToggleTabVisibility(id);
                              onSelectTab(id);
                            } else {
                              onSelectTab(id);
                            }
                          }}
                          onMouseEnter={(e) =>
                            showRailTooltip(
                              label,
                              isHiddenTab
                                ? 'Hidden'
                                : alertCount > 0
                                  ? `${balanceText ? `${balanceText} · ` : ''}${alertCount} perk ${alertCount === 1 ? 'alert' : 'alerts'}`
                                  : balanceText,
                              e.currentTarget
                            )
                          }
                          onMouseLeave={hideRailTooltip}
                          onFocus={(e) =>
                            showRailTooltip(
                              label,
                              isHiddenTab
                                ? 'Hidden'
                                : alertCount > 0
                                  ? `${balanceText ? `${balanceText} · ` : ''}${alertCount} perk ${alertCount === 1 ? 'alert' : 'alerts'}`
                                  : balanceText,
                              e.currentTarget
                            )
                          }
                          onBlur={hideRailTooltip}
                          title={
                            isRailMode
                              ? undefined
                              : isHiddenTab
                                ? `${label} (Hidden — click to show)`
                                : `Drag to reorder or click to view ${label}`
                          }
                          className={clsx(
                            'pf-pressable flex-1 min-w-0 h-full flex items-center gap-2 text-[14px] leading-snug font-medium cursor-pointer',
                            collapsed ? 'justify-center' : 'justify-center lg:justify-start',
                            isActive
                              ? 'text-[var(--pf-active-ink)] font-semibold'
                              : isHiddenTab
                                ? 'text-[var(--pf-ink-muted)]'
                                : 'text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
                          )}
                        >
                          {!collapsed && onChangeNavGroups && (
                            <GripVertical className="hidden lg:inline w-3.5 h-3.5 text-[var(--pf-ink-muted)]/60 group-hover/tabrow:text-[var(--pf-ink-sec)] shrink-0 cursor-grab" />
                          )}
                          <span
                            className={clsx(
                              'relative shrink-0 transition-colors duration-150',
                              isActive ? 'text-[var(--pf-accent-ink)]' : 'text-[var(--pf-ink-muted)]'
                            )}
                          >
                            {renderNavTabIcon(id, 'w-[18px] h-[18px]')}
                            {alertCount > 0 && !isHiddenTab && (
                              <span
                                aria-hidden="true"
                                className={clsx(
                                  'absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-[var(--pf-sidebar)]',
                                  collapsed ? 'block' : 'block lg:hidden',
                                  isAlertCritical ? 'bg-[var(--pf-neg)]' : 'bg-[var(--pf-ochre)]'
                                )}
                              />
                            )}
                          </span>
                          {!collapsed && (
                            <span className={clsx('hidden lg:inline truncate', isHiddenTab && 'line-through decoration-[var(--pf-ink-muted)]/60')}>
                              {label}
                            </span>
                          )}
                          {!collapsed && alertCount > 0 && !isHiddenTab && (
                            <span
                              aria-hidden="true"
                              className={clsx(
                                'hidden lg:inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-semibold tabular-nums leading-none shrink-0',
                                isAlertCritical
                                  ? 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]'
                                  : 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]'
                              )}
                            >
                              {alertCount > 9 ? '9+' : alertCount}
                            </span>
                          )}
                        </button>

                        {!collapsed && (
                          <div className="hidden lg:flex items-center gap-0.5 shrink-0">
                            {onChangeNavGroups && (
                              <div className="flex items-center opacity-0 group-hover/tabrow:opacity-100 focus-within:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  disabled={isFirstOverall}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onChangeNavGroups((prev) => stepTabInNavGroups(prev, id, -1));
                                  }}
                                  aria-label={`Move ${label} tab up`}
                                  title="Move up"
                                  className="w-5 h-6 rounded-[4px] hover:bg-[var(--pf-surface-alt)] disabled:opacity-25 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isLastOverall}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onChangeNavGroups((prev) => stepTabInNavGroups(prev, id, 1));
                                  }}
                                  aria-label={`Move ${label} tab down`}
                                  title="Move down"
                                  className="w-5 h-6 rounded-[4px] hover:bg-[var(--pf-surface-alt)] disabled:opacity-25 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                            )}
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
                                'pf-pressable flex items-center justify-center w-7 h-7 rounded-[6px] shrink-0 transition-colors',
                                !canHide
                                  ? 'opacity-25 cursor-not-allowed text-[var(--pf-ink-muted)]'
                                  : isHiddenTab
                                    ? 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] hover:bg-[var(--pf-pos-bg)] hover:text-[var(--pf-pos-ink)] cursor-pointer'
                                    : 'text-[var(--pf-ink-muted)] hover:bg-[var(--pf-neg-bg)] hover:text-[var(--pf-neg-ink)] cursor-pointer'
                              )}
                            >
                              {isHiddenTab ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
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
                      aria-label={
                        [
                          balanceText ? `${label} (${balanceText})` : label,
                          alertCount > 0 ? `${alertCount} expiring perk ${alertCount === 1 ? 'reminder' : 'reminders'}` : '',
                        ]
                          .filter(Boolean)
                          .join(', ')
                      }
                      onClick={() => onSelectTab(id)}
                      onMouseEnter={(e) =>
                        showRailTooltip(
                          label,
                          alertCount > 0 ? `${balanceText ? `${balanceText} · ` : ''}${alertCount} perk ${alertCount === 1 ? 'alert' : 'alerts'}` : balanceText,
                          e.currentTarget
                        )
                      }
                      onMouseLeave={hideRailTooltip}
                      onFocus={(e) =>
                        showRailTooltip(
                          label,
                          alertCount > 0 ? `${balanceText ? `${balanceText} · ` : ''}${alertCount} perk ${alertCount === 1 ? 'alert' : 'alerts'}` : balanceText,
                          e.currentTarget
                        )
                      }
                      onBlur={hideRailTooltip}
                      title={isRailMode ? undefined : (balanceText ? `${label} (${balanceText})` : label)}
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
                            'relative shrink-0 transition-colors duration-150',
                            isActive ? 'text-[var(--pf-accent-ink)]' : 'text-[var(--pf-ink-muted)]'
                          )}
                        >
                          {renderNavTabIcon(id, 'w-[19px] h-[19px]')}
                          {alertCount > 0 && (
                            <span
                              aria-hidden="true"
                              className={clsx(
                                'absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-[var(--pf-sidebar)]',
                                collapsed ? 'block' : 'block lg:hidden',
                                isAlertCritical ? 'bg-[var(--pf-neg)]' : 'bg-[var(--pf-ochre)]'
                              )}
                            />
                          )}
                        </span>
                        {!collapsed && <span className="hidden lg:inline truncate">{label}</span>}
                        {!collapsed && alertCount > 0 && (
                          <span
                            aria-label={`${alertCount} expiring perk reminders`}
                            className={clsx(
                              'hidden lg:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] font-semibold tabular-nums leading-none shrink-0',
                              isAlertCritical
                                ? 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]'
                                : 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]'
                            )}
                          >
                            {alertCount > 9 ? '9+' : alertCount}
                          </span>
                        )}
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

          {/* Edit Mode Group Management Controls (+ Add Group / Reset) */}
          {isEditMode && !collapsed && onChangeNavGroups && (
            <div className="hidden lg:flex items-center gap-1.5 pt-2 border-t border-[var(--pf-border)]">
              <button
                type="button"
                onClick={handleAddGroup}
                className="flex-1 h-7 rounded-[6px] border border-dashed border-[var(--pf-border-strong)] hover:border-[var(--pf-accent)]/60 hover:bg-[var(--pf-accent-bg)]/40 text-[11px] font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-accent-ink)] flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Group</span>
              </button>
              {onResetNavGroups && (
                <button
                  type="button"
                  onClick={onResetNavGroups}
                  title="Reset groups & tab order to defaults"
                  aria-label="Reset sidebar groups to defaults"
                  className="h-7 px-2 rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/60 hover:bg-[var(--pf-surface-alt)] text-[11px] font-medium text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          )}
        </nav>
      </div>

      {/* Bottom Utility Controls: Quick Actions, Accounts, Theme, Edit Layout */}
      <div className="p-2.5 border-t border-[var(--pf-border)] space-y-1.5">
        {(onOpenCommandPalette || onOpenCsvImport || onOpenBackupSecurity) && (
          <div className={clsx('flex gap-1.5', collapsed ? 'flex-col' : 'flex-col lg:flex-row')}>
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={() => {
                  hideRailTooltip();
                  onOpenCommandPalette();
                }}
                onMouseEnter={(e) => showRailTooltip('Command Palette', '⌘K', e.currentTarget)}
                onMouseLeave={hideRailTooltip}
                onFocus={(e) => showRailTooltip('Command Palette', '⌘K', e.currentTarget)}
                onBlur={hideRailTooltip}
                title={isRailMode ? undefined : 'Quick Search & Commands (Cmd/Ctrl+K)'}
                aria-label="Open command palette"
                className="pf-pressable flex-1 flex items-center justify-center gap-1.5 min-h-[30px] rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[11px] font-medium transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                {!collapsed && <span className="hidden lg:inline">⌘K</span>}
              </button>
            )}
            {onOpenCsvImport && (
              <button
                type="button"
                onClick={() => {
                  hideRailTooltip();
                  onOpenCsvImport();
                }}
                onMouseEnter={(e) => showRailTooltip('Import CSV / OFX', undefined, e.currentTarget)}
                onMouseLeave={hideRailTooltip}
                onFocus={(e) => showRailTooltip('Import CSV / OFX', undefined, e.currentTarget)}
                onBlur={hideRailTooltip}
                title={isRailMode ? undefined : 'Import CSV / OFX / QFX Statements'}
                aria-label="Import transactions"
                className="pf-pressable flex-1 flex items-center justify-center gap-1 min-h-[30px] rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[11px] font-medium transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                {!collapsed && <span className="hidden lg:inline">Import</span>}
              </button>
            )}
            {onOpenBackupSecurity && (
              <button
                type="button"
                onClick={() => {
                  hideRailTooltip();
                  onOpenBackupSecurity();
                }}
                onMouseEnter={(e) => showRailTooltip('Backups & Audit Log', undefined, e.currentTarget)}
                onMouseLeave={hideRailTooltip}
                onFocus={(e) => showRailTooltip('Backups & Audit Log', undefined, e.currentTarget)}
                onBlur={hideRailTooltip}
                title={isRailMode ? undefined : 'Encrypted Backups, Audit Log & Tax Packet'}
                aria-label="Open backups and audit log"
                className="pf-pressable flex-1 flex items-center justify-center gap-1 min-h-[30px] rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[11px] font-medium transition-colors cursor-pointer"
              >
                <DatabaseBackup className="w-3.5 h-3.5 shrink-0" />
                {!collapsed && <span className="hidden lg:inline">Vault</span>}
              </button>
            )}
          </div>
        )}
        {(() => {
          const countLabel =
            typeof accountCount === 'number'
              ? `${accountCount} ${accountCount === 1 ? 'account' : 'accounts'}`
              : null;
          const syncLine = isSyncing
            ? 'Syncing…'
            : isSimpleFinConnected
              ? lastSyncedRelative
                ? `Synced ${lastSyncedRelative}`
                : 'Synced'
              : 'Not connected';
          const tooltipText = [
            'Accounts',
            countLabel,
            syncLine,
            isSimpleFinConnected && lastSyncedFormatted ? `(${lastSyncedFormatted})` : null,
          ]
            .filter(Boolean)
            .join(' · ');
          const railAccountsMeta = countLabel ? `${countLabel} · ${syncLine}` : syncLine;

          return (
            <button
              type="button"
              id="simplefin-config-btn"
              onClick={() => {
                hideRailTooltip();
                onOpenSimpleFinModal();
              }}
              onMouseEnter={(e) => showRailTooltip('Accounts', railAccountsMeta, e.currentTarget)}
              onMouseLeave={hideRailTooltip}
              onFocus={(e) => showRailTooltip('Accounts', railAccountsMeta, e.currentTarget)}
              onBlur={hideRailTooltip}
              title={isRailMode ? undefined : tooltipText}
              aria-label={tooltipText}
              className={clsx(
                'pf-pressable w-full flex flex-col rounded-[6px] px-2.5 py-2 text-xs font-medium border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer text-left',
                collapsed ? 'items-center justify-center px-2' : 'items-center lg:items-stretch'
              )}
            >
              <span
                className={clsx(
                  'w-full flex items-center gap-2 min-w-0',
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
                    <span className="hidden lg:inline truncate text-[var(--pf-ink)]">
                      {isSyncing ? 'Syncing…' : 'Accounts'}
                    </span>
                  )}
                </span>
                {!collapsed && countLabel && (
                  <span className="hidden lg:inline text-[10.5px] font-medium tabular-nums text-[var(--pf-ink-sec)] shrink-0">
                    {countLabel}
                  </span>
                )}
              </span>

              {!collapsed && (
                <span
                  className={clsx(
                    'hidden lg:block pl-4 mt-0.5 text-[10.5px] leading-tight font-normal truncate',
                    isSimpleFinConnected ? 'text-[var(--pf-ink-muted)]' : 'text-[var(--pf-ochre-ink)]'
                  )}
                >
                  {syncLine}
                </span>
              )}
            </button>
          );
        })()}

        <div className={clsx('flex gap-1.5', collapsed ? 'flex-col' : 'flex-col lg:flex-row')}>
          <button
            type="button"
            onClick={() => {
              hideRailTooltip();
              onToggleColorMode();
            }}
            onMouseEnter={(e) =>
              showRailTooltip(colorMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode', undefined, e.currentTarget)
            }
            onMouseLeave={hideRailTooltip}
            onFocus={(e) =>
              showRailTooltip(colorMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode', undefined, e.currentTarget)
            }
            onBlur={hideRailTooltip}
            title={isRailMode ? undefined : (colorMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode')}
            aria-label={colorMode === 'dark' ? 'Light — Switch to Light Mode' : 'Dark — Switch to Dark Mode'}
            className="pf-pressable flex-1 flex items-center justify-center gap-1.5 min-h-[34px] rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-xs font-medium transition-colors cursor-pointer"
          >
            <ThemeModeIcon colorMode={colorMode} className="w-3.5 h-3.5" />
            {!collapsed && <span className="hidden lg:inline">{colorMode === 'dark' ? 'Light' : 'Dark'}</span>}
          </button>

          <button
            type="button"
            id="layout-settings-toggle-btn"
            onClick={() => {
              hideRailTooltip();
              onToggleEditMode();
            }}
            onMouseEnter={(e) =>
              showRailTooltip(isEditMode ? 'Done Customizing' : 'Customize Layout', undefined, e.currentTarget)
            }
            onMouseLeave={hideRailTooltip}
            onFocus={(e) =>
              showRailTooltip(isEditMode ? 'Done Customizing' : 'Customize Layout', undefined, e.currentTarget)
            }
            onBlur={hideRailTooltip}
            title={isRailMode ? undefined : (isEditMode ? 'Layout Editing: ON (Click to lock & save)' : 'Customize Layout')}
            aria-label={isEditMode ? 'Done customizing layout' : 'Edit layout'}
            className={clsx(
              'pf-pressable flex-1 flex items-center justify-center gap-1.5 min-h-[34px] rounded-[6px] border text-xs font-medium transition-colors cursor-pointer',
              isEditMode
                ? 'bg-[var(--pf-accent)] border-[var(--pf-accent)] text-[var(--pf-on-accent)] font-semibold'
                : 'border-[var(--pf-border)] bg-[var(--pf-surface)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
            )}
          >
            <Settings className={clsx('w-3.5 h-3.5 transition-transform duration-300', isEditMode && 'rotate-90')} />
            {!collapsed && <span className="hidden lg:inline">{isEditMode ? 'Done' : 'Edit'}</span>}
          </button>
        </div>
      </div>

      {/* G5: Instant Portaled Floating Rail Tooltip (collapsed desktop or md tablet icon rail) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isRailMode && railTooltip && (
              <motion.div
                key="pf-rail-tooltip"
                role="tooltip"
                data-pf-rail-tooltip="true"
                initial={{ opacity: 0, x: -5, y: '-50%', scale: 0.96 }}
                animate={{ opacity: 1, x: 0, y: '-50%', scale: 1, transition: SPRING_POPOVER }}
                exit={{ opacity: 0, x: -4, y: '-50%', scale: 0.97, transition: EXIT_FAST }}
                style={{
                  top: railTooltip.top,
                  left: railTooltip.left,
                  transition: getPrefersReducedMotion() ? 'none' : 'top 100ms var(--pf-ease-expressive)',
                }}
                className="fixed z-[130] pointer-events-none flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-[0_10px_28px_-6px_rgba(0,0,0,0.42)] text-[12px] leading-none whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className="absolute -left-[4.5px] top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-[var(--pf-surface)] border-l border-b border-[var(--pf-border-strong)]"
                />
                <span className="font-semibold text-[var(--pf-ink)]">{railTooltip.label}</span>
                {railTooltip.meta && (
                  <span className="tabular-nums text-[11px] font-medium text-[var(--pf-ink-sec)] pl-1.5 border-l border-[var(--pf-border)]">
                    {railTooltip.meta}
                  </span>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </aside>
  );
});
