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

    // Transactions: P1 gets Resy credit, P2 spends $1,500 toward SUB (P1 spend must NOT count on P2!)
    const txs = [
      { id: 'tx_p1_resy', accountId: 'acc_p1', date: '2026-12-20', amount: 100, description: 'RESY DINING CREDIT' },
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

    // Resy match MUST only appear on P1, never P2!
    const resyMatches = matches.filter((m) => m.transactionId === 'tx_p1_resy');
    expect(resyMatches).toHaveLength(1);
    expect(resyMatches[0].cardId).toBe(p1.card.id);

    // Muted Walmart+ on P1 must not appear in evals
    expect(evals.some((e) => e.card.id === p1.card.id && e.perk.title.includes('Walmart+'))).toBe(false);
    // Archived card must not nag in evals
    expect(evals.some((e) => e.card.id === 'cc_arch')).toBe(false);

    // SUB on P2 counts ONLY P2's $1,500 non-payment spend (not P1's $2,500, not autopay $500)
    const subEval = evals.find((e) => e.perk.id === 'p_sub_p2')!;
    expect(subEval.autoSpendAmount).toBe(1500);
    expect(subEval.amountRemaining).toBe(2500);
    expect(subEval.spendPacePerDayNeeded).toBeCloseTo(250, 4); // 2500 / 10 days left (Dec 31 -> Jan 10)

    const summary = computeRewardsPortfolioSummary(state, evals, '2026-12-31', txs);
    expect(summary.activeCardCount).toBe(10);
    expect(summary.archivedCardCount).toBe(1);
    expect(summary.totalCreditsCapturedYtd).toBe(200); // preserved archived card credit
    expect(summary.archivedAnnualFeesYtd).toBe(395); // archived card fee included with its YTD credit
    expect(summary.avgRealizedCpp).toBeCloseTo(2.2, 5);
    expect(summary.avgRealizedCppYtd).toBeCloseTo(2.2, 5);
    expect(computeRealizedCpp(55000, 1210)).toBeCloseTo(2.2, 5);

    const ics = generatePerksIcsCalendar(evals, summary, '2026-12-31', state.reminderPrefs);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('Alex Platinum');
    expect(ics).toContain('Annual Fee Renewal');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('sanitizes malformed payloads safely and matches preset names fuzzily', () => {
    const clean = sanitizeCardRewardsState({
      cards: [{ id: 'c1', nickname: 'Test', annualFee: -50, last4: 'xx9988', ownerTag: 'invalid', anniversaryDate: '13-45' }],
      perks: [
        {
          id: 'p1',
          cardId: 'c1',
          title: 'Bad',
          valueAmount: 'NaN',
          cadence: 'one_time',
          startDate: '2026-06-10',
          expiresAt: '2026-06-01',
          matchKeywords: ['a', '  UBER  ', 'uber'],
        },
      ],
      snoozes: JSON.parse('{"__proto__":{"polluted":true},"p1":{"periodKey":"2026-12","snoozedUntil":"2026-12-31"}}'),
      reminderPrefs: { leadDaysMonthly: 999 },
      updatedAt: Date.now() + 9999 * 86_400_000,
    });
    expect(clean.cards[0].annualFee).toBe(0);
    expect(clean.cards[0].last4).toBe('9988');
    expect(clean.cards[0].ownerTag).toBe('primary');
    expect(clean.cards[0].anniversaryDate).toBeUndefined();
    expect(clean.perks[0].matchKeywords).toEqual(['uber']);
    expect(clean.perks[0].expiresAt).toBe('2026-06-10');
    expect(Object.prototype.hasOwnProperty.call(clean.snoozes, '__proto__')).toBe(false);
    expect(clean.reminderPrefs.leadDaysMonthly).toBe(30);
    expect(clean.updatedAt).toBeLessThanOrEqual(Date.now() + 367 * 86_400_000);

    expect(suggestCardPreset('Chase Sapphire Reserve Visa', 'Chase')?.preset.id).toBe('chase_sapphire_reserve');
    expect(suggestCardPreset('Chase Freedom Flex Mastercard', 'Chase')?.preset.id).toBe('chase_freedom_flex');
    expect(suggestCardPreset('Chase Freedom Unlimited Visa', 'Chase')?.preset.id).toBe('chase_freedom_unlimited');
    expect(suggestCardPreset('Bilt Rewards Mastercard')?.preset.id).toBe('bilt_mastercard');
    expect(suggestCardPreset('Random Credit Union Card')).toBeNull();
  });
});

describe('Audit Regression Suite — Waves A, C & D', () => {
  it('filters pending, refunds, epayments, internal transfers, annual fees, and last4 substring collisions', () => {
    const card: TrackedRewardCard = {
      id: 'cc_plat',
      linkedAccountId: null,
      nickname: 'Platinum',
      issuer: 'Amex',
      last4: '1008',
      ownerTag: 'primary',
      annualFee: 895,
      active: true,
      createdAt: 1,
    };
    const resy: CardBenefitPerk = {
      id: 'p_resy',
      cardId: 'cc_plat',
      kind: 'credit',
      title: 'Resy Credit',
      category: 'dining',
      valueAmount: 100,
      isMonetary: true,
      cadence: 'quarterly',
      matchMode: 'credit',
      matchKeywords: ['resy'],
      enabled: true,
    };
    const sub: CardBenefitPerk = {
      id: 'p_sub',
      cardId: 'cc_plat',
      kind: 'sub_tracker',
      title: '100k SUB',
      category: 'bonus',
      valueAmount: 1800,
      targetSpendAmount: 4000,
      isMonetary: true,
      cadence: 'one_time',
      startDate: '2026-11-01',
      expiresAt: '2027-02-01',
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };

    const txs = [
      { id: 't1', accountName: 'Amex 1008', date: '2026-12-10', amount: 100, description: 'PENDING RESY CREDIT', pending: true },
      { id: 't2', accountName: 'Amex 1008', date: '2026-12-10', amount: 100, description: 'RESY MERCHANDISE REFUND' },
      { id: 't3', accountName: 'Amex 1008', date: '2026-12-10', amount: 100, description: 'EPAYMENT RESY' },
      { id: 't4', accountName: 'Amex 1008', date: '2026-12-10', amount: -500, description: 'TRANSFER TO CHECKING', _isInternalTransfer: true },
      { id: 't5', accountName: 'Amex 1008', date: '2026-12-10', amount: -895, description: 'MEMBERSHIP FEE ANNUAL' },
      { id: 't6', accountName: 'Amex 10089', date: '2026-12-10', amount: 100, description: 'RESY CREDIT' },
      { id: 't7', accountName: 'Amex 1008', date: '2026-12-12', amount: -2000, description: 'GROCERY PURCHASE' },
      { id: 't8', accountName: 'Amex 1008', date: '2026-12-15', amount: 200, description: 'GROCERY REFUND' },
      { id: 't9', accountName: 'Amex 1008', date: '2026-12-18', amount: 100, description: 'RESY CREDIT POSTED' },
      { id: 't10', accountName: 'Amex 1008', date: '2026-12-19', amount: 50, description: 'AMEX RESY STATEMENT CREDIT' },
    ];

    const state: CardRewardsState = {
      ...DEFAULT_CARD_REWARDS_STATE,
      cards: [card],
      perks: [resy, sub],
    };
    const evals = evaluateAllPerks(state, txs, '2026-12-20');
    const subEval = evals.find((e) => e.perk.id === 'p_sub')!;
    // $2000 spend - $200 grocery refund - $100 Resy merchandise refund = $1700
    // (excludes annual fee $895, transfer $500, pending, epayment, last4 10089, and posted statement credits)
    expect(subEval.autoSpendAmount).toBe(1700);

    const matches = matchPerkTransactions(evals, txs, [], []);
    // Sorted newest date first (t10 = Dec 19, t9 = Dec 18)
    expect(matches.map((m) => m.transactionId)).toEqual(['t10', 't9']);
    expect(matches[0].confidence).toBe('high');
  });

  it('tracks Bilt Rent Day dueDayOfMonth=1 & 5-tx counter and groups multi_year partials', () => {
    const biltPreset = getCardPresetById('bilt_mastercard')!;
    const bilt = buildCardFromPreset({ preset: biltPreset, linkedAccountId: 'acc_bilt', last4: '4321' });
    const txPerk = bilt.perks.find((p) => p.targetTransactionCount === 5)!;
    const rentDayPerk = bilt.perks.find((p) => p.dueDayOfMonth === 1)!;
    expect(rentDayPerk).toBeDefined();

    const win = getPerkPeriodWindow(rentDayPerk, bilt.card, '2026-12-05');
    expect(win.daysRemaining).toBe(27); // due Jan 1, 2027 (next Rent Day)

    const biltState: CardRewardsState = { ...DEFAULT_CARD_REWARDS_STATE, cards: [bilt.card], perks: [txPerk] };
    const txs = [
      { id: 'b1', accountId: 'acc_bilt', date: '2026-12-02', amount: -5, description: 'Coffee' },
      { id: 'b2', accountId: 'acc_bilt', date: '2026-12-03', amount: -8, description: 'Bakery' },
      { id: 'b3', accountId: 'acc_bilt', date: '2026-12-04', amount: -10, description: 'Pending Pizza', pending: true },
      { id: 'b4', accountId: 'acc_bilt', date: '2026-12-04', amount: -50, description: 'ACH PMT THANK YOU' },
    ];
    const evals = evaluateAllPerks(biltState, txs, '2026-12-05');
    expect(evals[0].amountUsed).toBe(2);
    expect(evals[0].status).toBe('partially_used');

    const ge: CardBenefitPerk = {
      id: 'p_ge_multi',
      cardId: bilt.card.id,
      kind: 'credit',
      title: 'Global Entry',
      category: 'travel',
      valueAmount: 120,
      isMonetary: true,
      cadence: 'multi_year',
      multiYearInterval: 4,
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };
    const geEval = evaluatePerkStatus(
      ge,
      bilt.card,
      [
        { id: 'u1', perkId: 'p_ge_multi', cardId: bilt.card.id, periodKey: 'multi-4y-due-2026', amountUsed: 60, date: '2026-03-01', source: 'manual', createdAt: 1 },
        { id: 'u2', perkId: 'p_ge_multi', cardId: bilt.card.id, periodKey: 'multi-4y-due-2026', amountUsed: 60, date: '2026-09-01', source: 'manual', createdAt: 2 },
      ],
      {},
      DEFAULT_REWARDS_REMINDER_PREFS,
      [],
      '2026-12-05'
    );
    expect(geEval.amountUsed).toBe(120);
    expect(geEval.status).toBe('used');
  });

  it('excludes muted perks from ROI denominator, attributes SUB bonus to completion year, and separates YTD CPP', () => {
    const card: TrackedRewardCard = {
      id: 'c_roi',
      linkedAccountId: 'acc_roi',
      nickname: 'Sapphire Reserve',
      issuer: 'Chase',
      ownerTag: 'primary',
      annualFee: 795,
      active: true,
      createdAt: 1,
    };
    const muted: CardBenefitPerk = {
      id: 'p_muted',
      cardId: 'c_roi',
      kind: 'credit',
      title: 'Muted Credit',
      category: 'travel',
      valueAmount: 300,
      isMonetary: true,
      cadence: 'annual_calendar',
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: false,
    };
    const sub2025: CardBenefitPerk = {
      id: 'p_sub_old',
      cardId: 'c_roi',
      kind: 'sub_tracker',
      title: '2025 SUB',
      category: 'bonus',
      valueAmount: 1000,
      targetSpendAmount: 4000,
      isMonetary: true,
      cadence: 'one_time',
      startDate: '2025-01-01',
      expiresAt: '2025-04-01',
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };
    const sub2026: CardBenefitPerk = {
      id: 'p_sub_now',
      cardId: 'c_roi',
      kind: 'sub_tracker',
      title: '2026 SUB',
      category: 'bonus',
      valueAmount: 900,
      targetSpendAmount: 3000,
      isMonetary: true,
      cadence: 'one_time',
      startDate: '2026-01-01',
      expiresAt: '2026-06-01',
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };
    const pool = { id: 'pool_ur', name: 'Chase UR', currency: 'chase_ur' as const, balancePoints: 10000, centsPerPoint: 2, updatedAt: 1 };
    const state: CardRewardsState = {
      ...DEFAULT_CARD_REWARDS_STATE,
      cards: [card],
      perks: [muted, sub2025, sub2026],
      usages: [
        { id: 'um', perkId: 'p_muted', cardId: 'c_roi', periodKey: '2026', amountUsed: 300, date: '2026-02-01', source: 'manual', createdAt: 1 },
      ],
      pointsPools: [pool],
      redemptions: [
        { id: 'r_old', poolId: 'pool_ur', date: '2025-05-01', pointsSpent: 10000, cashValueReceived: 100, createdAt: 1 },
        { id: 'r_now', poolId: 'pool_ur', date: '2026-05-01', pointsSpent: 10000, cashValueReceived: 250, createdAt: 2 },
      ],
    };
    const txs = [
      { id: 's1', accountId: 'acc_roi', date: '2025-02-01', amount: -4500, description: 'Big 2025' },
      { id: 's2', accountId: 'acc_roi', date: '2026-03-01', amount: -3200, description: 'Big 2026' },
    ];
    const evals = evaluateAllPerks(state, txs, '2026-12-10');
    const summary = computeRewardsPortfolioSummary(state, evals, '2026-12-10', txs);

    // Muted perk ($300) excluded from numerator, SUB kept cleanly in totalSubBonusYtd (no double count!)
    expect(summary.totalCreditsCapturedYtd).toBe(0);
    // Only 2026 SUB ($900) counted in 2026 YTD (not 2025's $1000)
    expect(summary.totalSubBonusYtd).toBe(900);
    expect(summary.netValueYtd).toBe(355); // 0 + 900 + 250 - 795
    // All-time CPP = (100+250)/200 = 1.75; YTD CPP = 250/100 = 2.50
    expect(summary.avgRealizedCpp).toBeCloseTo(1.75, 5);
    expect(summary.avgRealizedCppYtd).toBeCloseTo(2.5, 5);
  });

  it('keeps 2027 card presets accurate and isolates Apple Card Daily Cash from generic pools', () => {
    const plat = getCardPresetById('amex_platinum')!;
    expect(plat.annualFee).toBe(895);
    expect(plat.perks.some((p) => /saks/i.test(p.title))).toBe(false);
    expect(plat.perks.some((p) => /resy/i.test(p.title))).toBe(true);
    expect(plat.perks.some((p) => /lululemon/i.test(p.title))).toBe(true);

    const csr = getCardPresetById('chase_sapphire_reserve')!;
    expect(csr.annualFee).toBe(795);

    const citiCustom = getCardPresetById('citi_custom_cash')!;
    expect(citiCustom.perks[0].isMonetary).toBe(false);
    expect(citiCustom.perks[0].valueAmount).toBe(0);

    const apple = buildCardFromPreset({ preset: getCardPresetById('apple_card')!, linkedAccountId: 'a1' });
    const otherCash = buildCardFromPreset({
      preset: getCardPresetById('chase_amazon_prime')!,
      linkedAccountId: 'a2',
      existingPools: apple.newPool ? [apple.newPool] : [],
      reuseMatchingPool: true,
    });
    expect(otherCash.newPool).not.toBeNull();
    expect(otherCash.card.pointsPoolId).not.toBe(apple.card.pointsPoolId);
  });

  it('folds RFC-5545 UTF-8 .ics lines at <= 75 octets without splitting codepoints and honors renewalLeadDays + 0 trigger', () => {
    const c1: TrackedRewardCard = {
      id: 'dup1',
      linkedAccountId: null,
      nickname: 'Platinum',
      issuer: 'Amex',
      last4: '1008',
      ownerTag: 'primary',
      annualFee: 895,
      anniversaryDate: '01-20',
      active: true,
      createdAt: 1,
    };
    const c2: TrackedRewardCard = { ...c1, id: 'dup2', last4: '2009', ownerTag: 'partner' };
    const zeroFeeCard: TrackedRewardCard = {
      id: 'zf1',
      linkedAccountId: null,
      nickname: 'Savor',
      issuer: 'Capital One',
      last4: '4444',
      ownerTag: 'primary',
      annualFee: 0,
      active: true,
      createdAt: 2,
    };
    const p1: CardBenefitPerk = {
      id: 'pf1',
      cardId: 'dup1',
      kind: 'credit',
      title: 'Café & Résumé Perks — ✨ Very Long Multilingual Description For Folding Verification ✨',
      category: 'dining',
      valueAmount: 50,
      isMonetary: true,
      cadence: 'monthly',
      reminderLeadDays: 0,
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };
    const passiveBenefit: CardBenefitPerk = {
      id: 'pb1',
      cardId: 'zf1',
      kind: 'benefit',
      title: 'No Foreign Transaction Fees',
      category: 'travel',
      valueAmount: 0,
      isMonetary: false,
      cadence: 'annual_calendar',
      matchMode: 'manual_only',
      matchKeywords: [],
      enabled: true,
    };
    const state: CardRewardsState = {
      ...DEFAULT_CARD_REWARDS_STATE,
      cards: [c1, c2, zeroFeeCard],
      perks: [p1, passiveBenefit],
      reminderPrefs: { ...DEFAULT_REWARDS_REMINDER_PREFS, renewalLeadDays: 45 },
    };
    const evals = evaluateAllPerks(state, [], '2026-12-30');
    const summary = computeRewardsPortfolioSummary(state, evals, '2026-12-30');
    const ics = generatePerksIcsCalendar(evals, summary, '2026-12-30', state.reminderPrefs);

    for (const line of ics.split('\r\n')) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
      expect(line.includes('\uFFFD')).toBe(false);
    }
    expect(ics).toContain('TRIGGER:PT0S');
    expect(ics).toContain('TRIGGER:-P45D');
    expect(ics).toContain('1008');
    expect(ics).toContain('2009');
    expect(ics).not.toContain('No Foreign Transaction Fees');
  });
});

