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
  const factor = showDecimals ? 100 : 1;
  const rawRounded = Math.round(n * factor) / factor;
  const rounded = Object.is(rawRounded, -0) ? 0 : rawRounded;
  const abs = Math.abs(rounded);
  return `${rounded < 0 ? '-' : ''}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  })}`;
}

function fmtMoneyAuto(val: number): string {
  const n = Number(val) || 0;
  const rounded2 = Math.round(n * 100) / 100;
  const hasCents = Math.abs(rounded2 - Math.round(rounded2)) >= 0.005;
  return fmtMoney(rounded2, hasCents);
}

function formatCardLabel(card: TrackedRewardCard): string {
  return `${card.nickname}${card.last4 ? ` •${card.last4}` : ''}`;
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
  hasMultipleOwners?: boolean;
  handlers: RewardsCardHandlers;
}> = ({ item, hasMultipleOwners, handlers }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const closeMenu = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => btnRef.current?.focus());
    }
  };

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      const first = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
      first?.focus();
    });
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
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeMenu(true);
      }
    };
    const onViewportChange = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onEsc, true);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onEsc, true);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [open]);

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  const toggle = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuW = 176;
      const estimatedMenuH = item.status === 'used' || item.status === 'expired' ? 104 : 210;
      const bottomInset = window.innerWidth < 768 ? 78 : 12;
      const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.right - menuW));
      const spaceBelow = window.innerHeight - bottomInset - rect.bottom;
      const openUp = spaceBelow < estimatedMenuH && rect.top > estimatedMenuH + 12;
      const top = openUp
        ? Math.max(8, rect.top - estimatedMenuH - 6)
        : Math.max(8, Math.min(window.innerHeight - bottomInset - estimatedMenuH, rect.bottom + 6));
      setCoords({ top, left, openUp });
    }
    setOpen((v) => !v);
  };

  const cardMeta = `${formatCardLabel(item.card)}${hasMultipleOwners ? ` (${item.card.ownerTag})` : ''}`;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More actions for ${item.perk.title} on ${cardMeta}`}
        className="pf-pressable w-7 h-7 sm:w-6 sm:h-6 rounded-full border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:border-[var(--pf-border-strong)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>
      {open && coords && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Actions for ${item.perk.title}`}
            onKeyDown={handleMenuKeyDown}
            style={{ top: coords.top, left: coords.left }}
            data-menu-direction={coords.openUp ? 'up' : 'down'}
            className="fixed z-[160] w-44 p-1 rounded-[var(--pf-radius-menu)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl text-xs"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                handlers.onOpenLogUsage(item);
              }}
              className="w-full text-left px-2.5 py-2 sm:py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] cursor-pointer"
            >
              Log partial / history
            </button>
            {item.isSnoozed ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu(true);
                  handlers.onClearSnooze(item.perk.id);
                }}
                className="w-full text-left px-2.5 py-2 sm:py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] cursor-pointer"
              >
                Unsnooze reminder
              </button>
            ) : item.status !== 'used' && item.status !== 'expired' ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMenu(true);
                    handlers.onSnoozePerk(item.perk.id, item.window.periodKey, 3);
                  }}
                  className="w-full text-left px-2.5 py-2 sm:py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] cursor-pointer"
                >
                  Snooze 3 days
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMenu(true);
                    handlers.onSnoozePerk(item.perk.id, item.window.periodKey, 7);
                  }}
                  className="w-full text-left px-2.5 py-2 sm:py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] cursor-pointer"
                >
                  Snooze 7 days
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMenu(true);
                    handlers.onSnoozePerk(item.perk.id, item.window.periodKey, Math.max(1, item.window.daysRemaining + 1));
                  }}
                  className="w-full text-left px-2.5 py-2 sm:py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] cursor-pointer"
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
              className="w-full text-left px-2.5 py-2 sm:py-1.5 rounded-[var(--pf-radius-sm)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] cursor-pointer"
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
        if (
          e.urgency === 'critical' ||
          e.urgency === 'soon' ||
          e.perk.kind === 'sub_tracker' ||
          suggestionsByPerk.has(e.perk.id)
        ) {
          ids.add(e.perk.id);
        }
      }
    }
    return ids.size;
  }, [evaluatedPerks, suggestionsByPerk]);

  const activePerksCount = useMemo(() => {
    const activeCardIds = new Set(state.cards.filter((c) => c.active).map((c) => c.id));
    return state.perks.filter((p) => activeCardIds.has(p.cardId)).length;
  }, [state.cards, state.perks]);

  const rowBudget = Math.max(
    1,
    getCardRowBudget(effectiveHeight, density, {
      hasHero: false,
      hasSummaryStrip: true,
      hasFooter: true,
      rowHeightPx: 54,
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
              {detectedAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={() => handlers.onAutoImportDetected(detectedAccounts)}
                  className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Auto-Add {detectedAccounts.length} {detectedAccounts.length === 1 ? 'Card' : 'Cards'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handlers.onOpenAddCard}
                className={clsx(
                  'pf-pressable h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap',
                  detectedAccounts.length > 0
                    ? 'bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)]'
                    : 'bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)]'
                )}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Credit Card</span>
              </button>
              <button
                type="button"
                onClick={handlers.onLoadSampleCards}
                className="pf-pressable h-8 px-3 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-xs font-medium cursor-pointer whitespace-nowrap"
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
                className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer whitespace-nowrap"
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
      <div className="h-7 flex items-center justify-between gap-1.5 @card-std:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 @card-std:gap-2 min-w-0 flex-1">
          <CardIconBadge height={effectiveHeight}>
            <Sparkles className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            {title === 'Card Perks & Reminders' ? (
              <>
                <span className="hidden @card-wide:inline">Card Perks &amp; Reminders</span>
                <span className="hidden @card-std:inline @card-wide:hidden">Card Perks</span>
                <span className="@card-std:hidden">Perks</span>
              </>
            ) : title}
          </h2>
        </div>

        {!isH1 && (
          <SegmentedPillControl<'urgent' | 'open' | 'used'>
            value={filterMode}
            onChange={setFilterMode}
            ariaLabel="Filter card perks"
            className="shrink-0"
            buttonClassName="px-1.5 sm:px-1.5 @card-std:px-2.5 text-[10.5px] sm:text-[10.5px] @card-std:text-[11px]"
            options={[
              {
                id: 'urgent',
                shortLabel: 'Urg',
                label: urgentBadgeCount > 0 ? `Urgent (${urgentBadgeCount})` : 'Urgent',
              },
              { id: 'open', shortLabel: 'Open', label: 'Open' },
              { id: 'used', shortLabel: 'Used', label: 'Used' },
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
            <span>{fmtMoneyAuto(summary.totalCreditsRemainingOpen)} open · {fmtMoneyAuto(summary.totalCreditsCapturedYtd)} used</span>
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
                label: (
                  <>
                    <span className="hidden @card-std:inline">Expiring Soon</span>
                    <span className="@card-std:hidden">Expiring</span>
                  </>
                ),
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
                label: (
                  <>
                    <span className="hidden @card-std:inline">Unused Open</span>
                    <span className="@card-std:hidden">Open</span>
                  </>
                ),
                value: fmtMoney(summary.totalCreditsRemainingOpen),
                valueClassName: summary.totalCreditsRemainingOpen > 0 ? 'text-[var(--pf-ochre-ink)]' : 'text-[var(--pf-ink)]',
              },
              {
                id: 'captured',
                label: (
                  <>
                    <span className="hidden @card-std:inline">Captured YTD</span>
                    <span className="@card-std:hidden">YTD</span>
                  </>
                ),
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
                const isCountTarget =
                  !isSub &&
                  typeof item.perk.targetTransactionCount === 'number' &&
                  item.perk.targetTransactionCount > 0;
                const txTarget = isCountTarget ? item.perk.targetTransactionCount! : 0;
                const cardLabel = formatCardLabel(item.card);
                const ownerSuffix = hasMultipleOwners ? ` (${item.card.ownerTag})` : '';
                const remainingDisplay = isSub
                  ? item.status === 'used'
                    ? 'Bonus Hit'
                    : `${fmtMoneyAuto(item.amountRemaining)} left`
                  : isCountTarget
                    ? item.status === 'used'
                      ? `${txTarget}/${txTarget} tx`
                      : `${Math.max(0, txTarget - Math.round(item.amountUsed))} tx left`
                    : item.perk.isMonetary && item.amountRemaining > 0
                      ? fmtMoneyAuto(item.amountRemaining)
                      : item.status === 'used'
                        ? item.perk.isMonetary
                          ? fmtMoneyAuto(item.amountUsed)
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
                          <span className={clsx('hidden @card-std:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 whitespace-nowrap', badge.toneClass)}>
                            {badge.text}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-[var(--pf-ink-muted)] min-w-0">
                        {match ? (
                          <span className="truncate text-[var(--pf-accent-ink)] tabular-nums">
                            {cardLabel} · {match.txDescription} ({fmtMoney(Math.abs(match.txAmount), true)}) · {match.txDate.slice(5)}
                          </span>
                        ) : isSub ? (
                          <span className="truncate tabular-nums">
                            {cardLabel} · {fmtMoneyAuto(item.amountUsed)}/{fmtMoneyAuto(item.perk.targetSpendAmount || 0)}
                            {item.spendPacePerDayNeeded !== null && ` · $${Math.ceil(item.spendPacePerDayNeeded)}/d`}
                          </span>
                        ) : isCountTarget ? (
                          <span className="truncate tabular-nums">
                            <span className={clsx('@card-std:hidden font-semibold', item.urgency === 'critical' ? 'text-[var(--pf-neg-ink)]' : item.urgency === 'soon' ? 'text-[var(--pf-ochre-ink)]' : '')}>
                              {badge.text}{' · '}
                            </span>
                            {cardLabel} · {Math.round(item.amountUsed)}/{txTarget} tx · {item.window.label}
                          </span>
                        ) : (
                          <span className="truncate tabular-nums">
                            <span className={clsx('@card-std:hidden font-semibold', item.urgency === 'critical' ? 'text-[var(--pf-neg-ink)]' : item.urgency === 'soon' ? 'text-[var(--pf-ochre-ink)]' : '')}>
                              {badge.text}{' · '}
                            </span>
                            {cardLabel} · {item.window.label}
                            {item.perk.isMonetary && item.amountUsed > 0 && item.status !== 'used'
                              ? ` · ${fmtMoneyAuto(item.amountUsed)}/${fmtMoneyAuto(item.perk.valueAmount)}`
                              : ''}
                          </span>
                        )}
                        {hasMultipleOwners && (
                          <OwnerBadge owner={item.card.ownerTag} size="compact" className="hidden @card-std:inline-flex" />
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
                            aria-label={`Confirm match for ${item.perk.title} on ${cardLabel}${ownerSuffix}`}
                            className="pf-pressable h-7 sm:h-6 px-2 rounded-full bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            aria-label={`Dismiss transaction match for ${item.perk.title} on ${cardLabel}${ownerSuffix}`}
                            onClick={() => handlers.onDismissTxMatch(match.key)}
                            className="pf-pressable w-7 h-7 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      ) : item.status === 'used' ? (
                        <button
                          type="button"
                          onClick={() => handlers.onOpenLogUsage(item)}
                          aria-label={`View history for ${item.perk.title} on ${cardLabel}${ownerSuffix}`}
                          className="pf-pressable h-7 sm:h-6 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] text-[10.5px] font-medium cursor-pointer whitespace-nowrap"
                        >
                          History
                        </button>
                      ) : isSub ? (
                        <button
                          type="button"
                          onClick={() => handlers.onOpenLogUsage(item)}
                          aria-label={`Log spend for ${item.perk.title} on ${cardLabel}${ownerSuffix}`}
                          className="pf-pressable h-7 sm:h-6 px-2 rounded-full bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-[var(--pf-ochre-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Spend
                        </button>
                      ) : item.status === 'partially_used' || isCountTarget ? (
                        <button
                          type="button"
                          onClick={() => handlers.onOpenLogUsage(item)}
                          aria-label={`Log usage for ${item.perk.title} on ${cardLabel}${ownerSuffix}`}
                          className="pf-pressable h-7 sm:h-6 px-2 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Log
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handlers.onQuickMarkUsed(item)}
                          aria-label={`Mark ${item.perk.title} on ${cardLabel}${ownerSuffix} used`}
                          className="pf-pressable h-7 sm:h-6 px-2 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Mark
                        </button>
                      )}
                      <RowActionMenu item={item} hasMultipleOwners={hasMultipleOwners} handlers={handlers} />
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
                  onClick={handlers.onOpenAddCard}
                  aria-label="Add credit card"
                  title="Add credit card"
                  className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span className="hidden @card-wide:inline">Card</span>
                </button>
                <button
                  type="button"
                  onClick={handlers.onExportIcs}
                  aria-label="Download .ics calendar reminders"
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
                  All {activePerksCount} {activePerksCount === 1 ? 'Perk' : 'Perks'} →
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
  const cancelPoolEditRef = useRef(false);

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
      rowHeightPx: viewMode === 'roi' ? 60 : viewMode === 'points' ? 58 : 48,
    })
  );

  const recentRedemptions = useMemo<RewardRedemptionRecord[]>(() => {
    return [...state.redemptions].sort((a, b) => b.date.localeCompare(a.date));
  }, [state.redemptions]);

  const saveInlinePoolBalance = (pool: RewardPointsPool) => {
    if (cancelPoolEditRef.current) {
      cancelPoolEditRef.current = false;
      setEditingPoolId(null);
      return;
    }
    const trimmed = poolDraftVal.replace(/,/g, '').trim();
    if (trimmed !== '') {
      const cleaned = Number(trimmed);
      if (Number.isFinite(cleaned) && cleaned >= 0 && handlers.onUpdatePool) {
        handlers.onUpdatePool({
          ...pool,
          balancePoints: cleaned,
          updatedAt: Date.now(),
        });
      }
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
              className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer whitespace-nowrap"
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
      <div className="h-7 flex items-center justify-between gap-1.5 @card-std:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 @card-std:gap-2 min-w-0 flex-1">
          <CardIconBadge height={effectiveHeight}>
            <Award className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            {title === 'Rewards Value & Fee ROI' ? (
              <>
                <span className="hidden @card-wide:inline">Rewards Value &amp; Fee ROI</span>
                <span className="hidden @card-std:inline @card-wide:hidden">Rewards &amp; ROI</span>
                <span className="@card-std:hidden">ROI</span>
              </>
            ) : title}
          </h2>
        </div>
        {!isH1 && (
          <SegmentedPillControl<'roi' | 'points' | 'log'>
            value={viewMode}
            onChange={setViewMode}
            ariaLabel="Rewards view mode"
            className="shrink-0"
            buttonClassName="px-1.5 sm:px-1.5 @card-std:px-2.5 text-[10.5px] sm:text-[10.5px] @card-std:text-[11px]"
            options={[
              {
                id: 'roi',
                shortLabel: summary.hasAnyAnnualFeeCard ? 'ROI' : 'Cards',
                label: summary.hasAnyAnnualFeeCard ? 'Fee ROI' : 'Cards',
              },
              { id: 'points', shortLabel: 'Pts', label: 'Points' },
              { id: 'log', shortLabel: 'Log', label: 'Log' },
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
              {Math.round(summary.totalPointsBalance).toLocaleString()} pts est.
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
              {summary.avgRealizedCppYtd !== null
                ? `${summary.avgRealizedCppYtd.toFixed(2)}¢/pt YTD avg realized`
                : summary.avgRealizedCpp !== null
                  ? `${summary.avgRealizedCpp.toFixed(2)}¢/pt all-time avg`
                  : 'No redemptions yet'}
            </span>
          </>
        ) : (
          <>
            <CurrencyDisplay
              value={summary.hasAnyAnnualFeeCard ? summary.netValueYtd : summary.totalCreditsCapturedYtd + summary.totalSubBonusYtd + summary.totalRedeemedValueYtd}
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
                ? `${fmtMoney(summary.totalCreditsCapturedYtd)} credits${summary.totalSubBonusYtd > 0 ? ` + ${fmtMoney(summary.totalSubBonusYtd)} SUB` : ''} + ${fmtMoney(summary.totalRedeemedValueYtd)} redeemed − ${fmtMoney(summary.totalAnnualFees)} fees`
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
                const cardLabel = formatCardLabel(cs.card);
                const ownerSuffix = hasMultipleOwners ? ` (${cs.card.ownerTag})` : '';
                const netLabel = isFeeCard
                  ? `${cs.netCreditsVsFee >= 0 ? '+' : ''}${fmtMoney(cs.netCreditsVsFee)} net`
                  : cs.creditsCapturedYtd + cs.subBonusValueYtd > 0
                    ? `${fmtMoney(cs.creditsCapturedYtd + cs.subBonusValueYtd)} earned`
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
                    className="pf-interactive-row w-full text-left py-2 px-1 -mx-1 rounded-[var(--pf-radius-sm)] focus-visible:outline-offset-[-2px] flex flex-col gap-1 cursor-pointer min-w-0"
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
                        {cs.subBonusValueYtd > 0 ? ` · +${fmtMoney(cs.subBonusValueYtd)} SUB` : ''}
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
                      ariaLabel={`${cardLabel}${ownerSuffix} fee coverage`}
                    />
                  </button>
                );
              })}

            {viewMode === 'points' && (
              state.pointsPools.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-1 py-1 px-2">
                  <Coins className="w-4 h-4 text-[var(--pf-ink-muted)]" />
                  <span className="text-xs text-[var(--pf-ink-muted)]">No points pools yet</span>
                  <button
                    type="button"
                    onClick={() => handlers.onOpenAllPerksModal('points')}
                    className="text-[11px] font-semibold text-[var(--pf-accent-ink)] cursor-pointer hover:underline"
                  >
                    + Add points pool
                  </button>
                </div>
              ) : (
                state.pointsPools.slice(0, rowBudget).map((pool) => {
                  const estVal = (pool.balancePoints * pool.centsPerPoint) / 100;
                  const isEditing = editingPoolId === pool.id;
                  const cppText = `${Number(pool.centsPerPoint.toFixed(2))}¢/pt`;
                  return (
                    <div key={pool.id} className="py-2 flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">{pool.name}</span>
                          <span className="text-[10px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">
                            {cppText}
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
                              type="text"
                              inputMode="numeric"
                              aria-label={`Edit ${pool.name} points balance`}
                              value={poolDraftVal}
                              onChange={(e) => setPoolDraftVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  cancelPoolEditRef.current = true;
                                  setEditingPoolId(null);
                                }
                              }}
                              onBlur={() => saveInlinePoolBalance(pool)}
                              className="w-24 h-7 sm:h-6 px-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-accent)] text-base sm:text-xs text-right tabular-nums text-[var(--pf-ink)] outline-none"
                            />
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              cancelPoolEditRef.current = false;
                              setEditingPoolId(pool.id);
                              setPoolDraftVal(String(Math.round(pool.balancePoints)));
                            }}
                            aria-label={`Update ${pool.name} points balance, currently ${Math.round(pool.balancePoints).toLocaleString()}`}
                            title="Click to update points balance"
                            className="pf-pressable h-7 sm:h-6 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] text-xs font-semibold tabular-nums text-[var(--pf-ink)] cursor-pointer"
                          >
                            {Math.round(pool.balancePoints).toLocaleString()}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlers.onOpenRedemptionModal(pool.id)}
                          aria-label={`Redeem points from ${pool.name}`}
                          className="pf-pressable h-7 sm:h-6 px-2 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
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
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-1 py-1 px-2 min-h-0">
                  <Receipt className="w-4 h-4 text-[var(--pf-ink-muted)] shrink-0" />
                  <span className="text-xs text-[var(--pf-ink-muted)] leading-tight">No redemptions logged yet</span>
                  <button
                    type="button"
                    onClick={() => handlers.onOpenRedemptionModal()}
                    className="text-[11px] font-semibold text-[var(--pf-accent-ink)] cursor-pointer hover:underline leading-tight"
                  >
                    + Log your first redemption
                  </button>
                </div>
              ) : (
                recentRedemptions.slice(0, rowBudget).map((red) => {
                  const pool = poolById.get(red.poolId);
                  const poolLabel = pool?.name || red.poolNameSnapshot || 'Deleted pool';
                  const cpp = red.pointsSpent > 0 ? (red.cashValueReceived * 100) / red.pointsSpent : 0;
                  return (
                    <div key={red.id} className="py-2 flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-semibold text-[var(--pf-ink)] truncate block">
                          {red.partner || poolLabel}
                        </span>
                        <span className="text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums truncate block">
                          {red.date} · {Math.round(red.pointsSpent).toLocaleString()} {poolLabel}
                        </span>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-semibold text-[var(--pf-pos-ink)]">{fmtMoneyAuto(red.cashValueReceived)}</div>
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
              viewMode === 'points' && state.pointsPools.length > rowBudget ? (
                <button
                  type="button"
                  onClick={() => handlers.onOpenAllPerksModal('points')}
                  className="tabular-nums text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer whitespace-nowrap"
                >
                  {Math.min(rowBudget, state.pointsPools.length)} of {state.pointsPools.length} pools · All →
                </button>
              ) : viewMode === 'log' && recentRedemptions.length > rowBudget ? (
                <button
                  type="button"
                  onClick={() => handlers.onOpenAllPerksModal('points')}
                  className="tabular-nums text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer whitespace-nowrap"
                >
                  {Math.min(rowBudget, recentRedemptions.length)} of {recentRedemptions.length} · All →
                </button>
              ) : (
                <span className="tabular-nums">
                  {summary.nextRenewalCard
                    ? `Next renewal: ${formatCardLabel(summary.nextRenewalCard.card)}${hasMultipleOwners ? ` (${summary.nextRenewalCard.card.ownerTag})` : ''} (${summary.nextRenewalCard.daysUntil}d)`
                    : `Points est.: ${fmtMoney(summary.totalPointsEstValue)}`}
                </span>
              )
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
  const hasMultipleOwners = useMemo(() => {
    const owners = new Set(state.cards.filter((c) => c.active).map((c) => c.ownerTag));
    return owners.size > 1;
  }, [state.cards]);
  const urgent = evaluatedPerks.filter((e) => e.status !== 'used' && e.status !== 'expired' && !e.isSnoozed);
  const rowBudget = Math.max(1, getCardRowBudget(effectiveHeight, density, { hasHero: true, hasFooter: true, rowHeightPx: 40 }));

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
                const isCountTarget =
                  item.perk.kind !== 'sub_tracker' &&
                  typeof item.perk.targetTransactionCount === 'number' &&
                  item.perk.targetTransactionCount > 0;
                return (
                  <div key={item.perk.id} className="py-1.5 flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-medium text-[var(--pf-ink)] truncate block">{item.perk.title}</span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[10px] text-[var(--pf-ink-muted)] truncate">{formatCardLabel(item.card)}</span>
                        {hasMultipleOwners && <OwnerBadge owner={item.card.ownerTag} size="compact" />}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={clsx('px-1.5 py-0.5 rounded-full text-[10px] font-semibold', badge.toneClass)}>{badge.text}</span>
                      <span className="text-xs font-semibold tabular-nums text-[var(--pf-ink)] whitespace-nowrap">
                        {isCountTarget
                          ? `${Math.max(0, item.perk.targetTransactionCount! - Math.round(item.amountUsed))} tx`
                          : item.perk.isMonetary
                            ? fmtMoneyAuto(item.amountRemaining)
                            : '—'}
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
                className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer whitespace-nowrap"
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
