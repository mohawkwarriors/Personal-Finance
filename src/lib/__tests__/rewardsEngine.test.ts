import { describe, expect, it } from 'vitest';
import {
  buildCardFromPreset,
  CREDIT_CARD_PRESETS,
  getCardPresetById,
  suggestCardPreset,
} from '../cardPresets';
import {
  buildCardsFromDetectedSuggestions,
  computeRealizedCpp,
  computeRewardsBadgeCounts,
  computeRewardsPortfolioSummary,
  detectUnlinkedCreditCardAccounts,
  evaluateAllPerks,
  evaluatePerkStatus,
  getNextCardRenewalInfo,
  getPerkPeriodWindow,
  matchPerkTransactions,
} from '../rewardsEngine';
import {
  DEFAULT_CARD_REWARDS_STATE,
  DEFAULT_REWARDS_REMINDER_PREFS,
  sanitizeCardRewardsState,
} from '../rewardsStorage';
import { generatePerksIcsCalendar } from '../rewardsIcs';
import type { CardBenefitPerk, CardRewardsState, TrackedRewardCard } from '../../types/rewards';

describe('Credit Card Rewards Engine — Period Math & Edge Cases', () => {
  const baseCard: TrackedRewardCard = {
    id: 'cc_1',
    linkedAccountId: 'acc_1',
    nickname: 'Test Platinum',
    issuer: 'Amex',
    last4: '1008',
    ownerTag: 'primary',
    annualFee: 695,
    anniversaryDate: '2024-02-29',
    active: true,
    createdAt: 1,
  };

  it('computes accurate period windows on Dec 31 and handles leap-year Feb 29 anniversary clamping', () => {
    const monthly: CardBenefitPerk = {
      id: 'p_m',
      cardId: 'cc_1',
      kind: 'credit',
      title: 'Uber',
      category: 'rideshare',
      valueAmount: 15,
      isMonetary: true,
      cadence: 'monthly',
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };
    const mWin = getPerkPeriodWindow(monthly, baseCard, '2026-12-31');
    expect(mWin.periodKey).toBe('2026-12');
    expect(mWin.endDate).toBe('2026-12-31');
    expect(mWin.daysRemaining).toBe(0);

    const mNext = getPerkPeriodWindow(monthly, baseCard, '2027-01-01');
    expect(mNext.periodKey).toBe('2027-01');
    expect(mNext.daysRemaining).toBe(30);

    const qWin = getPerkPeriodWindow({ ...monthly, cadence: 'quarterly' }, baseCard, '2026-12-31');
    expect(qWin.periodKey).toBe('2026-Q4');
    expect(qWin.daysRemaining).toBe(0);

    const hWin = getPerkPeriodWindow({ ...monthly, cadence: 'semiannual' }, baseCard, '2026-12-31');
    expect(hWin.periodKey).toBe('2026-H2');
    expect(hWin.daysRemaining).toBe(0);

    const annivCardmember = getPerkPeriodWindow(
      { ...monthly, cadence: 'annual_cardmember' },
      baseCard,
      '2026-02-20'
    );
    // Non-leap year 2026 clamps Feb 29 -> Feb 28
    expect(annivCardmember.startDate).toBe('2025-02-28');
    expect(annivCardmember.endDate).toBe('2026-02-27');
    expect(annivCardmember.daysRemaining).toBe(7);

    const renewal = getNextCardRenewalInfo(baseCard, '2026-02-20');
    expect(renewal.nextRenewalDate).toBe('2026-02-28');
    expect(renewal.daysUntilRenewal).toBe(8);
  });

  it('auto-expires snoozes when perk rolls into next period and keeps multi-year perks quiet after use', () => {
    const perk: CardBenefitPerk = {
      id: 'p_saks',
      cardId: 'cc_1',
      kind: 'credit',
      title: 'Saks',
      category: 'retail',
      valueAmount: 50,
      isMonetary: true,
      cadence: 'semiannual',
      matchMode: 'credit',
      matchKeywords: ['saks'],
      enabled: true,
    };
    const snoozes = { p_saks: { periodKey: '2026-H2', snoozedUntil: '2027-01-05' } };

    const inH2 = evaluatePerkStatus(perk, baseCard, [], snoozes, DEFAULT_REWARDS_REMINDER_PREFS, [], '2026-12-28');
    expect(inH2.status).toBe('snoozed');

    const inH1Next = evaluatePerkStatus(perk, baseCard, [], snoozes, DEFAULT_REWARDS_REMINDER_PREFS, [], '2027-01-01');
    expect(inH1Next.status).toBe('unused');
    expect(inH1Next.isSnoozed).toBe(false);

    const globalEntry: CardBenefitPerk = {
      ...perk,
      id: 'p_ge',
      title: 'Global Entry',
      valueAmount: 120,
      cadence: 'multi_year',
      multiYearInterval: 4,
    };
    const geUsed = evaluatePerkStatus(
      globalEntry,
      baseCard,
      [{ id: 'u1', perkId: 'p_ge', cardId: 'cc_1', periodKey: 'multi-4y-due-2026', amountUsed: 120, date: '2026-05-01', source: 'manual', createdAt: 1 }],
      {},
      DEFAULT_REWARDS_REMINDER_PREFS,
      [],
      '2026-12-31'
    );
    expect(geUsed.status).toBe('used');
    expect(geUsed.window.endDate).toBe('2030-05-01');

    const geDueAgain = evaluatePerkStatus(
      globalEntry,
      baseCard,
      [{ id: 'u1', perkId: 'p_ge', cardId: 'cc_1', periodKey: 'multi-4y-due-2026', amountUsed: 120, date: '2026-05-01', source: 'manual', createdAt: 1 }],
      {},
      DEFAULT_REWARDS_REMINDER_PREFS,
      [],
      '2030-05-02'
    );
    expect(geDueAgain.status).toBe('unused');
  });
});

describe('Multi-Persona Verification: Casual → Moderate → Super Optimizer', () => {
  it('Casual User: 1-click auto-detects synced $0 cashback cards with zero fee renewal noise', () => {
    const accounts = [
      { id: 'acc_apple', name: 'Apple Card ••••1111', orgName: 'Goldman Sachs', type: 'credit', balance: -240 },
      { id: 'acc_chk', name: 'Main Checking', orgName: 'Chase', type: 'checking', balance: 5000 },
    ];
    const detected = detectUnlinkedCreditCardAccounts(accounts, [], {}, { acc_apple: 'partner' });
    expect(detected).toHaveLength(1);
    expect(detected[0].preset.id).toBe('apple_card');
    expect(detected[0].last4).toBe('1111');
    expect(detected[0].ownerTag).toBe('partner');

    const built = buildCardsFromDetectedSuggestions(detected, []);
    const state: CardRewardsState = {
      ...DEFAULT_CARD_REWARDS_STATE,
      cards: built.cards,
      perks: built.perks,
      pointsPools: built.newPools,
    };
    const evals = evaluateAllPerks(state, [], '2026-12-10');
    const summary = computeRewardsPortfolioSummary(state, evals, '2026-12-10');
    const badges = computeRewardsBadgeCounts(evals, summary, [], state.reminderPrefs, '2026-12-10');

    expect(summary.hasAnyAnnualFeeCard).toBe(false);
    expect(summary.nextRenewalCard).toBeNull();
    expect(badges.renewalSoonCount).toBe(0);
    expect(badges.sidebarBadgeCount).toBe(0);
    expect(badges.hasCriticalStrip).toBe(false);
  });

  it('Moderate User: shares issuer points pools, stacks partial credits, matches real credits, ignores card payments', () => {
    const csp = buildCardFromPreset({ preset: getCardPresetById('chase_sapphire_preferred')!, linkedAccountId: 'acc_csp', last4: '1234' });
    const cfu = buildCardFromPreset({
      preset: getCardPresetById('chase_freedom_unlimited')!,
      linkedAccountId: 'acc_cfu',
      last4: '5678',
      existingPools: csp.newPool ? [csp.newPool] : [],
      reuseMatchingPool: true,
    });
    expect(cfu.newPool).toBeNull();
    expect(cfu.card.pointsPoolId).toBe(csp.card.pointsPoolId);

    const gold = buildCardFromPreset({
      preset: getCardPresetById('amex_gold')!,
      linkedAccountId: 'acc_gold',
      last4: '9001',
      existingPools: csp.newPool ? [csp.newPool] : [],
    });

    const state: CardRewardsState = {
      ...DEFAULT_CARD_REWARDS_STATE,
      cards: [csp.card, cfu.card, gold.card],
      perks: [...csp.perks, ...cfu.perks, ...gold.perks],
      pointsPools: [csp.newPool!, gold.newPool!].filter(Boolean),
      usages: [],
    };
    const txs = [
      { id: 'tx_grub', accountId: 'acc_gold', accountName: 'Amex Gold 9001', date: '2026-12-20', amount: 10.0, description: 'AMEX DINING CREDIT GRUBHUB' },
      { id: 'tx_pay', accountId: 'acc_gold', accountName: 'Amex Gold 9001', date: '2026-12-21', amount: 1500.0, description: 'ONLINE PAYMENT - THANK YOU' },
      { id: 'tx_wrong_card', accountId: 'acc_csp', accountName: 'Chase CSP 1234', date: '2026-12-22', amount: 10.0, description: 'GRUBHUB REFUND' },
    ];

    const evals = evaluateAllPerks(state, txs, '2026-12-28');
    const matches = matchPerkTransactions(evals, txs, state.usages, []);
    expect(matches).toHaveLength(1);
    expect(matches[0].transactionId).toBe('tx_grub');
    expect(matches[0].confidence).toBe('high');

    // Partial stacking on semi-annual $50 Resy credit: $20 + $30 => used
    const resy = gold.perks.find((p) => p.title.includes('Resy'))!;
    const partialState: CardRewardsState = {
      ...state,
      usages: [
        { id: 'u1', perkId: resy.id, cardId: gold.card.id, periodKey: '2026-H2', amountUsed: 20, date: '2026-08-10', source: 'manual', createdAt: 1 },
        { id: 'u2', perkId: resy.id, cardId: gold.card.id, periodKey: '2026-H2', amountUsed: 30, date: '2026-11-12', source: 'manual', createdAt: 2 },
      ],
    };
    const resyEval = evaluateAllPerks(partialState, [], '2026-12-28').find((e) => e.perk.id === resy.id)!;
    expect(resyEval.status).toBe('used');
    expect(resyEval.amountRemaining).toBe(0);
  });

  it('Super Optimizer: isolates duplicate multi-owner cards, tracks SUB spend pace, archives cancelled cards without losing YTD ROI, and exports valid .ics', () => {
    const platPreset = getCardPresetById('amex_platinum')!;
    const p1 = buildCardFromPreset({ preset: platPreset, linkedAccountId: 'acc_p1', nickname: 'Alex Platinum', ownerTag: 'primary', last4: '1008', anniversaryDate: '01-15' });
    const p2 = buildCardFromPreset({ preset: platPreset, linkedAccountId: 'acc_p2', nickname: 'Jordan Platinum', ownerTag: 'partner', last4: '2009', anniversaryDate: '06-20', existingPools: [p1.newPool!] });
    // Build a 10-card household portfolio stress test
    const extraCards: TrackedRewardCard[] = [];
    const extraPerks: CardBenefitPerk[] = [];
    const pools = [p1.newPool!];
    for (let i = 0; i < 8; i++) {
      const preset = CREDIT_CARD_PRESETS[i % (CREDIT_CARD_PRESETS.length - 1)];
      const built = buildCardFromPreset({
        preset,
        linkedAccountId: `acc_extra_${i}`,
        nickname: `${preset.name} #${i + 1}`,
        ownerTag: i % 2 === 0 ? 'primary' : 'partner',
        last4: String(3000 + i),
        existingPools: pools,
      });
      extraCards.push(built.card);
      extraPerks.push(...built.perks);
      if (built.newPool) pools.push(built.newPool);
    }

    // Archived card with $200 historical credit captured in 2026
    const archivedCard: TrackedRewardCard = {
      id: 'cc_arch',
      linkedAccountId: null,
      nickname: 'Cancelled Venture X',
      issuer: 'Capital One',
      ownerTag: 'joint',
      annualFee: 395,
      active: false,
      createdAt: 1,
    };
    const archivedPerk: CardBenefitPerk = {
      id: 'p_arch',
      cardId: 'cc_arch',
      kind: 'credit',
      title: 'Travel Credit',
      category: 'travel',
      valueAmount: 300,
      isMonetary: true,
      cadence: 'annual_calendar',
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };

    const subTracker: CardBenefitPerk = {
      id: 'p_sub_p2',
      cardId: p2.card.id,
      kind: 'sub_tracker',
      title: 'P2 Retention 50k MR',
      category: 'bonus',
      valueAmount: 1000,
      targetSpendAmount: 4000,
      isMonetary: true,
      cadence: 'one_time',
      startDate: '2026-12-01',
      expiresAt: '2027-01-10',
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };

    // Transactions: P1 gets Saks credit, P2 spends $1,500 toward SUB (P1 spend must NOT count on P2!)
    const txs = [
      { id: 'tx_p1_saks', accountId: 'acc_p1', date: '2026-12-20', amount: 50, description: 'SAKS FIFTH AVENUE CREDIT' },
      { id: 'tx_p1_spend', accountId: 'acc_p1', date: '2026-12-10', amount: -2500, description: 'AIRFARE P1' },
      { id: 'tx_p2_spend', accountId: 'acc_p2', date: '2026-12-12', amount: -1500, description: 'HOTEL P2' },
      { id: 'tx_p2_pay', accountId: 'acc_p2', date: '2026-12-15', amount: -500, description: 'AUTOPAY PAYMENT THANK YOU' },
    ];

    // Disable Equinox/Walmart+ on P1 to test mute exclusion
    const mutedP1Perks = p1.perks.map((pk) =>
      pk.title.includes('Walmart+') ? { ...pk, enabled: false } : pk
    );

    const state: CardRewardsState = {
      ...DEFAULT_CARD_REWARDS_STATE,
      cards: [p1.card, p2.card, ...extraCards, archivedCard],
      perks: [...mutedP1Perks, ...p2.perks, ...extraPerks, archivedPerk, subTracker],
      usages: [
        { id: 'u_arch', perkId: 'p_arch', cardId: 'cc_arch', periodKey: '2026', amountUsed: 200, date: '2026-03-10', source: 'manual', createdAt: 1 },
      ],
      pointsPools: pools,
      redemptions: [
        { id: 'r1', poolId: p1.newPool!.id, date: '2026-10-01', pointsSpent: 55000, cashValueReceived: 1210, partner: 'Hyatt', createdAt: 1 },
      ],
    };

    const evals = evaluateAllPerks(state, txs, '2026-12-31');
    const matches = matchPerkTransactions(evals, txs, state.usages, []);

    // Saks match MUST only appear on P1, never P2!
    const saksMatches = matches.filter((m) => m.transactionId === 'tx_p1_saks');
    expect(saksMatches).toHaveLength(1);
    expect(saksMatches[0].cardId).toBe(p1.card.id);

    // Muted Walmart+ on P1 must not appear in evals
    expect(evals.some((e) => e.card.id === p1.card.id && e.perk.title.includes('Walmart+'))).toBe(false);
    // Archived card must not nag in evals
    expect(evals.some((e) => e.card.id === 'cc_arch')).toBe(false);

    // SUB on P2 counts ONLY P2's $1,500 non-payment spend (not P1's $2,500, not autopay $500)
    const subEval = evals.find((e) => e.perk.id === 'p_sub_p2')!;
    expect(subEval.autoSpendAmount).toBe(1500);
    expect(subEval.amountRemaining).toBe(2500);
    expect(subEval.spendPacePerDayNeeded).toBeCloseTo(250, 4); // 2500 / 10 days left (Dec 31 -> Jan 10)

    const summary = computeRewardsPortfolioSummary(state, evals, '2026-12-31');
    expect(summary.activeCardCount).toBe(10);
    expect(summary.archivedCardCount).toBe(1);
    expect(summary.totalCreditsCapturedYtd).toBe(200); // preserved archived card credit
    expect(summary.avgRealizedCpp).toBeCloseTo(2.2, 5);
    expect(computeRealizedCpp(55000, 1210)).toBeCloseTo(2.2, 5);

    const ics = generatePerksIcsCalendar(evals, summary, '2026-12-31');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('Alex Platinum Annual Fee Renewal');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('sanitizes malformed payloads safely and matches preset names fuzzily', () => {
    const clean = sanitizeCardRewardsState({
      cards: [{ id: 'c1', nickname: 'Test', annualFee: -50, last4: 'xx9988', ownerTag: 'invalid' }],
      perks: [{ id: 'p1', cardId: 'c1', title: 'Bad', valueAmount: 'NaN', cadence: 'bogus', matchKeywords: ['a', '  UBER  ', 'uber'] }],
      reminderPrefs: { leadDaysMonthly: 999 },
    });
    expect(clean.cards[0].annualFee).toBe(0);
    expect(clean.cards[0].last4).toBe('9988');
    expect(clean.cards[0].ownerTag).toBe('primary');
    expect(clean.perks[0].matchKeywords).toEqual(['uber']);
    expect(clean.reminderPrefs.leadDaysMonthly).toBe(30);

    expect(suggestCardPreset('Chase Sapphire Reserve Visa', 'Chase')?.preset.id).toBe('chase_sapphire_reserve');
    expect(suggestCardPreset('Bilt Rewards Mastercard')?.preset.id).toBe('bilt_mastercard');
    expect(suggestCardPreset('Random Credit Union Card')).toBeNull();
  });
});
