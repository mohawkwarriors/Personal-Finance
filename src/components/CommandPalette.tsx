import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  X,
  ArrowRight,
  RefreshCw,
  Sun,
  Moon,
  Settings,
  Sparkles,
  Upload,
  ShieldCheck,
  Wallet,
  Building2,
  Receipt,
  CornerDownLeft,
} from 'lucide-react';
import clsx from 'clsx';
import type { AppTabId } from '../types';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { BACKDROP_ENTER, EXIT_FAST, SPRING_MODAL } from '../lib/motionConfig';

export interface CommandPaletteTabOption {
  id: AppTabId;
  label: string;
  balance?: string;
}

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  tabs: CommandPaletteTabOption[];
  accounts: any[];
  transactions: any[];
  colorMode: 'dark' | 'light';
  isEditMode: boolean;
  isSyncing: boolean;
  onSelectTab: (tab: AppTabId) => void;
  onInspectAccount: (account: any) => void;
  onSyncNow: () => void;
  onToggleTheme: () => void;
  onToggleEditMode: () => void;
  onOpenSmartRules: () => void;
  onOpenAccountsModal: () => void;
  onOpenCsvImport: () => void;
  onOpenBackupSecurity: () => void;
  onOpenRewardsPerks?: () => void;
  onOpenAddRewardCard?: () => void;
  onOpenLogRedemption?: () => void;
  onExportRewardsIcs?: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Navigate' | 'Accounts' | 'Transactions';
  title: string;
  subtitle?: string;
  meta?: string;
  metaTone?: 'pos' | 'neg' | 'muted';
  keywords: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

function fuzzyScore(query: string, target: string): number {
  if (!query) return 1;
  const q = query.toLowerCase().trim();
  const t = target.toLowerCase();
  if (!q) return 1;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  const idx = t.indexOf(q);
  if (idx >= 0) return 60 - Math.min(idx, 30);
  // Multi-word token AND matching
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((tok) => t.includes(tok))) {
    return 45;
  }
  // Subsequence fallback
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++;
  }
  return qi === q.length ? 20 : 0;
}

function fmtCompactMoney(val: number): string {
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  tabs,
  accounts,
  transactions,
  colorMode,
  isEditMode,
  isSyncing,
  onSelectTab,
  onInspectAccount,
  onSyncNow,
  onToggleTheme,
  onToggleEditMode,
  onOpenSmartRules,
  onOpenAccountsModal,
  onOpenCsvImport,
  onOpenBackupSecurity,
  onOpenRewardsPerks,
  onOpenAddRewardCard,
  onOpenLogRedemption,
  onExportRewardsIcs,
}) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      ...(onOpenRewardsPerks
        ? [
            {
              id: 'act-rewards-perks',
              group: 'Actions' as const,
              title: 'Manage Credit Card Perks & Reminders',
              subtitle: 'Review expiring credits, SUB spend trackers, points pools & alerts',
              keywords: 'credit card rewards perks credits reminders expiring sub points miles',
              icon: <Sparkles className="w-4 h-4" />,
              onSelect: () => {
                onClose();
                onOpenRewardsPerks();
              },
            },
          ]
        : []),
      ...(onOpenAddRewardCard
        ? [
            {
              id: 'act-rewards-add-card',
              group: 'Actions' as const,
              title: 'Add Credit Card to Rewards Tracker',
              subtitle: 'Link a synced card or pick from US card presets',
              keywords: 'add credit card amex chase capital one citi bilt rewards preset',
              icon: <Wallet className="w-4 h-4" />,
              onSelect: () => {
                onClose();
                onOpenAddRewardCard();
              },
            },
          ]
        : []),
      ...(onOpenLogRedemption
        ? [
            {
              id: 'act-rewards-redemption',
              group: 'Actions' as const,
              title: 'Log Points / Miles Redemption',
              subtitle: 'Calculate realized ¢/pt and deduct from your points pool',
              keywords: 'redeem redemption points miles cpp cents transfer partner hyatt',
              icon: <Receipt className="w-4 h-4" />,
              onSelect: () => {
                onClose();
                onOpenLogRedemption();
              },
            },
          ]
        : []),
      ...(onExportRewardsIcs
        ? [
            {
              id: 'act-rewards-ics',
              group: 'Actions' as const,
              title: 'Export Card Perk Reminders (.ics)',
              subtitle: 'Download calendar alarms for expiring credits and annual fee renewals',
              keywords: 'export ics calendar reminders alarms expiring renewal',
              icon: <Sparkles className="w-4 h-4" />,
              onSelect: () => {
                onClose();
                onExportRewardsIcs();
              },
            },
          ]
        : []),
      {
        id: 'act-sync',
        group: 'Actions',
        title: isSyncing ? 'Sync in progress…' : 'Sync Bank Accounts Now',
        subtitle: 'Refresh live balances and transactions from SimpleFIN',
        keywords: 'sync refresh bank simplefin fetch balances',
        icon: <RefreshCw className={clsx('w-4 h-4', isSyncing && 'animate-spin')} />,
        onSelect: () => {
          onClose();
          onSyncNow();
        },
      },
      {
        id: 'act-import',
        group: 'Actions',
        title: 'Import CSV / OFX / QFX Transactions',
        subtitle: 'Upload bank or credit card statements directly into your local vault',
        keywords: 'import csv ofx qfx upload statement transactions',
        icon: <Upload className="w-4 h-4" />,
        onSelect: () => {
          onClose();
          onOpenCsvImport();
        },
      },
      {
        id: 'act-backups',
        group: 'Actions',
        title: 'Backups, Audit Log & CPA Tax Packet',
        subtitle: 'Create/verify encrypted SQLite backups, view audit trail, export tax ZIP',
        keywords: 'backup restore verify audit log security tax packet cpa zip export',
        icon: <ShieldCheck className="w-4 h-4" />,
        onSelect: () => {
          onClose();
          onOpenBackupSecurity();
        },
      },
      {
        id: 'act-accounts',
        group: 'Actions',
        title: 'Manage Accounts & Manual Assets',
        subtitle: 'Add manual accounts, edit ownership, profiles, bridge & passkeys',
        keywords: 'accounts manual real estate vehicle rsu bridge passkey security profiles',
        icon: <Wallet className="w-4 h-4" />,
        onSelect: () => {
          onClose();
          onOpenAccountsModal();
        },
      },
      {
        id: 'act-smart-rules',
        group: 'Actions',
        title: 'Smart Categorization Rules',
        subtitle: 'Edit merchant auto-tagging rules and re-categorize history',
        keywords: 'smart rules categorization auto tag merchant keywords',
        icon: <Sparkles className="w-4 h-4" />,
        onSelect: () => {
          onClose();
          onOpenSmartRules();
        },
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: colorMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle dashboard color theme',
        keywords: 'theme dark light mode appearance color',
        icon: colorMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />,
        onSelect: () => {
          onClose();
          onToggleTheme();
        },
      },
      {
        id: 'act-edit',
        group: 'Actions',
        title: isEditMode ? 'Exit Layout Edit Mode' : 'Customize Dashboard Layout',
        subtitle: 'Reorder cards, change density, show/hide tabs & chart colors',
        keywords: 'edit layout customize density compact spacious reorder cards',
        icon: <Settings className="w-4 h-4" />,
        onSelect: () => {
          onClose();
          onToggleEditMode();
        },
      },
    ];

    const navItems: PaletteItem[] = tabs.map((t) => ({
      id: `tab-${t.id}`,
      group: 'Navigate',
      title: t.label,
      subtitle: 'Jump to dashboard tab',
      meta: t.balance,
      metaTone: 'muted',
      keywords: `tab section navigate ${t.label} ${t.id}`,
      icon: <ArrowRight className="w-4 h-4" />,
      onSelect: () => {
        onSelectTab(t.id);
        onClose();
      },
    }));

    const accountItems: PaletteItem[] = (accounts || []).map((acc) => {
      const bal = Number(acc.balance) || 0;
      return {
        id: `acc-${acc.id}`,
        group: 'Accounts',
        title: acc.name || 'Account',
        subtitle: [acc.orgName, acc.type].filter(Boolean).join(' · ') || 'Connected Account',
        meta: fmtCompactMoney(bal),
        metaTone: bal < 0 ? 'neg' : 'pos',
        keywords: `account ${acc.name || ''} ${acc.orgName || ''} ${acc.type || ''}`,
        icon: <Building2 className="w-4 h-4" />,
        onSelect: () => {
          onClose();
          onInspectAccount(acc);
        },
      };
    });

    return [...actions, ...navItems, ...accountItems];
  }, [
    tabs,
    accounts,
    colorMode,
    isEditMode,
    isSyncing,
    onClose,
    onSelectTab,
    onInspectAccount,
    onSyncNow,
    onToggleTheme,
    onToggleEditMode,
    onOpenSmartRules,
    onOpenAccountsModal,
    onOpenCsvImport,
    onOpenBackupSecurity,
    onOpenRewardsPerks,
    onOpenAddRewardCard,
    onOpenLogRedemption,
    onExportRewardsIcs,
  ]);

  const filteredItems = useMemo<PaletteItem[]>(() => {
    const q = query.trim();
    const baseMatches = allItems
      .map((item) => ({
        item,
        score: q
          ? Math.max(
              fuzzyScore(q, item.title) * 1.4,
              fuzzyScore(q, item.subtitle || ''),
              fuzzyScore(q, item.keywords)
            )
          : 1,
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, q ? 14 : 18)
      .map((x) => x.item);

    // Search live transactions when the user types 2+ characters
    if (q.length >= 2 && Array.isArray(transactions) && transactions.length > 0) {
      const ql = q.toLowerCase();
      const txMatches: PaletteItem[] = [];
      for (let i = 0; i < transactions.length && txMatches.length < 8; i++) {
        const tx = transactions[i];
        const desc = String(tx.description || tx.name || '');
        const cat = String(tx.category || '');
        const accName = String(tx.accountName || '');
        const amtStr = String(tx.amount ?? '');
        const hay = `${desc} ${cat} ${accName} ${tx.date || ''} ${amtStr}`.toLowerCase();
        if (hay.includes(ql)) {
          const amt = Number(tx.amount) || 0;
          txMatches.push({
            id: `tx-${tx.id || i}`,
            group: 'Transactions',
            title: desc || 'Transaction',
            subtitle: [tx.date, cat || 'Uncategorized', accName].filter(Boolean).join(' · '),
            meta: `${amt > 0 ? '+' : ''}${fmtCompactMoney(amt)}`,
            metaTone: amt > 0 ? 'pos' : 'muted',
            keywords: hay,
            icon: <Receipt className="w-4 h-4" />,
            onSelect: () => {
              const matchedAcc = (accounts || []).find(
                (a) => String(a.id) === String(tx.accountId) || (accName && a.name === accName)
              );
              onClose();
              if (matchedAcc) {
                onInspectAccount(matchedAcc);
              } else {
                onSelectTab('spending');
              }
            },
          });
        }
      }
      return [...baseMatches, ...txMatches];
    }

    return baseMatches;
  }, [allItems, query, transactions, accounts, onClose, onInspectAccount, onSelectTab]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, filteredItems.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredItems.length > 0 ? (prev - 1 + filteredItems.length) % filteredItems.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredItems[activeIndex];
      if (target) target.onSelect();
    }
  };

  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-palette-idx="${activeIndex}"]`);
    if (activeEl && typeof (activeEl as HTMLElement).scrollIntoView === 'function') {
      (activeEl as HTMLElement).scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  if (typeof document === 'undefined') return null;

  const groupedOrder: PaletteItem['group'][] = ['Actions', 'Navigate', 'Accounts', 'Transactions'];

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={modalRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: BACKDROP_ENTER }}
          exit={{ opacity: 0, transition: EXIT_FAST }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[105] bg-black/60 backdrop-blur-xs flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-3 sm:px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Quick command palette"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_MODAL }}
            exit={{ opacity: 0, scale: 0.97, y: -4, transition: EXIT_FAST }}
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-xl bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] shadow-2xl overflow-hidden flex flex-col max-h-[72dvh] text-[var(--pf-ink)]"
          >
            {/* Search Input */}
            <div className="px-4 py-3 border-b border-[var(--pf-border)] flex items-center gap-2.5 shrink-0">
              <Search className="w-4 h-4 text-[var(--pf-ink-muted)] shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded={true}
                aria-controls="pf-command-palette-list"
                aria-activedescendant={
                  filteredItems[activeIndex] ? `pf-cmd-${filteredItems[activeIndex].id}` : undefined
                }
                aria-label="Search tabs, accounts, transactions, or actions"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to tab, account, transaction, or action…"
                className="flex-1 min-w-0 bg-transparent text-sm text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="p-1 rounded text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="px-1.5 py-0.5 rounded-[5px] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[10px] font-mono text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer shrink-0"
              >
                ESC
              </button>
            </div>

            {/* Results List */}
            <div
              ref={listRef}
              id="pf-command-palette-list"
              role="listbox"
              aria-label="Command palette results"
              className="flex-1 overflow-y-auto p-2 space-y-2 card-scroll-container"
            >
              {filteredItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--pf-ink-muted)]">
                  No matches for &ldquo;{query}&rdquo;. Try a tab name, account, merchant, or action like &ldquo;import&rdquo; or &ldquo;backup&rdquo;.
                </div>
              ) : (
                groupedOrder.map((groupName) => {
                  const groupItems = filteredItems
                    .map((item, globalIdx) => ({ item, globalIdx }))
                    .filter((x) => x.item.group === groupName);
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={groupName} className="space-y-0.5">
                      <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                        {groupName}
                      </div>
                      {groupItems.map(({ item, globalIdx }) => {
                        const isSelected = globalIdx === activeIndex;
                        return (
                          <button
                            key={item.id}
                            id={`pf-cmd-${item.id}`}
                            data-palette-idx={globalIdx}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(globalIdx)}
                            onClick={item.onSelect}
                            className={clsx(
                              'w-full px-2.5 py-2 rounded-[var(--pf-radius-btn)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer',
                              isSelected
                                ? 'bg-[var(--pf-active-bg)] text-[var(--pf-ink)]'
                                : 'text-[var(--pf-ink-sec)] hover:bg-[var(--pf-surface-alt)]/60'
                            )}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span
                                className={clsx(
                                  'w-7 h-7 rounded-full border flex items-center justify-center shrink-0',
                                  isSelected
                                    ? 'bg-[var(--pf-accent-bg)] border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)]'
                                    : 'bg-[var(--pf-surface-alt)] border-[var(--pf-border)] text-[var(--pf-ink-muted)]'
                                )}
                              >
                                {item.icon}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium text-[var(--pf-ink)] truncate">
                                  {item.title}
                                </div>
                                {item.subtitle && (
                                  <div className="text-[11px] text-[var(--pf-ink-muted)] truncate">
                                    {item.subtitle}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {item.meta && (
                                <span
                                  className={clsx(
                                    'text-xs font-mono font-semibold tabular-nums',
                                    item.metaTone === 'pos'
                                      ? 'text-[var(--pf-pos-ink)]'
                                      : item.metaTone === 'neg'
                                        ? 'text-[var(--pf-neg-ink)]'
                                        : 'text-[var(--pf-ink-muted)]'
                                  )}
                                >
                                  {item.meta}
                                </span>
                              )}
                              {isSelected && (
                                <CornerDownLeft className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" aria-hidden="true" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Hints */}
            <div className="px-4 py-2 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/35 flex items-center justify-between text-[11px] text-[var(--pf-ink-muted)] shrink-0">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="font-mono px-1 py-0.5 rounded bg-[var(--pf-surface)] border border-[var(--pf-border)]">↑↓</kbd>{' '}
                  navigate
                </span>
                <span>
                  <kbd className="font-mono px-1 py-0.5 rounded bg-[var(--pf-surface)] border border-[var(--pf-border)]">↵</kbd>{' '}
                  select
                </span>
              </div>
              <span className="tabular-nums">
                {query.length < 2 ? 'Type 2+ chars to search transactions' : `${filteredItems.length} results`}
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
