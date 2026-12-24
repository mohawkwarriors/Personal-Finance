import assert from 'node:assert/strict';
import {
  countNetworkDays,
  addDaysIso,
  computeZakatCalculation,
  computeZakatHistorySummary,
  createLockedSnapshot,
  deriveAccountCapitalGain,
  inferDefaultZakatRule,
  suggestNextHijriZakatDate,
  formatHijriDate,
  formatLunarDayLabel,
  getHijriDateParts,
  resolveUpcomingLunarOccurrences,
} from '../src/lib/zakatEngine';
import {
  createDefaultZakatStore,
  createHistoricalZakatYear,
  createNewZakatYear,
  getActiveYearRecord,
  migrateV1ToV2,
  sanitizeZakatSettings,
  type ZakatExtraFloat,
} from '../src/lib/zakatStorage';

function approxEqual(actual: number, expected: number, eps = 0.01, label = '') {
  const diff = Math.abs(actual - expected);
  assert.ok(
    diff <= eps,
    `${label}: expected ${expected.toFixed(4)}, got ${actual.toFixed(4)} (diff ${diff.toFixed(4)})`
  );
}

// 1. Exact NETWORKDAYS parity & negative clamping
{
  const startA = addDaysIso('2026-02-27', -4); // 2026-02-23 (Mon)
  assert.equal(startA, '2026-02-23');
  const daysA = countNetworkDays(startA, '2026-03-09');
  assert.equal(daysA, 11, 'NETWORKDAYS(2026-02-23, 2026-03-09) must be 11');
  approxEqual((4823.01 * daysA) / 10, 5305.31, 0.01, 'Earner A pay owed');

  const startB = addDaysIso('2026-03-06', -4); // 2026-03-02 (Mon)
  assert.equal(startB, '2026-03-02');
  const daysB = countNetworkDays(startB, '2026-03-09');
  assert.equal(daysB, 6, 'NETWORKDAYS(2026-03-02, 2026-03-09) must be 6');
  approxEqual((5259.79 * daysB) / 10, 3155.87, 0.01, 'Earner B pay owed');

  // Inverted dates must return negative from countNetworkDays, and engine clamps pay owed to 0
  assert.ok(countNetworkDays('2026-03-15', '2026-03-09') < 0);
}

// 2. Dynamic Account Wrapper Inference
{
  assert.equal(inferDefaultZakatRule({ name: 'Checking' }, 'cash').defaultRule, 'liquid_full');
  assert.equal(inferDefaultZakatRule({ name: 'Individual Brokerage' }, 'investment_taxable').defaultRule, 'taxable_investment');
  assert.equal(inferDefaultZakatRule({ name: 'HealthEquity HSA' }, 'investment_taxable').defaultRule, 'hsa_full');
  assert.equal(inferDefaultZakatRule({ name: 'Employer FSA' }, 'cash').defaultRule, 'exempt');

  const ret401k = inferDefaultZakatRule({ name: 'Vanguard 401(k)' }, 'investment_retirement');
  assert.equal(ret401k.defaultRule, 'exempt');
  assert.equal(ret401k.suggestedWhenIncluded, 'retirement_pretax_penalized');

  const ret457 = inferDefaultZakatRule({ name: 'State 457(b) Plan' }, 'investment_retirement');
  assert.equal(ret457.defaultRule, 'exempt');
  assert.equal(ret457.suggestedWhenIncluded, 'retirement_pretax_no_penalty');

  const retRoth = inferDefaultZakatRule({ name: 'Fidelity Roth IRA' }, 'investment_retirement');
  assert.equal(retRoth.suggestedWhenIncluded, 'retirement_roth');

  assert.equal(inferDefaultZakatRule({ name: 'Chase Credit Card' }, 'credit_card').defaultRule, 'debt_deductible');
  assert.equal(inferDefaultZakatRule({ name: 'Home Mortgage' }, 'loan_debt').defaultRule, 'exempt');
}

// 3. Holdings-derived capital gains
{
  const h = deriveAccountCapitalGain({
    holdings: [
      { marketValue: 50000, costBasis: 35000 }, // +15000
      { marketValue: 10000, costBasis: 12000 }, // -2000
      { marketValue: 8000, costBasis: null },   // unknown basis ignored
    ],
  });
  approxEqual(h.autoGain, 13000, 0.001, 'Holdings auto unrealized gain');
  assert.equal(h.knownBasisCount, 2);
  assert.equal(h.totalHoldingsCount, 3);
  assert.equal(h.hasHoldingsCostBasis, true);
}

// 4. Full Portfolio End-to-End Calculation (matching audited tax/penalty/karat/float/distribution math)
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  store.rateType = 'lunar'; // 2.50%
  store.nisabStandard = 'gold';
  store.nisabWeightStandard = 'standard'; // 85g Au / 595g Ag
  store.goldItems = [
    { id: 'au1', name: '24K Coin', weightGrams: 10, karat: 24 },
    { id: 'au2', name: '22K Bracelet', weightGrams: 24, karat: 22 }, // 22g pure
  ];
  store.silverItems = [
    { id: 'ag1', name: 'Fine Ring', weightGrams: 10, fineness: 999 }, // 9.99g pure
    { id: 'ag2', name: 'Sterling Chain', weightGrams: 20, fineness: 925 }, // 18.5g pure
  ];
  // Per-account retirement opt-in: include 401k (penalized) & 457 (no penalty) & Roth (with basis), exclude locked trust
  store.accountRuleOverrides = {
    acc_ret_401k: 'retirement_pretax_penalized',
    acc_ret_457: 'retirement_pretax_no_penalty',
    acc_ret_roth: 'retirement_roth',
    acc_ret_locked: 'exempt',
  };

  const accounts = [
    { id: 'acc_chk', name: 'Primary Checking', type: 'checking', balance: 100000 },
    { id: 'acc_sav', name: 'High Yield Savings', type: 'savings', balance: 50000 },
    {
      id: 'acc_brok',
      name: 'Individual Brokerage',
      type: 'investment',
      balance: 200000,
      holdings: [{ marketValue: 200000, costBasis: 140000 }], // +60,000 auto cap gain
    },
    { id: 'acc_rsu', name: 'Vested RSU Account', type: 'investment', balance: 100000 }, // no costBasis -> manual override 40,000
    { id: 'acc_hsa', name: 'Fidelity HSA', type: 'investment', balance: 10000 }, // HSA full, 0% cap gain tax
    { id: 'acc_ret_401k', name: 'Employer 401k', type: '401k', balance: 20000 }, // 20k * (1 - 0.543) = 9,140
    { id: 'acc_ret_457', name: 'Gov 457(b)', type: '457', balance: 10000 },     // 10k * (1 - 0.443) = 5,570
    { id: 'acc_ret_roth', name: 'Roth IRA', type: 'roth ira', balance: 15000 }, // basis 10k -> 5k earnings * 0.543 = 2,715 ded -> 12,285
    { id: 'acc_ret_locked', name: 'Locked Pension Trust', type: '401k', balance: 50000 },
    { id: 'acc_ret_new', name: 'Newly Synced IRA', type: 'ira', balance: 5000 }, // unreviewed -> flagged!
    { id: 'acc_cc', name: 'Chase Sapphire', type: 'credit card', balance: -6000 },
    { id: 'acc_mtg', name: 'Primary Home Mortgage', type: 'mortgage', balance: -450000 }, // exempt!
  ];

  const year = getActiveYearRecord(store);
  year.yearId = '2026';
  year.label = '2026';
  year.zakatDate = '2026-03-09';
  year.extraFloat = 100;
  year.capitalGainOverrides = { acc_rsu: 40000 }; // Total taxable cap gains = 60k + 40k = 100k
  year.rothBasisOverrides = { acc_ret_roth: 10000 };
  year.liquidItems = [
    { id: 'l1', name: 'Cash USD', amount: 1000, currency: 'USD' },
    { id: 'l2', name: 'Pounds', amount: 400, currency: 'GBP' }, // @ 0.8 GBP/USD -> $500
  ];
  year.receivableItems = [{ id: 'r1', name: 'Expected Bonus', amount: 10000 }];
  year.businessItems = [{ id: 'b1', name: 'Side Inventory', amount: 2500 }];
  year.cryptoItems = [{ id: 'c1', name: 'Cardano', symbol: 'ADA', quantity: 1000, manualPriceUsd: 0.2, useLivePrice: true }]; // live 0.25 -> $250
  year.otherDebtItems = [
    { id: 'd1', name: 'Prior Zakat Payable', amount: 2000 },
    { id: 'd2', name: 'Friend Reimbursed', amount: -250 }, // net other debt = 1,750
  ];
  year.payOwed.primary = {
    enabled: true,
    useAutoDetect: false,
    lastPaycheckDate: '2026-02-27',
    paycheckAmount: 5000,
    payLagDays: 4,
    workdaysPerPaycheck: 10, // 11/10 * 5000 = 5,500
  };
  year.payOwed.partner = {
    enabled: true,
    useAutoDetect: false,
    lastPaycheckDate: '2026-03-12', // future date -> clamped to 0!
    paycheckAmount: 4000,
    payLagDays: 0,
    workdaysPerPaycheck: 10,
  };
  year.distributions = [
    { id: 'dist1', recipient: 'Charity A', amount: 5000, distributed: true },
    { id: 'dist2', recipient: 'Charity B', amount: 5000, distributed: false },
  ];
  store.years = { '2026': year };

  const spotPrices = {
    goldPerGram: 100, // 32g pure -> $3,200; Nisab = 85 * 100 = $8,500
    silverPerGram: 2, // 28.49g pure -> $56.98
    fxRates: { USD: 1, GBP: 0.8 },
    cryptoPrices: { ADA: 0.25 },
    source: 'test',
    updatedAt: '2026-03-09T00:00:00Z',
  };

  const calc = computeZakatCalculation({
    store,
    accounts,
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices,
  });

  // Savings = 150,000 bank + 1,500 liquid + 10,000 rec + 2,500 biz + 250 crypto + 5,500 payOwed - 6,000 cc - 1,750 otherDebt = 162,000
  approxEqual(calc.savingsNet, 162000, 0.01, 'Savings Net');
  assert.equal(calc.payOwedLines[1].amountOwed, 0, 'Inverted paycheck date must clamp to 0');

  // Stocks = (200k + 100k + 10k HSA) = 310,000 gross; Cap gains = 100,000 * 24.3% = 24,300 -> 285,700 net
  approxEqual(calc.stocksGross, 310000, 0.01, 'Stocks Gross');
  approxEqual(calc.capGainsTaxDeduction, 24300, 0.01, 'Cap Gains Tax Deduction (24.3%)');
  approxEqual(calc.stocksNet, 285700, 0.01, 'Stocks Net');

  // Retirement = 9,140 (401k) + 5,570 (457) + 12,285 (Roth) = 26,995
  approxEqual(calc.retirementNet, 26995, 0.01, 'Retirement Net (401k + 457 + Roth)');

  // Gold & Silver = (10 + 22) * 100 + (9.99 + 18.5) * 2 = 3,200 + 56.98 = 3,256.98
  approxEqual(calc.goldPureGrams, 32, 0.001, 'Gold pure grams');
  approxEqual(calc.goldTotal, 3200, 0.01, 'Gold total');
  approxEqual(calc.silverTotal, 56.98, 0.01, 'Silver total');
  approxEqual(calc.goldSilverTotal, 3256.98, 0.01, 'Gold & Silver total');

  // Net Zakatable Wealth = 162,000 + 285,700 + 26,995 + 3,256.98 = 477,951.98
  approxEqual(calc.netZakatableWealth, 477951.98, 0.01, 'Net Zakatable Wealth');
  assert.equal(calc.isNisabMet, true);
  approxEqual(calc.nisabThreshold, 8500, 0.01, 'Live Gold Nisab (85g)');

  // Zakat Owed = 477,951.98 * 0.025 = 11,948.7995 -> CEILING(, 50) = 11,950
  approxEqual(calc.zakatOwed, 11948.8, 0.01, 'Exact Zakat Owed (2.5%)');
  assert.equal(calc.roundedZakatBase, 11950, 'CEILING(11948.80, 50) must be 11950');

  // Verify static Extra Float options (0, 50, 100, 200)
  for (const fl of [0, 50, 100, 200] as ZakatExtraFloat[]) {
    year.extraFloat = fl;
    const c = computeZakatCalculation({ store, accounts, transactions: [], classifications: {}, ownership: {}, spotPrices });
    assert.equal(c.totalTargetToDistribute, 11950 + fl, `Target with $${fl} float`);
    assert.equal(c.remainingUnallocated, 11950 + fl - 10000, `Remaining unallocated with $${fl} float`);
    assert.equal(c.remainingToDistribute, 11950 + fl - 5000, `Remaining to send with $${fl} float`);
  }

  // Verify newly synced retirement account is flagged for review
  assert.ok(
    calc.accountsNeedingReview.some((a) => a.id === 'acc_ret_new'),
    'Newly synced unreviewed retirement account must be flagged for review'
  );

  // 5. Net Capital Loss Clamping (must never inflate Zakat)
  year.capitalGainOverrides = { acc_brok: -80000, acc_rsu: 10000 }; // net -70k
  const lossCalc = computeZakatCalculation({ store, accounts, transactions: [], classifications: {}, ownership: {}, spotPrices });
  assert.equal(lossCalc.capGainsTaxDeduction, 0, 'Net capital loss must produce $0 tax deduction, never negative');

  // 6. Locked Snapshot Immutability
  year.extraFloat = 100;
  year.capitalGainOverrides = { acc_rsu: 40000 };
  const preLock = computeZakatCalculation({ store, accounts, transactions: [], classifications: {}, ownership: {}, spotPrices });
  year.status = 'locked';
  year.lockedSnapshot = createLockedSnapshot(preLock, spotPrices);
  // Mutate live accounts dramatically after locking
  const mutatedAccounts = accounts.map((a) => ({ ...a, balance: a.balance * 3 }));
  const postLock = computeZakatCalculation({
    store,
    accounts: mutatedAccounts,
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { ...spotPrices, goldPerGram: 999 },
  });
  approxEqual(postLock.zakatOwed, preLock.zakatOwed, 0.001, 'Locked snapshot must remain immutable');
  assert.equal(postLock.totalTargetToDistribute, preLock.totalTargetToDistribute);

  // 7. Multi-year creation carries forward recipients (unchecked) & exact Umm al-Qura Hijri anniversary date
  assert.deepEqual(getHijriDateParts('2024-03-30'), { year: 1445, month: 9, day: 20 }, '2024-03-30 = 20 Ramadan 1445');
  assert.deepEqual(getHijriDateParts('2025-03-20'), { year: 1446, month: 9, day: 20 }, '2025-03-20 = 20 Ramadan 1446');
  assert.deepEqual(getHijriDateParts('2026-03-09'), { year: 1447, month: 9, day: 20 }, '2026-03-09 = 20 Ramadan 1447');
  assert.equal(formatLunarDayLabel({ month: 9, day: 20 }), '20th of Ramadan');

  const nextDate = suggestNextHijriZakatDate('2026-03-09', { month: 9, day: 20 });
  assert.equal(nextDate, '2027-02-27', 'Exact 20 Ramadan 1448 AH must be 2027-02-27 (zero +354 drift)');
  assert.deepEqual(getHijriDateParts(nextDate), { year: 1448, month: 9, day: 20 });
  assert.ok(formatHijriDate('2026-03-09').length > 0, 'Hijri date formatter must return a date string');

  const upcoming3 = resolveUpcomingLunarOccurrences({ month: 9, day: 20 }, '2026-03-10', 3);
  assert.equal(upcoming3.length, 3);
  assert.equal(upcoming3[0].gregorianDate, '2027-02-27');
  assert.deepEqual(getHijriDateParts(upcoming3[1].gregorianDate), { year: 1449, month: 9, day: 20 });
  assert.deepEqual(getHijriDateParts(upcoming3[2].gregorianDate), { year: 1450, month: 9, day: 20 });

  // Day 30 fallback in 29-day lunar months must still resolve cleanly without skipping a year
  const day30Check = resolveUpcomingLunarOccurrences({ month: 9, day: 30 }, '2026-01-01', 2);
  assert.equal(day30Check.length, 2);
  assert.ok(day30Check[0].hijriMonth === 9 && (day30Check[0].hijriDay === 29 || day30Check[0].hijriDay === 30));

  const store2027 = createNewZakatYear(store, '2027', nextDate);
  assert.equal(store2027.activeYearId, '2027');
  assert.equal(store2027.goldItems.length, 2, 'Gold items carry forward');
  assert.equal(store2027.years['2027'].distributions.length, 2, 'Recipient templates carry forward');
  assert.equal(store2027.years['2027'].distributions[0].distributed, false, 'New year distributions reset to unchecked');
}

// 8. Legacy v1 -> v2 Migration
{
  const migrated = sanitizeZakatSettings({
    includeRetirement: false,
    rateType: 'lunar',
    nisabStandard: 'silver',
    additionalBusiness: 5000,
    paidAmount: 1200,
    selectedYear: 2025,
  });
  assert.equal(migrated.version, 2);
  assert.equal(migrated.activeYearId, '2025');
  assert.equal(migrated.nisabStandard, 'silver');
  assert.equal(migrated.years['2025'].businessItems[0].amount, 5000);
  assert.equal(migrated.years['2025'].distributions[0].amount, 1200);
  assert.equal(migrated.years['2025'].distributions[0].distributed, true);

  const migrated2 = migrateV1ToV2({ selectedYear: 2026 });
  assert.equal(migrated2.version, 2);

  // Legacy 'solar' rateType in stored JSON must always sanitize to 'lunar' (2.5% fixed)
  const sanitizedSolar = sanitizeZakatSettings({
    version: 2,
    activeYearId: '2026',
    rateType: 'solar',
    years: migrated2.years,
  });
  assert.equal(sanitizedSolar.rateType, 'lunar', 'Legacy solar rateType must normalize to lunar');
  const solarCalc = computeZakatCalculation({
    store: sanitizedSolar,
    accounts: [{ id: 'a1', name: 'Checking', type: 'checking', balance: 100000 }],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null },
  });
  assert.equal(solarCalc.zakatRate, 0.025, 'Zakat rate must always be locked at 2.5%');
  approxEqual(solarCalc.zakatOwed, 2500, 0.01, '2.5% of $100,000 must be $2,500');
}

// 9. Historical Year Logging & Multi-Year Zakat History Summary
{
  let histStore = createDefaultZakatStore();
  histStore.activeYearId = '2026';
  const y2026 = getActiveYearRecord(histStore);
  y2026.yearId = '2026';
  y2026.label = '2026';
  y2026.zakatDate = '2026-03-09';
  y2026.extraFloat = 100;
  y2026.distributions = [
    { id: 'd26_1', recipient: 'Org A', amount: 1500, distributed: true },
    { id: 'd26_2', recipient: 'Org B', amount: 1100, distributed: false },
  ];
  histStore.years = { '2026': y2026 };

  // Log two historical completed years out of order to verify chronological sorting
  histStore = createHistoricalZakatYear(histStore, {
    yearId: '2024',
    zakatDate: '2024-03-30',
    netZakatableWealth: 120000,
    zakatPaid: 3100,
    extraFloat: 100,
  });
  histStore = createHistoricalZakatYear(histStore, {
    yearId: '2025',
    zakatDate: '2025-03-20',
    netZakatableWealth: 160000,
    zakatPaid: 4000,
    extraFloat: 0,
  });

  assert.equal(histStore.years['2024'].status, 'locked');
  assert.equal(histStore.years['2025'].status, 'locked');
  assert.equal(histStore.activeYearId, '2026', 'Logging past years must not switch active year');

  const activeCalc = computeZakatCalculation({
    store: histStore,
    accounts: [{ id: 'chk', name: 'Checking', type: 'checking', balance: 100000 }],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null },
  });

  const summary = computeZakatHistorySummary(histStore, activeCalc);
  assert.deepEqual(
    summary.entries.map((e) => e.yearId),
    ['2026', '2025', '2024'],
    'History entries must sort newest first'
  );
  assert.deepEqual(
    summary.chartEntries.map((e) => e.yearId),
    ['2024', '2025', '2026'],
    'Chart entries must sort oldest to newest'
  );
  // Lifetime paid = 1500 (2026 checked) + 4000 (2025) + 3100 (2024) = 8600
  approxEqual(summary.lifetimePaid, 8600, 0.01, 'Lifetime Zakat Paid');
  // 2024 target = 3000 + 100 = 3100 (paid 3100 -> done), 2025 target = 4000 (paid 4000 -> done), 2026 target = 2600 (paid 1500 -> in progress)
  assert.equal(summary.completedYearsCount, 2, 'Two completed historical years');
  assert.equal(summary.entries[0].isActive, true);
  assert.equal(summary.entries[1].isLocked, true);
  assert.equal(summary.entries[2].isLocked, true);
}

console.log('✅ All Zakat engine, pitfall guard, snapshot, history, and migration tests passed!');
