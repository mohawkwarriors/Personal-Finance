import React, { useMemo, useState, useEffect, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
  X,
  Plus,
  Search,
  Check,
  Download,
  Trash2,
  Pencil,
  Wand2,
  Archive,
  RotateCcw,
  Coins,
  Sparkles,
  CalendarClock,
  CreditCard,
  Receipt,
  SlidersHorizontal,
  Copy,
  Clock,
} from 'lucide-react';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { SegmentedPillControl } from '../SegmentedPillControl';
import { CardProgressBar, OwnerBadge } from '../cards/CardPrimitives';
import {
  CREDIT_CARD_PRESETS,
  POINTS_CURRENCY_META,
  PRESETS_LAST_UPDATED,
  buildCardFromPreset,
  extractLast4Digits,
  getCardPresetById,
  suggestCardPreset,
} from '../../lib/cardPresets';
import {
  getAccountOwnership,
  getActiveOwnerProfiles,
  getOwnerDisplayName,
  type AccountOwnership,
  type AccountOwnershipMap,
} from '../../lib/accountClassification';
import {
  addDaysLocal,
  computeRealizedCpp,
  derivePeriodKeyForDate,
  getLocalTodayKey,
} from '../../lib/rewardsEngine';
import { normalizeAnniversaryDate } from '../../lib/rewardsStorage';
import type {
  CardBenefitPerk,
  CardRewardsState,
  EvaluatedPerk,
  PerkCadence,
  PerkCategory,
  PerkKind,
  PerkMatchMode,
  PerkTxMatchSuggestion,
  PerkUsageRecord,
  RewardPointsCurrency,
  RewardPointsPool,
  RewardRedemptionRecord,
  RewardsPortfolioSummary,
  RewardsReminderPrefs,
  TrackedRewardCard,
} from '../../types/rewards';
import type { DetectedCardSuggestion } from '../../lib/rewardsEngine';

export type RewardsDirectoryTab = 'perks' | 'offers' | 'cards' | 'points' | 'reminders';
type DirectoryStatusFilter = 'all' | 'unused' | 'partial' | 'used' | 'snoozed' | 'expired' | 'has_match';
type DirectorySort = 'urgent' | 'days_left' | 'value' | 'card';

function fmtMoney(val: number, decimals = 0): string {
  const n = Number(val) || 0;
  const factor = Math.pow(10, decimals);
  const rawRounded = Math.round(n * factor) / factor;
  const rounded = Object.is(rawRounded, -0) ? 0 : rawRounded;
  return `${rounded < 0 ? '-' : ''}$${Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function fmtMoneyAuto(val: number): string {
  const n = Number(val) || 0;
  const rounded2 = Math.round(n * 100) / 100;
  const hasCents = Math.abs(rounded2 - Math.round(rounded2)) >= 0.005;
  return fmtMoney(rounded2, hasCents ? 2 : 0);
}

function formatCardLabel(card: TrackedRewardCard): string {
  return `${card.nickname}${card.last4 ? ` •${card.last4}` : ''}`;
}

const REMINDER_PREF_FIELDS: Array<{
  key: 'leadDaysMonthly' | 'leadDaysQuarterly' | 'leadDaysSemiannual' | 'leadDaysAnnual' | 'leadDaysOneTime' | 'renewalLeadDays';
  label: string;
  max: number;
}> = [
  { key: 'leadDaysMonthly', label: 'Monthly Credits', max: 30 },
  { key: 'leadDaysQuarterly', label: 'Quarterly Perks', max: 60 },
  { key: 'leadDaysSemiannual', label: 'Semi-Annual Credits', max: 90 },
  { key: 'leadDaysAnnual', label: 'Annual Credits', max: 120 },
  { key: 'leadDaysOneTime', label: 'One-Time / Offers / SUBs', max: 90 },
  { key: 'renewalLeadDays', label: 'Annual Fee Renewals', max: 90 },
];

function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-3xl',
  children,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  const ref = useModalBehavior(isOpen, onClose);
  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[180] flex items-center justify-center p-3 sm:p-5 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className={clsx(
          'w-full max-h-[88dvh] flex flex-col rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl overflow-hidden',
          maxWidthClass
        )}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--pf-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-[var(--pf-ink)] truncate">{title}</h2>
            {subtitle && <p className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] truncate mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="pf-pressable w-8 h-8 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 card-scroll-container">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

const INPUT_CLASS =
  'w-full h-9 px-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] focus:border-[var(--pf-accent)] text-base sm:text-xs text-[var(--pf-ink)] outline-none transition-colors';
const LABEL_CLASS = 'block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1';

const ConfirmDeleteButton: React.FC<{
  onConfirm: () => void;
  ariaLabel: string;
  label?: string;
  confirmLabel?: string;
  compactIcon?: boolean;
  className?: string;
}> = ({
  onConfirm,
  ariaLabel,
  label,
  confirmLabel = 'Confirm?',
  compactIcon = false,
  className,
}) => {
  const [armed, setArmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!armed) {
      setArmed(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setArmed(false), 3200);
      return;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setArmed(false);
    onConfirm();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onBlur={() => {
        if (armed) {
          if (timerRef.current !== null) window.clearTimeout(timerRef.current);
          setArmed(false);
        }
      }}
      aria-label={armed ? `Confirm delete: ${ariaLabel}` : ariaLabel}
      className={clsx(
        'pf-pressable cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors',
        armed
          ? 'h-7 px-2.5 rounded-full bg-[var(--pf-neg)] text-[var(--pf-on-accent)] text-[11px] font-semibold'
          : compactIcon
            ? 'h-7 w-7 rounded-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] hover:bg-[var(--pf-neg-bg)]/60'
            : 'h-7 px-2.5 rounded-full bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] text-[11px] font-semibold',
        className
      )}
    >
      <Trash2 className="w-3.5 h-3.5 shrink-0" />
      {armed ? <span>{confirmLabel}</span> : label ? <span>{label}</span> : null}
    </button>
  );
};

interface PerkDirectoryRowProps {
  perk: CardBenefitPerk;
  card: TrackedRewardCard;
  ev?: EvaluatedPerk;
  match?: PerkTxMatchSuggestion;
  showOwnerBadge: boolean;
  onQuickMarkUsed: (item: EvaluatedPerk) => void;
  onConfirmTxMatch: (s: PerkTxMatchSuggestion) => void;
  onDismissTxMatch: (key: string) => void;
  onOpenLogUsage: (item: EvaluatedPerk) => void;
  onOpenEditPerk: (perk: CardBenefitPerk) => void;
  onTogglePerkEnabled: (perkId: string) => void;
  onSnoozePerk?: (perkId: string, periodKey: string, days: number) => void;
  onClearSnooze?: (perkId: string) => void;
  onDeletePerk?: (perkId: string) => void;
}

const PerkDirectoryRow = React.memo(function PerkDirectoryRow({
  perk,
  card,
  ev,
  match,
  showOwnerBadge,
  onQuickMarkUsed,
  onConfirmTxMatch,
  onDismissTxMatch,
  onOpenLogUsage,
  onOpenEditPerk,
  onTogglePerkEnabled,
  onSnoozePerk,
  onClearSnooze,
  onDeletePerk,
}: PerkDirectoryRowProps) {
  const isSub = perk.kind === 'sub_tracker';
  const isCountTarget =
    !isSub &&
    typeof perk.targetTransactionCount === 'number' &&
    perk.targetTransactionCount > 0;
  const isMutedOrArchived = !perk.enabled || !card.active;
  const cardLabel = formatCardLabel(card);
  const ownerCtx = showOwnerBadge ? ` (${card.ownerTag})` : '';
  const targetAria = `${perk.title} on ${cardLabel}${ownerCtx}`;

  return (
    <div
      className={clsx(
        'p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5',
        isMutedOrArchived && 'bg-[var(--pf-surface-alt)]/30'
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={clsx(
              'text-xs font-semibold',
              isMutedOrArchived ? 'text-[var(--pf-ink-sec)]' : 'text-[var(--pf-ink)]'
            )}
          >
            {perk.title}
          </span>
          {ev && ev.status === 'expired' && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)]">
              Expired
            </span>
          )}
          {ev && ev.status !== 'expired' && ev.urgency === 'critical' && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]">
              {ev.window.daysRemaining <= 0 ? 'Ends today' : `${ev.window.daysRemaining}d left`}
            </span>
          )}
          {ev && ev.status !== 'expired' && ev.urgency === 'soon' && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]">
              {ev.window.daysRemaining}d left
            </span>
          )}
          {ev && ev.isSnoozed && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)]">
              Snoozed
            </span>
          )}
          {ev && ev.status === 'used' && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]">
              {isSub ? 'Bonus Hit' : 'Used'}
            </span>
          )}
          {match && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]">
              Tx match: {fmtMoney(Math.abs(match.txAmount), 2)}
            </span>
          )}
          {!perk.enabled && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] border border-dashed border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)]">
              Muted
            </span>
          )}
          {!card.active && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] border border-dashed border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)]">
              Card Archived
            </span>
          )}
          {showOwnerBadge && <OwnerBadge owner={card.ownerTag} size="compact" />}
        </div>
        <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
          {cardLabel} · {ev?.window.label || perk.cadence}
          {isSub
            ? ` · Spend ${fmtMoneyAuto(ev?.amountUsed || 0)} / ${fmtMoneyAuto(perk.targetSpendAmount || 0)}${perk.valueAmount > 0 ? ` (bonus ~${fmtMoneyAuto(perk.valueAmount)})` : ''}${ev?.status !== 'used' && ev?.spendPacePerDayNeeded ? ` · $${Math.ceil(ev.spendPacePerDayNeeded)}/day needed` : ''}`
            : isCountTarget
              ? ` · ${Math.round(ev?.amountUsed || 0)} / ${perk.targetTransactionCount} qualifying tx`
              : perk.isMonetary
                ? ` · ${fmtMoneyAuto(ev?.amountUsed || 0)} / ${fmtMoneyAuto(perk.valueAmount)}`
                : ' · Non-monetary benefit'}
          {ev ? ` · ${ev.status === 'expired' ? 'Ended' : 'Resets/Ends'} ${ev.window.endDate}` : ''}
        </div>
        {isSub && ev && (
          <div className="max-w-xs pt-0.5">
            <CardProgressBar
              pct={ev.progressPct}
              color={ev.status === 'used' ? 'var(--pf-pos)' : ev.urgency === 'critical' ? 'var(--pf-neg)' : 'var(--pf-ochre)'}
              size="micro"
              ariaLabel={`${targetAria} spend progress`}
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
        {match && (
          <>
            <button
              type="button"
              onClick={() => onConfirmTxMatch(match)}
              aria-label={`Confirm transaction match for ${targetAria}`}
              className="h-7 px-2.5 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Confirm Match
            </button>
            <button
              type="button"
              onClick={() => onDismissTxMatch(match.key)}
              aria-label={`Dismiss transaction match for ${targetAria}`}
              className="h-7 px-2 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] text-[11px] cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </>
        )}
        {ev && card.active && perk.enabled && ev.status !== 'used' && ev.status !== 'expired' && !isSub && !isCountTarget && (
          <button
            type="button"
            onClick={() => onQuickMarkUsed(ev)}
            aria-label={`Mark ${targetAria} used`}
            className="h-7 px-2.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            Mark Used
          </button>
        )}
        {ev && card.active && perk.enabled && ev.status !== 'expired' && (
          <button
            type="button"
            onClick={() => onOpenLogUsage(ev)}
            aria-label={`Log or view usage history for ${targetAria}`}
            className="h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[11px] cursor-pointer whitespace-nowrap"
          >
            Log / History
          </button>
        )}
        {ev && card.active && perk.enabled && ev.status !== 'used' && ev.status !== 'expired' && (
          ev.isSnoozed && onClearSnooze ? (
            <button
              type="button"
              onClick={() => onClearSnooze(perk.id)}
              aria-label={`Unsnooze ${targetAria}`}
              className="h-7 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Clock className="w-3 h-3" />
              <span>Unsnooze</span>
            </button>
          ) : onSnoozePerk ? (
            <button
              type="button"
              onClick={() => onSnoozePerk(perk.id, ev.window.periodKey, 7)}
              aria-label={`Snooze ${targetAria} for 7 days`}
              title="Snooze reminder 7 days"
              className="h-7 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Clock className="w-3 h-3" />
              <span>7d</span>
            </button>
          ) : null
        )}
        <button
          type="button"
          onClick={() => onTogglePerkEnabled(perk.id)}
          aria-label={perk.enabled ? `Mute ${targetAria}` : `Enable ${targetAria}`}
          title={perk.enabled ? 'Mute perk (hide from reminders & ROI)' : 'Unmute perk'}
          className="h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer whitespace-nowrap"
        >
          {perk.enabled ? 'Mute' : 'Enable'}
        </button>
        <button
          type="button"
          onClick={() => onOpenEditPerk(perk)}
          aria-label={`Edit ${targetAria}`}
          className="h-7 w-7 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center cursor-pointer"
        >
          <Pencil className="w-3 h-3" />
        </button>
        {ev && ev.status === 'expired' && onDeletePerk && (
          <ConfirmDeleteButton
            compactIcon
            ariaLabel={`Delete expired ${targetAria}`}
            onConfirm={() => onDeletePerk(perk.id)}
          />
        )}
      </div>
    </div>
  );
});

const PoolEditorRow = React.memo(function PoolEditorRow({
  pool,
  linkedCards,
  showOwnerBadge,
  onSavePool,
  onOpenRedemptionModal,
  onDeletePool,
}: {
  pool: RewardPointsPool;
  linkedCards: TrackedRewardCard[];
  showOwnerBadge: boolean;
  onSavePool: (pool: RewardPointsPool) => void;
  onOpenRedemptionModal: (poolId?: string) => void;
  onDeletePool: (poolId: string) => void;
}) {
  const [balDraft, setBalDraft] = useState(() => String(Math.round(pool.balancePoints)));
  const [cppDraft, setCppDraft] = useState(() => String(Number(pool.centsPerPoint.toFixed(2))));
  const skipBalBlurRef = useRef(false);
  const skipCppBlurRef = useRef(false);

  useEffect(() => {
    setBalDraft(String(Math.round(pool.balancePoints)));
  }, [pool.balancePoints]);

  useEffect(() => {
    setCppDraft(String(Number(pool.centsPerPoint.toFixed(2))));
  }, [pool.centsPerPoint]);

  const commitBal = () => {
    if (skipBalBlurRef.current) {
      skipBalBlurRef.current = false;
      setBalDraft(String(Math.round(pool.balancePoints)));
      return;
    }
    const trimmed = balDraft.replace(/,/g, '').trim();
    if (trimmed === '') {
      setBalDraft(String(Math.round(pool.balancePoints)));
      return;
    }
    const v = Number(trimmed);
    if (Number.isFinite(v) && v >= 0 && Math.round(v) !== Math.round(pool.balancePoints)) {
      onSavePool({ ...pool, balancePoints: Math.round(v), updatedAt: Date.now() });
    } else {
      setBalDraft(String(Math.round(pool.balancePoints)));
    }
  };

  const commitCpp = () => {
    if (skipCppBlurRef.current) {
      skipCppBlurRef.current = false;
      setCppDraft(String(Number(pool.centsPerPoint.toFixed(2))));
      return;
    }
    const trimmed = cppDraft.trim();
    if (trimmed === '') {
      setCppDraft(String(Number(pool.centsPerPoint.toFixed(2))));
      return;
    }
    const v = Number(trimmed);
    if (Number.isFinite(v) && v >= 0 && v <= 25 && Math.abs(v - pool.centsPerPoint) >= 0.001) {
      onSavePool({ ...pool, centsPerPoint: v, updatedAt: Date.now() });
    } else {
      setCppDraft(String(Number(pool.centsPerPoint.toFixed(2))));
    }
  };

  const ownerList = showOwnerBadge
    ? Array.from(new Set(linkedCards.map((c) => c.ownerTag)))
    : [];

  return (
    <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">{pool.name}</span>
          {ownerList.map((o) => (
            <OwnerBadge key={o} owner={o} size="compact" />
          ))}
        </div>
        <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums mt-0.5">
          {POINTS_CURRENCY_META[pool.currency].label} · Est. {fmtMoney((pool.balancePoints * pool.centsPerPoint) / 100)}
          {' · '}
          {linkedCards.length === 0
            ? 'Unlinked pool'
            : `${linkedCards.length} ${linkedCards.length === 1 ? 'card' : 'cards'} linked`}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <input
          type="text"
          inputMode="numeric"
          aria-label={`${pool.name} points balance`}
          value={balDraft}
          onChange={(e) => setBalDraft(e.target.value)}
          onBlur={commitBal}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              skipBalBlurRef.current = true;
              e.currentTarget.blur();
            }
          }}
          className="w-24 h-8 sm:h-7 px-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] focus:border-[var(--pf-accent)] text-base sm:text-xs text-right tabular-nums text-[var(--pf-ink)] outline-none"
        />
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="text"
            inputMode="decimal"
            aria-label={`${pool.name} cents per point valuation`}
            value={cppDraft}
            onChange={(e) => setCppDraft(e.target.value)}
            onBlur={commitCpp}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                e.stopPropagation();
                skipCppBlurRef.current = true;
                e.currentTarget.blur();
              }
            }}
            className="w-16 h-8 sm:h-7 px-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] focus:border-[var(--pf-accent)] text-base sm:text-xs text-right tabular-nums text-[var(--pf-ink)] outline-none"
          />
          <span className="text-[10.5px] text-[var(--pf-ink-muted)] whitespace-nowrap">¢/pt</span>
        </div>
        <button
          type="button"
          onClick={() => onOpenRedemptionModal(pool.id)}
          aria-label={`Redeem points from ${pool.name}`}
          className="h-8 sm:h-7 px-2.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          Redeem
        </button>
        <ConfirmDeleteButton
          compactIcon
          ariaLabel={`Delete ${pool.name} points pool`}
          onConfirm={() => onDeletePool(pool.id)}
        />
      </div>
    </div>
  );
});

// =========================================================================
// 1. ALL PERKS & SETTINGS DIRECTORY MODAL
// =========================================================================
export interface AllPerksDirectoryModalProps {
  isOpen: boolean;
  initialTab: RewardsDirectoryTab;
  onClose: () => void;
  state: CardRewardsState;
  evaluatedPerks: EvaluatedPerk[];
  matchSuggestions: PerkTxMatchSuggestion[];
  summary: RewardsPortfolioSummary;
  detectedAccounts: DetectedCardSuggestion[];
  todayLocal?: string;
  onQuickMarkUsed: (item: EvaluatedPerk) => void;
  onConfirmTxMatch: (s: PerkTxMatchSuggestion) => void;
  onConfirmAllHighMatches: () => void;
  onDismissTxMatch: (key: string) => void;
  onSnoozePerk?: (perkId: string, periodKey: string, days: number) => void;
  onClearSnooze?: (perkId: string) => void;
  onOpenLogUsage: (item: EvaluatedPerk) => void;
  onOpenAddCard: () => void;
  onOpenEditCard: (card: TrackedRewardCard) => void;
  onDuplicateCard?: (card: TrackedRewardCard) => void;
  onDeleteCard?: (cardId: string) => void;
  onToggleCardActive: (cardId: string) => void;
  onOpenAddPerk: (defaultCardId?: string, defaultKind?: PerkKind) => void;
  onOpenEditPerk: (perk: CardBenefitPerk) => void;
  onDeletePerk?: (perkId: string) => void;
  onTogglePerkEnabled: (perkId: string) => void;
  onOpenRedemptionModal: (poolId?: string) => void;
  onDeleteRedemption: (redemptionId: string) => void;
  onSavePool: (pool: RewardPointsPool) => void;
  onDeletePool: (poolId: string) => void;
  onSaveReminderPrefs: (prefs: RewardsReminderPrefs) => void;
  onAutoImportDetected: (suggestions: DetectedCardSuggestion[]) => void;
  onLoadSampleCards: () => void;
  onExportIcs: () => void;
}

export const AllPerksDirectoryModal: React.FC<AllPerksDirectoryModalProps> = ({
  isOpen,
  initialTab,
  onClose,
  state,
  evaluatedPerks,
  matchSuggestions,
  summary,
  detectedAccounts,
  todayLocal,
  onQuickMarkUsed,
  onConfirmTxMatch,
  onConfirmAllHighMatches,
  onDismissTxMatch,
  onSnoozePerk,
  onClearSnooze,
  onOpenLogUsage,
  onOpenAddCard,
  onOpenEditCard,
  onDuplicateCard,
  onDeleteCard,
  onToggleCardActive,
  onOpenAddPerk,
  onOpenEditPerk,
  onDeletePerk,
  onTogglePerkEnabled,
  onOpenRedemptionModal,
  onDeleteRedemption,
  onSavePool,
  onDeletePool,
  onSaveReminderPrefs,
  onAutoImportDetected,
  onLoadSampleCards,
  onExportIcs,
}) => {
  const effectiveToday = todayLocal || getLocalTodayKey();
  const baseId = useId();
  const [activeTab, setActiveTab] = useState<RewardsDirectoryTab>(initialTab);
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<'all' | AccountOwnership>('all');
  const [cardFilter, setCardFilter] = useState<string>('all');
  const [cadenceFilter, setCadenceFilter] = useState<'all' | PerkCadence>('all');
  const [statusFilter, setStatusFilter] = useState<DirectoryStatusFilter>('all');
  const [sortBy, setSortBy] = useState<DirectorySort>('urgent');
  const [showDisabledPerks, setShowDisabledPerks] = useState(false);

  // Local string drafts for reminder preferences so fields can be cleared mid-edit
  const [prefsDraftStrings, setPrefsDraftStrings] = useState<Record<string, string>>(() => ({
    leadDaysMonthly: String(state.reminderPrefs.leadDaysMonthly),
    leadDaysQuarterly: String(state.reminderPrefs.leadDaysQuarterly),
    leadDaysSemiannual: String(state.reminderPrefs.leadDaysSemiannual),
    leadDaysAnnual: String(state.reminderPrefs.leadDaysAnnual),
    leadDaysOneTime: String(state.reminderPrefs.leadDaysOneTime),
    renewalLeadDays: String(state.reminderPrefs.renewalLeadDays),
  }));

  // New pool form
  const [newPoolName, setNewPoolName] = useState('');
  const [newPoolCurrency, setNewPoolCurrency] = useState<RewardPointsCurrency>('chase_ur');
  const [newPoolBal, setNewPoolBal] = useState('');
  const [newPoolCpp, setNewPoolCpp] = useState('1.7');

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setActiveTab(initialTab);
      setPrefsDraftStrings({
        leadDaysMonthly: String(state.reminderPrefs.leadDaysMonthly),
        leadDaysQuarterly: String(state.reminderPrefs.leadDaysQuarterly),
        leadDaysSemiannual: String(state.reminderPrefs.leadDaysSemiannual),
        leadDaysAnnual: String(state.reminderPrefs.leadDaysAnnual),
        leadDaysOneTime: String(state.reminderPrefs.leadDaysOneTime),
        renewalLeadDays: String(state.reminderPrefs.renewalLeadDays),
      });
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialTab, state.reminderPrefs]);

  const handleTabChange = (nextTab: RewardsDirectoryTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'offers') {
      setCadenceFilter('all');
    }
  };

  const ownerProfiles = getActiveOwnerProfiles();
  const activeOwners = useMemo(
    () => Array.from(new Set(state.cards.map((c) => c.ownerTag))),
    [state.cards]
  );

  const cardById = useMemo(() => new Map(state.cards.map((c) => [c.id, c])), [state.cards]);
  const evalByPerkId = useMemo(() => new Map(evaluatedPerks.map((e) => [e.perk.id, e])), [evaluatedPerks]);
  const matchByPerkId = useMemo(() => {
    const m = new Map<string, PerkTxMatchSuggestion>();
    for (const s of matchSuggestions) if (!m.has(s.perkId)) m.set(s.perkId, s);
    return m;
  }, [matchSuggestions]);

  const cardsByPoolId = useMemo(() => {
    const map = new Map<string, TrackedRewardCard[]>();
    for (const c of state.cards) {
      if (!c.pointsPoolId) continue;
      const arr = map.get(c.pointsPoolId) || [];
      arr.push(c);
      map.set(c.pointsPoolId, arr);
    }
    return map;
  }, [state.cards]);

  const highConfidenceMatches = matchSuggestions.filter((s) => s.confidence === 'high');

  const hasActiveFilters =
    search.trim() !== '' ||
    ownerFilter !== 'all' ||
    cardFilter !== 'all' ||
    cadenceFilter !== 'all' ||
    statusFilter !== 'all' ||
    showDisabledPerks;

  const clearAllFilters = () => {
    setSearch('');
    setOwnerFilter('all');
    setCardFilter('all');
    setCadenceFilter('all');
    setStatusFilter('all');
    setShowDisabledPerks(false);
  };

  const filteredPerks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.perks.filter((perk) => {
      const card = cardById.get(perk.cardId);
      if (!card) return false;
      if (activeTab === 'offers') {
        if (perk.kind !== 'offer' && perk.kind !== 'sub_tracker') return false;
      } else if (perk.kind === 'offer' || perk.kind === 'sub_tracker') {
        if (!q) return false;
      }
      if (!showDisabledPerks && (!perk.enabled || !card.active)) return false;
      if (ownerFilter !== 'all' && card.ownerTag !== ownerFilter) return false;
      if (cardFilter !== 'all' && card.id !== cardFilter) return false;
      if (cadenceFilter !== 'all' && perk.cadence !== cadenceFilter) return false;
      if (statusFilter !== 'all') {
        const ev = evalByPerkId.get(perk.id);
        const hasMatch = matchByPerkId.has(perk.id);
        if (statusFilter === 'has_match' && !hasMatch) return false;
        if (statusFilter === 'unused' && ev?.status !== 'unused') return false;
        if (statusFilter === 'partial' && ev?.status !== 'partially_used') return false;
        if (statusFilter === 'used' && ev?.status !== 'used') return false;
        if (statusFilter === 'snoozed' && !ev?.isSnoozed) return false;
        if (statusFilter === 'expired' && ev?.status !== 'expired') return false;
      }
      if (q) {
        const hay = `${perk.title} ${card.nickname} ${card.issuer} ${perk.matchKeywords.join(' ')} ${perk.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const urgencyRank = (perk: CardBenefitPerk) => {
      if (matchByPerkId.has(perk.id)) return 0;
      const ev = evalByPerkId.get(perk.id);
      if (!ev) return 5;
      if (ev.status === 'used') return 6;
      if (ev.status === 'expired') return 7;
      if (ev.isSnoozed) return 4;
      if (ev.urgency === 'critical') return 1;
      if (ev.urgency === 'soon') return 2;
      return 3;
    };

    return [...list].sort((a, b) => {
      if (sortBy === 'days_left') {
        const da = evalByPerkId.get(a.id)?.window.daysRemaining ?? 9999;
        const db = evalByPerkId.get(b.id)?.window.daysRemaining ?? 9999;
        return da - db;
      }
      if (sortBy === 'value') {
        const va = evalByPerkId.get(a.id)?.amountRemaining ?? a.valueAmount;
        const vb = evalByPerkId.get(b.id)?.amountRemaining ?? b.valueAmount;
        return vb - va;
      }
      if (sortBy === 'card') {
        const ca = cardById.get(a.cardId)?.nickname || '';
        const cb = cardById.get(b.cardId)?.nickname || '';
        const cmp = ca.localeCompare(cb);
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title);
      }
      const ra = urgencyRank(a);
      const rb = urgencyRank(b);
      if (ra !== rb) return ra - rb;
      const da = evalByPerkId.get(a.id)?.window.daysRemaining ?? 9999;
      const db = evalByPerkId.get(b.id)?.window.daysRemaining ?? 9999;
      return da - db;
    });
  }, [
    state.perks,
    cardById,
    evalByPerkId,
    matchByPerkId,
    activeTab,
    search,
    showDisabledPerks,
    ownerFilter,
    cardFilter,
    cadenceFilter,
    statusFilter,
    sortBy,
  ]);

  const poolById = useMemo(() => new Map(state.pointsPools.map((p) => [p.id, p])), [state.pointsPools]);

  const parsePrefsDraft = (): RewardsReminderPrefs => {
    const pick = (key: (typeof REMINDER_PREF_FIELDS)[number]['key'], max: number) => {
      const raw = Number(prefsDraftStrings[key]);
      if (!Number.isFinite(raw) || raw < 1) return Math.min(max, state.reminderPrefs[key] || 7);
      return Math.max(1, Math.min(max, Math.round(raw)));
    };
    return {
      ...state.reminderPrefs,
      leadDaysMonthly: pick('leadDaysMonthly', 30),
      leadDaysQuarterly: pick('leadDaysQuarterly', 60),
      leadDaysSemiannual: pick('leadDaysSemiannual', 90),
      leadDaysAnnual: pick('leadDaysAnnual', 120),
      leadDaysOneTime: pick('leadDaysOneTime', 90),
      renewalLeadDays: pick('renewalLeadDays', 90),
    };
  };

  const tabPerksCount = state.perks.filter((p) => p.kind !== 'offer' && p.kind !== 'sub_tracker').length;
  const tabOffersCount = state.perks.filter((p) => p.kind === 'offer' || p.kind === 'sub_tracker').length;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Credit Card Rewards & Perks Manager"
      subtitle={`${summary.activeCardCount} active ${summary.activeCardCount === 1 ? 'card' : 'cards'} · ${fmtMoney(summary.totalCreditsCapturedYtd)} captured YTD · ${fmtMoney(summary.totalCreditsRemainingOpen)} open`}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Top Navigation Pill Track */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="overflow-x-auto no-scrollbar max-w-full p-1 -m-1 pf-scroll-fade-r md:[mask-image:none] md:[-webkit-mask-image:none]">
            <SegmentedPillControl<RewardsDirectoryTab>
              roleMode="tabs"
              value={activeTab}
              onChange={handleTabChange}
              ariaLabel="Rewards manager sections"
              options={[
                { id: 'perks', label: `Perks (${tabPerksCount})` },
                { id: 'offers', label: `Offers & SUBs (${tabOffersCount})` },
                { id: 'cards', label: `Cards (${state.cards.length})` },
                { id: 'points', label: `Points & Log (${state.pointsPools.length})` },
                { id: 'reminders', label: 'Alerts & .ics' },
              ]}
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {highConfidenceMatches.length > 0 && (
              <button
                type="button"
                onClick={onConfirmAllHighMatches}
                title={`Confirm ${highConfidenceMatches.length} high-confidence transaction ${highConfidenceMatches.length === 1 ? 'match' : 'matches'} (capped to each perk's remaining balance)`}
                className="pf-pressable h-7 px-2.5 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-3 h-3" />
                <span>
                  Confirm {highConfidenceMatches.length} {highConfidenceMatches.length === 1 ? 'match' : 'matches'}
                </span>
              </button>
            )}
            {activeTab !== 'reminders' && (
              <button
                type="button"
                onClick={onExportIcs}
                className="pf-pressable h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3 h-3" />
                <span>Export .ics</span>
              </button>
            )}
          </div>
        </div>

        {/* PERKS / OFFERS & SUBS TAB */}
        {(activeTab === 'perks' || activeTab === 'offers') && (
          <div className="space-y-3" role="tabpanel" aria-label={activeTab === 'offers' ? 'Offers and SUBs' : 'Perks'}>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[210px] sm:min-w-[260px]">
                <label htmlFor={`${baseId}-search`} className="sr-only">
                  Search perks, cards, or keywords
                </label>
                <Search className="w-3.5 h-3.5 text-[var(--pf-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id={`${baseId}-search`}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search perks, cards, or keywords..."
                  className={clsx(INPUT_CLASS, 'pl-8 h-9 sm:h-8')}
                />
              </div>

              {activeOwners.length > 1 && (
                <>
                  <label htmlFor={`${baseId}-owner`} className="sr-only">Filter by owner</label>
                  <select
                    id={`${baseId}-owner`}
                    value={ownerFilter}
                    onChange={(e) => setOwnerFilter(e.target.value as 'all' | AccountOwnership)}
                    className="h-9 sm:h-8 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-base sm:text-xs text-[var(--pf-ink)] outline-none"
                  >
                    <option value="all">All Owners</option>
                    {activeOwners.map((o) => (
                      <option key={o} value={o}>{getOwnerDisplayName(o, ownerProfiles)}</option>
                    ))}
                  </select>
                </>
              )}

              {state.cards.length > 1 && (
                <>
                  <label htmlFor={`${baseId}-card`} className="sr-only">Filter by card</label>
                  <select
                    id={`${baseId}-card`}
                    value={cardFilter}
                    onChange={(e) => setCardFilter(e.target.value)}
                    className="h-9 sm:h-8 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-base sm:text-xs text-[var(--pf-ink)] outline-none max-w-[210px]"
                  >
                    <option value="all">All Cards</option>
                    {state.cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {formatCardLabel(c)}
                        {activeOwners.length > 1 ? ` · ${getOwnerDisplayName(c.ownerTag, ownerProfiles)}` : ''}
                        {!c.active ? ' (Archived)' : ''}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {activeTab === 'perks' && (
                <>
                  <label htmlFor={`${baseId}-cadence`} className="sr-only">Filter by cadence</label>
                  <select
                    id={`${baseId}-cadence`}
                    value={cadenceFilter}
                    onChange={(e) => setCadenceFilter(e.target.value as 'all' | PerkCadence)}
                    className="h-9 sm:h-8 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-base sm:text-xs text-[var(--pf-ink)] outline-none"
                  >
                    <option value="all">All Cadences</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="semiannual">Semi-Annual</option>
                    <option value="annual_calendar">Annual (Cal)</option>
                    <option value="annual_cardmember">Cardmember Yr</option>
                    <option value="multi_year">Multi-Year</option>
                    <option value="one_time">One-Time</option>
                  </select>
                </>
              )}

              <label htmlFor={`${baseId}-status`} className="sr-only">Filter by status</label>
              <select
                id={`${baseId}-status`}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as DirectoryStatusFilter)}
                className="h-9 sm:h-8 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-base sm:text-xs text-[var(--pf-ink)] outline-none"
              >
                <option value="all">All Status</option>
                <option value="unused">Unused</option>
                <option value="partial">Partial</option>
                <option value="used">Used / Hit</option>
                <option value="has_match">Has Tx Match</option>
                <option value="snoozed">Snoozed</option>
                <option value="expired">Expired</option>
              </select>

              <label htmlFor={`${baseId}-sort`} className="sr-only">Sort perks</label>
              <select
                id={`${baseId}-sort`}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as DirectorySort)}
                className="h-9 sm:h-8 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-base sm:text-xs text-[var(--pf-ink)] outline-none"
              >
                <option value="urgent">Sort: Urgent</option>
                <option value="days_left">Sort: Days Left</option>
                <option value="value">Sort: Value</option>
                <option value="card">Sort: Card</option>
              </select>

              <label htmlFor={`${baseId}-muted`} className="inline-flex items-center gap-1.5 text-[11px] text-[var(--pf-ink-sec)] cursor-pointer select-none px-1 whitespace-nowrap">
                <input
                  id={`${baseId}-muted`}
                  type="checkbox"
                  checked={showDisabledPerks}
                  onChange={(e) => setShowDisabledPerks(e.target.checked)}
                  className="rounded border-[var(--pf-border)]"
                />
                <span>Show muted</span>
              </label>

              <button
                type="button"
                onClick={() => onOpenAddPerk(cardFilter !== 'all' ? cardFilter : state.cards[0]?.id, activeTab === 'offers' ? 'sub_tracker' : 'credit')}
                disabled={state.cards.length === 0}
                className="pf-pressable h-9 sm:h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{activeTab === 'offers' ? 'Add Offer / SUB' : 'Add Perk'}</span>
              </button>
            </div>

            {filteredPerks.length === 0 ? (
              <div className="p-8 rounded-[var(--pf-radius-sm)] border border-dashed border-[var(--pf-border-strong)] text-center space-y-2">
                <Sparkles className="w-5 h-5 mx-auto text-[var(--pf-ink-muted)]" />
                <p className="text-xs font-medium text-[var(--pf-ink)]">
                  {state.cards.length === 0
                    ? 'Add a credit card first to start tracking perks.'
                    : hasActiveFilters
                      ? 'No perks match the current filter.'
                      : activeTab === 'offers'
                        ? 'No one-time offers or sign-up bonuses tracked yet.'
                        : 'No perks configured yet.'}
                </p>
                {state.cards.length === 0 ? (
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onOpenAddCard}
                      className="h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      + Add Card
                    </button>
                    <button
                      type="button"
                      onClick={onLoadSampleCards}
                      className="h-8 px-3 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      Load Sample Cards
                    </button>
                  </div>
                ) : hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="h-8 px-3 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="divide-y divide-[var(--pf-border)] rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-canvas)]/40">
                {filteredPerks.map((perk) => {
                  const card = cardById.get(perk.cardId)!;
                  return (
                    <PerkDirectoryRow
                      key={perk.id}
                      perk={perk}
                      card={card}
                      ev={evalByPerkId.get(perk.id)}
                      match={matchByPerkId.get(perk.id)}
                      showOwnerBadge={activeOwners.length > 1}
                      onQuickMarkUsed={onQuickMarkUsed}
                      onConfirmTxMatch={onConfirmTxMatch}
                      onDismissTxMatch={onDismissTxMatch}
                      onOpenLogUsage={onOpenLogUsage}
                      onOpenEditPerk={onOpenEditPerk}
                      onTogglePerkEnabled={onTogglePerkEnabled}
                      onSnoozePerk={onSnoozePerk}
                      onClearSnooze={onClearSnooze}
                      onDeletePerk={onDeletePerk}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CARDS TAB */}
        {activeTab === 'cards' && (
          <div className="space-y-3" role="tabpanel" aria-label="Tracked Cards">
            {detectedAccounts.length > 0 && (
              <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/30 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[var(--pf-ink)] min-w-0 flex-1">
                  <strong className="text-[var(--pf-accent-ink)]">
                    {detectedAccounts.length} unlinked credit {detectedAccounts.length === 1 ? 'card' : 'cards'} detected
                  </strong>{' '}
                  from your synced accounts ({detectedAccounts.map((d) => d.accountName).slice(0, 3).join(', ')}
                  {detectedAccounts.length > 3 ? '…' : ''})
                </div>
                <button
                  type="button"
                  onClick={() => onAutoImportDetected(detectedAccounts)}
                  className="pf-pressable h-7 px-3 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>Auto-Add All</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[var(--pf-ink-muted)] min-w-0 flex-1">
                Supports duplicate cards across household owners ({getOwnerDisplayName('primary', ownerProfiles)}, {getOwnerDisplayName('partner', ownerProfiles)}, {getOwnerDisplayName('joint', ownerProfiles)}).
              </span>
              <button
                type="button"
                onClick={onOpenAddCard}
                className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Card</span>
              </button>
            </div>

            {state.cards.length === 0 ? (
              <div className="p-8 rounded-[var(--pf-radius-sm)] border border-dashed border-[var(--pf-border-strong)] text-center space-y-2">
                <CreditCard className="w-5 h-5 mx-auto text-[var(--pf-ink-muted)]" />
                <p className="text-xs text-[var(--pf-ink-muted)]">No credit cards tracked yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {state.cards.map((card) => {
                  const cs = summary.cardSummaries.find((s) => s.card.id === card.id);
                  const pool = card.pointsPoolId ? poolById.get(card.pointsPoolId) : undefined;
                  const cardLabel = formatCardLabel(card);
                  const ownerLabel = getOwnerDisplayName(card.ownerTag, ownerProfiles);
                  return (
                    <div
                      key={card.id}
                      className={clsx(
                        'p-3.5 rounded-[var(--pf-radius-sm)] border flex flex-col gap-2 min-w-0',
                        card.active
                          ? 'bg-[var(--pf-canvas)]/40 border-[var(--pf-border)]'
                          : 'bg-[var(--pf-surface-alt)]/30 border-dashed border-[var(--pf-border-strong)]'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={clsx(
                                'text-xs sm:text-[13px] font-semibold truncate',
                                card.active ? 'text-[var(--pf-ink)]' : 'text-[var(--pf-ink-sec)]'
                              )}
                            >
                              {card.nickname}
                            </span>
                            {card.last4 && <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">••••{card.last4}</span>}
                            <OwnerBadge owner={card.ownerTag} size="compact" />
                            {!card.active && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] border border-dashed border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)]">
                                Archived
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5 tabular-nums">
                            {card.issuer} · Fee {fmtMoney(card.annualFee)}
                            {card.anniversaryDate ? ` · Anniv ${card.anniversaryDate}` : ''}
                            {pool ? ` · Pool: ${pool.name}` : ''}
                          </div>
                        </div>
                      </div>

                      {cs && card.active && (
                        <div className="space-y-1">
                          <div className="flex justify-between gap-2 text-[11px] tabular-nums">
                            <span className="text-[var(--pf-ink-muted)] truncate">
                              {fmtMoney(cs.creditsCapturedYtd)} / {fmtMoney(cs.creditsAvailableYtd)} credits captured
                              {cs.subBonusValueYtd > 0 ? ` · +${fmtMoney(cs.subBonusValueYtd)} SUB` : ''}
                            </span>
                            <span className={clsx('shrink-0', cs.netCreditsVsFee >= 0 ? 'text-[var(--pf-pos-ink)] font-semibold' : 'text-[var(--pf-neg-ink)] font-semibold')}>
                              {cs.card.annualFee > 0 ? `${cs.netCreditsVsFee >= 0 ? '+' : ''}${fmtMoney(cs.netCreditsVsFee)}` : '$0 fee'}
                            </span>
                          </div>
                          <CardProgressBar pct={cs.coveragePct} color="var(--pf-accent)" size="micro" ariaLabel={`${cardLabel} (${ownerLabel}) fee coverage`} />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenEditCard(card)}
                          aria-label={`Edit ${cardLabel} (${ownerLabel})`}
                          className="h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAddPerk(card.id, 'credit')}
                          aria-label={`Add perk to ${cardLabel} (${ownerLabel})`}
                          className="h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-accent-ink)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Perk</span>
                        </button>
                        {onDuplicateCard && (
                          <button
                            type="button"
                            onClick={() => onDuplicateCard(card)}
                            aria-label={`Duplicate ${cardLabel} for household member`}
                            title="Duplicate card & perks (e.g. for Partner/P2)"
                            className="h-7 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Duplicate</span>
                          </button>
                        )}
                        <div className="ml-auto flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleCardActive(card.id)}
                            aria-label={`${card.active ? 'Archive' : 'Restore'} ${cardLabel} (${ownerLabel})`}
                            className="h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            {card.active ? <Archive className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
                            <span>{card.active ? 'Archive' : 'Restore'}</span>
                          </button>
                          {onDeleteCard && (
                            <ConfirmDeleteButton
                              compactIcon
                              ariaLabel={`Delete ${cardLabel} (${ownerLabel}) and its perks`}
                              onConfirm={() => onDeleteCard(card.id)}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* POINTS & LOG TAB */}
        {activeTab === 'points' && (
          <div className="space-y-4" role="tabpanel" aria-label="Points and Redemptions">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[var(--pf-ink-sec)] tabular-nums min-w-0">
                Total Portfolio: <strong className="text-[var(--pf-ink)]">{Math.round(summary.totalPointsBalance).toLocaleString()} pts</strong> (~{fmtMoney(summary.totalPointsEstValue)})
                {summary.avgRealizedCppYtd !== null ? (
                  <span className="ml-2 text-[var(--pf-pos-ink)] font-semibold">
                    · YTD Avg: {summary.avgRealizedCppYtd.toFixed(2)}¢/pt
                  </span>
                ) : summary.avgRealizedCpp !== null ? (
                  <span className="ml-2 text-[var(--pf-pos-ink)] font-semibold">
                    · All-time Avg: {summary.avgRealizedCpp.toFixed(2)}¢/pt
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onOpenRedemptionModal()}
                className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Redemption</span>
              </button>
            </div>

            {/* Editable Points Pools */}
            <div className="divide-y divide-[var(--pf-border)] rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-canvas)]/40">
              {state.pointsPools.length === 0 ? (
                <div className="p-4 text-xs text-center text-[var(--pf-ink-muted)]">No points pools yet. Add one below or link a card from a preset.</div>
              ) : (
                state.pointsPools.map((pool) => (
                  <PoolEditorRow
                    key={pool.id}
                    pool={pool}
                    linkedCards={cardsByPoolId.get(pool.id) || []}
                    showOwnerBadge={activeOwners.length > 1}
                    onSavePool={onSavePool}
                    onOpenRedemptionModal={onOpenRedemptionModal}
                    onDeletePool={onDeletePool}
                  />
                ))
              )}
            </div>

            {/* Add New Custom Pool */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPoolName.trim()) return;
                const bal = Number(newPoolBal.replace(/,/g, ''));
                const cpp = Number(newPoolCpp);
                onSavePool({
                  id: `pool_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  name: newPoolName.trim(),
                  currency: newPoolCurrency,
                  balancePoints: Number.isFinite(bal) && bal >= 0 ? Math.round(bal) : 0,
                  centsPerPoint: Number.isFinite(cpp) && cpp >= 0 ? Math.min(25, cpp) : 1,
                  updatedAt: Date.now(),
                });
                setNewPoolName('');
                setNewPoolBal('');
              }}
              className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end p-3 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40"
            >
              <div className="sm:col-span-2">
                <label htmlFor={`${baseId}-new-pool-name`} className={LABEL_CLASS}>Pool Name</label>
                <input
                  id={`${baseId}-new-pool-name`}
                  type="text"
                  placeholder="e.g. P2 Amex MR"
                  value={newPoolName}
                  onChange={(e) => setNewPoolName(e.target.value)}
                  className={clsx(INPUT_CLASS, 'h-9 sm:h-8')}
                />
              </div>
              <div>
                <label htmlFor={`${baseId}-new-pool-cur`} className={LABEL_CLASS}>Program</label>
                <select
                  id={`${baseId}-new-pool-cur`}
                  value={newPoolCurrency}
                  onChange={(e) => {
                    const cur = e.target.value as RewardPointsCurrency;
                    setNewPoolCurrency(cur);
                    setNewPoolCpp(String(POINTS_CURRENCY_META[cur].defaultCpp));
                  }}
                  className={clsx(INPUT_CLASS, 'h-9 sm:h-8')}
                >
                  {Object.entries(POINTS_CURRENCY_META).map(([k, v]) => (
                    <option key={k} value={k}>{v.shortLabel}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${baseId}-new-pool-bal`} className={LABEL_CLASS}>Balance</label>
                <input
                  id={`${baseId}-new-pool-bal`}
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={newPoolBal}
                  onChange={(e) => setNewPoolBal(e.target.value)}
                  className={clsx(INPUT_CLASS, 'h-9 sm:h-8')}
                />
              </div>
              <div>
                <label htmlFor={`${baseId}-new-pool-cpp`} className={LABEL_CLASS}>¢/pt</label>
                <input
                  id={`${baseId}-new-pool-cpp`}
                  type="text"
                  inputMode="decimal"
                  placeholder="1.7"
                  value={newPoolCpp}
                  onChange={(e) => setNewPoolCpp(e.target.value)}
                  className={clsx(INPUT_CLASS, 'h-9 sm:h-8')}
                />
              </div>
              <button
                type="submit"
                className="h-9 sm:h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                + Add Pool
              </button>
            </form>

            {/* Redemption History */}
            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-[var(--pf-ink-muted)] flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5" />
                <span>Redemption History ({state.redemptions.length})</span>
              </div>
              {state.redemptions.length === 0 ? (
                <p className="text-xs text-[var(--pf-ink-muted)] py-2">No redemptions logged yet.</p>
              ) : (
                <div className="divide-y divide-[var(--pf-border)] rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-canvas)]/40">
                  {[...state.redemptions]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((r) => {
                      const pool = poolById.get(r.poolId);
                      const poolLabel = pool?.name || r.poolNameSnapshot || 'Deleted pool';
                      const cpp = computeRealizedCpp(r.pointsSpent, r.cashValueReceived);
                      const redLabel = `${r.partner || poolLabel} on ${r.date}`;
                      return (
                        <div key={r.id} className="p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold text-[var(--pf-ink)]">{r.partner || poolLabel}</span>
                            <span className="text-[11px] text-[var(--pf-ink-muted)] ml-2 tabular-nums">
                              <span className="whitespace-nowrap">{r.date}</span> · {Math.round(r.pointsSpent).toLocaleString()} {poolLabel}
                              {r.note ? ` · ${r.note}` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums ml-auto">
                            <span className="font-semibold text-[var(--pf-pos-ink)]">{fmtMoneyAuto(r.cashValueReceived)}</span>
                            <span className="text-[10.5px] text-[var(--pf-ink-muted)]">{cpp !== null ? `${cpp.toFixed(2)}¢/pt` : '—'}</span>
                            <ConfirmDeleteButton
                              compactIcon
                              ariaLabel={`Delete redemption ${redLabel}`}
                              onConfirm={() => onDeleteRedemption(r.id)}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* REMINDERS & .ICS TAB */}
        {activeTab === 'reminders' && (
          <div className="space-y-4" role="tabpanel" aria-label="Alerts and Calendar Export">
            <div className="p-3.5 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-canvas)]/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--pf-ink)]">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />
                  <span>Default Reminder Lead Windows (days before expiration)</span>
                </div>
                <span className="text-[10.5px] text-[var(--pf-ink-muted)]">
                  Card presets updated {PRESETS_LAST_UPDATED}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
                {REMINDER_PREF_FIELDS.map((f) => {
                  const inputId = `${baseId}-pref-${f.key}`;
                  return (
                    <div key={f.key}>
                      <label htmlFor={inputId} className={LABEL_CLASS}>
                        {f.label} <span className="text-[var(--pf-ink-muted)]">(1–{f.max}d)</span>
                      </label>
                      <input
                        id={inputId}
                        type="number"
                        min={1}
                        max={f.max}
                        value={prefsDraftStrings[f.key] ?? ''}
                        onChange={(e) =>
                          setPrefsDraftStrings((prev) => ({
                            ...prev,
                            [f.key]: e.target.value,
                          }))
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {state.reminderPrefs.dismissedBannerDate === effectiveToday ? (
                  <button
                    type="button"
                    onClick={() => onSaveReminderPrefs({ ...parsePrefsDraft(), dismissedBannerDate: null })}
                    className="text-[11px] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] underline cursor-pointer"
                  >
                    Show dismissed alert banner again today
                  </button>
                ) : (
                  <span className="text-[11px] text-[var(--pf-ink-muted)]">
                    Critical banner shows automatically when a perk has ≤3 days left.
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onSaveReminderPrefs(parsePrefsDraft())}
                  className="pf-pressable h-8 px-4 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Save Lead Times
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 max-w-lg min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pf-ink)]">
                  <CalendarClock className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
                  <span>Calendar Reminders (.ics Export)</span>
                </div>
                <p className="text-[11px] text-[var(--pf-ink-muted)] leading-relaxed">
                  Exports a standard .ics calendar file with built-in alarm triggers for every open expiring perk, SUB deadline, and upcoming annual fee renewal. Import into Apple Calendar, Google Calendar, or Outlook.
                </p>
              </div>
              <button
                type="button"
                onClick={onExportIcs}
                className="pf-pressable h-8 px-3.5 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .ics</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
};

// =========================================================================
// 2. CARD EDITOR MODAL (Preset picker, duplicate-safe linking, owner, renewal)
// =========================================================================
export interface CardEditorModalProps {
  isOpen: boolean;
  editingCard: TrackedRewardCard | null;
  syncedCreditAccounts: any[];
  existingPools: RewardPointsPool[];
  ownershipMap?: AccountOwnershipMap;
  onSaveCard: (card: TrackedRewardCard, newPerks: CardBenefitPerk[], newPool: RewardPointsPool | null) => void;
  onDeleteCard?: (cardId: string) => void;
  onClose: () => void;
}

export const CardEditorModal: React.FC<CardEditorModalProps> = ({
  isOpen,
  editingCard,
  syncedCreditAccounts,
  existingPools,
  ownershipMap,
  onSaveCard,
  onDeleteCard,
  onClose,
}) => {
  const isNew = !editingCard;
  const baseId = useId();
  const ownerProfiles = getActiveOwnerProfiles();
  const [presetId, setPresetId] = useState('amex_gold');
  const [linkedAccountId, setLinkedAccountId] = useState<string>('');
  const [nickname, setNickname] = useState('');
  const [issuer, setIssuer] = useState('');
  const [last4, setLast4] = useState('');
  const [ownerTag, setOwnerTag] = useState<AccountOwnership>('primary');
  const [annualFee, setAnnualFee] = useState('0');
  const [anniversaryDate, setAnniversaryDate] = useState('');
  const [annivError, setAnnivError] = useState<string | null>(null);
  const [poolId, setPoolId] = useState<string>('auto');
  const [notes, setNotes] = useState('');
  const [selectedPerkIdxs, setSelectedPerkIdxs] = useState<number[]>([]);

  const editingCardId = editingCard?.id ?? null;
  useEffect(() => {
    if (!isOpen) return;
    setAnnivError(null);
    if (editingCard) {
      setPresetId(editingCard.presetId || 'custom');
      setLinkedAccountId(editingCard.linkedAccountId || '');
      setNickname(editingCard.nickname);
      setIssuer(editingCard.issuer);
      setLast4(editingCard.last4 || '');
      setOwnerTag(editingCard.ownerTag);
      setAnnualFee(String(editingCard.annualFee));
      setAnniversaryDate(editingCard.anniversaryDate || '');
      setPoolId(editingCard.pointsPoolId || 'none');
      setNotes(editingCard.notes || '');
      setSelectedPerkIdxs([]);
    } else {
      const def = getCardPresetById('amex_gold') || CREDIT_CARD_PRESETS[0];
      setPresetId(def.id);
      setLinkedAccountId('');
      setNickname(def.name);
      setIssuer(def.issuer);
      setLast4('');
      setOwnerTag('primary');
      setAnnualFee(String(def.annualFee));
      setAnniversaryDate('');
      setPoolId('auto');
      setNotes('');
      setSelectedPerkIdxs(def.perks.map((_, i) => i));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingCardId]);

  const activePreset = getCardPresetById(presetId) || getCardPresetById('custom')!;

  const applyPreset = (id: string) => {
    setPresetId(id);
    const p = getCardPresetById(id);
    if (!p) return;
    setNickname(p.name);
    setIssuer(p.issuer);
    setAnnualFee(String(p.annualFee));
    setSelectedPerkIdxs(p.perks.map((_, i) => i));
  };

  const handleLinkAccount = (accId: string) => {
    setLinkedAccountId(accId);
    if (!accId || editingCard) return;
    const acc = syncedCreditAccounts.find((a) => String(a.id) === accId);
    if (!acc) return;
    if (ownershipMap) {
      setOwnerTag(getAccountOwnership(acc, ownershipMap));
    }
    const l4 = extractLast4Digits(acc.name);
    if (l4) setLast4(l4);
    const match = suggestCardPreset(acc.name || '', acc.orgName || '');
    if (match) {
      applyPreset(match.preset.id);
    } else {
      setNickname(acc.name || '');
      setIssuer(acc.orgName || 'Issuer');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawAnniv = anniversaryDate.trim();
    let normalizedAnniv: string | undefined = undefined;
    if (rawAnniv !== '') {
      normalizedAnniv = normalizeAnniversaryDate(rawAnniv);
      if (!normalizedAnniv) {
        setAnnivError('Use MM-DD (e.g. 04-28)');
        return;
      }
    }
    setAnnivError(null);
    const cleanFee = Math.max(0, Number(annualFee) || 0);
    if (editingCard) {
      onSaveCard(
        {
          ...editingCard,
          linkedAccountId: linkedAccountId || null,
          nickname: nickname.trim() || editingCard.nickname,
          issuer: issuer.trim() || editingCard.issuer,
          last4: last4.replace(/\D/g, '').slice(-4) || undefined,
          ownerTag,
          annualFee: cleanFee,
          anniversaryDate: normalizedAnniv,
          pointsPoolId: poolId === 'none' ? null : poolId === 'auto' ? editingCard.pointsPoolId : poolId,
          notes: notes.trim() || undefined,
        },
        [],
        null
      );
      onClose();
      return;
    }

    const built = buildCardFromPreset({
      preset: activePreset,
      linkedAccountId: linkedAccountId || null,
      nickname: nickname.trim() || activePreset.name,
      ownerTag,
      last4: last4 || undefined,
      anniversaryDate: normalizedAnniv,
      annualFeeOverride: cleanFee,
      existingPools,
      reuseMatchingPool: poolId === 'auto',
      includePerkIndexes: selectedPerkIdxs,
    });
    if (poolId !== 'auto' && poolId !== 'none') {
      built.card.pointsPoolId = poolId;
      built.newPool = null;
    } else if (poolId === 'none') {
      built.card.pointsPoolId = null;
      built.newPool = null;
    }
    built.card.issuer = issuer.trim() || built.card.issuer;
    built.card.notes = notes.trim() || undefined;
    onSaveCard(built.card, built.perks, built.newPool);
    onClose();
  };

  const editTitle = editingCard
    ? `Edit ${formatCardLabel(editingCard)} (${getOwnerDisplayName(editingCard.ownerTag, ownerProfiles)})`
    : 'Add Credit Card';

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={editTitle}
      subtitle={
        isNew
          ? `Link a synced account for local auto-matching or add manually. Presets updated ${PRESETS_LAST_UPDATED}.`
          : 'Update nickname, annual fee, renewal date, synced account, or points pool linkage.'
      }
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {isNew ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${baseId}-link-acc`} className={LABEL_CLASS}>Link Synced Card Account (Optional)</label>
              <select
                id={`${baseId}-link-acc`}
                value={linkedAccountId}
                onChange={(e) => handleLinkAccount(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Manual / standalone card</option>
                {syncedCreditAccounts.map((acc) => (
                  <option key={acc.id} value={String(acc.id)}>
                    {acc.name}{acc.orgName ? ` (${acc.orgName})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${baseId}-preset`} className={LABEL_CLASS}>Card Preset Template</label>
              <select
                id={`${baseId}-preset`}
                value={presetId}
                onChange={(e) => applyPreset(e.target.value)}
                className={INPUT_CLASS}
              >
                {CREDIT_CARD_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.annualFee > 0 ? `$${p.annualFee}/yr` : 'No fee'})
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : syncedCreditAccounts.length > 0 ? (
          <div>
            <label htmlFor={`${baseId}-link-acc-edit`} className={LABEL_CLASS}>Linked Synced Account</label>
            <select
              id={`${baseId}-link-acc-edit`}
              value={linkedAccountId}
              onChange={(e) => setLinkedAccountId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Manual / standalone card</option>
              {syncedCreditAccounts.map((acc) => (
                <option key={acc.id} value={String(acc.id)}>
                  {acc.name}{acc.orgName ? ` (${acc.orgName})` : ''}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor={`${baseId}-nickname`} className={LABEL_CLASS}>Card Nickname</label>
            <input
              id={`${baseId}-nickname`}
              data-modal-autofocus="true"
              type="text"
              required
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="e.g. Alex Amex Platinum"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={`${baseId}-last4`} className={LABEL_CLASS}>Last 4 Digits</label>
            <input
              id={`${baseId}-last4`}
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))}
              placeholder="1008"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
          <div>
            <label htmlFor={`${baseId}-issuer`} className={LABEL_CLASS}>Issuer</label>
            <input
              id={`${baseId}-issuer`}
              type="text"
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={`${baseId}-owner`} className={LABEL_CLASS}>Owner</label>
            <select
              id={`${baseId}-owner`}
              value={ownerTag}
              onChange={(e) => setOwnerTag(e.target.value as AccountOwnership)}
              className={INPUT_CLASS}
            >
              <option value="primary">{getOwnerDisplayName('primary', ownerProfiles)}</option>
              <option value="partner">{getOwnerDisplayName('partner', ownerProfiles)}</option>
              <option value="joint">{getOwnerDisplayName('joint', ownerProfiles)}</option>
            </select>
          </div>
          <div>
            <label htmlFor={`${baseId}-fee`} className={LABEL_CLASS}>Annual Fee ($)</label>
            <input
              id={`${baseId}-fee`}
              type="number"
              min={0}
              step="any"
              value={annualFee}
              onChange={(e) => setAnnualFee(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={`${baseId}-anniv`} className={LABEL_CLASS}>Anniversary (MM-DD)</label>
            <input
              id={`${baseId}-anniv`}
              type="text"
              value={anniversaryDate}
              aria-invalid={Boolean(annivError)}
              onChange={(e) => {
                setAnniversaryDate(e.target.value);
                if (annivError) setAnnivError(null);
              }}
              placeholder="04-28"
              className={clsx(INPUT_CLASS, annivError && 'border-[var(--pf-neg)]')}
            />
            {annivError && (
              <p className="text-[10.5px] text-[var(--pf-neg-ink)] mt-1">{annivError}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor={`${baseId}-pool`} className={LABEL_CLASS}>Points / Miles Pool</label>
          <select
            id={`${baseId}-pool`}
            value={poolId}
            onChange={(e) => setPoolId(e.target.value)}
            className={INPUT_CLASS}
          >
            {isNew && <option value="auto">Auto-share matching issuer pool (or create new)</option>}
            <option value="none">No points pool</option>
            {existingPools.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({Math.round(p.balancePoints).toLocaleString()} pts)
              </option>
            ))}
          </select>
        </div>

        {isNew && activePreset.perks.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL_CLASS}>Prefilled Perks ({selectedPerkIdxs.length}/{activePreset.perks.length})</span>
              <button
                type="button"
                onClick={() =>
                  setSelectedPerkIdxs(
                    selectedPerkIdxs.length === activePreset.perks.length ? [] : activePreset.perks.map((_, i) => i)
                  )
                }
                className="text-[11px] text-[var(--pf-accent-ink)] cursor-pointer whitespace-nowrap"
              >
                {selectedPerkIdxs.length === activePreset.perks.length ? 'Uncheck all' : 'Check all'}
              </button>
            </div>
            <div className="max-h-40 overflow-y-auto rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] divide-y divide-[var(--pf-border)] bg-[var(--pf-canvas)]/40">
              {activePreset.perks.map((tpl, idx) => {
                const checked = selectedPerkIdxs.includes(idx);
                return (
                  <label key={tpl.title} className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-[var(--pf-surface-alt)]/40">
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedPerkIdxs((prev) =>
                            checked ? prev.filter((i) => i !== idx) : [...prev, idx]
                          )
                        }
                      />
                      <span className="truncate text-[var(--pf-ink)]">{tpl.title}</span>
                    </span>
                    <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums shrink-0 whitespace-nowrap">
                      {tpl.targetTransactionCount
                        ? `${tpl.targetTransactionCount} tx/mo`
                        : tpl.isMonetary === false
                          ? 'Benefit'
                          : fmtMoneyAuto(tpl.valueAmount)} · {tpl.cadence.replace('_', ' ')}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label htmlFor={`${baseId}-notes`} className={LABEL_CLASS}>Notes / Retention Offer (Optional)</label>
          <input
            id={`${baseId}-notes`}
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Retention 25k MR for $3k spend"
            className={INPUT_CLASS}
          />
        </div>

        <div className="sticky -bottom-4 sm:-bottom-5 -mx-4 sm:-mx-5 px-4 sm:px-5 py-3 bg-[var(--pf-surface)] border-t border-[var(--pf-border)] flex flex-wrap items-center justify-between gap-2">
          {!isNew && onDeleteCard && editingCard ? (
            <ConfirmDeleteButton
              label="Delete Card"
              confirmLabel="Confirm Delete"
              ariaLabel={`Delete ${formatCardLabel(editingCard)}`}
              onConfirm={() => {
                onDeleteCard(editingCard.id);
                onClose();
              }}
              className="h-8 px-3"
            />
          ) : (
            <span className="text-[11px] text-[var(--pf-ink-muted)]">All preset perks can be edited or muted later.</span>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink-sec)] cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 px-4 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              {isNew ? 'Add Card & Perks' : 'Save Changes'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
};

// =========================================================================
// 3. PERK / OFFER / SUB EDITOR MODAL
// =========================================================================
export interface PerkEditorModalProps {
  isOpen: boolean;
  editingPerk: CardBenefitPerk | null;
  defaultCardId?: string;
  defaultKind?: PerkKind;
  cards: TrackedRewardCard[];
  onSavePerk: (perk: CardBenefitPerk) => void;
  onDeletePerk?: (perkId: string) => void;
  onClose: () => void;
}

export const PerkEditorModal: React.FC<PerkEditorModalProps> = ({
  isOpen,
  editingPerk,
  defaultCardId,
  defaultKind = 'credit',
  cards,
  onSavePerk,
  onDeletePerk,
  onClose,
}) => {
  const today = getLocalTodayKey();
  const baseId = useId();
  const ownerProfiles = getActiveOwnerProfiles();
  const hasMultiOwners = useMemo(() => new Set(cards.map((c) => c.ownerTag)).size > 1, [cards]);

  const [cardId, setCardId] = useState('');
  const [kind, setKind] = useState<PerkKind>(defaultKind);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PerkCategory>('travel');
  const [isMonetary, setIsMonetary] = useState(true);
  const [valueAmount, setValueAmount] = useState('50');
  const [targetSpendAmount, setTargetSpendAmount] = useState('4000');
  const [targetTxCount, setTargetTxCount] = useState('');
  const [cadence, setCadence] = useState<PerkCadence>('monthly');
  const [multiYearInterval, setMultiYearInterval] = useState('4');
  const [startDate, setStartDate] = useState(today);
  const [expiresAt, setExpiresAt] = useState(addDaysLocal(today, 90));
  const [dateError, setDateError] = useState<string | null>(null);
  const [matchMode, setMatchMode] = useState<PerkMatchMode>('credit');
  const [keywordsText, setKeywordsText] = useState('');
  const [leadDays, setLeadDays] = useState('');
  const [notes, setNotes] = useState('');

  const editingPerkId = editingPerk?.id ?? null;
  useEffect(() => {
    if (!isOpen) return;
    setDateError(null);
    if (editingPerk) {
      setCardId(editingPerk.cardId);
      setKind(editingPerk.kind);
      setTitle(editingPerk.title);
      setCategory(editingPerk.category);
      setIsMonetary(editingPerk.isMonetary);
      setValueAmount(String(editingPerk.valueAmount));
      setTargetSpendAmount(String(editingPerk.targetSpendAmount || 4000));
      setTargetTxCount(editingPerk.targetTransactionCount ? String(editingPerk.targetTransactionCount) : '');
      setCadence(editingPerk.cadence);
      setMultiYearInterval(String(editingPerk.multiYearInterval || 4));
      setStartDate(editingPerk.startDate || today);
      setExpiresAt(editingPerk.expiresAt || addDaysLocal(today, 90));
      setMatchMode(editingPerk.matchMode);
      setKeywordsText(editingPerk.matchKeywords.join(', '));
      setLeadDays(editingPerk.reminderLeadDays != null ? String(editingPerk.reminderLeadDays) : '');
      setNotes(editingPerk.notes || '');
    } else {
      setCardId(defaultCardId || cards[0]?.id || '');
      setKind(defaultKind);
      setTitle('');
      setCategory(defaultKind === 'sub_tracker' ? 'bonus' : defaultKind === 'offer' ? 'offer' : 'travel');
      setIsMonetary(defaultKind !== 'benefit');
      setValueAmount(defaultKind === 'sub_tracker' ? '1000' : defaultKind === 'offer' ? '25' : defaultKind === 'benefit' ? '0' : '50');
      setTargetSpendAmount('4000');
      setTargetTxCount('');
      setCadence(defaultKind === 'sub_tracker' || defaultKind === 'offer' ? 'one_time' : 'monthly');
      setMultiYearInterval('4');
      setStartDate(today);
      setExpiresAt(addDaysLocal(today, 90));
      setMatchMode(defaultKind === 'offer' ? 'credit' : 'manual_only');
      setKeywordsText('');
      setLeadDays('');
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingPerkId, defaultCardId, defaultKind]);

  const handleKindChange = (nextKind: PerkKind) => {
    const prevKind = kind;
    setKind(nextKind);
    setDateError(null);
    if (nextKind === 'sub_tracker') {
      setCadence('one_time');
      setIsMonetary(true);
      setCategory('bonus');
      setMatchMode('manual_only');
      setKeywordsText('');
      if (prevKind !== 'sub_tracker' && (valueAmount === '50' || valueAmount === '25' || valueAmount === '0')) {
        setValueAmount('1000');
      }
    } else if (nextKind === 'offer') {
      setCadence('one_time');
      setIsMonetary(true);
      setCategory('offer');
      setMatchMode('credit');
      if (prevKind === 'sub_tracker' || valueAmount === '0') {
        setValueAmount('25');
      }
    } else if (nextKind === 'benefit') {
      if (prevKind === 'sub_tracker' || prevKind === 'offer') setCadence('annual_cardmember');
      setIsMonetary(false);
      setValueAmount('0');
      setCategory('certificate');
      setMatchMode('manual_only');
      setKeywordsText('');
    } else {
      // credit
      if (prevKind === 'sub_tracker' || prevKind === 'offer') setCadence('monthly');
      setIsMonetary(true);
      setCategory('travel');
      if (prevKind === 'sub_tracker' || valueAmount === '0') setValueAmount('50');
      if (prevKind === 'sub_tracker') setMatchMode('credit');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardId || !title.trim()) return;
    const isOneTimeKind = kind === 'sub_tracker' || kind === 'offer' || cadence === 'one_time';
    if (isOneTimeKind && startDate && expiresAt && expiresAt < startDate) {
      setDateError('Deadline must be on or after the start date.');
      return;
    }
    setDateError(null);
    const parsedTxCount = targetTxCount.trim() ? Math.round(Number(targetTxCount)) : undefined;
    onSavePerk({
      id: editingPerk?.id || `perk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      cardId,
      kind,
      title: title.trim(),
      category,
      valueAmount: isMonetary || kind === 'sub_tracker' ? Math.max(0, Number(valueAmount) || 0) : 0,
      targetSpendAmount: kind === 'sub_tracker' ? Math.max(1, Number(targetSpendAmount) || 1) : undefined,
      targetTransactionCount:
        kind !== 'sub_tracker' && parsedTxCount && parsedTxCount > 0 ? Math.min(100, parsedTxCount) : undefined,
      isMonetary: kind === 'sub_tracker' ? true : isMonetary,
      cadence: kind === 'sub_tracker' || kind === 'offer' ? 'one_time' : cadence,
      dueDayOfMonth: editingPerk?.dueDayOfMonth,
      multiYearInterval: cadence === 'multi_year' ? Math.max(2, Math.round(Number(multiYearInterval) || 4)) : undefined,
      startDate: isOneTimeKind ? startDate : undefined,
      expiresAt: isOneTimeKind ? expiresAt : undefined,
      matchMode: kind === 'sub_tracker' ? 'manual_only' : matchMode,
      matchKeywords:
        kind === 'sub_tracker' || matchMode === 'manual_only'
          ? []
          : keywordsText
              .split(',')
              .map((k) => k.trim().toLowerCase())
              .filter((k) => k.length >= 2),
      reminderLeadDays: leadDays.trim() ? Math.max(0, Math.min(120, Math.round(Number(leadDays)))) : null,
      enabled: editingPerk ? editingPerk.enabled : true,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={editingPerk ? `Edit ${editingPerk.title}` : 'Add Card Perk / Offer / SUB'}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${baseId}-card`} className={LABEL_CLASS}>Card</label>
            <select id={`${baseId}-card`} value={cardId} onChange={(e) => setCardId(e.target.value)} className={INPUT_CLASS} required>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCardLabel(c)}
                  {hasMultiOwners ? ` · ${getOwnerDisplayName(c.ownerTag, ownerProfiles)}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${baseId}-kind`} className={LABEL_CLASS}>Type</label>
            <select
              id={`${baseId}-kind`}
              value={kind}
              onChange={(e) => handleKindChange(e.target.value as PerkKind)}
              className={INPUT_CLASS}
            >
              <option value="credit">Statement Credit ($)</option>
              <option value="benefit">Non-Dollar Benefit / Cert</option>
              <option value="sub_tracker">Sign-Up Bonus (SUB) Tracker</option>
              <option value="offer">One-Time Offer (Amex/Chase Offer)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor={`${baseId}-title`} className={LABEL_CLASS}>Title</label>
            <input
              id={`${baseId}-title`}
              data-modal-autofocus="true"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dining Credit, Hyatt FNC, 80k SUB"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={`${baseId}-cat`} className={LABEL_CLASS}>Category</label>
            <select
              id={`${baseId}-cat`}
              value={category}
              onChange={(e) => setCategory(e.target.value as PerkCategory)}
              className={INPUT_CLASS}
            >
              <option value="travel">Travel</option>
              <option value="dining">Dining</option>
              <option value="entertainment">Entertainment</option>
              <option value="retail">Retail / Shopping</option>
              <option value="rideshare">Rideshare</option>
              <option value="wellness">Wellness</option>
              <option value="fee_credit">Fee Credit (GE / TSA)</option>
              <option value="certificate">Lounge / Cert</option>
              <option value="offer">Card Offer</option>
              <option value="bonus">Bonus / SUB</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${baseId}-val`} className={LABEL_CLASS}>
              {kind === 'sub_tracker' ? 'Est. Bonus Value ($)' : 'Value per Period ($)'}
            </label>
            <input
              id={`${baseId}-val`}
              type="number"
              min={0}
              step="any"
              disabled={!isMonetary && kind !== 'sub_tracker'}
              value={valueAmount}
              onChange={(e) => setValueAmount(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          {kind === 'sub_tracker' ? (
            <div>
              <label htmlFor={`${baseId}-spend-target`} className={LABEL_CLASS}>Spend Target ($)</label>
              <input
                id={`${baseId}-spend-target`}
                type="number"
                min={1}
                step="any"
                required
                value={targetSpendAmount}
                onChange={(e) => setTargetSpendAmount(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          ) : (
            <div>
              <label htmlFor={`${baseId}-cadence`} className={LABEL_CLASS}>Reset Cadence</label>
              <select
                id={`${baseId}-cadence`}
                value={cadence}
                onChange={(e) => setCadence(e.target.value as PerkCadence)}
                className={INPUT_CLASS}
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="semiannual">Semi-Annual</option>
                <option value="annual_calendar">Annual (Jan–Dec)</option>
                <option value="annual_cardmember">Annual (Cardmember Yr)</option>
                <option value="multi_year">Multi-Year (e.g. Global Entry)</option>
                <option value="one_time">One-Time Expiration</option>
              </select>
            </div>
          )}
        </div>

        {cadence === 'multi_year' && (
          <div>
            <label htmlFor={`${baseId}-my-int`} className={LABEL_CLASS}>Interval (Years)</label>
            <input
              id={`${baseId}-my-int`}
              type="number"
              min={2}
              max={10}
              value={multiYearInterval}
              onChange={(e) => setMultiYearInterval(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        )}

        {(cadence === 'one_time' || kind === 'sub_tracker' || kind === 'offer') && (
          <div className="space-y-1">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${baseId}-start`} className={LABEL_CLASS}>Start Date</label>
                <input
                  id={`${baseId}-start`}
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (dateError) setDateError(null);
                  }}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor={`${baseId}-expires`} className={LABEL_CLASS}>Expires / Deadline</label>
                <input
                  id={`${baseId}-expires`}
                  type="date"
                  required
                  value={expiresAt}
                  aria-invalid={Boolean(dateError)}
                  onChange={(e) => {
                    setExpiresAt(e.target.value);
                    if (dateError) setDateError(null);
                  }}
                  className={clsx(INPUT_CLASS, dateError && 'border-[var(--pf-neg)]')}
                />
              </div>
            </div>
            {dateError && <p className="text-[10.5px] text-[var(--pf-neg-ink)]">{dateError}</p>}
          </div>
        )}

        {kind !== 'sub_tracker' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${baseId}-match`} className={LABEL_CLASS}>Auto-Match Mode</label>
              <select
                id={`${baseId}-match`}
                value={matchMode}
                onChange={(e) => setMatchMode(e.target.value as PerkMatchMode)}
                className={INPUT_CLASS}
              >
                <option value="credit">Statement credit (+)</option>
                <option value="spend">Qualifying purchase (-)</option>
                <option value="manual_only">Manual only</option>
              </select>
            </div>
            <div>
              <label htmlFor={`${baseId}-lead`} className={LABEL_CLASS}>Reminder Override (days)</label>
              <input
                id={`${baseId}-lead`}
                type="number"
                min={0}
                max={120}
                placeholder="Default"
                value={leadDays}
                onChange={(e) => setLeadDays(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>
        )}

        {kind !== 'sub_tracker' && (cadence === 'monthly' || Boolean(editingPerk?.targetTransactionCount)) && (
          <div>
            <label htmlFor={`${baseId}-tx-target`} className={LABEL_CLASS}>Monthly Transaction Count Goal (Optional, e.g. Bilt 5 tx)</label>
            <input
              id={`${baseId}-tx-target`}
              type="number"
              min={1}
              max={100}
              placeholder="Leave blank for standard dollar/boolean perk"
              value={targetTxCount}
              onChange={(e) => setTargetTxCount(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        )}

        {kind !== 'sub_tracker' && matchMode !== 'manual_only' && (
          <div>
            <label htmlFor={`${baseId}-keywords`} className={LABEL_CLASS}>Match Keywords (comma-separated)</label>
            <input
              id={`${baseId}-keywords`}
              type="text"
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              placeholder="e.g. resy, lululemon, uber"
              className={INPUT_CLASS}
            />
          </div>
        )}

        <div>
          <label htmlFor={`${baseId}-notes`} className={LABEL_CLASS}>Notes (Optional)</label>
          <input
            id={`${baseId}-notes`}
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="sticky -bottom-4 sm:-bottom-5 -mx-4 sm:-mx-5 px-4 sm:px-5 py-3 bg-[var(--pf-surface)] border-t border-[var(--pf-border)] flex items-center justify-between gap-2">
          {editingPerk && onDeletePerk ? (
            <ConfirmDeleteButton
              label="Delete"
              confirmLabel="Confirm?"
              ariaLabel={`Delete ${editingPerk.title}`}
              onConfirm={() => {
                onDeletePerk(editingPerk.id);
                onClose();
              }}
              className="h-8 px-3"
            />
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink-sec)] cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 px-4 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Save Perk
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
};

// =========================================================================
// 4. LOG PARTIAL / FULL PERK USAGE & HISTORY MODAL
// =========================================================================
export const LogPerkUsageModal: React.FC<{
  item: EvaluatedPerk | null;
  allUsages?: PerkUsageRecord[];
  onLogUsage: (usage: PerkUsageRecord) => void;
  onDeleteUsage: (usageId: string) => void;
  onClose: () => void;
}> = ({ item, allUsages, onLogUsage, onDeleteUsage, onClose }) => {
  const today = getLocalTodayKey();
  const baseId = useId();
  const ownerProfiles = getActiveOwnerProfiles();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');

  const itemPerkId = item?.perk.id ?? null;
  const itemPeriodKey = item?.window.periodKey ?? null;

  useEffect(() => {
    if (!item) return;
    const isCountTarget =
      item.perk.kind !== 'sub_tracker' &&
      typeof item.perk.targetTransactionCount === 'number' &&
      item.perk.targetTransactionCount > 0;
    const defAmt = isCountTarget
      ? 1
      : item.perk.isMonetary && item.perk.valueAmount > 0
        ? item.amountRemaining > 0
          ? item.amountRemaining
          : item.perk.valueAmount
        : item.perk.isMonetary && item.perk.valueAmount <= 0
          ? 25
          : 1;
    setAmount(String(Math.round(defAmt * 100) / 100));
    setDate(today);
    setNote('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemPerkId, itemPeriodKey]);

  // Keep remaining default amount fresh after partial save/delete without resetting date
  useEffect(() => {
    if (!item) return;
    const isCountTarget =
      item.perk.kind !== 'sub_tracker' &&
      typeof item.perk.targetTransactionCount === 'number' &&
      item.perk.targetTransactionCount > 0;
    if (!isCountTarget && item.perk.isMonetary && item.perk.valueAmount > 0 && item.amountRemaining > 0) {
      setAmount(String(Math.round(item.amountRemaining * 100) / 100));
    }
  }, [item?.amountRemaining, item?.perk.isMonetary, item?.perk.valueAmount, item?.perk.kind, item?.perk.targetTransactionCount]);

  if (!item) return null;
  const isSub = item.perk.kind === 'sub_tracker';
  const isCountTarget =
    !isSub &&
    typeof item.perk.targetTransactionCount === 'number' &&
    item.perk.targetTransactionCount > 0;
  const isVariableMonetary = !isSub && !isCountTarget && item.perk.isMonetary && item.perk.valueAmount <= 0;
  const showAmountInput = !isCountTarget && (isSub || item.perk.isMonetary);
  const ownerLabel = getOwnerDisplayName(item.card.ownerTag, ownerProfiles);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = showAmountInput ? Math.max(0.01, Number(amount) || 0) : 1;
    const derivedPeriodKey = derivePeriodKeyForDate(
      item.perk,
      item.card,
      date,
      allUsages || item.periodUsages
    );
    onLogUsage({
      id: `usage_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      perkId: item.perk.id,
      cardId: item.card.id,
      periodKey: derivedPeriodKey,
      amountUsed: val,
      date,
      source: 'manual',
      note: note.trim() || undefined,
      createdAt: Date.now(),
    });
    setNote('');
  };

  return (
    <ModalShell
      isOpen={Boolean(item)}
      onClose={onClose}
      title={`Log Use: ${item.perk.title}`}
      subtitle={`${formatCardLabel(item.card)} (${ownerLabel}) · ${item.window.label} (${item.window.startDate} to ${item.window.endDate})`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="p-2.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)]/60 border border-[var(--pf-border)] space-y-2">
          <div className="text-xs flex justify-between gap-2 tabular-nums">
            {isCountTarget ? (
              <>
                <span className="text-[var(--pf-ink-sec)]">
                  Progress: {Math.round(item.amountUsed)} / {item.perk.targetTransactionCount} qualifying tx
                </span>
                <span className="font-semibold text-[var(--pf-ink)]">
                  {item.status === 'used'
                    ? 'Goal Met'
                    : `${Math.max(0, item.perk.targetTransactionCount! - Math.round(item.amountUsed))} tx left`}
                </span>
              </>
            ) : !item.perk.isMonetary && !isSub ? (
              <>
                <span className="text-[var(--pf-ink-sec)]">Non-dollar benefit</span>
                <span className={clsx('font-semibold', item.status === 'used' ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]')}>
                  {item.status === 'used' ? 'Claimed this period' : 'Unused this period'}
                </span>
              </>
            ) : isVariableMonetary ? (
              <>
                <span className="text-[var(--pf-ink-sec)]">Captured this period</span>
                <span className="font-semibold text-[var(--pf-ink)]">{fmtMoney(item.amountUsed, 2)}</span>
              </>
            ) : (
              <>
                <span className="text-[var(--pf-ink-sec)]">
                  {isSub ? `Auto-synced spend: ${fmtMoney(item.autoSpendAmount, 2)}` : `Used this period: ${fmtMoney(item.amountUsed, 2)}`}
                </span>
                <span className={clsx('font-semibold', isSub && item.status === 'used' ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]')}>
                  {isSub && item.status === 'used'
                    ? 'Bonus Hit!'
                    : `${fmtMoney(item.amountRemaining, 2)} left`}
                </span>
              </>
            )}
          </div>
          {isSub && (
            <CardProgressBar
              pct={item.progressPct}
              color={item.status === 'used' ? 'var(--pf-pos)' : item.urgency === 'critical' ? 'var(--pf-neg)' : 'var(--pf-ochre)'}
              size="micro"
              ariaLabel={`${item.perk.title} progress`}
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 items-end">
          {showAmountInput && (
            <div>
              <label htmlFor={`${baseId}-amount`} className={LABEL_CLASS}>
                {isSub ? 'Manual Spend ($)' : 'Amount Used ($)'}
              </label>
              <input
                id={`${baseId}-amount`}
                data-modal-autofocus="true"
                type="number"
                min={0.01}
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          )}
          <div className={showAmountInput ? '' : 'col-span-2'}>
            <label htmlFor={`${baseId}-date`} className={LABEL_CLASS}>Date</label>
            <input
              id={`${baseId}-date`}
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>
        <div>
          <label htmlFor={`${baseId}-note`} className={LABEL_CLASS}>Note (Optional)</label>
          <input
            id={`${baseId}-note`}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isCountTarget ? 'e.g. Coffee purchase #3' : 'e.g. Dining credit, order #123'}
            className={INPUT_CLASS}
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="flex-1 h-9 rounded-full bg-[var(--pf-pos)] text-[var(--pf-on-pos)] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isSub ? 'Add Spend Entry' : isCountTarget ? 'Log 1 Qualifying Tx' : 'Save Usage'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>

        {item.periodUsages.length > 0 && (
          <div className="pt-3 border-t border-[var(--pf-border)] space-y-1.5">
            <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--pf-ink-muted)]">
              Entries This Period ({item.periodUsages.length})
            </div>
            <div className="divide-y divide-[var(--pf-border)]">
              {item.periodUsages.map((u) => {
                const entrySummary = isCountTarget
                  ? `1 tx on ${u.date}`
                  : item.perk.isMonetary
                    ? `${fmtMoney(u.amountUsed, 2)} on ${u.date}`
                    : `Claimed on ${u.date}`;
                return (
                  <div key={u.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 truncate tabular-nums">
                      <span className="font-semibold text-[var(--pf-ink)]">
                        {isCountTarget ? '+1 tx' : item.perk.isMonetary ? fmtMoney(u.amountUsed, 2) : 'Claimed'}
                      </span>
                      <span className="text-[11px] text-[var(--pf-ink-muted)] ml-1.5">
                        {u.date} · {u.source === 'tx_match' ? 'Tx Match' : 'Manual'}{u.note ? ` · ${u.note}` : ''}
                      </span>
                    </div>
                    <ConfirmDeleteButton
                      compactIcon
                      ariaLabel={`Remove usage entry ${entrySummary}`}
                      onConfirm={() => onDeleteUsage(u.id)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </form>
    </ModalShell>
  );
};

// =========================================================================
// 5. REDEMPTION LOG MODAL (Calculates realized ¢/pt & optional deduction)
// =========================================================================
export const RedemptionLogModal: React.FC<{
  isOpen: boolean;
  defaultPoolId?: string;
  pools: RewardPointsPool[];
  onSaveRedemption: (rec: RewardRedemptionRecord, deductFromPool: boolean) => void;
  onClose: () => void;
}> = ({ isOpen, defaultPoolId, pools, onSaveRedemption, onClose }) => {
  const today = getLocalTodayKey();
  const baseId = useId();
  const [poolId, setPoolId] = useState('');
  const [date, setDate] = useState(today);
  const [pointsSpent, setPointsSpent] = useState('');
  const [cashValue, setCashValue] = useState('');
  const [partner, setPartner] = useState('');
  const [note, setNote] = useState('');
  const [deduct, setDeduct] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    setPoolId(defaultPoolId || pools[0]?.id || '');
    setDate(today);
    setPointsSpent('');
    setCashValue('');
    setPartner('');
    setNote('');
    setDeduct(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultPoolId]);

  const liveCpp = computeRealizedCpp(Number(pointsSpent), Number(cashValue));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pts = Number(pointsSpent);
    const val = Number(cashValue);
    if (!poolId || !Number.isFinite(pts) || pts <= 0 || !Number.isFinite(val) || val < 0) return;
    const pool = pools.find((p) => p.id === poolId);
    onSaveRedemption(
      {
        id: `red_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        poolId,
        poolNameSnapshot: pool?.name,
        deductedFromPool: deduct,
        date,
        pointsSpent: pts,
        cashValueReceived: val,
        partner: partner.trim() || undefined,
        note: note.trim() || undefined,
        createdAt: Date.now(),
      },
      deduct
    );
    onClose();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Log Points / Miles Redemption"
      subtitle="Calculate exact realized ¢/pt and track total redeemed value."
      maxWidthClass="max-w-md"
    >
      {pools.length === 0 ? (
        <p className="text-xs text-[var(--pf-ink-muted)] py-4 text-center">
          Add a points pool first in the Points &amp; Log tab before logging redemptions.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-3">
            <div>
              <label htmlFor={`${baseId}-pool`} className={LABEL_CLASS}>Points Pool</label>
              <select
                id={`${baseId}-pool`}
                value={poolId}
                onChange={(e) => setPoolId(e.target.value)}
                className={INPUT_CLASS}
                required
              >
                {pools.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({Math.round(p.balancePoints).toLocaleString()} pts)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label htmlFor={`${baseId}-date`} className={LABEL_CLASS}>Date</label>
                <input
                  id={`${baseId}-date`}
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={INPUT_CLASS}
                  required
                />
              </div>
              <div>
                <label htmlFor={`${baseId}-pts`} className={LABEL_CLASS}>Points Spent</label>
                <input
                  id={`${baseId}-pts`}
                  data-modal-autofocus="true"
                  type="number"
                  min={1}
                  required
                  value={pointsSpent}
                  onChange={(e) => setPointsSpent(e.target.value)}
                  placeholder="55000"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor={`${baseId}-cash`} className={LABEL_CLASS}>Cash Value ($)</label>
                <input
                  id={`${baseId}-cash`}
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={cashValue}
                  onChange={(e) => setCashValue(e.target.value)}
                  placeholder="1210"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          {liveCpp !== null && (
            <div className="p-2.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 text-xs flex items-center justify-between tabular-nums">
              <span className="text-[var(--pf-pos-ink)] font-medium">Realized value</span>
              <span className="text-[var(--pf-pos-ink)] font-semibold">{liveCpp.toFixed(2)}¢ / point</span>
            </div>
          )}

          <div>
            <label htmlFor={`${baseId}-partner`} className={LABEL_CLASS}>Transfer Partner / Use</label>
            <input
              id={`${baseId}-partner`}
              type="text"
              value={partner}
              onChange={(e) => setPartner(e.target.value)}
              placeholder="e.g. World of Hyatt, Statement Credit"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={`${baseId}-note`} className={LABEL_CLASS}>Note (Optional)</label>
            <input
              id={`${baseId}-note`}
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <label htmlFor={`${baseId}-deduct`} className="inline-flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer">
            <input id={`${baseId}-deduct`} type="checkbox" checked={deduct} onChange={(e) => setDeduct(e.target.checked)} />
            <span>Deduct redeemed points from pool balance</span>
          </label>
          <div className="sticky -bottom-4 sm:-bottom-5 -mx-4 sm:-mx-5 px-4 sm:px-5 py-3 bg-[var(--pf-surface)] border-t border-[var(--pf-border)] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink-sec)] cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 px-4 rounded-full bg-[var(--pf-pos)] text-[var(--pf-on-pos)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Save Redemption
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
};

// Re-export Coins to satisfy imports cleanly
export { Coins };
