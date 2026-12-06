import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Layers,
  Sliders,
  Sparkles,
  Check,
  Eye,
  EyeOff,
  LayoutList,
  X,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import clsx from 'clsx';
import { DisplayDensity } from '../layoutConfig';
import { AppTabId } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandIcon } from './BrandIcon';
import { renderNavTabIcon } from './DesktopSidebar';
import { SPRING_SNAPPY, EXIT_FAST } from '../lib/motionConfig';
import { useModalBehavior } from '../hooks/useModalBehavior';
import {
  DEFAULT_SIDEBAR_NAV_GROUPS,
  SidebarNavGroup,
  moveNavGroup,
  stepTabInNavGroups,
} from '../lib/sidebarNavConfig';

interface EditModeDockProps {
  isOpen: boolean;
  activeTabLabel: string;
  currentDensity: DisplayDensity;
  onCycleDensity: () => void;
  onApplyDensityAllTabs: () => void;
  accountsCount: number;
  onOpenAccountsModal: () => void;
  onOpenSmartRulesModal: () => void;
  allTabs: { id: AppTabId; label: string }[];
  hiddenTabs: AppTabId[];
  onToggleTabVisibility: (tab: AppTabId) => void;
  navGroups?: SidebarNavGroup[];
  onChangeNavGroups?: (updater: (prev: SidebarNavGroup[]) => SidebarNavGroup[]) => void;
  onResetNavGroups?: () => void;
  onMatchAllIconsToApp: () => void;
  onDone: () => void;
  sidebarCollapsed?: boolean;
}

/**
 * Single floating bottom dock for Layout & Workspace Customization.
 * Replaces the previous dual stacked edit banners (zero vertical layout jump).
 * Intentionally z-40 so all z-50 modals (Accounts, Smart Rules, SimpleFIN) cleanly overlay it.
 */
export const EditModeDock: React.FC<EditModeDockProps> = ({
  isOpen,
  activeTabLabel,
  currentDensity,
  onCycleDensity,
  onApplyDensityAllTabs,
  accountsCount,
  onOpenAccountsModal,
  onOpenSmartRulesModal,
  allTabs,
  hiddenTabs,
  onToggleTabVisibility,
  navGroups = DEFAULT_SIDEBAR_NAV_GROUPS,
  onChangeNavGroups,
  onResetNavGroups,
  onMatchAllIconsToApp,
  onDone,
  sidebarCollapsed = false,
}) => {
  const [isTabsModalOpen, setIsTabsModalOpen] = useState(false);
  const tabsModalRef = useModalBehavior(isTabsModalOpen, () => setIsTabsModalOpen(false));
  const hiddenSet = React.useMemo(() => new Set<AppTabId>(hiddenTabs), [hiddenTabs]);
  const tabLabelMap = React.useMemo(() => {
    const m = new Map<AppTabId, string>();
    allTabs.forEach((t) => m.set(t.id, t.label));
    return m;
  }, [allTabs]);
  const visibleCount = Math.max(0, allTabs.length - hiddenTabs.length);

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
            exit={{ opacity: 0, y: 12, scale: 0.96, transition: EXIT_FAST }}
            data-no-tab-swipe="true"
            role="region"
            aria-label="Layout customization toolbar"
            className={clsx(
              'fixed bottom-[74px] md:bottom-5 left-3 right-3 z-40 flex justify-center pointer-events-none select-none',
              sidebarCollapsed ? 'md:left-[72px]' : 'md:left-[72px] lg:left-[248px]'
            )}
          >
            <div className="pointer-events-auto w-max max-w-full flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--pf-radius-menu)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]/95 backdrop-blur-xl shadow-2xl overflow-x-auto no-scrollbar">
              {/* Status Indicator */}
              <div className="hidden sm:flex items-center gap-1.5 px-2 text-xs font-medium text-[var(--pf-ink)] shrink-0">
                <span className="w-2 h-2 rounded-full bg-[var(--pf-accent)]" />
                <span>Editing {activeTabLabel}</span>
              </div>

              <div className="hidden sm:block h-4 w-px bg-[var(--pf-border-strong)] shrink-0" aria-hidden="true" />

              {/* Density Cycle + All Tabs */}
              <div className="inline-flex items-center rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={onCycleDensity}
                  className="pf-pressable px-2.5 py-1.5 min-h-[44px] md:min-h-0 md:px-2 md:py-1 rounded-[5px] text-[11px] font-medium text-[var(--pf-ink)] hover:bg-[var(--pf-surface)] transition-colors flex items-center gap-1.5 capitalize cursor-pointer"
                  title={`Display Density: ${currentDensity}. Click to cycle Compact / Comfortable / Spacious.`}
                >
                  <Layers className="w-3.5 h-3.5 text-[var(--pf-accent-ink)] shrink-0" />
                  <span className="inline-block overflow-hidden min-w-[66px] text-left">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={currentDensity}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={EXIT_FAST}
                        className="inline-block"
                      >
                        {currentDensity}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onApplyDensityAllTabs}
                  className="pf-pressable px-2 py-1.5 min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:px-1.5 md:py-1 rounded-[5px] text-[10px] font-medium text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface)] transition-colors flex items-center justify-center cursor-pointer"
                  title="Apply current density to all tabs"
                >
                  All
                </button>
              </div>

              {/* Accounts Modal */}
              <button
                type="button"
                onClick={onOpenAccountsModal}
                className="pf-pressable px-3 py-1.5 min-h-[44px] md:min-h-0 md:px-2.5 rounded-[6px] text-[11px] font-medium border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink)] transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                title="Configure account visibility, ownership, custom names, and tab categorization"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" />
                <span>Accounts</span>
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] tabular-nums">
                  {accountsCount}
                </span>
              </button>

              {/* Smart Rules Modal */}
              <button
                type="button"
                onClick={onOpenSmartRulesModal}
                className="pf-pressable px-3 py-1.5 min-h-[44px] md:min-h-0 md:px-2.5 rounded-[6px] text-[11px] font-medium border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink)] transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                title="View and teach custom merchant categorization rules"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" />
                <span>Rules</span>
              </button>

              {/* Tab Visibility & Group Order Modal Trigger (mobile & collapsed sidebar parity) */}
              <button
                type="button"
                onClick={() => setIsTabsModalOpen(true)}
                className="pf-pressable px-3 py-1.5 min-h-[44px] md:min-h-0 md:px-2.5 rounded-[6px] text-[11px] font-medium border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink)] transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                title="Show, hide, rename groups, or reorder navigation tabs"
              >
                <LayoutList className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" />
                <span>Tabs</span>
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] tabular-nums">
                  {visibleCount}/{allTabs.length}
                </span>
              </button>

              {/* Match All Icons to App Brand Icon */}
              <button
                type="button"
                onClick={onMatchAllIconsToApp}
                className="pf-pressable hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-[11px] font-medium border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors shrink-0 cursor-pointer"
                title="Set all card container icons in this tab to match the Application Icon"
              >
                <BrandIcon showContainer={false} className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
                <span>Match Icons</span>
              </button>

              <div className="hidden md:flex shrink-0">
                <PWAInstallButton variant="compact" />
              </div>

              {/* Done Button */}
              <button
                type="button"
                onClick={onDone}
                className="pf-pressable px-3.5 py-1.5 min-h-[44px] md:min-h-0 md:px-3 rounded-[6px] text-[11px] font-semibold bg-[var(--pf-accent)] hover:opacity-90 text-white transition-opacity flex items-center gap-1 shrink-0 cursor-pointer ml-0.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Portaled Navigation Groups & Visible Tabs Manager Modal */}
      {isTabsModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setIsTabsModalOpen(false);
            }}
          >
            <div
              ref={tabsModalRef}
              role="dialog"
              aria-modal="true"
              aria-label="Manage Navigation Groups and Visible Tabs"
              className="w-full max-w-md rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl overflow-hidden text-[var(--pf-ink)] flex flex-col max-h-[85vh]"
            >
              <div className="px-4 py-3 border-b border-[var(--pf-border)] flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--pf-ink)]">Navigation Groups &amp; Tabs</h3>
                  <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                    Rename groups, reorder tabs across groups, or show/hide tabs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTabsModalOpen(false)}
                  aria-label="Close modal"
                  className="w-8 h-8 rounded-[6px] hover:bg-[var(--pf-surface-alt)] flex items-center justify-center text-[var(--pf-ink-sec)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 space-y-3 overflow-y-auto flex-1">
                {navGroups.map((group, groupIdx) => (
                  <div
                    key={group.id}
                    className="p-2.5 rounded-[9px] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] space-y-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={group.label}
                        maxLength={28}
                        aria-label={`Group ${groupIdx + 1} name`}
                        onChange={(e) => {
                          if (!onChangeNavGroups) return;
                          const val = e.target.value;
                          onChangeNavGroups((prev) =>
                            prev.map((g) => (g.id === group.id ? { ...g, label: val } : g))
                          );
                        }}
                        onBlur={() => {
                          if (!onChangeNavGroups) return;
                          onChangeNavGroups((prev) =>
                            prev.map((g) =>
                              g.id === group.id ? { ...g, label: g.label.trim() || `Group ${groupIdx + 1}` } : g
                            )
                          );
                        }}
                        className="flex-1 min-w-0 h-7 px-2 rounded-[5px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-semibold uppercase tracking-[0.04em] text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
                      />
                      {onChangeNavGroups && (
                        <>
                          <button
                            type="button"
                            disabled={groupIdx === 0}
                            onClick={() => onChangeNavGroups((prev) => moveNavGroup(prev, group.id, groupIdx - 1))}
                            aria-label={`Move ${group.label} group up`}
                            className="w-7 h-7 rounded-[5px] border border-[var(--pf-border)] bg-[var(--pf-surface)] disabled:opacity-30 flex items-center justify-center text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={groupIdx >= navGroups.length - 1}
                            onClick={() => onChangeNavGroups((prev) => moveNavGroup(prev, group.id, groupIdx + 1))}
                            aria-label={`Move ${group.label} group down`}
                            className="w-7 h-7 rounded-[5px] border border-[var(--pf-border)] bg-[var(--pf-surface)] disabled:opacity-30 flex items-center justify-center text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          {group.ids.length === 0 && navGroups.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                onChangeNavGroups((prev) => prev.filter((g) => g.id !== group.id))
                              }
                              aria-label={`Delete empty ${group.label} group`}
                              className="w-7 h-7 rounded-[5px] border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:bg-[var(--pf-neg-bg)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {group.ids.length === 0 ? (
                      <div className="text-[11px] text-[var(--pf-ink-muted)] text-center py-1.5 border border-dashed border-[var(--pf-border-strong)] rounded-[6px]">
                        No tabs in this group — move a tab with arrows or drag in sidebar
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {group.ids.map((tabId, tabIdx) => {
                          const label = tabLabelMap.get(tabId) || tabId;
                          const isHidden = hiddenSet.has(tabId);
                          const canToggle = isHidden || visibleCount > 1;
                          const isFirstOverall = groupIdx === 0 && tabIdx === 0;
                          const isLastOverall =
                            groupIdx === navGroups.length - 1 && tabIdx === group.ids.length - 1;
                          return (
                            <div
                              key={tabId}
                              className={clsx(
                                'px-2.5 py-1.5 rounded-[7px] border flex items-center justify-between gap-2 text-xs font-medium',
                                isHidden
                                  ? 'bg-[var(--pf-surface)]/40 border-dashed border-[var(--pf-border-strong)] text-[var(--pf-ink-muted)]'
                                  : 'bg-[var(--pf-surface)] border-[var(--pf-border)] text-[var(--pf-ink)]'
                              )}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span className={isHidden ? 'text-[var(--pf-ink-muted)]' : 'text-[var(--pf-accent-ink)]'}>
                                  {renderNavTabIcon(tabId, 'w-4 h-4')}
                                </span>
                                <span className={clsx('truncate', isHidden && 'line-through')}>{label}</span>
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {onChangeNavGroups && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isFirstOverall}
                                      onClick={() => onChangeNavGroups((prev) => stepTabInNavGroups(prev, tabId, -1))}
                                      aria-label={`Move ${label} up`}
                                      className="w-6 h-6 rounded-[5px] hover:bg-[var(--pf-surface-alt)] disabled:opacity-25 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isLastOverall}
                                      onClick={() => onChangeNavGroups((prev) => stepTabInNavGroups(prev, tabId, 1))}
                                      aria-label={`Move ${label} down`}
                                      className="w-6 h-6 rounded-[5px] hover:bg-[var(--pf-surface-alt)] disabled:opacity-25 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  disabled={!canToggle}
                                  onClick={() => onToggleTabVisibility(tabId)}
                                  className={clsx(
                                    'inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-[5px] border shrink-0',
                                    !canToggle
                                      ? 'opacity-40 cursor-not-allowed border-[var(--pf-border)] text-[var(--pf-ink-muted)]'
                                      : isHidden
                                        ? 'bg-[var(--pf-surface-alt)] border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer'
                                        : 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)] cursor-pointer'
                                  )}
                                >
                                  {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                  <span>{isHidden ? 'Hidden' : 'Visible'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {onChangeNavGroups && (
                <div className="px-4 py-2.5 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeNavGroups((prev) => [
                        ...prev,
                        { id: `group_${Date.now()}`, label: 'New Group', ids: [] },
                      ])
                    }
                    className="px-2.5 py-1.5 rounded-[6px] text-xs font-medium bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/30 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Group
                  </button>
                  {onResetNavGroups && (
                    <button
                      type="button"
                      onClick={onResetNavGroups}
                      className="px-2.5 py-1.5 rounded-[6px] text-xs font-medium bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] border border-[var(--pf-border-strong)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
