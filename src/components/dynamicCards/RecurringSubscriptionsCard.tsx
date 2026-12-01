import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Repeat, Plus, Search, Calendar, Filter, Sparkles, Check, X,
  Trash2, AlertCircle, DollarSign, Tag, ArrowUpDown, ChevronDown,
  ShieldCheck, CreditCard, ChevronRight, Eye, EyeOff
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, normalizeDensity } from '../../layoutConfig';
import { detectRecurringObligations, cleanTransactionName } from '../../lib/transactionUtils';
import { ContainerIcon } from '../ContainerIcon';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { useModalBehavior } from '../../hooks/useModalBehavior';

export interface SubscriptionItem {
  id: string;
  name: string;
  category: string;
  amount: number;
  frequency: 'Monthly' | 'Annual';
  dueDay: number | string;
  paidFrom: string;
  isAutoDetected?: boolean;
  isActive?: boolean;
}

interface CardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  THEME: {
    bg: string;
    card: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    alert: string;
  };
  accounts?: any[];
  transactions?: any[];
  recurringExpensesList?: any[];
  totalMonthlyRecurring?: number;
  isSimpleFinConnected?: boolean;
  cardId?: string;
  getTitle?: (cardId: string, fallback: string) => string;
  customIcons?: Record<string, string>;
}

const CUSTOM_SUBSCRIPTIONS_KEY = 'finance_custom_recurring_subscriptions_v1';
const PAUSED_SUBSCRIPTIONS_KEY = 'finance_paused_subscriptions_ids_v1';

export function isHomeOrResidenceExpense(item: { name?: string; category?: string; description?: string }): boolean {
  const text = `${item.name || ''} ${item.category || ''} ${item.description || ''}`.toLowerCase();
  const homeKeywords = [
    'hoa', 'home insurance', 'homeowners insurance', 'hazard insurance', 'rent', 'mortgage', 'lease',
    'lawn', 'landscaping', 'lawn guy', 'yard', 'pest control', 'property tax', 'housekeeping',
    'maid service', 'cleaning service', 'home repair', 'roofing', 'plumbing service', 'solar payment',
    'primary residence', 'condo fee', 'apartment rent'
  ];
  return homeKeywords.some(kw => text.includes(kw));
}

const PRESET_DEMO_SUBSCRIPTIONS: SubscriptionItem[] = [
  { id: 'sub_demo_1', name: 'Netflix Premium 4K', category: 'Entertainment', amount: 22.99, frequency: 'Monthly', dueDay: 14, paidFrom: 'Chase Checking', isActive: true },
  { id: 'sub_demo_2', name: 'Spotify Family Plan', category: 'Entertainment', amount: 19.99, frequency: 'Monthly', dueDay: 8, paidFrom: 'Amex Gold', isActive: true },
  { id: 'sub_demo_3', name: 'ChatGPT Plus (OpenAI)', category: 'Software & AI', amount: 20.00, frequency: 'Monthly', dueDay: 19, paidFrom: 'Chase Checking', isActive: true },
  { id: 'sub_demo_4', name: 'Apple One Premier', category: 'Entertainment', amount: 37.95, frequency: 'Monthly', dueDay: 25, paidFrom: 'Apple Card', isActive: true },
  { id: 'sub_demo_5', name: 'Verizon Unlimited Mobile', category: 'Telecom & Phone', amount: 95.00, frequency: 'Monthly', dueDay: 3, paidFrom: 'Chase Checking', isActive: true },
  { id: 'sub_demo_6', name: 'Equinox Fitness Club', category: 'Health & Fitness', amount: 240.00, frequency: 'Monthly', dueDay: 1, paidFrom: 'Chase Sapphire', isActive: true },
  { id: 'sub_demo_7', name: 'Geico Auto Insurance', category: 'Auto & Vehicle', amount: 145.00, frequency: 'Monthly', dueDay: 12, paidFrom: 'High Yield Savings', isActive: true },
  { id: 'sub_demo_8', name: 'Toyota Financial (Car Payment)', category: 'Auto & Vehicle', amount: 425.00, frequency: 'Monthly', dueDay: 5, paidFrom: 'Chase Checking', isActive: true },
  { id: 'sub_demo_9', name: 'Lemonade Pet Insurance', category: 'Pets & Insurance', amount: 48.50, frequency: 'Monthly', dueDay: 18, paidFrom: 'Chase Checking', isActive: true },
  { id: 'sub_demo_10', name: 'Chewy Pet Care Autoship', category: 'Pets & Insurance', amount: 64.00, frequency: 'Monthly', dueDay: 22, paidFrom: 'Chase Checking', isActive: true },
];

export const RecurringSubscriptionsCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  recurringExpensesList,
  totalMonthlyRecurring = 0,
  isSimpleFinConnected = false,
  cardId = 'spend_recurring_expenses',
  getTitle = (_, fallback) => fallback,
  customIcons = {},
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  // Local state
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'amount_desc' | 'amount_asc' | 'due_date' | 'name'>('amount_desc');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const modalRef = useModalBehavior(isModalOpen, () => setIsModalOpen(false));

  // Custom user-added subscriptions state stored in localStorage
  const [customSubs, setCustomSubs] = useState<SubscriptionItem[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(CUSTOM_SUBSCRIPTIONS_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            return parsed
              .filter((x: any) => x && typeof x === 'object' && typeof x.name === 'string')
              .map((x: any, idx: number): SubscriptionItem => {
                const amt = Number(x.amount);
                return {
                  id: typeof x.id === 'string' && x.id ? x.id : `sub_recovered_${idx}`,
                  name: x.name,
                  category: typeof x.category === 'string' && x.category ? x.category : 'Other',
                  amount: Number.isFinite(amt) ? Math.max(0, amt) : 0,
                  frequency: x.frequency === 'Annual' ? 'Annual' : 'Monthly',
                  dueDay: typeof x.dueDay === 'number' || typeof x.dueDay === 'string' ? x.dueDay : 15,
                  paidFrom: typeof x.paidFrom === 'string' ? x.paidFrom : 'Checking',
                  isAutoDetected: Boolean(x.isAutoDetected),
                  isActive: x.isActive !== false,
                };
              });
          }
          localStorage.removeItem(CUSTOM_SUBSCRIPTIONS_KEY);
        } catch {
          try {
            localStorage.removeItem(CUSTOM_SUBSCRIPTIONS_KEY);
          } catch {}
        }
      }
    }
    return [];
  });

  // Paused IDs state stored in localStorage
  const [pausedIds, setPausedIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(PAUSED_SUBSCRIPTIONS_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed.filter((x: any) => typeof x === 'string');
          localStorage.removeItem(PAUSED_SUBSCRIPTIONS_KEY);
        } catch {
          try {
            localStorage.removeItem(PAUSED_SUBSCRIPTIONS_KEY);
          } catch {}
        }
      }
    }
    return [];
  });

  // Form state for adding custom subscription
  const [newSubName, setNewSubName] = useState('');
  const [newSubCategory, setNewSubCategory] = useState('Entertainment');
  const [newSubAmount, setNewSubAmount] = useState('');
  const [newSubFrequency, setNewSubFrequency] = useState<'Monthly' | 'Annual'>('Monthly');
  const [newSubDueDay, setNewSubDueDay] = useState<number>(15);
  const [newSubPaidFrom, setNewSubPaidFrom] = useState('');

  const didMountSubsRef = React.useRef(false);
  const didMountPausedRef = React.useRef(false);

  // Persist custom subscriptions (skip redundant write on initial mount)
  useEffect(() => {
    if (!didMountSubsRef.current) {
      didMountSubsRef.current = true;
      return;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(CUSTOM_SUBSCRIPTIONS_KEY, JSON.stringify(customSubs));
    }
  }, [customSubs]);

  // Persist paused IDs (skip redundant write on initial mount)
  useEffect(() => {
    if (!didMountPausedRef.current) {
      didMountPausedRef.current = true;
      return;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(PAUSED_SUBSCRIPTIONS_KEY, JSON.stringify(pausedIds));
    }
  }, [pausedIds]);

  // Consolidate subscriptions from Bank Detection, Preset/Props, and Custom User Additions
  const allSubscriptions = useMemo(() => {
    const list: SubscriptionItem[] = [];
    const seenNames = new Set<string>();

    // 1. Auto-detected from live transactions only if recurringExpensesList prop was not supplied
    const autoDetected = Array.isArray(recurringExpensesList)
      ? []
      : detectRecurringObligations(transactions);
    autoDetected.forEach(item => {
      const normName = item.name.trim().toLowerCase();
      if (!seenNames.has(normName)) {
        seenNames.add(normName);
        list.push({
          id: `auto_${item.id}`,
          name: item.name,
          category: item.category || 'Subscriptions',
          amount: item.amount,
          frequency: (item.frequency === 'Annual' || item.frequency === 'yearly') ? 'Annual' : 'Monthly',
          dueDay: item.dueDay || '15th',
          paidFrom: item.paidFrom || 'Checking',
          isAutoDetected: true,
          isActive: true
        });
      }
    });

    // 2. Add from props.recurringExpensesList if provided
    (recurringExpensesList || []).forEach(item => {
      const normName = (item.name || item.description || '').trim().toLowerCase();
      if (normName && !seenNames.has(normName)) {
        seenNames.add(normName);
        list.push({
          id: `prop_${item.id || Math.random()}`,
          name: item.name || item.description,
          category: item.category || 'Subscriptions',
          amount: Number(item.amount || 0),
          frequency: 'Monthly',
          dueDay: item.dueDay || 1,
          paidFrom: item.paidFrom || 'Primary Account',
          isAutoDetected: item.isAutoDetected,
          isActive: true
        });
      }
    });

    // 3. If no live transactions/props exist yet (demo state), load preset demo list
    if (list.length === 0 && !isSimpleFinConnected) {
      PRESET_DEMO_SUBSCRIPTIONS.forEach(item => {
        const normName = item.name.trim().toLowerCase();
        if (!seenNames.has(normName)) {
          seenNames.add(normName);
          list.push({ ...item });
        }
      });
    }

    // 4. Merge user-added custom subscriptions
    customSubs.forEach(item => {
      const normName = (item.name || '').trim().toLowerCase();
      if (normName && !seenNames.has(normName)) {
        seenNames.add(normName);
        list.push({ ...item });
      }
    });

    // Mark paused state and filter out primary residence/home expenses (which belong in the Home Spending card)
    return list
      .filter(sub => !isHomeOrResidenceExpense(sub))
      .map(sub => ({
        ...sub,
        isActive: !pausedIds.includes(sub.id)
      }));
  }, [transactions, recurringExpensesList, customSubs, pausedIds, isSimpleFinConnected]);

  // Compute stats
  const activeSubs = useMemo(() => allSubscriptions.filter(s => s.isActive), [allSubscriptions]);
  const totalMonthly = useMemo(() => {
    return activeSubs.reduce((sum, s) => {
      const monthlyAmount = s.frequency === 'Annual' ? s.amount / 12 : s.amount;
      return sum + monthlyAmount;
    }, 0);
  }, [activeSubs]);

  const totalAnnual = totalMonthly * 12;

  // Next upcoming renewal calculate
  const nextRenewal = useMemo(() => {
    if (activeSubs.length === 0) return null;
    const currentDay = new Date().getDate();
    const sortedByDay = [...activeSubs].sort((a, b) => {
      const dayA = typeof a.dueDay === 'number' ? a.dueDay : parseInt(String(a.dueDay)) || 15;
      const dayB = typeof b.dueDay === 'number' ? b.dueDay : parseInt(String(b.dueDay)) || 15;
      const diffA = dayA >= currentDay ? dayA - currentDay : dayA + 30 - currentDay;
      const diffB = dayB >= currentDay ? dayB - currentDay : dayB + 30 - currentDay;
      return diffA - diffB;
    });
    return sortedByDay[0];
  }, [activeSubs]);

  // Filter & Sort
  const filteredSubscriptions = useMemo(() => {
    return allSubscriptions.filter(sub => {
      const matchCat = selectedCategory === 'All' || (sub.category || '').toLowerCase().includes(selectedCategory.toLowerCase());
      const matchSearch = searchQuery === '' || (sub.name || '').toLowerCase().includes(searchQuery.toLowerCase()) || (sub.paidFrom || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    }).sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'due_date') {
        const dayA = typeof a.dueDay === 'number' ? a.dueDay : parseInt(String(a.dueDay)) || 15;
        const dayB = typeof b.dueDay === 'number' ? b.dueDay : parseInt(String(b.dueDay)) || 15;
        return dayA - dayB;
      }
      return 0;
    });
  }, [allSubscriptions, selectedCategory, searchQuery, sortBy]);

  // Handlers
  const handleTogglePause = (id: string) => {
    if (pausedIds.includes(id)) {
      setPausedIds(pausedIds.filter(i => i !== id));
    } else {
      setPausedIds([...pausedIds, id]);
    }
  };

  const handleDeleteCustomSub = (id: string) => {
    setCustomSubs(customSubs.filter(s => s.id !== id));
  };

  const handleAddSubscriptionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim() || !newSubAmount || isNaN(Number(newSubAmount))) return;

    const newSub: SubscriptionItem = {
      id: `custom_${Date.now()}`,
      name: newSubName.trim(),
      category: newSubCategory,
      amount: Math.abs(Number(newSubAmount)),
      frequency: newSubFrequency,
      dueDay: newSubDueDay,
      paidFrom: newSubPaidFrom.trim() || 'Primary Account',
      isAutoDetected: false,
      isActive: true,
    };

    setCustomSubs([newSub, ...customSubs]);

    // Reset form
    setNewSubName('');
    setNewSubAmount('');
    setNewSubPaidFrom('');
    setIsModalOpen(false);
  };

  const titleText = getTitle(cardId, 'Recurring & Subscriptions');
  const h3SliceCount = normalizeDensity(layoutDensity) === 'compact' ? 2 : 3;

  return (
    <div className={clsx("w-full h-full flex flex-col select-text relative", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <ContainerIcon iconId={customIcons[cardId]} defaultIcon={Repeat} className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <h2 className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] truncate whitespace-nowrap leading-tight">{titleText}</h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden @card-std:inline text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">{activeSubs.length} Active</span>
          {!isH1 && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              aria-label="Add recurring subscription"
              className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-zinc-200 bg-zinc-800/70 border border-white/[0.08] rounded-md hover:bg-zinc-800 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3 h-3 text-zinc-400" />
              <span className="hidden @card-std:inline">Add Recurring</span>
            </button>
          )}
        </div>
      </div>

      {/* Band 2: Canonical Top-Left Hero Amount */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0", !isH1 && "mb-1.5")}>
        <div className="inline-flex items-baseline min-w-0">
          <CurrencyDisplay
            value={totalMonthly}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)]")}
          />
          <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-muted)] ml-1 shrink-0">/mo</span>
        </div>
        <span className="text-[10.5px] sm:text-[11px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">
          ${totalAnnual.toFixed(0)}/yr
        </span>
      </div>

      {/* COMPACT H1 RENDER */}
      {isH1 && (
        <div className="mt-auto pt-0.5 flex justify-between items-center text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums shrink-0 min-w-0">
          <span className="truncate min-w-0">Next: {nextRenewal ? `${nextRenewal.name} ($${nextRenewal.amount.toFixed(2)})` : 'None upcoming'}</span>
        </div>
      )}

      {/* MEDIUM H2 RENDER */}
      {isH2 && (
        <div className="flex-1 min-h-0 flex flex-col justify-between md:my-auto space-y-1.5 min-w-0">
          {nextRenewal && (
            <div className="py-1 px-2 rounded-lg bg-zinc-900/50 border border-white/[0.05] flex items-center justify-between gap-2 text-xs shrink-0 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span className="text-zinc-400 shrink-0 hidden @card-std:inline">Upcoming:</span>
                <strong className="text-[#F4F4F5] font-medium truncate min-w-0">{nextRenewal.name}</strong>
              </div>
              <span className="font-semibold tabular-nums text-[#F4F4F5] shrink-0">${nextRenewal.amount.toFixed(2)}</span>
            </div>
          )}

          <div className="divide-y divide-white/[0.06] overflow-hidden no-scrollbar flex-1 min-h-0 min-w-0">
            {filteredSubscriptions.slice(0, 2).map((sub) => (
              <div
                key={sub.id}
                className={clsx(
                  "flex items-center justify-between py-1.5 first:pt-0.5 transition-colors text-xs min-w-0 gap-2",
                  !sub.isActive && "opacity-50"
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-medium text-[#F4F4F5] truncate">{sub.name}</span>
                    {sub.isAutoDetected && (
                      <span className="hidden @card-std:inline text-[10px] text-zinc-400 bg-zinc-800/70 border border-white/[0.05] px-1.5 py-0.5 rounded shrink-0">Synced</span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#A1A1AA] mt-0.5 truncate">
                    {sub.category} · {sub.paidFrom} · Due {sub.dueDay}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-semibold tabular-nums text-[#F4F4F5] block">${sub.amount.toFixed(2)}</span>
                  <span className="text-[10px] text-zinc-500">{sub.frequency}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TALL H3 / H4 RENDER (FULL INTERACTIVE CARD) */}
      {(isH3 || isH4) && (
        <div className="flex-1 min-h-0 flex flex-col justify-between md:my-auto space-y-2">
          {/* SEARCH & CATEGORY FILTER BAR */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 shrink-0 min-w-0">
            {/* Category Tabs with horizontal scroll fade cue */}
            <div className="relative w-full max-w-full min-w-0 sm:flex-1">
              <div className={clsx(
                "w-full flex items-center gap-0.5 p-0.5 bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] rounded-lg overflow-x-auto overflow-y-hidden no-scrollbar",
                cardWidth === 'large' ? "pr-4 xl:pr-0.5" : "pr-4"
              )}>
                {['All', 'Entertainment', 'Software & AI', 'Utilities & Phone', 'Health & Fitness', 'Housing & Bills'].map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={clsx(
                      "px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer",
                      selectedCategory === cat
                        ? "bg-zinc-800 text-[#F4F4F5] shadow-xs"
                        : "text-[#A1A1AA] hover:text-zinc-200"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div
                className={clsx(
                  "pointer-events-none absolute right-0.5 top-0.5 bottom-0.5 w-4 rounded-r-md bg-gradient-to-l from-[var(--pf-surface-alt)] via-[var(--pf-surface-alt)]/80 to-transparent",
                  cardWidth === 'large' && "xl:hidden"
                )}
                aria-hidden="true"
              />
            </div>

            {/* Search & Sort Input */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex-1 min-w-0 sm:w-44">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  aria-label="Search subscriptions"
                  placeholder="Search subscriptions..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-zinc-900/70 border border-white/[0.07] rounded-lg pl-8 pr-2.5 py-1 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear subscription search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <select
                value={sortBy}
                aria-label="Sort subscriptions"
                onChange={(e: any) => setSortBy(e.target.value)}
                className="bg-zinc-900/70 border border-white/[0.07] text-xs text-zinc-300 rounded-lg px-2 py-1 focus:outline-none focus:border-zinc-500 shrink-0"
              >
                <option value="amount_desc">Cost (High → Low)</option>
                <option value="amount_asc">Cost (Low → High)</option>
                <option value="due_date">Due Date</option>
                <option value="name">Name (A-Z)</option>
              </select>
            </div>
          </div>

          {/* SUBSCRIPTION LIST CONTAINER */}
          <div className="flex-1 min-h-0 overflow-hidden divide-y divide-white/[0.06] pr-0.5">
            {filteredSubscriptions.length === 0 ? (
              <div className="py-8 text-center text-[#A1A1AA] text-xs my-auto">
                No matching recurring subscriptions or bills found.
              </div>
            ) : (
              filteredSubscriptions.slice(0, isH4 ? 5 : h3SliceCount).map((sub) => (
                <div
                  key={sub.id}
                  className={clsx(
                    "flex items-center justify-between gap-2 py-2 first:pt-1 transition-all text-xs group",
                    !sub.isActive && "opacity-50"
                  )}
                >
                  {/* Left info */}
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className={clsx(
                      "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-semibold text-xs border",
                      sub.isActive ? "bg-zinc-800/70 text-zinc-300 border-white/[0.06]" : "bg-zinc-900 text-zinc-500 border-white/[0.04]"
                    )}>
                      {sub.name.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={clsx("font-medium truncate", sub.isActive ? "text-[#F4F4F5]" : "text-zinc-500 line-through")}>
                          {sub.name}
                        </span>
                        {sub.isAutoDetected && (
                          <span className="hidden sm:inline text-[10px] font-medium text-zinc-400 bg-zinc-800/60 px-1.5 py-0.5 rounded border border-white/[0.06] shrink-0">
                            Synced
                          </span>
                        )}
                        {!sub.isActive && (
                          <span className="text-[10px] font-medium text-zinc-500 bg-zinc-800/60 px-1.5 py-0.5 rounded shrink-0">
                            Paused
                          </span>
                        )}
                      </div>

                      {/* Clean single-line truncated metadata on mobile */}
                      <div className="text-[11px] text-[#A1A1AA] mt-0.5 truncate">
                        {sub.category} · {sub.paidFrom} · Due {sub.dueDay}
                      </div>
                    </div>
                  </div>

                  {/* Right Price & Actions */}
                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <div className="text-right">
                      <span className="font-semibold tabular-nums text-[#F4F4F5] text-xs sm:text-sm block">
                        ${sub.amount.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-zinc-500 block tabular-nums">
                        {sub.frequency === 'Annual' ? `$${(sub.amount / 12).toFixed(2)}/mo eq.` : '/mo'}
                      </span>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => handleTogglePause(sub.id)}
                        aria-label={sub.isActive ? `Pause ${sub.name}` : `Reactivate ${sub.name}`}
                        title={sub.isActive ? "Pause subscription tracking" : "Reactivate subscription"}
                        className="p-1.5 rounded-lg border border-white/[0.06] bg-zinc-800/60 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {sub.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>

                      {sub.id.startsWith('custom_') && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomSub(sub.id)}
                          aria-label={`Delete ${sub.name}`}
                          title="Delete custom subscription"
                          className="p-1.5 rounded-lg bg-zinc-800/60 text-zinc-400 hover:text-rose-400 border border-white/[0.06] hover:border-rose-500/30 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* FOOTER SUMMARY */}
      {!isH1 && (
        <div className="pt-2 mt-1 border-t border-white/[0.06] text-xs text-[#A1A1AA] flex items-center justify-between shrink-0">
          <span>Active Annualized Run-Rate</span>
          <span className="font-semibold tabular-nums text-[#F4F4F5]">
            ${totalAnnual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/yr
          </span>
        </div>
      )}

      {/* ADD SUBSCRIPTION MODAL */}
      {isModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
          onClick={() => setIsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Add Recurring Subscription"
        >
          <div
            ref={modalRef}
            className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5 w-full max-w-md shadow-2xl relative max-h-[90vh] overflow-y-auto card-scroll-container"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-zinc-800/60 border border-white/[0.06] flex items-center justify-center">
                  <Repeat className="w-4 h-4 text-zinc-300" />
                </div>
                <h2 className="font-semibold text-sm text-[#F4F4F5]">Add Recurring Subscription</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubscriptionSubmit} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="sub-name-input" className="block text-[#A1A1AA] mb-1 font-medium">Service / Merchant Name</label>
                <input
                  id="sub-name-input"
                  type="text"
                  required
                  placeholder="e.g. Netflix, ChatGPT, Gym, Internet"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg px-3 py-2 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sub-cost-input" className="block text-[#A1A1AA] mb-1 font-medium">Cost ($)</label>
                  <input
                    id="sub-cost-input"
                    type="number"
                    step="0.01"
                    required
                    placeholder="19.99"
                    value={newSubAmount}
                    onChange={(e) => setNewSubAmount(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg px-3 py-2 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="sub-freq-select" className="block text-[#A1A1AA] mb-1 font-medium">Frequency</label>
                  <select
                    id="sub-freq-select"
                    value={newSubFrequency}
                    onChange={(e: any) => setNewSubFrequency(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-zinc-500"
                  >
                    <option value="Monthly">Monthly</option>
                    <option value="Annual">Annual</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sub-cat-select" className="block text-[#A1A1AA] mb-1 font-medium">Category</label>
                  <select
                    id="sub-cat-select"
                    value={newSubCategory}
                    onChange={(e) => setNewSubCategory(e.target.value)}
                    className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-zinc-500"
                  >
                    <option value="Entertainment">Entertainment</option>
                    <option value="Software & AI">Software & AI</option>
                    <option value="Utilities & Phone">Utilities & Phone</option>
                    <option value="Health & Fitness">Health & Fitness</option>
                    <option value="Housing & Bills">Housing & Bills</option>
                    <option value="Household">Household</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="sub-dueday-input" className="block text-[#A1A1AA] mb-1 font-medium">Due Day of Month</label>
                  <input
                    id="sub-dueday-input"
                    type="number"
                    min="1"
                    max="31"
                    value={newSubDueDay}
                    onChange={(e) => setNewSubDueDay(Number(e.target.value))}
                    className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-zinc-500 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sub-paidfrom-input" className="block text-[#A1A1AA] mb-1 font-medium">Paid From Account</label>
                <input
                  id="sub-paidfrom-input"
                  type="text"
                  placeholder="e.g. Chase Checking, Amex Gold"
                  value={newSubPaidFrom}
                  onChange={(e) => setNewSubPaidFrom(e.target.value)}
                  className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg px-3 py-2 text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.06] mt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white bg-zinc-800/80 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-xs"
                >
                  Save Subscription
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
