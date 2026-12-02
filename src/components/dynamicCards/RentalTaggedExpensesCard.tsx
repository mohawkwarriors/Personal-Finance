import React, { useState, useMemo, useRef, useEffect } from 'react';
import clsx from 'clsx';
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
} from 'lucide-react';
import {
  CardHeight,
  CardSize,
  DisplayDensity,
  getCardPadding,
  getKpiAmountOffsetClass,
  getKpiHeroSizeClass,
} from '../../layoutConfig';
import { CARD_DESIGN_RULES } from '../../cardDesignRules';
import {
  AppCategory,
  cleanTransactionName,
  getCategoryStyle,
  getRentalPropertyTransactions,
  normalizeCategory,
} from '../../lib/transactionUtils';
import { CurrencyDisplay } from '../CurrencyDisplay';
import {
  InlineCategoryPillRail,
  getShortCategoryLabel,
} from '../cards/InlineCategoryPillRail';
import type { LearnedCategoryRule } from '../modals/MonthlyExpenseTaggingModal';

export interface RentalTaggedExpensesCardProps {
  transactions: any[];
  accounts?: any[];
  classifications?: Record<string, string>;
  learnedRules?: LearnedCategoryRule[];
  height: CardHeight;
  size: CardSize;
  layoutDensity?: DisplayDensity | string;
  isMobile?: boolean;
  fetchTransactions?: () => Promise<void>;
  fetchAccounts?: () => Promise<void>;
  setActiveTab?: (tab: any) => void;
}

export const RentalTaggedExpensesCard: React.FC<RentalTaggedExpensesCardProps> = ({
  transactions = [],
  accounts = [],
  classifications = {},
  learnedRules = [],
  height,
  layoutDensity,
  isMobile = false,
  fetchTransactions,
  fetchAccounts,
  setActiveTab,
}) => {
  const padding = getCardPadding(height, layoutDensity);
  const isH1 = height === 1;
  const isH2 = height === 2;
  const isH3 = height === 3;

  const cardRootRef = useRef<HTMLDivElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const [scope, setScope] = useState<'all' | 'month'>('all');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [isGridExpandedAll, setIsGridExpandedAll] = useState(false);
  const [updatingTxId, setUpdatingTxId] = useState<string | null>(null);
  const [optimisticMovedOut, setOptimisticMovedOut] = useState<Record<string, AppCategory>>({});
  const [rulesTick, setRulesTick] = useState(0);
  const [feedback, setFeedback] = useState<{
    txId: string;
    merchantLabel: string;
    newCategory: AppCategory;
    isUndo?: boolean;
  } | null>(null);

  useEffect(() => {
    const onRulesUpdated = () => setRulesTick((v) => v + 1);
    window.addEventListener('category-rules-updated', onRulesUpdated);
    return () => {
      window.removeEventListener('category-rules-updated', onRulesUpdated);
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!editingTxId) return;
    const handleOutside = (e: MouseEvent) => {
      if (cardRootRef.current && !cardRootRef.current.contains(e.target as Node)) {
        setEditingTxId(null);
        setIsGridExpandedAll(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [editingTxId]);

  const allRentalTransactions = useMemo(() => {
    const base = getRentalPropertyTransactions(transactions, accounts, classifications, learnedRules);
    return base.filter((tx) => {
      const txId = String(tx.id);
      const override = optimisticMovedOut[txId];
      if (override && override !== 'Rental Property Expenses') return false;
      return true;
    });
  }, [transactions, accounts, classifications, learnedRules, optimisticMovedOut, rulesTick]);

  const monthsList = useMemo(() => {
    const set = new Set<string>();
    allRentalTransactions.forEach((tx) => {
      if (tx.date) set.add(String(tx.date).slice(0, 7));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allRentalTransactions]);

  const effectiveMonthIdx =
    selectedMonthIdx === null || selectedMonthIdx < 0 || selectedMonthIdx >= monthsList.length
      ? Math.max(0, monthsList.length - 1)
      : selectedMonthIdx;
  const currentMonthStr = monthsList[effectiveMonthIdx] || '';

  const scopedTransactions = useMemo(() => {
    if (scope === 'all' || !currentMonthStr) return allRentalTransactions;
    return allRentalTransactions.filter((tx) => tx.date && String(tx.date).startsWith(currentMonthStr));
  }, [allRentalTransactions, scope, currentMonthStr]);

  const totalRentalSpend = useMemo(() => {
    return scopedTransactions.reduce((sum, tx) => {
      const amt = Number(tx.amount) || 0;
      return amt < 0 ? sum + Math.abs(amt) : sum - amt;
    }, 0);
  }, [scopedTransactions]);

  const formatMonthLabel = (ym: string) => {
    if (!ym) return 'All Time';
    const [y, m] = ym.split('-');
    const d = new Date(Number(y), Number(m) - 1, 1);
    return isNaN(d.getTime()) ? ym : d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  };

  const scheduleFeedbackClear = () => {
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, CARD_DESIGN_RULES.transactionTagging.inlineUndoDurationMs);
  };

  const handleCategoryChange = async (
    tx: any,
    newCategory: AppCategory,
    options?: { isUndo?: boolean }
  ) => {
    const txId = String(tx.id);
    const isUndo = Boolean(options?.isUndo);

    setEditingTxId(null);
    setIsGridExpandedAll(false);

    if (!isUndo && normalizeCategory(tx.category) === newCategory) {
      return;
    }

    const cleaned = cleanTransactionName(tx.description || tx.name || 'Expense');
    const merchantLabel = cleaned.split(' - ')[0] || cleaned;

    if (newCategory === 'Rental Property Expenses') {
      setOptimisticMovedOut((prev) => {
        const next = { ...prev };
        delete next[txId];
        return next;
      });
    } else {
      setOptimisticMovedOut((prev) => ({ ...prev, [txId]: newCategory }));
    }

    setFeedback({
      txId,
      merchantLabel,
      newCategory,
      isUndo,
    });
    scheduleFeedbackClear();

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const overrides = JSON.parse(localStorage.getItem('finance_transaction_category_overrides') || '{}');
        overrides[txId] = newCategory;
        localStorage.setItem('finance_transaction_category_overrides', JSON.stringify(overrides));
      } catch {}
      window.dispatchEvent(new CustomEvent('category-rules-updated'));
    }

    setUpdatingTxId(txId);
    try {
      const res = await fetch(`/api/transactions/${txId}/category`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: newCategory, isUndo }),
      });

      if (res.ok) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('category-rules-updated'));
        }
        if (fetchTransactions) await fetchTransactions();
        if (fetchAccounts) await fetchAccounts();
        setOptimisticMovedOut((prev) => {
          if (!(txId in prev)) return prev;
          const next = { ...prev };
          delete next[txId];
          return next;
        });
      } else {
        setOptimisticMovedOut((prev) => {
          const next = { ...prev };
          delete next[txId];
          return next;
        });
        setFeedback(null);
      }
    } catch (err) {
      console.error('Failed to re-tag rental expense:', err);
      setOptimisticMovedOut((prev) => {
        const next = { ...prev };
        delete next[txId];
        return next;
      });
      setFeedback(null);
    } finally {
      setUpdatingTxId((curr) => (curr === txId ? null : curr));
    }
  };

  const handleUndoMoveBack = async () => {
    if (!feedback) return;
    await handleCategoryChange(
      { id: feedback.txId, description: feedback.merchantLabel, category: feedback.newCategory },
      'Rental Property Expenses',
      { isUndo: true }
    );
  };

  if (isH1) {
    const amountOffset = getKpiAmountOffsetClass(layoutDensity);
    const heroSizeClass = getKpiHeroSizeClass(height);
    return (
      <div ref={cardRootRef} className={clsx('w-full h-full flex flex-col select-text min-w-0', padding)}>
        <div className="h-5 sm:h-6 flex items-center justify-between gap-2 min-w-0 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-400 shrink-0">
              <Building2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </div>
            <span className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] truncate">
              Rental Expenses
            </span>
          </div>
          <span className="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] shrink-0">
            {scopedTransactions.length}
          </span>
        </div>

        <div className={clsx(amountOffset, 'inline-flex items-baseline min-w-0 shrink-0')}>
          <CurrencyDisplay
            value={Math.max(0, totalRentalSpend)}
            showCents={false}
            animate
            compactLargeOnMobile={false}
            className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
          />
        </div>

        <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
          Schedule E · Synced from transactions
        </div>
      </div>
    );
  }

  const visibleItemLimit = isH2 ? 2 : isH3 ? 3 : 5;
  const totalPages = Math.max(1, Math.ceil(scopedTransactions.length / visibleItemLimit));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pageStart = safePageIndex * visibleItemLimit;
  const pagedTransactions = scopedTransactions.slice(pageStart, pageStart + visibleItemLimit);

  const shouldFocusEditingRowOnDesktop =
    !isMobile &&
    Boolean(editingTxId) &&
    (isH2 || isGridExpandedAll) &&
    pagedTransactions.some((t: any, i: number) => String(t.id || i) === editingTxId);
  const visibleTransactions = shouldFocusEditingRowOnDesktop
    ? pagedTransactions.filter((t: any, i: number) => String(t.id || i) === editingTxId)
    : pagedTransactions;

  const rentalBadgeStyle = getCategoryStyle('Rental Property Expenses');

  return (
    <div
      ref={cardRootRef}
      className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', padding)}
    >
      {/* Band 1: Header */}
      <div
        className={clsx(
          'flex items-center justify-between gap-2 shrink-0 min-w-0 border-b border-[var(--pf-border)]',
          isH2 ? 'mb-1 pb-1.5' : 'mb-2 pb-2'
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-[7px] bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-400 shrink-0">
            <Building2 className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-xs sm:text-sm text-[var(--pf-ink)] leading-tight truncate">
              Rental Property Expenses
            </h2>
            {feedback ? (
              <div
                className="flex items-center gap-1.5 mt-0.5 text-[11px] @card-std:text-xs text-[var(--pf-pos-ink)] font-medium min-w-0"
                role="status"
                aria-live="polite"
              >
                <Check className="w-3 h-3 shrink-0" />
                <span className="truncate min-w-0">
                  {feedback.isUndo
                    ? `Restored ${feedback.merchantLabel} to Rentals`
                    : `Moved ${feedback.merchantLabel} → ${getShortCategoryLabel(feedback.newCategory)}`}
                </span>
                {!feedback.isUndo && setActiveTab && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('spending')}
                    className="underline font-semibold shrink-0 hover:opacity-80 cursor-pointer"
                  >
                    Spending
                  </button>
                )}
                {!feedback.isUndo && (
                  <button
                    type="button"
                    onClick={handleUndoMoveBack}
                    className="underline font-semibold shrink-0 hover:opacity-80 cursor-pointer"
                  >
                    Undo
                  </button>
                )}
              </div>
            ) : (
              <p className="text-[11px] @card-std:text-xs text-[var(--pf-ink-muted)] mt-0.5 tabular-nums truncate">
                {scopedTransactions.length} {scopedTransactions.length === 1 ? 'expense' : 'expenses'} · Schedule E · $
                {Math.max(0, totalRentalSpend).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </p>
            )}
          </div>
        </div>

        {/* Scope & Month Switcher */}
        <div className="flex items-center gap-1.5 shrink-0 select-none">
          <div className="inline-flex items-center rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] p-0.5 text-[10px] sm:text-[11px]">
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setPageIndex(0);
                setEditingTxId(null);
              }}
              className={clsx(
                'px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer',
                scope === 'all'
                  ? 'bg-[var(--pf-surface)] text-[var(--pf-ink)] shadow-xs'
                  : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
              )}
            >
              All
            </button>
            <button
              type="button"
              disabled={monthsList.length === 0}
              onClick={() => {
                setScope('month');
                setPageIndex(0);
                setEditingTxId(null);
              }}
              className={clsx(
                'px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                scope === 'month'
                  ? 'bg-[var(--pf-surface)] text-[var(--pf-ink)] shadow-xs'
                  : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
              )}
            >
              {scope === 'month' && currentMonthStr ? formatMonthLabel(currentMonthStr) : 'Month'}
            </button>
          </div>

          {scope === 'month' && monthsList.length > 1 && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Previous rental expense month"
                disabled={effectiveMonthIdx <= 0}
                onClick={() => {
                  setEditingTxId(null);
                  setPageIndex(0);
                  setSelectedMonthIdx(Math.max(0, effectiveMonthIdx - 1));
                }}
                className="p-1 rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next rental expense month"
                disabled={effectiveMonthIdx >= monthsList.length - 1}
                onClick={() => {
                  setEditingTxId(null);
                  setPageIndex(0);
                  setSelectedMonthIdx(Math.min(monthsList.length - 1, effectiveMonthIdx + 1));
                }}
                className="p-1 rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Band 2: Tagged Rental Property Transactions (zero nested vertical scroll) */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col justify-between min-w-0">
        {scopedTransactions.length === 0 ? (
          <div className="my-auto py-4 px-2 text-center space-y-2">
            <p className="text-xs text-[var(--pf-ink-muted)] leading-relaxed">
              Tag any transaction as <span className="font-semibold text-[var(--pf-ink)]">Rental Prop.</span> in Spending to move it here automatically.
            </p>
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab('spending')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] transition-colors cursor-pointer"
              >
                <span>Tag from Spending</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--pf-border)] md:my-auto min-w-0 overflow-hidden">
              {visibleTransactions.map((tx: any, idx: number) => {
                const txId = String(tx.id || idx);
                const isPositive = Number(tx.amount) > 0;
                const isEditing = editingTxId === txId;
                const isUpdating = updatingTxId === txId;
                const merchantName = cleanTransactionName(tx.description || tx.name);

                return (
                  <div
                    key={txId}
                    onClick={() => {
                      setIsGridExpandedAll(false);
                      setEditingTxId((curr) => (curr === txId ? null : txId));
                    }}
                    className={clsx(
                      'px-1.5 rounded-lg transition-colors cursor-pointer group min-w-0',
                      isH2 ? 'py-2 md:py-1' : 'py-2.5 md:py-1.5',
                      isEditing
                        ? 'bg-[var(--pf-surface-alt)]/70'
                        : 'hover:bg-[var(--pf-active-bg)]/55'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="font-medium text-[15px] md:text-sm text-[var(--pf-ink)] truncate block leading-snug md:leading-tight">
                          {merchantName}
                        </span>
                        <span className="hidden @card-std:inline px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] border border-[var(--pf-border)] shrink-0">
                          Schedule E
                        </span>
                      </div>

                      <span
                        className={clsx(
                          'tabular-nums font-semibold text-[15px] md:text-sm shrink-0 whitespace-nowrap',
                          isPositive ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]'
                        )}
                      >
                        {isPositive ? '+' : '-'}$
                        {Math.abs(Number(tx.amount)).toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>

                    {isEditing ? (
                      <InlineCategoryPillRail
                        tx={tx}
                        currentCategory="Rental Property Expenses"
                        compact={isH2}
                        disabled={isUpdating}
                        onShowAllChange={setIsGridExpandedAll}
                        onSelect={(selectedCategory) => handleCategoryChange(tx, selectedCategory)}
                        onCancel={() => {
                          setIsGridExpandedAll(false);
                          setEditingTxId(null);
                        }}
                      />
                    ) : (
                      <div className="flex items-center justify-between md:justify-start gap-2 md:gap-1.5 mt-1 md:mt-0.5 min-w-0 overflow-hidden">
                        <span className="text-xs md:text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate min-w-0">
                          {tx.date}
                          {tx.accountName ? ` · ${tx.accountName}` : ''}
                        </span>
                        <button
                          type="button"
                          aria-expanded={false}
                          aria-label={`Change category for ${merchantName}, currently Rental Property Expenses`}
                          title="Click to re-tag (moves back to Spending if changed)"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsGridExpandedAll(false);
                            setEditingTxId(txId);
                          }}
                          className={clsx(
                            'inline-flex items-center gap-1.5 md:gap-1 min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium md:min-h-0 md:px-1.5 md:py-0.5 md:rounded md:text-[10px] border shrink-0 whitespace-nowrap transition-all cursor-pointer hover:border-[var(--pf-border-strong)] hover:brightness-110 active:scale-[0.97]',
                            rentalBadgeStyle.bg,
                            rentalBadgeStyle.text,
                            rentalBadgeStyle.border
                          )}
                        >
                          <span
                            className="w-2 h-2 md:w-1.5 md:h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: rentalBadgeStyle.dot }}
                          />
                          <span>{getShortCategoryLabel('Rental Property Expenses')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Band 4: Footer */}
            <div className="mt-1 pt-1 border-t border-[var(--pf-border)] w-full flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 tabular-nums min-w-0">
              <span className="truncate min-w-0">
                {scopedTransactions.length > visibleItemLimit
                  ? `Showing ${pageStart + 1}–${pageStart + pagedTransactions.length} of ${scopedTransactions.length} rental expenses`
                  : `Tap any row to re-tag back to Spending`}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {totalPages > 1 && (
                  <div className="inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-label="Previous rental expenses page"
                      disabled={safePageIndex <= 0}
                      onClick={() => {
                        setEditingTxId(null);
                        setIsGridExpandedAll(false);
                        setPageIndex((p) => Math.max(0, p - 1));
                      }}
                      className="p-0.5 rounded text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      title="Previous items"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next rental expenses page"
                      disabled={safePageIndex >= totalPages - 1}
                      onClick={() => {
                        setEditingTxId(null);
                        setIsGridExpandedAll(false);
                        setPageIndex((p) => Math.min(totalPages - 1, p + 1));
                      }}
                      className="p-0.5 rounded text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      title="Next items"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {setActiveTab && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('spending')}
                    className="text-[var(--pf-pos-ink)] hover:opacity-85 font-medium inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer transition-opacity"
                  >
                    <span>Spending</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
