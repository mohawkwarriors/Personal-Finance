import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Wallet,
  ShieldCheck,
  RotateCcw,
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Users,
  User,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  AlertTriangle,
  ChevronDown,
  Search,
  GitBranch,
  Download,
  History,
} from 'lucide-react';
import clsx from 'clsx';
import { SPRING_MODAL, BACKDROP_ENTER, EXIT_FAST } from '../lib/motionConfig';
import { CollapsibleTray } from './MotionPrimitives';
import { useScrollEdgeMask } from '../hooks/useScrollEdgeMask';
import { useModalBehavior } from '../hooks/useModalBehavior';
import type { SystemUpdateState } from '../hooks/useSystemUpdater';
import {
  AccountCategory,
  AccountClassificationMap,
  AccountVisibilityMap,
  AccountOwnershipMap,
  AccountOwnership,
  OwnershipColorId,
  OwnershipColorMap,
  OWNERSHIP_CONFIG,
  OWNERSHIP_COLOR_PALETTE,
  DEFAULT_OWNERSHIP_COLORS,
  getAccountCategory,
  isAccountHidden,
  getAccountOwnership,
} from '../lib/accountClassification';
import { OwnerBadge } from './cards/CardPrimitives';

export interface SyncTimestampInfo {
  formatted: string;
  relative: string;
  isStale?: boolean;
}

export interface SimpleFinBackfillSummary {
  completedAt: number;
  months: number;
  syncedCount: number;
  accountsCount: number;
  chunksFetched: number;
  oldestDate: string | null;
  newestDate: string | null;
  partial: boolean;
  warnings: string[];
}

export interface AccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: any[];
  classifications: AccountClassificationMap;
  visibility?: AccountVisibilityMap;
  ownership?: AccountOwnershipMap;
  ownershipColors: OwnershipColorMap;
  colorMode: 'dark' | 'light';
  onUpdateClassification: (accountId: string, category: AccountCategory) => void;
  onUpdateVisibility: (accountId: string, isHidden: boolean) => void;
  onUpdateOwnership: (accountId: string, ownership: AccountOwnership) => void;
  onUpdateOwnershipColor: (owner: AccountOwnership, colorId: OwnershipColorId) => void;
  onResetOwnershipColors: () => void;
  onResetClassifications: () => void;
  onUpdateAccountName: (accountId: string, newName: string) => void;
  // Sync & SimpleFIN Connection props
  isSimpleFinConnected: boolean;
  syncInfo: SyncTimestampInfo;
  isSyncing: boolean;
  onSync: () => void;
  isBackfillingHistory?: boolean;
  onBackfillHistory?: () => void;
  lastBackfill?: SimpleFinBackfillSummary | null;
  syncFeedback: { message: string; isError?: boolean } | null;
  tokenInput: string;
  onTokenInputChange: (val: string) => void;
  onSaveSimpleFin: (e: React.FormEvent) => void;
  isSubmittingToken: boolean;
  configError: string | null;
  configSuccess: string | null;
  // System Git Auto-Update props
  systemUpdate?: {
    state: SystemUpdateState | null;
    isChecking: boolean;
    isApplying: boolean;
    isWaitingReconnect: boolean;
    onCheckUpdates: () => void;
    onApplyUpdate: () => void;
  };
}

const CATEGORIES: { id: AccountCategory; shortLabel: string; label: string }[] = [
  { id: 'cash', shortLabel: 'Cash', label: 'Cash (Checking / Savings)' },
  { id: 'investment_taxable', shortLabel: 'Investments', label: 'Investments (Taxable)' },
  { id: 'investment_retirement', shortLabel: 'Retirement', label: 'Retirement (401k / IRA)' },
  { id: 'credit_card', shortLabel: 'Credit', label: 'Credit Card (Spending)' },
  { id: 'loan_debt', shortLabel: 'Debt', label: 'Loan / Debt (Liabilities)' },
];

const OWNER_ORDER: readonly AccountOwnership[] = ['saahir', 'yasmeen', 'joint'] as const;

export const AccountsModal: React.FC<AccountsModalProps> = ({
  isOpen,
  onClose,
  accounts,
  classifications,
  visibility = {},
  ownership = {},
  ownershipColors,
  colorMode,
  onUpdateClassification,
  onUpdateVisibility,
  onUpdateOwnership,
  onUpdateOwnershipColor,
  onResetOwnershipColors,
  onResetClassifications,
  onUpdateAccountName,
  isSimpleFinConnected,
  syncInfo,
  isSyncing,
  onSync,
  isBackfillingHistory = false,
  onBackfillHistory,
  lastBackfill = null,
  syncFeedback,
  tokenInput,
  onTokenInputChange,
  onSaveSimpleFin,
  isSubmittingToken,
  configError,
  configSuccess,
  systemUpdate,
}) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const [searchTerm, setSearchTerm] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | AccountOwnership>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [expandedAccountId, setExpandedAccountId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [showBridgePanel, setShowBridgePanel] = useState(false);
  const [showUpdatesPanel, setShowUpdatesPanel] = useState(false);

  // Floating color swatch popover state (anchored to clicked owner color dot)
  const [colorPopover, setColorPopover] = useState<{
    owner: AccountOwnership;
    left: number;
    top: number;
  } | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Auto-open SimpleFIN connection drawer if no accounts are connected yet
  useEffect(() => {
    if (isOpen && !isSimpleFinConnected && accounts.length === 0) {
      setShowBridgePanel(true);
    }
  }, [isOpen, isSimpleFinConnected, accounts.length]);

  // Close color popover on outside click or Escape
  useEffect(() => {
    if (!colorPopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setColorPopover(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setColorPopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc, true);
    };
  }, [colorPopover]);

  // Close popover when modal closes
  useEffect(() => {
    if (!isOpen) {
      setColorPopover(null);
      setExpandedAccountId(null);
    }
  }, [isOpen]);

  const handleToggleExpand = (account: any) => {
    if (expandedAccountId === account.id) {
      setExpandedAccountId(null);
      setDraftName('');
    } else {
      setExpandedAccountId(account.id);
      setDraftName(account.name || '');
    }
  };

  const handleCommitRename = (account: any) => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== account.name) {
      onUpdateAccountName(account.id, trimmed);
    }
  };

  const handleOpenColorPopover = (owner: AccountOwnership, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (colorPopover?.owner === owner) {
      setColorPopover(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const popW = 252;
    const popH = 168;
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left - 8));
    const top = Math.max(12, Math.min(window.innerHeight - popH - 12, rect.bottom + 8));
    setColorPopover({ owner, left, top });
  };

  const ownerCounts = useMemo(
    () => ({
      all: accounts.length,
      saahir: accounts.filter((a) => getAccountOwnership(a, ownership) === 'saahir').length,
      yasmeen: accounts.filter((a) => getAccountOwnership(a, ownership) === 'yasmeen').length,
      joint: accounts.filter((a) => getAccountOwnership(a, ownership) === 'joint').length,
    }),
    [accounts, ownership]
  );

  const visibleCount = useMemo(
    () => accounts.filter((a) => !isAccountHidden(a, visibility)).length,
    [accounts, visibility]
  );
  const hiddenCount = accounts.length - visibleCount;

  const filteredAccounts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return accounts
      .filter((acc) => {
        const matchesSearch =
          !q ||
          (acc.name || '').toLowerCase().includes(q) ||
          (acc.orgName || '').toLowerCase().includes(q) ||
          (acc.type || '').toLowerCase().includes(q);
        const accOwner = getAccountOwnership(acc, ownership);
        const matchesOwner = ownershipFilter === 'all' || accOwner === ownershipFilter;
        const hidden = isAccountHidden(acc, visibility);
        const matchesVis =
          visibilityFilter === 'all' ||
          (visibilityFilter === 'visible' && !hidden) ||
          (visibilityFilter === 'hidden' && hidden);
        return matchesSearch && matchesOwner && matchesVis;
      })
      .sort((a, b) => {
        const aHidden = isAccountHidden(a, visibility) ? 1 : 0;
        const bHidden = isAccountHidden(b, visibility) ? 1 : 0;
        if (aHidden !== bHidden) return aHidden - bHidden;
        return Math.abs(Number(b.balance) || 0) - Math.abs(Number(a.balance) || 0);
      });
  }, [accounts, searchTerm, ownershipFilter, visibilityFilter, ownership, visibility]);

  const accountListRef = useRef<HTMLDivElement | null>(null);
  useScrollEdgeMask(accountListRef, [isOpen, filteredAccounts.length, searchTerm, ownershipFilter, visibilityFilter]);

  const hasOverrides = Object.keys(classifications).length > 0;
  const hasCustomOwnerColors =
    ownershipColors.saahir !== DEFAULT_OWNERSHIP_COLORS.saahir ||
    ownershipColors.yasmeen !== DEFAULT_OWNERSHIP_COLORS.yasmeen ||
    ownershipColors.joint !== DEFAULT_OWNERSHIP_COLORS.joint;

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={modalRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: BACKDROP_ENTER }}
            exit={{ opacity: 0, transition: EXIT_FAST }}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="Accounts"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_MODAL }}
              exit={{ opacity: 0, scale: 0.96, y: 6, transition: EXIT_FAST }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-lg md:max-w-3xl lg:max-w-4xl shadow-2xl relative text-[var(--pf-ink)] flex flex-col max-h-[90vh] overflow-hidden"
            >
              {/* Compact Single-Line Header with Inline Sync & Bridge Controls */}
              <div className="px-4 sm:px-5 py-3 border-b border-[var(--pf-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-[7px] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4 text-[var(--pf-pos-ink)]" />
                  </div>
                  <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
                    <h2 className="text-sm sm:text-base font-semibold tracking-tight text-[var(--pf-ink)]">
                      Accounts
                    </h2>
                    {accounts.length > 0 && (
                      <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                        {visibleCount} active{hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ''}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <span
                    className="hidden md:inline text-[11px] text-[var(--pf-ink-muted)] font-mono"
                    title={`Last synced: ${syncInfo.formatted} (auto-syncs hourly)`}
                  >
                    Synced {syncInfo.relative}
                  </span>

                  <button
                    type="button"
                    id="modal-sync-btn"
                    onClick={onSync}
                    disabled={isSyncing || isBackfillingHistory}
                    title={`Last synced: ${syncInfo.formatted} · Auto-syncs hourly`}
                    className={clsx(
                      'px-2.5 py-1.5 rounded-[6px] text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                      isSyncing
                        ? 'border-[var(--pf-pos)]/40 bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] cursor-wait'
                        : 'border-[var(--pf-border-strong)] text-[var(--pf-ink)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] disabled:opacity-50'
                    )}
                  >
                    <RefreshCw className={clsx('w-3.5 h-3.5', isSyncing && 'animate-spin text-[var(--pf-pos-ink)]')} />
                    <span>{isSyncing ? 'Syncing…' : 'Sync'}</span>
                  </button>

                  {isSimpleFinConnected && onBackfillHistory && (
                    <button
                      type="button"
                      id="modal-backfill-18m-btn"
                      onClick={onBackfillHistory}
                      disabled={isSyncing || isBackfillingHistory}
                      title="Pull past 18 months of transaction history from SimpleFIN (in 80-day windows)"
                      className={clsx(
                        'px-2.5 py-1.5 rounded-[6px] text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                        isBackfillingHistory
                          ? 'border-[var(--pf-accent)]/40 bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] cursor-wait'
                          : 'border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] disabled:opacity-50'
                      )}
                    >
                      <History className={clsx('w-3.5 h-3.5', isBackfillingHistory && 'animate-spin text-[var(--pf-accent-ink)]')} />
                      <span className="hidden sm:inline">{isBackfillingHistory ? 'Pulling 18M…' : '18M History'}</span>
                      <span className="sm:hidden">{isBackfillingHistory ? '18M…' : '18M'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowBridgePanel((v) => !v);
                      setShowUpdatesPanel(false);
                    }}
                    aria-expanded={showBridgePanel}
                    className={clsx(
                      'px-2.5 py-1.5 rounded-[6px] text-xs font-medium border inline-flex items-center gap-1 transition-colors cursor-pointer',
                      showBridgePanel
                        ? 'border-[var(--pf-accent)]/40 bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]'
                        : 'border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                    )}
                    title="SimpleFIN Bridge bank connection settings"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Bridge</span>
                    <ChevronDown className={clsx('w-3 h-3 transition-transform', showBridgePanel && 'rotate-180')} />
                  </button>

                  {systemUpdate && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowUpdatesPanel((v) => !v);
                        setShowBridgePanel(false);
                      }}
                      aria-expanded={showUpdatesPanel}
                      className={clsx(
                        'px-2.5 py-1.5 rounded-[6px] text-xs font-medium border inline-flex items-center gap-1 transition-colors cursor-pointer relative',
                        showUpdatesPanel
                          ? 'border-[var(--pf-accent)]/40 bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]'
                          : systemUpdate.state?.updateAvailable
                            ? 'border-[var(--pf-pos)]/40 bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                            : 'border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                      )}
                      title="GitHub Auto-Updates & Container Restart"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Updates</span>
                      {systemUpdate.state?.updateAvailable && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-pos)] animate-pulse" />
                      )}
                      <ChevronDown className={clsx('w-3 h-3 transition-transform', showUpdatesPanel && 'rotate-180')} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close modal"
                    className="p-1.5 rounded-[6px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer"
                    title="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Inline Sync Feedback Strip (only when syncing just ran) */}
              {syncFeedback && (
                <div
                  className={clsx(
                    'px-4 sm:px-5 py-2 text-xs flex items-center gap-2 border-b shrink-0',
                    syncFeedback.isError
                      ? 'bg-[var(--pf-neg-bg)] border-[var(--pf-neg)]/25 text-[var(--pf-neg-ink)]'
                      : 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/25 text-[var(--pf-pos-ink)]'
                  )}
                >
                  {syncFeedback.isError ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{syncFeedback.message}</span>
                </div>
              )}

              {/* Collapsible GitHub Auto-Update & Container Restart Drawer */}
              {showUpdatesPanel && systemUpdate && (
                <div className="px-4 sm:px-5 py-3.5 bg-[var(--pf-surface-alt)] border-b border-[var(--pf-border)] space-y-2.5 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-[var(--pf-ink)]">App &amp; GitHub Auto-Updates</span>
                      {systemUpdate.state?.currentCommit && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--pf-surface)] border border-[var(--pf-border)] font-mono text-[10.5px] text-[var(--pf-ink-sec)]">
                          {systemUpdate.state.branch}@{systemUpdate.state.currentCommit}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">
                      {systemUpdate.state?.autoPollEnabled
                        ? `Checks every ${systemUpdate.state.pollIntervalMinutes}m${systemUpdate.state.autoRestartEnabled ? ' · Rebuilds only on new push' : ''}`
                        : 'Manual check mode'}
                    </span>
                  </div>

                  {systemUpdate.state?.currentMessage && (
                    <p className="text-[11px] text-[var(--pf-ink-muted)] truncate">
                      Active: {systemUpdate.state.currentMessage}
                    </p>
                  )}

                  {systemUpdate.state?.lastError && (
                    <div className="p-2 rounded-[6px] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-[var(--pf-neg-ink)] text-[11px] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{systemUpdate.state.lastError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="text-xs">
                      {systemUpdate.isWaitingReconnect || systemUpdate.state?.status === 'updating' || systemUpdate.state?.status === 'restarting' ? (
                        <span className="text-[var(--pf-accent-ink)] font-medium inline-flex items-center gap-1.5">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            {systemUpdate.state?.status === 'restarting'
                              ? 'Restarting container — reloading automatically…'
                              : 'Pulling & rebuilding bundle (zero downtime)…'}
                          </span>
                        </span>
                      ) : systemUpdate.state?.updateAvailable ? (
                        <span className="text-[var(--pf-pos-ink)] font-medium">
                          Update ready: <code className="font-mono">{systemUpdate.state.remoteCommit}</code>
                          {systemUpdate.state.remoteMessage ? ` — ${systemUpdate.state.remoteMessage}` : ''}
                        </span>
                      ) : systemUpdate.state?.gitAvailable ? (
                        <span className="text-[var(--pf-ink-sec)]">
                          Up to date with <code className="font-mono">origin/{systemUpdate.state.branch}</code>
                        </span>
                      ) : (
                        <span className="text-[var(--pf-ink-muted)]">
                          Git remote not initialized in this environment.
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={systemUpdate.onCheckUpdates}
                        disabled={systemUpdate.isChecking || systemUpdate.isWaitingReconnect}
                        className="px-2.5 py-1.5 rounded-[6px] text-xs font-medium border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={clsx('w-3.5 h-3.5', systemUpdate.isChecking && 'animate-spin')} />
                        <span>{systemUpdate.isChecking ? 'Checking…' : 'Check Now'}</span>
                      </button>

                      {systemUpdate.state?.gitAvailable && (
                        <button
                          type="button"
                          onClick={systemUpdate.onApplyUpdate}
                          disabled={systemUpdate.isApplying || systemUpdate.isWaitingReconnect}
                          className={clsx(
                            'px-3 py-1.5 rounded-[6px] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-opacity',
                            systemUpdate.state.updateAvailable
                              ? 'bg-[var(--pf-pos)] text-zinc-950 hover:opacity-90'
                              : 'bg-[var(--pf-accent)] text-[var(--pf-on-accent)] hover:opacity-90'
                          )}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{systemUpdate.state.updateAvailable ? 'Update & Restart' : 'Rebuild'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Collapsible SimpleFIN Bridge Connection Drawer */}
              {showBridgePanel && (
                <div className="px-4 sm:px-5 py-3.5 bg-[var(--pf-surface-alt)] border-b border-[var(--pf-border)] space-y-3 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--pf-ink)]">
                      SimpleFIN Bridge Connection
                    </span>
                    <a
                      href="https://beta-bridge.simplefin.org"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--pf-accent-ink)] hover:underline"
                    >
                      <span>Open SimpleFIN Bridge</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <p className="text-[11px] text-[var(--pf-ink-sec)] leading-relaxed">
                    Link your bank accounts on SimpleFIN Bridge, generate a Setup Token (or copy your Access URL), and paste it below. Keys stay stored locally in your database.
                  </p>
                  <form onSubmit={onSaveSimpleFin} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      id="simplefin-token-input"
                      type="text"
                      aria-label="SimpleFIN Setup Token or Access URL"
                      value={tokenInput}
                      onChange={(e) => onTokenInputChange(e.target.value)}
                      placeholder="Paste SimpleFIN setup token or access URL..."
                      className="flex-1 min-w-0 px-3 py-2 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs font-mono text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
                    />
                    <button
                      type="submit"
                      disabled={isSubmittingToken || !tokenInput.trim()}
                      className={clsx(
                        'px-3.5 py-2 rounded-[6px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-opacity',
                        isSubmittingToken || !tokenInput.trim()
                          ? 'bg-[var(--pf-accent)]/30 text-[var(--pf-ink-muted)] cursor-not-allowed'
                          : 'bg-[var(--pf-accent)] hover:opacity-90 text-[var(--pf-on-accent)] cursor-pointer'
                      )}
                    >
                      {isSubmittingToken ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Connecting…</span>
                        </>
                      ) : (
                        <span>Save &amp; Connect</span>
                      )}
                    </button>
                  </form>
                  {configError && (
                    <div className="p-2.5 rounded-[6px] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-[var(--pf-neg-ink)] text-xs flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{configError}</span>
                    </div>
                  )}
                  {configSuccess && (
                    <div className="p-2.5 rounded-[6px] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)] text-xs flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{configSuccess}</span>
                    </div>
                  )}
                  {isSimpleFinConnected && onBackfillHistory && (
                    <div className="pt-2.5 border-t border-[var(--pf-border)] flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--pf-ink)]">
                          Historical Transaction Backfill (18 Months)
                        </div>
                        <div className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                          {isBackfillingHistory
                            ? 'Fetching 80-day windows from SimpleFIN Bridge…'
                            : lastBackfill?.oldestDate && lastBackfill?.newestDate
                              ? `Last pull: ${lastBackfill.syncedCount.toLocaleString()} txs (${lastBackfill.oldestDate} → ${lastBackfill.newestDate})`
                              : 'Fetches up to 18 months of bank history in 80-day SimpleFIN windows.'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onBackfillHistory}
                        disabled={isSyncing || isBackfillingHistory}
                        className={clsx(
                          'px-3 py-1.5 rounded-[6px] text-xs font-medium border inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer',
                          isBackfillingHistory
                            ? 'border-[var(--pf-accent)]/40 bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] cursor-wait'
                            : 'border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] disabled:opacity-50'
                        )}
                      >
                        <History className={clsx('w-3.5 h-3.5', isBackfillingHistory && 'animate-spin')} />
                        <span>{isBackfillingHistory ? 'Pulling 18M…' : 'Pull Past 18 Months'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Compact Search + Owner Filter & Clickable Color Dots Bar */}
              {accounts.length > 0 && (
                <div className="px-4 sm:px-5 py-2.5 border-b border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/55 flex flex-col md:flex-row md:items-center justify-between gap-2 shrink-0">
                  <div className="relative flex-1 min-w-0 md:max-w-[230px]">
                    <Search className="w-3.5 h-3.5 text-[var(--pf-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      aria-label="Search accounts"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search accounts..."
                      className="w-full pl-8 pr-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {/* Owner Filter Pills with Clickable Color Dots */}
                    <div className="inline-flex flex-wrap items-center gap-0.5 bg-[var(--pf-surface)] p-0.5 border border-[var(--pf-border)] rounded-[7px]">
                      <button
                        type="button"
                        onClick={() => setOwnershipFilter('all')}
                        className={clsx(
                          'px-2 py-1 rounded-[5px] text-[11px] font-medium transition-colors cursor-pointer',
                          ownershipFilter === 'all'
                            ? 'bg-[var(--pf-active-bg)] text-[var(--pf-ink)] font-semibold'
                            : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                        )}
                      >
                        All <span className="opacity-70">{ownerCounts.all}</span>
                      </button>

                      {OWNER_ORDER.map((own) => {
                        const cfg = OWNERSHIP_CONFIG[own];
                        const isActive = ownershipFilter === own;
                        const isColorOpen = colorPopover?.owner === own;
                        return (
                          <div
                            key={own}
                            className={clsx(
                              'inline-flex items-center rounded-[5px] border transition-colors',
                              isActive ? cfg.activeClass : 'border-transparent text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                            )}
                          >
                            <button
                              type="button"
                              onClick={(e) => handleOpenColorPopover(own, e)}
                              aria-label={`Change ${cfg.label} color`}
                              aria-expanded={isColorOpen}
                              title={`Click to change ${cfg.label}'s color`}
                              className="pl-1.5 pr-1 py-1 inline-flex items-center justify-center cursor-pointer group"
                            >
                              <span
                                style={{ backgroundColor: `var(--pf-owner-${own})` }}
                                className={clsx(
                                  'w-3 h-3 rounded-full border transition-transform group-hover:scale-125',
                                  isActive ? 'border-white/70' : 'border-white/25',
                                  isColorOpen && 'ring-2 ring-[var(--pf-ink)] ring-offset-1 ring-offset-[var(--pf-surface)] scale-115'
                                )}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => setOwnershipFilter(isActive ? 'all' : own)}
                              className="pr-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                              title={`Filter by ${cfg.label}`}
                            >
                              <span>{cfg.label}</span>
                              <span className="hidden sm:inline opacity-75 ml-1">{ownerCounts[own]}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Visibility Filter */}
                    {hiddenCount > 0 && (
                      <div className="inline-flex items-center gap-0.5 bg-[var(--pf-surface)] p-0.5 border border-[var(--pf-border)] rounded-[7px]">
                        {(['all', 'visible', 'hidden'] as const).map((vf) => (
                          <button
                            key={vf}
                            type="button"
                            onClick={() => setVisibilityFilter(vf)}
                            className={clsx(
                              'px-2 py-1 rounded-[5px] text-[11px] font-medium capitalize transition-colors cursor-pointer',
                              visibilityFilter === vf
                                ? 'bg-[var(--pf-active-bg)] text-[var(--pf-ink)] font-semibold'
                                : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                            )}
                          >
                            {vf}
                          </button>
                        ))}
                      </div>
                    )}

                    {hasOverrides && (
                      <button
                        type="button"
                        onClick={onResetClassifications}
                        title="Reset custom tab categories to auto-detected defaults"
                        className="p-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:border-[var(--pf-border-strong)] transition-colors cursor-pointer"
                        aria-label="Reset Auto-Detect categories"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Read-First Account List + Click-to-Expand Inline Row Editor */}
              <div ref={accountListRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--pf-border)] card-scroll-container pf-scroll-fade-y">
                {accounts.length === 0 ? (
                  <div className="pf-content-fade py-12 px-6 text-center text-xs text-[var(--pf-ink-muted)]">
                    <Wallet className="w-8 h-8 mx-auto mb-2.5 opacity-50" />
                    <p className="text-sm font-medium text-[var(--pf-ink)]">No bank accounts connected yet</p>
                    <p className="mt-1 max-w-sm mx-auto">
                      Paste your SimpleFIN Setup Token above to sync your checking, savings, investment, retirement, and credit accounts.
                    </p>
                  </div>
                ) : filteredAccounts.length === 0 ? (
                  <div className="pf-content-fade py-10 px-6 text-center text-xs text-[var(--pf-ink-muted)]">
                    <AlertCircle className="w-7 h-7 mx-auto mb-2 opacity-60" />
                    <p className="font-medium text-[var(--pf-ink)]">No matching accounts</p>
                    <p className="mt-0.5">Try clearing your search or owner filter.</p>
                  </div>
                ) : (
                  filteredAccounts.map((account) => {
                    const currentCategory = getAccountCategory(account, classifications);
                    const isOverridden = Boolean(classifications[account.id]);
                    const isHidden = isAccountHidden(account, visibility);
                    const currentOwner = getAccountOwnership(account, ownership);
                    const ownerCfg = OWNERSHIP_CONFIG[currentOwner];
                    const catShort = CATEGORIES.find((c) => c.id === currentCategory)?.shortLabel || 'Cash';
                    const isExpanded = expandedAccountId === account.id;
                    const bal = Number(account.balance) || 0;
                    const isDebtBal = bal < 0 || currentCategory === 'credit_card' || currentCategory === 'loan_debt';
                    const formattedBal = `${bal < 0 ? '-' : ''}$${Math.abs(bal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                    const nameDirty = isExpanded && draftName.trim().length > 0 && draftName.trim() !== account.name;

                    return (
                      <div key={account.id} className={clsx(isHidden && 'opacity-60 hover:opacity-100 transition-opacity')}>
                        {/* Summary Row */}
                        <button
                          type="button"
                          onClick={() => handleToggleExpand(account)}
                          aria-expanded={isExpanded}
                          className={clsx(
                            'w-full text-left px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2.5 sm:gap-3 transition-colors cursor-pointer',
                            isExpanded ? 'bg-[var(--pf-surface-alt)]/75' : 'hover:bg-[var(--pf-surface-alt)]/45'
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span
                              style={{ backgroundColor: `var(--pf-owner-${currentOwner})` }}
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex items-baseline gap-1.5 flex-1">
                              <span className="text-xs sm:text-[13px] font-medium text-[var(--pf-ink)] truncate">
                                {account.name}
                              </span>
                              {account.orgName && (
                                <span className="hidden sm:inline text-[11px] text-[var(--pf-ink-muted)] truncate shrink-0 max-w-[160px]">
                                  · {account.orgName}
                                </span>
                              )}
                              {isHidden && (
                                <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border border-[var(--pf-neg)]/25 shrink-0">
                                  Hidden
                                </span>
                              )}
                              {isOverridden && (
                                <span className="hidden md:inline text-[9.5px] font-medium px-1.5 py-0.5 rounded bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] shrink-0">
                                  Custom
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                            <OwnerBadge owner={currentOwner} size="compact" label={ownerCfg.label} />

                            <span className="hidden sm:inline text-[11px] text-[var(--pf-ink-muted)] w-20 text-right truncate">
                              {catShort}
                            </span>

                            <span
                              className={clsx(
                                'font-mono text-xs font-semibold tabular-nums text-right min-w-[76px] sm:min-w-[96px]',
                                isDebtBal ? 'text-[var(--pf-neg-ink)]' : 'text-[var(--pf-pos-ink)]'
                              )}
                            >
                              {formattedBal}
                            </span>

                            <ChevronDown
                              className={clsx(
                                'w-3.5 h-3.5 text-[var(--pf-ink-muted)] transition-transform duration-150 shrink-0',
                                isExpanded && 'rotate-180 text-[var(--pf-ink)]'
                              )}
                            />
                          </div>
                        </button>

                        {/* Expanded Inline Row Editor */}
                        <CollapsibleTray isOpen={isExpanded}>
                          <div className="px-4 sm:px-5 py-3 bg-[var(--pf-surface-alt)]/55 border-t border-[var(--pf-border)] flex flex-wrap items-center gap-x-4 gap-y-2.5 text-xs">
                            {/* Inline Rename */}
                            <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
                              <label
                                htmlFor={`rename-${account.id}`}
                                className="text-[11px] text-[var(--pf-ink-muted)] shrink-0"
                              >
                                Name
                              </label>
                              <input
                                id={`rename-${account.id}`}
                                type="text"
                                aria-label="Rename account"
                                value={draftName}
                                onChange={(e) => setDraftName(e.target.value)}
                                onBlur={() => handleCommitRename(account)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleCommitRename(account);
                                  }
                                  if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    setDraftName(account.name || '');
                                  }
                                }}
                                className="px-2.5 py-1 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] focus:border-[var(--pf-accent)] rounded-[6px] text-xs font-medium text-[var(--pf-ink)] focus:outline-none w-full sm:w-52"
                                placeholder="Account name..."
                              />
                              {nameDirty && (
                                <button
                                  type="button"
                                  onClick={() => handleCommitRename(account)}
                                  aria-label="Save account name"
                                  className="p-1 rounded-[5px] bg-[var(--pf-accent)] text-[var(--pf-on-accent)] hover:opacity-90 cursor-pointer shrink-0"
                                  title="Save name"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Owner 3-Way Toggle */}
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-[var(--pf-ink-muted)]">Owner</span>
                              <div
                                className="inline-flex items-center gap-0.5 bg-[var(--pf-surface)] p-0.5 border border-[var(--pf-border)] rounded-[6px]"
                                role="group"
                                aria-label={`Ownership for ${account.name}`}
                              >
                                {OWNER_ORDER.map((own) => {
                                  const active = currentOwner === own;
                                  const cfg = OWNERSHIP_CONFIG[own];
                                  const IconComp = own === 'joint' ? Users : User;
                                  return (
                                    <button
                                      key={own}
                                      type="button"
                                      onClick={() => onUpdateOwnership(account.id, own)}
                                      className={clsx(
                                        'px-2 py-1 rounded-[5px] text-[11px] inline-flex items-center gap-1 border transition-colors cursor-pointer whitespace-nowrap',
                                        active
                                          ? cfg.activeClass
                                          : 'border-transparent text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                                      )}
                                    >
                                      <IconComp className="w-3 h-3 shrink-0" />
                                      <span>{cfg.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Tab Category Dropdown */}
                            <div className="flex items-center gap-1.5">
                              <label
                                htmlFor={`cat-${account.id}`}
                                className="text-[11px] text-[var(--pf-ink-muted)]"
                              >
                                Tab
                              </label>
                              <select
                                id={`cat-${account.id}`}
                                aria-label={`Category for ${account.name}`}
                                value={currentCategory}
                                onChange={(e) => onUpdateClassification(account.id, e.target.value as AccountCategory)}
                                className="px-2.5 py-1 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)] cursor-pointer"
                              >
                                {CATEGORIES.map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* Show / Hide Button */}
                            <button
                              type="button"
                              onClick={() => onUpdateVisibility(account.id, !isHidden)}
                              className={clsx(
                                'sm:ml-auto px-2.5 py-1 rounded-[6px] text-[11px] font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                                isHidden
                                  ? 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)]'
                                  : 'bg-[var(--pf-surface)] border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-neg-ink)] hover:border-[var(--pf-neg)]/35'
                              )}
                            >
                              {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              <span>{isHidden ? 'Show on Dashboard' : 'Hide'}</span>
                            </button>
                          </div>
                        </CollapsibleTray>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Compact Footer */}
              <div className="px-4 sm:px-5 py-2.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-3 shrink-0 bg-[var(--pf-surface)]">
                <span className="text-[11px] text-[var(--pf-ink-muted)] truncate">
                  Click any row to edit · Click owner color dots above to customize colors
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-[6px] bg-[var(--pf-accent)] hover:opacity-90 text-[var(--pf-on-accent)] text-xs font-semibold transition-opacity cursor-pointer shrink-0"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Portal-Mounted Owner Color Swatch Popover (zero clipping inside modal) */}
      {colorPopover &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ left: colorPopover.left, top: colorPopover.top }}
            className="fixed z-[60] w-[252px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-menu)] shadow-2xl p-3 space-y-2.5 text-[var(--pf-ink)]"
            role="dialog"
            aria-label={`${OWNERSHIP_CONFIG[colorPopover.owner].label} color picker`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <span
                  style={{ backgroundColor: `var(--pf-owner-${colorPopover.owner})` }}
                  className="w-2.5 h-2.5 rounded-full"
                />
                <span>{OWNERSHIP_CONFIG[colorPopover.owner].label} Color</span>
              </span>
              {hasCustomOwnerColors && (
                <button
                  type="button"
                  onClick={() => {
                    onResetOwnershipColors();
                    setColorPopover(null);
                  }}
                  className="text-[10.5px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                  title="Reset all person colors to default"
                >
                  Reset
                </button>
              )}
            </div>

            <div
              className="grid grid-cols-4 gap-1.5"
              role="radiogroup"
              aria-label={`Color for ${OWNERSHIP_CONFIG[colorPopover.owner].label}`}
            >
              {OWNERSHIP_COLOR_PALETTE.map((token) => {
                const isChosen = ownershipColors[colorPopover.owner] === token.id;
                const swatchHex = colorMode === 'light' ? token.light.solid : token.dark.solid;
                const checkColor = colorMode === 'light' ? token.light.onSolid : token.dark.onSolid;

                return (
                  <button
                    key={token.id}
                    type="button"
                    role="radio"
                    aria-checked={isChosen}
                    aria-label={`${OWNERSHIP_CONFIG[colorPopover.owner].label}: ${token.label}`}
                    title={token.label}
                    onClick={() => {
                      onUpdateOwnershipColor(colorPopover.owner, token.id);
                      setColorPopover(null);
                    }}
                    className="flex flex-col items-center gap-1 py-1.5 px-1 rounded-[6px] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer"
                  >
                    <span
                      style={{ backgroundColor: swatchHex }}
                      className={clsx(
                        'w-6 h-6 rounded-full flex items-center justify-center transition-transform',
                        isChosen && 'ring-2 ring-[var(--pf-ink)] ring-offset-2 ring-offset-[var(--pf-surface)] scale-105'
                      )}
                    >
                      {isChosen && <Check className="w-3.5 h-3.5" style={{ color: checkColor }} />}
                    </span>
                    <span className="text-[10px] text-[var(--pf-ink-muted)] leading-snug whitespace-nowrap">
                      {token.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
