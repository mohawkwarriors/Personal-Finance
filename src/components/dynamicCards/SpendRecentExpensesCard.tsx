import React from 'react';
import { Receipt, Check, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import {
  cleanTransactionName,
  isTransferTransaction,
  isEligibleSpendTransaction,
  identifyInternalTransfersAndDuplicates,
  deduplicateAndSanitizeTransactions,
  normalizeCategory,
  resolveTransactionCategory,
  AppCategory,
  getCategoryStyle,
  isTaxDeductibleCategory,
  isUnsureTransaction,
  getLocalYearMonth,
} from '../../lib/transactionUtils';
import { CARD_DESIGN_RULES } from '../../cardDesignRules';
import type { LearnedCategoryRule } from '../modals/MonthlyExpenseTaggingModal';
const MonthlyExpenseTaggingModal = React.lazy(() =>
  import('../modals/MonthlyExpenseTaggingModal').then((m) => ({ default: m.MonthlyExpenseTaggingModal }))
);
import { CardHeight, CardSize, DisplayDensity, getCardPadding } from '../../layoutConfig';
import { CardIconBadge } from '../cards/CardPrimitives';
import { InlineCategoryPillRail, getShortCategoryLabel } from '../cards/InlineCategoryPillRail';
import { useScrollEdgeMask } from '../../hooks/useScrollEdgeMask';
import { CollapsibleTray, AnimatedReviewedState } from '../MotionPrimitives';
import type { CardRenderProps } from '../CardRegistry';

export const SpendRecentExpensesCard: React.FC<{
  props: CardRenderProps;
  cardHeight: CardHeight;
  cardWidth: CardSize;
  padding?: string;
}> = ({ props, cardHeight, padding }) => {
  const effectivePadding = padding ?? getCardPadding(cardHeight, props.layoutDensity as DisplayDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const cardRootRef = React.useRef<HTMLDivElement | null>(null);
  const listScrollRef = React.useRef<HTMLDivElement | null>(null);
  const feedbackTimerRef = React.useRef<number | null>(null);
  const flashTimerRef = React.useRef<number | null>(null);

  const [selectedMonthIdx, setSelectedMonthIdx] = React.useState<number | null>(null);
  const [editingTxId, setEditingTxId] = React.useState<string | null>(null);
  const [, setIsGridExpandedAll] = React.useState(false);
  const [filterNeedsReview, setFilterNeedsReview] = React.useState(false);
  const [updatingTxId, setUpdatingTxId] = React.useState<string | null>(null);
  const [justTaggedTxId, setJustTaggedTxId] = React.useState<string | null>(null);
  const [optimisticCategories, setOptimisticCategories] = React.useState<Record<string, AppCategory>>({});
  const [tagFeedback, setTagFeedback] = React.useState<{
    txId: string;
    merchantLabel: string;
    previousCategory: AppCategory;
    newCategory: AppCategory;
    updatedMatchingCount: number;
    isUndo?: boolean;
  } | null>(null);
  const [isBulkTaggingOpen, setIsBulkTaggingOpen] = React.useState(false);
  const [bulkTaggingInitialMode, setBulkTaggingInitialMode] = React.useState<'table' | 'rapid'>('table');

  const [fallbackLearnedRules] = React.useState<LearnedCategoryRule[]>(() => {
    if (props.learnedRules !== undefined) return [];
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const cached = localStorage.getItem('finance_learned_category_rules');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            return parsed.filter((r): r is LearnedCategoryRule => Boolean(r && typeof r === 'object' && typeof (r as any).keyword === 'string'));
          }
        }
      } catch {}
    }
    return [];
  });
  const learnedRules = props.learnedRules ?? fallbackLearnedRules;

  React.useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (!editingTxId) return;
    const handleOutsidePointerDown = (e: MouseEvent) => {
      if (cardRootRef.current && !cardRootRef.current.contains(e.target as Node)) {
        setEditingTxId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsidePointerDown);
    return () => document.removeEventListener('mousedown', handleOutsidePointerDown);
  }, [editingTxId]);

  const eligibleTransactions = React.useMemo(() => {
    const sanitized = deduplicateAndSanitizeTransactions(
      props.transactions || [],
      props.accounts,
      props.classifications
    );
    const internalTransferIds = identifyInternalTransfersAndDuplicates(
      sanitized,
      props.accounts,
      props.classifications
    );
    return sanitized.filter((tx: any) => {
      const txId = tx.id || tx.transaction_id;
      if (tx._isInternalTransfer || (txId && internalTransferIds.has(String(txId)))) return false;
      return isEligibleSpendTransaction(tx, props.accounts, props.classifications, {}, sanitized);
    });
  }, [props.transactions, props.accounts, props.classifications]);

  const monthsList = React.useMemo(() => {
    const dates = new Set<string>();
    eligibleTransactions.forEach((t: any) => {
      if (t.date) dates.add(t.date.slice(0, 7));
    });
    if (dates.size === 0) dates.add(getLocalYearMonth());
    return Array.from(dates).sort((a, b) => a.localeCompare(b));
  }, [eligibleTransactions]);

  const effectiveMonthIdx =
    selectedMonthIdx === null || selectedMonthIdx < 0 || selectedMonthIdx >= monthsList.length
      ? monthsList.length - 1
      : selectedMonthIdx;

  const activeEditingRowRef = React.useRef<HTMLElement | null>(null);
  const [monthSlideDir, setMonthSlideDir] = React.useState<-1 | 0 | 1>(0);
  const [monthSlideSeq, setMonthSlideSeq] = React.useState<number>(0);

  React.useEffect(() => {
    if (monthSlideDir === 0) return;
    const t = window.setTimeout(() => setMonthSlideDir(0), 230);
    return () => window.clearTimeout(t);
  }, [monthSlideDir, monthSlideSeq]);

  const handlePrevMonth = () => {
    setEditingTxId(null);
    setMonthSlideDir(-1);
    setMonthSlideSeq((s) => s + 1);
    setSelectedMonthIdx((prev) => {
      const current = prev === null || prev < 0 || prev >= monthsList.length ? monthsList.length - 1 : prev;
      return Math.max(0, current - 1);
    });
  };

  const handleNextMonth = () => {
    setEditingTxId(null);
    setMonthSlideDir(1);
    setMonthSlideSeq((s) => s + 1);
    setSelectedMonthIdx((prev) => {
      const current = prev === null || prev < 0 || prev >= monthsList.length ? monthsList.length - 1 : prev;
      return Math.min(monthsList.length - 1, current + 1);
    });
  };

  const currentMonthStr = monthsList[effectiveMonthIdx] || getLocalYearMonth();

  React.useEffect(() => {
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
    }
  }, [currentMonthStr, filterNeedsReview]);

  const monthlyTransactions = React.useMemo(() => {
    const rawTxs = eligibleTransactions.filter((t: any) => t.date && t.date.startsWith(currentMonthStr));

    const toExclude = new Set<string>();
    for (let i = 0; i < rawTxs.length; i++) {
      const tx1 = rawTxs[i];
      if (toExclude.has(tx1.id)) continue;
      const isTx1Transfer = isTransferTransaction(tx1, props.accounts, props.classifications) || tx1.category === 'Transfers';
      if (!isTx1Transfer) continue;
      for (let j = i + 1; j < rawTxs.length; j++) {
        const tx2 = rawTxs[j];
        if (toExclude.has(tx2.id)) continue;
        const isTx2Transfer = isTransferTransaction(tx2, props.accounts, props.classifications) || tx2.category === 'Transfers';
        if (!isTx2Transfer) continue;
        const sameAmount = Math.abs(Math.abs(Number(tx1.amount)) - Math.abs(Number(tx2.amount))) < 0.005;
        const oppositeSigns = Number(tx1.amount) * Number(tx2.amount) < 0;
        if (sameAmount && oppositeSigns) {
          toExclude.add(tx1.id);
          toExclude.add(tx2.id);
          break;
        }
      }
    }

    return rawTxs
      .filter((t) => !toExclude.has(t.id))
      .map((t) => ({
        ...t,
        category: optimisticCategories[t.id] ?? resolveTransactionCategory(t, learnedRules),
      }))
      .filter((t) => normalizeCategory(t.category) !== 'Rental Property Expenses')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [eligibleTransactions, currentMonthStr, props.accounts, props.classifications, learnedRules, optimisticCategories]);

  const isRowNeedsReview = React.useCallback(
    (t: any): boolean => {
      const optimistic = optimisticCategories[t.id];
      if (optimistic) return optimistic === 'Needs Review';
      return (
        isUnsureTransaction(t, learnedRules, monthlyTransactions) ||
        normalizeCategory(t.category) === 'Needs Review'
      );
    },
    [optimisticCategories, learnedRules, monthlyTransactions]
  );

  const unsureTransactions = React.useMemo(
    () => monthlyTransactions.filter((t) => isRowNeedsReview(t)),
    [monthlyTransactions, isRowNeedsReview]
  );

  const unsureCount = unsureTransactions.length;

  React.useEffect(() => {
    if (filterNeedsReview && unsureCount === 0) setFilterNeedsReview(false);
  }, [filterNeedsReview, unsureCount]);

  const activeTransactions = filterNeedsReview ? unsureTransactions : monthlyTransactions;

  useScrollEdgeMask(listScrollRef, [currentMonthStr, monthSlideSeq, filterNeedsReview, activeTransactions.length, isH1]);

  const formatMonthNameOnly = (yearMonthStr: string) => {
    if (!yearMonthStr) return '';
    const [year, month] = yearMonthStr.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long' });
  };

  const formatMonthShortName = (yearMonthStr: string) => {
    if (!yearMonthStr) return '';
    const [year, month] = yearMonthStr.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'short' });
  };

  const scheduleFeedbackClear = () => {
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setTagFeedback(null);
      feedbackTimerRef.current = null;
    }, CARD_DESIGN_RULES.transactionTagging.inlineUndoDurationMs);
  };

  const handleInlineCategorySelect = async (
    tx: any,
    newCategory: AppCategory,
    options?: { isUndo?: boolean }
  ) => {
    const txId = String(tx.id);
    const previousCategory = normalizeCategory(tx.category);
    const isUndo = Boolean(options?.isUndo);

    setEditingTxId(null);
    if (!isUndo && previousCategory === newCategory) return;

    const cleanedMerchant = cleanTransactionName(tx.description || tx.name || 'Expense');
    const merchantLabel = cleanedMerchant.split(' - ')[0] || cleanedMerchant;

    setOptimisticCategories((prev) => ({ ...prev, [txId]: newCategory }));
    setJustTaggedTxId(txId);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setJustTaggedTxId((curr) => (curr === txId ? null : curr));
      flashTimerRef.current = null;
    }, 900);

    setTagFeedback({
      txId,
      merchantLabel,
      previousCategory,
      newCategory,
      updatedMatchingCount: 1,
      isUndo,
    });
    scheduleFeedbackClear();

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const overrides = JSON.parse(localStorage.getItem('finance_transaction_category_overrides') || '{}');
        if (isUndo && newCategory === 'Needs Review') {
          delete overrides[txId];
        } else {
          overrides[txId] = newCategory;
        }
        localStorage.setItem('finance_transaction_category_overrides', JSON.stringify(overrides));
      } catch {}
      window.dispatchEvent(new CustomEvent('category-rules-updated'));
    }

    setUpdatingTxId(txId);
    try {
      const res = await fetch(`/api/transactions/${encodeURIComponent(txId)}/category`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: newCategory, isUndo }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const updatedMatchingCount = Number(data?.updatedMatchingCount) || 1;
        setTagFeedback((prev) =>
          prev && prev.txId === txId ? { ...prev, updatedMatchingCount } : prev
        );
        scheduleFeedbackClear();

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('category-rules-updated'));
        }
        if ((props as any).fetchTransactions) await (props as any).fetchTransactions();
        if ((props as any).fetchAccounts) await (props as any).fetchAccounts();
        setOptimisticCategories((prev) => {
          if (!(txId in prev)) return prev;
          const next = { ...prev };
          delete next[txId];
          return next;
        });
      } else {
        setOptimisticCategories((prev) => {
          const next = { ...prev };
          delete next[txId];
          return next;
        });
        setTagFeedback(null);
      }
    } catch (e) {
      console.error(e);
      setOptimisticCategories((prev) => {
        const next = { ...prev };
        delete next[txId];
        return next;
      });
      setTagFeedback(null);
    } finally {
      setUpdatingTxId((curr) => (curr === txId ? null : curr));
    }
  };

  const handleUndoLastTag = async () => {
    if (!tagFeedback) return;
    const { txId, previousCategory } = tagFeedback;
    const targetTx = monthlyTransactions.find((t) => String(t.id) === txId) || {
      id: txId,
      description: tagFeedback.merchantLabel,
      category: tagFeedback.newCategory,
    };
    await handleInlineCategorySelect(targetTx, previousCategory, { isUndo: true });
  };

  const headerTitle = `${formatMonthNameOnly(currentMonthStr)} Transactions`;
  const shortHeaderTitle = `${formatMonthShortName(currentMonthStr)} Transactions`;
  const visibleTransactions = isH1 ? activeTransactions.slice(0, 1) : activeTransactions;

  const revealRowInScroll = (rowEl: HTMLElement | null) => {
    if (!rowEl || isH1) return;
    window.requestAnimationFrame(() => {
      rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  };

  return (
    <div
      ref={cardRootRef}
      className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', effectivePadding)}
    >
      <div
        className={clsx(
          'flex items-center justify-between gap-2 shrink-0 min-w-0',
          isH1
            ? 'mb-1'
            : isH2
              ? 'mb-1 border-b border-[var(--pf-border)] pb-1.5'
              : 'mb-2 border-b border-[var(--pf-border)] pb-2'
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Receipt className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={CARD_DESIGN_RULES.header.titleClassDefault}>
              <span className="@card-wide:hidden">{shortHeaderTitle}</span>
              <span className="hidden @card-wide:inline">{headerTitle}</span>
            </h2>
            {!isH1 && (
              tagFeedback ? (
                <div
                  className="flex items-center gap-1.5 mt-0.5 text-[11px] @card-std:text-xs text-[var(--pf-pos-ink)] font-medium min-w-0"
                  role="status"
                  aria-live="polite"
                >
                  <Check className="w-3 h-3 shrink-0" />
                  <span className="truncate min-w-0">
                    {tagFeedback.isUndo
                      ? `Reverted ${tagFeedback.merchantLabel} → ${getShortCategoryLabel(tagFeedback.newCategory)}`
                      : tagFeedback.newCategory === 'Rental Property Expenses'
                        ? `Moved ${tagFeedback.merchantLabel} → Rentals${tagFeedback.updatedMatchingCount > 1 ? ` (+${tagFeedback.updatedMatchingCount - 1})` : ''}`
                        : `Rule learned: ${tagFeedback.merchantLabel} → ${getShortCategoryLabel(tagFeedback.newCategory)}${tagFeedback.updatedMatchingCount > 1 ? ` (+${tagFeedback.updatedMatchingCount - 1})` : ''}`}
                  </span>
                  {!tagFeedback.isUndo && tagFeedback.newCategory === 'Rental Property Expenses' && props.setActiveTab && (
                    <button
                      type="button"
                      onClick={() => props.setActiveTab('rentals')}
                      className="underline font-semibold shrink-0 hover:opacity-80 cursor-pointer"
                    >
                      View Rentals
                    </button>
                  )}
                  {!tagFeedback.isUndo && (
                    <button
                      type="button"
                      onClick={handleUndoLastTag}
                      className="underline font-semibold shrink-0 hover:opacity-80 cursor-pointer"
                    >
                      Undo
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-[11px] @card-std:text-xs text-[var(--pf-ink-muted)] mt-0.5 tabular-nums truncate">
                  {monthlyTransactions.length} items <span aria-hidden="true">·</span> {currentMonthStr}
                  {filterNeedsReview && (
                    <span className="text-[var(--pf-ochre-ink)] font-medium"> · Needs Review</span>
                  )}
                </p>
              )
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 select-none">
          {unsureCount > 0 && (
            <button
              type="button"
              aria-pressed={filterNeedsReview}
              aria-label={
                filterNeedsReview
                  ? 'Show all monthly transactions'
                  : `Filter ${unsureCount} transactions needing review inline`
              }
              onClick={() => {
                setFilterNeedsReview((prev) => !prev);
                setEditingTxId(null);
                setIsGridExpandedAll(false);
              }}
              className={clsx(
                'inline-flex items-center gap-1 px-2.5 py-1 md:px-2 md:py-0.5 rounded-full text-xs md:text-[11px] font-semibold tabular-nums border transition-colors shrink-0 cursor-pointer',
                filterNeedsReview
                  ? 'bg-[var(--pf-ochre)] text-[#16181A] border-[var(--pf-ochre)]'
                  : 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border-[var(--pf-ochre)]/30 hover:border-[var(--pf-ochre)]/60'
              )}
              title={filterNeedsReview ? 'Show all expenses' : `Review ${unsureCount} uncertain expenses inline`}
            >
              <span className="hidden @card-wide:inline">Review</span>
              <span>{unsureCount}</span>
            </button>
          )}

          <button
            type="button"
            aria-label="Open full expense analysis and rules"
            onClick={() => {
              setBulkTaggingInitialMode('table');
              setIsBulkTaggingOpen(true);
            }}
            className="group pf-interactive-row pf-pressable text-xs text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] flex items-center justify-center gap-1 min-h-[28px] min-w-[28px] sm:min-h-0 sm:min-w-0 px-1 sm:px-0 rounded-lg shrink-0 cursor-pointer"
            title="Open full expense analysis & bulk tagging"
          >
            <span className="hidden @card-wide:inline">Analysis</span>
            <span className="pf-nudge-diag">
              <ExternalLink className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
            </span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={effectiveMonthIdx <= 0}
              aria-label="Previous month"
              className="pf-pressable p-1 min-h-[30px] min-w-[30px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={effectiveMonthIdx >= monthsList.length - 1}
              aria-label="Next month"
              className="pf-pressable p-1 min-h-[30px] min-w-[30px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden flex flex-col justify-between min-w-0">
        {activeTransactions.length === 0 ? (
          filterNeedsReview ? (
            <AnimatedReviewedState
              title="All transactions reviewed"
              subtitle="Nothing left to categorize for this month."
              compact={isH1}
              className="my-auto"
            />
          ) : (
            <div className={clsx('pf-content-fade text-center text-xs text-[var(--pf-ink-muted)] my-auto', isH1 ? 'py-1' : 'py-6')}>
              No transactions found for this month.
            </div>
          )
        ) : (
          <>
            <div
              key={`${currentMonthStr}_${monthSlideSeq}`}
              ref={listScrollRef}
              data-allow-vertical-scroll={!isH1 ? 'true' : undefined}
              className={clsx(
                'divide-y divide-[var(--pf-border)] min-w-0',
                monthSlideSeq > 0 && (monthSlideDir > 0 ? 'pf-slide-next' : monthSlideDir < 0 ? 'pf-slide-prev' : ''),
                isH1
                  ? 'overflow-hidden'
                  : clsx(
                      'flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain card-scroll-container pf-scroll-fade-y pr-1',
                      isH2
                        ? 'max-h-[240px] md:max-h-none'
                        : isH3
                          ? 'max-h-[340px] md:max-h-none'
                          : 'max-h-[460px] md:max-h-none'
                    )
              )}
            >
              {visibleTransactions.map((tx: any, idx: number) => {
                const txId = String(tx.id || idx);
                const isPositive = Number(tx.amount) > 0;
                const cat = normalizeCategory(tx.category);
                const needsRev = isRowNeedsReview(tx);
                const displayCat: AppCategory = needsRev ? 'Needs Review' : cat;
                const catStyle = getCategoryStyle(displayCat);
                const taxInfo = isTaxDeductibleCategory(cat);
                const isEditing = editingTxId === txId;
                const isFlashing = justTaggedTxId === txId;
                const isUpdating = updatingTxId === txId;
                const merchantName = cleanTransactionName(tx.description || tx.name);

                return (
                  <div
                    key={txId}
                    onClick={(e) => {
                      const rowEl = e.currentTarget;
                      activeEditingRowRef.current = rowEl;
                      setIsGridExpandedAll(false);
                      setEditingTxId((curr) => {
                        const next = curr === txId ? null : txId;
                        if (next) revealRowInScroll(rowEl);
                        return next;
                      });
                    }}
                    className={clsx(
                      'px-1.5 rounded-lg transition-colors cursor-pointer group min-w-0',
                      isH1 ? 'py-1' : isH2 ? 'py-2 md:py-1' : 'py-2.5 md:py-1.5',
                      isEditing
                        ? 'bg-[var(--pf-surface-alt)]/70'
                        : 'hover:bg-[var(--pf-active-bg)]/55',
                      isFlashing && 'pf-row-just-tagged'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="font-medium text-[15px] md:text-sm text-[var(--pf-ink)] truncate block leading-snug md:leading-tight">
                          {merchantName}
                        </span>
                        {!isH1 && taxInfo.isTaxDeductible && !needsRev && (
                          <span className="hidden @card-std:inline px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] border border-[var(--pf-border)] shrink-0">
                            {taxInfo.schedule}
                          </span>
                        )}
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

                    {!isEditing && (
                      <div className="flex items-center justify-between md:justify-start gap-2 md:gap-1.5 mt-1 md:mt-0.5 min-w-0 overflow-hidden">
                        <span className="text-xs md:text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate min-w-0">
                          {tx.date}
                          {tx.accountName ? ` · ${tx.accountName}` : ''}
                        </span>
                        <button
                          type="button"
                          aria-expanded={false}
                          aria-label={`Change category for ${merchantName}, currently ${displayCat}`}
                          title="Click to re-tag inline"
                          onClick={(e) => {
                            e.stopPropagation();
                            const rowEl = e.currentTarget.closest('[data-allow-vertical-scroll="true"] > div') as HTMLElement | null;
                            activeEditingRowRef.current = rowEl;
                            setIsGridExpandedAll(false);
                            setEditingTxId(txId);
                            revealRowInScroll(rowEl);
                          }}
                          className={clsx(
                            'inline-flex items-center gap-1.5 md:gap-1 min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium md:min-h-0 md:px-1.5 md:py-0.5 md:rounded md:text-[10px] border shrink-0 whitespace-nowrap transition-all cursor-pointer hover:border-[var(--pf-border-strong)] hover:brightness-110 active:scale-[0.97]',
                            catStyle.bg,
                            catStyle.text,
                            catStyle.border
                          )}
                        >
                          <span
                            className="w-2 h-2 md:w-1.5 md:h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: catStyle.dot }}
                          />
                          <span>{getShortCategoryLabel(displayCat)}</span>
                        </button>
                      </div>
                    )}
                    <CollapsibleTray
                      isOpen={isEditing}
                      onOpenComplete={() => revealRowInScroll(activeEditingRowRef.current)}
                    >
                      <InlineCategoryPillRail
                        tx={tx}
                        currentCategory={displayCat}
                        compact={isH1 || isH2}
                        disabled={isUpdating}
                        onShowAllChange={setIsGridExpandedAll}
                        onSelect={(selectedCategory) => {
                          setIsGridExpandedAll(false);
                          handleInlineCategorySelect(tx, selectedCategory);
                        }}
                        onCancel={() => {
                          setIsGridExpandedAll(false);
                          setEditingTxId(null);
                        }}
                      />
                    </CollapsibleTray>
                  </div>
                );
              })}
            </div>

            {!isH1 && (
              <div className="mt-1 pt-1 border-t border-[var(--pf-border)] w-full flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 tabular-nums min-w-0">
                <span className="truncate min-w-0">
                  {activeTransactions.length}{' '}
                  {filterNeedsReview
                    ? 'to review'
                    : activeTransactions.length === 1
                      ? 'expense'
                      : 'expenses'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBulkTaggingInitialMode('table');
                    setIsBulkTaggingOpen(true);
                  }}
                  className="group pf-interactive-row text-[var(--pf-pos-ink)] hover:opacity-85 font-medium inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition-opacity"
                >
                  <span>View All</span>
                  <span className="pf-nudge-diag">
                    <ExternalLink className="w-3 h-3" />
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {isBulkTaggingOpen && (
        <React.Suspense fallback={null}>
          <MonthlyExpenseTaggingModal
            isOpen={isBulkTaggingOpen}
            onClose={() => setIsBulkTaggingOpen(false)}
            transactions={props.transactions || []}
            accounts={props.accounts || []}
            classifications={props.classifications || {}}
            initialMonth={currentMonthStr}
            initialMode={bulkTaggingInitialMode}
            fetchTransactions={props.fetchTransactions}
            fetchAccounts={props.fetchAccounts}
            transactionSplits={props.transactionSplits}
            onTransactionSplitsChange={props.onTransactionSplitsChange}
          />
        </React.Suspense>
      )}
    </div>
  );
};
