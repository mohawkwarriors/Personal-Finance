import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Tag,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  X,
  Check,
  Building,
  DollarSign,
  Calendar,
  Layers,
  ArrowUpDown,
  SlidersHorizontal,
  Brain,
  Zap,
  Info,
  CheckSquare,
  Square,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import clsx from 'clsx';
import {
  APP_CATEGORIES,
  AppCategory,
  normalizeCategory,
  getAutoTagMetadata,
  isTaxDeductibleCategory,
  getCategoryStyle,
  cleanTransactionName,
  isTransferTransaction,
  isEligibleSpendTransaction,
} from '../../lib/transactionUtils';

export interface LearnedCategoryRule {
  id: string;
  keyword: string;
  category: string;
  learnedAt: number;
  matchCount?: number;
}

interface MonthlyExpenseTaggingModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactions: any[];
  accounts?: any[];
  classifications?: Record<string, string>;
  initialMonth?: string;
  fetchTransactions?: () => Promise<void>;
  fetchAccounts?: () => Promise<void>;
}

export const MonthlyExpenseTaggingModal: React.FC<MonthlyExpenseTaggingModalProps> = ({
  isOpen,
  onClose,
  transactions,
  accounts = [],
  classifications = {},
  initialMonth,
  fetchTransactions,
  fetchAccounts,
}) => {
  // --- State ---
  const [learnedRules, setLearnedRules] = useState<LearnedCategoryRule[]>([]);
  const [isLoadingRules, setIsLoadingRules] = useState(false);
  const [isApplyingRules, setIsApplyingRules] = useState(false);
  const [showAlgorithmDrawer, setShowAlgorithmDrawer] = useState(false);

  // Month navigation
  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialMonth || new Date().toISOString().slice(0, 7)
  );

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'auto' | 'review' | 'rental' | 'tax'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc' | 'name'>('date-desc');

  // Multi-selection for batch operations
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState<string>('Rental Property Expenses');
  const [bulkApplyToAllMatching, setBulkApplyToAllMatching] = useState(true);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);

  // Inline updating state
  const [updatingTxId, setUpdatingTxId] = useState<string | null>(null);

  // Real-time algorithm feedback toast / message
  const [algorithmNotification, setAlgorithmNotification] = useState<{
    title: string;
    description: string;
    type: 'success' | 'info';
  } | null>(null);

  // Load learned rules when modal opens
  useEffect(() => {
    if (isOpen) {
      loadLearnedRules();
    }
  }, [isOpen]);

  const loadLearnedRules = async () => {
    setIsLoadingRules(true);
    try {
      const res = await fetch('/api/categories/rules');
      if (res.ok) {
        const data = await res.json();
        setLearnedRules(data);
      }
    } catch (e) {
      console.error('Failed to load learned rules', e);
    } finally {
      setIsLoadingRules(false);
    }
  };

  // Re-run Algorithm on all historical transactions
  const handleReRunAlgorithm = async () => {
    setIsApplyingRules(true);
    try {
      const res = await fetch('/api/categories/apply-rules', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setAlgorithmNotification({
          title: 'Algorithm Re-evaluation Complete',
          description: data.message || `Re-evaluated ${data.totalTransactions} transactions and updated ${data.updatedCount} items.`,
          type: 'success',
        });
        if (fetchTransactions) await fetchTransactions();
        if (fetchAccounts) await fetchAccounts();
        await loadLearnedRules();
      }
    } catch (e) {
      console.error('Failed to run algorithm', e);
    } finally {
      setIsApplyingRules(false);
    }
  };

  // User requirement: For transactions view, only include eligible spend transactions
  const eligibleTransactions = useMemo(() => {
    return (transactions || []).filter((tx: any) =>
      isEligibleSpendTransaction(tx, accounts, classifications)
    );
  }, [transactions, accounts, classifications]);

  // Extract all available months (sorted chronologically)
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    eligibleTransactions.forEach((tx: any) => {
      if (tx.date) set.add(tx.date.slice(0, 7));
    });
    if (set.size === 0) {
      set.add(new Date().toISOString().slice(0, 7));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [eligibleTransactions]);

  // Sync selectedMonth if empty or not in range
  useEffect(() => {
    if (!selectedMonth && availableMonths.length > 0) {
      setSelectedMonth(availableMonths[availableMonths.length - 1]);
    }
  }, [availableMonths, selectedMonth]);

  const currentMonthIdx = availableMonths.indexOf(selectedMonth);

  const handlePrevMonth = () => {
    if (currentMonthIdx > 0) {
      setSelectedMonth(availableMonths[currentMonthIdx - 1]);
      setSelectedIds(new Set());
    }
  };

  const handleNextMonth = () => {
    if (currentMonthIdx >= 0 && currentMonthIdx < availableMonths.length - 1) {
      setSelectedMonth(availableMonths[currentMonthIdx + 1]);
      setSelectedIds(new Set());
    }
  };

  // Deduplicate internal transfer pairs and filter for current month
  const monthlyTransactions = useMemo(() => {
    const rawTxs = eligibleTransactions.filter(
      (t: any) => t.date && t.date.startsWith(selectedMonth)
    );

    const toExclude = new Set<string>();
    for (let i = 0; i < rawTxs.length; i++) {
      const tx1 = rawTxs[i];
      if (toExclude.has(tx1.id)) continue;

      const isTx1Transfer = isTransferTransaction(tx1) || tx1.category === 'Transfers';
      if (!isTx1Transfer) continue;

      for (let j = i + 1; j < rawTxs.length; j++) {
        const tx2 = rawTxs[j];
        if (toExclude.has(tx2.id)) continue;

        const isTx2Transfer = isTransferTransaction(tx2) || tx2.category === 'Transfers';
        if (!isTx2Transfer) continue;

        const sameAmount = Math.abs(Number(tx1.amount)) === Math.abs(Number(tx2.amount));
        const oppositeSigns = Number(tx1.amount) * Number(tx2.amount) < 0;
        const sameDate = tx1.date === tx2.date;

        if (sameAmount && oppositeSigns && sameDate) {
          const positiveLegId = Number(tx1.amount) > 0 ? tx1.id : tx2.id;
          toExclude.add(positiveLegId);
          break;
        }
      }
    }

    return rawTxs.filter((t) => !toExclude.has(t.id));
  }, [eligibleTransactions, selectedMonth]);

  // Unique accounts in this month for filter dropdown
  const uniqueAccountsInMonth = useMemo(() => {
    const set = new Set<string>();
    monthlyTransactions.forEach((t) => {
      if (t.accountName) set.add(t.accountName);
    });
    return Array.from(set).sort();
  }, [monthlyTransactions]);

  // Monthly Metrics
  const monthlyStats = useMemo(() => {
    let totalExpenseAmount = 0;
    let autoTaggedCount = 0;
    let needsReviewCount = 0;
    let rentalExpenseTotal = 0;
    let taxDeductibleTotal = 0;

    monthlyTransactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (amt < 0) {
        totalExpenseAmount += Math.abs(amt);
      }
      const cat = normalizeCategory(tx.category);
      const meta = getAutoTagMetadata(tx, learnedRules);

      if (meta.isAutoTagged) {
        autoTaggedCount++;
      }
      if (cat === 'Other') {
        needsReviewCount++;
      }
      if (cat === 'Rental Property Expenses') {
        rentalExpenseTotal += Math.abs(amt);
      }
      const taxInfo = isTaxDeductibleCategory(cat);
      if (taxInfo.isTaxDeductible) {
        taxDeductibleTotal += Math.abs(amt);
      }
    });

    const totalCount = monthlyTransactions.length;
    const taggedCount = totalCount - needsReviewCount;
    const taggedPct = totalCount > 0 ? Math.round((taggedCount / totalCount) * 100) : 100;

    return {
      totalExpenseAmount,
      totalCount,
      taggedCount,
      needsReviewCount,
      autoTaggedCount,
      taggedPct,
      rentalExpenseTotal,
      taxDeductibleTotal,
    };
  }, [monthlyTransactions, learnedRules]);

  // Filtered & Sorted Transactions
  const filteredTransactions = useMemo(() => {
    let result = [...monthlyTransactions];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (t) =>
          (t.description || t.name || '').toLowerCase().includes(q) ||
          (t.accountName || '').toLowerCase().includes(q) ||
          (t.category || '').toLowerCase().includes(q) ||
          String(Math.abs(Number(t.amount))).includes(q)
      );
    }

    // Filter Tabs
    if (filterTab === 'auto') {
      result = result.filter((t) => getAutoTagMetadata(t, learnedRules).isAutoTagged);
    } else if (filterTab === 'review') {
      result = result.filter((t) => normalizeCategory(t.category) === 'Other');
    } else if (filterTab === 'rental') {
      result = result.filter((t) => normalizeCategory(t.category) === 'Rental Property Expenses');
    } else if (filterTab === 'tax') {
      result = result.filter((t) => isTaxDeductibleCategory(t.category).isTaxDeductible);
    }

    // Category dropdown filter
    if (categoryFilter !== 'all') {
      result = result.filter((t) => normalizeCategory(t.category) === categoryFilter);
    }

    // Account dropdown filter
    if (accountFilter !== 'all') {
      result = result.filter((t) => (t.accountName || 'Sync Wallet') === accountFilter);
    }

    // Sorting
    result.sort((a, b) => {
      if (sortBy === 'date-desc') {
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      }
      if (sortBy === 'date-asc') {
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      }
      if (sortBy === 'amount-desc') {
        return Math.abs(Number(b.amount)) - Math.abs(Number(a.amount));
      }
      if (sortBy === 'amount-asc') {
        return Math.abs(Number(a.amount)) - Math.abs(Number(b.amount));
      }
      if (sortBy === 'name') {
        return (a.description || a.name || '').localeCompare(b.description || b.name || '');
      }
      return 0;
    });

    return result;
  }, [monthlyTransactions, searchQuery, filterTab, categoryFilter, accountFilter, sortBy, learnedRules]);

  // Handle single transaction category tag update with algorithm learning
  const handleTagTransaction = async (txId: string, newCategory: string) => {
    setUpdatingTxId(txId);
    try {
      const res = await fetch(`/api/transactions/${txId}/category`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: newCategory }),
      });

      if (res.ok) {
        const data = await res.json();
        const pastCount = data.updatedMatchingCount || 1;
        const kw = data.keyword || '';

        setAlgorithmNotification({
          title: `Algorithm Learned: "${kw || 'Merchant'}" → ${newCategory}`,
          description: `Applied '${newCategory}' to this expense and ${pastCount > 1 ? `${pastCount - 1} other matching past expenses` : 'all matching expenses'}. Saved rule for future syncs!`,
          type: 'success',
        });

        if (fetchTransactions) await fetchTransactions();
        if (fetchAccounts) await fetchAccounts();
        await loadLearnedRules();
      }
    } catch (e) {
      console.error('Failed to update category', e);
    } finally {
      setUpdatingTxId(null);
    }
  };

  // Handle bulk tagging of selected transactions
  const handleBulkTag = async () => {
    if (selectedIds.size === 0) return;
    setIsBulkSubmitting(true);
    try {
      const res = await fetch('/api/transactions/bulk-category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: Array.from(selectedIds),
          category: bulkCategory,
          applyToAllMatchingMerchants: bulkApplyToAllMatching,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setAlgorithmNotification({
          title: `Bulk Tagging & Algorithm Training Complete`,
          description: data.message || `Successfully tagged ${data.updatedCount} items as '${bulkCategory}'.`,
          type: 'success',
        });

        setSelectedIds(new Set());
        if (fetchTransactions) await fetchTransactions();
        if (fetchAccounts) await fetchAccounts();
        await loadLearnedRules();
      }
    } catch (e) {
      console.error('Bulk tag failed', e);
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  // Multi-selection helpers
  const handleToggleSelectAll = () => {
    if (selectedIds.size === filteredTransactions.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTransactions.map((t) => t.id)));
    }
  };

  const handleToggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Export CSV for this month
  const handleExportCSV = () => {
    if (filteredTransactions.length === 0) return;

    const headers = ['Date', 'Merchant / Description', 'Category', 'Amount', 'Account', 'Tax Deductibility Schedule', 'Algorithm Status'];
    const rows = filteredTransactions.map((tx) => {
      const cat = normalizeCategory(tx.category);
      const taxInfo = isTaxDeductibleCategory(cat);
      const meta = getAutoTagMetadata(tx, learnedRules);
      return [
        `"${tx.date}"`,
        `"${(tx.description || tx.name || '').replace(/"/g, '""')}"`,
        `"${cat}"`,
        Number(tx.amount).toFixed(2),
        `"${(tx.accountName || 'Sync Wallet').replace(/"/g, '""')}"`,
        `"${taxInfo.schedule}"`,
        `"${meta.label}"`,
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `monthly_expenses_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatMonthName = (ym: string) => {
    if (!ym) return '';
    const [year, month] = ym.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4 select-text">
      <div className="w-full max-w-6xl rounded-2xl bg-[#121214] border border-[#27272A] shadow-2xl flex flex-col h-[94vh] max-h-[94vh] overflow-hidden">
        
        {/* --- Top Header & Month Switcher --- */}
        <div className="p-4 sm:p-5 border-b border-[#27272A] bg-[#18181B]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0 shadow-sm">
              <Tag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-lg text-[#F4F4F5] tracking-tight truncate">
                  Monthly Expense Tagging Center
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Adaptive AI Engine
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#A1A1AA] truncate mt-0.5">
                Tag expenses once to auto-classify all matching past and future transactions.
              </p>
            </div>
          </div>

          {/* Month Navigator & Primary Actions */}
          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            {/* Month Switcher Controls */}
            <div className="flex items-center bg-[#1A1A1E] border border-[#27272A] rounded-xl p-1 shadow-inner">
              <button
                onClick={handlePrevMonth}
                disabled={currentMonthIdx <= 0}
                className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A] disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setSelectedIds(new Set());
                }}
                className="bg-transparent text-xs font-semibold text-[#F4F4F5] px-2 py-1 outline-none cursor-pointer appearance-none text-center"
              >
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym} className="bg-[#18181B] text-white">
                    {formatMonthName(ym)}
                  </option>
                ))}
              </select>

              <button
                onClick={handleNextMonth}
                disabled={currentMonthIdx >= availableMonths.length - 1}
                className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A] disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Algorithm Learning Drawer Toggle */}
            <button
              onClick={() => setShowAlgorithmDrawer(!showAlgorithmDrawer)}
              className={clsx(
                "px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-all cursor-pointer shadow-sm",
                showAlgorithmDrawer
                  ? "bg-purple-500/20 text-purple-300 border-purple-500/40 ring-1 ring-purple-500/30"
                  : "bg-[#1F1F23] text-[#A1A1AA] hover:text-white border-[#27272A] hover:border-[#3F3F46]"
              )}
              title="See what the algorithm is learning from your tagging"
            >
              <Brain className="w-3.5 h-3.5 text-purple-400" />
              <span className="hidden sm:inline">Algorithm</span>
              <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-purple-500/30 text-purple-200 font-mono font-bold">
                {learnedRules.length}
              </span>
              {showAlgorithmDrawer ? <ChevronUp className="w-3 h-3 ml-0.5" /> : <ChevronDown className="w-3 h-3 ml-0.5" />}
            </button>

            {/* Export CSV */}
            <button
              onClick={handleExportCSV}
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[#1F1F23] hover:bg-[#27272A] text-[#A1A1AA] hover:text-white border border-[#27272A] hover:border-[#3F3F46] transition flex items-center gap-1.5 cursor-pointer"
              title="Export filtered transactions as CSV for taxes"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden md:inline">Export</span>
            </button>

            {/* Close Modal */}
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-stone-400 hover:text-white hover:bg-[#27272A] transition cursor-pointer"
              title="Close Tagging Center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* --- Algorithm Notification Toast (if active) --- */}
        <AnimatePresence>
          {algorithmNotification && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-emerald-950/60 border-b border-emerald-500/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 animate-pulse" />
                <span className="font-semibold text-emerald-300 whitespace-nowrap">
                  {algorithmNotification.title}:
                </span>
                <span className="text-emerald-200/90 truncate">
                  {algorithmNotification.description}
                </span>
              </div>
              <button
                onClick={() => setAlgorithmNotification(null)}
                className="text-emerald-400/70 hover:text-emerald-200 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- Collapsible Algorithm Learning Engine Center --- */}
        <AnimatePresence>
          {showAlgorithmDrawer && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-b border-purple-500/20 bg-gradient-to-r from-purple-950/20 via-[#18181B] to-purple-950/20 p-4 shrink-0 overflow-hidden"
            >
              <div className="max-w-6xl mx-auto space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#27272A] pb-2">
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-purple-400" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-purple-300">
                      Algorithm Intelligence & Pattern Memory
                    </h4>
                    <span className="px-2 py-0.2 rounded-full text-[10px] font-mono bg-purple-500/20 text-purple-300 border border-purple-500/30">
                      Auto-Synchronizing
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleReRunAlgorithm}
                      disabled={isApplyingRules}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title="Re-run all learned rules on past transactions"
                    >
                      <RefreshCw className={clsx("w-3 h-3", isApplyingRules && "animate-spin")} />
                      <span>{isApplyingRules ? 'Re-evaluating...' : 'Re-Run Algorithm On All History'}</span>
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  Every time you tag or correct an expense, the algorithm extracts the merchant identifier and remembers the rule. It automatically updates matching past transactions in your history and auto-categorizes incoming future expenses with 100% fidelity.
                </p>

                {/* Learned rules chip list */}
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1 py-1">
                  {learnedRules.length === 0 ? (
                    <span className="text-[11px] text-[#71717A] italic">
                      No custom rules learned yet. Tag any transaction below to teach the algorithm!
                    </span>
                  ) : (
                    learnedRules.map((rule) => {
                      const style = getCategoryStyle(rule.category);
                      return (
                        <div
                          key={rule.id || rule.keyword}
                          className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#18181B] border border-[#27272A] text-[11px]"
                          title={`Pattern: "${rule.keyword}" matches ${rule.matchCount ?? 0} transactions`}
                        >
                          <span className="font-semibold text-[#F4F4F5]">"{rule.keyword}"</span>
                          <span className="text-[#71717A]">→</span>
                          <span className={clsx("px-1.5 py-0.2 rounded text-[10px] font-medium border", style.bg, style.text, style.border)}>
                            {rule.category}
                          </span>
                          {rule.matchCount !== undefined && rule.matchCount > 0 && (
                            <span className="text-[9px] text-[#A1A1AA] font-mono">
                              ({rule.matchCount} matched)
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- Streamlined Metrics Strip --- */}
        <div className="px-4 py-2.5 bg-[#141416] border-b border-[#27272A] shrink-0 flex items-center justify-between flex-wrap gap-2 text-xs">
          <div className="flex items-center gap-4 sm:gap-6 flex-wrap">
            <div>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-[#A1A1AA] block">Total Expenses</span>
              <span className="text-sm sm:text-base font-bold font-mono text-[#F43F5E]">
                ${monthlyStats.totalExpenseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-[10px] text-[#71717A] ml-1.5">({monthlyStats.totalCount} items)</span>
            </div>

            <div className="h-7 w-px bg-[#27272A] hidden sm:block" />

            <div>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-[#A1A1AA] block">Tagging Health</span>
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono">
                  {monthlyStats.taggedPct}%
                </span>
                <span className="text-[10px] text-[#71717A]">({monthlyStats.taggedCount}/{monthlyStats.totalCount})</span>
              </div>
            </div>

            <div className="h-7 w-px bg-[#27272A] hidden sm:block" />

            <button
              onClick={() => setFilterTab(filterTab === 'auto' ? 'all' : 'auto')}
              className={clsx(
                "text-left transition cursor-pointer group",
                filterTab === 'auto' ? "opacity-100" : "opacity-80 hover:opacity-100"
              )}
            >
              <span className="text-[10px] uppercase font-semibold tracking-wider text-purple-300 flex items-center gap-1">
                <Zap className="w-3 h-3 text-purple-400" />
                <span>Auto-Tagged</span>
              </span>
              <span className="text-xs sm:text-sm font-bold font-mono text-purple-300">
                {monthlyStats.autoTaggedCount}
              </span>
            </button>

            <div className="h-7 w-px bg-[#27272A] hidden sm:block" />

            <button
              onClick={() => setFilterTab(filterTab === 'review' ? 'all' : 'review')}
              className={clsx(
                "text-left transition cursor-pointer group",
                filterTab === 'review' ? "opacity-100" : "opacity-80 hover:opacity-100"
              )}
            >
              <span className="text-[10px] uppercase font-semibold tracking-wider text-amber-300 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 text-amber-400" />
                <span>Needs Review</span>
              </span>
              <span className={clsx("text-xs sm:text-sm font-bold font-mono", monthlyStats.needsReviewCount > 0 ? "text-amber-300" : "text-[#71717A]")}>
                {monthlyStats.needsReviewCount}
              </span>
            </button>

            <div className="h-7 w-px bg-[#27272A] hidden sm:block" />

            <button
              onClick={() => setFilterTab(filterTab === 'rental' ? 'all' : 'rental')}
              className={clsx(
                "text-left transition cursor-pointer group",
                filterTab === 'rental' ? "opacity-100" : "opacity-80 hover:opacity-100"
              )}
            >
              <span className="text-[10px] uppercase font-semibold tracking-wider text-amber-400 flex items-center gap-1">
                <Building className="w-3 h-3 text-amber-400" />
                <span>Rental Expenses</span>
              </span>
              <span className="text-xs sm:text-sm font-bold font-mono text-amber-300">
                ${monthlyStats.rentalExpenseTotal.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </span>
            </button>
          </div>
        </div>

        {/* --- Filters & Search Controls --- */}
        <div className="px-4 py-2.5 border-b border-[#27272A] bg-[#161619] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 shrink-0">
          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setFilterTab('all')}
              className={clsx(
                "px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer",
                filterTab === 'all'
                  ? "bg-white text-black shadow-sm"
                  : "bg-[#1F1F23] text-[#A1A1AA] hover:text-white border border-[#27272A]"
              )}
            >
              All ({monthlyTransactions.length})
            </button>

            <button
              onClick={() => setFilterTab('review')}
              className={clsx(
                "px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 cursor-pointer",
                filterTab === 'review'
                  ? "bg-amber-500 text-black shadow-sm"
                  : "bg-[#1F1F23] text-amber-300 hover:text-white border border-amber-500/30"
              )}
            >
              <span>Needs Review</span>
              {monthlyStats.needsReviewCount > 0 && (
                <span className={clsx("px-1.5 py-0.2 rounded-full text-[9px] font-mono font-bold", filterTab === 'review' ? "bg-black/20 text-black" : "bg-amber-500/30 text-amber-300")}>
                  {monthlyStats.needsReviewCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setFilterTab('auto')}
              className={clsx(
                "px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 cursor-pointer",
                filterTab === 'auto'
                  ? "bg-purple-500 text-white shadow-sm"
                  : "bg-[#1F1F23] text-purple-300 hover:text-white border border-purple-500/30"
              )}
            >
              <span>Auto-Tagged</span>
              <span className={clsx("px-1.5 py-0.2 rounded-full text-[9px] font-mono font-bold", filterTab === 'auto' ? "bg-white/20 text-white" : "bg-purple-500/30 text-purple-300")}>
                {monthlyStats.autoTaggedCount}
              </span>
            </button>

            <button
              onClick={() => setFilterTab('rental')}
              className={clsx(
                "px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 cursor-pointer",
                filterTab === 'rental'
                  ? "bg-amber-600 text-white shadow-sm"
                  : "bg-[#1F1F23] text-amber-400 hover:text-white border border-amber-500/30"
              )}
            >
              <span>Rental (Sched E)</span>
            </button>

            <button
              onClick={() => setFilterTab('tax')}
              className={clsx(
                "px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 cursor-pointer",
                filterTab === 'tax'
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-[#1F1F23] text-emerald-300 hover:text-white border border-emerald-500/30"
              )}
            >
              <span>Tax Deductible</span>
            </button>
          </div>

          {/* Search & Selectors */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#71717A]" />
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#1A1A1E] border border-[#27272A] rounded-lg pl-8 pr-7 py-1 text-xs text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-emerald-500 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-[#1A1A1E] border border-[#27272A] rounded-lg px-2 py-1 text-xs text-[#F4F4F5] focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="all">All Categories</option>
              {APP_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-[#1A1A1E] border border-[#27272A] rounded-lg px-2 py-1 text-xs text-[#A1A1AA] focus:outline-none focus:border-emerald-500 cursor-pointer"
              title="Sort"
            >
              <option value="date-desc">Newest</option>
              <option value="date-asc">Oldest</option>
              <option value="amount-desc">Amount: High-Low</option>
              <option value="amount-asc">Amount: Low-High</option>
              <option value="name">Merchant A-Z</option>
            </select>
          </div>
        </div>

        {/* --- Batch Tagging Toolbar (Floats when items are selected) --- */}
        <AnimatePresence>
          {selectedIds.size > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-emerald-950/40 border-b border-emerald-500/30 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shrink-0"
            >
              <div className="flex items-center gap-3">
                <span className="font-bold text-emerald-400 font-mono">
                  {selectedIds.size} transaction{selectedIds.size > 1 ? 's' : ''} selected
                </span>
                <span className="text-[#A1A1AA]">|</span>
                <span className="text-[#A1A1AA]">Bulk Tag As:</span>
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="bg-[#18181B] border border-emerald-500/40 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none font-semibold cursor-pointer"
                >
                  {APP_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-1.5 text-[11px] text-[#A1A1AA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bulkApplyToAllMatching}
                    onChange={(e) => setBulkApplyToAllMatching(e.target.checked)}
                    className="rounded bg-[#27272A] border-[#3F3F46] text-emerald-500 focus:ring-0"
                  />
                  <span>Apply to all past & future matching merchants</span>
                </label>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  onClick={handleBulkTag}
                  disabled={isBulkSubmitting}
                  className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black px-3 py-1 font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isBulkSubmitting ? 'Tagging & Learning...' : `Apply Category to ${selectedIds.size} Items`}</span>
                </button>
                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="text-stone-400 hover:text-white px-2 py-1 transition cursor-pointer"
                >
                  Deselect
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- Main Table Content --- */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {filteredTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#1A1A1E] border border-[#27272A] flex items-center justify-center text-[#71717A] mb-3">
                <Tag className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-semibold text-white">No expenses found</h4>
              <p className="text-xs text-[#A1A1AA] max-w-sm mt-1">
                {searchQuery || filterTab !== 'all' || categoryFilter !== 'all'
                  ? 'No transactions matched your search filters. Try clearing your filters.'
                  : `No expenses recorded for ${formatMonthName(selectedMonth)}.`}
              </p>
              {(searchQuery || filterTab !== 'all' || categoryFilter !== 'all') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setFilterTab('all');
                    setCategoryFilter('all');
                    setAccountFilter('all');
                  }}
                  className="mt-4 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#27272A] text-white hover:bg-[#3F3F46] transition cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#161619] border-b border-[#27272A] text-[#A1A1AA] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-3 w-8">
                    <button
                      onClick={handleToggleSelectAll}
                      className="cursor-pointer text-[#71717A] hover:text-white flex items-center justify-center"
                      title="Select / Deselect All Filtered Items"
                    >
                      {selectedIds.size === filteredTransactions.length && filteredTransactions.length > 0 ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 w-24">Date</th>
                  <th className="py-2.5 px-3">Merchant / Description</th>
                  <th className="py-2.5 px-3 w-32">Account</th>
                  <th className="py-2.5 px-3 text-right w-28">Amount</th>
                  <th className="py-2.5 px-3 w-48">Category Tag</th>
                  <th className="py-2.5 px-3 w-44">Algorithm Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27272A]/40 font-normal">
                {filteredTransactions.map((tx) => {
                  const isSelected = selectedIds.has(tx.id);
                  const isUpdating = updatingTxId === tx.id;
                  const currentCategory = normalizeCategory(tx.category);
                  const autoTagMeta = getAutoTagMetadata(tx, learnedRules);
                  const taxInfo = isTaxDeductibleCategory(currentCategory);
                  const isPositive = Number(tx.amount) > 0;
                  const desc = tx.description || tx.name || 'Expense';

                  return (
                    <tr
                      key={tx.id}
                      className={clsx(
                        "transition-colors group",
                        isSelected
                          ? "bg-emerald-950/20"
                          : currentCategory === 'Other'
                          ? "bg-amber-950/10 hover:bg-[#1A1A1E]"
                          : "hover:bg-[#18181B]"
                      )}
                    >
                      {/* Checkbox */}
                      <td className="py-2.5 px-3 w-8 align-middle">
                        <button
                          onClick={() => handleToggleSelectId(tx.id)}
                          className="cursor-pointer text-[#71717A] hover:text-white flex items-center justify-center"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>

                      {/* Date */}
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[#A1A1AA] text-[11px] align-middle">
                        {tx.date}
                      </td>

                      {/* Merchant Description */}
                      <td className="py-2.5 px-3 min-w-[180px] max-w-[280px] align-middle">
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-[#F4F4F5] truncate text-xs">
                            {cleanTransactionName(desc)}
                          </span>
                          <span className="text-[10px] text-[#71717A] font-mono truncate">
                            {desc}
                          </span>
                        </div>
                      </td>

                      {/* Account */}
                      <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                        <span className="px-2 py-0.5 rounded-md bg-[#1F1F23] text-[#A1A1AA] text-[10px] border border-[#27272A]">
                          {tx.accountName || 'Sync Wallet'}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono font-bold align-middle">
                        <span className={clsx(isPositive ? "text-emerald-400" : "text-[#F43F5E]")}>
                          {isPositive ? '+' : ''}${Math.abs(Number(tx.amount)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>

                      {/* Category Selector with live status */}
                      <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                        <div className="relative w-44">
                          <select
                            value={currentCategory}
                            onChange={(e) => handleTagTransaction(tx.id, e.target.value)}
                            disabled={isUpdating}
                            className={clsx(
                              "w-full text-xs font-semibold rounded-lg px-2.5 py-1.5 border appearance-none transition cursor-pointer pr-6",
                              isUpdating
                                ? "border-amber-500/50 text-amber-400 bg-[#1A1A1E]"
                                : currentCategory === 'Rental Property Expenses'
                                ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                                : currentCategory === 'Other'
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                                : "border-[#27272A] bg-[#1A1A1E] text-white hover:border-[#3F3F46] focus:border-emerald-500"
                            )}
                          >
                            {APP_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat} className="bg-[#18181B] text-white">
                                {cat}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 text-[#71717A] pointer-events-none" />

                          {isUpdating && (
                            <span className="absolute -top-3.5 right-0 text-[8px] text-amber-400 font-mono animate-pulse">
                              Learning Rule...
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Algorithm Status Badge */}
                      <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={clsx(
                              "px-2 py-0.5 rounded-full text-[10px] font-medium border flex items-center gap-1",
                              autoTagMeta.badgeClass
                            )}
                            title={autoTagMeta.details}
                          >
                            {autoTagMeta.type === 'learned' && <Brain className="w-3 h-3 text-purple-400" />}
                            {autoTagMeta.type === 'heuristic' && <Zap className="w-3 h-3 text-emerald-400" />}
                            {autoTagMeta.type === 'needs_review' && <AlertCircle className="w-3 h-3 text-amber-400" />}
                            <span>{autoTagMeta.label}</span>
                          </span>

                          {/* Tax Tag Badge if deductible */}
                          {taxInfo.isTaxDeductible && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30"
                              title={taxInfo.label}
                            >
                              {taxInfo.schedule}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* --- Modal Footer --- */}
        <div className="p-3 sm:p-4 border-t border-[#27272A] bg-[#161619] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-[#A1A1AA]">
            <Brain className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span>
              <strong className="text-white">Active Rule Learning:</strong> When you set a category, the system learns the merchant pattern, retroactively updates past expenses, and remembers for all future syncs.
            </span>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <button
              onClick={onClose}
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black transition-colors cursor-pointer shadow-sm"
            >
              Done Tagging
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
