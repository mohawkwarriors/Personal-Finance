import React, { useMemo, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Search,
  Building2,
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  TrendingUp,
  CreditCard,
  Landmark,
  ExternalLink,
} from 'lucide-react';
import clsx from 'clsx';
import { AppTabId } from '../types';
import { CurrencyDisplay } from './CurrencyDisplay';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useScrollEdgeMask } from '../hooks/useScrollEdgeMask';
import { SPRING_SHEET, BACKDROP_ENTER, EXIT_FAST } from '../lib/motionConfig';
import { getAccountCategory, type AccountClassificationMap } from '../lib/accountClassification';

interface AccountDetailDrawerProps {
  account: any | null;
  transactions: any[];
  classifications?: Record<string, string>;
  colorMode: 'dark' | 'light';
  onClose: () => void;
  onNavigateTab: (tab: AppTabId) => void;
}

function getTabForCategory(category?: string): AppTabId {
  switch (category) {
    case 'cash':
      return 'cash';
    case 'investment_taxable':
      return 'investments';
    case 'investment_retirement':
      return 'retirement';
    case 'credit_card':
    case 'loan':
    case 'loan_debt':
      return 'spending';
    default:
      return 'networth';
  }
}

function formatCategoryLabel(category?: string): string {
  switch (category) {
    case 'cash':
      return 'Cash & Banking';
    case 'investment_taxable':
      return 'Taxable Brokerage';
    case 'investment_retirement':
      return 'Retirement';
    case 'credit_card':
      return 'Credit Card';
    case 'loan':
    case 'loan_debt':
      return 'Loan / Debt';
    default:
      return 'Account';
  }
}

export const AccountDetailDrawer: React.FC<AccountDetailDrawerProps> = ({
  account,
  transactions,
  classifications,
  onClose,
  onNavigateTab,
}) => {
  const modalRef = useModalBehavior(Boolean(account), onClose);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    setSearchQuery('');
  }, [account?.id]);

  const accountTransactions = useMemo(() => {
    if (!account) return [];
    const accId = String(account.id ?? '');
    const accName = String(account.name ?? '').toLowerCase();
    return (transactions || [])
      .filter((tx) => {
        if (tx.accountId && String(tx.accountId) === accId) return true;
        if (tx.accountName && accName && String(tx.accountName).toLowerCase() === accName) return true;
        return false;
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [account, transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accountTransactions.slice(0, 60);
    return accountTransactions
      .filter(
        (tx) =>
          String(tx.description || '').toLowerCase().includes(q) ||
          String(tx.category || '').toLowerCase().includes(q) ||
          String(tx.date || '').includes(q)
      )
      .slice(0, 60);
  }, [accountTransactions, searchQuery]);

  useScrollEdgeMask(listScrollRef, [account?.id, filteredTransactions.length, searchQuery]);

  const summary = useMemo(() => {
    let inflows = 0;
    let outflows = 0;
    accountTransactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (amt > 0) inflows += amt;
      else outflows += Math.abs(amt);
    });
    return { inflows, outflows, count: accountTransactions.length };
  }, [accountTransactions]);

  const balance = Number(account?.balance ?? 0);
  const cat =
    account?.category ||
    (account ? getAccountCategory(account, classifications as AccountClassificationMap | undefined) : '');

  const CategoryIcon =
    cat === 'cash'
      ? Wallet
      : cat.includes('investment')
        ? TrendingUp
        : cat === 'credit_card'
          ? CreditCard
          : Landmark;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {account && (
        <motion.div
          ref={modalRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: BACKDROP_ENTER }}
          exit={{ opacity: 0, transition: EXIT_FAST }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[95] bg-black/55 backdrop-blur-xs flex items-end md:items-stretch justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`${account.name} details`}
        >
          <motion.aside
            initial={isMobileViewport ? { y: '100%', opacity: 0.9 } : { x: '100%', opacity: 0.9 }}
            animate={{ x: 0, y: 0, opacity: 1, transition: SPRING_SHEET }}
            exit={isMobileViewport ? { y: '100%', opacity: 0.9, transition: EXIT_FAST } : { x: '100%', opacity: 0.9, transition: EXIT_FAST }}
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full md:max-w-md h-[86vh] md:h-full rounded-t-[var(--pf-radius-card)] md:rounded-none md:rounded-l-[var(--pf-radius-card)] border-t md:border-t-0 md:border-l border-[var(--pf-border-strong)] bg-[var(--pf-surface)] text-[var(--pf-ink)] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Mobile Drag Handle */}
            <div className="md:hidden w-10 h-1 rounded-full bg-[var(--pf-ink-muted)]/35 mx-auto mt-3 shrink-0" />

            {/* Header */}
            <div className="px-5 pt-4 pb-4 border-b border-[var(--pf-border)] shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[var(--pf-accent-ink)] flex items-center justify-center shrink-0">
                    <CategoryIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold tracking-tight truncate text-[var(--pf-ink)]">
                      {account.name}
                    </h2>
                    <div className="flex items-center gap-1.5 text-xs text-[var(--pf-ink-muted)] mt-0.5">
                      {account.orgName && (
                        <>
                          <Building2 className="w-3 h-3 shrink-0" />
                          <span className="truncate">{account.orgName}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{formatCategoryLabel(cat)}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="pf-pressable p-2 min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 flex items-center justify-center rounded-[var(--pf-radius-btn)] text-[var(--pf-ink-muted)] hover:bg-[var(--pf-surface-alt)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer shrink-0"
                  aria-label="Close account details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Hero Balance */}
              <div className="mt-4 flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[var(--pf-ink-muted)] font-medium">
                    Current Balance
                  </div>
                  <div className="mt-0.5">
                    <CurrencyDisplay
                      value={balance}
                      animate
                      compactLargeOnMobile={false}
                      className="text-3xl font-semibold text-[var(--pf-ink)]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onNavigateTab(getTabForCategory(cat));
                    onClose();
                  }}
                  className="pf-pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--pf-radius-btn)] text-xs font-medium border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink)] transition-colors cursor-pointer shrink-0"
                >
                  <span>Open Tab</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>

              {/* Quick Activity Strip */}
              <div className="grid grid-cols-3 gap-2 mt-4 p-2.5 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]">
                <div>
                  <span className="text-[10px] text-[var(--pf-ink-muted)] block">Inflows</span>
                  <span className="text-xs font-semibold tabular-nums text-[var(--pf-pos-ink)] kpi-value">
                    +${summary.inflows.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--pf-ink-muted)] block">Outflows</span>
                  <span className="text-xs font-semibold tabular-nums text-[var(--pf-neg-ink)] kpi-value">
                    -${summary.outflows.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--pf-ink-muted)] block">Activity</span>
                  <span className="text-xs font-semibold tabular-nums text-[var(--pf-ink)]">
                    {summary.count} {summary.count === 1 ? 'tx' : 'txs'}
                  </span>
                </div>
              </div>
            </div>

            {/* Search Filter */}
            <div className="px-5 py-3 border-b border-[var(--pf-border)] shrink-0">
              <div className="flex items-center gap-2 px-3 py-2 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]">
                <Search className="w-3.5 h-3.5 text-[var(--pf-ink-muted)] shrink-0" />
                <input
                  type="text"
                  aria-label="Filter account transactions"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter transactions by merchant, category, or date..."
                  className="w-full bg-transparent text-xs text-[var(--pf-ink)] outline-none placeholder:text-[var(--pf-ink-muted)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear transaction filter"
                    onClick={() => setSearchQuery('')}
                    className="p-1.5 -mr-1 rounded text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Transactions List */}
            <div
              ref={listScrollRef}
              className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5 card-scroll-container pf-scroll-fade-y pb-safe"
            >
              {filteredTransactions.length === 0 ? (
                <div className="pf-content-fade py-12 text-center text-xs text-[var(--pf-ink-muted)]">
                  {accountTransactions.length === 0
                    ? 'No synced transactions found for this account yet.'
                    : `No transactions match "${searchQuery}".`}
                </div>
              ) : (
                filteredTransactions.map((tx, idx) => {
                  const amt = Number(tx.amount) || 0;
                  const roundedAmt = Math.round(amt * 100) / 100;
                  const isZero = roundedAmt === 0;
                  const isPositive = roundedAmt > 0;
                  return (
                    <div
                      key={tx.id || `${tx.date}_${idx}`}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/55 hover:bg-[var(--pf-surface-alt)] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={clsx(
                            'w-7 h-7 rounded-[6px] flex items-center justify-center shrink-0',
                            isPositive
                              ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                              : 'bg-[var(--pf-surface)] text-[var(--pf-ink-muted)] border border-[var(--pf-border)]'
                          )}
                        >
                          {isPositive ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate text-[var(--pf-ink)]">
                            {tx.description || 'Transaction'}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-[var(--pf-ink-muted)] mt-0.5">
                            <span className="font-mono">{tx.date}</span>
                            {tx.category && (
                              <>
                                <span>·</span>
                                <span className="truncate">{tx.category}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div
                        className={clsx(
                          'text-xs font-semibold tabular-nums shrink-0 kpi-value',
                          isPositive ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]'
                        )}
                      >
                        {isZero ? '' : isPositive ? '+' : '-'}$
                        {Math.abs(isZero ? 0 : amt).toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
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
