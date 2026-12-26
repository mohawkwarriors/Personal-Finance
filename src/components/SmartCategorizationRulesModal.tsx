import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, X, Plus, Trash2, RefreshCw, CheckCircle2,
  AlertCircle, Tag, Zap
} from 'lucide-react';
import clsx from 'clsx';

export interface SmartRule {
  id: string;
  keyword: string;
  category: string;
  learnedAt: number;
  matchCount?: number;
}

interface SmartCategorizationRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRulesUpdated?: () => void;
}

import { APP_CATEGORIES, getCategoryEmoji } from '../lib/transactionUtils';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useScrollEdgeMask } from '../hooks/useScrollEdgeMask';
import { SPRING_MODAL, BACKDROP_ENTER, EXIT_FAST } from '../lib/motionConfig';

export const STANDARD_CATEGORIES = APP_CATEGORIES;

export const SmartCategorizationRulesModal: React.FC<SmartCategorizationRulesModalProps> = ({
  isOpen,
  onClose,
  onRulesUpdated,
}) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const rulesListRef = useRef<HTMLDivElement | null>(null);
  const [rules, setRules] = useState<SmartRule[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isSavingRule, setIsSavingRule] = useState(false);
  const [deletingKeyword, setDeletingKeyword] = useState<string | null>(null);
  const [newKeyword, setNewKeyword] = useState('');
  const [newCategory, setNewCategory] = useState('Groceries');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ message: string; isError?: boolean } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearchTerm('');
      setFeedback(null);
      return;
    }
    const controller = new AbortController();
    void fetchRules(controller.signal);
    return () => controller.abort();
  }, [isOpen]);

  const fetchRules = async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/categories/rules?includeCounts=true', { signal });
      if (res.ok) {
        const data = await res.json().catch(() => []);
        setRules(Array.isArray(data) ? data.filter((r) => Boolean(r && typeof r === 'object' && typeof r.keyword === 'string')) : []);
      } else {
        setFeedback({ message: 'Failed to load learned rules from server.', isError: true });
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error('Failed to fetch categorization rules', e);
      setFeedback({ message: 'Failed to load learned rules from server.', isError: true });
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newKeyword.trim();
    if (!trimmed || isSavingRule) return;

    setIsSavingRule(true);
    try {
      const res = await fetch('/api/categories/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: trimmed, category: newCategory }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setFeedback({ message: data.message || `Rule saved for "${trimmed}".`, isError: false });
        setNewKeyword('');
        await fetchRules();
        if (onRulesUpdated) onRulesUpdated();
      } else {
        setFeedback({ message: data?.error || 'Failed to add rule', isError: true });
      }
    } catch (e) {
      console.error('Failed to add rule', e);
      setFeedback({ message: 'Failed to save categorization rule.', isError: true });
    } finally {
      setIsSavingRule(false);
    }
  };

  const handleDeleteRule = async (keyword: string) => {
    if (deletingKeyword !== null) return;
    setDeletingKeyword(keyword);
    try {
      const res = await fetch(`/api/categories/rules/${encodeURIComponent(keyword)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setFeedback({ message: `Rule for "${keyword}" removed.`, isError: false });
        await fetchRules();
        if (onRulesUpdated) onRulesUpdated();
      } else {
        setFeedback({ message: `Failed to remove rule for "${keyword}".`, isError: true });
      }
    } catch (e) {
      console.error('Failed to delete rule', e);
      setFeedback({ message: `Failed to remove rule for "${keyword}".`, isError: true });
    } finally {
      setDeletingKeyword(null);
    }
  };

  const handleApplyRulesAll = async () => {
    if (isApplying) return;
    setIsApplying(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/categories/apply-rules', { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setFeedback({ message: data.message || 'Smart categorization rules applied.', isError: false });
        await fetchRules();
        if (onRulesUpdated) onRulesUpdated();
      } else {
        setFeedback({ message: data?.error || 'Failed to apply rules to transactions.', isError: true });
      }
    } catch (e) {
      console.error('Failed to re-evaluate categorization rules', e);
      setFeedback({ message: 'Failed to apply rules to transactions.', isError: true });
    } finally {
      setIsApplying(false);
    }
  };

  const filteredRules = isOpen
    ? rules.filter(
        (r) =>
          r.keyword.toLowerCase().includes(searchTerm.toLowerCase()) ||
          r.category.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : [];

  useScrollEdgeMask(rulesListRef, [isOpen, filteredRules.length, isLoading]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={modalRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: BACKDROP_ENTER }}
          exit={{ opacity: 0, transition: EXIT_FAST }}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[95] flex items-center justify-center p-3 sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Smart Categorization and Learning Engine"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_MODAL }}
            exit={{ opacity: 0, scale: 0.96, y: 6, transition: EXIT_FAST }}
            onMouseDown={(e) => e.stopPropagation()}
            className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-[96vw] max-w-4xl p-5 sm:p-7 shadow-2xl relative text-[var(--pf-ink)] flex flex-col max-h-[90vh]"
          >
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 sm:top-5 sm:right-5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-[var(--pf-radius-btn)] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="flex items-center gap-3.5 mb-5 pb-4 border-b border-[var(--pf-border)] pr-12 shrink-0">
            <div className="w-10 h-10 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/25 flex items-center justify-center text-[var(--pf-accent-ink)] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-semibold tracking-tight flex items-center gap-2.5 flex-wrap text-[var(--pf-ink)]">
                <span>Smart Categorization &amp; Learning Engine</span>
                <span className="text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/30 uppercase">
                  {rules.length} Learned Rules
                </span>
              </h2>
              <p className="text-xs text-[var(--pf-ink-sec)] mt-0.5">
                The engine automatically learns whenever you edit a transaction&apos;s category. Future and existing bank/credit card transactions matching merchant keywords auto-categorize instantly.
              </p>
            </div>
          </div>

          {/* Add Rule Form & Global Re-categorize Action */}
          <div className="bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] rounded-[var(--pf-radius-sm)] p-4 mb-4 shrink-0 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className="text-xs font-semibold text-[var(--pf-ink)] flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[var(--pf-accent-ink)]" />
                <span>Teach Custom Merchant Rule</span>
              </span>
              <button
                type="button"
                onClick={handleApplyRulesAll}
                disabled={isApplying}
                className="pf-pressable px-3.5 py-1.5 min-h-[44px] sm:min-h-0 bg-[var(--pf-accent)] hover:opacity-90 text-[var(--pf-on-accent)] rounded-[var(--pf-radius-btn)] text-xs font-semibold transition-opacity flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={clsx('w-3.5 h-3.5', isApplying && 'animate-spin')} />
                <span>{isApplying ? 'Recategorizing...' : 'Run Smart Auto-Categorize All'}</span>
              </button>
            </div>

            <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-1">
              <div className="sm:col-span-6">
                <label htmlFor="smart-rule-keyword-input" className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                  Merchant / Transaction Keyword
                </label>
                <input
                  id="smart-rule-keyword-input"
                  type="text"
                  aria-label="Merchant or transaction keyword"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  placeholder='e.g., "Trader Joe", "DoorDash", "Target", "Chevron"'
                  className="w-full px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-btn)] text-xs text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="smart-rule-category-select" className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                  Assign Category
                </label>
                <select
                  id="smart-rule-category-select"
                  aria-label="Assign category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-btn)] text-xs text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
                >
                  {STANDARD_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {getCategoryEmoji(cat)} {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={!newKeyword.trim() || isSavingRule}
                  className="pf-pressable w-full py-1.5 min-h-[44px] sm:min-h-0 bg-[var(--pf-pos)] hover:opacity-90 text-[var(--pf-on-pos)] text-xs font-semibold rounded-[var(--pf-radius-btn)] transition-opacity flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isSavingRule ? 'Saving…' : 'Learn Rule'}</span>
                </button>
              </div>
            </form>
          </div>

          {feedback && (
            <motion.div
              role={feedback.isError ? 'alert' : 'status'}
              initial={{ opacity: 0, y: -2 }}
              animate={{ opacity: 1, y: 0 }}
              className={clsx(
                'p-3 rounded-[var(--pf-radius-sm)] border text-xs flex items-center justify-between gap-2 mb-4 shrink-0',
                feedback.isError
                  ? 'bg-[var(--pf-neg-bg)] border-[var(--pf-neg)]/35 text-[var(--pf-neg-ink)]'
                  : 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)]'
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                {feedback.isError ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss notification"
                className="p-1 text-current opacity-75 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}

          {/* Rules Search Filter */}
          <div className="mb-3 shrink-0">
            <input
              type="text"
              aria-label="Search learned rules"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search learned rules by keyword or category..."
              className="w-full px-3.5 py-2 bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-btn)] text-xs text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
            />
          </div>

          {/* Rules List */}
          <div ref={rulesListRef} className="overflow-y-auto flex-1 space-y-2 pr-1 min-h-[220px] card-scroll-container pf-scroll-fade-y">
            {isLoading ? (
              <div className="p-8 text-center text-[var(--pf-ink-muted)] text-xs">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--pf-accent-ink)]" />
                <span>Loading categorization rules...</span>
              </div>
            ) : filteredRules.length === 0 ? (
              <div className="pf-content-fade p-8 text-center bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] rounded-[var(--pf-radius-sm)] text-[var(--pf-ink-muted)] text-xs my-auto">
                <Tag className="w-6 h-6 mx-auto mb-2 text-[var(--pf-ink-muted)]" />
                <p className="font-medium text-[var(--pf-ink)]">No learned rules found</p>
                <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                  Change any transaction category in your dashboard or add a custom rule above to get started.
                </p>
              </div>
            ) : (
              filteredRules.map((rule) => (
                <div
                  key={rule.id || rule.keyword}
                  className="p-3 bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] rounded-[var(--pf-radius-sm)] flex items-center justify-between gap-3 text-xs transition-colors"
                >
                  <div className="flex items-center gap-2.5 flex-wrap min-w-0 pr-2">
                    <div className="px-2.5 py-1 bg-[var(--pf-surface)] border border-[var(--pf-border)] rounded-[6px] font-mono font-semibold text-[var(--pf-accent-ink)] text-xs truncate max-w-[220px]">
                      &ldquo;{rule.keyword}&rdquo;
                    </div>
                    <span className="text-[var(--pf-ink-muted)]" aria-hidden="true">→</span>
                    <span className="px-2.5 py-0.5 bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/25 text-[var(--pf-accent-ink)] font-semibold rounded-full text-[11px] flex items-center gap-1">
                      <span>{getCategoryEmoji(rule.category)}</span>
                      <span>{rule.category}</span>
                    </span>
                    {rule.matchCount !== undefined && rule.matchCount > 0 && (
                      <span className="text-[10px] text-[var(--pf-ink-sec)] bg-[var(--pf-surface)] border border-[var(--pf-border)] px-2 py-0.5 rounded-[4px] tabular-nums">
                        {rule.matchCount} transaction{rule.matchCount > 1 ? 's' : ''} matched
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={deletingKeyword === rule.keyword}
                    onClick={() => handleDeleteRule(rule.keyword)}
                    aria-label={`Delete rule for ${rule.keyword}`}
                    className="p-2 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 sm:p-1.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] hover:bg-[var(--pf-neg-bg)] rounded-[6px] transition-colors cursor-pointer disabled:opacity-40 flex items-center justify-center shrink-0"
                    title={`Delete rule for "${rule.keyword}"`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-[var(--pf-border)] mt-4 flex items-center justify-between gap-3 text-xs text-[var(--pf-ink-sec)] shrink-0">
            <span className="truncate">Rules are applied instantly across present and future imports.</span>
            <button
              type="button"
              onClick={onClose}
              className="pf-pressable px-5 py-2 bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] font-semibold rounded-[var(--pf-radius-btn)] transition-colors cursor-pointer shrink-0"
            >
              Done
            </button>
          </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
