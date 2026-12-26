import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  X,
  SlidersHorizontal,
  ChevronDown,
  RotateCcw,
  Tag,
  Split,
  Plus,
  Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { useScrollEdgeMask } from '../../hooks/useScrollEdgeMask';
import { SegmentedPillControl, GraphToggleChip } from '../SegmentedPillControl';
import { CollapsibleTray } from '../MotionPrimitives';
import {
  InlineCategoryPillRail,
  getShortCategoryLabel,
  getSmartQuickCategories,
} from '../cards/InlineCategoryPillRail';
import { BACKDROP_ENTER, EXIT_FAST, SPRING_SHEET } from '../../lib/motionConfig';
import {
  APP_CATEGORIES,
  AppCategory,
  TransactionSplitRecord,
  normalizeCategory,
  getAutoTagMetadata,
  isUnsureTransaction,
  isTaxDeductibleCategory,
  getCategoryStyle,
  cleanTransactionName,
  isTransferTransaction,
  isEligibleSpendTransaction,
  identifyInternalTransfersAndDuplicates,
  deduplicateAndSanitizeTransactions,
  resolveTransactionCategory,
  saveLocalCategoryOverride,
  saveBulkLocalCategoryOverrides,
  getLocalYearMonth,
} from '../../lib/transactionUtils';

const SPLIT_CATEGORY_OPTIONS: AppCategory[] = APP_CATEGORIES.filter(
  (c) => c !== 'Needs Review'
);

interface SplitDraftRow {
  key: string;
  category: AppCategory;
  amount: string;
  note: string;
}

interface TransactionSplitEditorProps {
  tx: any;
  savedSplits: TransactionSplitRecord[];
  onSaved: (txId: string, nextSplits: TransactionSplitRecord[] | null) => void;
  onCancel: () => void;
}

const TransactionSplitEditor: React.FC<TransactionSplitEditorProps> = ({
  tx,
  savedSplits,
  onSaved,
  onCancel,
}) => {
  const txId = String(tx?.id ?? tx?.transaction_id ?? '');
  const totalAbs = Math.round(Math.abs(Number(tx?.amount) || 0) * 100) / 100;
  const txCategory = normalizeCategory(tx?.category);
  const fallbackSecondCategory: AppCategory =
    txCategory === 'Groceries' ? 'Shopping' : 'Groceries';

  const makeInitialRows = useCallback(
    (source: TransactionSplitRecord[]): SplitDraftRow[] => {
      if (source.length >= 2) {
        return source.map((s, i) => ({
          key: `row_${i}_${s.id || 'saved'}`,
          category: normalizeCategory(s.category),
          amount: Number.isFinite(Number(s.amount)) ? Math.abs(Number(s.amount)).toFixed(2) : '',
          note: s.note ?? '',
        }));
      }
      const firstCents = Math.floor((totalAbs * 100) / 2);
      const secondCents = Math.round(totalAbs * 100) - firstCents;
      return [
        {
          key: 'row_init_0',
          category: txCategory === 'Needs Review' ? 'Other' : txCategory,
          amount: (firstCents / 100).toFixed(2),
          note: '',
        },
        {
          key: 'row_init_1',
          category: fallbackSecondCategory,
          amount: (secondCents / 100).toFixed(2),
          note: '',
        },
      ];
    },
    [totalAbs, txCategory, fallbackSecondCategory]
  );

  const [rows, setRows] = useState<SplitDraftRow[]>(() => makeInitialRows(savedSplits));
  const [isLoadingRemote, setIsLoadingRemote] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rowSeqRef = useRef(rows.length + 1);

  // Hydrate latest splits from server when opening if caller didn't supply them yet
  useEffect(() => {
    if (!txId || savedSplits.length > 0) return;
    const controller = new AbortController();
    setIsLoadingRemote(true);
    fetch(`/api/transactions/${encodeURIComponent(txId)}/splits`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        const list = Array.isArray(data?.splits) ? data.splits : [];
        if (list.length >= 2) {
          setRows(makeInitialRows(list));
          onSaved(txId, list);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingRemote(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txId]);

  const parsedAmounts = rows.map((r) => {
    const trimmed = r.amount.trim();
    if (trimmed === '' || trimmed === '.') return NaN;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : NaN;
  });
  const allocated = parsedAmounts.reduce(
    (sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0),
    0
  );
  const allocatedRounded = Math.round(allocated * 100) / 100;
  const remaining = Math.round((totalAbs - allocatedRounded) * 100) / 100;
  const allRowsValid =
    rows.length >= 2 &&
    parsedAmounts.every((n) => Number.isFinite(n) && n > 0);
  const isBalanced = Math.abs(remaining) <= 0.01;
  const canSave = allRowsValid && isBalanced && !isSaving && !isDeleting;

  const handleEvenSplit = () => {
    setError(null);
    const totalCents = Math.round(totalAbs * 100);
    const baseCents = Math.floor(totalCents / rows.length);
    let rem = totalCents - baseCents * rows.length;
    setRows((prev) =>
      prev.map((row) => {
        const extra = rem > 0 ? 1 : 0;
        if (rem > 0) rem -= 1;
        return { ...row, amount: ((baseCents + extra) / 100).toFixed(2) };
      })
    );
  };

  const handleFillRemaining = () => {
    setError(null);
    setRows((prev) => {
      if (prev.length < 2) return prev;
      const priorSum = prev
        .slice(0, -1)
        .reduce((s, r) => s + Math.max(0, Number(r.amount) || 0), 0);
      const nextLast = Math.max(0, Math.round((totalAbs - priorSum) * 100) / 100);
      return prev.map((r, i) =>
        i === prev.length - 1 ? { ...r, amount: nextLast.toFixed(2) } : r
      );
    });
  };

  const handleAddRow = () => {
    setError(null);
    const nextKey = `row_new_${rowSeqRef.current++}`;
    const suggestedAmt = remaining > 0.01 ? remaining.toFixed(2) : '';
    setRows((prev) => [
      ...prev,
      { key: nextKey, category: 'Other', amount: suggestedAmt, note: '' },
    ]);
  };

  const handleRemoveRow = (key: string) => {
    setError(null);
    setRows((prev) => (prev.length <= 2 ? prev : prev.filter((r) => r.key !== key)));
  };

  const handleSave = async () => {
    if (!canSave) return;
    setIsSaving(true);
    setError(null);
    try {
      const payload = {
        splits: rows.map((r) => ({
          category: r.category,
          amount: Math.round(Number(r.amount) * 100) / 100,
          note: r.note.trim() ? r.note.trim() : undefined,
        })),
      };
      const res = await fetch(`/api/transactions/${encodeURIComponent(txId)}/splits`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || `Could not save splits (HTTP ${res.status}).`);
        return;
      }
      const nextSplits: TransactionSplitRecord[] = Array.isArray(data?.splits)
        ? data.splits
        : payload.splits;
      onSaved(txId, nextSplits);
      onCancel();
    } catch {
      setError('Network error saving splits.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAll = async () => {
    if (isDeleting || isSaving) return;
    setIsDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/transactions/${encodeURIComponent(txId)}/splits`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error || `Could not remove splits (HTTP ${res.status}).`);
        return;
      }
      onSaved(txId, null);
      onCancel();
    } catch {
      setError('Network error removing splits.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="mt-2.5 pt-2.5 border-t border-[var(--pf-border)] space-y-2.5 text-xs"
      role="region"
      aria-label={`Split editor for ${tx?.description || tx?.name || 'transaction'}`}
    >
      {/* Header & Quick Helpers */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--pf-ink)]">
          <Split className="w-3.5 h-3.5 text-[var(--pf-accent-ink)] shrink-0" />
          <span>Split Transaction</span>
          {isLoadingRemote && (
            <span className="text-[10.5px] font-normal text-[var(--pf-ink-muted)]">Loading…</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleEvenSplit}
            className="px-2 py-0.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[11px] font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer"
          >
            Even split
          </button>
          <button
            type="button"
            onClick={handleFillRemaining}
            className="px-2 py-0.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[11px] font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer"
          >
            Fill remaining
          </button>
          <button
            type="button"
            onClick={handleAddRow}
            className="px-2 py-0.5 rounded-full border border-[var(--pf-accent)]/35 bg-[var(--pf-accent-bg)] text-[11px] font-medium text-[var(--pf-accent-ink)] hover:opacity-90 inline-flex items-center gap-0.5 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add row</span>
          </button>
        </div>
      </div>

      {/* Split Rows (zero-overflow responsive stack on 390px mobile) */}
      <div className="space-y-1.5">
        {rows.map((row, idx) => {
          const invalidAmt =
            row.amount.trim() !== '' &&
            (!Number.isFinite(parsedAmounts[idx]) || parsedAmounts[idx] <= 0);
          return (
            <div
              key={row.key}
              className="grid grid-cols-12 gap-1.5 items-center min-w-0"
            >
              <select
                aria-label={`Split row ${idx + 1} category`}
                value={row.category}
                onChange={(e) => {
                  const nextCat = normalizeCategory(e.target.value);
                  setRows((prev) =>
                    prev.map((r) => (r.key === row.key ? { ...r, category: nextCat } : r))
                  );
                }}
                className="col-span-6 sm:col-span-4 min-w-0 px-2 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
              >
                {SPLIT_CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {getShortCategoryLabel(cat)}
                  </option>
                ))}
              </select>

              <div className="col-span-4 sm:col-span-3 relative min-w-0">
                <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[var(--pf-ink-muted)] text-[11px]">
                  $
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Split row ${idx + 1} amount`}
                  value={row.amount}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                    setError(null);
                    setRows((prev) =>
                      prev.map((r) => (r.key === row.key ? { ...r, amount: cleaned } : r))
                    );
                  }}
                  placeholder="0.00"
                  className={clsx(
                    'w-full pl-4 pr-2 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border text-xs tabular-nums text-[var(--pf-ink)] text-right focus:outline-none',
                    invalidAmt
                      ? 'border-[var(--pf-neg)]'
                      : 'border-[var(--pf-border-strong)] focus:border-[var(--pf-accent)]'
                  )}
                />
              </div>

              <input
                type="text"
                aria-label={`Split row ${idx + 1} note`}
                value={row.note}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r) => (r.key === row.key ? { ...r, note: e.target.value } : r))
                  )
                }
                placeholder="Note (optional)"
                maxLength={240}
                className="col-span-10 sm:col-span-4 min-w-0 px-2 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
              />

              <button
                type="button"
                onClick={() => handleRemoveRow(row.key)}
                disabled={rows.length <= 2}
                aria-label={`Remove split row ${idx + 1}`}
                className="col-span-2 sm:col-span-1 h-7 rounded-[var(--pf-radius-btn)] inline-flex items-center justify-center text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] hover:bg-[var(--pf-neg-bg)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title={rows.length <= 2 ? 'Minimum 2 split rows required' : 'Remove row'}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Live Reconciliation Bar */}
      <div className="px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border)] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] tabular-nums">
        <span className="text-[var(--pf-ink-sec)]">
          Total <strong className="text-[var(--pf-ink)]">${totalAbs.toFixed(2)}</strong>
        </span>
        <span className="text-[var(--pf-ink-sec)]">
          Allocated <strong className="text-[var(--pf-ink)]">${allocatedRounded.toFixed(2)}</strong>
        </span>
        <span
          className={clsx(
            'font-semibold',
            isBalanced ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'
          )}
        >
          Remaining {remaining < 0 ? '-' : ''}${Math.abs(remaining).toFixed(2)}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-[11px] text-[var(--pf-neg-ink)]"
        >
          {error}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div>
          {savedSplits.length > 0 && (
            <button
              type="button"
              onClick={handleDeleteAll}
              disabled={isDeleting || isSaving}
              className="px-2.5 py-1 rounded-full border border-[var(--pf-neg)]/35 bg-[var(--pf-neg-bg)] text-[11px] font-medium text-[var(--pf-neg-ink)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {isDeleting ? 'Removing…' : 'Remove Splits'}
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-2.5 py-1 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-[11px] font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="pf-pressable px-3 py-1 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-[11px] font-semibold hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSaving ? 'Saving…' : 'Save Splits'}
          </button>
        </div>
      </div>
    </div>
  );
};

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
  initialMode?: 'table' | 'rapid';
  fetchTransactions?: () => Promise<void>;
  fetchAccounts?: () => Promise<void>;
  transactionSplits?: Record<string, TransactionSplitRecord[]>;
  onTransactionSplitsChange?: (txId: string, splits: TransactionSplitRecord[] | null) => void;
}

interface MerchantGroup {
  key: string;
  merchant: string;
  items: any[];
  netAmount: number;
  category: AppCategory;
  isMixedCategory: boolean;
  needsReviewCount: number;
  dateLabel: string;
  accountLabel: string;
  latestDate: string;
}

interface UndoSnapshot {
  label: string;
  entries: { id: string; prevCategory: AppCategory }[];
}

function getTxId(tx: any): string {
  return String(tx?.id ?? tx?.transaction_id ?? '');
}

function formatShortDate(dateStr?: string): string {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateRange(dates: string[]): string {
  const valid = dates.filter(Boolean).sort();
  if (valid.length === 0) return '';
  const first = formatShortDate(valid[0]);
  const last = formatShortDate(valid[valid.length - 1]);
  return first === last ? last : `${first} – ${last}`;
}

function formatMonthName(ym: string): string {
  if (!ym) return '';
  const [year, month] = ym.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatMonthShort(ym: string): string {
  if (!ym) return '';
  const [year, month] = ym.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'short' });
}

function formatCurrencyAbs(val: number): string {
  return Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatSignedAmount(val: number): string {
  const rounded = Math.round((Number(val) || 0) * 100) / 100;
  if (rounded === 0) return '$0.00';
  const absStr = formatCurrencyAbs(rounded);
  return rounded > 0 ? `+$${absStr}` : `-$${absStr}`;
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
  transactionSplits,
  onTransactionSplitsChange,
}) => {
  // --- Core Rules & Data Sync State ---
  const [learnedRules, setLearnedRules] = useState<LearnedCategoryRule[]>([]);
  const [isApplyingRules, setIsApplyingRules] = useState(false);
  const [showRulesTray, setShowRulesTray] = useState(false);

  // Optimistic local overrides keyed by transaction ID
  const [optimisticOverrides, setOptimisticOverrides] = useState<Record<string, AppCategory>>({});
  const [updatingTargetKey, setUpdatingTargetKey] = useState<string | null>(null);

  // Multi-category transaction splits map (mirrors server/App prop when supplied)
  const [localSplitsMap, setLocalSplitsMap] = useState<Record<string, TransactionSplitRecord[]>>(
    () => (transactionSplits ? { ...transactionSplits } : {})
  );
  const [splittingTxId, setSplittingTxId] = useState<string | null>(null);

  useEffect(() => {
    if (transactionSplits) {
      setLocalSplitsMap({ ...transactionSplits });
    }
  }, [transactionSplits]);

  const handleSplitsSaved = useCallback(
    (txId: string, nextSplits: TransactionSplitRecord[] | null) => {
      setLocalSplitsMap((prev) => {
        const next = { ...prev };
        if (nextSplits && nextSplits.length > 0) {
          next[txId] = nextSplits;
        } else {
          delete next[txId];
        }
        return next;
      });
      onTransactionSplitsChange?.(txId, nextSplits);
      setStatusBanner({
        message:
          nextSplits && nextSplits.length > 0
            ? `Saved ${nextSplits.length}-way split.`
            : 'Removed transaction splits.',
        canUndo: false,
      });
    },
    [onTransactionSplitsChange]
  );

  // Month navigation
  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialMonth || getLocalYearMonth()
  );

  // View & Filtering
  const [listMode, setListMode] = useState<'grouped' | 'flat'>('grouped');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<Set<string>>(() => new Set());
  const [editingTargetKey, setEditingTargetKey] = useState<string | null>(null);

  // Pinned Needs Review triage card state
  const [reviewIndex, setReviewIndex] = useState(0);
  const [showReviewAllCats, setShowReviewAllCats] = useState(false);

  // Inline toast & undo state
  const [lastUndo, setLastUndo] = useState<UndoSnapshot | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    message: string;
    canUndo?: boolean;
  } | null>(null);

  // Viewport awareness for mobile bottom sheet vs desktop right slide-over drawer
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Layered Escape dismissal: close open sub-pickers/trays before closing drawer
  const handleEscapeDismiss = useCallback(() => {
    if (splittingTxId) {
      setSplittingTxId(null);
    } else if (editingTargetKey) {
      setEditingTargetKey(null);
    } else if (showReviewAllCats) {
      setShowReviewAllCats(false);
    } else if (showRulesTray) {
      setShowRulesTray(false);
    } else {
      onClose();
    }
  }, [splittingTxId, editingTargetKey, showReviewAllCats, showRulesTray, onClose]);

  const modalRef = useModalBehavior(isOpen, handleEscapeDismiss);
  const asideRef = useRef<HTMLElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);

  // Only prune optimistic entries once server transactions reflect the new category (avoids wiping in-flight tags)
  useEffect(() => {
    if (!transactions || transactions.length === 0) return;
    setOptimisticOverrides((prev) => {
      const keys = Object.keys(prev);
      if (keys.length === 0) return prev;
      const txById = new Map<string, any>();
      transactions.forEach((tx) => {
        if (tx?.id) txById.set(String(tx.id), tx);
      });
      let changed = false;
      const next: Record<string, AppCategory> = {};
      for (const id of keys) {
        const serverTx = txById.get(id);
        if (serverTx && normalizeCategory(serverTx.category) === prev[id]) {
          changed = true;
        } else {
          next[id] = prev[id];
        }
      }
      return changed ? next : prev;
    });
  }, [transactions]);

  const loadLearnedRules = useCallback(async () => {
    const sanitizeRules = (raw: unknown): LearnedCategoryRule[] =>
      Array.isArray(raw)
        ? raw.filter(
            (r): r is LearnedCategoryRule =>
              Boolean(r && typeof r === 'object' && typeof (r as any).keyword === 'string')
          )
        : [];
    try {
      let localRules: LearnedCategoryRule[] = [];
      let localOverrides: Record<string, string> = {};
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          localRules = sanitizeRules(
            JSON.parse(localStorage.getItem('finance_learned_category_rules') || '[]')
          );
        } catch {}
        try {
          const parsedOverrides = JSON.parse(
            localStorage.getItem('finance_transaction_category_overrides') || '{}'
          );
          if (parsedOverrides && typeof parsedOverrides === 'object' && !Array.isArray(parsedOverrides)) {
            localOverrides = parsedOverrides;
          }
        } catch {}
      }

      const syncRes = await fetch('/api/categories/rules/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules: localRules, overrides: localOverrides }),
      });

      if (syncRes.ok) {
        const data = await syncRes.json().catch(() => ({}));
        if (data.rules) {
          const clean = sanitizeRules(data.rules);
          setLearnedRules(clean);
          if (typeof window !== 'undefined' && window.localStorage) {
            localStorage.setItem('finance_learned_category_rules', JSON.stringify(clean));
          }
        }
      } else {
        const res = await fetch('/api/categories/rules');
        if (res.ok) {
          const data = sanitizeRules(await res.json().catch(() => []));
          setLearnedRules(data);
          if (typeof window !== 'undefined' && window.localStorage) {
            localStorage.setItem('finance_learned_category_rules', JSON.stringify(data));
          }
        }
      }
    } catch (e) {
      console.error('Failed to load learned rules', e);
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const local = sanitizeRules(
            JSON.parse(localStorage.getItem('finance_learned_category_rules') || '[]')
          );
          setLearnedRules(local);
        } catch {}
      }
    }
  }, []);

  // Reset transient drawer state & sync initial month when opened
  useEffect(() => {
    if (!isOpen) return;
    if (initialMonth) {
      setSelectedMonth(initialMonth);
    }
    setEditingTargetKey(null);
    setSplittingTxId(null);
    setShowReviewAllCats(false);
    setReviewIndex(0);
    setShowRulesTray(false);
    setStatusBanner(null);
    setOptimisticOverrides({});
    loadLearnedRules();

    const rafId = window.requestAnimationFrame(() => {
      asideRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, initialMonth, loadLearnedRules]);

  // Re-run saved rules on full history
  const handleReRunAlgorithm = async () => {
    if (isApplyingRules) return;
    setIsApplyingRules(true);
    try {
      const res = await fetch('/api/categories/apply-rules', { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        setStatusBanner({
          message:
            data?.message ||
            `Re-evaluated ${data?.totalTransactions ?? 0} expenses (${data?.updatedCount ?? 0} updated)`,
          canUndo: false,
        });
        if (fetchTransactions) await fetchTransactions();
        if (fetchAccounts) await fetchAccounts();
        await loadLearnedRules();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('category-rules-updated'));
        }
      } else {
        setStatusBanner({
          message: data?.error || 'Could not re-run smart categorization rules.',
          canUndo: false,
        });
      }
    } catch (e) {
      console.error('Failed to run algorithm', e);
      setStatusBanner({
        message: 'Network error while applying categorization rules.',
        canUndo: false,
      });
    } finally {
      setIsApplyingRules(false);
    }
  };

  // Step 1: Filter to eligible spend transactions (100% parity with Spend cards)
  const eligibleTransactions = useMemo(() => {
    const sanitized = deduplicateAndSanitizeTransactions(
      transactions || [],
      accounts,
      classifications
    );
    const internalTransferIds = identifyInternalTransfersAndDuplicates(
      sanitized,
      accounts,
      classifications
    );
    return sanitized.filter((tx: any) => {
      const txId = getTxId(tx);
      if (tx._isInternalTransfer || (txId && internalTransferIds.has(txId))) return false;
      return isEligibleSpendTransaction(
        tx,
        accounts,
        classifications,
        { includeRentalPropertyExpenses: true },
        sanitized
      );
    });
  }, [transactions, accounts, classifications]);

  // Chronological available months
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    eligibleTransactions.forEach((tx: any) => {
      if (tx.date) set.add(String(tx.date).slice(0, 7));
    });
    if (set.size === 0) {
      set.add(getLocalYearMonth());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [eligibleTransactions]);

  useEffect(() => {
    if (!selectedMonth && availableMonths.length > 0) {
      setSelectedMonth(availableMonths[availableMonths.length - 1]);
    }
  }, [availableMonths, selectedMonth]);

  const currentMonthIdx = availableMonths.indexOf(selectedMonth);

  const handlePrevMonth = () => {
    if (currentMonthIdx > 0) {
      setSelectedMonth(availableMonths[currentMonthIdx - 1]);
      setEditingTargetKey(null);
      setExpandedGroupKeys(new Set());
      setReviewIndex(0);
    }
  };

  const handleNextMonth = () => {
    if (currentMonthIdx >= 0 && currentMonthIdx < availableMonths.length - 1) {
      setSelectedMonth(availableMonths[currentMonthIdx + 1]);
      setEditingTargetKey(null);
      setExpandedGroupKeys(new Set());
      setReviewIndex(0);
    }
  };

  // Step 2: Deduplicate monthly transfer pairs & resolve category + optimistic overrides
  const monthlyTransactions = useMemo(() => {
    const rawTxs = eligibleTransactions.filter(
      (t: any) => t.date && String(t.date).startsWith(selectedMonth)
    );

    const toExclude = new Set<string>();
    for (let i = 0; i < rawTxs.length; i++) {
      const tx1 = rawTxs[i];
      const tx1Id = getTxId(tx1);
      if (toExclude.has(tx1Id)) continue;

      const isTx1Transfer =
        isTransferTransaction(tx1, accounts, classifications) || tx1.category === 'Transfers';
      if (!isTx1Transfer) continue;

      for (let j = i + 1; j < rawTxs.length; j++) {
        const tx2 = rawTxs[j];
        const tx2Id = getTxId(tx2);
        if (toExclude.has(tx2Id)) continue;

        const isTx2Transfer =
          isTransferTransaction(tx2, accounts, classifications) || tx2.category === 'Transfers';
        if (!isTx2Transfer) continue;

        const sameAmount =
          Math.abs(Math.abs(Number(tx1.amount)) - Math.abs(Number(tx2.amount))) < 0.005;
        const oppositeSigns = Number(tx1.amount) * Number(tx2.amount) < 0;

        if (sameAmount && oppositeSigns) {
          toExclude.add(tx1Id);
          toExclude.add(tx2Id);
          break;
        }
      }
    }

    return rawTxs
      .filter((t) => !toExclude.has(getTxId(t)))
      .map((t) => {
        const txId = getTxId(t);
        const optimisticCat = txId ? optimisticOverrides[txId] : undefined;
        const resolvedCat = optimisticCat ?? resolveTransactionCategory(t, learnedRules);
        const isResolvedOptimistically = Boolean(optimisticCat && optimisticCat !== 'Needs Review');
        const unsure =
          resolvedCat === 'Needs Review' ||
          (!isResolvedOptimistically && isUnsureTransaction(t, learnedRules, rawTxs));
        return {
          ...t,
          id: txId,
          category: resolvedCat,
          _needsReview: unsure,
        };
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [eligibleTransactions, selectedMonth, learnedRules, accounts, classifications, optimisticOverrides]);

  // Monthly telemetry
  const monthlyStats = useMemo(() => {
    let totalExpenseAmount = 0;
    let needsReviewCount = 0;

    monthlyTransactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (amt < 0) {
        totalExpenseAmount += Math.abs(amt);
      }
      if (tx._needsReview || normalizeCategory(tx.category) === 'Needs Review') {
        needsReviewCount++;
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
      taggedPct,
    };
  }, [monthlyTransactions]);

  // Needs Review queue for pinned triage card
  const needsReviewList = useMemo(
    () =>
      monthlyTransactions.filter(
        (tx) => tx._needsReview || normalizeCategory(tx.category) === 'Needs Review'
      ),
    [monthlyTransactions]
  );

  const safeReviewIndex = Math.min(reviewIndex, Math.max(0, needsReviewList.length - 1));
  const currentReviewTx = needsReviewList[safeReviewIndex] || null;

  // Search-filtered transactions for the scrollable body
  const filteredTransactions = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return monthlyTransactions;
    return monthlyTransactions.filter((t) => {
      const cleanName = cleanTransactionName(t.description || t.name || '').toLowerCase();
      return (
        cleanName.includes(q) ||
        (t.description || t.name || '').toLowerCase().includes(q) ||
        (t.accountName || '').toLowerCase().includes(q) ||
        (t.category || '').toLowerCase().includes(q) ||
        String(Math.abs(Number(t.amount))).includes(q)
      );
    });
  }, [monthlyTransactions, searchQuery]);

  // Merchant-grouped list preserving newest-first group order
  const merchantGroups = useMemo<MerchantGroup[]>(() => {
    const map = new Map<string, MerchantGroup>();
    filteredTransactions.forEach((tx) => {
      const desc = tx.description || tx.name || 'Expense';
      const merchant = cleanTransactionName(desc) || desc;
      const meta = getAutoTagMetadata(tx, learnedRules, monthlyTransactions);
      const matchedKw = meta.type === 'learned' ? meta.matchedKeyword?.trim().toLowerCase() : undefined;
      const key =
        matchedKw && matchedKw.length >= 3
          ? `rule:${matchedKw}`
          : merchant.trim().toLowerCase() || tx.id;
      const existing = map.get(key);
      const txDate = String(tx.date || '');
      if (!existing) {
        map.set(key, {
          key,
          merchant,
          items: [tx],
          netAmount: Number(tx.amount) || 0,
          category: normalizeCategory(tx.category),
          isMixedCategory: false,
          needsReviewCount: tx._needsReview ? 1 : 0,
          dateLabel: formatShortDate(txDate),
          accountLabel: tx.accountName || 'Sync Wallet',
          latestDate: txDate,
        });
      } else {
        existing.items.push(tx);
        existing.netAmount += Number(tx.amount) || 0;
        if (merchant && merchant.length < existing.merchant.length) {
          existing.merchant = merchant;
        }
        if (tx._needsReview) existing.needsReviewCount += 1;
        if (txDate > existing.latestDate) existing.latestDate = txDate;
      }
    });

    const groups = Array.from(map.values());
    groups.forEach((g) => {
      const cats = new Set(g.items.map((item) => normalizeCategory(item.category)));
      g.isMixedCategory = cats.size > 1;
      if (g.needsReviewCount > 0) {
        g.category = 'Needs Review';
      } else {
        g.category = normalizeCategory(g.items[0].category);
      }
      g.dateLabel = formatDateRange(g.items.map((item) => String(item.date || '')));
      const uniqueAccounts = Array.from(
        new Set(g.items.map((item) => item.accountName || 'Sync Wallet'))
      );
      g.accountLabel =
        uniqueAccounts.length === 1 ? uniqueAccounts[0] : `${uniqueAccounts.length} cards`;
    });

    return groups;
  }, [filteredTransactions, learnedRules, monthlyTransactions]);

  useScrollEdgeMask(listScrollRef, [
    isOpen,
    selectedMonth,
    listMode,
    searchQuery,
    expandedGroupKeys.size,
    editingTargetKey,
    filteredTransactions.length,
  ]);

  // --- Tagging & Undo Handlers ---
  const handleTagSingle = async (tx: any, newCategory: AppCategory, isUndo = false) => {
    const txId = getTxId(tx);
    if (!txId) return;

    const prevCat = normalizeCategory(tx.category);
    const cleanName = cleanTransactionName(tx.description || tx.name || 'Expense');

    if (!isUndo) {
      setLastUndo({
        label: cleanName,
        entries: [{ id: txId, prevCategory: prevCat }],
      });
    }

    setUpdatingTargetKey(`tx:${txId}`);
    setOptimisticOverrides((prev) => ({ ...prev, [txId]: newCategory }));
    saveLocalCategoryOverride(txId, newCategory);
    setEditingTargetKey(null);
    setShowReviewAllCats(false);

    try {
      const res = await fetch(`/api/transactions/${encodeURIComponent(txId)}/category`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: newCategory, isUndo }),
      });

      if (!res.ok) {
        throw new Error(`PATCH category failed with ${res.status}`);
      }

      const data = await res.json();
      const matchingCount = data.updatedMatchingCount || 1;
      if (!isUndo) {
        setStatusBanner({
          message:
            matchingCount > 1
              ? `Tagged "${cleanName}" + ${matchingCount - 1} matching → ${newCategory} · rule saved`
              : `Tagged "${cleanName}" → ${newCategory} · rule saved`,
          canUndo: true,
        });
      }

      if (fetchTransactions) await fetchTransactions();
      if (fetchAccounts) await fetchAccounts();
      await loadLearnedRules();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('category-rules-updated'));
      }
    } catch (e) {
      console.error('Failed to update category', e);
      // Roll back failed optimistic override
      setOptimisticOverrides((prev) => {
        const next = { ...prev };
        delete next[txId];
        return next;
      });
      saveLocalCategoryOverride(txId, prevCat);
      setStatusBanner({
        message: `Could not save category for "${cleanName}". Please try again.`,
        canUndo: false,
      });
    } finally {
      setUpdatingTargetKey(null);
    }
  };

  const handleTagMerchantGroup = async (group: MerchantGroup, newCategory: AppCategory) => {
    if (group.items.length === 1) {
      await handleTagSingle(group.items[0], newCategory);
      return;
    }

    const ids = group.items.map((item) => getTxId(item)).filter(Boolean);
    if (ids.length === 0) return;

    const prevEntries = group.items.map((item) => ({
      id: getTxId(item),
      prevCategory: normalizeCategory(item.category),
    }));

    setLastUndo({
      label: `${group.merchant} (${ids.length} charges)`,
      entries: prevEntries,
    });

    setUpdatingTargetKey(`group:${group.key}`);
    setOptimisticOverrides((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        next[id] = newCategory;
      });
      return next;
    });
    saveBulkLocalCategoryOverrides(ids, newCategory);
    setEditingTargetKey(null);

    try {
      const res = await fetch('/api/transactions/bulk-category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids,
          category: newCategory,
          applyToAllMatchingMerchants: true,
        }),
      });

      if (!res.ok) {
        throw new Error(`Bulk category failed with ${res.status}`);
      }

      setStatusBanner({
        message: `Tagged ${group.merchant} (${ids.length} charges) → ${newCategory} · rule saved`,
        canUndo: true,
      });

      if (fetchTransactions) await fetchTransactions();
      if (fetchAccounts) await fetchAccounts();
      await loadLearnedRules();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('category-rules-updated'));
      }
    } catch (e) {
      console.error('Failed to bulk tag merchant group', e);
      setOptimisticOverrides((prev) => {
        const next = { ...prev };
        prevEntries.forEach((entry) => {
          delete next[entry.id];
          saveLocalCategoryOverride(entry.id, entry.prevCategory);
        });
        return next;
      });
      setStatusBanner({
        message: `Could not update ${group.merchant}. Please try again.`,
        canUndo: false,
      });
    } finally {
      setUpdatingTargetKey(null);
    }
  };

  const handleUndo = async () => {
    if (!lastUndo || lastUndo.entries.length === 0) return;
    const snapshot = lastUndo;
    setLastUndo(null);

    const prevLocalSnapshot: Record<string, AppCategory | undefined> = {};
    snapshot.entries.forEach((entry) => {
      prevLocalSnapshot[entry.id] = optimisticOverrides[entry.id];
    });

    setOptimisticOverrides((prev) => {
      const next = { ...prev };
      snapshot.entries.forEach((e) => {
        next[e.id] = e.prevCategory;
        saveLocalCategoryOverride(e.id, e.prevCategory);
      });
      return next;
    });

    try {
      const responses = await Promise.all(
        snapshot.entries.map((entry) =>
          fetch(`/api/transactions/${encodeURIComponent(entry.id)}/category`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ category: entry.prevCategory, isUndo: true }),
          })
        )
      );
      if (responses.some((r) => !r.ok)) {
        throw new Error('One or more undo updates failed');
      }
      setStatusBanner({
        message: `Reverted "${snapshot.label}"`,
        canUndo: false,
      });
      if (fetchTransactions) await fetchTransactions();
      if (fetchAccounts) await fetchAccounts();
      await loadLearnedRules();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('category-rules-updated'));
      }
    } catch (e) {
      console.error('Undo failed', e);
      // Roll back optimistic state & restore Undo snapshot so user can retry
      setOptimisticOverrides((prev) => {
        const next = { ...prev };
        snapshot.entries.forEach((entry) => {
          const prior = prevLocalSnapshot[entry.id];
          if (prior) {
            next[entry.id] = prior;
            saveLocalCategoryOverride(entry.id, prior);
          } else {
            delete next[entry.id];
          }
        });
        return next;
      });
      setLastUndo(snapshot);
      setStatusBanner({
        message: `Could not revert "${snapshot.label}".`,
        canUndo: true,
      });
    }
  };

  const toggleGroupExpand = (key: string) => {
    setExpandedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Export CSV for this month via Blob (preserves # and special characters safely)
  const handleExportCSV = () => {
    if (filteredTransactions.length === 0) return;
    const headers = [
      'Date',
      'Merchant / Description',
      'Category',
      'Amount',
      'Account',
      'Tax Deductibility Schedule',
      'Auto-Tag Info',
    ];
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

    const csvText = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `monthly_expenses_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (typeof document === 'undefined') return null;

  const renderCategoryPill = (
    category: AppCategory,
    options: {
      isEditing: boolean;
      isUpdating: boolean;
      isMixed?: boolean;
      onClick: () => void;
      ariaLabel: string;
    }
  ) => {
    const style = getCategoryStyle(category);
    const isNeedsReview = category === 'Needs Review';
    return (
      <button
        type="button"
        onClick={options.onClick}
        disabled={options.isUpdating}
        aria-expanded={options.isEditing}
        aria-label={options.ariaLabel}
        className={clsx(
          'pf-pressable h-7 px-2.5 rounded-full border inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60',
          options.isEditing
            ? 'bg-[var(--pf-accent-bg)] border-[var(--pf-accent)] text-[var(--pf-accent-ink)]'
            : isNeedsReview
              ? 'bg-[var(--pf-ochre-bg)] border-[var(--pf-ochre)]/40 text-[var(--pf-ochre-ink)] hover:border-[var(--pf-ochre)]/70'
              : 'bg-[var(--pf-surface)] border-[var(--pf-border)] text-[var(--pf-ink)] hover:border-[var(--pf-border-strong)] hover:bg-[var(--pf-surface-alt)]'
        )}
      >
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: style.dot }}
        />
        <span>{getShortCategoryLabel(category)}</span>
        {options.isMixed && (
          <span className="text-[11px] text-[var(--pf-ink-muted)] font-normal">· Mixed</span>
        )}
      </button>
    );
  };

  const renderSplitButton = (tx: any, label: string) => {
    const txId = getTxId(tx);
    if (!txId || Math.abs(Number(tx?.amount) || 0) < 0.02) return null;
    const savedCount = localSplitsMap[txId]?.length || 0;
    const isOpenSplit = splittingTxId === txId;
    return (
      <button
        type="button"
        onClick={() => {
          setEditingTargetKey(null);
          setSplittingTxId((cur) => (cur === txId ? null : txId));
        }}
        aria-expanded={isOpenSplit}
        aria-label={`Split ${label}${savedCount > 0 ? ` (${savedCount} saved splits)` : ''}`}
        className={clsx(
          'pf-pressable h-7 px-2 rounded-full border inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors shrink-0',
          isOpenSplit
            ? 'bg-[var(--pf-accent-bg)] border-[var(--pf-accent)] text-[var(--pf-accent-ink)]'
            : savedCount > 0
              ? 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)]'
              : 'bg-[var(--pf-surface)] border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:border-[var(--pf-border-strong)]'
        )}
        title={savedCount > 0 ? `Edit ${savedCount}-way split` : 'Split across categories'}
      >
        <Split className="w-3 h-3 shrink-0" />
        <span>{savedCount > 0 ? `Split (${savedCount})` : 'Split'}</span>
      </button>
    );
  };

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
          role="dialog"
          aria-modal="true"
          aria-label="Monthly Expense Tagging Center"
          className="fixed inset-0 z-[95] bg-black/55 backdrop-blur-xs flex items-end md:items-stretch justify-end select-text"
        >
          <motion.aside
            ref={asideRef}
            tabIndex={-1}
            initial={
              isMobileViewport
                ? { y: '100%', opacity: 0.92 }
                : { x: '100%', opacity: 0.92 }
            }
            animate={{ x: 0, y: 0, opacity: 1, transition: SPRING_SHEET }}
            exit={
              isMobileViewport
                ? { y: '100%', opacity: 0.92, transition: EXIT_FAST }
                : { x: '100%', opacity: 0.92, transition: EXIT_FAST }
            }
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full md:max-w-[540px] h-[92vh] md:h-full rounded-t-[var(--pf-radius-card)] md:rounded-none md:rounded-l-[var(--pf-radius-card)] border-t md:border-t-0 md:border-l border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-[var(--pf-ink)] flex flex-col overflow-hidden shadow-2xl outline-none"
          >
            {/* Mobile Drag Handle */}
            <div className="md:hidden w-10 h-1 rounded-full bg-[var(--pf-ink-muted)]/35 mx-auto mt-3 shrink-0" />

            {/* --- Header --- */}
            <header className="px-4 sm:px-5 pt-3.5 pb-3 border-b border-[var(--pf-border)] shrink-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                {/* Inline Month Switcher Pill */}
                <div className="inline-flex items-center rounded-full bg-[var(--pf-control-track)] border border-[var(--pf-border)] p-0.5 shrink-0 min-w-0">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    disabled={currentMonthIdx <= 0}
                    className="w-7 h-7 sm:w-6 sm:h-6 rounded-full inline-flex items-center justify-center text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                    title="Previous Month"
                    aria-label="Previous Month"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <select
                    value={selectedMonth}
                    aria-label="Select month"
                    onChange={(e) => {
                      setSelectedMonth(e.target.value);
                      setEditingTargetKey(null);
                      setExpandedGroupKeys(new Set());
                      setReviewIndex(0);
                    }}
                    className="bg-transparent rounded-full text-sm font-semibold text-[var(--pf-ink)] px-2 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--pf-accent)]/60 cursor-pointer appearance-none text-center"
                  >
                    {availableMonths.map((ym) => (
                      <option
                        key={ym}
                        value={ym}
                        className="bg-[var(--pf-surface)] text-[var(--pf-ink)]"
                      >
                        {formatMonthName(ym)}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleNextMonth}
                    disabled={
                      currentMonthIdx < 0 || currentMonthIdx >= availableMonths.length - 1
                    }
                    className="w-7 h-7 sm:w-6 sm:h-6 rounded-full inline-flex items-center justify-center text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                    title="Next Month"
                    aria-label="Next Month"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Top-Right Compact Actions */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <GraphToggleChip
                    pressed={showRulesTray}
                    onClick={() => setShowRulesTray((v) => !v)}
                    tone="neutral"
                    icon={<SlidersHorizontal className="w-3 h-3" />}
                    title="View saved merchant auto-tagging rules"
                    ariaLabel="Toggle saved merchant rules"
                    ariaExpanded={showRulesTray}
                  >
                    <span className="tabular-nums">
                      <span className="hidden min-[420px]:inline">Rules · </span>
                      <span>{learnedRules.length}</span>
                    </span>
                  </GraphToggleChip>

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    disabled={filteredTransactions.length === 0}
                    className="pf-pressable w-8 h-8 sm:w-7 sm:h-7 rounded-full border border-[var(--pf-border)] bg-[var(--pf-control-track)] hover:bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] disabled:opacity-35 inline-flex items-center justify-center transition-colors cursor-pointer"
                    title="Export filtered expenses as CSV"
                    aria-label="Export filtered transactions as CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="pf-pressable w-8 h-8 sm:w-7 sm:h-7 rounded-full border border-[var(--pf-border)] bg-[var(--pf-control-track)] hover:bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center transition-colors cursor-pointer"
                    title="Close Tagging Center"
                    aria-label="Close Tagging Center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs tabular-nums min-w-0">
                <p className="text-[var(--pf-ink-muted)] truncate min-w-0">
                  ${formatCurrencyAbs(monthlyStats.totalExpenseAmount)} across{' '}
                  {monthlyStats.totalCount} {monthlyStats.totalCount === 1 ? 'charge' : 'charges'} ·{' '}
                  {learnedRules.length} {learnedRules.length === 1 ? 'rule' : 'rules'}
                </p>
                <span
                  className={clsx(
                    'font-semibold shrink-0 whitespace-nowrap',
                    monthlyStats.needsReviewCount === 0 || monthlyStats.taggedPct >= 95
                      ? 'text-[var(--pf-pos-ink)]'
                      : 'text-[var(--pf-ochre-ink)]'
                  )}
                >
                  {monthlyStats.taggedPct}% tagged
                </span>
              </div>
            </header>

            {/* --- Collapsible Saved Rules Tray --- */}
            <CollapsibleTray
              isOpen={showRulesTray}
              className="border-b border-[var(--pf-border)] bg-[var(--pf-canvas)]/70 shrink-0"
            >
              <div className="px-4 sm:px-5 py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-[var(--pf-ink)]">
                    Saved Merchant Rules ({learnedRules.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleReRunAlgorithm}
                    disabled={isApplyingRules}
                    className="pf-pressable h-7 px-2.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:bg-[var(--pf-surface-alt)] text-xs font-medium text-[var(--pf-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={clsx('w-3 h-3 text-[var(--pf-ink-sec)]', isApplyingRules && 'animate-spin')}
                    />
                    <span>{isApplyingRules ? 'Re-applying…' : 'Re-run rules'}</span>
                  </button>
                </div>

                <p className="text-xs text-[var(--pf-ink-muted)] leading-relaxed">
                  Tagging any expense saves a merchant rule for matching past and future imports.
                </p>

                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                  {learnedRules.length === 0 ? (
                    <span className="text-xs text-[var(--pf-ink-muted)] italic">
                      No custom rules saved yet. Tag any expense below to create one.
                    </span>
                  ) : (
                    learnedRules.map((rule) => {
                      const style = getCategoryStyle(rule.category);
                      return (
                        <div
                          key={rule.id || rule.keyword}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-xs"
                          title={`Pattern "${rule.keyword}" → ${rule.category}`}
                        >
                          <span className="font-semibold text-[var(--pf-ink)] truncate max-w-[140px]">
                            “{rule.keyword}”
                          </span>
                          <span className="text-[var(--pf-ink-muted)]">→</span>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: style.dot }}
                          />
                          <span className="text-[var(--pf-ink-sec)]">
                            {getShortCategoryLabel(rule.category)}
                          </span>
                          {rule.matchCount !== undefined && rule.matchCount > 0 && (
                            <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                              ({rule.matchCount})
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </CollapsibleTray>

            {/* --- Pinned Needs Review Action Card --- */}
            {monthlyTransactions.length > 0 && (
              <div className="mx-4 sm:mx-5 mt-3 shrink-0">
                {currentReviewTx ? (
                  <div className="rounded-[var(--pf-radius-menu)] bg-[var(--pf-surface-alt)] border border-[var(--pf-ochre)]/35 p-3.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pf-ochre-ink)] whitespace-nowrap shrink-0">
                        <span className="w-2 h-2 rounded-full bg-[var(--pf-ochre)] shrink-0" />
                        <span className="tabular-nums">
                          Needs Review · {needsReviewList.length} left
                        </span>
                      </span>

                      <div className="flex items-center gap-2 text-[var(--pf-ink-muted)] tabular-nums min-w-0">
                        <span className="truncate">
                          {formatShortDate(currentReviewTx.date)} ·{' '}
                          {currentReviewTx.accountName || 'Sync Wallet'}
                        </span>
                        {needsReviewList.length > 1 && (
                          <div className="inline-flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setReviewIndex((i) =>
                                  i <= 0 ? needsReviewList.length - 1 : i - 1
                                )
                              }
                              aria-label="Previous review item"
                              className="w-5 h-5 rounded-full hover:bg-[var(--pf-surface)] inline-flex items-center justify-center cursor-pointer"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <span className="text-[11px] font-medium">
                              {safeReviewIndex + 1}/{needsReviewList.length}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setReviewIndex((i) =>
                                  i >= needsReviewList.length - 1 ? 0 : i + 1
                                )
                              }
                              aria-label="Next review item"
                              className="w-5 h-5 rounded-full hover:bg-[var(--pf-surface)] inline-flex items-center justify-center cursor-pointer"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--pf-ink)] truncate">
                          {cleanTransactionName(
                            currentReviewTx.description || currentReviewTx.name || 'Expense'
                          )}
                        </div>
                        {currentReviewTx.description &&
                          cleanTransactionName(currentReviewTx.description).toLowerCase() !==
                            String(currentReviewTx.description).trim().toLowerCase() && (
                            <div className="text-xs text-[var(--pf-ink-muted)] truncate mt-0.5">
                              {currentReviewTx.description}
                            </div>
                          )}
                      </div>

                      <div
                        className={clsx(
                          'text-[15px] font-bold tabular-nums shrink-0 whitespace-nowrap',
                          Number(currentReviewTx.amount) > 0
                            ? 'text-[var(--pf-pos-ink)]'
                            : 'text-[var(--pf-ink)]'
                        )}
                      >
                        {formatSignedAmount(Number(currentReviewTx.amount) || 0)}
                      </div>
                    </div>

                    {/* Top 4 One-Tap Category Suggestions + More Toggle */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {getSmartQuickCategories(currentReviewTx, 'Needs Review', 4).map((cat) => {
                        const style = getCategoryStyle(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            disabled={updatingTargetKey === `tx:${currentReviewTx.id}`}
                            onClick={() => handleTagSingle(currentReviewTx, cat)}
                            className="pf-pressable h-7 px-2.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] hover:bg-[var(--pf-active-bg)] text-xs font-medium text-[var(--pf-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: style.dot }}
                            />
                            <span>{getShortCategoryLabel(cat)}</span>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => setShowReviewAllCats((v) => !v)}
                        aria-expanded={showReviewAllCats}
                        className="pf-pressable h-7 px-2.5 rounded-full border border-[var(--pf-border)] text-xs font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>{showReviewAllCats ? 'Less' : 'More'}</span>
                      </button>
                    </div>

                    <CollapsibleTray isOpen={showReviewAllCats}>
                      <div className="mt-2.5 pt-2.5 border-t border-[var(--pf-border)]">
                        <InlineCategoryPillRail
                          tx={currentReviewTx}
                          currentCategory={normalizeCategory(currentReviewTx.category)}
                          onSelect={(cat) => handleTagSingle(currentReviewTx, cat)}
                          onCancel={() => setShowReviewAllCats(false)}
                          compact
                          disabled={updatingTargetKey === `tx:${currentReviewTx.id}`}
                        />
                      </div>
                    </CollapsibleTray>
                  </div>
                ) : (
                  <div className="rounded-[var(--pf-radius-menu)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--pf-pos-ink)] min-w-0">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="truncate tabular-nums">
                        All {monthlyStats.totalCount} {formatMonthShort(selectedMonth)} expenses
                        categorized (100%)
                      </span>
                    </div>
                    {lastUndo && !statusBanner?.canUndo && (
                      <button
                        type="button"
                        onClick={handleUndo}
                        className="pf-pressable h-7 px-2.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-xs font-semibold text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Undo</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* --- Quiet Inline Status / Undo Strip --- */}
            <CollapsibleTray isOpen={Boolean(statusBanner)} className="mx-4 sm:mx-5 mt-2 shrink-0">
              {statusBanner && (
                <div className="rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--pf-ink-sec)] truncate">{statusBanner.message}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {statusBanner.canUndo && lastUndo && (
                      <button
                        type="button"
                        onClick={handleUndo}
                        className="pf-pressable h-6 px-2 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-xs font-semibold text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Undo</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setStatusBanner(null)}
                      aria-label="Dismiss notification"
                      className="p-0.5 rounded-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </CollapsibleTray>

            {/* --- Mode Switcher & Search Strip --- */}
            <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <SegmentedPillControl
                options={[
                  { id: 'grouped', label: 'By Merchant' },
                  { id: 'flat', label: 'All Charges' },
                ]}
                value={listMode}
                onChange={(mode) => {
                  setListMode(mode);
                  setEditingTargetKey(null);
                }}
                tone="neutral"
                ariaLabel="Expense list grouping mode"
              />

              <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[160px] sm:max-w-[225px]">
                <Search className="w-3.5 h-3.5 text-[var(--pf-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Filter expenses"
                  placeholder="Filter merchant, tag, or card…"
                  className="w-full h-8 sm:h-7 pl-8 pr-7 rounded-full bg-[var(--pf-canvas)] border border-[var(--pf-border)] focus:border-[var(--pf-accent)] text-xs text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* --- Scrollable Merchant / Charges Body --- */}
            <div
              ref={listScrollRef}
              data-allow-vertical-scroll="true"
              className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 pb-5 space-y-2 card-scroll-container pf-scroll-fade-y"
            >
              {filteredTransactions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
                  <div className="w-11 h-11 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-ink-muted)] mb-3">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-semibold text-[var(--pf-ink)]">
                    No matching expenses
                  </div>
                  <p className="text-xs text-[var(--pf-ink-muted)] max-w-xs mt-1">
                    {searchQuery
                      ? `Nothing in ${formatMonthName(selectedMonth)} matched “${searchQuery}”.`
                      : `No eligible expenses recorded for ${formatMonthName(selectedMonth)}.`}
                  </p>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="mt-3 h-8 px-3.5 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)] text-xs font-medium text-[var(--pf-ink)] hover:bg-[var(--pf-active-bg)] transition-colors cursor-pointer"
                    >
                      Clear filter
                    </button>
                  )}
                </div>
              ) : listMode === 'grouped' ? (
                merchantGroups.map((group) => {
                  const isExpanded = expandedGroupKeys.has(group.key);
                  const groupEditKey = `group:${group.key}`;
                  const isEditingGroup = editingTargetKey === groupEditKey;
                  const isUpdatingGroup = updatingTargetKey === groupEditKey;
                  const singleTx = group.items.length === 1 ? group.items[0] : null;
                  const isUpdatingSingle = singleTx
                    ? updatingTargetKey === `tx:${singleTx.id}`
                    : false;

                  return (
                    <div
                      key={group.key}
                      className="rounded-[var(--pf-radius-menu)] border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)]/55 px-3.5 py-2.5 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[13.5px] font-semibold text-[var(--pf-ink)] truncate">
                              {group.merchant}
                            </span>
                            {group.items.length > 1 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[11px] font-medium tabular-nums text-[var(--pf-ink-sec)] shrink-0">
                                {group.items.length}×
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--pf-ink-muted)] tabular-nums truncate mt-0.5">
                            {group.dateLabel} · {group.accountLabel}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
                          {singleTx && renderSplitButton(singleTx, group.merchant)}
                          {renderCategoryPill(group.category, {
                            isEditing: isEditingGroup,
                            isUpdating: isUpdatingGroup || isUpdatingSingle,
                            isMixed: group.isMixedCategory,
                            ariaLabel: `Tag ${group.merchant}`,
                            onClick: () => {
                              setSplittingTxId(null);
                              setEditingTargetKey((cur) =>
                                cur === groupEditKey ? null : groupEditKey
                              );
                            },
                          })}

                          <div className="flex items-center gap-1.5">
                            <span
                              className={clsx(
                                'text-[13.5px] font-semibold tabular-nums min-w-[70px] text-right whitespace-nowrap',
                                group.netAmount > 0
                                  ? 'text-[var(--pf-pos-ink)]'
                                  : 'text-[var(--pf-ink)]'
                              )}
                            >
                              {formatSignedAmount(group.netAmount)}
                            </span>

                            {group.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => toggleGroupExpand(group.key)}
                                aria-expanded={isExpanded}
                                aria-label={
                                  isExpanded
                                    ? `Collapse ${group.merchant} charges`
                                    : `Expand ${group.merchant} charges`
                                }
                                className="pf-pressable w-7 h-7 rounded-full border border-[var(--pf-border)] bg-[var(--pf-surface)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                              >
                                <ChevronDown
                                  className={clsx(
                                    'w-3.5 h-3.5 transition-transform duration-150',
                                    !isExpanded && '-rotate-90'
                                  )}
                                />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Inline Group Quick-Tag Rail */}
                      <CollapsibleTray isOpen={isEditingGroup}>
                        <div className="mt-2.5 pt-2.5 border-t border-[var(--pf-border)]">
                          {group.items.length > 1 && (
                            <div className="text-[11px] font-medium text-[var(--pf-ink-muted)] mb-1">
                              Applies to all {group.items.length} charges &amp; saves rule
                            </div>
                          )}
                          <InlineCategoryPillRail
                            tx={group.items[0]}
                            currentCategory={group.category}
                            onSelect={(cat) => handleTagMerchantGroup(group, cat)}
                            onCancel={() => setEditingTargetKey(null)}
                            compact
                            disabled={isUpdatingGroup || isUpdatingSingle}
                          />
                        </div>
                      </CollapsibleTray>

                      {/* Inline Multi-Category Split Editor for Single-Charge Group */}
                      {singleTx && (
                        <CollapsibleTray isOpen={splittingTxId === getTxId(singleTx)}>
                          <TransactionSplitEditor
                            tx={singleTx}
                            savedSplits={localSplitsMap[getTxId(singleTx)] || []}
                            onSaved={handleSplitsSaved}
                            onCancel={() => setSplittingTxId(null)}
                          />
                        </CollapsibleTray>
                      )}

                      {/* Expanded Individual Charges Inside Merchant Group */}
                      <CollapsibleTray isOpen={isExpanded && group.items.length > 1}>
                        <div className="mt-2.5 pt-2 border-t border-[var(--pf-border)] space-y-1.5">
                          {group.items.map((item) => {
                            const itemId = getTxId(item);
                            const itemCat = normalizeCategory(item.category);
                            const itemEditKey = `tx:${item.id}`;
                            const isEditingItem = editingTargetKey === itemEditKey;
                            const isUpdatingItem = updatingTargetKey === itemEditKey;

                            return (
                              <div key={item.id} className="py-1">
                                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 text-xs">
                                  <div className="min-w-0 flex-1 flex items-center gap-1.5">
                                    <span className="text-[var(--pf-ink-sec)] tabular-nums shrink-0">
                                      {formatShortDate(item.date)}
                                    </span>
                                    <span className="text-[var(--pf-ink-muted)] shrink-0">·</span>
                                    <span
                                      className="text-[var(--pf-ink-muted)] truncate"
                                      title={item.description || item.name}
                                    >
                                      {item.description || item.name || item.accountName}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {renderSplitButton(item, item.description || group.merchant)}
                                    {group.isMixedCategory &&
                                      renderCategoryPill(itemCat, {
                                        isEditing: isEditingItem,
                                        isUpdating: isUpdatingItem,
                                        ariaLabel: `Tag ${item.description || group.merchant}`,
                                        onClick: () => {
                                          setSplittingTxId(null);
                                          setEditingTargetKey((cur) =>
                                            cur === itemEditKey ? null : itemEditKey
                                          );
                                        },
                                      })}
                                    {!group.isMixedCategory && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSplittingTxId(null);
                                          setEditingTargetKey((cur) =>
                                            cur === itemEditKey ? null : itemEditKey
                                          );
                                        }}
                                        className="text-[11px] font-medium text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer px-1.5 py-0.5 rounded-full hover:bg-[var(--pf-surface)] transition-colors"
                                      >
                                        {isEditingItem ? 'Close' : 'Edit'}
                                      </button>
                                    )}
                                    <span
                                      className={clsx(
                                        'font-semibold tabular-nums min-w-[64px] text-right whitespace-nowrap',
                                        Number(item.amount) > 0
                                          ? 'text-[var(--pf-pos-ink)]'
                                          : 'text-[var(--pf-ink)]'
                                      )}
                                    >
                                      {formatSignedAmount(Number(item.amount) || 0)}
                                    </span>
                                  </div>
                                </div>

                                <CollapsibleTray isOpen={isEditingItem}>
                                  <div className="mt-2 pt-2 border-t border-[var(--pf-border)]">
                                    <InlineCategoryPillRail
                                      tx={item}
                                      currentCategory={itemCat}
                                      onSelect={(cat) => handleTagSingle(item, cat)}
                                      onCancel={() => setEditingTargetKey(null)}
                                      compact
                                      disabled={isUpdatingItem}
                                    />
                                  </div>
                                </CollapsibleTray>

                                <CollapsibleTray isOpen={splittingTxId === itemId}>
                                  <TransactionSplitEditor
                                    tx={item}
                                    savedSplits={localSplitsMap[itemId] || []}
                                    onSaved={handleSplitsSaved}
                                    onCancel={() => setSplittingTxId(null)}
                                  />
                                </CollapsibleTray>
                              </div>
                            );
                          })}
                        </div>
                      </CollapsibleTray>
                    </div>
                  );
                })
              ) : (
                filteredTransactions.map((tx) => {
                  const txId = getTxId(tx);
                  const txCat = normalizeCategory(tx.category);
                  const txEditKey = `tx:${tx.id}`;
                  const isEditingTx = editingTargetKey === txEditKey;
                  const isUpdatingTx = updatingTargetKey === txEditKey;
                  const desc = tx.description || tx.name || 'Expense';
                  const cleanName = cleanTransactionName(desc) || desc;
                  const showRaw = cleanName.toLowerCase() !== String(desc).trim().toLowerCase();

                  return (
                    <div
                      key={tx.id}
                      className={clsx(
                        'rounded-[var(--pf-radius-menu)] border px-3.5 py-2.5 transition-colors',
                        tx._needsReview || txCat === 'Needs Review'
                          ? 'bg-[var(--pf-ochre-bg)]/50 border-[var(--pf-ochre)]/35'
                          : 'bg-[var(--pf-surface-alt)]/55 border-[var(--pf-border)] hover:border-[var(--pf-border-strong)]'
                      )}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-semibold text-[var(--pf-ink)] truncate">
                            {cleanName}
                          </div>
                          <div className="text-xs text-[var(--pf-ink-muted)] tabular-nums truncate mt-0.5">
                            {formatShortDate(tx.date)} · {tx.accountName || 'Sync Wallet'}
                            {showRaw ? ` · ${desc}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
                          {renderSplitButton(tx, cleanName)}
                          {renderCategoryPill(txCat, {
                            isEditing: isEditingTx,
                            isUpdating: isUpdatingTx,
                            ariaLabel: `Tag ${cleanName}`,
                            onClick: () => {
                              setSplittingTxId(null);
                              setEditingTargetKey((cur) =>
                                cur === txEditKey ? null : txEditKey
                              );
                            },
                          })}

                          <span
                            className={clsx(
                              'text-[13.5px] font-semibold tabular-nums min-w-[70px] text-right whitespace-nowrap',
                              Number(tx.amount) > 0
                                ? 'text-[var(--pf-pos-ink)]'
                                : 'text-[var(--pf-ink)]'
                            )}
                          >
                            {formatSignedAmount(Number(tx.amount) || 0)}
                          </span>
                        </div>
                      </div>

                      <CollapsibleTray isOpen={isEditingTx}>
                        <div className="mt-2.5 pt-2.5 border-t border-[var(--pf-border)]">
                          <InlineCategoryPillRail
                            tx={tx}
                            currentCategory={txCat}
                            onSelect={(cat) => handleTagSingle(tx, cat)}
                            onCancel={() => setEditingTargetKey(null)}
                            compact
                            disabled={isUpdatingTx}
                          />
                        </div>
                      </CollapsibleTray>

                      <CollapsibleTray isOpen={splittingTxId === txId}>
                        <TransactionSplitEditor
                          tx={tx}
                          savedSplits={localSplitsMap[txId] || []}
                          onSaved={handleSplitsSaved}
                          onCancel={() => setSplittingTxId(null)}
                        />
                      </CollapsibleTray>
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
