import React, { useState, useMemo, useEffect } from 'react';
import {
  Home, Plus, Search, Calendar, Filter, Sparkles, Check, X,
  Trash2, AlertCircle, DollarSign, Tag, ArrowUpDown, ChevronDown,
  ShieldCheck, CreditCard, ChevronRight, Eye, EyeOff, Wrench, Shield
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { detectRecurringObligations } from '../../lib/transactionUtils';
import { ContainerIcon } from '../ContainerIcon';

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
  THEME,
  accounts = [],
  transactions = [],
  recurringExpensesList = [],
  isSimpleFinConnected = false,
  cardId = 'spend_home_residence_spending',
  getTitle = (_, fallback) => fallback,
  customIcons = {},
}) => {
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  // Local UI filters
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'amount_desc' | 'amount_asc' | 'due_date' | 'name'>('amount_desc');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // Custom user home expenses state stored in localStorage
  const [customHomeItems, setCustomHomeItems] = useState<HomeExpenseItem[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(CUSTOM_HOME_EXPENSES_KEY);
      if (saved) {
        try { return JSON.parse(saved); } catch (e) { console.error(e); }
      }
    }
    return [];
  });

  // Paused IDs state stored in localStorage
  const [pausedIds, setPausedIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(PAUSED_HOME_EXPENSES_KEY);
      if (saved) {
        try { return JSON.parse(saved); } catch (e) { console.error(e); }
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

  // Persist custom items
  useEffect(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(CUSTOM_HOME_EXPENSES_KEY, JSON.stringify(customHomeItems));
    }
  }, [customHomeItems]);

  // Persist paused IDs
  useEffect(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(PAUSED_HOME_EXPENSES_KEY, JSON.stringify(pausedIds));
    }
  }, [pausedIds]);

  // Consolidate home expenses
  const allHomeExpenses = useMemo(() => {
    const list: HomeExpenseItem[] = [];
    const seenNames = new Set<string>();

    // 1. Auto-detected from transactions if matched with home keywords
    const autoDetected = detectRecurringObligations(transactions);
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
    recurringExpensesList.forEach(item => {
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
      const normName = item.name.trim().toLowerCase();
      if (!seenNames.has(normName)) {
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
      const matchCat = selectedCategory === 'All' || item.category.toLowerCase().includes(selectedCategory.toLowerCase());
      const matchSearch = searchQuery === '' ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.paidFrom.toLowerCase().includes(searchQuery.toLowerCase()) ||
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

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between overflow-hidden relative", padding, THEME.card, THEME.border, "border rounded-2xl shadow-sm")}>
      
      {/* Header Section */}
      <div className="flex-none pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <ContainerIcon iconId={customIcons[cardId]} defaultIcon={Home} className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-emerald-400" />
            </div>
            <div>
              <h3 className={clsx("font-semibold text-sm sm:text-base leading-tight", THEME.textPrimary)}>
                {titleText}
              </h3>
              <p className={clsx("text-xs leading-none mt-0.5", THEME.textSecondary)}>
                HOA, home insurance, rent/mortgage, lawn care, maintenance & utilities
              </p>
            </div>
          </div>

          {!isH1 && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-2.5 py-1 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors flex items-center gap-1 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Home Expense</span>
            </button>
          )}
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className={clsx("text-[11px] font-medium uppercase tracking-wider", THEME.textSecondary)}>
              Monthly Primary Home
            </div>
            <div className={clsx("text-base sm:text-lg font-bold font-mono tracking-tight", THEME.textPrimary)}>
              ${totalMonthly.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              <span className="text-xs font-normal text-slate-500 font-sans ml-1">/mo</span>
            </div>
          </div>

          <div>
            <div className={clsx("text-[11px] font-medium uppercase tracking-wider", THEME.textSecondary)}>
              Annualized Total
            </div>
            <div className={clsx("text-base sm:text-lg font-bold font-mono tracking-tight text-emerald-600 dark:text-emerald-400")}>
              ${totalAnnual.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              <span className="text-xs font-normal text-slate-500 font-sans ml-1">/yr</span>
            </div>
          </div>

          {!isH1 && (
            <div className="hidden sm:block">
              <div className={clsx("text-[11px] font-medium uppercase tracking-wider", THEME.textSecondary)}>
                Next Due Date
              </div>
              <div className={clsx("text-sm font-semibold truncate", THEME.textPrimary)}>
                {nextRenewal ? (
                  <>
                    <span>{nextRenewal.name}</span>
                    <span className="text-xs text-slate-500 ml-1">({nextRenewal.dueDay}{typeof nextRenewal.dueDay === 'number' ? 'th' : ''})</span>
                  </>
                ) : 'None'}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Filter / Search Bar (H2, H3, H4) */}
      {!isH1 && (
        <div className="flex-none py-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          {/* Category Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={clsx(
                  "px-2 py-0.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors",
                  selectedCategory === cat
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search & Sort */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={clsx(
                  "pl-7 pr-2 py-0.5 text-xs rounded-md border focus:outline-none focus:ring-1 focus:ring-emerald-500 w-28 sm:w-36",
                  THEME.border, THEME.bg, THEME.textPrimary
                )}
              />
            </div>

            <select
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
              className={clsx(
                "py-0.5 px-2 text-xs rounded-md border focus:outline-none",
                THEME.border, THEME.bg, THEME.textPrimary
              )}
            >
              <option value="amount_desc">Highest Cost</option>
              <option value="amount_asc">Lowest Cost</option>
              <option value="due_date">Due Date</option>
              <option value="name">Name</option>
            </select>
          </div>
        </div>
      )}

      {/* List Feed Section */}
      <div className="flex-1 min-h-0 overflow-hidden no-scrollbar py-1">
        {filteredItems.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4">
            <Home className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
            <p className={clsx("text-xs font-medium", THEME.textSecondary)}>No primary residence expenses match filter.</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {filteredItems.map(item => {
              const isPaused = !item.isActive;
              return (
                <div
                  key={item.id}
                  className={clsx(
                    "group px-3 py-2 rounded-xl transition-all border flex items-center justify-between gap-3",
                    isPaused
                      ? "opacity-50 bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/50 dark:border-slate-800/50"
                      : "bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/30 hover:bg-slate-100/80 dark:hover:bg-slate-800/70"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={clsx(
                      "w-8 h-8 rounded-lg flex items-center justify-center flex-none text-xs font-bold",
                      item.category === 'Mortgage & Rent' ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" :
                      item.category === 'HOA & Condo' ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400" :
                      item.category === 'Home Insurance' ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" :
                      item.category === 'Lawn & Care' ? "bg-green-500/10 text-green-600 dark:text-green-400" :
                      "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                    )}>
                      {item.category === 'Mortgage & Rent' ? <Home className="w-4 h-4" /> :
                       item.category === 'HOA & Condo' ? <ShieldCheck className="w-4 h-4" /> :
                       item.category === 'Home Insurance' ? <Shield className="w-4 h-4" /> :
                       item.category === 'Lawn & Care' ? <Wrench className="w-4 h-4" /> :
                       <CreditCard className="w-4 h-4" />}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={clsx("font-semibold text-xs sm:text-sm truncate", THEME.textPrimary)}>
                          {item.name}
                        </span>
                        {item.isAutoDetected && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium">
                            Auto
                          </span>
                        )}
                      </div>

                      <div className={clsx("text-[11px] truncate mt-0.5", THEME.textSecondary)}>
                        <span>{item.category}</span>
                        <span className="mx-1">·</span>
                        <span>Due {item.dueDay}{typeof item.dueDay === 'number' ? 'th' : ''}</span>
                        <span className="mx-1">·</span>
                        <span>{item.paidFrom}</span>
                        {item.notes && (
                          <>
                            <span className="mx-1">·</span>
                            <span className="italic">{item.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-none">
                    <div className="text-right">
                      <div className={clsx("font-bold text-xs sm:text-sm font-mono", THEME.textPrimary)}>
                        ${item.amount.toFixed(2)}
                      </div>
                      <div className={clsx("text-[10px] font-medium text-slate-400")}>
                        {item.frequency}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleTogglePause(item.id)}
                        title={isPaused ? "Resume tracking" : "Pause tracking"}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                      >
                        {isPaused ? <EyeOff className="w-3.5 h-3.5 text-amber-500" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>

                      {item.id.startsWith('custom_home_') && (
                        <button
                          onClick={() => handleDeleteCustomItem(item.id)}
                          title="Delete custom home expense"
                          className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-900/30 text-slate-400 hover:text-rose-600 transition-colors"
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
        )}
      </div>

      {/* Modal for adding custom home expense */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className={clsx("w-full max-w-md rounded-2xl p-5 shadow-2xl border flex flex-col gap-4", THEME.card, THEME.border)}>
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Home className="w-5 h-5 text-emerald-500" />
                <h3 className={clsx("font-bold text-base", THEME.textPrimary)}>
                  Add Primary Residence Expense
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3">
              <div>
                <label className={clsx("block text-xs font-semibold mb-1", THEME.textSecondary)}>
                  Expense / Obligation Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HOA Fee, Lawn Guy, Homeowners Insurance"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className={clsx("w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:ring-1 focus:ring-emerald-500", THEME.border, THEME.bg, THEME.textPrimary)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={clsx("block text-xs font-semibold mb-1", THEME.textSecondary)}>
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={e => setNewCategory(e.target.value)}
                    className={clsx("w-full px-3 py-2 text-xs rounded-xl border focus:outline-none", THEME.border, THEME.bg, THEME.textPrimary)}
                  >
                    <option value="Mortgage & Rent">Mortgage & Rent</option>
                    <option value="HOA & Condo">HOA & Condo</option>
                    <option value="Home Insurance">Home Insurance</option>
                    <option value="Lawn & Care">Lawn & Care</option>
                    <option value="Utilities & Repairs">Utilities & Repairs</option>
                  </select>
                </div>

                <div>
                  <label className={clsx("block text-xs font-semibold mb-1", THEME.textSecondary)}>
                    Amount ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={newAmount}
                    onChange={e => setNewAmount(e.target.value)}
                    className={clsx("w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono", THEME.border, THEME.bg, THEME.textPrimary)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={clsx("block text-xs font-semibold mb-1", THEME.textSecondary)}>
                    Frequency
                  </label>
                  <select
                    value={newFrequency}
                    onChange={e => setNewFrequency(e.target.value as any)}
                    className={clsx("w-full px-3 py-2 text-xs rounded-xl border focus:outline-none", THEME.border, THEME.bg, THEME.textPrimary)}
                  >
                    <option value="Monthly">Monthly</option>
                    <option value="Annual">Annual</option>
                  </select>
                </div>

                <div>
                  <label className={clsx("block text-xs font-semibold mb-1", THEME.textSecondary)}>
                    Due Day of Month
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={newDueDay}
                    onChange={e => setNewDueDay(parseInt(e.target.value) || 1)}
                    className={clsx("w-full px-3 py-2 text-xs rounded-xl border focus:outline-none font-mono", THEME.border, THEME.bg, THEME.textPrimary)}
                  />
                </div>
              </div>

              <div>
                <label className={clsx("block text-xs font-semibold mb-1", THEME.textSecondary)}>
                  Paid From Account
                </label>
                <input
                  type="text"
                  placeholder="e.g. Chase Checking, High Yield Savings"
                  value={newPaidFrom}
                  onChange={e => setNewPaidFrom(e.target.value)}
                  className={clsx("w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:ring-1 focus:ring-emerald-500", THEME.border, THEME.bg, THEME.textPrimary)}
                />
              </div>

              <div>
                <label className={clsx("block text-xs font-semibold mb-1", THEME.textSecondary)}>
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Bi-weekly service, annual escrow"
                  value={newNotes}
                  onChange={e => setNewNotes(e.target.value)}
                  className={clsx("w-full px-3 py-2 text-xs rounded-xl border focus:outline-none focus:ring-1 focus:ring-emerald-500", THEME.border, THEME.bg, THEME.textPrimary)}
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-xs"
                >
                  Save Home Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
