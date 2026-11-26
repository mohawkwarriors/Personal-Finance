import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Home, Plus, Search, Calendar, Filter, Sparkles, Check, X,
  Trash2, AlertCircle, DollarSign, Tag, ArrowUpDown, ChevronDown,
  ShieldCheck, CreditCard, ChevronRight, Eye, EyeOff, Wrench, Shield
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { detectRecurringObligations } from '../../lib/transactionUtils';
import { ContainerIcon } from '../ContainerIcon';
import { useModalBehavior } from '../../hooks/useModalBehavior';

export interface HomeExpenseItem {
  id: string;
  name: string;
  category: string; // 'Mortgage & Rent' | 'HOA & Condo' | 'Home Insurance' | 'Lawn & Care' | 'Utilities & Repairs' | 'Taxes'
  amount: number;
  frequency: 'Monthly' | 'Annual';
  dueDay: number | string;
  paidFrom: string;
  isAutoDetected?: boolean;
  isActive?: boolean;
  notes?: string;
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
  isSimpleFinConnected?: boolean;
  cardId?: string;
  getTitle?: (cardId: string, fallback: string) => string;
  customIcons?: Record<string, string>;
}

const CUSTOM_HOME_EXPENSES_KEY = 'finance_custom_home_spending_v1';
const PAUSED_HOME_EXPENSES_KEY = 'finance_paused_home_ids_v1';

export function isHomeExpenseMatch(item: { name?: string; category?: string; description?: string }): boolean {
  const text = `${item.name || ''} ${item.category || ''} ${item.description || ''}`.toLowerCase();
  const homeKeywords = [
    'hoa', 'home insurance', 'homeowners insurance', 'hazard insurance', 'rent', 'mortgage', 'lease',
    'lawn', 'landscaping', 'lawn guy', 'yard', 'pest control', 'property tax', 'housekeeping',
    'maid service', 'cleaning service', 'home repair', 'roofing', 'plumbing service', 'solar payment',
    'primary residence', 'condo fee', 'apartment rent', 'electric', 'utility', 'pge', 'con edison',
    'water bill', 'trash', 'sewer'
  ];
  return homeKeywords.some(kw => text.includes(kw));
}

const PRESET_DEMO_HOME_EXPENSES: HomeExpenseItem[] = [
  { id: 'home_demo_1', name: 'Primary Residence Mortgage / Rent', category: 'Mortgage & Rent', amount: 2450.00, frequency: 'Monthly', dueDay: 1, paidFrom: 'Chase Checking', isActive: true, notes: 'Primary housing escrow & payment' },
  { id: 'home_demo_2', name: 'Oakridge HOA Monthly Assessment', category: 'HOA & Condo', amount: 350.00, frequency: 'Monthly', dueDay: 1, paidFrom: 'Chase Checking', isActive: true, notes: 'Includes pool & common area maintenance' },
  { id: 'home_demo_3', name: 'State Farm Homeowners Insurance', category: 'Home Insurance', amount: 145.00, frequency: 'Monthly', dueDay: 15, paidFrom: 'High Yield Savings', isActive: true, notes: 'Comprehensive structure & hazard policy' },
  { id: 'home_demo_4', name: 'GreenThumb Landscaping & Lawn Guy', category: 'Lawn & Care', amount: 120.00, frequency: 'Monthly', dueDay: 10, paidFrom: 'Venmo / Checking', isActive: true, notes: 'Bi-weekly lawn mowing & hedge trimming' },
  { id: 'home_demo:5', name: 'City Power, Water & Trash Utility', category: 'Utilities & Repairs', amount: 210.00, frequency: 'Monthly', dueDay: 20, paidFrom: 'Chase Checking', isActive: true, notes: 'Municipal utility services' },
  { id: 'home_demo_6', name: 'Sparkle Maid Housekeeping Service', category: 'Utilities & Repairs', amount: 160.00, frequency: 'Monthly', dueDay: 18, paidFrom: 'Checking', isActive: true, notes: 'Bi-weekly home cleaning' },
  { id: 'home_demo_7', name: 'Terminix Home Pest Prevention', category: 'Lawn & Care', amount: 45.00, frequency: 'Monthly', dueDay: 28, paidFrom: 'Amex Gold', isActive: true, notes: 'Quarterly barrier inspection' },
];

export const HomeResidenceSpendingCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  recurringExpensesList,
  isSimpleFinConnected = false,
  cardId = 'spend_home_residence_spending',
  getTitle = (_, fallback) => fallback,
  customIcons = {},
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  // Local UI filters
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'amount_desc' | 'amount_asc' | 'due_date' | 'name'>('amount_desc');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const modalRef = useModalBehavior(isModalOpen, () => setIsModalOpen(false));

  // Custom user home expenses state stored in localStorage
  const [customHomeItems, setCustomHomeItems] = useState<HomeExpenseItem[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(CUSTOM_HOME_EXPENSES_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            return parsed
              .filter((x: any) => x && typeof x === 'object' && typeof x.name === 'string')
              .map((x: any, idx: number): HomeExpenseItem => {
                const amt = Number(x.amount);
                return {
                  id: typeof x.id === 'string' && x.id ? x.id : `home_recovered_${idx}`,
                  name: x.name,
                  category: typeof x.category === 'string' && x.category ? x.category : 'Utilities & Repairs',
                  amount: Number.isFinite(amt) ? Math.max(0, amt) : 0,
                  frequency: x.frequency === 'Annual' ? 'Annual' : 'Monthly',
                  dueDay: typeof x.dueDay === 'number' || typeof x.dueDay === 'string' ? x.dueDay : 1,
                  paidFrom: typeof x.paidFrom === 'string' ? x.paidFrom : 'Checking',
                  isAutoDetected: Boolean(x.isAutoDetected),
                  isActive: x.isActive !== false,
                  notes: typeof x.notes === 'string' ? x.notes : undefined,
                };
              });
          }
          localStorage.removeItem(CUSTOM_HOME_EXPENSES_KEY);
        } catch {
          try {
            localStorage.removeItem(CUSTOM_HOME_EXPENSES_KEY);
          } catch {}
        }
      }
    }
    return [];
  });

  // Paused IDs state stored in localStorage
  const [pausedIds, setPausedIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(PAUSED_HOME_EXPENSES_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed.filter((x: any) => typeof x === 'string');
          localStorage.removeItem(PAUSED_HOME_EXPENSES_KEY);
        } catch {
          try {
            localStorage.removeItem(PAUSED_HOME_EXPENSES_KEY);
          } catch {}
        }
      }
    }
    return [];
  });

  // Modal form state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('HOA & Condo');
  const [newAmount, setNewAmount] = useState('');
  const [newFrequency, setNewFrequency] = useState<'Monthly' | 'Annual'>('Monthly');
  const [newDueDay, setNewDueDay] = useState<number>(1);
  const [newPaidFrom, setNewPaidFrom] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const didMountHomeRef = React.useRef(false);
  const didMountPausedRef = React.useRef(false);

  // Persist custom items (skip redundant write on initial mount)
  useEffect(() => {
    if (!didMountHomeRef.current) {
      didMountHomeRef.current = true;
      return;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(CUSTOM_HOME_EXPENSES_KEY, JSON.stringify(customHomeItems));
    }
  }, [customHomeItems]);

  // Persist paused IDs (skip redundant write on initial mount)
  useEffect(() => {
    if (!didMountPausedRef.current) {
      didMountPausedRef.current = true;
      return;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(PAUSED_HOME_EXPENSES_KEY, JSON.stringify(pausedIds));
    }
  }, [pausedIds]);

  // Consolidate home expenses
  const allHomeExpenses = useMemo(() => {
    const list: HomeExpenseItem[] = [];
    const seenNames = new Set<string>();

    // 1. Auto-detected from transactions only if recurringExpensesList prop was not supplied
    const autoDetected = Array.isArray(recurringExpensesList)
      ? []
      : detectRecurringObligations(transactions);
    autoDetected.forEach(item => {
      if (isHomeExpenseMatch(item)) {
        const normName = item.name.trim().toLowerCase();
        if (!seenNames.has(normName)) {
          seenNames.add(normName);

          let cat = 'Utilities & Repairs';
          const nameLower = item.name.toLowerCase();
          const itemCatLower = (item.category || '').toLowerCase();
          if (itemCatLower === 'rent' || itemCatLower === 'housing' || nameLower.includes('rent') || nameLower.includes('mortgage') || nameLower.includes('lease')) {
            cat = 'Mortgage & Rent';
          } else if (nameLower.includes('hoa') || nameLower.includes('condo')) {
            cat = 'HOA & Condo';
          } else if (nameLower.includes('insurance')) {
            cat = 'Home Insurance';
          } else if (nameLower.includes('lawn') || nameLower.includes('landscaping') || nameLower.includes('pest')) {
            cat = 'Lawn & Care';
          }

          list.push({
            id: `auto_${item.id}`,
            name: item.name,
            category: cat,
            amount: item.amount,
            frequency: (item.frequency === 'Annual' || item.frequency === 'yearly') ? 'Annual' : 'Monthly',
            dueDay: item.dueDay || '1st',
            paidFrom: item.paidFrom || 'Primary Account',
            isAutoDetected: true,
            isActive: true,
          });
        }
      }
    });

    // 2. Add from props.recurringExpensesList if matched with home keywords
    (recurringExpensesList || []).forEach(item => {
      if (isHomeExpenseMatch(item)) {
        const normName = (item.name || item.description || '').trim().toLowerCase();
        if (normName && !seenNames.has(normName)) {
          seenNames.add(normName);
          list.push({
            id: `prop_${item.id || Math.random()}`,
            name: item.name || item.description,
            category: item.category || 'Mortgage & Rent',
            amount: Number(item.amount || 0),
            frequency: 'Monthly',
            dueDay: item.dueDay || 1,
            paidFrom: item.paidFrom || 'Primary Account',
            isAutoDetected: true,
            isActive: true
          });
        }
      }
    });

    // 3. If no live home items detected, use standard demo presets
    if (list.length === 0 && !isSimpleFinConnected) {
      PRESET_DEMO_HOME_EXPENSES.forEach(item => {
        const normName = item.name.trim().toLowerCase();
        if (!seenNames.has(normName)) {
          seenNames.add(normName);
          list.push({ ...item });
        }
      });
    }

    // 4. Merge custom items
    customHomeItems.forEach(item => {
      const normName = (item.name || '').trim().toLowerCase();
      if (normName && !seenNames.has(normName)) {
        seenNames.add(normName);
        list.push({ ...item });
      }
    });

    // Apply active/paused state
    return list.map(item => ({
      ...item,
      isActive: !pausedIds.includes(item.id)
    }));
  }, [transactions, recurringExpensesList, customHomeItems, pausedIds, isSimpleFinConnected]);

  // Compute metrics
  const activeItems = useMemo(() => allHomeExpenses.filter(i => i.isActive), [allHomeExpenses]);
  const totalMonthly = useMemo(() => {
    return activeItems.reduce((sum, item) => {
      const amt = item.frequency === 'Annual' ? item.amount / 12 : item.amount;
      return sum + amt;
    }, 0);
  }, [activeItems]);

  const totalAnnual = totalMonthly * 12;

  // Next upcoming renewal calculate
  const nextRenewal = useMemo(() => {
    if (activeItems.length === 0) return null;
    const currentDay = new Date().getDate();
    const sortedByDay = [...activeItems].sort((a, b) => {
      const dayA = typeof a.dueDay === 'number' ? a.dueDay : parseInt(String(a.dueDay)) || 1;
      const dayB = typeof b.dueDay === 'number' ? b.dueDay : parseInt(String(b.dueDay)) || 1;
      const diffA = dayA >= currentDay ? dayA - currentDay : dayA + 30 - currentDay;
      const diffB = dayB >= currentDay ? dayB - currentDay : dayB + 30 - currentDay;
      return diffA - diffB;
    });
    return sortedByDay[0];
  }, [activeItems]);

  // Filter & Sort
  const filteredItems = useMemo(() => {
    return allHomeExpenses.filter(item => {
      const matchCat = selectedCategory === 'All' || (item.category || '').toLowerCase().includes(selectedCategory.toLowerCase());
      const matchSearch = searchQuery === '' ||
        (item.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.paidFrom || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.notes || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    }).sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'due_date') {
        const dayA = typeof a.dueDay === 'number' ? a.dueDay : parseInt(String(a.dueDay)) || 1;
        const dayB = typeof b.dueDay === 'number' ? b.dueDay : parseInt(String(b.dueDay)) || 1;
        return dayA - dayB;
      }
      return 0;
    });
  }, [allHomeExpenses, selectedCategory, searchQuery, sortBy]);

  const handleTogglePause = (id: string) => {
    if (pausedIds.includes(id)) {
      setPausedIds(pausedIds.filter(i => i !== id));
    } else {
      setPausedIds([...pausedIds, id]);
    }
  };

  const handleDeleteCustomItem = (id: string) => {
    setCustomHomeItems(customHomeItems.filter(s => s.id !== id));
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newAmount || isNaN(Number(newAmount))) return;

    const newItem: HomeExpenseItem = {
      id: `custom_home_${Date.now()}`,
      name: newName.trim(),
      category: newCategory,
      amount: Math.abs(Number(newAmount)),
      frequency: newFrequency,
      dueDay: newDueDay,
      paidFrom: newPaidFrom.trim() || 'Primary Account',
      notes: newNotes.trim() || undefined,
      isAutoDetected: false,
      isActive: true,
    };

    setCustomHomeItems([newItem, ...customHomeItems]);

    // Reset form
    setNewName('');
    setNewAmount('');
    setNewPaidFrom('');
    setNewNotes('');
    setIsModalOpen(false);
  };

  const CATEGORIES = ['All', 'Mortgage & Rent', 'HOA & Condo', 'Home Insurance', 'Lawn & Care', 'Utilities & Repairs'];
  const titleText = getTitle(cardId, 'Home & Primary Residence Spending');
  const sliceCount = isH2 ? 1 : isH3 ? (layoutDensity === 'compact' ? 2 : 3) : 5;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between relative select-text", padding)}>
      
      {/* Header Section */}
      <div className={clsx("flex-none", !isH1 && "pb-1.5")}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-zinc-800/60 border border-white/[0.05] flex items-center justify-center shrink-0">
              <ContainerIcon iconId={customIcons[cardId]} defaultIcon={Home} className="w-4 h-4 text-zinc-400" />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] truncate leading-tight">
                {titleText}
              </h2>
              {!isH1 && (
                <p className="text-[11px] text-[#A1A1AA] truncate mt-0.5">
                  HOA, home insurance, rent/mortgage, lawn care & utilities
                </p>
              )}
            </div>
          </div>

          {!isH1 && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              aria-label="Add primary residence expense"
              className="px-2.5 py-1 text-xs font-medium rounded-lg text-zinc-200 bg-zinc-800/70 border border-white/[0.08] hover:bg-zinc-800 hover:text-white transition-colors flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-zinc-400" />
              <span className="hidden sm:inline">Add Home Expense</span>
            </button>
          )}
        </div>

        {/* Compact H1 Summary */}
        {isH1 ? (
          <div className="flex items-center justify-between gap-3 pt-1.5 mt-1.5 border-t border-white/[0.06] text-xs">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="text-base sm:text-lg font-semibold font-mono tabular-nums text-[#F4F4F5]">
                ${totalMonthly.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-[11px] text-[#A1A1AA] shrink-0">/mo</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#A1A1AA] tabular-nums">
              <span>${totalAnnual.toLocaleString('en-US', { maximumFractionDigits: 0 })}/yr</span>
              {nextRenewal && (
                <>
                  <span>·</span>
                  <span className="truncate max-w-[120px] text-zinc-300 font-medium">{nextRenewal.name}</span>
                </>
              )}
            </div>
          </div>
        ) : (
        /* Stats Row */
        <div className="grid grid-cols-2 sm:grid-cols-3 divide-x divide-white/[0.06] mt-2 pt-2 border-t border-white/[0.06]">
          <div className="pr-3">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
              Monthly Primary Home
            </div>
            <div className="text-base sm:text-lg font-semibold font-mono tabular-nums tracking-tight text-[#F4F4F5] mt-0.5">
              ${totalMonthly.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              <span className="text-xs font-normal text-zinc-500 font-sans ml-1">/mo</span>
            </div>
          </div>

          <div className="px-3">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
              Annualized Total
            </div>
            <div className="text-base sm:text-lg font-semibold font-mono tabular-nums tracking-tight text-[#F4F4F5] mt-0.5">
              ${totalAnnual.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              <span className="text-xs font-normal text-zinc-500 font-sans ml-1">/yr</span>
            </div>
          </div>

          <div className="hidden sm:block pl-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                Next Due Date
              </div>
              <div className="text-sm font-medium truncate text-[#F4F4F5] mt-0.5">
                {nextRenewal ? (
                  <>
                    <span>{nextRenewal.name}</span>
                    <span className="text-xs text-zinc-500 ml-1 tabular-nums">({nextRenewal.dueDay}{typeof nextRenewal.dueDay === 'number' ? 'th' : ''})</span>
                  </>
                ) : 'None'}
              </div>
            </div>
        </div>
        )}
      </div>

      {/* Filter / Search Bar (H2, H3, H4) */}
      {!isH1 && (
        <div className="flex-none py-1.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
          {/* Category Tabs */}
          <div className="flex items-center gap-1 p-0.5 bg-zinc-900/90 border border-white/[0.06] rounded-lg overflow-x-auto overflow-y-hidden no-scrollbar">
            {CATEGORIES.map(cat => (
              <button
                type="button"
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={clsx(
                  "px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer",
                  selectedCategory === cat
                    ? "bg-zinc-800 text-[#F4F4F5] shadow-xs"
                    : "text-[#A1A1AA] hover:text-zinc-200"
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search & Sort */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                aria-label="Search home expenses"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-2.5 py-1 text-xs rounded-lg bg-zinc-900/70 border border-white/[0.07] text-[#F4F4F5] placeholder-zinc-500 focus:outline-none focus:border-zinc-500 w-28 sm:w-36"
              />
            </div>

            <select
              value={sortBy}
              aria-label="Sort home expenses"
              onChange={(e: any) => setSortBy(e.target.value)}
              className="py-1 px-2 text-xs rounded-lg bg-zinc-900/70 border border-white/[0.07] text-zinc-300 focus:outline-none focus:border-zinc-500"
            >
              <option value="amount_desc">Highest Cost</option>
              <option value="amount_asc">Lowest Cost</option>
              <option value="due_date">Due Date</option>
              <option value="name">Name</option>
            </select>
          </div>
        </div>
      )}

      {/* List Feed Section (H2, H3, H4 — sliced cleanly to prevent card overflow) */}
      {!isH1 && (
      <div className="flex-1 min-h-0 overflow-hidden py-0.5 flex flex-col justify-between">
        {filteredItems.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4">
            <Home className="w-7 h-7 text-zinc-600 mb-2" />
            <p className="text-xs font-medium text-[#A1A1AA]">No primary residence expenses match filter.</p>
          </div>
        ) : (
          <>
          <div className="divide-y divide-white/[0.06] overflow-hidden">
            {filteredItems.slice(0, sliceCount).map(item => {
              const isPaused = !item.isActive;
              return (
                <div
                  key={item.id}
                  className={clsx(
                    "group py-1.5 first:pt-0.5 transition-all flex items-center justify-between gap-3",
                    isPaused && "opacity-50"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-zinc-800/70 border border-white/[0.06] text-zinc-400 flex items-center justify-center flex-none">
                      {item.category === 'Mortgage & Rent' ? <Home className="w-3.5 h-3.5" /> :
                       item.category === 'HOA & Condo' ? <ShieldCheck className="w-3.5 h-3.5" /> :
                       item.category === 'Home Insurance' ? <Shield className="w-3.5 h-3.5" /> :
                       item.category === 'Lawn & Care' ? <Wrench className="w-3.5 h-3.5" /> :
                       <CreditCard className="w-3.5 h-3.5" />}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-xs sm:text-sm truncate text-[#F4F4F5]">
                          {item.name}
                        </span>
                        {item.isAutoDetected && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800/60 border border-white/[0.06] text-zinc-400 font-medium shrink-0">
                            Synced
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] truncate mt-0.5 text-[#A1A1AA]">
                        <span>{item.category}</span>
                        <span className="mx-1">·</span>
                        <span>Due {item.dueDay}{typeof item.dueDay === 'number' ? 'th' : ''}</span>
                        <span className="mx-1">·</span>
                        <span>{item.paidFrom}</span>
                        {item.notes && (
                          <>
                            <span className="mx-1">·</span>
                            <span className="text-zinc-500">{item.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 flex-none">
                    <div className="text-right">
                      <div className="font-semibold text-xs sm:text-sm font-mono tabular-nums text-[#F4F4F5]">
                        ${item.amount.toFixed(2)}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        {item.frequency}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => handleTogglePause(item.id)}
                        aria-label={isPaused ? `Resume tracking ${item.name}` : `Pause tracking ${item.name}`}
                        title={isPaused ? "Resume tracking" : "Pause tracking"}
                        className="p-1.5 rounded-lg border border-white/[0.06] bg-zinc-800/60 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {isPaused ? <EyeOff className="w-3.5 h-3.5 text-amber-400" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>

                      {item.id.startsWith('custom_home_') && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomItem(item.id)}
                          aria-label={`Delete ${item.name}`}
                          title="Delete custom home expense"
                          className="p-1.5 rounded-lg border border-white/[0.06] bg-zinc-800/60 text-zinc-400 hover:text-rose-400 hover:border-rose-500/30 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {filteredItems.length > sliceCount && (
            <div className="pt-1 border-t border-white/[0.05] text-[10px] text-zinc-400 flex items-center justify-between shrink-0 tabular-nums">
              <span>Showing {sliceCount} of {filteredItems.length} home items</span>
              <span>Filter or increase card height to view more</span>
            </div>
          )}
          </>
        )}
      </div>
      )}

      {/* Modal for adding custom home expense */}
      {isModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Add Primary Residence Expense"
        >
          <div
            ref={modalRef}
            className="w-full max-w-md rounded-2xl p-5 shadow-2xl border border-white/[0.08] bg-[#141417] flex flex-col gap-4 max-h-[90vh] overflow-y-auto card-scroll-container"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-zinc-800/60 border border-white/[0.06] flex items-center justify-center">
                  <Home className="w-4 h-4 text-zinc-300" />
                </div>
                <h2 className="font-semibold text-sm text-[#F4F4F5]">
                  Add Primary Residence Expense
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3 text-xs">
              <div>
                <label htmlFor="home-name-input" className="block text-[#A1A1AA] font-medium mb-1">
                  Expense / Obligation Name
                </label>
                <input
                  id="home-name-input"
                  type="text"
                  required
                  placeholder="e.g. HOA Fee, Lawn Guy, Homeowners Insurance"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/[0.08] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="home-cat-select" className="block text-[#A1A1AA] font-medium mb-1">
                    Category
                  </label>
                  <select
                    id="home-cat-select"
                    value={newCategory}
                    onChange={e => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/[0.08] text-white focus:outline-none focus:border-zinc-500"
                  >
                    <option value="Mortgage & Rent">Mortgage & Rent</option>
                    <option value="HOA & Condo">HOA & Condo</option>
                    <option value="Home Insurance">Home Insurance</option>
                    <option value="Lawn & Care">Lawn & Care</option>
                    <option value="Utilities & Repairs">Utilities & Repairs</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="home-amount-input" className="block text-[#A1A1AA] font-medium mb-1">
                    Amount ($)
                  </label>
                  <input
                    id="home-amount-input"
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={newAmount}
                    onChange={e => setNewAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/[0.08] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="home-freq-select" className="block text-[#A1A1AA] font-medium mb-1">
                    Frequency
                  </label>
                  <select
                    id="home-freq-select"
                    value={newFrequency}
                    onChange={e => setNewFrequency(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/[0.08] text-white focus:outline-none focus:border-zinc-500"
                  >
                    <option value="Monthly">Monthly</option>
                    <option value="Annual">Annual</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="home-dueday-input" className="block text-[#A1A1AA] font-medium mb-1">
                    Due Day of Month
                  </label>
                  <input
                    id="home-dueday-input"
                    type="number"
                    min="1"
                    max="31"
                    value={newDueDay}
                    onChange={e => setNewDueDay(parseInt(e.target.value) || 1)}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/[0.08] text-white focus:outline-none focus:border-zinc-500 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="home-paidfrom-input" className="block text-[#A1A1AA] font-medium mb-1">
                  Paid From Account
                </label>
                <input
                  id="home-paidfrom-input"
                  type="text"
                  placeholder="e.g. Chase Checking, High Yield Savings"
                  value={newPaidFrom}
                  onChange={e => setNewPaidFrom(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/[0.08] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label htmlFor="home-notes-input" className="block text-[#A1A1AA] font-medium mb-1">
                  Notes (Optional)
                </label>
                <input
                  id="home-notes-input"
                  type="text"
                  placeholder="e.g. Bi-weekly service, annual escrow"
                  value={newNotes}
                  onChange={e => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/[0.08] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-zinc-800/80 text-zinc-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-xs"
                >
                  Save Home Expense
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
