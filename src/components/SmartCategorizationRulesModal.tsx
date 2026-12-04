import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, X, Plus, Trash2, RefreshCw, CheckCircle2,
  AlertCircle, Tag, Search, ShieldCheck, Zap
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
        const data = await res.json();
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
    if (!newKeyword.trim()) return;

    try {
      const res = await fetch('/api/categories/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: newKeyword.trim(), category: newCategory }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ message: data.message, isError: false });
        setNewKeyword('');
        await fetchRules();
        if (onRulesUpdated) onRulesUpdated();
      } else {
        setFeedback({ message: data.error || 'Failed to add rule', isError: true });
      }
    } catch (e) {
      console.error('Failed to add rule', e);
      setFeedback({ message: 'Failed to save categorization rule.', isError: true });
    }
  };

  const handleDeleteRule = async (keyword: string) => {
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
    }
  };

  const handleApplyRulesAll = async () => {
    setIsApplying(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/categories/apply-rules', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ message: data.message, isError: false });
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

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={modalRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: BACKDROP_ENTER }}
          exit={{ opacity: 0, transition: EXIT_FAST }}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Smart Categorization and Learning Engine"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_MODAL }}
            exit={{ opacity: 0, scale: 0.96, y: 6, transition: EXIT_FAST }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#18181B] border border-[#27272A] rounded-2xl w-[96vw] max-w-4xl p-5 sm:p-7 shadow-2xl relative text-[#F4F4F5] flex flex-col max-h-[90vh]"
          >
          {/* Close button */}
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 sm:top-5 sm:right-5 text-[#A1A1AA] hover:text-[#F4F4F5] p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-xl hover:bg-[#27272A] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="flex items-center gap-3.5 mb-5 pb-4 border-b border-[#27272A] pr-10 shrink-0">
            <div className="w-11 h-11 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2.5 flex-wrap">
                <span>Smart Categorization & Learning Engine</span>
                <span className="text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-400 border border-purple-500/30 uppercase">
                  {rules.length} Learned Rules
                </span>
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                The engine automatically learns whenever you edit a transaction's category. Future and existing bank/credit card transactions matching merchant keywords auto-categorize instantly.
              </p>
            </div>
          </div>

          {/* Add Rule Form & Global Re-categorize Action */}
          <div className="bg-[#0A0A0A] border border-[#27272A] rounded-xl p-4 mb-4 shrink-0 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-purple-400" />
                <span>Teach Custom Merchant Rule</span>
              </span>
              <button
                type="button"
                onClick={handleApplyRulesAll}
                disabled={isApplying}
                className="px-3.5 py-1.5 min-h-[44px] sm:min-h-0 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shadow-md shadow-purple-500/20 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={clsx('w-3.5 h-3.5', isApplying && 'animate-spin')} />
                <span>{isApplying ? 'Recategorizing...' : 'Run Smart Auto-Categorize All'}</span>
              </button>
            </div>

            <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-1">
              <div className="sm:col-span-6">
                <label htmlFor="smart-rule-keyword-input" className="block text-[11px] font-medium text-zinc-400 mb-1">
                  Merchant / Transaction Keyword
                </label>
                <input
                  id="smart-rule-keyword-input"
                  type="text"
                  aria-label="Merchant or transaction keyword"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  placeholder='e.g., "Trader Joe", "DoorDash", "Target", "Chevron"'
                  className="w-full px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-[#18181B] border border-[#27272A] rounded-lg text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="smart-rule-category-select" className="block text-[11px] font-medium text-zinc-400 mb-1">
                  Assign Category
                </label>
                <select
                  id="smart-rule-category-select"
                  aria-label="Assign category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-[#18181B] border border-[#27272A] rounded-lg text-xs text-white focus:outline-none focus:border-purple-500"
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
                  disabled={!newKeyword.trim()}
                  className="w-full py-1.5 min-h-[44px] sm:min-h-0 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Learn Rule</span>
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
                'p-3 rounded-xl border text-xs flex items-center justify-between mb-4 shrink-0',
                feedback.isError
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              )}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className={clsx('w-4 h-4 shrink-0', feedback.isError ? 'text-rose-400' : 'text-emerald-400')} />
                <span>{feedback.message}</span>
              </div>
              <button onClick={() => setFeedback(null)} aria-label="Dismiss notification" className="text-zinc-400 hover:text-white">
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
              className="w-full px-3.5 py-2 bg-[#121214] border border-[#27272A] rounded-xl text-xs text-white focus:outline-none focus:border-purple-500"
            />
          </div>

          {/* Rules List */}
          <div ref={rulesListRef} className="overflow-y-auto flex-1 space-y-2 pr-1 min-h-[220px] card-scroll-container pf-scroll-fade-y">
            {isLoading ? (
              <div className="p-8 text-center text-zinc-400 text-xs">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-400" />
                <span>Loading categorization rules...</span>
              </div>
            ) : filteredRules.length === 0 ? (
              <div className="pf-content-fade p-8 text-center bg-[#121214] border border-[#27272A] rounded-xl text-zinc-400 text-xs my-auto">
                <Tag className="w-6 h-6 mx-auto mb-2 text-zinc-500" />
                <p className="font-medium text-zinc-200">No learned rules found</p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Change any transaction category in your dashboard or add a custom rule above to get started.
                </p>
              </div>
            ) : (
              filteredRules.map((rule) => (
                <div
                  key={rule.id || rule.keyword}
                  className="p-3 bg-[#121214] border border-[#27272A] hover:border-[#3F3F46] rounded-xl flex items-center justify-between gap-3 text-xs transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <div className="px-2.5 py-1 bg-[#18181B] border border-[#27272A] rounded-lg font-mono font-semibold text-purple-300 text-xs truncate">
                      "{rule.keyword}"
                    </div>
                    <span className="text-zinc-500">→</span>
                    <span className="px-2.5 py-0.5 bg-purple-500/10 border border-purple-500/30 text-purple-300 font-semibold rounded-full text-[11px] flex items-center gap-1">
                      <span>{getCategoryEmoji(rule.category)}</span>
                      <span>{rule.category}</span>
                    </span>
                    {rule.matchCount !== undefined && rule.matchCount > 0 && (
                      <span className="text-[10px] text-zinc-400 bg-zinc-800/60 px-2 py-0.5 rounded-md">
                        {rule.matchCount} transaction{rule.matchCount > 1 ? 's' : ''} matched
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => handleDeleteRule(rule.keyword)}
                    className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                    title={`Delete rule for "${rule.keyword}"`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-[#27272A] mt-4 flex items-center justify-between text-xs text-zinc-400 shrink-0">
            <span>Rules are applied instantly across present and future imports.</span>
            <button
              onClick={onClose}
              className="px-5 py-2 bg-[#27272A] hover:bg-[#3F3F46] text-white font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
