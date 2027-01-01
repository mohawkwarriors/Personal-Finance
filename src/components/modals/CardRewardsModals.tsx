import React, { useMemo, useState, useEffect } from 'react';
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
} from 'lucide-react';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { SegmentedPillControl } from '../SegmentedPillControl';
import { CardProgressBar, OwnerBadge } from '../cards/CardPrimitives';
import {
  CREDIT_CARD_PRESETS,
  POINTS_CURRENCY_META,
  buildCardFromPreset,
  extractLast4Digits,
  getCardPresetById,
  suggestCardPreset,
} from '../../lib/cardPresets';
import {
  getActiveOwnerProfiles,
  getOwnerDisplayName,
  type AccountOwnership,
} from '../../lib/accountClassification';
import { addDaysLocal, computeRealizedCpp, getLocalTodayKey } from '../../lib/rewardsEngine';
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

function fmtMoney(val: number, decimals = 0): string {
  const n = Number(val) || 0;
  return `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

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
      className="fixed inset-0 z-[180] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-sm"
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
          'w-full max-h-[88vh] flex flex-col rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl overflow-hidden',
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
  'w-full h-9 px-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] focus:border-[var(--pf-accent)] text-xs text-[var(--pf-ink)] outline-none transition-colors';
const LABEL_CLASS = 'block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1';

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
  onQuickMarkUsed: (item: EvaluatedPerk) => void;
  onConfirmTxMatch: (s: PerkTxMatchSuggestion) => void;
  onConfirmAllHighMatches: () => void;
  onDismissTxMatch: (key: string) => void;
  onOpenLogUsage: (item: EvaluatedPerk) => void;
  onOpenAddCard: () => void;
  onOpenEditCard: (card: TrackedRewardCard) => void;
  onToggleCardActive: (cardId: string) => void;
  onOpenAddPerk: (defaultCardId?: string, defaultKind?: PerkKind) => void;
  onOpenEditPerk: (perk: CardBenefitPerk) => void;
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
  onQuickMarkUsed,
  onConfirmTxMatch,
  onConfirmAllHighMatches,
  onDismissTxMatch,
  onOpenLogUsage,
  onOpenAddCard,
  onOpenEditCard,
  onToggleCardActive,
  onOpenAddPerk,
  onOpenEditPerk,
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
  const [activeTab, setActiveTab] = useState<RewardsDirectoryTab>(initialTab);
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<'all' | AccountOwnership>('all');
  const [cardFilter, setCardFilter] = useState<string>('all');
  const [cadenceFilter, setCadenceFilter] = useState<'all' | PerkCadence>('all');
  const [showDisabledPerks, setShowDisabledPerks] = useState(false);

  // Local drafts for reminder preferences
  const [prefsDraft, setPrefsDraft] = useState<RewardsReminderPrefs>(state.reminderPrefs);
  // New pool form
  const [newPoolName, setNewPoolName] = useState('');
  const [newPoolCurrency, setNewPoolCurrency] = useState<RewardPointsCurrency>('chase_ur');
  const [newPoolBal, setNewPoolBal] = useState('');
  const [newPoolCpp, setNewPoolCpp] = useState('1.7');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setPrefsDraft(state.reminderPrefs);
    }
  }, [isOpen, initialTab, state.reminderPrefs]);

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

  const highConfidenceMatches = matchSuggestions.filter((s) => s.confidence === 'high');

  const filteredPerks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.perks.filter((perk) => {
      const card = cardById.get(perk.cardId);
      if (!card) return false;
      if (activeTab === 'offers') {
        if (perk.kind !== 'offer' && perk.kind !== 'sub_tracker') return false;
      } else if (perk.kind === 'offer' || perk.kind === 'sub_tracker') {
        // Keep recurring perks in Perks tab, offers/SUBs in Offers tab (unless searching)
        if (!q) return false;
      }
      if (!showDisabledPerks && !perk.enabled) return false;
      if (ownerFilter !== 'all' && card.ownerTag !== ownerFilter) return false;
      if (cardFilter !== 'all' && card.id !== cardFilter) return false;
      if (cadenceFilter !== 'all' && perk.cadence !== cadenceFilter) return false;
      if (q) {
        const hay = `${perk.title} ${card.nickname} ${card.issuer} ${perk.matchKeywords.join(' ')} ${perk.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.perks, cardById, activeTab, search, showDisabledPerks, ownerFilter, cardFilter, cadenceFilter]);

  const poolById = useMemo(() => new Map(state.pointsPools.map((p) => [p.id, p])), [state.pointsPools]);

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
          <div className="overflow-x-auto no-scrollbar max-w-full">
            <SegmentedPillControl<RewardsDirectoryTab>
              value={activeTab}
              onChange={setActiveTab}
              ariaLabel="Rewards manager sections"
              options={[
                { id: 'perks', label: `Perks (${state.perks.filter((p) => p.kind !== 'offer' && p.kind !== 'sub_tracker').length})` },
                { id: 'offers', label: `Offers & SUBs (${state.perks.filter((p) => p.kind === 'offer' || p.kind === 'sub_tracker').length})` },
                { id: 'cards', label: `Cards (${state.cards.length})` },
                { id: 'points', label: `Points & Log (${state.pointsPools.length})` },
                { id: 'reminders', label: 'Alerts & .ics' },
              ]}
            />
          </div>

          <div className="flex items-center gap-2">
            {highConfidenceMatches.length > 0 && (
              <button
                type="button"
                onClick={onConfirmAllHighMatches}
                className="pf-pressable h-7 px-2.5 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" />
                <span>Confirm {highConfidenceMatches.length} matches</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExportIcs}
              className="pf-pressable h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Export .ics</span>
            </button>
          </div>
        </div>

        {/* PERKS / OFFERS & SUBS TAB */}
        {(activeTab === 'perks' || activeTab === 'offers') && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[var(--pf-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search perks, cards, or keywords..."
                  className={clsx(INPUT_CLASS, 'pl-8 h-8')}
                />
              </div>

              {activeOwners.length > 1 && (
                <select
                  value={ownerFilter}
                  onChange={(e) => setOwnerFilter(e.target.value as any)}
                  className="h-8 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink)] outline-none"
                  aria-label="Filter by owner"
                >
                  <option value="all">All Owners</option>
                  {activeOwners.map((o) => (
                    <option key={o} value={o}>{getOwnerDisplayName(o, ownerProfiles)}</option>
                  ))}
                </select>
              )}

              {state.cards.length > 1 && (
                <select
                  value={cardFilter}
                  onChange={(e) => setCardFilter(e.target.value)}
                  className="h-8 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink)] outline-none max-w-[180px]"
                  aria-label="Filter by card"
                >
                  <option value="all">All Cards</option>
                  {state.cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nickname}{c.last4 ? ` •${c.last4}` : ''}{!c.active ? ' (Archived)' : ''}
                    </option>
                  ))}
                </select>
              )}

              {activeTab === 'perks' && (
                <select
                  value={cadenceFilter}
                  onChange={(e) => setCadenceFilter(e.target.value as any)}
                  className="h-8 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink)] outline-none"
                  aria-label="Filter by cadence"
                >
                  <option value="all">All Cadences</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="semiannual">Semi-Annual</option>
                  <option value="annual_calendar">Annual (Cal)</option>
                  <option value="annual_cardmember">Cardmember Yr</option>
                  <option value="multi_year">Multi-Year</option>
                </select>
              )}

              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--pf-ink-sec)] cursor-pointer select-none px-1">
                <input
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
                className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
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
                    : activeTab === 'offers'
                      ? 'No one-time offers or sign-up bonuses tracked yet.'
                      : 'No perks match the current filter.'}
                </p>
                {state.cards.length === 0 && (
                  <div className="flex justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onOpenAddCard}
                      className="h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] text-xs font-semibold cursor-pointer"
                    >
                      + Add Card
                    </button>
                    <button
                      type="button"
                      onClick={onLoadSampleCards}
                      className="h-8 px-3 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] text-xs font-medium cursor-pointer"
                    >
                      Load Sample Cards
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[var(--pf-border)] rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-canvas)]/40">
                {filteredPerks.map((perk) => {
                  const card = cardById.get(perk.cardId)!;
                  const ev = evalByPerkId.get(perk.id);
                  const match = matchByPerkId.get(perk.id);
                  const isSub = perk.kind === 'sub_tracker';
                  return (
                    <div
                      key={perk.id}
                      className={clsx(
                        'p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5',
                        (!perk.enabled || !card.active) && 'opacity-55'
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--pf-ink)]">{perk.title}</span>
                          {ev && ev.urgency === 'critical' && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]">
                              {ev.window.daysRemaining <= 0 ? 'Ends today' : `${ev.window.daysRemaining}d left`}
                            </span>
                          )}
                          {ev && ev.urgency === 'soon' && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]">
                              {ev.window.daysRemaining}d left
                            </span>
                          )}
                          {ev && ev.status === 'used' && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]">
                              Used
                            </span>
                          )}
                          {match && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]">
                              Tx match: {fmtMoney(Math.abs(match.txAmount), 2)}
                            </span>
                          )}
                          {!perk.enabled && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]">
                              Muted
                            </span>
                          )}
                          {activeOwners.length > 1 && <OwnerBadge owner={card.ownerTag} size="compact" />}
                        </div>
                        <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                          {card.nickname}{card.last4 ? ` •${card.last4}` : ''} · {ev?.window.label || perk.cadence}
                          {isSub
                            ? ` · Spend ${fmtMoney(ev?.amountUsed || 0)} / ${fmtMoney(perk.targetSpendAmount || 0)}${perk.valueAmount > 0 ? ` (bonus ~${fmtMoney(perk.valueAmount)})` : ''}${ev?.spendPacePerDayNeeded ? ` · $${Math.ceil(ev.spendPacePerDayNeeded)}/day needed` : ''}`
                            : perk.isMonetary
                              ? ` · ${fmtMoney(ev?.amountUsed || 0)} / ${fmtMoney(perk.valueAmount)}`
                              : ' · Non-monetary benefit'}
                          {ev ? ` · Resets/Ends ${ev.window.endDate}` : ''}
                        </div>
                        {isSub && ev && (
                          <div className="max-w-xs pt-0.5">
                            <CardProgressBar
                              pct={ev.progressPct}
                              color={ev.urgency === 'critical' ? 'var(--pf-neg)' : 'var(--pf-ochre)'}
                              size="micro"
                              ariaLabel={`${perk.title} spend progress`}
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
                              className="h-7 px-2.5 rounded-full bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] text-[11px] font-semibold cursor-pointer"
                            >
                              Confirm Match
                            </button>
                            <button
                              type="button"
                              onClick={() => onDismissTxMatch(match.key)}
                              className="h-7 px-2 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] text-[11px] cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </>
                        )}
                        {ev && card.active && perk.enabled && ev.status !== 'used' && !isSub && (
                          <button
                            type="button"
                            onClick={() => onQuickMarkUsed(ev)}
                            className="h-7 px-2.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-[11px] font-semibold cursor-pointer"
                          >
                            Mark Used
                          </button>
                        )}
                        {ev && card.active && perk.enabled && (
                          <button
                            type="button"
                            onClick={() => onOpenLogUsage(ev)}
                            className="h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[11px] cursor-pointer"
                          >
                            Log / History
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onTogglePerkEnabled(perk.id)}
                          title={perk.enabled ? 'Mute perk (hide from reminders & ROI)' : 'Unmute perk'}
                          className="h-7 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                        >
                          {perk.enabled ? 'Mute' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEditPerk(perk)}
                          aria-label={`Edit ${perk.title}`}
                          className="h-7 w-7 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CARDS TAB */}
        {activeTab === 'cards' && (
          <div className="space-y-3">
            {detectedAccounts.length > 0 && (
              <div className="p-3 rounded-[var(--pf-radius-sm)] bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/30 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[var(--pf-ink)]">
                  <strong className="text-[var(--pf-accent-ink)]">
                    {detectedAccounts.length} unlinked credit {detectedAccounts.length === 1 ? 'card' : 'cards'} detected
                  </strong>{' '}
                  from your synced accounts ({detectedAccounts.map((d) => d.accountName).slice(0, 3).join(', ')}
                  {detectedAccounts.length > 3 ? '…' : ''})
                </div>
                <button
                  type="button"
                  onClick={() => onAutoImportDetected(detectedAccounts)}
                  className="pf-pressable h-7 px-3 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>Auto-Add All</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--pf-ink-muted)]">
                Supports duplicate cards across household owners ({getOwnerDisplayName('primary', ownerProfiles)}, {getOwnerDisplayName('partner', ownerProfiles)}, {getOwnerDisplayName('joint', ownerProfiles)}).
              </span>
              <button
                type="button"
                onClick={onOpenAddCard}
                className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                  return (
                    <div
                      key={card.id}
                      className={clsx(
                        'p-3.5 rounded-[var(--pf-radius-sm)] border bg-[var(--pf-canvas)]/40 flex flex-col gap-2',
                        card.active ? 'border-[var(--pf-border)]' : 'border-dashed border-[var(--pf-border-strong)] opacity-60'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-[13px] font-semibold text-[var(--pf-ink)] truncate">
                              {card.nickname}
                            </span>
                            {card.last4 && <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">••••{card.last4}</span>}
                            <OwnerBadge owner={card.ownerTag} size="compact" />
                            {!card.active && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]">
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
                          <div className="flex justify-between text-[11px] tabular-nums">
                            <span className="text-[var(--pf-ink-muted)]">
                              {fmtMoney(cs.creditsCapturedYtd)} / {fmtMoney(cs.creditsAvailableYtd)} credits captured
                            </span>
                            <span className={cs.netCreditsVsFee >= 0 ? 'text-[var(--pf-pos-ink)] font-semibold' : 'text-[var(--pf-neg-ink)] font-semibold'}>
                              {cs.card.annualFee > 0 ? `${cs.netCreditsVsFee >= 0 ? '+' : ''}${fmtMoney(cs.netCreditsVsFee)}` : '$0 fee'}
                            </span>
                          </div>
                          <CardProgressBar pct={cs.coveragePct} color="var(--pf-accent)" size="micro" ariaLabel="Fee coverage" />
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenEditCard(card)}
                          className="h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAddPerk(card.id, 'credit')}
                          className="h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-accent-ink)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Perk</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleCardActive(card.id)}
                          className="ml-auto h-7 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {card.active ? <Archive className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
                          <span>{card.active ? 'Archive' : 'Restore'}</span>
                        </button>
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
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[var(--pf-ink-sec)] tabular-nums">
                Total Portfolio: <strong className="text-[var(--pf-ink)]">{summary.totalPointsBalance.toLocaleString()} pts</strong> (~{fmtMoney(summary.totalPointsEstValue)})
                {summary.avgRealizedCpp !== null && (
                  <span className="ml-2 text-[var(--pf-pos-ink)] font-semibold">
                    · Avg Realized: {summary.avgRealizedCpp.toFixed(2)}¢/pt
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenRedemptionModal()}
                className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                  <div key={pool.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--pf-ink)]">{pool.name}</div>
                      <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                        {POINTS_CURRENCY_META[pool.currency].label} · Est. {fmtMoney((pool.balancePoints * pool.centsPerPoint) / 100)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        aria-label={`${pool.name} points balance`}
                        value={Math.round(pool.balancePoints)}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v >= 0) {
                            onSavePool({ ...pool, balancePoints: v, updatedAt: Date.now() });
                          }
                        }}
                        className="w-24 h-7 px-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-right tabular-nums text-[var(--pf-ink)] outline-none"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={25}
                          step={0.1}
                          aria-label={`${pool.name} cents per point valuation`}
                          value={pool.centsPerPoint}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v) && v >= 0) {
                              onSavePool({ ...pool, centsPerPoint: v, updatedAt: Date.now() });
                            }
                          }}
                          className="w-16 h-7 px-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-right tabular-nums text-[var(--pf-ink)] outline-none"
                        />
                        <span className="text-[10.5px] text-[var(--pf-ink-muted)]">¢/pt</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenRedemptionModal(pool.id)}
                        className="h-7 px-2 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-[11px] font-semibold cursor-pointer"
                      >
                        Redeem
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePool(pool.id)}
                        aria-label={`Delete ${pool.name}`}
                        className="h-7 w-7 rounded-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add New Custom Pool */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPoolName.trim()) return;
                onSavePool({
                  id: `pool_${Date.now().toString(36)}`,
                  name: newPoolName.trim(),
                  currency: newPoolCurrency,
                  balancePoints: Math.max(0, Number(newPoolBal) || 0),
                  centsPerPoint: Math.max(0, Number(newPoolCpp) || 1),
                  updatedAt: Date.now(),
                });
                setNewPoolName('');
                setNewPoolBal('');
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40"
            >
              <input
                type="text"
                placeholder="New pool (e.g. P2 Amex MR)"
                value={newPoolName}
                onChange={(e) => setNewPoolName(e.target.value)}
                className={clsx(INPUT_CLASS, 'sm:col-span-2 h-8')}
              />
              <select
                value={newPoolCurrency}
                onChange={(e) => {
                  const cur = e.target.value as RewardPointsCurrency;
                  setNewPoolCurrency(cur);
                  setNewPoolCpp(String(POINTS_CURRENCY_META[cur].defaultCpp));
                }}
                className={clsx(INPUT_CLASS, 'h-8')}
              >
                {Object.entries(POINTS_CURRENCY_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.shortLabel}</option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                placeholder="Balance"
                value={newPoolBal}
                onChange={(e) => setNewPoolBal(e.target.value)}
                className={clsx(INPUT_CLASS, 'h-8')}
              />
              <button
                type="submit"
                className="h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold cursor-pointer"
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
                      const cpp = computeRealizedCpp(r.pointsSpent, r.cashValueReceived);
                      return (
                        <div key={r.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-semibold text-[var(--pf-ink)]">{r.partner || pool?.name || 'Redemption'}</span>
                            <span className="text-[11px] text-[var(--pf-ink-muted)] ml-2 tabular-nums">
                              {r.date} · {Math.round(r.pointsSpent).toLocaleString()} {pool?.name || 'pts'}
                              {r.note ? ` · ${r.note}` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span className="font-semibold text-[var(--pf-pos-ink)]">{fmtMoney(r.cashValueReceived)}</span>
                            <span className="text-[10.5px] text-[var(--pf-ink-muted)]">{cpp !== null ? `${cpp.toFixed(2)}¢/pt` : '—'}</span>
                            <button
                              type="button"
                              onClick={() => onDeleteRedemption(r.id)}
                              aria-label="Delete redemption"
                              className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
          <div className="space-y-4">
            <div className="p-3.5 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-canvas)]/40 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--pf-ink)]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />
                <span>Default Reminder Lead Windows (days before expiration)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { key: 'leadDaysMonthly', label: 'Monthly Credits' },
                  { key: 'leadDaysQuarterly', label: 'Quarterly Perks' },
                  { key: 'leadDaysSemiannual', label: 'Semi-Annual Credits' },
                  { key: 'leadDaysAnnual', label: 'Annual Credits' },
                  { key: 'leadDaysOneTime', label: 'One-Time / Offers / SUBs' },
                  { key: 'renewalLeadDays', label: 'Annual Fee Renewals' },
                ].map((f) => (
                  <div key={f.key}>
                    <label className={LABEL_CLASS}>{f.label}</label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={(prefsDraft as any)[f.key]}
                      onChange={(e) =>
                        setPrefsDraft((prev) => ({
                          ...prev,
                          [f.key]: Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 1))),
                        }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSaveReminderPrefs({ ...prefsDraft, dismissedBannerDate: null })}
                  className="text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] underline cursor-pointer"
                >
                  Show dismissed alert banner again today
                </button>
                <button
                  type="button"
                  onClick={() => onSaveReminderPrefs(prefsDraft)}
                  className="pf-pressable h-8 px-4 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold cursor-pointer"
                >
                  Save Lead Times
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-[var(--pf-radius-sm)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 max-w-lg">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pf-ink)]">
                  <CalendarClock className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
                  <span>Calendar Reminders (.ics Export)</span>
                </div>
                <p className="text-[11px] text-[var(--pf-ink-muted)] leading-relaxed">
                  Exports a standard `.ics` calendar file with built-in alarm triggers for every open expiring perk, SUB deadline, and upcoming annual fee renewal. Import into Apple Calendar, Google Calendar, or Outlook.
                </p>
              </div>
              <button
                type="button"
                onClick={onExportIcs}
                className="pf-pressable h-8 px-3.5 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
  onSaveCard: (card: TrackedRewardCard, newPerks: CardBenefitPerk[], newPool: RewardPointsPool | null) => void;
  onDeleteCard?: (cardId: string) => void;
  onClose: () => void;
}

export const CardEditorModal: React.FC<CardEditorModalProps> = ({
  isOpen,
  editingCard,
  syncedCreditAccounts,
  existingPools,
  onSaveCard,
  onDeleteCard,
  onClose,
}) => {
  const isNew = !editingCard;
  const ownerProfiles = getActiveOwnerProfiles();
  const [presetId, setPresetId] = useState('amex_platinum');
  const [linkedAccountId, setLinkedAccountId] = useState<string>('');
  const [nickname, setNickname] = useState('');
  const [issuer, setIssuer] = useState('');
  const [last4, setLast4] = useState('');
  const [ownerTag, setOwnerTag] = useState<AccountOwnership>('primary');
  const [annualFee, setAnnualFee] = useState('0');
  const [anniversaryDate, setAnniversaryDate] = useState('');
  const [poolId, setPoolId] = useState<string>('auto');
  const [notes, setNotes] = useState('');
  const [selectedPerkIdxs, setSelectedPerkIdxs] = useState<number[]>([]);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, editingCard]);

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
          anniversaryDate: anniversaryDate.trim() || undefined,
          pointsPoolId: poolId === 'none' || poolId === 'auto' ? editingCard.pointsPoolId : poolId,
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
      anniversaryDate: anniversaryDate || undefined,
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

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={isNew ? 'Add Credit Card' : `Edit ${editingCard?.nickname}`}
      subtitle="Link a synced account for local auto-matching or track manually."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {isNew && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Link Synced Card Account (Optional)</label>
              <select value={linkedAccountId} onChange={(e) => handleLinkAccount(e.target.value)} className={INPUT_CLASS}>
                <option value="">Manual / standalone card</option>
                {syncedCreditAccounts.map((acc) => (
                  <option key={acc.id} value={String(acc.id)}>
                    {acc.name}{acc.orgName ? ` (${acc.orgName})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Card Preset Template</label>
              <select value={presetId} onChange={(e) => applyPreset(e.target.value)} className={INPUT_CLASS}>
                {CREDIT_CARD_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.annualFee > 0 ? `$${p.annualFee}/yr` : 'No fee'})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className={LABEL_CLASS}>Card Nickname</label>
            <input type="text" required value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="e.g. Alex Amex Platinum" className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Last 4 Digits</label>
            <input type="text" maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))} placeholder="1008" className={INPUT_CLASS} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className={LABEL_CLASS}>Issuer</label>
            <input type="text" value={issuer} onChange={(e) => setIssuer(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Owner</label>
            <select value={ownerTag} onChange={(e) => setOwnerTag(e.target.value as AccountOwnership)} className={INPUT_CLASS}>
              <option value="primary">{getOwnerDisplayName('primary', ownerProfiles)}</option>
              <option value="partner">{getOwnerDisplayName('partner', ownerProfiles)}</option>
              <option value="joint">{getOwnerDisplayName('joint', ownerProfiles)}</option>
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Annual Fee ($)</label>
            <input type="number" min={0} step="any" value={annualFee} onChange={(e) => setAnnualFee(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Anniversary (MM-DD)</label>
            <input type="text" value={anniversaryDate} onChange={(e) => setAnniversaryDate(e.target.value)} placeholder="04-28" className={INPUT_CLASS} />
          </div>
        </div>

        <div>
          <label className={LABEL_CLASS}>Points / Miles Pool</label>
          <select value={poolId} onChange={(e) => setPoolId(e.target.value)} className={INPUT_CLASS}>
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
            <div className="flex items-center justify-between">
              <span className={LABEL_CLASS}>Prefilled Perks ({selectedPerkIdxs.length}/{activePreset.perks.length})</span>
              <button
                type="button"
                onClick={() =>
                  setSelectedPerkIdxs(
                    selectedPerkIdxs.length === activePreset.perks.length ? [] : activePreset.perks.map((_, i) => i)
                  )
                }
                className="text-[11px] text-[var(--pf-accent-ink)] cursor-pointer"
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
                    <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">
                      {tpl.isMonetary === false ? 'Benefit' : `$${tpl.valueAmount}`} · {tpl.cadence.replace('_', ' ')}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className={LABEL_CLASS}>Notes / Retention Offer (Optional)</label>
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Retention 25k MR for $3k spend" className={INPUT_CLASS} />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--pf-border)]">
          {!isNew && onDeleteCard && editingCard ? (
            <button
              type="button"
              onClick={() => {
                onDeleteCard(editingCard.id);
                onClose();
              }}
              className="h-8 px-3 rounded-full bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Card</span>
            </button>
          ) : (
            <span className="text-[11px] text-[var(--pf-ink-muted)]">All preset perks can be edited or muted later.</span>
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="h-8 px-3.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink-sec)] cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="h-8 px-4 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold cursor-pointer">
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
  const [cardId, setCardId] = useState('');
  const [kind, setKind] = useState<PerkKind>(defaultKind);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PerkCategory>('travel');
  const [isMonetary, setIsMonetary] = useState(true);
  const [valueAmount, setValueAmount] = useState('50');
  const [targetSpendAmount, setTargetSpendAmount] = useState('4000');
  const [cadence, setCadence] = useState<PerkCadence>('monthly');
  const [multiYearInterval, setMultiYearInterval] = useState('4');
  const [startDate, setStartDate] = useState(today);
  const [expiresAt, setExpiresAt] = useState(addDaysLocal(today, 90));
  const [matchMode, setMatchMode] = useState<PerkMatchMode>('credit');
  const [keywordsText, setKeywordsText] = useState('');
  const [leadDays, setLeadDays] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingPerk) {
      setCardId(editingPerk.cardId);
      setKind(editingPerk.kind);
      setTitle(editingPerk.title);
      setCategory(editingPerk.category);
      setIsMonetary(editingPerk.isMonetary);
      setValueAmount(String(editingPerk.valueAmount));
      setTargetSpendAmount(String(editingPerk.targetSpendAmount || 4000));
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
      setValueAmount(defaultKind === 'sub_tracker' ? '1000' : '50');
      setTargetSpendAmount('4000');
      setCadence(defaultKind === 'sub_tracker' || defaultKind === 'offer' ? 'one_time' : 'monthly');
      setMultiYearInterval('4');
      setStartDate(today);
      setExpiresAt(addDaysLocal(today, 90));
      setMatchMode(defaultKind === 'offer' ? 'credit' : 'manual_only');
      setKeywordsText('');
      setLeadDays('');
      setNotes('');
    }
  }, [isOpen, editingPerk, defaultCardId, defaultKind, cards, today]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardId || !title.trim()) return;
    const isOneTimeKind = kind === 'sub_tracker' || kind === 'offer';
    onSavePerk({
      id: editingPerk?.id || `perk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      cardId,
      kind,
      title: title.trim(),
      category,
      valueAmount: isMonetary || kind === 'sub_tracker' ? Math.max(0, Number(valueAmount) || 0) : 0,
      targetSpendAmount: kind === 'sub_tracker' ? Math.max(1, Number(targetSpendAmount) || 1) : undefined,
      isMonetary: kind === 'sub_tracker' ? true : isMonetary,
      cadence: isOneTimeKind ? 'one_time' : cadence,
      multiYearInterval: cadence === 'multi_year' ? Math.max(2, Number(multiYearInterval) || 4) : undefined,
      startDate: isOneTimeKind || cadence === 'one_time' ? startDate : undefined,
      expiresAt: isOneTimeKind || cadence === 'one_time' ? expiresAt : undefined,
      matchMode,
      matchKeywords: keywordsText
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
            <label className={LABEL_CLASS}>Card</label>
            <select value={cardId} onChange={(e) => setCardId(e.target.value)} className={INPUT_CLASS} required>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nickname}{c.last4 ? ` •${c.last4}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Type</label>
            <select
              value={kind}
              onChange={(e) => {
                const k = e.target.value as PerkKind;
                setKind(k);
                if (k === 'sub_tracker' || k === 'offer') setCadence('one_time');
                if (k === 'benefit') setIsMonetary(false);
                else setIsMonetary(true);
              }}
              className={INPUT_CLASS}
            >
              <option value="credit">Statement Credit ($)</option>
              <option value="benefit">Non-Dollar Benefit / Cert</option>
              <option value="sub_tracker">Sign-Up Bonus (SUB) Tracker</option>
              <option value="offer">One-Time Offer (Amex/Chase Offer)</option>
            </select>
          </div>
        </div>

        <div>
          <label className={LABEL_CLASS}>Title</label>
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Saks Credit, Hyatt FNC, 80k SUB" className={INPUT_CLASS} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>{kind === 'sub_tracker' ? 'Est. Bonus Value ($)' : 'Value per Period ($)'}</label>
            <input type="number" min={0} step="any" disabled={!isMonetary && kind !== 'sub_tracker'} value={valueAmount} onChange={(e) => setValueAmount(e.target.value)} className={INPUT_CLASS} />
          </div>
          {kind === 'sub_tracker' ? (
            <div>
              <label className={LABEL_CLASS}>Spend Target ($)</label>
              <input type="number" min={1} step="any" required value={targetSpendAmount} onChange={(e) => setTargetSpendAmount(e.target.value)} className={INPUT_CLASS} />
            </div>
          ) : (
            <div>
              <label className={LABEL_CLASS}>Reset Cadence</label>
              <select value={cadence} onChange={(e) => setCadence(e.target.value as PerkCadence)} className={INPUT_CLASS}>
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
            <label className={LABEL_CLASS}>Interval (Years)</label>
            <input type="number" min={2} max={10} value={multiYearInterval} onChange={(e) => setMultiYearInterval(e.target.value)} className={INPUT_CLASS} />
          </div>
        )}

        {(cadence === 'one_time' || kind === 'sub_tracker' || kind === 'offer') && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Start Date</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Expires / Deadline</label>
              <input type="date" required value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className={INPUT_CLASS} />
            </div>
          </div>
        )}

        {kind !== 'sub_tracker' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Auto-Match Mode</label>
              <select value={matchMode} onChange={(e) => setMatchMode(e.target.value as PerkMatchMode)} className={INPUT_CLASS}>
                <option value="credit">Statement credit (+)</option>
                <option value="spend">Qualifying purchase (-)</option>
                <option value="manual_only">Manual only</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Reminder Override (days)</label>
              <input type="number" min={0} max={120} placeholder="Default" value={leadDays} onChange={(e) => setLeadDays(e.target.value)} className={INPUT_CLASS} />
            </div>
          </div>
        )}

        {kind !== 'sub_tracker' && matchMode !== 'manual_only' && (
          <div>
            <label className={LABEL_CLASS}>Match Keywords (comma-separated)</label>
            <input type="text" value={keywordsText} onChange={(e) => setKeywordsText(e.target.value)} placeholder="saks, saks fifth" className={INPUT_CLASS} />
          </div>
        )}

        <div>
          <label className={LABEL_CLASS}>Notes (Optional)</label>
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className={INPUT_CLASS} />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--pf-border)]">
          {editingPerk && onDeletePerk ? (
            <button
              type="button"
              onClick={() => {
                onDeletePerk(editingPerk.id);
                onClose();
              }}
              className="h-8 px-3 rounded-full bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="h-8 px-3.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs text-[var(--pf-ink-sec)] cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="h-8 px-4 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold cursor-pointer">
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
  onLogUsage: (usage: PerkUsageRecord) => void;
  onDeleteUsage: (usageId: string) => void;
  onClose: () => void;
}> = ({ item, onLogUsage, onDeleteUsage, onClose }) => {
  const today = getLocalTodayKey();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!item) return;
    const defAmt = item.perk.isMonetary
      ? item.amountRemaining > 0
        ? item.amountRemaining
        : item.perk.valueAmount
      : 1;
    setAmount(String(Math.round(defAmt * 100) / 100));
    setDate(today);
    setNote('');
  }, [item, today]);

  if (!item) return null;
  const isSub = item.perk.kind === 'sub_tracker';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = item.perk.isMonetary ? Math.max(0.01, Number(amount) || 0) : 1;
    onLogUsage({
      id: `usage_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      perkId: item.perk.id,
      cardId: item.card.id,
      periodKey: item.window.periodKey,
      amountUsed: val,
      date,
      source: 'manual',
      note: note.trim() || undefined,
      createdAt: Date.now(),
    });
    onClose();
  };

  return (
    <ModalShell
      isOpen={Boolean(item)}
      onClose={onClose}
      title={`Log Use: ${item.perk.title}`}
      subtitle={`${item.card.nickname} · ${item.window.label} (${item.window.startDate} to ${item.window.endDate})`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="p-2.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)]/60 border border-[var(--pf-border)] text-xs flex justify-between tabular-nums">
          <span className="text-[var(--pf-ink-sec)]">
            {isSub ? `Auto-synced spend: ${fmtMoney(item.autoSpendAmount, 2)}` : `Used this period: ${fmtMoney(item.amountUsed, 2)}`}
          </span>
          <span className="font-semibold text-[var(--pf-ink)]">
            {fmtMoney(item.amountRemaining, 2)} left
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {item.perk.isMonetary && (
            <div>
              <label className={LABEL_CLASS}>{isSub ? 'Manual Spend ($)' : 'Amount Used ($)'}</label>
              <input type="number" min={0.01} step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT_CLASS} />
            </div>
          )}
          <div className={item.perk.isMonetary ? '' : 'col-span-2'}>
            <label className={LABEL_CLASS}>Date</label>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={INPUT_CLASS} />
          </div>
        </div>
        <div>
          <label className={LABEL_CLASS}>Note (Optional)</label>
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. United Travel Bank deposit" className={INPUT_CLASS} />
        </div>
        <button type="submit" className="w-full h-9 rounded-full bg-[var(--pf-pos)] text-[var(--pf-on-pos)] text-xs font-semibold cursor-pointer">
          {isSub ? 'Add Spend Entry' : 'Save Usage'}
        </button>

        {item.periodUsages.length > 0 && (
          <div className="pt-3 border-t border-[var(--pf-border)] space-y-1.5">
            <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--pf-ink-muted)]">
              Entries This Period ({item.periodUsages.length})
            </div>
            <div className="divide-y divide-[var(--pf-border)]">
              {item.periodUsages.map((u) => (
                <div key={u.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate tabular-nums">
                    <span className="font-semibold text-[var(--pf-ink)]">
                      {item.perk.isMonetary ? fmtMoney(u.amountUsed, 2) : 'Claimed'}
                    </span>
                    <span className="text-[11px] text-[var(--pf-ink-muted)] ml-1.5">
                      {u.date} · {u.source === 'tx_match' ? 'Tx Match' : 'Manual'}{u.note ? ` · ${u.note}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteUsage(u.id)}
                    aria-label="Remove usage entry"
                    className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] p-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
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
  }, [isOpen, defaultPoolId, pools, today]);

  const liveCpp = computeRealizedCpp(Number(pointsSpent), Number(cashValue));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pts = Number(pointsSpent);
    const val = Number(cashValue);
    if (!poolId || !Number.isFinite(pts) || pts <= 0 || !Number.isFinite(val) || val < 0) return;
    onSaveRedemption(
      {
        id: `red_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        poolId,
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Points Pool</label>
              <select value={poolId} onChange={(e) => setPoolId(e.target.value)} className={INPUT_CLASS} required>
                {pools.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({Math.round(p.balancePoints).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Date</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT_CLASS} required />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Points Spent</label>
              <input type="number" min={1} required value={pointsSpent} onChange={(e) => setPointsSpent(e.target.value)} placeholder="55000" className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Cash Value Received ($)</label>
              <input type="number" min={0} step="any" required value={cashValue} onChange={(e) => setCashValue(e.target.value)} placeholder="1210" className={INPUT_CLASS} />
            </div>
          </div>

          {liveCpp !== null && (
            <div className="p-2.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 text-xs flex items-center justify-between tabular-nums">
              <span className="text-[var(--pf-pos-ink)] font-medium">Realized value</span>
              <span className="text-[var(--pf-pos-ink)] font-semibold">{liveCpp.toFixed(2)}¢ / point</span>
            </div>
          )}

          <div>
            <label className={LABEL_CLASS}>Transfer Partner / Use</label>
            <input type="text" value={partner} onChange={(e) => setPartner(e.target.value)} placeholder="e.g. World of Hyatt, Statement Credit" className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Note (Optional)</label>
            <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className={INPUT_CLASS} />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer">
            <input type="checkbox" checked={deduct} onChange={(e) => setDeduct(e.target.checked)} />
            <span>Deduct redeemed points from pool balance</span>
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--pf-border)]">
            <button type="button" onClick={onClose} className="h-8 px-3.5 rounded-full bg-[var(--pf-surface-alt)] text-xs text-[var(--pf-ink-sec)] cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="h-8 px-4 rounded-full bg-[var(--pf-pos)] text-[var(--pf-on-pos)] text-xs font-semibold cursor-pointer">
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
