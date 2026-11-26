import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Check, Wallet, LineChart, ShieldCheck, CreditCard, Landmark,
  Sliders, RotateCcw, Building2, Sparkles, AlertCircle, Pencil,
  Eye, EyeOff, User, Users, Filter
} from 'lucide-react';
import clsx from 'clsx';
import {
  AccountCategory,
  AccountClassificationMap,
  AccountVisibilityMap,
  AccountOwnershipMap,
  AccountOwnership,
  getAccountCategory,
  isAccountHidden,
  getAccountOwnership,
  OWNERSHIP_CONFIG,
} from '../lib/accountClassification';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { SPRING_MODAL, BACKDROP_ENTER, EXIT_FAST } from '../lib/motionConfig';

interface AccountCategorizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: any[];
  classifications: AccountClassificationMap;
  visibility?: AccountVisibilityMap;
  ownership?: AccountOwnershipMap;
  onUpdateClassification: (accountId: string, category: AccountCategory) => void;
  onUpdateVisibility?: (accountId: string, isHidden: boolean) => void;
  onUpdateOwnership?: (accountId: string, ownership: AccountOwnership) => void;
  onResetClassifications: () => void;
  onUpdateAccountName?: (accountId: string, newName: string) => void;
}

const CATEGORIES: { id: AccountCategory; label: string; tab: string; badgeBg: string; badgeText: string; icon: any }[] = [
  {
    id: 'cash',
    label: 'Cash (Checking / Savings)',
    tab: 'Cash Tab',
    badgeBg: 'bg-emerald-500/10 border-emerald-500/30',
    badgeText: 'text-emerald-400',
    icon: Wallet,
  },
  {
    id: 'investment_taxable',
    label: 'Taxable Investment (Brokerage)',
    tab: 'Investments Tab',
    badgeBg: 'bg-blue-500/10 border-blue-500/30',
    badgeText: 'text-blue-400',
    icon: LineChart,
  },
  {
    id: 'investment_retirement',
    label: 'Retirement Account (401k / IRA)',
    tab: 'Retirement Tab',
    badgeBg: 'bg-purple-500/10 border-purple-500/30',
    badgeText: 'text-purple-400',
    icon: ShieldCheck,
  },
  {
    id: 'credit_card',
    label: 'Credit Card',
    tab: 'Spending Tab',
    badgeBg: 'bg-amber-500/10 border-amber-500/30',
    badgeText: 'text-amber-400',
    icon: CreditCard,
  },
  {
    id: 'loan_debt',
    label: 'Loan / Mortgage / Debt',
    tab: 'Net Worth Liabilities',
    badgeBg: 'bg-rose-500/10 border-rose-500/30',
    badgeText: 'text-rose-400',
    icon: Landmark,
  },
];

export const AccountCategorizationModal: React.FC<AccountCategorizationModalProps> = ({
  isOpen,
  onClose,
  accounts,
  classifications,
  visibility = {},
  ownership = {},
  onUpdateClassification,
  onUpdateVisibility,
  onUpdateOwnership,
  onResetClassifications,
  onUpdateAccountName,
}) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const [searchTerm, setSearchTerm] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | AccountOwnership>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const handleStartRename = (account: any) => {
    setEditingAccountId(account.id);
    setEditingName(account.name || '');
  };

  const handleSaveRename = (accountId: string) => {
    const trimmed = editingName.trim();
    if (trimmed && onUpdateAccountName) {
      onUpdateAccountName(accountId, trimmed);
    }
    setEditingAccountId(null);
  };

  const handleCancelRename = () => {
    setEditingAccountId(null);
  };

  const hiddenCount = isOpen ? accounts.filter((a) => isAccountHidden(a, visibility)).length : 0;
  const visibleCount = accounts.length - hiddenCount;

  const filteredAccounts = isOpen
    ? accounts.filter((acc) => {
        const q = searchTerm.toLowerCase();
        const name = (acc.name || '').toLowerCase();
        const org = (acc.orgName || '').toLowerCase();
        const type = (acc.type || '').toLowerCase();
        const matchesSearch = name.includes(q) || org.includes(q) || type.includes(q);

        const isHidden = isAccountHidden(acc, visibility);
        const matchesVis =
          visibilityFilter === 'all'
            ? true
            : visibilityFilter === 'hidden'
            ? isHidden
            : !isHidden;

        const accOwner = getAccountOwnership(acc, ownership);
        const matchesOwner = ownershipFilter === 'all' || accOwner === ownershipFilter;

        return matchesSearch && matchesVis && matchesOwner;
      })
    : [];

  const hasOverrides = Object.keys(classifications).length > 0;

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
          aria-label="Linked Accounts and Tab Categorization"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_MODAL }}
            exit={{ opacity: 0, scale: 0.96, y: 6, transition: EXIT_FAST }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#18181B] border border-[#27272A] rounded-2xl w-[96vw] max-w-6xl p-5 sm:p-8 shadow-2xl relative text-[#F4F4F5] flex flex-col max-h-[92vh]"
          >
          {/* Close button */}
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 sm:top-5 sm:right-5 text-[#A1A1AA] hover:text-[#F4F4F5] p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-xl hover:bg-[#27272A] transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="flex items-center gap-3.5 mb-5 pb-4 border-b border-[#27272A] shrink-0 pr-10">
            <div className="w-11 h-11 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2.5 flex-wrap">
                <span>Linked Accounts & Tab Categorization</span>
                <span className="text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase">
                  {accounts.length} Total
                </span>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {visibleCount} Active
                </span>
                {hiddenCount > 0 && (
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                    {hiddenCount} Hidden
                  </span>
                )}
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Manage show/hide visibility, account ownership (Joint, Saahir, Yasmeen), custom names, and category routing across dashboard tabs.
              </p>
            </div>
          </div>

          {/* Search bar & Filter Toolbar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 mb-5 shrink-0">
            <div className="relative flex-1 max-w-xl">
              <input
                type="text"
                aria-label="Search accounts"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search accounts by name, institution, or type..."
                className="w-full px-4 py-2 min-h-[44px] sm:min-h-0 bg-[#121214] border border-[#27272A] rounded-xl text-xs text-[#F4F4F5] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30"
              />
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Ownership Filter */}
              <div className="flex items-center gap-1 bg-[#121214] p-1 border border-[#27272A] rounded-xl text-xs">
                <span className="text-[10px] text-zinc-400 font-medium px-2 flex items-center gap-1">
                  <Filter className="w-3 h-3 text-zinc-500" /> Owner:
                </span>
                <button
                  onClick={() => setOwnershipFilter('all')}
                  className={clsx(
                    'px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded-lg text-[11px] transition-all cursor-pointer font-medium',
                    ownershipFilter === 'all'
                      ? 'bg-[#27272A] text-white font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  )}
                >
                  All
                </button>
                <button
                  onClick={() => setOwnershipFilter('joint')}
                  className={clsx(
                    'px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded-lg text-[11px] transition-all cursor-pointer font-medium',
                    ownershipFilter === 'joint'
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'text-zinc-400 hover:text-indigo-400'
                  )}
                >
                  Joint
                </button>
                <button
                  onClick={() => setOwnershipFilter('saahir')}
                  className={clsx(
                    'px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded-lg text-[11px] transition-all cursor-pointer font-medium',
                    ownershipFilter === 'saahir'
                      ? 'bg-emerald-700 text-white font-semibold'
                      : 'text-zinc-400 hover:text-emerald-400'
                  )}
                >
                  Saahir
                </button>
                <button
                  onClick={() => setOwnershipFilter('yasmeen')}
                  className={clsx(
                    'px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded-lg text-[11px] transition-all cursor-pointer font-medium',
                    ownershipFilter === 'yasmeen'
                      ? 'bg-purple-600 text-white font-semibold'
                      : 'text-zinc-400 hover:text-purple-400'
                  )}
                >
                  Yasmeen
                </button>
              </div>

              {/* Visibility Filter */}
              <div className="flex items-center gap-1 bg-[#121214] p-1 border border-[#27272A] rounded-xl text-xs">
                <button
                  onClick={() => setVisibilityFilter('all')}
                  className={clsx(
                    'px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded-lg text-[11px] transition-all cursor-pointer font-medium',
                    visibilityFilter === 'all'
                      ? 'bg-[#27272A] text-white font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  )}
                >
                  All Vis
                </button>
                <button
                  onClick={() => setVisibilityFilter('visible')}
                  className={clsx(
                    'px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded-lg text-[11px] transition-all cursor-pointer font-medium flex items-center gap-1',
                    visibilityFilter === 'visible'
                      ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 font-semibold'
                      : 'text-zinc-400 hover:text-emerald-400'
                  )}
                >
                  <Eye className="w-3 h-3" /> Visible
                </button>
                <button
                  onClick={() => setVisibilityFilter('hidden')}
                  className={clsx(
                    'px-2.5 py-1 min-h-[36px] sm:min-h-0 rounded-lg text-[11px] transition-all cursor-pointer font-medium flex items-center gap-1',
                    visibilityFilter === 'hidden'
                      ? 'bg-rose-600/30 text-rose-300 border border-rose-500/40 font-semibold'
                      : 'text-zinc-400 hover:text-rose-400'
                  )}
                >
                  <EyeOff className="w-3 h-3" /> Hidden
                </button>
              </div>

              {hasOverrides && (
                <button
                  onClick={onResetClassifications}
                  className="px-3 py-1.5 min-h-[44px] sm:min-h-0 bg-[#27272A] hover:bg-[#3F3F46] text-xs font-medium text-zinc-300 hover:text-white rounded-xl transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  title="Reset all account categories to automatic defaults"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Reset Auto-Detect</span>
                </button>
              )}
            </div>
          </div>

          {/* Accounts List */}
          <div className="overflow-y-auto pr-2 flex-1 space-y-3.5 min-h-[300px]">
            {filteredAccounts.length === 0 ? (
              <div className="p-10 text-center bg-[#121214] border border-[#27272A] rounded-2xl text-zinc-400 my-auto">
                <AlertCircle className="w-9 h-9 text-zinc-500 mx-auto mb-3" />
                <p className="text-base font-medium text-zinc-200">No matching accounts found</p>
                <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto">
                  Adjust your search or clear ownership/visibility filters to see your accounts.
                </p>
              </div>
            ) : (
              filteredAccounts.map((account) => {
                const currentCategory = getAccountCategory(account, classifications);
                const isOverridden = Boolean(classifications[account.id]);
                const isHidden = isAccountHidden(account, visibility);
                const currentOwnership = getAccountOwnership(account, ownership);
                const bal = Number(account.balance) || 0;

                return (
                  <div
                    key={account.id}
                    className={clsx(
                      'p-4 sm:p-5 border rounded-2xl transition-all flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-sm',
                      isHidden
                        ? 'bg-[#121214]/60 border-[#27272A] opacity-75 hover:opacity-100'
                        : 'bg-[#121214] border-[#27272A] hover:border-[#3F3F46]'
                    )}
                  >
                    {/* Account Info & Renaming */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
                        {editingAccountId === account.id ? (
                          <div className="flex items-center gap-2 my-0.5">
                            <input
                              type="text"
                              aria-label="Rename account"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveRename(account.id);
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleCancelRename();
                                }
                              }}
                              autoFocus
                              className="px-3 py-1 bg-[#18181B] border border-blue-500 rounded-lg text-sm text-white font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 min-w-[220px]"
                              placeholder="Enter custom account name..."
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRename(account.id)}
                              aria-label="Save account name"
                              className="p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
                              title="Save new account name"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelRename}
                              aria-label="Cancel rename"
                              className="p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center bg-[#27272A] hover:bg-[#3F3F46] text-zinc-300 rounded-lg transition-colors cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="font-semibold text-sm sm:text-base text-[#F4F4F5] break-words pr-1">
                              {account.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleStartRename(account)}
                              aria-label={`Rename ${account.name}`}
                              className="p-1 min-h-[36px] sm:min-h-0 text-zinc-400 hover:text-white hover:bg-[#27272A] rounded-md transition-colors flex items-center gap-1 cursor-pointer text-xs"
                              title="Rename this account across all dashboard cards"
                            >
                              <Pencil className="w-3.5 h-3.5 text-zinc-400 hover:text-blue-400" />
                              <span className="text-[11px] text-zinc-400 hover:text-blue-400 font-normal hidden sm:inline">Rename</span>
                            </button>
                          </>
                        )}

                        {/* Badges */}
                        {isOverridden && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 uppercase shrink-0">
                            Custom Category
                          </span>
                        )}

                        {isHidden && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/30 uppercase shrink-0 flex items-center gap-1">
                            <EyeOff className="w-3 h-3" /> Hidden
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        {account.orgName && (
                          <span className="px-2 py-0.5 bg-[#18181B] border border-[#27272A] rounded-md text-zinc-300 font-medium">
                            {account.orgName}
                          </span>
                        )}
                        {account.type && <span className="capitalize text-zinc-400">({account.type})</span>}
                        <span className={clsx(
                          "font-mono font-semibold px-2.5 py-0.5 rounded-md border",
                          bal < 0 || currentCategory === 'credit_card' || currentCategory === 'loan_debt'
                            ? "text-rose-400 bg-rose-500/10 border-rose-500/20"
                            : "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                        )}>
                          {bal < 0 ? '-' : ''}${Math.abs(bal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>

                    {/* Middle: Show/Hide & Ownership Controls */}
                    <div className="flex flex-wrap items-center gap-3 shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-[#27272A]">
                      {/* Show / Hide Toggle Button */}
                      <button
                        onClick={() => onUpdateVisibility && onUpdateVisibility(account.id, !isHidden)}
                        className={clsx(
                          'px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 border cursor-pointer',
                          isHidden
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                        )}
                        title={isHidden ? 'Hidden from dashboard views. Click to Show.' : 'Visible on dashboard views. Click to Hide.'}
                      >
                        {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{isHidden ? 'Hidden' : 'Visible'}</span>
                      </button>

                      {/* Ownership Toggle (Joint, Saahir's, Yasmeen's) */}
                      <div className="flex items-center bg-[#18181B] p-1 border border-[#27272A] rounded-xl text-xs">
                        {(['joint', 'saahir', 'yasmeen'] as AccountOwnership[]).map((own) => {
                          const isActive = currentOwnership === own;
                          const cfg = OWNERSHIP_CONFIG[own];
                          const IconComp = own === 'joint' ? Users : User;

                          return (
                            <button
                              key={own}
                              onClick={() => onUpdateOwnership && onUpdateOwnership(account.id, own)}
                              className={clsx(
                                'px-2.5 py-1 rounded-lg text-[11px] transition-all flex items-center gap-1 cursor-pointer border',
                                isActive
                                  ? cfg.activeClass
                                  : 'border-transparent text-zinc-400 hover:text-white hover:bg-[#27272A]'
                              )}
                              title={`Set account ownership to ${cfg.label}`}
                            >
                              <IconComp className="w-3 h-3" />
                              <span>{cfg.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Category Selector Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-[#27272A]">
                      {CATEGORIES.map((cat) => {
                        const isSelected = currentCategory === cat.id;
                        const IconComponent = cat.icon;

                        return (
                          <button
                            key={cat.id}
                            onClick={() => onUpdateClassification(account.id, cat.id)}
                            className={clsx(
                              'px-2.5 py-1.5 rounded-xl text-[11px] font-medium transition-all flex items-center gap-1 border cursor-pointer',
                              isSelected
                                ? `${cat.badgeBg} ${cat.badgeText} font-semibold ring-1 ring-current/20 shadow-sm`
                                : 'bg-[#18181B] border-[#27272A] text-zinc-400 hover:text-white hover:bg-[#27272A]'
                            )}
                            title={`Assign to ${cat.label} (Flows to ${cat.tab})`}
                          >
                            <IconComponent className="w-3 h-3 shrink-0" />
                            <span>
                              {cat.id === 'investment_taxable'
                                ? 'Taxable'
                                : cat.id === 'investment_retirement'
                                ? 'Retirement'
                                : cat.id === 'credit_card'
                                ? 'Credit'
                                : cat.id === 'loan_debt'
                                ? 'Debt'
                                : 'Cash'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between pt-4 border-t border-[#27272A] mt-5 shrink-0">
            <span className="text-xs text-zinc-400 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Hidden accounts are excluded from dashboard cards. Category & ownership changes update immediately.</span>
            </span>
            <button
              onClick={onClose}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-xs transition-colors shadow-lg shadow-blue-500/20 cursor-pointer"
            >
              Done & Save
            </button>
          </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
