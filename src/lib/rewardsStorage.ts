import { buildCardFromPreset, getCardPresetById } from './cardPresets';
import { addDaysLocal, getLocalTodayKey } from './rewardsEngine';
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

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MMDD_RE = /^\d{1,2}[-/]\d{1,2}$/;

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

function sanitizeOwnerTag(val: unknown): AccountOwnership {
  if (val === 'primary' || val === 'partner' || val === 'joint') return val;
  return 'primary';
}

function sanitizeIsoDate(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const s = val.trim().slice(0, 10);
  return ISO_DATE_RE.test(s) ? s : undefined;
}

function sanitizeAnniversary(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const s = val.trim().slice(0, 10);
  if (ISO_DATE_RE.test(s) || MMDD_RE.test(s)) return s;
  return undefined;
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

export function sanitizeCardRewardsState(raw: unknown): CardRewardsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ...DEFAULT_CARD_REWARDS_STATE,
      reminderPrefs: { ...DEFAULT_REWARDS_REMINDER_PREFS },
    };
  }
  const src = raw as Record<string, any>;

  const cards: TrackedRewardCard[] = [];
  const seenCardIds = new Set<string>();
  if (Array.isArray(src.cards)) {
    for (let i = 0; i < Math.min(src.cards.length, 100); i++) {
      const c = src.cards[i];
      if (!c || typeof c !== 'object') continue;
      const id = String(c.id || `cc_${i}`).trim().slice(0, 80);
      if (!id || seenCardIds.has(id)) continue;
      seenCardIds.add(id);
      const last4Raw = typeof c.last4 === 'string' ? c.last4.replace(/\D/g, '').slice(-4) : undefined;
      cards.push({
        id,
        linkedAccountId: typeof c.linkedAccountId === 'string' && c.linkedAccountId.trim() ? c.linkedAccountId.trim().slice(0, 120) : null,
        presetId: typeof c.presetId === 'string' && c.presetId.trim() ? c.presetId.trim().slice(0, 60) : undefined,
        nickname: String(c.nickname || 'Credit Card').trim().slice(0, 80) || 'Credit Card',
        issuer: String(c.issuer || 'Issuer').trim().slice(0, 80) || 'Issuer',
        last4: last4Raw && last4Raw.length === 4 ? last4Raw : undefined,
        ownerTag: sanitizeOwnerTag(c.ownerTag),
        annualFee: clampFinite(c.annualFee, 0, 25_000, 0),
        anniversaryDate: sanitizeAnniversary(c.anniversaryDate),
        pointsPoolId: typeof c.pointsPoolId === 'string' && c.pointsPoolId.trim() ? c.pointsPoolId.trim().slice(0, 80) : null,
        colorToken: typeof c.colorToken === 'string' && c.colorToken.trim() ? c.colorToken.trim().slice(0, 24) : undefined,
        active: c.active !== false,
        notes: typeof c.notes === 'string' && c.notes.trim() ? c.notes.trim().slice(0, 300) : undefined,
        createdAt: clampFinite(c.createdAt, 0, 9_999_999_999_999, Date.now()),
      });
    }
  }

  const perks: CardBenefitPerk[] = [];
  const seenPerkIds = new Set<string>();
  if (Array.isArray(src.perks)) {
    for (let i = 0; i < Math.min(src.perks.length, 600); i++) {
      const p = src.perks[i];
      if (!p || typeof p !== 'object') continue;
      const id = String(p.id || `perk_${i}`).trim().slice(0, 80);
      const cardId = String(p.cardId || '').trim().slice(0, 80);
      if (!id || !cardId || seenPerkIds.has(id)) continue;
      seenPerkIds.add(id);
      const kind: PerkKind = VALID_KINDS.has(p.kind) ? p.kind : 'credit';
      const cadence: PerkCadence = VALID_CADENCES.has(p.cadence) ? p.cadence : 'annual_calendar';
      const matchMode: PerkMatchMode = VALID_MATCH_MODES.has(p.matchMode) ? p.matchMode : 'manual_only';
      const category: PerkCategory = VALID_CATEGORIES.has(p.category) ? p.category : 'other';
      perks.push({
        id,
        cardId,
        kind,
        title: String(p.title || 'Card Perk').trim().slice(0, 100) || 'Card Perk',
        category,
        valueAmount: clampFinite(p.valueAmount, 0, 100_000, 0),
        targetSpendAmount:
          p.targetSpendAmount !== undefined && p.targetSpendAmount !== null && p.targetSpendAmount !== ''
            ? clampFinite(p.targetSpendAmount, 1, 1_000_000, 1000)
            : undefined,
        isMonetary: p.isMonetary !== false,
        cadence,
        multiYearInterval: cadence === 'multi_year' ? clampFinite(p.multiYearInterval, 2, 10, 4) : undefined,
        startDate: sanitizeIsoDate(p.startDate),
        expiresAt: sanitizeIsoDate(p.expiresAt),
        matchMode,
        matchKeywords: sanitizeKeywords(p.matchKeywords),
        reminderLeadDays:
          p.reminderLeadDays !== undefined && p.reminderLeadDays !== null && p.reminderLeadDays !== ''
            ? clampFinite(p.reminderLeadDays, 0, 120, 14)
            : null,
        enabled: p.enabled !== false,
        notes: typeof p.notes === 'string' && p.notes.trim() ? p.notes.trim().slice(0, 300) : undefined,
      });
    }
  }

  const usages: PerkUsageRecord[] = [];
  const seenUsageIds = new Set<string>();
  if (Array.isArray(src.usages)) {
    for (let i = 0; i < Math.min(src.usages.length, 4000); i++) {
      const u = src.usages[i];
      if (!u || typeof u !== 'object') continue;
      const id = String(u.id || `usage_${i}`).trim().slice(0, 80);
      const perkId = String(u.perkId || '').trim().slice(0, 80);
      const cardId = String(u.cardId || '').trim().slice(0, 80);
      const date = sanitizeIsoDate(u.date);
      if (!id || !perkId || !cardId || !date || seenUsageIds.has(id)) continue;
      seenUsageIds.add(id);
      usages.push({
        id,
        perkId,
        cardId,
        periodKey: String(u.periodKey || date.slice(0, 7)).trim().slice(0, 40),
        amountUsed: clampFinite(u.amountUsed, 0, 1_000_000, 0),
        date,
        source: u.source === 'tx_match' ? 'tx_match' : 'manual',
        transactionId: typeof u.transactionId === 'string' && u.transactionId.trim() ? u.transactionId.trim().slice(0, 200) : null,
        note: typeof u.note === 'string' && u.note.trim() ? u.note.trim().slice(0, 240) : undefined,
        createdAt: clampFinite(u.createdAt, 0, 9_999_999_999_999, Date.now()),
      });
    }
  }

  const snoozes: Record<string, PerkSnoozeRecord> = {};
  if (src.snoozes && typeof src.snoozes === 'object' && !Array.isArray(src.snoozes)) {
    for (const [perkId, val] of Object.entries(src.snoozes)) {
      if (!val || typeof val !== 'object') continue;
      const snoozedUntil = sanitizeIsoDate((val as any).snoozedUntil);
      const periodKey = typeof (val as any).periodKey === 'string' ? (val as any).periodKey.trim().slice(0, 40) : '';
      if (perkId && snoozedUntil && periodKey) {
        snoozes[perkId.slice(0, 80)] = { periodKey, snoozedUntil };
      }
    }
  }

  const dismissedTxMatchIds = Array.isArray(src.dismissedTxMatchIds)
    ? Array.from(
        new Set(
          src.dismissedTxMatchIds
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .map((v) => v.trim().slice(0, 260))
        )
      ).slice(0, 2000)
    : [];

  const pointsPools: RewardPointsPool[] = [];
  const seenPoolIds = new Set<string>();
  if (Array.isArray(src.pointsPools)) {
    for (let i = 0; i < Math.min(src.pointsPools.length, 60); i++) {
      const p = src.pointsPools[i];
      if (!p || typeof p !== 'object') continue;
      const id = String(p.id || `pool_${i}`).trim().slice(0, 80);
      if (!id || seenPoolIds.has(id)) continue;
      seenPoolIds.add(id);
      const currency: RewardPointsCurrency = VALID_CURRENCIES.has(p.currency) ? p.currency : 'custom';
      pointsPools.push({
        id,
        name: String(p.name || 'Rewards Pool').trim().slice(0, 60) || 'Rewards Pool',
        currency,
        balancePoints: clampFinite(p.balancePoints, 0, 100_000_000, 0),
        centsPerPoint: clampFinite(p.centsPerPoint, 0, 25, 1.0),
        ownerTag: p.ownerTag ? sanitizeOwnerTag(p.ownerTag) : undefined,
        updatedAt: clampFinite(p.updatedAt, 0, 9_999_999_999_999, Date.now()),
      });
    }
  }

  const redemptions: RewardRedemptionRecord[] = [];
  const seenRedemptionIds = new Set<string>();
  if (Array.isArray(src.redemptions)) {
    for (let i = 0; i < Math.min(src.redemptions.length, 2000); i++) {
      const r = src.redemptions[i];
      if (!r || typeof r !== 'object') continue;
      const id = String(r.id || `red_${i}`).trim().slice(0, 80);
      const poolId = String(r.poolId || '').trim().slice(0, 80);
      const date = sanitizeIsoDate(r.date);
      if (!id || !poolId || !date || seenRedemptionIds.has(id)) continue;
      seenRedemptionIds.add(id);
      redemptions.push({
        id,
        poolId,
        date,
        pointsSpent: clampFinite(r.pointsSpent, 1, 100_000_000, 1),
        cashValueReceived: clampFinite(r.cashValueReceived, 0, 1_000_000, 0),
        partner: typeof r.partner === 'string' && r.partner.trim() ? r.partner.trim().slice(0, 80) : undefined,
        note: typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 240) : undefined,
        createdAt: clampFinite(r.createdAt, 0, 9_999_999_999_999, Date.now()),
      });
    }
  }

  const rawPrefs = src.reminderPrefs && typeof src.reminderPrefs === 'object' ? src.reminderPrefs : {};
  const reminderPrefs: RewardsReminderPrefs = {
    leadDaysMonthly: clampFinite(rawPrefs.leadDaysMonthly, 1, 30, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysMonthly),
    leadDaysQuarterly: clampFinite(rawPrefs.leadDaysQuarterly, 1, 60, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysQuarterly),
    leadDaysSemiannual: clampFinite(rawPrefs.leadDaysSemiannual, 1, 90, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysSemiannual),
    leadDaysAnnual: clampFinite(rawPrefs.leadDaysAnnual, 1, 120, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysAnnual),
    leadDaysOneTime: clampFinite(rawPrefs.leadDaysOneTime, 1, 90, DEFAULT_REWARDS_REMINDER_PREFS.leadDaysOneTime),
    renewalLeadDays: clampFinite(rawPrefs.renewalLeadDays, 1, 90, DEFAULT_REWARDS_REMINDER_PREFS.renewalLeadDays),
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
    updatedAt: clampFinite(src.updatedAt, 0, 9_999_999_999_999, 0),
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

export function saveCardRewardsState(state: CardRewardsState): CardRewardsState {
  const stamped: CardRewardsState = {
    ...sanitizeCardRewardsState(state),
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(CARD_REWARDS_STORAGE_KEY, JSON.stringify(stamped));
      window.dispatchEvent(new Event(CARD_REWARDS_UPDATED_EVENT));
    } catch (e) {
      console.warn('Failed to save card rewards state', e);
    }
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardRewards: stamped }),
    }).catch(() => {});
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
  addUsage(plat.card.id, 'CLEAR Plus', plat.perks, 199, year);
  addUsage(plat.card.id, 'Fine Hotels', plat.perks, 200, year);
  addUsage(plat.card.id, 'Airline Incidental', plat.perks, 60, year);
  addUsage(plat.card.id, 'Global Entry', plat.perks, 120, `multi-4y-${year}`);
  addUsage(gold.card.id, 'Uber Cash', gold.perks, 10, ym);
  addUsage(gold.card.id, 'Resy', gold.perks, 50, halfKey);
  addUsage(csr.card.id, 'Annual Travel Credit', csr.perks, 55, `anniv-${year}-04-28`);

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
