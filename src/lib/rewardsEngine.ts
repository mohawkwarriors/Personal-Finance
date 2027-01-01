import {
  buildCardFromPreset,
  extractLast4Digits,
  getCardPresetById,
  suggestCardPreset,
  type CreditCardPreset,
} from './cardPresets';
import { getAccountCategory, getAccountOwnership, type AccountClassificationMap, type AccountOwnership, type AccountOwnershipMap } from './accountClassification';
import type {
  CardBenefitPerk,
  CardRewardsState,
  CardRoiSummary,
  EvaluatedPerk,
  PerkPeriodWindow,
  PerkStatus,
  PerkTxMatchSuggestion,
  PerkUrgency,
  PerkUsageRecord,
  RewardsBadgeCounts,
  RewardsPortfolioSummary,
  RewardsReminderPrefs,
  TrackedRewardCard,
} from '../types/rewards';

export interface SimpleDateParts {
  y: number;
  m: number; // 1..12
  d: number; // 1..31
}

export function getLocalTodayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(iso?: string | null): SimpleDateParts | null {
  if (!iso || typeof iso !== 'string') return null;
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

export function parseMonthDay(input?: string | null): { m: number; d: number } | null {
  if (!input || typeof input !== 'string') return null;
  const s = input.trim();
  const full = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (full) {
    const m = Number(full[2]);
    const d = Number(full[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return { m, d };
  }
  const md = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (md) {
    const m = Number(md[1]);
    const d = Number(md[2]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return { m, d };
  }
  return null;
}

export function lastDayOfMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function formatLocalDateKey(y: number, m: number, d: number): string {
  const safeD = Math.min(Math.max(1, d), lastDayOfMonth(y, m));
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(safeD).padStart(2, '0')}`;
}

function toEpochDay(parts: SimpleDateParts): number {
  return Math.floor(Date.UTC(parts.y, parts.m - 1, parts.d) / 86_400_000);
}

export function diffDaysLocal(fromIso: string, toIso: string): number {
  const a = parseLocalDateKey(fromIso);
  const b = parseLocalDateKey(toIso);
  if (!a || !b) return 0;
  return toEpochDay(b) - toEpochDay(a);
}

export function addDaysLocal(iso: string, deltaDays: number): string {
  const p = parseLocalDateKey(iso);
  if (!p) return iso;
  const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + deltaDays));
  return formatLocalDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addYearsLocal(iso: string, years: number): string {
  const p = parseLocalDateKey(iso);
  if (!p) return iso;
  const ny = p.y + years;
  return formatLocalDateKey(ny, p.m, Math.min(p.d, lastDayOfMonth(ny, p.m)));
}

export function getNextCardRenewalInfo(
  card: TrackedRewardCard,
  todayLocal: string
): { nextRenewalDate: string | null; daysUntilRenewal: number | null } {
  if (!card.active || card.annualFee <= 0 || !card.anniversaryDate) {
    return { nextRenewalDate: null, daysUntilRenewal: null };
  }
  const md = parseMonthDay(card.anniversaryDate);
  const today = parseLocalDateKey(todayLocal);
  if (!md || !today) {
    return { nextRenewalDate: null, daysUntilRenewal: null };
  }
  const thisYearDate = formatLocalDateKey(today.y, md.m, Math.min(md.d, lastDayOfMonth(today.y, md.m)));
  if (thisYearDate >= todayLocal) {
    return {
      nextRenewalDate: thisYearDate,
      daysUntilRenewal: diffDaysLocal(todayLocal, thisYearDate),
    };
  }
  const nextYearDate = formatLocalDateKey(today.y + 1, md.m, Math.min(md.d, lastDayOfMonth(today.y + 1, md.m)));
  return {
    nextRenewalDate: nextYearDate,
    daysUntilRenewal: diffDaysLocal(todayLocal, nextYearDate),
  };
}

export function getEffectiveLeadDays(perk: CardBenefitPerk, prefs: RewardsReminderPrefs): number {
  if (perk.reminderLeadDays !== null && perk.reminderLeadDays !== undefined && Number.isFinite(perk.reminderLeadDays)) {
    return Math.max(0, Math.round(perk.reminderLeadDays));
  }
  switch (perk.cadence) {
    case 'monthly':
      return prefs.leadDaysMonthly;
    case 'quarterly':
      return prefs.leadDaysQuarterly;
    case 'semiannual':
      return prefs.leadDaysSemiannual;
    case 'one_time':
      return prefs.leadDaysOneTime;
    case 'annual_calendar':
    case 'annual_cardmember':
    case 'multi_year':
    default:
      return prefs.leadDaysAnnual;
  }
}

export function getPerkPeriodWindow(
  perk: CardBenefitPerk,
  card: TrackedRewardCard,
  todayLocal: string,
  allUsagesForPerk: PerkUsageRecord[] = []
): PerkPeriodWindow {
  const today = parseLocalDateKey(todayLocal) || { y: 2026, m: 12, d: 31 };

  switch (perk.cadence) {
    case 'monthly': {
      const start = formatLocalDateKey(today.y, today.m, 1);
      const end = formatLocalDateKey(today.y, today.m, lastDayOfMonth(today.y, today.m));
      return {
        periodKey: `${today.y}-${String(today.m).padStart(2, '0')}`,
        startDate: start,
        endDate: end,
        daysRemaining: diffDaysLocal(todayLocal, end),
        label: 'Monthly',
      };
    }

    case 'quarterly': {
      const q = Math.floor((today.m - 1) / 3) + 1;
      const startM = (q - 1) * 3 + 1;
      const endM = startM + 2;
      const start = formatLocalDateKey(today.y, startM, 1);
      const end = formatLocalDateKey(today.y, endM, lastDayOfMonth(today.y, endM));
      return {
        periodKey: `${today.y}-Q${q}`,
        startDate: start,
        endDate: end,
        daysRemaining: diffDaysLocal(todayLocal, end),
        label: `Q${q}`,
      };
    }

    case 'semiannual': {
      const isH1 = today.m <= 6;
      const start = formatLocalDateKey(today.y, isH1 ? 1 : 7, 1);
      const end = formatLocalDateKey(today.y, isH1 ? 6 : 12, isH1 ? 30 : 31);
      return {
        periodKey: `${today.y}-${isH1 ? 'H1' : 'H2'}`,
        startDate: start,
        endDate: end,
        daysRemaining: diffDaysLocal(todayLocal, end),
        label: isH1 ? 'H1' : 'H2',
      };
    }

    case 'annual_cardmember': {
      const md = parseMonthDay(card.anniversaryDate);
      if (!md) {
        const start = formatLocalDateKey(today.y, 1, 1);
        const end = formatLocalDateKey(today.y, 12, 31);
        return {
          periodKey: String(today.y),
          startDate: start,
          endDate: end,
          daysRemaining: diffDaysLocal(todayLocal, end),
          label: 'Annual',
        };
      }
      const thisYearAnniv = formatLocalDateKey(today.y, md.m, Math.min(md.d, lastDayOfMonth(today.y, md.m)));
      let cycleStart: string;
      let nextAnniv: string;
      if (todayLocal >= thisYearAnniv) {
        cycleStart = thisYearAnniv;
        nextAnniv = formatLocalDateKey(today.y + 1, md.m, Math.min(md.d, lastDayOfMonth(today.y + 1, md.m)));
      } else {
        cycleStart = formatLocalDateKey(today.y - 1, md.m, Math.min(md.d, lastDayOfMonth(today.y - 1, md.m)));
        nextAnniv = thisYearAnniv;
      }
      const cycleEnd = addDaysLocal(nextAnniv, -1);
      return {
        periodKey: `anniv-${cycleStart}`,
        startDate: cycleStart,
        endDate: cycleEnd,
        daysRemaining: diffDaysLocal(todayLocal, cycleEnd),
        label: 'Cardmember Yr',
      };
    }

    case 'multi_year': {
      const interval = Math.max(2, Math.round(perk.multiYearInterval || 4));
      const sorted = [...allUsagesForPerk].sort((a, b) => b.date.localeCompare(a.date));
      const latest = sorted[0];
      if (latest) {
        const nextEligible = addYearsLocal(latest.date, interval);
        if (todayLocal < nextEligible) {
          return {
            periodKey: latest.periodKey || `multi-${interval}y-${latest.date.slice(0, 4)}`,
            startDate: latest.date,
            endDate: nextEligible,
            daysRemaining: diffDaysLocal(todayLocal, nextEligible),
            label: `Every ${interval}y`,
          };
        }
      }
      const start = formatLocalDateKey(today.y, 1, 1);
      const end = formatLocalDateKey(today.y, 12, 31);
      return {
        periodKey: `multi-${interval}y-due-${today.y}`,
        startDate: start,
        endDate: end,
        daysRemaining: diffDaysLocal(todayLocal, end),
        label: `Every ${interval}y`,
      };
    }

    case 'one_time': {
      const start = perk.startDate && parseLocalDateKey(perk.startDate) ? perk.startDate : formatLocalDateKey(today.y, 1, 1);
      const end = perk.expiresAt && parseLocalDateKey(perk.expiresAt) ? perk.expiresAt : formatLocalDateKey(today.y, 12, 31);
      return {
        periodKey: 'once',
        startDate: start,
        endDate: end,
        daysRemaining: diffDaysLocal(todayLocal, end),
        label: perk.kind === 'sub_tracker' ? 'SUB' : 'One-Time',
      };
    }

    case 'annual_calendar':
    default: {
      const start = formatLocalDateKey(today.y, 1, 1);
      const end = formatLocalDateKey(today.y, 12, 31);
      return {
        periodKey: String(today.y),
        startDate: start,
        endDate: end,
        daysRemaining: diffDaysLocal(todayLocal, end),
        label: 'Annual',
      };
    }
  }
}

const PAYMENT_DESCRIPTION_RE = /\b(autopay|automatic payment|online payment|payment\s*-\s*thank you|thank you\s*-?\s*payment|payment received|bill payment|epay|ach payment|pymt)\b/i;

function isCreditCardPaymentTx(tx: any): boolean {
  const desc = String(tx?.description || tx?.name || '');
  const cat = String(tx?.category || '').toLowerCase();
  if (cat === 'transfer' || cat === 'transfers' || cat === 'credit card payment') return true;
  return PAYMENT_DESCRIPTION_RE.test(desc);
}

/**
 * Strictly scopes a transaction to a specific tracked reward card so duplicate cards
 * (e.g., Player 1 Amex Platinum + Player 2 Amex Platinum) never cross-contaminate.
 */
export function isTxOnRewardCard(tx: any, card: TrackedRewardCard): boolean {
  const txAccId = tx?.accountId ? String(tx.accountId) : '';
  if (card.linkedAccountId) {
    if (txAccId) {
      return txAccId === String(card.linkedAccountId);
    }
    const txAccName = String(tx?.accountName || '').toLowerCase();
    if (!txAccName) return false;
    if (card.last4 && !txAccName.includes(card.last4)) return false;
    return txAccName.includes(card.nickname.toLowerCase());
  }
  if (card.last4) {
    const txAccName = String(tx?.accountName || '').toLowerCase();
    return txAccName.includes(card.last4);
  }
  return false;
}

export function computeRealizedCpp(pointsSpent: number, cashValueReceived: number): number | null {
  const pts = Number(pointsSpent);
  const val = Number(cashValueReceived);
  if (!Number.isFinite(pts) || pts <= 0 || !Number.isFinite(val) || val < 0) return null;
  return (val * 100) / pts;
}

export function evaluatePerkStatus(
  perk: CardBenefitPerk,
  card: TrackedRewardCard,
  allUsages: PerkUsageRecord[],
  snoozes: CardRewardsState['snoozes'],
  prefs: RewardsReminderPrefs,
  transactions: any[],
  todayLocal: string
): EvaluatedPerk {
  const perkUsages = allUsages.filter((u) => u.perkId === perk.id);
  const window = getPerkPeriodWindow(perk, card, todayLocal, perkUsages);
  const periodUsages =
    perk.cadence === 'multi_year' && window.daysRemaining > 0 && window.startDate <= todayLocal && perkUsages.some((u) => u.date === window.startDate)
      ? perkUsages.filter((u) => u.date === window.startDate)
      : perkUsages.filter((u) => u.periodKey === window.periodKey);

  const manualOrConfirmedSum = periodUsages.reduce((sum, u) => sum + (Number(u.amountUsed) || 0), 0);
  const effectiveLeadDays = getEffectiveLeadDays(perk, prefs);

  let autoSpendAmount = 0;
  let target = perk.isMonetary ? Math.max(0, Number(perk.valueAmount) || 0) : 1;
  let amountUsed = manualOrConfirmedSum;

  if (perk.kind === 'sub_tracker') {
    target = Math.max(1, Number(perk.targetSpendAmount) || Number(perk.valueAmount) || 1);
    if (card.linkedAccountId || card.last4) {
      for (const tx of transactions || []) {
        const txDate = String(tx?.date || '').slice(0, 10);
        if (!txDate || txDate < window.startDate || txDate > window.endDate) continue;
        if (!isTxOnRewardCard(tx, card)) continue;
        if (isCreditCardPaymentTx(tx)) continue;
        const amt = Number(tx?.amount);
        if (!Number.isFinite(amt) || amt >= 0) continue; // only spend outflows
        autoSpendAmount += Math.abs(amt);
      }
    }
    amountUsed = autoSpendAmount + manualOrConfirmedSum;
  }

  const amountRemaining = Math.max(0, target - amountUsed);
  const progressPct = target > 0 ? Math.min(100, (amountUsed / target) * 100) : 0;

  const isCompleted =
    perk.kind === 'sub_tracker'
      ? amountUsed >= target
      : perk.isMonetary && perk.valueAmount > 0
        ? amountUsed >= perk.valueAmount - 0.005
        : manualOrConfirmedSum > 0;

  const snooze = snoozes?.[perk.id];
  const isSnoozed = Boolean(
    !isCompleted &&
    snooze &&
    snooze.periodKey === window.periodKey &&
    todayLocal <= snooze.snoozedUntil
  );

  const isExpired = !isCompleted && perk.cadence === 'one_time' && window.daysRemaining < 0;

  let status: PerkStatus;
  let urgency: PerkUrgency;

  if (isCompleted) {
    status = 'used';
    urgency = 'done';
  } else if (isExpired) {
    status = 'expired';
    urgency = 'done';
  } else if (isSnoozed) {
    status = 'snoozed';
    urgency = 'open';
  } else {
    status = amountUsed > 0.005 ? 'partially_used' : 'unused';
    const criticalThreshold = perk.kind === 'sub_tracker' ? 7 : 3;
    if (window.daysRemaining <= criticalThreshold) {
      urgency = 'critical';
    } else if (window.daysRemaining <= effectiveLeadDays) {
      urgency = 'soon';
    } else {
      urgency = 'open';
    }
  }

  const spendPacePerDayNeeded =
    perk.kind === 'sub_tracker' && !isCompleted && !isExpired && window.daysRemaining >= 0
      ? amountRemaining / Math.max(1, window.daysRemaining)
      : null;

  return {
    perk,
    card,
    window,
    status,
    urgency,
    amountUsed,
    amountRemaining,
    autoSpendAmount,
    spendPacePerDayNeeded,
    progressPct,
    effectiveLeadDays,
    periodUsages,
    isSnoozed,
    snoozedUntil: isSnoozed ? snooze?.snoozedUntil : undefined,
  };
}

export function evaluateAllPerks(
  state: CardRewardsState,
  transactions: any[],
  todayLocal: string = getLocalTodayKey()
): EvaluatedPerk[] {
  const cardById = new Map<string, TrackedRewardCard>();
  for (const c of state.cards) cardById.set(c.id, c);

  const evaluated: EvaluatedPerk[] = [];
  for (const perk of state.perks) {
    const card = cardById.get(perk.cardId);
    if (!card || !card.active || !perk.enabled) continue;
    evaluated.push(evaluatePerkStatus(perk, card, state.usages, state.snoozes, state.reminderPrefs, transactions, todayLocal));
  }

  const urgencyRank: Record<PerkUrgency, number> = {
    critical: 0,
    soon: 1,
    open: 2,
    done: 3,
  };

  evaluated.sort((a, b) => {
    const ur = urgencyRank[a.urgency] - urgencyRank[b.urgency];
    if (ur !== 0) return ur;
    if (a.urgency !== 'done') {
      if (a.window.daysRemaining !== b.window.daysRemaining) {
        return a.window.daysRemaining - b.window.daysRemaining;
      }
      return b.amountRemaining - a.amountRemaining;
    }
    return a.perk.title.localeCompare(b.perk.title);
  });

  return evaluated;
}

/**
 * Scans local synced card transactions for likely statement credits or qualifying
 * spend matching enabled perks. Never auto-mutates usage; emits suggestions for 1-tap Confirm.
 */
export function matchPerkTransactions(
  evaluatedPerks: EvaluatedPerk[],
  transactions: any[],
  usages: PerkUsageRecord[],
  dismissedTxMatchIds: string[]
): PerkTxMatchSuggestion[] {
  if (!Array.isArray(transactions) || transactions.length === 0) return [];
  const usedTxIds = new Set(usages.map((u) => u.transactionId).filter(Boolean) as string[]);
  const dismissedSet = new Set(dismissedTxMatchIds || []);
  const suggestions: PerkTxMatchSuggestion[] = [];

  for (const item of evaluatedPerks) {
    const { perk, card, window } = item;
    if (!card.active || !perk.enabled) continue;
    if (perk.kind === 'sub_tracker') continue;
    if (perk.matchMode === 'manual_only') continue;
    if (item.status === 'used' || item.status === 'expired') continue;
    if (!card.linkedAccountId && !card.last4) continue;
    if (!perk.matchKeywords || perk.matchKeywords.length === 0) continue;

    for (const tx of transactions) {
      const txId = String(tx?.id || '');
      if (!txId || usedTxIds.has(txId)) continue;
      const matchKey = `${perk.id}::${txId}`;
      if (dismissedSet.has(matchKey)) continue;

      const txDate = String(tx?.date || '').slice(0, 10);
      if (!txDate || txDate < window.startDate || txDate > window.endDate) continue;
      if (!isTxOnRewardCard(tx, card)) continue;
      if (isCreditCardPaymentTx(tx)) continue;

      const amt = Number(tx?.amount);
      if (!Number.isFinite(amt) || amt === 0) continue;
      if (perk.matchMode === 'credit' && amt <= 0) continue;
      if (perk.matchMode === 'spend' && amt >= 0) continue;

      const desc = String(tx?.description || tx?.name || '');
      const lower = desc.toLowerCase();
      const matchedKeyword = perk.matchKeywords.find((kw) => {
        const k = kw.trim().toLowerCase();
        return k.length >= 2 && lower.includes(k);
      });
      if (!matchedKeyword) continue;

      const absAmt = Math.abs(amt);
      const suggestedAmount =
        perk.isMonetary && item.amountRemaining > 0
          ? Math.min(absAmt, item.amountRemaining)
          : perk.isMonetary
            ? absAmt
            : 1;

      const isHighConfidence =
        perk.matchMode === 'credit' &&
        (lower.includes('credit') || Math.abs(absAmt - perk.valueAmount) <= 0.05 || matchedKeyword.length >= 5);

      suggestions.push({
        key: matchKey,
        perkId: perk.id,
        cardId: card.id,
        periodKey: window.periodKey,
        transactionId: txId,
        txDate,
        txDescription: desc,
        txAmount: amt,
        suggestedAmount,
        matchedKeyword,
        confidence: isHighConfidence ? 'high' : 'medium',
      });
    }
  }

  suggestions.sort((a, b) => {
    if (a.confidence !== b.confidence) return a.confidence === 'high' ? -1 : 1;
    return b.txDate.localeCompare(a.txDate);
  });

  return suggestions;
}

function getAnnualizedPerkCapacityForYear(perk: CardBenefitPerk, year: number): number {
  if (!perk.enabled || !perk.isMonetary || perk.kind === 'sub_tracker') return 0;
  const val = Math.max(0, Number(perk.valueAmount) || 0);
  if (val <= 0) return 0;
  switch (perk.cadence) {
    case 'monthly':
      return val * 12;
    case 'quarterly':
      return val * 4;
    case 'semiannual':
      return val * 2;
    case 'annual_calendar':
    case 'annual_cardmember':
      return val;
    case 'one_time': {
      const exp = parseLocalDateKey(perk.expiresAt);
      return !exp || exp.y === year ? val : 0;
    }
    case 'multi_year':
    default:
      return 0;
  }
}

export function computeRewardsPortfolioSummary(
  state: CardRewardsState,
  evaluatedPerks: EvaluatedPerk[],
  todayLocal: string = getLocalTodayKey()
): RewardsPortfolioSummary {
  const year = parseLocalDateKey(todayLocal)?.y || new Date().getFullYear();
  const yearPrefix = `${year}-`;

  const cardById = new Map<string, TrackedRewardCard>();
  for (const c of state.cards) cardById.set(c.id, c);

  const perkById = new Map<string, CardBenefitPerk>();
  for (const p of state.perks) perkById.set(p.id, p);

  const activeCards = state.cards.filter((c) => c.active);
  const archivedCards = state.cards.filter((c) => !c.active);

  const cardSummaries: CardRoiSummary[] = [];
  let totalAnnualFees = 0;
  let totalCreditsAvailableYtd = 0;
  let totalCreditsCapturedYtd = 0;
  let totalCreditsRemainingOpen = 0;
  let totalExpiringSoonValue = 0;
  let totalCriticalValue = 0;
  let nextRenewalCard: { card: TrackedRewardCard; daysUntil: number; date: string } | null = null;

  for (const card of activeCards) {
    const cardPerks = state.perks.filter((p) => p.cardId === card.id);
    const enabledPerks = cardPerks.filter((p) => p.enabled);
    const cardEvals = evaluatedPerks.filter((e) => e.card.id === card.id);

    const creditsAvailableYtd = enabledPerks.reduce(
      (sum, p) => sum + getAnnualizedPerkCapacityForYear(p, year),
      0
    );

    const creditsCapturedYtd = state.usages.reduce((sum, u) => {
      if (u.cardId !== card.id) return sum;
      if (!u.date.startsWith(yearPrefix)) return sum;
      const perk = perkById.get(u.perkId);
      if (!perk || !perk.isMonetary || perk.kind === 'sub_tracker') return sum;
      return sum + Math.max(0, Number(u.amountUsed) || 0);
    }, 0);

    // Add earned SUB bonus values completed within the current year
    const earnedSubValue = cardEvals.reduce((sum, e) => {
      if (e.perk.kind === 'sub_tracker' && e.status === 'used' && e.perk.isMonetary) {
        if (!e.window.endDate || e.window.endDate.startsWith(yearPrefix)) {
          return sum + Math.max(0, Number(e.perk.valueAmount) || 0);
        }
      }
      return sum;
    }, 0);

    const totalCapturedForCard = creditsCapturedYtd + earnedSubValue;

    let creditsRemainingOpen = 0;
    let expiringSoonValue = 0;
    let openPerkCount = 0;

    for (const e of cardEvals) {
      if (e.status === 'used' || e.status === 'expired') continue;
      openPerkCount += 1;
      if (e.perk.isMonetary && e.perk.kind !== 'sub_tracker') {
        creditsRemainingOpen += e.amountRemaining;
        if (e.urgency === 'critical' || e.urgency === 'soon') {
          expiringSoonValue += e.amountRemaining;
        }
        if (e.urgency === 'critical') {
          totalCriticalValue += e.amountRemaining;
        }
      }
    }

    const annualFee = Math.max(0, Number(card.annualFee) || 0);
    const effectiveAnnualFee = annualFee - totalCapturedForCard;
    const netCreditsVsFee = totalCapturedForCard - annualFee;
    const coveragePct =
      creditsAvailableYtd > 0
        ? Math.min(100, (creditsCapturedYtd / creditsAvailableYtd) * 100)
        : annualFee > 0
          ? Math.min(100, (totalCapturedForCard / annualFee) * 100)
          : 0;

    const renewal = getNextCardRenewalInfo(card, todayLocal);
    if (renewal.daysUntilRenewal !== null && renewal.nextRenewalDate) {
      if (!nextRenewalCard || renewal.daysUntilRenewal < nextRenewalCard.daysUntil) {
        nextRenewalCard = {
          card,
          daysUntil: renewal.daysUntilRenewal,
          date: renewal.nextRenewalDate,
        };
      }
    }

    totalAnnualFees += annualFee;
    totalCreditsAvailableYtd += creditsAvailableYtd;
    totalCreditsCapturedYtd += totalCapturedForCard;
    totalCreditsRemainingOpen += creditsRemainingOpen;
    totalExpiringSoonValue += expiringSoonValue;

    cardSummaries.push({
      card,
      creditsAvailableYtd,
      creditsCapturedYtd: totalCapturedForCard,
      creditsRemainingOpen,
      expiringSoonValue,
      effectiveAnnualFee,
      netCreditsVsFee,
      coveragePct,
      daysUntilRenewal: renewal.daysUntilRenewal,
      nextRenewalDate: renewal.nextRenewalDate,
      enabledPerkCount: enabledPerks.length,
      openPerkCount,
    });
  }

  // Include archived-card YTD captured credits & redemptions so history isn't lost on cancellation
  for (const archived of archivedCards) {
    const archivedCaptured = state.usages.reduce((sum, u) => {
      if (u.cardId !== archived.id || !u.date.startsWith(yearPrefix)) return sum;
      const perk = perkById.get(u.perkId);
      if (!perk || !perk.isMonetary || perk.kind === 'sub_tracker') return sum;
      return sum + Math.max(0, Number(u.amountUsed) || 0);
    }, 0);
    totalCreditsCapturedYtd += archivedCaptured;
  }

  const totalRedeemedValueYtd = state.redemptions.reduce((sum, r) => {
    if (!r.date.startsWith(yearPrefix)) return sum;
    return sum + Math.max(0, Number(r.cashValueReceived) || 0);
  }, 0);

  let totalRedeemPts = 0;
  let totalRedeemVal = 0;
  for (const r of state.redemptions) {
    if (r.pointsSpent > 0 && r.cashValueReceived >= 0) {
      totalRedeemPts += r.pointsSpent;
      totalRedeemVal += r.cashValueReceived;
    }
  }
  const avgRealizedCpp = totalRedeemPts > 0 ? (totalRedeemVal * 100) / totalRedeemPts : null;

  let totalPointsBalance = 0;
  let totalPointsEstValue = 0;
  for (const pool of state.pointsPools) {
    const bal = Math.max(0, Number(pool.balancePoints) || 0);
    const cpp = Math.max(0, Number(pool.centsPerPoint) || 0);
    totalPointsBalance += bal;
    totalPointsEstValue += (bal * cpp) / 100;
  }

  const effectiveAnnualFees = totalAnnualFees - totalCreditsCapturedYtd;
  const netValueYtd = totalCreditsCapturedYtd + totalRedeemedValueYtd - totalAnnualFees;

  // Sort cards: fee-bearing cards needing coverage first, then by highest annual fee
  cardSummaries.sort((a, b) => {
    if (a.card.annualFee > 0 && b.card.annualFee <= 0) return -1;
    if (b.card.annualFee > 0 && a.card.annualFee <= 0) return 1;
    return b.card.annualFee - a.card.annualFee || b.creditsRemainingOpen - a.creditsRemainingOpen;
  });

  return {
    activeCardCount: activeCards.length,
    archivedCardCount: archivedCards.length,
    totalAnnualFees,
    hasAnyAnnualFeeCard: totalAnnualFees > 0,
    totalCreditsAvailableYtd,
    totalCreditsCapturedYtd,
    totalCreditsRemainingOpen,
    totalExpiringSoonValue,
    totalCriticalValue,
    totalRedeemedValueYtd,
    totalPointsEstValue,
    totalPointsBalance,
    effectiveAnnualFees,
    netValueYtd,
    avgRealizedCpp,
    nextRenewalCard,
    cardSummaries,
  };
}

export function computeRewardsBadgeCounts(
  evaluatedPerks: EvaluatedPerk[],
  summary: RewardsPortfolioSummary,
  matchSuggestions: PerkTxMatchSuggestion[],
  prefs: RewardsReminderPrefs,
  todayLocal: string = getLocalTodayKey()
): RewardsBadgeCounts {
  let criticalCount = 0;
  let expiringSoonCount = 0;
  let unusedCount = 0;
  let partialCount = 0;

  for (const item of evaluatedPerks) {
    if (item.urgency === 'critical') criticalCount += 1;
    else if (item.urgency === 'soon') expiringSoonCount += 1;
    if (item.status === 'unused') unusedCount += 1;
    else if (item.status === 'partially_used') partialCount += 1;
  }

  const renewalSoonCount = summary.cardSummaries.filter(
    (cs) => cs.daysUntilRenewal !== null && cs.daysUntilRenewal <= prefs.renewalLeadDays
  ).length;

  const sidebarBadgeCount = criticalCount + expiringSoonCount;
  const hasCriticalStrip =
    criticalCount > 0 && prefs.dismissedBannerDate !== todayLocal;

  return {
    criticalCount,
    expiringSoonCount,
    unusedCount,
    partialCount,
    renewalSoonCount,
    matchSuggestionCount: matchSuggestions.length,
    sidebarBadgeCount,
    hasCriticalStrip,
  };
}

export interface DetectedCardSuggestion {
  accountId: string;
  accountName: string;
  orgName: string;
  ownerTag: AccountOwnership;
  last4?: string;
  preset: CreditCardPreset;
  confidence: 'matched' | 'generic';
}

/**
 * Discovers synced SimpleFIN / manual credit card accounts not yet linked to
 * a tracked reward card so casual users can onboard in 1 click.
 */
export function detectUnlinkedCreditCardAccounts(
  accounts: any[],
  existingCards: TrackedRewardCard[],
  classifications: AccountClassificationMap = {},
  ownership: AccountOwnershipMap = {}
): DetectedCardSuggestion[] {
  const linkedIds = new Set(existingCards.map((c) => c.linkedAccountId).filter(Boolean) as string[]);
  const customPreset = getCardPresetById('custom')!;
  const out: DetectedCardSuggestion[] = [];

  for (const acc of accounts || []) {
    if (!acc || !acc.id) continue;
    if (linkedIds.has(String(acc.id))) continue;
    if (getAccountCategory(acc, classifications) !== 'credit_card') continue;
    const match = suggestCardPreset(acc.name || '', acc.orgName || '');
    out.push({
      accountId: String(acc.id),
      accountName: String(acc.name || 'Credit Card'),
      orgName: String(acc.orgName || ''),
      ownerTag: getAccountOwnership(acc, ownership),
      last4: extractLast4Digits(acc.name),
      preset: match ? match.preset : customPreset,
      confidence: match ? 'matched' : 'generic',
    });
  }
  return out;
}

/**
 * Quick 1-click helper to add multiple detected credit cards simultaneously while
 * deduplicating shared issuer points pools cleanly.
 */
export function buildCardsFromDetectedSuggestions(
  suggestions: DetectedCardSuggestion[],
  existingPools: CardRewardsState['pointsPools']
): {
  cards: TrackedRewardCard[];
  perks: CardBenefitPerk[];
  newPools: CardRewardsState['pointsPools'];
} {
  const cards: TrackedRewardCard[] = [];
  const perks: CardBenefitPerk[] = [];
  const newPools: CardRewardsState['pointsPools'] = [];
  const poolPool = [...existingPools];

  for (const s of suggestions) {
    const built = buildCardFromPreset({
      preset: s.preset,
      linkedAccountId: s.accountId,
      nickname: s.confidence === 'matched' ? s.preset.name : s.accountName,
      ownerTag: s.ownerTag,
      last4: s.last4,
      existingPools: poolPool,
      reuseMatchingPool: true,
    });
    cards.push(built.card);
    perks.push(...built.perks);
    if (built.newPool) {
      newPools.push(built.newPool);
      poolPool.push(built.newPool);
    }
  }
  return { cards, perks, newPools };
}
