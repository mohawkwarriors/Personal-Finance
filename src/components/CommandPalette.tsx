import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, ArrowRight, Eye, EyeOff, Sun, Moon, RefreshCw,
  Settings, Sliders, Sparkles, LayoutGrid, Wallet, TrendingUp,
  ShieldCheck, CreditCard, Building2, Compass, X
} from 'lucide-react';
import clsx from 'clsx';

export type AppTabId =
  | 'overview'
  | 'networth'
  | 'cash'
  | 'investments'
  | 'retirement'
  | 'spending'
  | 'income'
  | 'rentals'
  | 'zakat';

interface CommandItem {
  id: string;
  section: 'Navigation' | 'Actions' | 'Accounts';
  label: string;
  subtitle?: string;
  shortcut?: string;
  valueText?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  colorMode: 'dark' | 'light';
  isPrivacyMode: boolean;
  isEditLayoutMode: boolean;
  visibleTabs: { id: AppTabId; label: string }[];
  accounts: any[];
  onSelectTab: (tab: AppTabId) => void;
  onTogglePrivacy: () => void;
  onToggleColorMode: () => void;
  onOpenSyncModal: () => void;
  onToggleEditMode: () => void;
  onOpenAccountsModal: () => void;
  onOpenSmartRulesModal: () => void;
  onInspectAccount?: (account: any) => void;
}

function getTabForAccountCategory(category?: string): AppTabId {
  switch (category) {
    case 'cash':
      return 'cash';
    case 'investment_taxable':
      return 'investments';
    case 'investment_retirement':
      return 'retirement';
    case 'credit_card':
    case 'loan':
      return 'spending';
    default:
      return 'networth';
  }
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  colorMode,
  isPrivacyMode,
  isEditLayoutMode,
  visibleTabs,
  accounts,
  onSelectTab,
  onTogglePrivacy,
  onToggleColorMode,
  onOpenSyncModal,
  onToggleEditMode,
  onOpenAccountsModal,
  onOpenSmartRulesModal,
  onInspectAccount,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  const items = useMemo<CommandItem[]>(() => {
    const tabItems: CommandItem[] = visibleTabs.map((tab) => ({
      id: `tab_${tab.id}`,
      section: 'Navigation',
      label: tab.label,
      subtitle: 'Jump to section',
      icon: <Compass className="w-4 h-4 text-zinc-400" />,
      onSelect: () => {
        onSelectTab(tab.id);
        onClose();
      },
    }));

    const actionItems: CommandItem[] = [
      {
        id: 'act_privacy',
        section: 'Actions',
        label: isPrivacyMode ? 'Disable Privacy Mode' : 'Enable Privacy Mode',
        subtitle: isPrivacyMode ? 'Reveal sensitive balances & figures' : 'Blur all dollar amounts on screen',
        shortcut: '⌘.',
        icon: isPrivacyMode ? (
          <Eye className="w-4 h-4 text-emerald-400" />
        ) : (
          <EyeOff className="w-4 h-4 text-zinc-400" />
        ),
        onSelect: () => {
          onTogglePrivacy();
          onClose();
        },
      },
      {
        id: 'act_theme',
        section: 'Actions',
        label: colorMode === 'dark' ? 'Switch to Light Appearance' : 'Switch to Dark Appearance',
        subtitle: 'Toggle Apple-neutral light or obsidian dark mode',
        icon: colorMode === 'dark' ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4 text-indigo-400" />
        ),
        onSelect: () => {
          onToggleColorMode();
          onClose();
        },
      },
      {
        id: 'act_sync',
        section: 'Actions',
        label: 'Bank Sync & SimpleFIN Settings',
        subtitle: 'Refresh balances or switch Real / Demo data',
        icon: <RefreshCw className="w-4 h-4 text-emerald-400" />,
        onSelect: () => {
          onClose();
          onOpenSyncModal();
        },
      },
      {
        id: 'act_edit',
        section: 'Actions',
        label: isEditLayoutMode ? 'Finish Customizing Layout' : 'Customize Dashboard Layout',
        subtitle: 'Reorder, resize, or change density of bento cards',
        icon: <LayoutGrid className="w-4 h-4 text-blue-400" />,
        onSelect: () => {
          onToggleEditMode();
          onClose();
        },
      },
      {
        id: 'act_accounts',
        section: 'Actions',
        label: 'Manage Accounts & Visibility',
        subtitle: 'Rename, categorize, or hide linked accounts',
        icon: <Sliders className="w-4 h-4 text-zinc-400" />,
        onSelect: () => {
          onClose();
          onOpenAccountsModal();
        },
      },
      {
        id: 'act_rules',
        section: 'Actions',
        label: 'Smart Categorization Rules',
        subtitle: 'View or teach custom merchant rules',
        icon: <Sparkles className="w-4 h-4 text-purple-400" />,
        onSelect: () => {
          onClose();
          onOpenSmartRulesModal();
        },
      },
    ];

    const accountItems: CommandItem[] = (accounts || []).slice(0, 20).map((acc) => {
      const bal = Number(acc.balance ?? 0);
      const formattedBal = `${bal < 0 ? '-' : ''}$${Math.abs(bal).toLocaleString('en-US', {
        maximumFractionDigits: 0,
      })}`;
      const cat = acc.category || '';
      const icon =
        cat === 'cash' ? (
          <Wallet className="w-4 h-4 text-emerald-400" />
        ) : cat.includes('investment') ? (
          <TrendingUp className="w-4 h-4 text-blue-400" />
        ) : cat === 'credit_card' ? (
          <CreditCard className="w-4 h-4 text-rose-400" />
        ) : (
          <Building2 className="w-4 h-4 text-zinc-400" />
        );

      return {
        id: `acc_${acc.id}`,
        section: 'Accounts',
        label: acc.name || 'Account',
        subtitle: acc.orgName || cat.replace(/_/g, ' ') || 'Linked Account',
        valueText: formattedBal,
        icon,
        onSelect: () => {
          onClose();
          if (onInspectAccount) {
            onInspectAccount(acc);
          } else {
            onSelectTab(getTabForAccountCategory(cat));
          }
        },
      };
    });

    return [...actionItems, ...tabItems, ...accountItems];
  }, [
    visibleTabs,
    accounts,
    isPrivacyMode,
    colorMode,
    isEditLayoutMode,
    onSelectTab,
    onClose,
    onTogglePrivacy,
    onToggleColorMode,
    onOpenSyncModal,
    onToggleEditMode,
    onOpenAccountsModal,
    onOpenSmartRulesModal,
    onInspectAccount,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
        item.section.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredItems.length > 0 ? (prev - 1 + filteredItems.length) % filteredItems.length : 0
        );
      } else if (e.key === 'Enter' && filteredItems[activeIndex]) {
        e.preventDefault();
        filteredItems[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, activeIndex, onClose]);

  // Group filtered items by section while preserving flat index
  const groupedSections = useMemo(() => {
    const sections: { title: string; entries: { item: CommandItem; flatIndex: number }[] }[] = [];
    const map = new Map<string, { item: CommandItem; flatIndex: number }[]>();
    filteredItems.forEach((item, idx) => {
      if (!map.has(item.section)) {
        const arr: { item: CommandItem; flatIndex: number }[] = [];
        map.set(item.section, arr);
        sections.push({ title: item.section, entries: arr });
      }
      map.get(item.section)!.push({ item, flatIndex: idx });
    });
    return sections;
  }, [filteredItems]);

  const isLight = colorMode === 'light';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-3 sm:px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Command Palette"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className={clsx(
              'w-full max-w-xl rounded-2xl border overflow-hidden shadow-2xl',
              isLight
                ? 'bg-white/95 border-black/[0.08] text-zinc-900 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.18)]'
                : 'bg-[#121215]/95 border-white/[0.1] text-zinc-100 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.85)]'
            )}
          >
            {/* Search Input Header */}
            <div
              className={clsx(
                'flex items-center gap-3 px-4 py-3.5 border-b',
                isLight ? 'border-black/[0.06]' : 'border-white/[0.07]'
              )}
            >
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to section, search accounts, or run a command..."
                className={clsx(
                  'w-full bg-transparent text-sm outline-none placeholder:text-zinc-500',
                  isLight ? 'text-zinc-900' : 'text-zinc-100'
                )}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-1 rounded-md text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <kbd
                className={clsx(
                  'hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded border shrink-0',
                  isLight
                    ? 'bg-zinc-100 border-black/[0.08] text-zinc-500'
                    : 'bg-zinc-900 border-white/[0.08] text-zinc-400'
                )}
              >
                ESC
              </kbd>
            </div>

            {/* Results List */}
            <div
              ref={listRef}
              className="max-h-[58vh] overflow-y-auto p-2 space-y-3 card-scroll-container"
            >
              {filteredItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
                  No matching sections, accounts, or actions for &ldquo;{query}&rdquo;
                </div>
              ) : (
                groupedSections.map((group) => (
                  <div key={group.title}>
                    <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {group.title}
                    </div>
                    <div className="space-y-0.5">
                      {group.entries.map(({ item, flatIndex }) => {
                        const isSelected = flatIndex === activeIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={item.onSelect}
                            className={clsx(
                              'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer',
                              isSelected
                                ? isLight
                                  ? 'bg-zinc-100 text-zinc-950'
                                  : 'bg-white/[0.08] text-white'
                                : isLight
                                  ? 'text-zinc-700 hover:bg-zinc-50'
                                  : 'text-zinc-300 hover:bg-white/[0.04]'
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={clsx(
                                  'w-8 h-8 rounded-lg border flex items-center justify-center shrink-0',
                                  isLight
                                    ? 'bg-zinc-50 border-black/[0.06]'
                                    : 'bg-[#18181B] border-white/[0.07]'
                                )}
                              >
                                {item.icon}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs sm:text-[13px] font-medium truncate">
                                  {item.label}
                                </div>
                                {item.subtitle && (
                                  <div className="text-[11px] text-zinc-500 truncate">
                                    {item.subtitle}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {item.valueText && (
                                <span
                                  className={clsx(
                                    'text-xs font-semibold tabular-nums',
                                    isPrivacyMode && 'blur-[6px] select-none',
                                    isLight ? 'text-zinc-900' : 'text-zinc-200'
                                  )}
                                >
                                  {item.valueText}
                                </span>
                              )}
                              {item.shortcut && (
                                <kbd
                                  className={clsx(
                                    'px-1.5 py-0.5 text-[10px] font-mono rounded border',
                                    isLight
                                      ? 'bg-white border-black/[0.08] text-zinc-500'
                                      : 'bg-zinc-900 border-white/[0.08] text-zinc-400'
                                  )}
                                >
                                  {item.shortcut}
                                </kbd>
                              )}
                              {isSelected && (
                                <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Hints */}
            <div
              className={clsx(
                'px-4 py-2 border-t flex items-center justify-between text-[10px] text-zinc-500',
                isLight ? 'border-black/[0.06] bg-zinc-50/70' : 'border-white/[0.06] bg-[#0D0D10]'
              )}
            >
              <div className="flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Select</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                <span>Local-first &amp; Private</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
