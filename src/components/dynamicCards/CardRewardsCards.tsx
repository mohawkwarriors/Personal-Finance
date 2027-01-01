import React, { useMemo, useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
  Sparkles,
  Check,
  Clock,
  Plus,
  MoreHorizontal,
  ArrowUpRight,
  Award,
  Wand2,
  CalendarClock,
  Download,
  RefreshCw,
  CreditCard,
  Coins,
  Receipt,
  X,
} from 'lucide-react';
import {
  CardHeight,
  CardSize,
  getCardHeaderTitleClass,
  getCardPadding,
  getCardRowBudget,
  getKpiAmountOffsetClass,
  getKpiHeroSizeClass,
  normalizeDensity,
} from '../../layoutConfig';
import {
  CardIconBadge,
  CardMetricStrip,
  CardProgressBar,
  CardFooter,
  OwnerBadge,
} from '../cards/CardPrimitives';
import { SegmentedPillControl } from '../SegmentedPillControl';
import { CurrencyDisplay } from '../CurrencyDisplay';
import type {
  CardRewardsState,
  EvaluatedPerk,
  PerkTxMatchSuggestion,
  RewardPointsPool,
  RewardRedemptionRecord,
  RewardsBadgeCounts,
  RewardsPortfolioSummary,
  TrackedRewardCard,
} from '../../types/rewards';
import type { DetectedCardSuggestion } from '../../lib/rewardsEngine';

export interface RewardsCardHandlers {
  onQuickMarkUsed: (item: EvaluatedPerk) => void;
  onConfirmTxMatch: (suggestion: PerkTxMatchSuggestion) => void;
  onDismissTxMatch: (matchKey: string) => void;
  onSnoozePerk: (perkId: string, periodKey: string, days: number) => void;
  onClearSnooze: (perkId: string) => void;
  onOpenLogUsage: (item: EvaluatedPerk) => void;
  onOpenEditPerk: (item: EvaluatedPerk) => void;
  onOpenAddCard: () => void;
  onOpenEditCard: (card: TrackedRewardCard) => void;
  onOpenAllPerksModal: (initialTab?: 'perks' | 'offers' | 'cards' | 'points' | 'reminders') => void;
  onOpenRedemptionModal: (poolId?: string) => void;
  onLoadSampleCards: () => void;
  onAutoImportDetected: (suggestions: DetectedCardSuggestion[]) => void;
  onExportIcs: () => void;
  onJumpToSpendingPerks?: () => void;
  onUpdatePool?: (pool: RewardPointsPool) => void;
}

export interface SharedRewardsCardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  title?: string;
  state: CardRewardsState;
  evaluatedPerks: EvaluatedPerk[];
  matchSuggestions: PerkTxMatchSuggestion[];
  summary: RewardsPortfolioSummary;
  badgeCounts: RewardsBadgeCounts;
  detectedAccounts: DetectedCardSuggestion[];
  handlers: RewardsCardHandlers;
}

function fmtMoney(val: number, showDecimals = false): string {
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  return `${n < 0 ? '-' : ''}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  })}`;
}

function formatDaysLeftBadge(item: EvaluatedPerk): { text: string; toneClass: string } {
  if (item.status === 'used') return { text: 'Used', toneClass: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' };
  if (item.status === 'expired') return { text: 'Expired', toneClass: 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]' };
  if (item.status === 'snoozed') return { text: 'Snoozed', toneClass: 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]' };
  const d = item.window.daysRemaining;
  if (d <= 0) return { text: 'Ends today', toneClass: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]' };
  if (d === 1) return { text: '1d left', toneClass: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]' };
  if (item.urgency === 'critical') return { text: `${d}d left`, toneClass: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]' };
  if (item.urgency === 'soon') return { text: `${d}d left`, toneClass: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]' };
  return { text: `${d}d left`, toneClass: 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)]' };
}

function getCardAccentColor(token?: string): string {
  switch (token) {
    case 'blue':
      return 'var(--pf-chart-blue)';
    case 'emerald':
      return 'var(--pf-chart-emerald)';
    case 'indigo':
      return 'var(--pf-chart-indigo)';
    case 'purple':
      return 'var(--pf-chart-purple)';
    case 'cyan':
      return 'var(--pf-chart-cyan)';
    case 'teal':
      return 'var(--pf-chart-teal)';
    case 'ochre':
      return 'var(--pf-chart-ochre)';
    case 'coral':
      return 'var(--pf-chart-coral)';
    default:
      return 'var(--pf-accent)';
  }
}

const RowActionMenu: React.FC<{
  item: EvaluatedPerk;
  handlers: RewardsCardHandlers;
}> = ({ item, handlers }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (
        menuRef.current?.contains(e.target as Node) ||
        btnRef.current?.contains(e.target as Node)
      ) {
        return;
      }
      setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const toggle = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuW = 160;
      const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.right - menuW));
      const top = Math.min(window.innerHeight - 190, rect.bottom + 6);
      setCoords({ top, left });
    }
    setOpen((v) => !v);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label={`More actions for ${item.perk.title}`}
        className="pf-pressable w-6 h-6 rounded-full border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:border-[var(--pf-border-strong)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>
      {open && coords && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[160] w-40 p-1 rounded-[var(--pf-radius-menu)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl text-xs"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                handlers.onOpenLogUsage(item);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] cursor-pointer"
            >
              Log partial / history
            </button>
            {item.isSnoozed ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  handlers.onClearSnooze(item.perk.id);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] cursor-pointer"
              >
                Unsnooze reminder
              </button>
            ) : item.status !== 'used' ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    handlers.onSnoozePerk(item.perk.id, item.window.periodKey, 3);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] cursor-pointer"
                >
                  Snooze 3 days
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    handlers.onSnoozePerk(item.perk.id, item.window.periodKey, 7);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] cursor-pointer"
                >
                  Snooze 7 days
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    handlers.onSnoozePerk(item.perk.id, item.window.periodKey, Math.max(1, item.window.daysRemaining + 1));
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] cursor-pointer"
                >
                  Skip this period
                </button>
              </>
            ) : null}
            <div className="my-1 border-t border-[var(--pf-border)]" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                handlers.onOpenEditPerk(item);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] cursor-pointer"
            >
              Edit perk / keywords
            </button>
          </div>,
          document.body
        )}
    </>
  );
};

// =========================================================================
// 1. SPENDING CARD: Card Perks & Reminders (spend_rewards_perks)
// =========================================================================
export const SpendRewardsPerksCard: React.FC<SharedRewardsCardProps> = React.memo(function SpendRewardsPerksCard({
  cardHeight,
  layoutDensity,
  title = 'Card Perks & Reminders',
  state,
  evaluatedPerks,
  matchSuggestions,
  summary,
  badgeCounts,
  detectedAccounts,
  handlers,
}) {
  const effectiveHeight: CardHeight =
    cardHeight >= 1 && cardHeight <= 4 ? cardHeight : 3;
  const density = normalizeDensity(layoutDensity);
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;
  const [filterMode, setFilterMode] = useState<'urgent' | 'open' | 'used'>('urgent');

  const hasMultipleOwners = useMemo(() => {
    const owners = new Set(state.cards.filter((c) => c.active).map((c) => c.ownerTag));
    return owners.size > 1;
  }, [state.cards]);

  const suggestionsByPerk = useMemo(() => {
    const map = new Map<string, PerkTxMatchSuggestion>();
    for (const s of matchSuggestions) {
      if (!map.has(s.perkId)) map.set(s.perkId, s);
    }
    return map;
  }, [matchSuggestions]);

  const filteredItems = useMemo(() => {
    if (filterMode === 'used') {
      return evaluatedPerks.filter((e) => e.status === 'used');
    }
    if (filterMode === 'open') {
      return evaluatedPerks.filter((e) => e.status !== 'used' && e.status !== 'expired');
    }
    // Urgent: bubble transaction-match-ready perks first so 1-tap Confirm is immediately visible,
    // followed by critical expiring, expiring soon, and SUBs; fall back to open unused perks if calm.
    const urgent = evaluatedPerks.filter(
      (e) =>
        e.status !== 'used' &&
        e.status !== 'expired' &&
        !e.isSnoozed &&
        (suggestionsByPerk.has(e.perk.id) ||
          e.urgency === 'critical' ||
          e.urgency === 'soon' ||
          e.perk.kind === 'sub_tracker')
    );
    const list = urgent.length > 0
      ? urgent
      : evaluatedPerks.filter((e) => e.status !== 'used' && e.status !== 'expired' && !e.isSnoozed);
    return [...list].sort((a, b) => {
      const aMatch = suggestionsByPerk.has(a.perk.id) ? 0 : 1;
      const bMatch = suggestionsByPerk.has(b.perk.id) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return 0;
    });
  }, [evaluatedPerks, filterMode, suggestionsByPerk]);

  const urgentBadgeCount = useMemo(() => {
    const ids = new Set<string>();
    for (const e of evaluatedPerks) {
      if (e.status !== 'used' && e.status !== 'expired' && !e.isSnoozed) {
        if (e.urgency === 'critical' || e.urgency === 'soon' || suggestionsByPerk.has(e.perk.id)) {
          ids.add(e.perk.id);
        }
      }
    }
    return ids.size;
  }, [evaluatedPerks, suggestionsByPerk]);
  const rowBudget = Math.max(
    1,
    getCardRowBudget(effectiveHeight, density, {
      hasHero: false,
      hasSummaryStrip: true,
      hasFooter: true,
      rowHeightPx: 48,
    })
  );
  const displayRows = filteredItems.slice(0, effectiveHeight === 2 ? Math.min(2, rowBudget) : rowBudget);

  const matchedDetectedCount = detectedAccounts.filter((d) => d.confidence === 'matched').length;

  // Empty state (Zero cards configured yet — frictionless 1-click onboarding for Casual to Super Optimizer)
  if (state.cards.length === 0) {
    return (
      <div className={clsx('w-full h-full flex flex-col justify-between min-w-0 overflow-hidden select-text', padding)}>
        <div className="h-6 flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CardIconBadge height={effectiveHeight}>
              <Sparkles className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(effectiveHeight)}>{title}</h2>
          </div>
          {!isH1 && (
            <button
              type="button"
              onClick={handlers.onOpenAddCard}
              className="pf-pressable h-7 px-2.5 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/30 text-[var(--pf-accent-ink)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>Add Card</span>
            </button>
          )}
        </div>

        {isH1 ? (
          <div className="flex items-center justify-between gap-2 mt-auto">
            <span className="text-xs text-[var(--pf-ink-muted)] truncate">
              {detectedAccounts.length > 0 ? `${detectedAccounts.length} synced cards ready` : 'Track perks & reminders'}
            </span>
            <button
              type="button"
              onClick={detectedAccounts.length > 0 ? () => handlers.onAutoImportDetected(detectedAccounts) : handlers.onOpenAddCard}
              className="text-[11px] font-semibold text-[var(--pf-accent-ink)] hover:underline cursor-pointer shrink-0"
            >
              {detectedAccounts.length > 0 ? 'Auto-Setup →' : '+ Add'}
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-3 min-h-0 gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-accent-ink)]">
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="max-w-[300px]">
              <p className="text-xs sm:text-[13px] font-semibold text-[var(--pf-ink)]">
                Never let a card credit expire unused
              </p>
              <p className="text-[11px] text-[var(--pf-ink-muted)] mt-1 leading-relaxed">
                {detectedAccounts.length > 0
                  ? `Found ${detectedAccounts.length} linked credit ${detectedAccounts.length === 1 ? 'card' : 'cards'}${matchedDetectedCount > 0 ? ` (${matchedDetectedCount} matched to presets)` : ''}.`
                  : 'Add your credit cards from presets or custom entries to track credits, SUBs, and expiring perks.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {detectedAccounts.length > 0 ? (
                <button
                  type="button"
                  onClick={() => handlers.onAutoImportDetected(detectedAccounts)}
                  className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Auto-Add {detectedAccounts.length} {detectedAccounts.length === 1 ? 'Card' : 'Cards'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlers.onOpenAddCard}
                  className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Credit Card</span>
                </button>
              )}
              <button
                type="button"
                onClick={handlers.onLoadSampleCards}
                className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-xs font-medium cursor-pointer"
              >
                Load Sample Cards
              </button>
            </div>
          </div>
        )}

        {!isH1 && (
          <CardFooter
            density={layoutDensity}
            left="100% local · Supports multiple cards & household owners"
            right={
              <button
                type="button"
                onClick={() => handlers.onOpenAllPerksModal('cards')}
                className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer"
              >
                Browse presets →
              </button>
            }
          />
        )}
      </div>
    );
  }

  return (
    <div className={clsx('w-full h-full flex flex-col min-w-0 overflow-hidden select-text', padding)}>
      {/* Band 1: Header + Top-Right SegmentedPillControl */}
      <div className="h-6 sm:h-7 flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={effectiveHeight}>
            <Sparkles className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            {title === 'Card Perks & Reminders' ? (
              <>
                <span className="hidden @[420px]/card:inline">Card Perks &amp; Reminders</span>
                <span className="@[420px]/card:hidden">Card Perks</span>
              </>
            ) : title}
          </h2>
        </div>

        {!isH1 && (
          <SegmentedPillControl<'urgent' | 'open' | 'used'>
            value={filterMode}
            onChange={setFilterMode}
            ariaLabel="Filter card perks"
            options={[
              {
                id: 'urgent',
                label: (
                  <>
                    <span className="hidden @[420px]/card:inline">
                      {urgentBadgeCount > 0 ? `Urgent (${urgentBadgeCount})` : 'Urgent'}
                    </span>
                    <span className="@[420px]/card:hidden">Urgent</span>
                  </>
                ),
              },
              { id: 'open', label: 'Open' },
              { id: 'used', label: 'Used' },
            ]}
          />
        )}
      </div>

      {isH1 ? (
        <>
          <div className={clsx(getKpiAmountOffsetClass(layoutDensity), 'flex items-baseline justify-between gap-2 min-w-0 shrink-0')}>
            <CurrencyDisplay
              value={summary.totalExpiringSoonValue}
              showCents={false}
              animate
              className={clsx(
                getKpiHeroSizeClass(effectiveHeight),
                'font-semibold',
                badgeCounts.criticalCount > 0
                  ? 'text-[var(--pf-neg-ink)]'
                  : badgeCounts.expiringSoonCount > 0
                    ? 'text-[var(--pf-ochre-ink)]'
                    : 'text-[var(--pf-pos-ink)]'
              )}
            />
            <span className="text-[11px] font-medium text-[var(--pf-ink-muted)] tabular-nums shrink-0">
              {badgeCounts.criticalCount + badgeCounts.expiringSoonCount} expiring
            </span>
          </div>
          <div className="mt-auto text-[11px] text-[var(--pf-ink-muted)] truncate flex items-center justify-between gap-2">
            <span>{fmtMoney(summary.totalCreditsRemainingOpen)} open · {fmtMoney(summary.totalCreditsCapturedYtd)} used</span>
            <button
              type="button"
              onClick={() => handlers.onOpenAllPerksModal('perks')}
              className="text-[var(--pf-accent-ink)] font-medium cursor-pointer shrink-0"
            >
              Manage →
            </button>
          </div>
        </>
      ) : (
        <>
          {/* Uniform Stat Strip (no dots, centered cells matching CARD_DESIGN_RULES.statStrip) */}
          <CardMetricStrip
            compact
            divided
            className="mt-2 pb-2 border-b border-[var(--pf-border)] shrink-0"
            items={[
              {
                id: 'expiring',
                label: 'Expiring Soon',
                value: fmtMoney(summary.totalExpiringSoonValue),
                valueClassName:
                  badgeCounts.criticalCount > 0
                    ? 'text-[var(--pf-neg-ink)]'
                    : badgeCounts.expiringSoonCount > 0
                      ? 'text-[var(--pf-ochre-ink)]'
                      : 'text-[var(--pf-ink)]',
              },
              {
                id: 'unused',
                label: 'Unused Open',
                value: fmtMoney(summary.totalCreditsRemainingOpen),
                valueClassName: summary.totalCreditsRemainingOpen > 0 ? 'text-[var(--pf-ochre-ink)]' : 'text-[var(--pf-ink)]',
              },
              {
                id: 'captured',
                label: 'Captured YTD',
                value: fmtMoney(summary.totalCreditsCapturedYtd),
                valueClassName: 'text-[var(--pf-pos-ink)]',
              },
            ]}
          />

          {/* Clamped Perk Rows (Zero Nested Scroll) */}
          <div className="flex-1 min-h-0 flex flex-col divide-y divide-[var(--pf-border)] overflow-hidden">
            {displayRows.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-1 px-2">
                <Check className="w-4 h-4 text-[var(--pf-pos-ink)]" />
                <span className="text-xs font-medium text-[var(--pf-ink)]">
                  {filterMode === 'used' ? 'No claimed perks logged yet' : 'All caught up for this period!'}
                </span>
                <span className="text-[11px] text-[var(--pf-ink-muted)]">
                  {filterMode === 'used'
                    ? 'Mark a perk used or confirm a transaction match.'
                    : 'No expiring or unused perks waiting right now.'}
                </span>
              </div>
            ) : (
              displayRows.map((item) => {
                const badge = formatDaysLeftBadge(item);
                const match = suggestionsByPerk.get(item.perk.id);
                const isSub = item.perk.kind === 'sub_tracker';
                const remainingDisplay = isSub
                  ? `${fmtMoney(item.amountRemaining)} left`
                  : item.perk.isMonetary && item.amountRemaining > 0
                    ? fmtMoney(item.amountRemaining)
                    : item.status === 'used'
                      ? item.perk.isMonetary
                        ? fmtMoney(item.amountUsed)
                        : 'Done'
                      : 'Perk';

                return (
                  <div
                    key={item.perk.id}
                    className="py-2 flex items-center justify-between gap-2 min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: getCardAccentColor(item.card.colorToken) }}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">
                          {item.perk.title}
                        </span>
                        {match ? (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] shrink-0 whitespace-nowrap">
                            Match
                          </span>
                        ) : (
                          <span className={clsx('hidden @[420px]/card:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 whitespace-nowrap', badge.toneClass)}>
                            {badge.text}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-[var(--pf-ink-muted)] min-w-0">
                        {match ? (
                          <span className="truncate text-[var(--pf-accent-ink)]">
                            {match.txDescription} ({fmtMoney(Math.abs(match.txAmount), true)}) · {match.txDate.slice(5)}
                          </span>
                        ) : isSub ? (
                          <span className="truncate tabular-nums">
                            {item.card.nickname} · {fmtMoney(item.amountUsed)}/{fmtMoney(item.perk.targetSpendAmount || 0)}
                            {item.spendPacePerDayNeeded !== null && ` · $${Math.ceil(item.spendPacePerDayNeeded)}/d`}
                          </span>
                        ) : (
                          <span className="truncate tabular-nums">
                            <span className={clsx('@[420px]/card:hidden font-semibold mr-1', item.urgency === 'critical' ? 'text-[var(--pf-neg-ink)]' : item.urgency === 'soon' ? 'text-[var(--pf-ochre-ink)]' : '')}>
                              {badge.text} ·
                            </span>
                            {item.card.nickname}
                            {item.card.last4 ? ` •${item.card.last4}` : ''} · {item.window.label}
                            {item.perk.isMonetary && item.amountUsed > 0 && item.status !== 'used'
                              ? ` · ${fmtMoney(item.amountUsed)}/${fmtMoney(item.perk.valueAmount)}`
                              : ''}
                          </span>
                        )}
                        {hasMultipleOwners && !match && (
                          <OwnerBadge owner={item.card.ownerTag} size="compact" className="hidden @[420px]/card:inline-flex" />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-semibold tabular-nums text-[var(--pf-ink)] whitespace-nowrap hidden @card-narrow:inline">
                        {remainingDisplay}
                      </span>
                      {match ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handlers.onConfirmTxMatch(match)}
                            className="pf-pressable h-6 px-2 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            aria-label="Dismiss transaction match"
                            onClick={() => handlers.onDismissTxMatch(match.key)}
                            className="pf-pressable w-6 h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      ) : item.status === 'used' ? (
                        <button
                          type="button"
                          onClick={() => handlers.onOpenLogUsage(item)}
                          className="pf-pressable h-6 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[10.5px] font-medium cursor-pointer"
                        >
                          History
                        </button>
                      ) : isSub ? (
                        <button
                          type="button"
                          onClick={() => handlers.onOpenLogUsage(item)}
                          className="pf-pressable h-6 px-2 rounded-full bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-[var(--pf-ochre-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Spend
                        </button>
                      ) : item.status === 'partially_used' ? (
                        <button
                          type="button"
                          onClick={() => handlers.onOpenLogUsage(item)}
                          className="pf-pressable h-6 px-2 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Log
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handlers.onQuickMarkUsed(item)}
                          className="pf-pressable h-6 px-2 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Used
                        </button>
                      )}
                      {!match && <RowActionMenu item={item} handlers={handlers} />}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <CardFooter
            density={layoutDensity}
            left={
              <span className="tabular-nums">
                {displayRows.length} of {filteredItems.length}
                {badgeCounts.renewalSoonCount > 0 ? ` · ${badgeCounts.renewalSoonCount} renewal soon` : ''}
                {detectedAccounts.length > 0 ? ` · ${detectedAccounts.length} unlinked` : ''}
              </span>
            }
            right={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlers.onExportIcs}
                  title="Download .ics calendar reminders"
                  className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span className="hidden @card-std:inline">.ics</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlers.onOpenAllPerksModal('perks')}
                  className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer whitespace-nowrap"
                >
                  All {state.perks.length} Perks →
                </button>
              </div>
            }
          />
        </>
      )}
    </div>
  );
});

// =========================================================================
// 2. SPENDING CARD: Rewards Value & Fee ROI (spend_rewards_points_roi)
// =========================================================================
export const SpendRewardsPointsRoiCard: React.FC<SharedRewardsCardProps> = React.memo(function SpendRewardsPointsRoiCard({
  cardHeight,
  layoutDensity,
  title = 'Rewards Value & Fee ROI',
  state,
  summary,
  handlers,
}) {
  const effectiveHeight: CardHeight =
    cardHeight >= 1 && cardHeight <= 4 ? cardHeight : 3;
  const density = normalizeDensity(layoutDensity);
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;
  const [viewMode, setViewMode] = useState<'roi' | 'points' | 'log'>('roi');
  const [editingPoolId, setEditingPoolId] = useState<string | null>(null);
  const [poolDraftVal, setPoolDraftVal] = useState('');

  const hasMultipleOwners = useMemo(() => {
    const owners = new Set(state.cards.filter((c) => c.active).map((c) => c.ownerTag));
    return owners.size > 1;
  }, [state.cards]);

  const poolById = useMemo(() => {
    const map = new Map<string, RewardPointsPool>();
    for (const p of state.pointsPools) map.set(p.id, p);
    return map;
  }, [state.pointsPools]);

  const rowBudget = Math.max(
    1,
    getCardRowBudget(effectiveHeight, density, {
      hasHero: true,
      hasFooter: true,
      rowHeightPx: viewMode === 'roi' ? 60 : 44,
    })
  );

  const recentRedemptions = useMemo<RewardRedemptionRecord[]>(() => {
    return [...state.redemptions].sort((a, b) => b.date.localeCompare(a.date));
  }, [state.redemptions]);

  const saveInlinePoolBalance = (pool: RewardPointsPool) => {
    const cleaned = Number(poolDraftVal.replace(/,/g, ''));
    if (Number.isFinite(cleaned) && cleaned >= 0 && handlers.onUpdatePool) {
      handlers.onUpdatePool({
        ...pool,
        balancePoints: cleaned,
        updatedAt: Date.now(),
      });
    }
    setEditingPoolId(null);
  };

  if (state.cards.length === 0) {
    return (
      <div className={clsx('w-full h-full flex flex-col justify-between min-w-0 overflow-hidden select-text', padding)}>
        <div className="h-6 flex items-center gap-2 shrink-0 min-w-0">
          <CardIconBadge height={effectiveHeight}>
            <Award className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>{title}</h2>
        </div>
        {!isH1 && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 px-3 min-h-0">
            <Coins className="w-5 h-5 text-[var(--pf-ink-muted)]" />
            <p className="text-xs font-medium text-[var(--pf-ink)]">Points, Redemptions &amp; Fee ROI</p>
            <p className="text-[11px] text-[var(--pf-ink-muted)] max-w-[260px]">
              Add cards to track whether annual fees pay for themselves, pool issuer points, and calculate realized ¢/pt.
            </p>
          </div>
        )}
        <CardFooter
          density={layoutDensity}
          left="No cards added yet"
          right={
            <button
              type="button"
              onClick={handlers.onOpenAddCard}
              className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer"
            >
              + Add Card
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className={clsx('w-full h-full flex flex-col min-w-0 overflow-hidden select-text', padding)}>
      {/* Band 1 */}
      <div className="h-6 sm:h-7 flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={effectiveHeight}>
            <Award className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            {title === 'Rewards Value & Fee ROI' ? (
              <>
                <span className="hidden @[420px]/card:inline">Rewards Value &amp; Fee ROI</span>
                <span className="@[420px]/card:hidden">Rewards &amp; ROI</span>
              </>
            ) : title}
          </h2>
        </div>
        {!isH1 && (
          <SegmentedPillControl<'roi' | 'points' | 'log'>
            value={viewMode}
            onChange={setViewMode}
            ariaLabel="Rewards view mode"
            options={[
              { id: 'roi', label: summary.hasAnyAnnualFeeCard ? 'Fee ROI' : 'Cards' },
              { id: 'points', label: 'Points' },
              { id: 'log', label: 'Log' },
            ]}
          />
        )}
      </div>

      {/* Band 2: Locked 26px Hero */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), 'flex items-baseline justify-start flex-wrap gap-x-2.5 gap-y-0.5 shrink-0 min-w-0')}>
        {viewMode === 'points' ? (
          <>
            <CurrencyDisplay
              value={summary.totalPointsEstValue}
              showCents={false}
              animate
              className={clsx(getKpiHeroSizeClass(effectiveHeight), 'font-semibold text-[var(--pf-ink)]')}
            />
            <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate">
              {summary.totalPointsBalance.toLocaleString()} pts est.
            </span>
          </>
        ) : viewMode === 'log' ? (
          <>
            <CurrencyDisplay
              value={summary.totalRedeemedValueYtd}
              showCents={false}
              animate
              className={clsx(getKpiHeroSizeClass(effectiveHeight), 'font-semibold text-[var(--pf-pos-ink)]')}
            />
            <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate">
              {summary.avgRealizedCpp !== null ? `${summary.avgRealizedCpp.toFixed(2)}¢/pt avg realized` : 'No redemptions yet'}
            </span>
          </>
        ) : (
          <>
            <CurrencyDisplay
              value={summary.hasAnyAnnualFeeCard ? summary.netValueYtd : summary.totalCreditsCapturedYtd + summary.totalRedeemedValueYtd}
              showSign={summary.hasAnyAnnualFeeCard ? 'always' : 'never'}
              showCents={false}
              animate
              className={clsx(
                getKpiHeroSizeClass(effectiveHeight),
                'font-semibold',
                !summary.hasAnyAnnualFeeCard || summary.netValueYtd >= 0
                  ? 'text-[var(--pf-pos-ink)]'
                  : 'text-[var(--pf-neg-ink)]'
              )}
            />
            <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate">
              {summary.hasAnyAnnualFeeCard
                ? `${fmtMoney(summary.totalCreditsCapturedYtd)} credits + ${fmtMoney(summary.totalRedeemedValueYtd)} redeemed − ${fmtMoney(summary.totalAnnualFees)} fees`
                : 'No annual fees · total perks & cash redeemed'}
            </span>
          </>
        )}
      </div>

      {!isH1 && (
        <>
          <div className="flex-1 min-h-0 flex flex-col mt-2 divide-y divide-[var(--pf-border)] overflow-hidden">
            {viewMode === 'roi' &&
              summary.cardSummaries.slice(0, rowBudget).map((cs) => {
                const isFeeCard = cs.card.annualFee > 0;
                const netLabel = isFeeCard
                  ? `${cs.netCreditsVsFee >= 0 ? '+' : ''}${fmtMoney(cs.netCreditsVsFee)} net`
                  : cs.creditsCapturedYtd > 0
                    ? `${fmtMoney(cs.creditsCapturedYtd)} earned`
                    : '$0 fee';
                const netTone = isFeeCard
                  ? cs.netCreditsVsFee >= 0
                    ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                    : 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]'
                  : 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)]';

                return (
                  <button
                    key={cs.card.id}
                    type="button"
                    onClick={() => handlers.onOpenEditCard(cs.card)}
                    className="pf-interactive-row w-full text-left py-2 flex flex-col gap-1 cursor-pointer min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">
                          {cs.card.nickname}
                        </span>
                        {cs.card.last4 && (
                          <span className="text-[10px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">
                            •{cs.card.last4}
                          </span>
                        )}
                        {hasMultipleOwners && (
                          <OwnerBadge owner={cs.card.ownerTag} size="compact" />
                        )}
                      </div>
                      <span className={clsx('px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0', netTone)}>
                        {netLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums">
                      <span className="truncate">
                        {cs.creditsAvailableYtd > 0
                          ? `${fmtMoney(cs.creditsCapturedYtd)} / ${fmtMoney(cs.creditsAvailableYtd)} credits`
                          : `${cs.enabledPerkCount} ${cs.enabledPerkCount === 1 ? 'perk' : 'perks'} tracked`}
                        {isFeeCard ? ` · Fee ${fmtMoney(cs.card.annualFee)}` : ''}
                        {cs.daysUntilRenewal !== null && cs.daysUntilRenewal <= 45 ? ` · Renews ${cs.daysUntilRenewal}d` : ''}
                      </span>
                      <span className="text-[var(--pf-ink-sec)] shrink-0">
                        {cs.creditsAvailableYtd > 0 || isFeeCard ? `${Math.round(cs.coveragePct)}%` : '—'}
                      </span>
                    </div>
                    <CardProgressBar
                      pct={cs.coveragePct}
                      color={getCardAccentColor(cs.card.colorToken)}
                      size="micro"
                      animated
                      ariaLabel={`${cs.card.nickname} fee coverage`}
                    />
                  </button>
                );
              })}

            {viewMode === 'points' && (
              state.pointsPools.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-1.5 px-2">
                  <Coins className="w-4 h-4 text-[var(--pf-ink-muted)]" />
                  <span className="text-xs text-[var(--pf-ink-muted)]">No points pools yet</span>
                  <button
                    type="button"
                    onClick={() => handlers.onOpenAllPerksModal('points')}
                    className="text-[11px] font-semibold text-[var(--pf-accent-ink)] cursor-pointer"
                  >
                    + Add points pool
                  </button>
                </div>
              ) : (
                state.pointsPools.slice(0, rowBudget).map((pool) => {
                  const estVal = (pool.balancePoints * pool.centsPerPoint) / 100;
                  const isEditing = editingPoolId === pool.id;
                  return (
                    <div key={pool.id} className="py-2 flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">{pool.name}</span>
                          <span className="text-[10px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">
                            {pool.centsPerPoint.toFixed(1)}¢/pt
                          </span>
                        </div>
                        <span className="text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums">
                          Est. {fmtMoney(estVal)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              saveInlinePoolBalance(pool);
                            }}
                            className="flex items-center gap-1"
                          >
                            <input
                              autoFocus
                              type="number"
                              min={0}
                              step="any"
                              value={poolDraftVal}
                              onChange={(e) => setPoolDraftVal(e.target.value)}
                              onBlur={() => saveInlinePoolBalance(pool)}
                              className="w-24 h-6 px-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-accent)] text-xs text-right tabular-nums text-[var(--pf-ink)] outline-none"
                            />
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPoolId(pool.id);
                              setPoolDraftVal(String(Math.round(pool.balancePoints)));
                            }}
                            title="Click to update points balance"
                            className="pf-pressable h-6 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] text-xs font-semibold tabular-nums text-[var(--pf-ink)] cursor-pointer"
                          >
                            {Math.round(pool.balancePoints).toLocaleString()}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlers.onOpenRedemptionModal(pool.id)}
                          className="pf-pressable h-6 px-2 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-[10.5px] font-semibold cursor-pointer"
                        >
                          Redeem
                        </button>
                      </div>
                    </div>
                  );
                })
              )
            )}

            {viewMode === 'log' && (
              recentRedemptions.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-1.5 px-2">
                  <Receipt className="w-4 h-4 text-[var(--pf-ink-muted)]" />
                  <span className="text-xs text-[var(--pf-ink-muted)]">No redemptions logged yet</span>
                  <button
                    type="button"
                    onClick={() => handlers.onOpenRedemptionModal()}
                    className="text-[11px] font-semibold text-[var(--pf-accent-ink)] cursor-pointer"
                  >
                    + Log your first redemption
                  </button>
                </div>
              ) : (
                recentRedemptions.slice(0, rowBudget).map((red) => {
                  const pool = poolById.get(red.poolId);
                  const cpp = red.pointsSpent > 0 ? (red.cashValueReceived * 100) / red.pointsSpent : 0;
                  return (
                    <div key={red.id} className="py-2 flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-semibold text-[var(--pf-ink)] truncate block">
                          {red.partner || pool?.name || 'Redemption'}
                        </span>
                        <span className="text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums truncate block">
                          {red.date} · {Math.round(red.pointsSpent).toLocaleString()} {pool?.name || 'pts'}
                        </span>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-semibold text-[var(--pf-pos-ink)]">{fmtMoney(red.cashValueReceived)}</div>
                        <div className="text-[10px] text-[var(--pf-ink-muted)]">{cpp.toFixed(2)}¢/pt</div>
                      </div>
                    </div>
                  );
                })
              )
            )}
          </div>

          <CardFooter
            density={layoutDensity}
            left={
              <span className="tabular-nums">
                {summary.nextRenewalCard
                  ? `Next renewal: ${summary.nextRenewalCard.card.nickname} (${summary.nextRenewalCard.daysUntil}d)`
                  : `Points est.: ${fmtMoney(summary.totalPointsEstValue)}`}
              </span>
            }
            right={
              <div className="flex items-center gap-2">
                {viewMode === 'log' || viewMode === 'points' ? (
                  <button
                    type="button"
                    onClick={() => handlers.onOpenRedemptionModal()}
                    className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer whitespace-nowrap"
                  >
                    + Log Redemption
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handlers.onOpenAddCard}
                    className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer whitespace-nowrap"
                  >
                    + Add Card
                  </button>
                )}
              </div>
            }
          />
        </>
      )}
    </div>
  );
});

// =========================================================================
// 3. OVERVIEW OPTIONAL CARD: Card Perks & Reminders (ov_card_perks_reminders)
// =========================================================================
export const OverviewRewardsReminderCard: React.FC<SharedRewardsCardProps> = React.memo(function OverviewRewardsReminderCard({
  cardHeight,
  layoutDensity,
  title = 'Card Perks & Reminders',
  state,
  evaluatedPerks,
  summary,
  badgeCounts,
  handlers,
}) {
  const effectiveHeight: CardHeight =
    cardHeight >= 1 && cardHeight <= 4 ? cardHeight : 2;
  const density = normalizeDensity(layoutDensity);
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;
  const urgent = evaluatedPerks.filter((e) => e.status !== 'used' && e.status !== 'expired' && !e.isSnoozed);
  const rowBudget = Math.max(1, getCardRowBudget(effectiveHeight, density, { hasHero: true, hasFooter: true, rowHeightPx: 38 }));

  return (
    <div className={clsx('w-full h-full flex flex-col min-w-0 overflow-hidden select-text', padding)}>
      <div className="h-6 flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={effectiveHeight}>
            <CalendarClock className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>{title}</h2>
        </div>
        {handlers.onJumpToSpendingPerks && (
          <button
            type="button"
            onClick={handlers.onJumpToSpendingPerks}
            aria-label="Open card perks in Spending tab"
            className="group pf-interactive-row pf-pressable p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer shrink-0"
          >
            <span className="pf-nudge-diag">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </button>
        )}
      </div>

      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), 'flex items-baseline justify-between gap-2 shrink-0')}>
        <CurrencyDisplay
          value={summary.totalExpiringSoonValue}
          showCents={false}
          animate
          className={clsx(
            getKpiHeroSizeClass(effectiveHeight),
            'font-semibold',
            badgeCounts.criticalCount > 0 ? 'text-[var(--pf-neg-ink)]' : badgeCounts.expiringSoonCount > 0 ? 'text-[var(--pf-ochre-ink)]' : 'text-[var(--pf-ink)]'
          )}
        />
        <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">
          {state.cards.length === 0 ? 'Not set up' : `${badgeCounts.criticalCount + badgeCounts.expiringSoonCount} expiring`}
        </span>
      </div>

      {!isH1 && (
        <>
          <div className="flex-1 min-h-0 flex flex-col divide-y divide-[var(--pf-border)] mt-1.5 overflow-hidden">
            {urgent.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-[var(--pf-ink-muted)]">
                {state.cards.length === 0 ? 'Add credit cards in Spending to track perks.' : 'No expiring or unused perks.'}
              </div>
            ) : (
              urgent.slice(0, rowBudget).map((item) => {
                const badge = formatDaysLeftBadge(item);
                return (
                  <div key={item.perk.id} className="py-1.5 flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-medium text-[var(--pf-ink)] truncate block">{item.perk.title}</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] truncate block">{item.card.nickname}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={clsx('px-1.5 py-0.5 rounded-full text-[10px] font-semibold', badge.toneClass)}>{badge.text}</span>
                      <span className="text-xs font-semibold tabular-nums text-[var(--pf-ink)]">
                        {item.perk.isMonetary ? fmtMoney(item.amountRemaining) : '—'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <CardFooter
            density={layoutDensity}
            left={`${fmtMoney(summary.totalCreditsRemainingOpen)} open total`}
            right={
              <button
                type="button"
                onClick={handlers.onJumpToSpendingPerks || (() => handlers.onOpenAllPerksModal('perks'))}
                className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer"
              >
                Review →
              </button>
            }
          />
        </>
      )}
    </div>
  );
});

// Unused icon helper guard to keep bundle tidy
export { Clock, RefreshCw };
