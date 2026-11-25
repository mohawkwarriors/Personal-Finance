import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Search, Building2, ArrowUpRight, ArrowDownLeft,
  Wallet, TrendingUp, CreditCard, Landmark, ExternalLink
} from 'lucide-react';
import clsx from 'clsx';
import { AppTabId } from './CommandPalette';

interface AccountDetailDrawerProps {
  account: any | null;
  transactions: any[];
  colorMode: 'dark' | 'light';
  isPrivacyMode: boolean;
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
      return 'Loan / Liability';
    default:
      return 'Account';
  }
}

export const AccountDetailDrawer: React.FC<AccountDetailDrawerProps> = ({
  account,
  transactions,
  colorMode,
  isPrivacyMode,
  onClose,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const isLight = colorMode === 'light';

  useEffect(() => {
    setSearchQuery('');
  }, [account?.id]);

  useEffect(() => {
    if (!account) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [account, onClose]);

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
  const formattedAbs = Math.abs(balance).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const [wholePart, centsPart] = formattedAbs.split('.');
  const cat = account?.category || '';

  const CategoryIcon =
    cat === 'cash'
      ? Wallet
      : cat.includes('investment')
        ? TrendingUp
        : cat === 'credit_card'
          ? CreditCard
          : Landmark;

  return (
    <AnimatePresence>
      {account && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-xs flex items-end md:items-stretch justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`${account.name} details`}
        >
          <motion.aside
            initial={{ x: '100%', opacity: 0.8 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className={clsx(
              'w-full md:max-w-md h-[86vh] md:h-full rounded-t-3xl md:rounded-none md:rounded-l-2xl border-t md:border-t-0 md:border-l flex flex-col overflow-hidden shadow-2xl',
              isLight
                ? 'bg-white border-black/[0.08] text-zinc-900'
                : 'bg-[#111114] border-white/[0.08] text-zinc-100'
            )}
          >
            {/* Mobile Drag Handle */}
            <div className="md:hidden w-10 h-1 rounded-full bg-zinc-500/30 mx-auto mt-3 shrink-0" />

            {/* Header */}
            <div
              className={clsx(
                'px-5 pt-4 pb-4 border-b shrink-0',
                isLight ? 'border-black/[0.06]' : 'border-white/[0.07]'
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={clsx(
                      'w-10 h-10 rounded-xl border flex items-center justify-center shrink-0',
                      isLight
                        ? 'bg-zinc-50 border-black/[0.06] text-zinc-700'
                        : 'bg-[#18181C] border-white/[0.08] text-emerald-400'
                    )}
                  >
                    <CategoryIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold tracking-tight truncate">
                      {account.name}
                    </h2>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-500 mt-0.5">
                      {account.orgName && (
                        <>
                          <Building2 className="w-3 h-3 shrink-0" />
                          <span className="truncate">{account.orgName}</span>
                          <span>·</span>
                        </>
                      )}
                      <span>{formatCategoryLabel(cat)}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className={clsx(
                    'p-2 rounded-xl transition-colors cursor-pointer shrink-0',
                    isLight
                      ? 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
                      : 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'
                  )}
                  aria-label="Close account details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Hero Balance */}
              <div className="mt-4 flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
                    Current Balance
                  </div>
                  <div
                    className={clsx(
                      'text-3xl font-semibold kpi-hero kpi-value mt-0.5',
                      isPrivacyMode && 'blur-[9px] select-none'
                    )}
                  >
                    {balance < 0 ? '-' : ''}${wholePart}
                    <span className="text-[0.65em] font-medium text-zinc-500">.{centsPart}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onNavigateTab(getTabForCategory(cat));
                    onClose();
                  }}
                  className={clsx(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer shrink-0',
                    isLight
                      ? 'bg-zinc-50 hover:bg-zinc-100 border-black/[0.08] text-zinc-700'
                      : 'bg-[#18181C] hover:bg-[#222227] border-white/[0.08] text-zinc-200'
                  )}
                >
                  <span>Open Tab</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>

              {/* Quick Activity Strip */}
              <div
                className={clsx(
                  'grid grid-cols-3 gap-2 mt-4 p-2.5 rounded-xl border',
                  isLight
                    ? 'bg-zinc-50 border-black/[0.05]'
                    : 'bg-[#0C0C0F] border-white/[0.05]'
                )}
              >
                <div>
                  <span className="text-[10px] text-zinc-500 block">Inflows</span>
                  <span
                    className={clsx(
                      'text-xs font-semibold tabular-nums text-emerald-500 kpi-value',
                      isPrivacyMode && 'blur-[6px] select-none'
                    )}
                  >
                    +${summary.inflows.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Outflows</span>
                  <span
                    className={clsx(
                      'text-xs font-semibold tabular-nums text-rose-500 kpi-value',
                      isPrivacyMode && 'blur-[6px] select-none'
                    )}
                  >
                    -${summary.outflows.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Activity</span>
                  <span className="text-xs font-semibold tabular-nums">
                    {summary.count} {summary.count === 1 ? 'tx' : 'txs'}
                  </span>
                </div>
              </div>
            </div>

            {/* Search Filter */}
            <div
              className={clsx(
                'px-5 py-3 border-b shrink-0',
                isLight ? 'border-black/[0.05]' : 'border-white/[0.06]'
              )}
            >
              <div
                className={clsx(
                  'flex items-center gap-2 px-3 py-2 rounded-xl border',
                  isLight
                    ? 'bg-zinc-50 border-black/[0.06]'
                    : 'bg-[#17171B] border-white/[0.07]'
                )}
              >
                <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter transactions by merchant, category, or date..."
                  className="w-full bg-transparent text-xs outline-none placeholder:text-zinc-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Transactions List */}
            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5 card-scroll-container pb-safe">
              {filteredTransactions.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500">
                  {accountTransactions.length === 0
                    ? 'No synced transactions found for this account yet.'
                    : `No transactions match "${searchQuery}".`}
                </div>
              ) : (
                filteredTransactions.map((tx, idx) => {
                  const amt = Number(tx.amount) || 0;
                  const isPositive = amt > 0;
                  return (
                    <div
                      key={tx.id || `${tx.date}_${idx}`}
                      className={clsx(
                        'flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border transition-colors',
                        isLight
                          ? 'bg-white border-black/[0.04] hover:bg-zinc-50'
                          : 'bg-[#16161A]/70 border-white/[0.04] hover:bg-[#1C1C21]'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={clsx(
                            'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                            isPositive
                              ? 'bg-emerald-500/10 text-emerald-500'
                              : 'bg-zinc-500/10 text-zinc-400'
                          )}
                        >
                          {isPositive ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">
                            {tx.description || 'Transaction'}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 mt-0.5">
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
                          isPositive ? 'text-emerald-500' : isLight ? 'text-zinc-900' : 'text-zinc-200',
                          isPrivacyMode && 'blur-[6px] select-none'
                        )}
                      >
                        {isPositive ? '+' : '-'}$
                        {Math.abs(amt).toLocaleString('en-US', {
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
    </AnimatePresence>
  );
};
