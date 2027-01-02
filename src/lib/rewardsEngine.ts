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
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1970 || y > 2199 || mo < 1 || mo > 12 || d < 1) return null;
  if (d > lastDayOfMonth(y, mo)) return null;
  return { y, m: mo, d };
}

export function parseMonthDay(input?: string | null): { m: number; d: number } | null {
  if (!input || typeof input !== 'string') return null;
  const s = input.trim();
  const full = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (full) {
    const p = parseLocalDateKey(s);
    if (p) return { m: p.m, d: p.d };
    return null;
  }
  const md = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (md) {
    const m = Number(md[1]);
    const d = Number(md[2]);
    // Validate against leap year 2024 so 02-29 remains valid
    if (m >= 1 && m <= 12 && d >= 1 && d <= lastDayOfMonth(2024, m)) return { m, d };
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

interface MultiYearCycle {
  periodKey: string;
  startDate: string;
  endDate: string;
  usages: PerkUsageRecord[];
}

function buildMultiYearCycles(usages: PerkUsageRecord[], interval: number): MultiYearCycle[] {
  const valid = [...usages]
    .filter((u) => Boolean(parseLocalDateKey(u.date)))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
  const cycles: MultiYearCycle[] = [];
  for (const u of valid) {
    const active = cycles[cycles.length - 1];
    if (active && u.date < active.endDate) {
      active.usages.push(u);
    } else {
      cycles.push({
        periodKey: u.periodKey || `multi-${interval}y-${u.date.slice(0, 4)}`,
        startDate: u.date,
        endDate: addYearsLocal(u.date, interval),
        usages: [u],
      });
    }
  }
  return cycles;
}

export function getPerkPeriodWindow(
  perk: CardBenefitPerk,
  card: TrackedRewardCard,
  todayLocal: string,
  allUsagesForPerk: PerkUsageRecord[] = []
): PerkPeriodWindow {
  const today = parseLocalDateKey(todayLocal) || { y: 2027, m: 1, d: 1 };

  switch (perk.cadence) {
    case 'monthly': {
      // Specific day-of-month recurring perks (e.g., Bilt Rent Day on the 1st)
      if (perk.dueDayOfMonth && perk.dueDayOfMonth >= 1 && perk.dueDayOfMonth <= 31) {
        const dueThisMonth = formatLocalDateKey(
          today.y,
          today.m,
          Math.min(perk.dueDayOfMonth, lastDayOfMonth(today.y, today.m))
        );
        let targetDate = dueThisMonth;
        let targetY = today.y;
        let targetM = today.m;
        if (todayLocal > dueThisMonth) {
          targetM = today.m === 12 ? 1 : today.m + 1;
          targetY = today.m === 12 ? today.y + 1 : today.y;
          targetDate = formatLocalDateKey(
            targetY,
            targetM,
            Math.min(perk.dueDayOfMonth, lastDayOfMonth(targetY, targetM))
          );
        }
        return {
          periodKey: `${targetY}-${String(targetM).padStart(2, '0')}-d${perk.dueDayOfMonth}`,
          startDate: targetDate,
          endDate: targetDate,
          daysRemaining: diffDaysLocal(todayLocal, targetDate),
          label: `Monthly (${perk.dueDayOfMonth === 1 ? '1st' : `Day ${perk.dueDayOfMonth}`})`,
        };
      }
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
      const cycles = buildMultiYearCycles(allUsagesForPerk, interval);
      const latestCycle = cycles[cycles.length - 1];
      if (latestCycle && todayLocal < latestCycle.endDate) {
        return {
          periodKey: latestCycle.periodKey,
          startDate: latestCycle.startDate,
          endDate: latestCycle.endDate,
          daysRemaining: diffDaysLocal(todayLocal, latestCycle.endDate),
          label: `Every ${interval}y`,
        };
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
      const rawEnd = perk.expiresAt && parseLocalDateKey(perk.expiresAt) ? perk.expiresAt : formatLocalDateKey(today.y, 12, 31);
      const end = rawEnd < start ? start : rawEnd;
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

/** Derive the exact periodKey for a specific usage date (prevents backdated logs landing in today's period). */
export function derivePeriodKeyForDate(
  perk: CardBenefitPerk,
  card: TrackedRewardCard,
  dateIso: string,
  allUsagesForPerk: PerkUsageRecord[] = []
): string {
  const safeDate = parseLocalDateKey(dateIso) ? dateIso : getLocalTodayKey();
  return getPerkPeriodWindow(perk, card, safeDate, allUsagesForPerk).periodKey;
}

const PAYMENT_DESCRIPTION_RE =
  /\b(autopay|auto[-\s]?pmt|automatic payment|online payment|mobile\s*(?:pmt|payment)|payment\s*[-\s]*thank you|thank you\s*[-\s]*payment|payment received|bill payment|epayment|e[-\s]?pay|ach\s*(?:pmt|payment)|pymt)\b/i;
const ANNUAL_FEE_DESCRIPTION_RE =
  /\b(annual(?:\s+membership)?\s+fee|membership\s+fee(?:\s+annual)?|renewal\s+fee)\b/i;
const REFUND_OR_NOISE_RE = /\b(refund|return|reversal|chargeback|adjustment|dental|way\s+charitable|epayment|ach\s+pmt|autopay)\b/i;
const STATEMENT_CREDIT_OFFSET_RE =
  /\b(statement\s+credit|reward\s+credit|benefit\s+credit|offer\s+credit|credit\s+posted|amex.*credit|chase.*credit|dining\s+credit|resy.*credit|lululemon.*credit|saks.*credit|travel\s+credit|hotel.*credit|airline.*credit|entertainment\s+credit|digital.*credit|walmart.*credit|uber.*credit|lyft.*credit|doordash.*credit|stubhub.*credit|peloton.*credit|oura.*credit|dell.*credit|adobe.*credit|hilton.*credit|equinox.*credit|dunkin.*credit|grubhub.*credit|clear.*credit)\b/i;

function isPendingTx(tx: any): boolean {
  if (tx?.pending === true) return true;
  const st = String(tx?.status || '').toUpperCase();
  return st === 'PENDING';
}

function isCreditCardPaymentTx(tx: any): boolean {
  if (tx?._isInternalTransfer === true) return true;
  const desc = String(tx?.description || tx?.name || '');
  const cat = String(tx?.category || '').toLowerCase();
  if (cat === 'transfer' || cat === 'transfers' || cat === 'credit card payment') return true;
  return PAYMENT_DESCRIPTION_RE.test(desc);
}

function isAnnualFeeTx(tx: any): boolean {
  const desc = String(tx?.description || tx?.name || '');
  return ANNUAL_FEE_DESCRIPTION_RE.test(desc);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesKeywordBoundary(lowerDesc: string, keyword: string): boolean {
  const k = keyword.trim().toLowerCase();
  if (k.length < 2) return false;
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(k)}(?:$|[^a-z0-9])`, 'i');
  return re.test(lowerDesc);
}

/**
 * Strictly scopes a transaction to a specific tracked reward card so duplicate cards
 * (e.g., Player 1 Amex Platinum + Player 2 Amex Platinum) never cross-contaminate.
 */
export function isTxOnRewardCard(tx: any, card: TrackedRewardCard): boolean {
  const txAccId = tx?.accountId ? String(tx.accountId) : '';
  const hasLast4Boundary = (hay: string, l4: string) =>
    new RegExp(`(?:^|\\D)${escapeRegExp(l4)}(?:\\D|$)`).test(hay);

  if (card.linkedAccountId) {
    if (txAccId) {
      return txAccId === String(card.linkedAccountId);
    }
    const txAccName = String(tx?.accountName || '').toLowerCase();
    if (!txAccName) return false;
    if (card.last4 && !hasLast4Boundary(txAccName, card.last4)) return false;
    return txAccName.includes(card.nickname.toLowerCase());
  }
  if (card.last4) {
    const txAccName = String(tx?.accountName || '').toLowerCase();
    return hasLast4Boundary(txAccName, card.last4);
  }
  return false;
}

export function computeRealizedCpp(pointsSpent: number, cashValueReceived: number): number | null {
  const pts = Number(pointsSpent);
  const val = Number(cashValueReceived);
  if (!Number.isFinite(pts) || pts <= 0 || !Number.isFinite(val) || val < 0) return null;
  return (val * 100) / pts;
}

function findSubCompletionDate(
  perk: CardBenefitPerk,
  card: TrackedRewardCard,
  window: PerkPeriodWindow,
  periodUsages: PerkUsageRecord[],
  transactions: any[],
  target: number
): string | null {
  type Event = { date: string; delta: number };
  const events: Event[] = [];
  for (const u of periodUsages) {
    const amt = Number(u.amountUsed) || 0;
    if (amt > 0 && u.date) events.push({ date: u.date, delta: amt });
  }
  if (card.linkedAccountId || card.last4) {
    for (const tx of transactions || []) {
      if (isPendingTx(tx)) continue;
      const txDate = String(tx?.date || '').slice(0, 10);
      if (!txDate || txDate < window.startDate || txDate > window.endDate) continue;
      if (!isTxOnRewardCard(tx, card)) continue;
      if (isCreditCardPaymentTx(tx) || isAnnualFeeTx(tx)) continue;
      const amt = Number(tx?.amount);
      if (!Number.isFinite(amt) || amt === 0) continue;
      const desc = String(tx?.description || tx?.name || '');
      if (amt < 0) {
        events.push({ date: txDate, delta: Math.abs(amt) });
      } else if (!STATEMENT_CREDIT_OFFSET_RE.test(desc)) {
        events.push({ date: txDate, delta: -amt });
      }
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date));
  let running = 0;
  for (const ev of events) {
    running = Math.max(0, running + ev.delta);
    if (running >= target - 0.005) return ev.date;
  }
  return periodUsages.length > 0
    ? [...periodUsages].sort((a, b) => b.date.localeCompare(a.date))[0].date
    : null;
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

  let periodUsages: PerkUsageRecord[];
  if (perk.cadence === 'multi_year') {
    const interval = Math.max(2, Math.round(perk.multiYearInterval || 4));
    const cycles = buildMultiYearCycles(perkUsages, interval);
    const latestCycle = cycles[cycles.length - 1];
    periodUsages =
      latestCycle && todayLocal < latestCycle.endDate
        ? latestCycle.usages
        : perkUsages.filter((u) => u.periodKey === window.periodKey);
  } else {
    periodUsages = perkUsages.filter((u) => u.periodKey === window.periodKey);
  }

  const manualOrConfirmedSum = periodUsages.reduce((sum, u) => sum + (Number(u.amountUsed) || 0), 0);
  const effectiveLeadDays = getEffectiveLeadDays(perk, prefs);

  let autoSpendAmount = 0;
  const isCountBased = Boolean(perk.targetTransactionCount && perk.targetTransactionCount > 0 && perk.kind !== 'sub_tracker');
  let target = isCountBased
    ? Math.max(1, Math.round(perk.targetTransactionCount!))
    : perk.isMonetary
      ? Math.max(0, Number(perk.valueAmount) || 0)
      : 1;
  let amountUsed = manualOrConfirmedSum;

  if (perk.kind === 'sub_tracker') {
    target = Math.max(1, Number(perk.targetSpendAmount) || Number(perk.valueAmount) || 1);
    if (card.linkedAccountId || card.last4) {
      for (const tx of transactions || []) {
        if (isPendingTx(tx)) continue;
        const txDate = String(tx?.date || '').slice(0, 10);
        if (!txDate || txDate < window.startDate || txDate > window.endDate) continue;
        if (!isTxOnRewardCard(tx, card)) continue;
        if (isCreditCardPaymentTx(tx) || isAnnualFeeTx(tx)) continue;
        const amt = Number(tx?.amount);
        if (!Number.isFinite(amt) || amt === 0) continue;
        const desc = String(tx?.description || tx?.name || '');
        if (amt < 0) {
          autoSpendAmount += Math.abs(amt);
        } else if (!STATEMENT_CREDIT_OFFSET_RE.test(desc)) {
          // Merchant refunds offset qualifying spend toward SUB
          autoSpendAmount -= amt;
        }
      }
      autoSpendAmount = Math.max(0, autoSpendAmount);
    }
    amountUsed = autoSpendAmount + manualOrConfirmedSum;
  } else if (isCountBased) {
    if (card.linkedAccountId || card.last4) {
      for (const tx of transactions || []) {
        if (isPendingTx(tx)) continue;
        const txDate = String(tx?.date || '').slice(0, 10);
        if (!txDate || txDate < window.startDate || txDate > window.endDate) continue;
        if (!isTxOnRewardCard(tx, card)) continue;
        if (isCreditCardPaymentTx(tx) || isAnnualFeeTx(tx)) continue;
        const amt = Number(tx?.amount);
        if (!Number.isFinite(amt) || amt >= 0) continue;
        autoSpendAmount += 1;
      }
    }
    amountUsed = autoSpendAmount + manualOrConfirmedSum;
  }

  const amountRemaining = Math.max(0, target - amountUsed);
  const progressPct = target > 0 ? Math.min(100, (amountUsed / target) * 100) : 0;

  const isCompleted =
    perk.kind === 'sub_tracker'
      ? amountUsed >= target - 0.005
      : isCountBased
        ? amountUsed >= target
        : perk.isMonetary && perk.valueAmount > 0
          ? amountUsed >= perk.valueAmount - 0.005
          : manualOrConfirmedSum > 0;

  const snooze =
    snoozes && Object.prototype.hasOwnProperty.call(snoozes, perk.id)
      ? snoozes[perk.id]
      : undefined;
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

    // For unclaimed multi-year credits (e.g. Global Entry), look back 45 days across Jan 1 rollover
    const matchStartDate =
      perk.cadence === 'multi_year' && item.periodUsages.length === 0
        ? addDaysLocal(window.startDate, -45)
        : window.startDate;

    for (const tx of transactions) {
      if (isPendingTx(tx)) continue;
      const txId = String(tx?.id || '');
      if (!txId || usedTxIds.has(txId)) continue;
      const matchKey = `${perk.id}::${txId}`;
      if (dismissedSet.has(matchKey)) continue;

      const txDate = String(tx?.date || '').slice(0, 10);
      if (!txDate || txDate < matchStartDate || txDate > window.endDate) continue;
      if (!isTxOnRewardCard(tx, card)) continue;
      if (isCreditCardPaymentTx(tx) || isAnnualFeeTx(tx)) continue;

      const amt = Number(tx?.amount);
      if (!Number.isFinite(amt) || amt === 0) continue;
      if (perk.matchMode === 'credit' && amt <= 0) continue;
      if (perk.matchMode === 'spend' && amt >= 0) continue;

      const desc = String(tx?.description || tx?.name || '');
      const lower = desc.toLowerCase();

      // Block obvious merchant refunds/reversals/insurance/charitable false positives from credit matching
      if (perk.matchMode === 'credit' && REFUND_OR_NOISE_RE.test(lower)) {
        continue;
      }

      const absAmt = Math.abs(amt);
      if (
        perk.matchMode === 'spend' &&
        perk.targetSpendAmount &&
        perk.targetSpendAmount > 0 &&
        absAmt < perk.targetSpendAmount * 0.5 &&
        !lower.includes('offer')
      ) {
        continue;
      }

      const matchedKeyword = perk.matchKeywords.find((kw) => matchesKeywordBoundary(lower, kw));
      if (!matchedKeyword) continue;

      const suggestedAmount =
        perk.isMonetary && item.amountRemaining > 0
          ? Math.min(absAmt, item.amountRemaining)
          : perk.isMonetary
            ? absAmt
            : 1;

      // Require explicit credit cue or exact value match for 1-click "high" confidence bulk confirm
      const isExactValue = perk.valueAmount > 0 && Math.abs(absAmt - perk.valueAmount) <= 0.05;
      const isHighConfidence =
        perk.matchMode === 'credit' &&
        !REFUND_OR_NOISE_RE.test(lower) &&
        (lower.includes('credit') || isExactValue);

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

function getAnnualizedPerkCapacityForYear(
  perk: CardBenefitPerk,
  year: number,
  multiYearUsedInYearIds: Set<string>
): number {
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
      const start = parseLocalDateKey(perk.startDate);
      if (exp && start && exp.y !== start.y) {
        return exp.y === year ? val : 0;
      }
      return !exp || exp.y === year ? val : 0;
    }
    case 'multi_year':
      // Include multi-year credit capacity in the year it is actually claimed so ROI numerator/denominator align
      return multiYearUsedInYearIds.has(perk.id) ? val : 0;
    default:
      return 0;
  }
}

export function computeRewardsPortfolioSummary(
  state: CardRewardsState,
  evaluatedPerks: EvaluatedPerk[],
  todayLocal: string = getLocalTodayKey(),
  transactions: any[] = []
): RewardsPortfolioSummary {
  const year = parseLocalDateKey(todayLocal)?.y || new Date().getFullYear();
  const yearPrefix = `${year}-`;

  const perkById = new Map<string, CardBenefitPerk>();
  for (const p of state.perks) perkById.set(p.id, p);

  const multiYearUsedInYearIds = new Set<string>();
  for (const u of state.usages) {
    if (u.date && u.date.startsWith(yearPrefix)) {
      const p = perkById.get(u.perkId);
      if (p && p.cadence === 'multi_year') multiYearUsedInYearIds.add(p.id);
    }
  }

  const activeCards = state.cards.filter((c) => c.active);
  const archivedCards = state.cards.filter((c) => !c.active);

  const cardSummaries: CardRoiSummary[] = [];
  let totalAnnualFees = 0;
  let archivedAnnualFeesYtd = 0;
  let totalCreditsAvailableYtd = 0;
  let totalCreditsCapturedYtd = 0;
  let totalSubBonusYtd = 0;
  let totalCreditsRemainingOpen = 0;
  let totalExpiringSoonValue = 0;
  let totalCriticalValue = 0;
  let nextRenewalCard: { card: TrackedRewardCard; daysUntil: number; date: string } | null = null;

  for (const card of activeCards) {
    const cardPerks = state.perks.filter((p) => p.cardId === card.id);
    const enabledPerks = cardPerks.filter((p) => p.enabled);
    const cardEvals = evaluatedPerks.filter((e) => e.card.id === card.id);

    const creditsAvailableYtd = enabledPerks.reduce(
      (sum, p) => sum + getAnnualizedPerkCapacityForYear(p, year, multiYearUsedInYearIds),
      0
    );

    // Exclude muted perks from BOTH numerator and denominator so ROI % stays exact
    const creditsCapturedYtd = state.usages.reduce((sum, u) => {
      if (u.cardId !== card.id) return sum;
      if (!u.date.startsWith(yearPrefix)) return sum;
      const perk = perkById.get(u.perkId);
      if (!perk || !perk.enabled || !perk.isMonetary || perk.kind === 'sub_tracker') return sum;
      return sum + Math.max(0, Number(u.amountUsed) || 0);
    }, 0);

    // Attribute earned SUB bonus value to its actual COMPLETION year, not window.endDate year
    const subBonusValueYtd = cardEvals.reduce((sum, e) => {
      if (e.perk.kind === 'sub_tracker' && e.status === 'used' && e.perk.isMonetary) {
        const target = Math.max(1, Number(e.perk.targetSpendAmount) || Number(e.perk.valueAmount) || 1);
        const completedDate = findSubCompletionDate(e.perk, card, e.window, e.periodUsages, transactions, target);
        if (completedDate && completedDate.startsWith(yearPrefix)) {
          return sum + Math.max(0, Number(e.perk.valueAmount) || 0);
        }
      }
      return sum;
    }, 0);

    const totalCapturedForCard = creditsCapturedYtd + subBonusValueYtd;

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
      } else if (e.perk.kind === 'sub_tracker' && e.perk.isMonetary && e.urgency === 'critical') {
        // Surface at-risk SUB bonus value in the critical expiring alert strip
        totalCriticalValue += Math.max(0, Number(e.perk.valueAmount) || 0);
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
    totalCreditsCapturedYtd += creditsCapturedYtd;
    totalSubBonusYtd += subBonusValueYtd;
    totalCreditsRemainingOpen += creditsRemainingOpen;
    totalExpiringSoonValue += expiringSoonValue;

    cardSummaries.push({
      card,
      creditsAvailableYtd,
      creditsCapturedYtd,
      subBonusValueYtd,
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

  // Include archived-card YTD captured credits, SUB bonuses, AND matching YTD annual fee (no phantom profit on archive!)
  for (const archived of archivedCards) {
    const archivedCaptured = state.usages.reduce((sum, u) => {
      if (u.cardId !== archived.id || !u.date.startsWith(yearPrefix)) return sum;
      const perk = perkById.get(u.perkId);
      if (!perk || !perk.enabled || !perk.isMonetary || perk.kind === 'sub_tracker') return sum;
      return sum + Math.max(0, Number(u.amountUsed) || 0);
    }, 0);

    let archivedSub = 0;
    for (const p of state.perks) {
      if (p.cardId !== archived.id || !p.enabled || !p.isMonetary || p.kind !== 'sub_tracker') continue;
      const ev = evaluatePerkStatus(p, archived, state.usages, state.snoozes, state.reminderPrefs, transactions, todayLocal);
      if (ev.status === 'used') {
        const target = Math.max(1, Number(p.targetSpendAmount) || Number(p.valueAmount) || 1);
        const completedDate = findSubCompletionDate(p, archived, ev.window, ev.periodUsages, transactions, target);
        if (completedDate && completedDate.startsWith(yearPrefix)) {
          archivedSub += Math.max(0, Number(p.valueAmount) || 0);
        }
      }
    }

    if (archivedCaptured > 0 || archivedSub > 0) {
      totalCreditsCapturedYtd += archivedCaptured;
      totalSubBonusYtd += archivedSub;
      const fee = Math.max(0, Number(archived.annualFee) || 0);
      totalAnnualFees += fee;
      archivedAnnualFeesYtd += fee;
    }
  }

  const totalRedeemedValueYtd = state.redemptions.reduce((sum, r) => {
    if (!r.date.startsWith(yearPrefix)) return sum;
    return sum + Math.max(0, Number(r.cashValueReceived) || 0);
  }, 0);

  let totalRedeemPts = 0;
  let totalRedeemVal = 0;
  let ytdRedeemPts = 0;
  let ytdRedeemVal = 0;
  for (const r of state.redemptions) {
    if (r.pointsSpent > 0 && r.cashValueReceived >= 0) {
      totalRedeemPts += r.pointsSpent;
      totalRedeemVal += r.cashValueReceived;
      if (r.date.startsWith(yearPrefix)) {
        ytdRedeemPts += r.pointsSpent;
        ytdRedeemVal += r.cashValueReceived;
      }
    }
  }
  const avgRealizedCpp = totalRedeemPts > 0 ? (totalRedeemVal * 100) / totalRedeemPts : null;
  const avgRealizedCppYtd = ytdRedeemPts > 0 ? (ytdRedeemVal * 100) / ytdRedeemPts : null;

  let totalPointsBalance = 0;
  let totalPointsEstValue = 0;
  for (const pool of state.pointsPools) {
    const bal = Math.max(0, Number(pool.balancePoints) || 0);
    const cpp = Math.max(0, Number(pool.centsPerPoint) || 0);
    totalPointsBalance += bal;
    totalPointsEstValue += (bal * cpp) / 100;
  }

  const effectiveAnnualFees = totalAnnualFees - (totalCreditsCapturedYtd + totalSubBonusYtd);
  const netValueYtd = totalCreditsCapturedYtd + totalSubBonusYtd + totalRedeemedValueYtd - totalAnnualFees;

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
    archivedAnnualFeesYtd,
    hasAnyAnnualFeeCard: totalAnnualFees > 0,
    totalCreditsAvailableYtd,
    totalCreditsCapturedYtd,
    totalSubBonusYtd,
    totalCreditsRemainingOpen,
    totalExpiringSoonValue,
    totalCriticalValue,
    totalRedeemedValueYtd,
    totalPointsEstValue,
    totalPointsBalance,
    effectiveAnnualFees,
    netValueYtd,
    avgRealizedCpp,
    avgRealizedCppYtd,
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
