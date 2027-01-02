import { buildCardFromPreset, getCardPresetById } from './cardPresets';
import { addDaysLocal, getLocalTodayKey, getPerkPeriodWindow, parseLocalDateKey, parseMonthDay } from './rewardsEngine';
import type {
  CardBenefitPerk,
  CardRewardsState,
  PerkCadence,
  PerkCategory,
  PerkKind,
  PerkMatchMode,
  PerkSnoozeRecord,
  PerkUsageRecord,
  RewardPointsCurrency,
  RewardPointsPool,
  RewardRedemptionRecord,
  RewardsReminderPrefs,
  TrackedRewardCard,
} from '../types/rewards';
import type { AccountOwnership } from './accountClassification';

export const CARD_REWARDS_STORAGE_KEY = 'personal_finance_card_rewards_v1';
export const CARD_REWARDS_UPDATED_EVENT = 'card-rewards-updated';
export const CARD_REWARDS_SAVE_ERROR_EVENT = 'card-rewards-save-error';

/** Aligned caps keeping worst-case serialized payload safely below Express 5MB limit even with multi-byte UTF-8 */
export const CARD_REWARDS_LIMITS = {
  cards: 60,
  perks: 400,
  usages: 2000,
  snoozes: 400,
  dismissedTxMatchIds: 1000,
  pointsPools: 40,
  redemptions: 1000,
} as const;

export const DEFAULT_REWARDS_REMINDER_PREFS: RewardsReminderPrefs = {
  leadDaysMonthly: 7,
  leadDaysQuarterly: 14,
  leadDaysSemiannual: 14,
  leadDaysAnnual: 30,
  leadDaysOneTime: 14,
  renewalLeadDays: 30,
  dismissedBannerDate: null,
};

export const DEFAULT_CARD_REWARDS_STATE: CardRewardsState = {
  version: 1,
  cards: [],
  perks: [],
  usages: [],
  snoozes: {},
  dismissedTxMatchIds: [],
  pointsPools: [],
  redemptions: [],
  reminderPrefs: { ...DEFAULT_REWARDS_REMINDER_PREFS },
  updatedAt: 0,
};

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const VALID_CADENCES = new Set<PerkCadence>([
  'monthly', 'quarterly', 'semiannual', 'annual_calendar', 'annual_cardmember', 'multi_year', 'one_time',
]);
const VALID_MATCH_MODES = new Set<PerkMatchMode>(['credit', 'spend', 'manual_only']);
const VALID_KINDS = new Set<PerkKind>(['credit', 'benefit', 'sub_tracker', 'offer']);
const VALID_CATEGORIES = new Set<PerkCategory>([
  'travel', 'dining', 'entertainment', 'retail', 'rideshare', 'wellness', 'fee_credit', 'certificate', 'offer', 'bonus', 'other',
]);
const VALID_CURRENCIES = new Set<RewardPointsCurrency>([
  'amex_mr', 'chase_ur', 'capital_one', 'citi_typ', 'bilt', 'cash_back', 'airline', 'hotel', 'custom',
]);

function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function safeString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen) || fallback;
}

function sanitizeOwnerTag(val: unknown): AccountOwnership {
  if (val === 'primary' || val === 'partner' || val === 'joint') return val;
  return 'primary';
}

function sanitizeIsoDate(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const s = val.trim().slice(0, 10);
  return parseLocalDateKey(s) ? s : undefined;
}

/** Validates real calendar dates and normalizes `M/D` → `MM-DD` (rejects `13-45` / `abc`). */
export function normalizeAnniversaryDate(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const s = val.trim().slice(0, 10);
  if (!s) return undefined;
  const full = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (full) {
    return parseLocalDateKey(s) ? s : undefined;
  }
  const md = parseMonthDay(s);
  if (!md) return undefined;
  return `${String(md.m).padStart(2, '0')}-${String(md.d).padStart(2, '0')}`;
}

function sanitizeKeywords(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().toLowerCase().slice(0, 64);
    if (clean.length >= 2 && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.slice(0, 30);
}

const MAX_SAFE_TS = () => Date.now() + 366 * 86_400_000;

export function sanitizeCardRewardsState(raw: unknown): CardRewardsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ...DEFAULT_CARD_REWARDS_STATE,
      reminderPrefs: { ...DEFAULT_REWARDS_REMINDER_PREFS },
    };
  }
  const src = raw as Record<string, any>;
  const maxTs = MAX_SAFE_TS();

  const cards: TrackedRewardCard[] = [];
  const seenCardIds = new Set<string>();
  if (Array.isArray(src.cards)) {
    for (let i = 0; i < Math.min(src.cards.length, CARD_REWARDS_LIMITS.cards); i++) {
      const c = src.cards[i];
      if (!c || typeof c !== 'object' || Array.isArray(c)) continue;
      const id = safeString(c.id, 80, `cc_${i}`);
      if (!id || seenCardIds.has(id)) continue;
      seenCardIds.add(id);
      const last4Raw = typeof c.last4 === 'string' ? c.last4.replace(/\D/g, '').slice(-4) : undefined;
      cards.push({
        id,
        linkedAccountId: typeof c.linkedAccountId === 'string' && c.linkedAccountId.trim() ? c.linkedAccountId.trim().slice(0, 120) : null,
        presetId: typeof c.presetId === 'string' && c.presetId.trim() ? c.presetId.trim().slice(0, 60) : undefined,
        nickname: safeString(c.nickname, 80, 'Credit Card'),
        issuer: safeString(c.issuer, 80, 'Issuer'),
        last4: last4Raw && last4Raw.length === 4 ? last4Raw : undefined,
        ownerTag: sanitizeOwnerTag(c.ownerTag),
        annualFee: clampFinite(c.annualFee, 0, 25_000, 0),
        anniversaryDate: normalizeAnniversaryDate(c.anniversaryDate),
        pointsPoolId: typeof c.pointsPoolId === 'string' && c.pointsPoolId.trim() ? c.pointsPoolId.trim().slice(0, 80) : null,
        colorToken: typeof c.colorToken === 'string' && c.colorToken.trim() ? c.colorToken.trim().slice(0, 24) : undefined,
        active: c.active !== false,
        notes: typeof c.notes === 'string' && c.notes.trim() ? c.notes.trim().slice(0, 240) : undefined,
        createdAt: clampFinite(c.createdAt, 0, maxTs, Date.now()),
      });
    }
  }

  const perks: CardBenefitPerk[] = [];
  const seenPerkIds = new Set<string>();
  if (Array.isArray(src.perks)) {
    for (let i = 0; i < Math.min(src.perks.length, CARD_REWARDS_LIMITS.perks); i++) {
      const p = src.perks[i];
      if (!p || typeof p !== 'object' || Array.isArray(p)) continue;
      const id = safeString(p.id, 80, `perk_${i}`);
      const cardId = safeString(p.cardId, 80);
      if (!id || !cardId || seenPerkIds.has(id)) continue;
      seenPerkIds.add(id);
      const kind: PerkKind = VALID_KINDS.has(p.kind) ? p.kind : 'credit';
      const cadence: PerkCadence = VALID_CADENCES.has(p.cadence) ? p.cadence : 'annual_calendar';
      const matchMode: PerkMatchMode = VALID_MATCH_MODES.has(p.matchMode) ? p.matchMode : 'manual_only';
      const category: PerkCategory = VALID_CATEGORIES.has(p.category) ? p.category : 'other';
      const rawStart = sanitizeIsoDate(p.startDate);
      const rawExp = sanitizeIsoDate(p.expiresAt);
      perks.push({
        id,
        cardId,
        kind,
        title: safeString(p.title, 100, 'Card Perk'),
        category,
        valueAmount: clampFinite(p.valueAmount, 0, 100_000, 0),
        targetSpendAmount:
          p.targetSpendAmount !== undefined && p.targetSpendAmount !== null && p.targetSpendAmount !== ''
            ? clampFinite(p.targetSpendAmount, 1, 1_000_000, 1000)
            : undefined,
        isMonetary: p.isMonetary !== false,
        cadence,
        multiYearInterval: cadence === 'multi_year' ? Math.round(clampFinite(p.multiYearInterval, 2, 10, 4)) : undefined,
        startDate: rawStart,
        expiresAt: rawStart && rawExp && rawExp < rawStart ? rawStart : rawExp,
        matchMode,
        matchKeywords: sanitizeKeywords(p.matchKeywords),
        reminderLeadDays:
          p.reminderLeadDays !== undefined && p.reminderLeadDays !== null && p.reminderLeadDays !== ''
            ? Math.round(clampFinite(p.reminderLeadDays, 0, 120, 14))
            : null,
        dueDayOfMonth:
          p.dueDayOfMonth !== undefined && p.dueDayOfMonth !== null && p.dueDayOfMonth !== ''
            ? Math.round(clampFinite(p.dueDayOfMonth, 1, 31, 1))
            : undefined,
        targetTransactionCount:
          p.targetTransactionCount !== undefined && p.targetTransactionCount !== null && p.targetTransactionCount !== ''
            ? Math.round(clampFinite(p.targetTransactionCount, 1, 100, 5))
            : undefined,
        enabled: p.enabled !== false,
        notes: typeof p.notes === 'string' && p.notes.trim() ? p.notes.trim().slice(0, 240) : undefined,
      });
    }
  }

  const usages: PerkUsageRecord[] = [];
  const seenUsageIds = new Set<string>();
  if (Array.isArray(src.usages)) {
    for (let i = 0; i < Math.min(src.usages.length, CARD_REWARDS_LIMITS.usages); i++) {
      const u = src.usages[i];
      if (!u || typeof u !== 'object' || Array.isArray(u)) continue;
      const id = safeString(u.id, 80, `usage_${i}`);
      const perkId = safeString(u.perkId, 80);
      const cardId = safeString(u.cardId, 80);
      const date = sanitizeIsoDate(u.date);
      if (!id || !perkId || !cardId || !date || seenUsageIds.has(id)) continue;
      seenUsageIds.add(id);
      usages.push({
        id,
        perkId,
        cardId,
        periodKey: safeString(u.periodKey, 40, date.slice(0, 7)),
        amountUsed: clampFinite(u.amountUsed, 0, 1_000_000, 0),
        date,
        source: u.source === 'tx_match' ? 'tx_match' : 'manual',
        transactionId: typeof u.transactionId === 'string' && u.transactionId.trim() ? u.transactionId.trim().slice(0, 160) : null,
        note: typeof u.note === 'string' && u.note.trim() ? u.note.trim().slice(0, 200) : undefined,
        createdAt: clampFinite(u.createdAt, 0, maxTs, Date.now()),
      });
    }
  }

  const snoozes: Record<string, PerkSnoozeRecord> = {};
  if (src.snoozes && typeof src.snoozes === 'object' && !Array.isArray(src.snoozes)) {
    let count = 0;
    for (const [rawKey, val] of Object.entries(src.snoozes)) {
      if (count >= CARD_REWARDS_LIMITS.snoozes) break;
      const key = rawKey.trim().slice(0, 80);
      if (!key || DANGEROUS_KEYS.has(key)) continue;
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      const snoozedUntil = sanitizeIsoDate((val as any).snoozedUntil);
      const periodKey = safeString((val as any).periodKey, 40);
      if (snoozedUntil && periodKey) {
        snoozes[key] = { periodKey, snoozedUntil };
        count += 1;
      }
    }
  }

  const dismissedTxMatchIds = Array.isArray(src.dismissedTxMatchIds)
    ? Array.from(
        new Set(
          src.dismissedTxMatchIds
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .map((v) => v.trim().slice(0, 220))
        )
      ).slice(0, CARD_REWARDS_LIMITS.dismissedTxMatchIds)
    : [];

  const pointsPools: RewardPointsPool[] = [];
  const seenPoolIds = new Set<string>();
  if (Array.isArray(src.pointsPools)) {
    for (let i = 0; i < Math.min(src.pointsPools.length, CARD_REWARDS_LIMITS.pointsPools); i++) {
      const p = src.pointsPools[i];
      if (!p || typeof p !== 'object' || Array.isArray(p)) continue;
      const id = safeString(p.id, 80, `pool_${i}`);
      if (!id || seenPoolIds.has(id)) continue;
      seenPoolIds.add(id);
      const currency: RewardPointsCurrency = VALID_CURRENCIES.has(p.currency) ? p.currency : 'custom';
      pointsPools.push({
        id,
        name: safeString(p.name, 60, 'Rewards Pool'),
        currency,
        balancePoints: clampFinite(p.balancePoints, 0, 100_000_000, 0),
        centsPerPoint: clampFinite(p.centsPerPoint, 0, 25, 1.0),
        ownerTag: p.ownerTag ? sanitizeOwnerTag(p.ownerTag) : undefined,
        updatedAt: clampFinite(p.updatedAt, 0, maxTs, Date.now()),
      });
    }
  }

  const redemptions: RewardRedemptionRecord[] = [];
  const seenRedemptionIds = new Set<string>();
  if (Array.isArray(src.redemptions)) {
    for (let i = 0; i < Math.min(src.redemptions.length, CARD_REWARDS_LIMITS.redemptions); i++) {
      const r = src.redemptions[i];
      if (!r || typeof r !== 'object' || Array.isArray(r)) continue;
      const id = safeString(r.id, 80, `red_${i}`);
      const poolId = safeString(r.poolId, 80);
      const date = sanitizeIsoDate(r.date);
      if (!id || !poolId || !date || seenRedemptionIds.has(id)) continue;
      seenRedemptionIds.add(id);
      redemptions.push({
        id,
        poolId,
        poolNameSnapshot: typeof r.poolNameSnapshot === 'string' && r.poolNameSnapshot.trim() ? r.poolNameSnapshot.trim().slice(0, 60) : undefined,
        date,
        pointsSpent: clampFinite(r.pointsSpent, 1, 100_000_000, 1),
        cashValueReceived: clampFinite(r.cashValueReceived, 0, 1_000_000, 0),
        deductedFromPool: typeof r.deductedFromPool === 'boolean' ? r.deductedFromPool : undefined,
        partner: typeof r.partner === 'string' && r.partner.trim() ? r.partner.trim().slice(0, 80) : undefined,
        note: typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 200) : undefined,
        createdAt: clampFinite(r.createdAt, 0, maxTs, Date.now()),
      });
    }
  }

  const rawPrefs = src.reminderPrefs && typeof src.reminderPrefs === 'object' ? src.reminderPrefs : {};
  const reminderPrefs: RewardsReminderPrefs = {
    leadDaysMonthly: Math.round(clampFinite(rawPrefs.leadDaysMonthly, 1, 30, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysMonthly)),
    leadDaysQuarterly: Math.round(clampFinite(rawPrefs.leadDaysQuarterly, 1, 60, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysQuarterly)),
    leadDaysSemiannual: Math.round(clampFinite(rawPrefs.leadDaysSemiannual, 1, 90, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysSemiannual)),
    leadDaysAnnual: Math.round(clampFinite(rawPrefs.leadDaysAnnual, 1, 120, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysAnnual)),
    leadDaysOneTime: Math.round(clampFinite(rawPrefs.leadDaysOneTime, 1, 90, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysOneTime)),
    renewalLeadDays: Math.round(clampFinite(rawPrefs.renewalLeadDays, 1, 90, DEFAULT_REWARDS_REMINDER_PREFS.renewalLeadDays)),
    dismissedBannerDate: sanitizeIsoDate(rawPrefs.dismissedBannerDate) || null,
  };

  return {
    version: 1,
    cards,
    perks,
    usages,
    snoozes,
    dismissedTxMatchIds,
    pointsPools,
    redemptions,
    reminderPrefs,
    updatedAt: clampFinite(src.updatedAt, 0, maxTs, 0),
  };
}

export function loadCardRewardsState(): CardRewardsState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return sanitizeCardRewardsState(null);
  }
  try {
    const raw = localStorage.getItem(CARD_REWARDS_STORAGE_KEY);
    if (!raw) return sanitizeCardRewardsState(null);
    return sanitizeCardRewardsState(JSON.parse(raw));
  } catch {
    try {
      localStorage.removeItem(CARD_REWARDS_STORAGE_KEY);
    } catch {}
    return sanitizeCardRewardsState(null);
  }
}

function emitSaveError(reason: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CARD_REWARDS_SAVE_ERROR_EVENT, { detail: { reason } }));
}

export function saveCardRewardsState(state: CardRewardsState): CardRewardsState {
  const stamped: CardRewardsState = {
    ...sanitizeCardRewardsState(state),
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    const serialized = JSON.stringify(stamped);
    try {
      localStorage.setItem(CARD_REWARDS_STORAGE_KEY, serialized);
      window.dispatchEvent(new Event(CARD_REWARDS_UPDATED_EVENT));
    } catch (e) {
      console.warn('Failed to save card rewards state', e);
      emitSaveError('Browser storage full — changes may not persist offline');
    }
    const body = JSON.stringify({ cardRewards: stamped });
    const useKeepAlive = body.length < 60_000;
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: useKeepAlive,
      body,
    })
      .then((res) => {
        if (!res.ok) {
          emitSaveError(
            res.status === 413
              ? 'Rewards data exceeded server size limit — saved locally only'
              : `Server save failed (HTTP ${res.status}) — saved locally only`
          );
        }
      })
      .catch(() => {
        emitSaveError('Offline or server unreachable — saved locally only');
      });
  }
  return stamped;
}

/**
 * Timestamp-safe server sync matching goalsStorage.ts:
 * never clobbers newer local edits during boot hydration.
 */
export function syncCardRewardsFromServer(
  serverState: unknown
): { state: CardRewardsState; shouldPushLocal: boolean } {
  const localState = loadCardRewardsState();
  if (!serverState || typeof serverState !== 'object') {
    return { state: localState, shouldPushLocal: localState.updatedAt > 0 };
  }
  const sanitizedServer = sanitizeCardRewardsState(serverState);
  if (localState.updatedAt > 0 && localState.updatedAt >= sanitizedServer.updatedAt) {
    return {
      state: localState,
      shouldPushLocal: localState.updatedAt > sanitizedServer.updatedAt,
    };
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(CARD_REWARDS_STORAGE_KEY, JSON.stringify(sanitizedServer));
      window.dispatchEvent(new Event(CARD_REWARDS_UPDATED_EVENT));
    } catch (e) {
      console.warn('Failed to sync card rewards from server', e);
    }
  }
  return { state: sanitizedServer, shouldPushLocal: false };
}

/**
 * Opt-in sample dataset (invoked ONLY when the user explicitly clicks "Load Sample Cards")
 * showcasing multi-owner household cards, shared points pools, credits, SUB tracker, and a redemption.
 */
export function createSampleCardRewardsState(todayLocal: string = getLocalTodayKey()): CardRewardsState {
  const platPreset = getCardPresetById('amex_platinum')!;
  const goldPreset = getCardPresetById('amex_gold')!;
  const csrPreset = getCardPresetById('chase_sapphire_reserve')!;
  const cfuPreset = getCardPresetById('chase_freedom_unlimited')!;

  const pools: RewardPointsPool[] = [];
  const plat = buildCardFromPreset({
    preset: platPreset,
    nickname: 'Amex Platinum',
    ownerTag: 'primary',
    last4: '1008',
    anniversaryDate: '06-15',
    existingPools: pools,
  });
  if (plat.newPool) {
    plat.newPool.balancePoints = 86500;
    pools.push(plat.newPool);
  }

  const gold = buildCardFromPreset({
    preset: goldPreset,
    nickname: 'Amex Gold',
    ownerTag: 'joint',
    last4: '2004',
    anniversaryDate: addDaysLocal(todayLocal, 42).slice(5),
    existingPools: pools,
  });
  if (gold.newPool) pools.push(gold.newPool);

  const csr = buildCardFromPreset({
    preset: csrPreset,
    nickname: 'Chase Sapphire Reserve',
    ownerTag: 'primary',
    last4: '4421',
    anniversaryDate: '04-28',
    existingPools: pools,
  });
  if (csr.newPool) {
    csr.newPool.balancePoints = 62000;
    pools.push(csr.newPool);
  }

  const cfu = buildCardFromPreset({
    preset: cfuPreset,
    nickname: 'Freedom Unlimited',
    ownerTag: 'partner',
    last4: '9110',
    existingPools: pools,
  });
  if (cfu.newPool) pools.push(cfu.newPool);

  const year = todayLocal.slice(0, 4);
  const ym = todayLocal.slice(0, 7);
  const monthNum = Number(todayLocal.slice(5, 7));
  const halfKey = `${year}-${monthNum <= 6 ? 'H1' : 'H2'}`;

  const usages: PerkUsageRecord[] = [];
  const addUsage = (cardId: string, perkTitle: string, perksList: CardBenefitPerk[], amountUsed: number, periodKey: string) => {
    const p = perksList.find((x) => x.title.toLowerCase().includes(perkTitle.toLowerCase()));
    if (!p) return;
    usages.push({
      id: `sample_u_${usages.length}`,
      perkId: p.id,
      cardId,
      periodKey,
      amountUsed,
      date: todayLocal,
      source: 'manual',
      createdAt: Date.now(),
    });
  };

  addUsage(plat.card.id, 'Uber Cash', plat.perks, 15, ym);
  addUsage(plat.card.id, 'Walmart+', plat.perks, 12.95, ym);
  addUsage(plat.card.id, 'CLEAR', plat.perks, 219, year);
  addUsage(plat.card.id, 'Hotel', plat.perks, 300, halfKey);
  addUsage(plat.card.id, 'Airline Incidental', plat.perks, 60, year);
  addUsage(plat.card.id, 'Global Entry', plat.perks, 120, `multi-4y-${year}`);
  addUsage(gold.card.id, 'Uber Cash', gold.perks, 10, ym);
  addUsage(gold.card.id, 'Resy', gold.perks, 50, halfKey);

  // Derive the exact active annual_cardmember periodKey so Jan 1–Apr 27 matches cleanly
  const csrTravelPerk = csr.perks.find((x) => x.title.toLowerCase().includes('annual travel credit'));
  if (csrTravelPerk) {
    const csrWin = getPerkPeriodWindow(csrTravelPerk, csr.card, todayLocal);
    addUsage(csr.card.id, 'Annual Travel Credit', csr.perks, 55, csrWin.periodKey);
  }

  const subPerk: CardBenefitPerk = {
    id: `sample_sub_${Date.now().toString(36)}`,
    cardId: csr.card.id,
    kind: 'sub_tracker',
    title: 'Upgrade Bonus Offer (60k UR)',
    category: 'bonus',
    valueAmount: 1020,
    targetSpendAmount: 4000,
    isMonetary: true,
    cadence: 'one_time',
    startDate: addDaysLocal(todayLocal, -60),
    expiresAt: addDaysLocal(todayLocal, 24),
    matchMode: 'manual_only',
    matchKeywords: [],
    reminderLeadDays: 30,
    enabled: true,
    notes: 'Spend $4,000 in 90 days to earn 60,000 bonus points',
  };
  usages.push({
    id: 'sample_u_sub',
    perkId: subPerk.id,
    cardId: csr.card.id,
    periodKey: 'once',
    amountUsed: 2800,
    date: todayLocal,
    source: 'manual',
    note: 'Tracked spend before linking',
    createdAt: Date.now(),
  });

  const redemptions: RewardRedemptionRecord[] = csr.card.pointsPoolId
    ? [
        {
          id: 'sample_red_1',
          poolId: csr.card.pointsPoolId,
          date: addDaysLocal(todayLocal, -20),
          pointsSpent: 55000,
          cashValueReceived: 1210,
          partner: 'World of Hyatt',
          note: '4 nights stay',
          createdAt: Date.now(),
        },
      ]
    : [];

  return {
    version: 1,
    cards: [plat.card, gold.card, csr.card, cfu.card],
    perks: [...plat.perks, ...gold.perks, ...csr.perks, ...cfu.perks, subPerk],
    usages,
    snoozes: {},
    dismissedTxMatchIds: [],
    pointsPools: pools,
    redemptions,
    reminderPrefs: { ...DEFAULT_REWARDS_REMINDER_PREFS },
    updatedAt: Date.now(),
  };
}
