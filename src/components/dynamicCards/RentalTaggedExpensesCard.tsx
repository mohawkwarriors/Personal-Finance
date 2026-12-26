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
  getCardHeaderTitleClass,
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
import { SegmentedPillControl } from '../SegmentedPillControl';
import { CardIconBadge } from '../cards/CardPrimitives';
import {
  InlineCategoryPillRail,
  getShortCategoryLabel,
} from '../cards/InlineCategoryPillRail';
import type { LearnedCategoryRule } from '../modals/MonthlyExpenseTaggingModal';
import { useScrollEdgeMask } from '../../hooks/useScrollEdgeMask';
import { CollapsibleTray } from '../MotionPrimitives';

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
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const activeEditingRowRef = useRef<HTMLElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const [scope, setScope] = useState<'all' | 'month'>('all');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);
  const [monthSlideDir, setMonthSlideDir] = useState<-1 | 0 | 1>(0);
  const [monthSlideSeq, setMonthSlideSeq] = useState<number>(0);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [, setIsGridExpandedAll] = useState(false);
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
    if (monthSlideDir === 0) return;
    const t = window.setTimeout(() => setMonthSlideDir(0), 230);
    return () => window.clearTimeout(t);
  }, [monthSlideDir, monthSlideSeq]);

  useScrollEdgeMask(listScrollRef, [scope, selectedMonthIdx, monthSlideSeq, transactions.length, rulesTick, isH1]);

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

    let hadPrevOverride = false;
    let prevOverrideVal: string | undefined;
    const rollbackLocalOverride = () => {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const overrides = JSON.parse(localStorage.getItem('finance_transaction_category_overrides') || '{}');
          if (hadPrevOverride && prevOverrideVal !== undefined) {
            overrides[txId] = prevOverrideVal;
          } else {
            delete overrides[txId];
          }
          localStorage.setItem('finance_transaction_category_overrides', JSON.stringify(overrides));
        } catch {}
        window.dispatchEvent(new CustomEvent('category-rules-updated'));
      }
    };

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const overrides = JSON.parse(localStorage.getItem('finance_transaction_category_overrides') || '{}');
        if (Object.prototype.hasOwnProperty.call(overrides, txId)) {
          hadPrevOverride = true;
          prevOverrideVal = overrides[txId];
        }
        overrides[txId] = newCategory;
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
        rollbackLocalOverride();
        setOptimisticMovedOut((prev) => {
          const next = { ...prev };
          delete next[txId];
          return next;
        });
        setFeedback(null);
      }
    } catch (err) {
      console.error('Failed to re-tag rental expense:', err);
      rollbackLocalOverride();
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
            <CardIconBadge height={height}>
              <Building2 className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>
              Rental Property Expenses
            </h2>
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

  const visibleTransactions = scopedTransactions;

  const revealRowInScroll = (rowEl: HTMLElement | null) => {
    if (!rowEl) return;
    window.requestAnimationFrame(() => {
      rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  };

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
          <CardIconBadge height={height}>
            <Building2 className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(height)}>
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
          <SegmentedPillControl
            options={[
              { id: 'all' as const, label: 'All' },
              {
                id: 'month' as const,
                label: scope === 'month' && currentMonthStr ? formatMonthLabel(currentMonthStr) : 'Month',
                disabled: monthsList.length === 0,
              },
            ]}
            value={scope}
            onChange={(nextScope) => {
              setScope(nextScope);
              setEditingTxId(null);
              if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
            }}
            tone="emerald"
            ariaLabel="Rental expense scope"
          />

          {scope === 'month' && monthsList.length > 1 && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Previous rental expense month"
                disabled={effectiveMonthIdx <= 0}
                onClick={() => {
                  setEditingTxId(null);
                  setMonthSlideDir(-1);
                  setMonthSlideSeq((s) => s + 1);
                  setSelectedMonthIdx(Math.max(0, effectiveMonthIdx - 1));
                  if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
                }}
                className="pf-pressable p-1 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next rental expense month"
                disabled={effectiveMonthIdx >= monthsList.length - 1}
                onClick={() => {
                  setEditingTxId(null);
                  setMonthSlideDir(1);
                  setMonthSlideSeq((s) => s + 1);
                  setSelectedMonthIdx(Math.min(monthsList.length - 1, effectiveMonthIdx + 1));
                  if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
                }}
                className="pf-pressable p-1 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Band 2: Scrollable Tagged Rental Property Transactions (zero pagination arrows) */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col justify-between min-w-0">
        {scopedTransactions.length === 0 ? (
          <div className="pf-content-fade my-auto py-4 px-2 text-center space-y-2">
            <p className="text-xs text-[var(--pf-ink-muted)] leading-relaxed">
              Tag any transaction as <span className="font-semibold text-[var(--pf-ink)]">Rental Prop.</span> in Spending to move it here automatically.
            </p>
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab('spending')}
                className="group pf-interactive-row pf-pressable inline-flex items-center gap-1 px-3 py-1.5 rounded-[var(--pf-radius-btn)] text-xs font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] cursor-pointer"
              >
                <span>Tag from Spending</span>
                <span className="pf-nudge-diag">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              key={`${scope}_${currentMonthStr}_${monthSlideSeq}`}
              ref={listScrollRef}
              data-allow-vertical-scroll="true"
              className={clsx(
                'divide-y divide-[var(--pf-border)] min-w-0 flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain card-scroll-container pf-scroll-fade-y pr-1',
                monthSlideSeq > 0 && scope === 'month' && (monthSlideDir > 0 ? 'pf-slide-next' : monthSlideDir < 0 ? 'pf-slide-prev' : ''),
                isMobile
                  ? isH2
                    ? 'max-h-[240px]'
                    : isH3
                      ? 'max-h-[340px]'
                      : 'max-h-[460px]'
                  : 'max-h-none'
              )}
            >
              {visibleTransactions.map((tx: any, idx: number) => {
                const txId = String(tx.id || idx);
                const isPositive = Number(tx.amount) > 0;
                const isEditing = editingTxId === txId;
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
                      'px-1.5 rounded-[var(--pf-radius-btn)] transition-colors cursor-pointer group min-w-0',
                      isH2 ? 'py-1.5 @card-std:py-1' : 'py-2 @card-std:py-1.5',
                      isEditing
                        ? 'bg-[var(--pf-surface-alt)]/70'
                        : 'hover:bg-[var(--pf-active-bg)]/55'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="font-medium text-sm text-[var(--pf-ink)] truncate block leading-snug @card-std:leading-tight">
                          {merchantName}
                        </span>
                        <span className="hidden @card-std:inline px-1.5 py-0.5 rounded-[var(--pf-radius-sm)] text-[10px] font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] border border-[var(--pf-border)] shrink-0">
                          Schedule E
                        </span>
                      </div>

                      <span
                        className={clsx(
                          'tabular-nums font-semibold text-sm shrink-0 whitespace-nowrap',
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
                      <div className="flex items-center justify-between @card-std:justify-start gap-2 @card-std:gap-1.5 mt-1 @card-std:mt-0.5 min-w-0 overflow-hidden">
                        <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate min-w-0">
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
                            const rowEl = e.currentTarget.closest('[data-allow-vertical-scroll="true"] > div') as HTMLElement | null;
                            activeEditingRowRef.current = rowEl;
                            setIsGridExpandedAll(false);
                            setEditingTxId(txId);
                            revealRowInScroll(rowEl);
                          }}
                          className={clsx(
                            'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--pf-radius-sm)] text-[10.5px] font-medium border shrink-0 whitespace-nowrap transition-all cursor-pointer hover:border-[var(--pf-border-strong)] hover:brightness-110 active:scale-[0.97]',
                            rentalBadgeStyle.bg,
                            rentalBadgeStyle.text,
                            rentalBadgeStyle.border
                          )}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: rentalBadgeStyle.dot }}
                          />
                          <span>{getShortCategoryLabel('Rental Property Expenses')}</span>
                        </button>
                      </div>
                    )}
                    <CollapsibleTray
                      isOpen={isEditing}
                      onOpenComplete={() => revealRowInScroll(activeEditingRowRef.current)}
                    >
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
                    </CollapsibleTray>
                  </div>
                );
              })}
            </div>

            {/* Band 4: Footer (zero pagination arrows) */}
            <div className="mt-1 pt-1 border-t border-[var(--pf-border)] w-full flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 tabular-nums min-w-0">
              <span className="truncate min-w-0">
                {scopedTransactions.length}{' '}
                {scopedTransactions.length === 1 ? 'rental expense' : 'rental expenses'} · Tap any row to re-tag
              </span>
              {setActiveTab && (
                <button
                  type="button"
                  onClick={() => setActiveTab('spending')}
                  className="group pf-interactive-row text-[var(--pf-pos-ink)] hover:opacity-85 font-medium inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer transition-opacity"
                >
                  <span>Spending</span>
                  <span className="pf-nudge-diag">
                    <ArrowUpRight className="w-3 h-3" />
                  </span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
