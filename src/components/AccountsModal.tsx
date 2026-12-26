import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Fingerprint,
  Lock,
  Trash2,
  DatabaseBackup,
  LogOut,
  Plus,
} from 'lucide-react';
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser';
import clsx from 'clsx';
import { SPRING_MODAL, BACKDROP_ENTER, EXIT_FAST } from '../lib/motionConfig';
import { CollapsibleTray } from './MotionPrimitives';
import { useScrollEdgeMask } from '../hooks/useScrollEdgeMask';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useAuth } from './AuthGate';
import {
  AccountCategory,
  AccountClassificationMap,
  AccountVisibilityMap,
  AccountOwnershipMap,
  AccountOwnership,
  OwnerProfiles,
  OwnershipColorId,
  OwnershipColorMap,
  OWNERSHIP_CONFIG,
  OWNERSHIP_COLOR_PALETTE,
  DEFAULT_OWNERSHIP_COLORS,
  DEFAULT_OWNER_PROFILES,
  getOwnerDisplayName,
  getAccountCategory,
  isAccountHidden,
  getAccountOwnership,
} from '../lib/accountClassification';
import { OwnerBadge } from './cards/CardPrimitives';

interface StoredPasskey {
  id: string;
  name: string;
  deviceType?: string | null;
  backedUp?: boolean;
  createdAt: number;
  lastUsedAt?: number | null;
}

export interface SyncTimestampInfo {
  formatted: string;
  relative: string;
  isStale?: boolean;
}

export interface AccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: any[];
  classifications: AccountClassificationMap;
  visibility?: AccountVisibilityMap;
  ownership?: AccountOwnershipMap;
  ownershipColors: OwnershipColorMap;
  ownerProfiles?: OwnerProfiles;
  colorMode: 'dark' | 'light';
  onUpdateClassification: (accountId: string, category: AccountCategory) => void;
  onUpdateVisibility: (accountId: string, isHidden: boolean) => void;
  onUpdateOwnership: (accountId: string, ownership: AccountOwnership) => void;
  onUpdateOwnershipColor: (owner: AccountOwnership, colorId: OwnershipColorId) => void;
  onUpdateOwnerProfiles?: (profiles: OwnerProfiles) => void;
  onResetOwnershipColors: () => void;
  onResetClassifications: () => void;
  onUpdateAccountName: (accountId: string, newName: string) => void;
  // Sync & SimpleFIN Connection props
  isSimpleFinConnected: boolean;
  syncInfo: SyncTimestampInfo;
  isSyncing: boolean;
  onSync: () => void;
  isBackfillingHistory?: boolean;
  syncFeedback: { message: string; isError?: boolean } | null;
  tokenInput: string;
  onTokenInputChange: (val: string) => void;
  onSaveSimpleFin: (e: React.FormEvent) => void;
  isSubmittingToken: boolean;
  configError: string | null;
  configSuccess: string | null;
  initialDrawer?: null | 'bridge' | 'profiles' | 'security' | 'manual';
  onDataUpdated?: () => void;
}

type ManualAccountKind = 'real_estate' | 'rsu_equity' | 'vehicle' | 'hsa_529' | 'cash' | 'credit' | 'loan';

const MANUAL_KIND_OPTIONS: Array<{ id: ManualAccountKind; label: string }> = [
  { id: 'real_estate', label: 'Real Estate' },
  { id: 'rsu_equity', label: 'RSU / Private Equity' },
  { id: 'vehicle', label: 'Vehicle' },
  { id: 'hsa_529', label: 'HSA / 529' },
  { id: 'cash', label: 'Cash Reserve' },
  { id: 'credit', label: 'Credit Card' },
  { id: 'loan', label: 'Loan / Debt' },
];

const CATEGORIES: { id: AccountCategory; shortLabel: string; label: string }[] = [
  { id: 'cash', shortLabel: 'Cash', label: 'Cash (Checking / Savings)' },
  { id: 'investment_taxable', shortLabel: 'Investments', label: 'Investments (Taxable)' },
  { id: 'investment_retirement', shortLabel: 'Retirement', label: 'Retirement (401k / IRA)' },
  { id: 'credit_card', shortLabel: 'Credit', label: 'Credit Card (Spending)' },
  { id: 'loan_debt', shortLabel: 'Debt', label: 'Loan / Debt (Liabilities)' },
];

const OWNER_ORDER: readonly AccountOwnership[] = ['primary', 'partner', 'joint'] as const;

export const AccountsModal: React.FC<AccountsModalProps> = ({
  isOpen,
  onClose,
  initialDrawer = null,
  onDataUpdated,
  accounts,
  classifications,
  visibility = {},
  ownership = {},
  ownershipColors,
  ownerProfiles = DEFAULT_OWNER_PROFILES,
  colorMode,
  onUpdateClassification,
  onUpdateVisibility,
  onUpdateOwnership,
  onUpdateOwnershipColor,
  onUpdateOwnerProfiles,
  onResetOwnershipColors,
  onResetClassifications,
  onUpdateAccountName,
  isSimpleFinConnected,
  syncInfo,
  isSyncing,
  onSync,
  isBackfillingHistory = false,
  syncFeedback,
  tokenInput,
  onTokenInputChange,
  onSaveSimpleFin,
  isSubmittingToken,
  configError,
  configSuccess,
}) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const { authStatus, refreshAuthStatus, lockApp, lockAllDevices } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | AccountOwnership>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [expandedAccountId, setExpandedAccountId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftManualBalance, setDraftManualBalance] = useState('');
  const [draftManualDate, setDraftManualDate] = useState('');
  const [manualSaving, setManualSaving] = useState(false);
  const [manualNotice, setManualNotice] = useState<{ message: string; isError?: boolean } | null>(null);
  const [newManualName, setNewManualName] = useState('');
  const [newManualKind, setNewManualKind] = useState<ManualAccountKind>('real_estate');
  const [newManualBalance, setNewManualBalance] = useState('');
  const [newManualOrg, setNewManualOrg] = useState('');
  const [newManualDate, setNewManualDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [activeDrawer, setActiveDrawer] = useState<null | 'bridge' | 'profiles' | 'security' | 'manual'>(initialDrawer);
  const [showToken, setShowToken] = useState(false);

  useEffect(() => {
    if (isOpen && initialDrawer) {
      setActiveDrawer(initialDrawer);
    }
  }, [isOpen, initialDrawer]);

  // Household Profiles local draft state
  const [primaryNameDraft, setPrimaryNameDraft] = useState(ownerProfiles.primaryName);
  const [partnerNameDraft, setPartnerNameDraft] = useState(ownerProfiles.partnerName);
  const [jointNameDraft, setJointNameDraft] = useState(ownerProfiles.jointName);
  const [primaryKeywordsDraft, setPrimaryKeywordsDraft] = useState(ownerProfiles.primaryPayrollKeywords.join(', '));
  const [partnerKeywordsDraft, setPartnerKeywordsDraft] = useState(ownerProfiles.partnerPayrollKeywords.join(', '));
  const [profilesSavedNotice, setProfilesSavedNotice] = useState<string | null>(null);

  // Security & Biometric Passkeys state
  const [passkeys, setPasskeys] = useState<StoredPasskey[]>([]);
  const [isLoadingPasskeys, setIsLoadingPasskeys] = useState(false);
  const [deviceNameInput, setDeviceNameInput] = useState('');
  const [isRegisteringPasskey, setIsRegisteringPasskey] = useState(false);
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [securityNotice, setSecurityNotice] = useState<{ message: string; isError?: boolean } | null>(null);

  const toggleDrawer = (drawer: 'bridge' | 'profiles' | 'security' | 'manual') => {
    setActiveDrawer((prev) => (prev === drawer ? null : drawer));
  };

  const handleCreateManualAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newManualName.trim();
    const parsedBal = Number(newManualBalance);
    if (!trimmedName || !Number.isFinite(parsedBal) || manualSaving) return;
    setManualSaving(true);
    setManualNotice(null);
    try {
      const res = await fetch('/api/accounts/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          balance: parsedBal,
          manualKind: newManualKind,
          orgName: newManualOrg.trim() || undefined,
          valuationDate: newManualDate || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setManualNotice({ message: data?.error || 'Could not add manual account.', isError: true });
        return;
      }
      setNewManualName('');
      setNewManualBalance('');
      setNewManualOrg('');
      setManualNotice({ message: `Added manual account "${trimmedName}".` });
      onDataUpdated?.();
    } catch {
      setManualNotice({ message: 'Network error adding manual account.', isError: true });
    } finally {
      setManualSaving(false);
    }
  };

  const handleUpdateManualAccount = async (accountId: string) => {
    const parsedBal = Number(draftManualBalance);
    if (!Number.isFinite(parsedBal) || manualSaving) return;
    setManualSaving(true);
    setManualNotice(null);
    try {
      const res = await fetch(`/api/accounts/manual/${encodeURIComponent(accountId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          balance: parsedBal,
          name: draftName.trim() || undefined,
          valuationDate: draftManualDate || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setManualNotice({ message: data?.error || 'Could not update manual valuation.', isError: true });
        return;
      }
      setManualNotice({ message: 'Updated valuation and recorded balance snapshot.' });
      onDataUpdated?.();
    } catch {
      setManualNotice({ message: 'Network error updating manual account.', isError: true });
    } finally {
      setManualSaving(false);
    }
  };

  const handleDeleteManualAccount = async (accountId: string, accountName: string) => {
    if (manualSaving) return;
    setManualSaving(true);
    setManualNotice(null);
    try {
      const res = await fetch(`/api/accounts/manual/${encodeURIComponent(accountId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setManualNotice({ message: data?.error || `Could not delete "${accountName}".`, isError: true });
        return;
      }
      setExpandedAccountId(null);
      setManualNotice({ message: `Deleted manual account "${accountName}".` });
      onDataUpdated?.();
    } catch {
      setManualNotice({ message: 'Network error deleting manual account.', isError: true });
    } finally {
      setManualSaving(false);
    }
  };

  // Sync profile drafts whenever stored ownerProfiles changes
  useEffect(() => {
    setPrimaryNameDraft(ownerProfiles.primaryName);
    setPartnerNameDraft(ownerProfiles.partnerName);
    setJointNameDraft(ownerProfiles.jointName);
    setPrimaryKeywordsDraft(ownerProfiles.primaryPayrollKeywords.join(', '));
    setPartnerKeywordsDraft(ownerProfiles.partnerPayrollKeywords.join(', '));
  }, [ownerProfiles]);

  const loadPasskeys = useCallback(async () => {
    setIsLoadingPasskeys(true);
    try {
      const res = await fetch('/api/auth/passkeys', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setPasskeys(Array.isArray(data.passkeys) ? data.passkeys : []);
      }
    } catch {
      // Ignore network hiccup
    } finally {
      setIsLoadingPasskeys(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && activeDrawer === 'security') {
      void loadPasskeys();
    }
  }, [isOpen, activeDrawer, loadPasskeys]);

  const handleRegisterPasskey = async () => {
    setSecurityNotice(null);
    if (!browserSupportsWebAuthn()) {
      setSecurityNotice({ message: 'This browser does not support WebAuthn biometrics.', isError: true });
      return;
    }
    if (authStatus && !authStatus.passkeySupportedOrigin) {
      setSecurityNotice({
        message:
          authStatus.passkeyUnsupportedReason ||
          'Open the dashboard over your Tailscale HTTPS URL (*.ts.net) or localhost to register biometrics.',
        isError: true,
      });
      return;
    }

    setIsRegisteringPasskey(true);
    try {
      const optRes = await fetch('/api/auth/passkeys/register/options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const optData = await optRes.json().catch(() => ({}));
      if (!optRes.ok || !optData.options || !optData.challengeId) {
        throw new Error(optData.error || 'Unable to start biometric registration.');
      }

      const attestation = await startRegistration({ optionsJSON: optData.options });

      const verifyRes = await fetch('/api/auth/passkeys/register/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: optData.challengeId,
          response: attestation,
          name: deviceNameInput.trim() || undefined,
        }),
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || !verifyData.verified) {
        throw new Error(verifyData.error || 'Biometric verification failed.');
      }

      setDeviceNameInput('');
      setSecurityNotice({
        message: `Biometrics enabled for "${verifyData.passkey?.name || 'this device'}".`,
      });
      await Promise.all([loadPasskeys(), refreshAuthStatus()]);
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Biometric enrollment was canceled or timed out.'
          : err?.message || 'Could not enable biometrics on this device.';
      setSecurityNotice({ message: msg, isError: true });
    } finally {
      setIsRegisteringPasskey(false);
    }
  };

  const handleRevokePasskey = async (id: string) => {
    setSecurityNotice(null);
    try {
      const res = await fetch(`/api/auth/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Unable to remove passkey.');
      setPasskeys((prev) => prev.filter((p) => p.id !== id));
      setSecurityNotice({ message: 'Biometric passkey revoked.' });
      await refreshAuthStatus();
    } catch (err: any) {
      setSecurityNotice({ message: err?.message || 'Failed to revoke passkey.', isError: true });
    }
  };

  const handleCreateEncryptedBackup = async () => {
    setSecurityNotice(null);
    setIsCreatingBackup(true);
    try {
      const res = await fetch('/api/backup', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Backup failed.');
      }
      setSecurityNotice({ message: `Encrypted backup saved (${data.filename || 'AES-256-GCM'}).` });
    } catch (err: any) {
      setSecurityNotice({ message: err?.message || 'Backup failed.', isError: true });
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const handleSaveProfiles = (e: React.FormEvent) => {
    e.preventDefault();
    const parseKw = (raw: string) =>
      raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

    onUpdateOwnerProfiles?.({
      primaryName: primaryNameDraft.trim() || DEFAULT_OWNER_PROFILES.primaryName,
      partnerName: partnerNameDraft.trim() || DEFAULT_OWNER_PROFILES.partnerName,
      jointName: jointNameDraft.trim() || DEFAULT_OWNER_PROFILES.jointName,
      primaryPayrollKeywords: parseKw(primaryKeywordsDraft),
      partnerPayrollKeywords: parseKw(partnerKeywordsDraft),
    });
    setProfilesSavedNotice('Saved locally to your NAS SQLite database.');
    if (profilesNoticeTimerRef.current !== null) {
      window.clearTimeout(profilesNoticeTimerRef.current);
    }
    profilesNoticeTimerRef.current = window.setTimeout(() => {
      profilesNoticeTimerRef.current = null;
      setProfilesSavedNotice(null);
    }, 3000);
  };

  const profilesNoticeTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (profilesNoticeTimerRef.current !== null) {
        window.clearTimeout(profilesNoticeTimerRef.current);
      }
    };
  }, []);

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
      setActiveDrawer('bridge');
    }
  }, [isOpen, isSimpleFinConnected, accounts.length]);

  // Only auto-close the Bridge drawer on a fresh false -> true connection transition so connected users can still open Bridge to rotate tokens
  const prevSimpleFinConnectedRef = useRef<boolean>(isSimpleFinConnected);
  useEffect(() => {
    if (!prevSimpleFinConnectedRef.current && isSimpleFinConnected && activeDrawer === 'bridge') {
      setActiveDrawer(null);
    }
    prevSimpleFinConnectedRef.current = isSimpleFinConnected;
  }, [isSimpleFinConnected, activeDrawer]);

  // Close color popover on outside click, Escape, scroll, or viewport resize
  useEffect(() => {
    if (!colorPopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setColorPopover(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setColorPopover(null);
      }
    };
    const handleViewportShift = () => setColorPopover(null);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc, true);
    window.addEventListener('resize', handleViewportShift);
    window.addEventListener('scroll', handleViewportShift, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc, true);
      window.removeEventListener('resize', handleViewportShift);
      window.removeEventListener('scroll', handleViewportShift, true);
    };
  }, [colorPopover]);

  // Close popover & wipe sensitive token draft when modal closes
  useEffect(() => {
    if (!isOpen) {
      setColorPopover(null);
      setExpandedAccountId(null);
      setShowToken(false);
      setSecurityNotice(null);
      setProfilesSavedNotice(null);
      setManualNotice(null);
      if (tokenInput) {
        onTokenInputChange('');
      }
    }
  }, [isOpen, tokenInput, onTokenInputChange]);

  const handleToggleExpand = (account: any) => {
    if (expandedAccountId === account.id) {
      setExpandedAccountId(null);
      setDraftName('');
      setDraftManualBalance('');
      setDraftManualDate('');
    } else {
      setExpandedAccountId(account.id);
      setDraftName(account.name || '');
      setDraftManualBalance(String(Number(account.balance) || 0));
      setDraftManualDate(
        account.valuationUpdatedAt
          ? String(account.valuationUpdatedAt).slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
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
      primary: accounts.filter((a) => getAccountOwnership(a, ownership) === 'primary').length,
      partner: accounts.filter((a) => getAccountOwnership(a, ownership) === 'partner').length,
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
    ownershipColors.primary !== DEFAULT_OWNERSHIP_COLORS.primary ||
    ownershipColors.partner !== DEFAULT_OWNERSHIP_COLORS.partner ||
    ownershipColors.joint !== DEFAULT_OWNERSHIP_COLORS.joint;

  const showBridgePanel = activeDrawer === 'bridge';
  const showProfilesPanel = activeDrawer === 'profiles';
  const showSecurityPanel = activeDrawer === 'security';
  const showManualPanel = activeDrawer === 'manual';

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={modalRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: BACKDROP_ENTER }}
            exit={{ opacity: 0, transition: EXIT_FAST }}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm z-[95] flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Accounts"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_MODAL }}
              exit={{ opacity: 0, scale: 0.96, y: 6, transition: EXIT_FAST }}
              onMouseDown={(e) => e.stopPropagation()}
              className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-lg md:max-w-3xl lg:max-w-4xl shadow-2xl relative text-[var(--pf-ink)] flex flex-col max-h-[90dvh] overflow-hidden"
            >
              {/* Clean Responsive Header: Title + Close pinned row 1 on mobile; inline Sync, Manual, Bridge, Profiles & Security controls */}
              <div className="px-4 sm:px-5 py-3 border-b border-[var(--pf-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0 order-1">
                  <div className="w-8 h-8 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 flex items-center justify-center shrink-0">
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

                <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0 order-3 sm:order-2 flex-wrap">
                  <span
                    className="hidden lg:inline text-[11px] text-[var(--pf-ink-muted)] font-mono"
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
                      'px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-[var(--pf-radius-btn)] text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                      isSyncing
                        ? 'border-[var(--pf-pos)]/40 bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] cursor-wait'
                        : 'border-[var(--pf-border-strong)] text-[var(--pf-ink)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] disabled:opacity-50'
                    )}
                  >
                    <RefreshCw className={clsx('w-3.5 h-3.5', isSyncing && 'animate-spin text-[var(--pf-pos-ink)]')} />
                    <span>{isSyncing ? 'Syncing…' : 'Sync'}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleDrawer('manual')}
                      aria-expanded={showManualPanel}
                      aria-label="Add manual asset or liability account"
                      className={clsx(
                        'px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-[var(--pf-radius-btn)] text-xs font-medium border inline-flex items-center gap-1 transition-colors cursor-pointer',
                        showManualPanel
                          ? 'border-[var(--pf-pos)]/40 bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                          : 'border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                      )}
                      title="Add manual Real Estate, RSU, Vehicle, Cash, or Loan account"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Manual</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleDrawer('bridge')}
                      aria-expanded={showBridgePanel}
                      aria-label={isSimpleFinConnected ? 'Reconnect or rotate SimpleFIN Bridge token' : 'Connect SimpleFIN Bridge'}
                      className={clsx(
                        'px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-[var(--pf-radius-btn)] text-xs font-medium border inline-flex items-center gap-1 transition-colors cursor-pointer',
                        showBridgePanel
                          ? 'border-[var(--pf-accent)]/40 bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]'
                          : 'border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                      )}
                      title={isSimpleFinConnected ? 'Rotate or reconnect SimpleFIN Bridge token' : 'SimpleFIN Bridge bank connection settings'}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Bridge</span>
                      <ChevronDown className={clsx('w-3 h-3 transition-transform', showBridgePanel && 'rotate-180')} />
                    </button>

                    {onUpdateOwnerProfiles && (
                      <button
                        type="button"
                        onClick={() => toggleDrawer('profiles')}
                        aria-expanded={showProfilesPanel}
                        aria-label="Household member profiles"
                        className={clsx(
                          'px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-[var(--pf-radius-btn)] text-xs font-medium border inline-flex items-center gap-1 transition-colors cursor-pointer',
                          showProfilesPanel
                            ? 'border-[var(--pf-accent)]/40 bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]'
                            : 'border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                        )}
                        title="Customize Household Member Names & Payroll Matching (stored locally in SQLite)"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Profiles</span>
                        <ChevronDown className={clsx('w-3 h-3 transition-transform', showProfilesPanel && 'rotate-180')} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleDrawer('security')}
                      aria-expanded={showSecurityPanel}
                      aria-label="Vault security and biometrics"
                      className={clsx(
                        'px-2.5 py-1.5 min-h-[36px] sm:min-h-0 rounded-[var(--pf-radius-btn)] text-xs font-medium border inline-flex items-center gap-1 transition-colors cursor-pointer relative',
                        showSecurityPanel
                          ? 'border-[var(--pf-accent)]/40 bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]'
                          : 'border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)]'
                      )}
                      title="Biometric Passkeys, Encryption, Backups & Lock Vault"
                    >
                      <Fingerprint className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Security</span>
                      {authStatus?.passkeyCount ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-pos)]" title="Biometric passkey enrolled" />
                      ) : null}
                      <ChevronDown className={clsx('w-3 h-3 transition-transform', showSecurityPanel && 'rotate-180')} />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="order-2 sm:order-3 p-2 sm:p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-[var(--pf-radius-btn)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer shrink-0"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Inline Manual Account Notice */}
              {manualNotice && (
                <div
                  role={manualNotice.isError ? 'alert' : 'status'}
                  className={clsx(
                    'px-4 sm:px-5 py-2 text-xs flex items-center justify-between gap-2 border-b shrink-0',
                    manualNotice.isError
                      ? 'bg-[var(--pf-neg-bg)] border-[var(--pf-neg)]/25 text-[var(--pf-neg-ink)]'
                      : 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/25 text-[var(--pf-pos-ink)]'
                  )}
                >
                  <span>{manualNotice.message}</span>
                  <button
                    type="button"
                    aria-label="Dismiss notice"
                    onClick={() => setManualNotice(null)}
                    className="p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Collapsible Add Manual Account Drawer */}
              {showManualPanel && (
                <form
                  onSubmit={handleCreateManualAccount}
                  className="px-4 sm:px-5 py-3.5 bg-[var(--pf-surface-alt)] border-b border-[var(--pf-border)] space-y-2.5 shrink-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--pf-ink)]">Add Manual Asset or Liability</span>
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">
                      Stored locally in SQLite with balance history snapshots.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                    <input
                      type="text"
                      required
                      aria-label="Manual account name"
                      value={newManualName}
                      onChange={(e) => setNewManualName(e.target.value)}
                      placeholder="Account name (e.g. Primary Home, Rivian, RSUs)"
                      className="sm:col-span-4 px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)]"
                    />
                    <select
                      aria-label="Manual account type"
                      value={newManualKind}
                      onChange={(e) => setNewManualKind(e.target.value as ManualAccountKind)}
                      className="sm:col-span-3 px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)]"
                    >
                      {MANUAL_KIND_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      required
                      step="any"
                      aria-label="Current balance or valuation"
                      value={newManualBalance}
                      onChange={(e) => setNewManualBalance(e.target.value)}
                      placeholder="Balance ($)"
                      className="sm:col-span-2 px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)] tabular-nums"
                    />
                    <input
                      type="date"
                      aria-label="Valuation date"
                      value={newManualDate}
                      onChange={(e) => setNewManualDate(e.target.value)}
                      className="sm:col-span-3 px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)] font-mono"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      aria-label="Institution or custodian (optional)"
                      value={newManualOrg}
                      onChange={(e) => setNewManualOrg(e.target.value)}
                      placeholder="Custodian / note (optional)"
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border)] rounded-[6px] text-xs text-[var(--pf-ink)]"
                    />
                    <button
                      type="submit"
                      disabled={manualSaving || !newManualName.trim() || newManualBalance === ''}
                      className="px-3.5 py-1.5 rounded-[6px] bg-[var(--pf-pos)] text-[var(--pf-on-pos)] text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{manualSaving ? 'Adding…' : 'Add Account'}</span>
                    </button>
                  </div>
                </form>
              )}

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

              {/* Collapsible Security & Biometrics Drawer */}
              {showSecurityPanel && (
                <div className="px-4 sm:px-5 py-3.5 bg-[var(--pf-surface-alt)] border-b border-[var(--pf-border)] space-y-3 shrink-0 max-h-[46vh] overflow-y-auto card-scroll-container">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />
                      <span className="font-medium text-[var(--pf-ink)]">Vault Security &amp; Biometrics</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      {authStatus?.tailscaleUser && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] font-mono">
                          TS: {authStatus.tailscaleUser}
                        </span>
                      )}
                      <span
                        className={clsx(
                          'px-2 py-0.5 rounded-full border font-medium',
                          authStatus?.encryptionConfigured
                            ? 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)]'
                            : 'bg-[var(--pf-neg-bg)] border-[var(--pf-neg)]/30 text-[var(--pf-neg-ink)]'
                        )}
                      >
                        {authStatus?.encryptionConfigured ? 'AES-256-GCM Active' : 'Encryption Key Unset'}
                      </span>
                    </div>
                  </div>

                  {/* Biometric Passkeys Registration & Management */}
                  <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface)] border border-[var(--pf-border)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-medium text-[var(--pf-ink)]">
                          Biometric Unlock (Face ID / Touch ID / Android)
                        </div>
                        <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                          Register this phone or laptop to unlock your dashboard with one biometric tap over Tailscale HTTPS.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        aria-label="Biometric device label"
                        value={deviceNameInput}
                        onChange={(e) => setDeviceNameInput(e.target.value)}
                        placeholder="Device label (optional, e.g. My iPhone)"
                        maxLength={64}
                        autoComplete="off"
                        className="flex-1 min-w-0 px-2.5 py-1.5 bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
                      />
                      <button
                        type="button"
                        onClick={handleRegisterPasskey}
                        disabled={isRegisteringPasskey}
                        className="px-3 py-1.5 rounded-[6px] text-xs font-semibold bg-[var(--pf-accent)] hover:opacity-90 text-[var(--pf-on-accent)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <Fingerprint className="w-3.5 h-3.5" />
                        <span>{isRegisteringPasskey ? 'Waiting for Biometrics…' : 'Enable Biometrics on This Device'}</span>
                      </button>
                    </div>

                    {authStatus && !authStatus.passkeySupportedOrigin && (
                      <p className="text-[11px] text-[var(--pf-ink-muted)]">
                        {authStatus.passkeyUnsupportedReason ||
                          'Passkeys require HTTPS on your Tailscale domain (*.ts.net) or localhost.'}
                      </p>
                    )}

                    {/* Enrolled Passkeys List */}
                    {isLoadingPasskeys ? (
                      <div className="text-[11px] text-[var(--pf-ink-muted)] py-1">Loading enrolled devices…</div>
                    ) : passkeys.length > 0 ? (
                      <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[6px] overflow-hidden">
                        {passkeys.map((pk) => (
                          <div
                            key={pk.id}
                            className="px-2.5 py-2 bg-[var(--pf-surface-alt)]/50 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-[var(--pf-ink)] truncate">{pk.name}</div>
                              <div className="text-[10.5px] text-[var(--pf-ink-muted)]">
                                Added {new Date(pk.createdAt).toLocaleDateString()}
                                {pk.lastUsedAt ? ` · Last used ${new Date(pk.lastUsedAt).toLocaleDateString()}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRevokePasskey(pk.id)}
                              className="px-2 py-1 rounded-[5px] text-[11px] font-medium border border-[var(--pf-neg)]/30 bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] hover:opacity-90 inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Revoke</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--pf-ink-muted)]">
                        No biometric devices enrolled yet.
                      </div>
                    )}
                  </div>

                  {/* Vault Operations: Encrypted Backup & Lock */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleCreateEncryptedBackup}
                      disabled={isCreatingBackup}
                      className="px-3 py-1.5 rounded-[6px] text-xs font-medium border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <DatabaseBackup className="w-3.5 h-3.5" />
                      <span>{isCreatingBackup ? 'Encrypting Backup…' : 'Create Encrypted Backup'}</span>
                    </button>

                    {authStatus?.authRequired && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            onClose();
                            await lockApp();
                          }}
                          className="px-3 py-1.5 rounded-[6px] text-xs font-medium border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Lock App</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            onClose();
                            await lockAllDevices();
                          }}
                          className="px-3 py-1.5 rounded-[6px] text-xs font-medium border border-[var(--pf-neg)]/35 bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Lock All Devices</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {securityNotice && (
                    <div
                      className={clsx(
                        'p-2 rounded-[6px] text-xs flex items-center gap-1.5 border',
                        securityNotice.isError
                          ? 'bg-[var(--pf-neg-bg)] border-[var(--pf-neg)]/30 text-[var(--pf-neg-ink)]'
                          : 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)]'
                      )}
                    >
                      {securityNotice.isError ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{securityNotice.message}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Household Member Profiles Drawer (Stored only in local SQLite) */}
              {showProfilesPanel && onUpdateOwnerProfiles && (
                <form
                  onSubmit={handleSaveProfiles}
                  className="px-4 sm:px-5 py-3.5 bg-[var(--pf-surface-alt)] border-b border-[var(--pf-border)] space-y-3 shrink-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--pf-ink)]">Household Member Profiles (Local SQLite Only)</span>
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">
                      Display names &amp; payroll matching keywords stay on your NAS — never in Git.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--pf-ink-sec)]">Primary Name</label>
                      <input
                        type="text"
                        aria-label="Primary member name"
                        value={primaryNameDraft}
                        onChange={(e) => setPrimaryNameDraft(e.target.value)}
                        maxLength={40}
                        placeholder="Primary"
                        className="w-full px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
                      />
                      <input
                        type="text"
                        aria-label="Primary payroll matching keywords"
                        value={primaryKeywordsDraft}
                        onChange={(e) => setPrimaryKeywordsDraft(e.target.value)}
                        placeholder="Payroll keywords (comma-sep)"
                        className="w-full px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border)] rounded-[6px] text-[11px] text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--pf-ink-sec)]">Partner Name</label>
                      <input
                        type="text"
                        aria-label="Partner member name"
                        value={partnerNameDraft}
                        onChange={(e) => setPartnerNameDraft(e.target.value)}
                        maxLength={40}
                        placeholder="Partner"
                        className="w-full px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
                      />
                      <input
                        type="text"
                        aria-label="Partner payroll matching keywords"
                        value={partnerKeywordsDraft}
                        onChange={(e) => setPartnerKeywordsDraft(e.target.value)}
                        placeholder="Payroll keywords (comma-sep)"
                        className="w-full px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border)] rounded-[6px] text-[11px] text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
                      />
                    </div>

                    <div className="space-y-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-[var(--pf-ink-sec)]">Joint Label</label>
                        <input
                          type="text"
                          aria-label="Joint accounts label"
                          value={jointNameDraft}
                          onChange={(e) => setJointNameDraft(e.target.value)}
                          maxLength={40}
                          placeholder="Joint"
                          className="w-full px-2.5 py-1.5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full px-3 py-1.5 rounded-[6px] text-xs font-semibold bg-[var(--pf-accent)] hover:opacity-90 text-[var(--pf-on-accent)] cursor-pointer"
                      >
                        Save Household Profiles
                      </button>
                    </div>
                  </div>

                  {profilesSavedNotice && (
                    <div className="p-2 rounded-[6px] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)] text-xs flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{profilesSavedNotice}</span>
                    </div>
                  )}
                </form>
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
                    Link your bank accounts on SimpleFIN Bridge, generate a Setup Token (or copy your Access URL), and paste it below. Credentials are encrypted with AES-256-GCM inside your local NAS database.
                  </p>
                  <form onSubmit={onSaveSimpleFin} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <input
                        id="simplefin-token-input"
                        type={showToken ? 'text' : 'password'}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        aria-label="SimpleFIN Setup Token or Access URL"
                        value={tokenInput}
                        onChange={(e) => onTokenInputChange(e.target.value)}
                        placeholder="Paste SimpleFIN setup token or access URL..."
                        className="w-full pl-3 pr-9 py-2 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs font-mono text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowToken((v) => !v)}
                        aria-label={showToken ? 'Hide token' : 'Show token'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                      >
                        {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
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
                        const ownerLabel = getOwnerDisplayName(own, ownerProfiles);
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
                              aria-label={`Change ${ownerLabel} color`}
                              aria-expanded={isColorOpen}
                              title={`Click to change ${ownerLabel}'s color`}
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
                              title={`Filter by ${ownerLabel}`}
                            >
                              <span>{ownerLabel}</span>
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
                    const currentOwnerLabel = getOwnerDisplayName(currentOwner, ownerProfiles);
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
                            <OwnerBadge owner={currentOwner} size="compact" label={currentOwnerLabel} />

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
                                    e.preventDefault();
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
                                  const ownerLabel = getOwnerDisplayName(own, ownerProfiles);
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
                                      <span>{ownerLabel}</span>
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

                            {(account.isManual || account.manualKind) && (
                              <div className="w-full pt-2.5 border-t border-[var(--pf-border)] flex flex-wrap items-center gap-2">
                                <label className="text-[11px] text-[var(--pf-ink-muted)] shrink-0">
                                  Valuation ($)
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  aria-label={`Valuation for ${account.name}`}
                                  value={draftManualBalance}
                                  onChange={(e) => setDraftManualBalance(e.target.value)}
                                  className="px-2 py-1 w-28 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs tabular-nums text-[var(--pf-ink)]"
                                />
                                <input
                                  type="date"
                                  aria-label={`Valuation date for ${account.name}`}
                                  value={draftManualDate}
                                  onChange={(e) => setDraftManualDate(e.target.value)}
                                  className="px-2 py-1 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs font-mono text-[var(--pf-ink)]"
                                />
                                <button
                                  type="button"
                                  disabled={manualSaving}
                                  onClick={() => void handleUpdateManualAccount(account.id)}
                                  className="px-2.5 py-1 rounded-[6px] bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-[11px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                >
                                  Save Valuation
                                </button>
                                <button
                                  type="button"
                                  disabled={manualSaving}
                                  onClick={() => void handleDeleteManualAccount(account.id, account.name)}
                                  className="sm:ml-auto px-2.5 py-1 rounded-[6px] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-[var(--pf-neg-ink)] text-[11px] font-medium hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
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
            className="fixed z-[110] w-[252px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-menu)] shadow-2xl p-3 space-y-2.5 text-[var(--pf-ink)]"
            role="dialog"
            aria-label={`${getOwnerDisplayName(colorPopover.owner, ownerProfiles)} color picker`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <span
                  style={{ backgroundColor: `var(--pf-owner-${colorPopover.owner})` }}
                  className="w-2.5 h-2.5 rounded-full"
                />
                <span>{getOwnerDisplayName(colorPopover.owner, ownerProfiles)} Color</span>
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
              aria-label={`Color for ${getOwnerDisplayName(colorPopover.owner, ownerProfiles)}`}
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
                    aria-label={`${getOwnerDisplayName(colorPopover.owner, ownerProfiles)}: ${token.label}`}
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
    </>,
    document.body
  );
};
