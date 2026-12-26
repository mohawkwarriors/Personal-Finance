import assert from 'node:assert/strict';
import {
  countNetworkDays,
  addDaysIso,
  computePayOwedForEarner,
  computeZakatCalculation,
  computeZakatHistorySummary,
  createLockedSnapshot,
  deriveAccountCapitalGain,
  detectEarnerLatestPaycheck,
  inferDefaultZakatRule,
  suggestNextHijriZakatDate,
  formatHijriDate,
  formatLunarDayLabel,
  getHijriDateParts,
  resolveLunarDaysForGregorianYear,
  resolveUpcomingLunarOccurrences,
} from '../src/lib/zakatEngine';
import {
  createDefaultZakatStore,
  createHistoricalZakatYear,
  createNewZakatYear,
  getActiveYearRecord,
  hasZakatYear,
  migrateV1ToV2,
  sanitizeZakatSettings,
  type ZakatExtraFloat,
} from '../src/lib/zakatStorage';
import {
  getAccountCategory,
  matchOwnerByPayrollDescription,
} from '../src/lib/accountClassification';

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

// 10. Holdings Cost-Basis Coverage Guard & Live Cost Basis Anchor
{
  // Cash-sweep-only basis must NOT fake full holdings basis coverage when equities lack cost basis
  const sweepOnly = deriveAccountCapitalGain({
    balance: 150500,
    holdings: [
      { id: 'h1', symbol: 'VTI', description: 'Vanguard Total Stock', marketValue: 150000, costBasis: null },
      { id: 'h2', symbol: 'SPAXX', description: 'Fidelity Government Money Market', marketValue: 500, costBasis: 500 },
    ],
  });
  assert.equal(sweepOnly.basisStatus, 'none', 'Cash sweep alone must not fake equity basis coverage');
  assert.equal(sweepOnly.hasHoldingsCostBasis, false);
  assert.equal(sweepOnly.basisCoveragePct, 0);
  approxEqual(sweepOnly.unknownBasisMarketValue, 150000, 0.01, 'Missing equity basis dollars');

  // Partial holdings basis must flag as 'partial' and compute exact coverage %
  const partial = deriveAccountCapitalGain({
    balance: 150000,
    holdings: [
      { id: 'h1', symbol: 'VOO', description: 'S&P 500 ETF', marketValue: 50000, costBasis: 35000 },
      { id: 'h2', symbol: 'QQQ', description: 'Nasdaq 100 ETF', marketValue: 100000, costBasis: null },
    ],
  });
  assert.equal(partial.basisStatus, 'partial');
  assert.equal(partial.basisCoveragePct, 33);
  approxEqual(partial.autoGain, 15000, 0.01);
  approxEqual(partial.unknownBasisMarketValue, 100000, 0.01);

  // Live Cost Basis Anchor auto-updates unrealized gain when account balance changes
  const anchorStore = createDefaultZakatStore();
  anchorStore.activeYearId = '2026';
  const y = getActiveYearRecord(anchorStore);
  y.yearId = '2026';
  y.zakatDate = '2026-03-09';
  y.costBasisOverrides = { acc_no_basis: 120000 };
  anchorStore.years = { '2026': y };

  const spot = { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null };
  const calcAt200k = computeZakatCalculation({
    store: anchorStore,
    accounts: [{ id: 'acc_no_basis', name: 'Brokerage', type: 'investment', balance: 200000, holdings: [] }],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });
  assert.equal(calcAt200k.accountLines[0].capitalGainSource, 'cost_basis_anchor');
  approxEqual(calcAt200k.accountLines[0].capitalGain, 80000, 0.01, 'Gain at $200k with $120k cost basis');
  approxEqual(calcAt200k.capGainsTaxDeduction, 80000 * 0.243, 0.01, 'Tax deduction at 24.3%');
  assert.equal(calcAt200k.accountLines[0].needsReview, false, 'Anchored account does not need review');

  // Balance grows to $220k -> gain automatically updates to $100k without touching settings
  const calcAt220k = computeZakatCalculation({
    store: anchorStore,
    accounts: [{ id: 'acc_no_basis', name: 'Brokerage', type: 'investment', balance: 220000, holdings: [] }],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });
  approxEqual(calcAt220k.accountLines[0].capitalGain, 100000, 0.01, 'Gain auto-updates to $100k when balance hits $220k');

  // Cost basis anchor carries forward into next year
  const nextYrStore = createNewZakatYear(anchorStore, '2027', '2027-02-27');
  assert.equal(nextYrStore.years['2027'].costBasisOverrides['acc_no_basis'], 120000);
}

// 11. Missing FX Rates Guard & Synced Non-USD Account / Holding FX Conversion
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  const y = getActiveYearRecord(store);
  y.yearId = '2026';
  y.zakatDate = '2026-03-09';
  y.liquidItems = [
    { id: 'fx_gbp', name: 'GBP Cash', amount: 800, currency: 'GBP' }, // @ 0.8 -> $1,000
    { id: 'fx_pkr', name: 'PKR Cash', amount: 100000, currency: 'PKR' }, // missing FX -> $0, fxMissing: true
  ];
  store.years = { '2026': y };

  const spot = {
    goldPerGram: 100,
    silverPerGram: 2,
    fxRates: { USD: 1, GBP: 0.8, CAD: 1.25 },
    cryptoPrices: {},
    source: 'test',
    updatedAt: null,
  };

  const accounts = [
    {
      id: 'acc_cad_brok',
      name: 'Canadian Brokerage',
      type: 'investment',
      currency: 'CAD',
      balance: 125000, // @ 1.25 -> $100,000 USD
      holdings: [
        { id: 'h_cad', symbol: 'XEQT', description: 'All Equity ETF', marketValue: 125000, costBasis: 100000, currency: 'CAD' },
      ],
    },
    {
      id: 'acc_eur_chk',
      name: 'Euro Checking',
      type: 'checking',
      currency: 'EUR', // missing FX -> $0, flagged in missingFxCurrencies
      balance: 50000,
    },
  ];

  const calc = computeZakatCalculation({
    store,
    accounts,
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });

  const gbpLine = calc.liquidLines.find((l) => l.id === 'fx_gbp')!;
  const pkrLine = calc.liquidLines.find((l) => l.id === 'fx_pkr')!;
  assert.equal(gbpLine.fxMissing, false);
  approxEqual(gbpLine.usdValue, 1000, 0.01, 'GBP liquid converted to USD');
  assert.equal(pkrLine.fxMissing, true, 'Missing PKR FX must flag fxMissing');
  assert.equal(pkrLine.usdValue, 0, 'Missing PKR FX must value at $0 (never 1:1 USD)');
  assert.equal(pkrLine.fxRateToUsd, 0);

  assert.equal(calc.hasMissingFxRates, true);
  assert.deepEqual(calc.missingFxCurrencies, ['EUR', 'PKR']);

  const cadLine = calc.accountLines.find((a) => a.id === 'acc_cad_brok')!;
  const eurLine = calc.accountLines.find((a) => a.id === 'acc_eur_chk')!;
  approxEqual(cadLine.rawBalance, 100000, 0.01, 'CAD account converted to USD');
  approxEqual(cadLine.capitalGain, 20000, 0.01, 'CAD holding gain (25k CAD / 1.25) converted to USD');
  assert.equal(eurLine.rawBalance, 0, 'Missing EUR FX account must not sum 1:1 as USD');
}

// 12. Excess CG Tax Capping (Never Spilling Into HSA or 30%-Proxy)
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  const y = getActiveYearRecord(store);
  y.yearId = '2026';
  y.zakatDate = '2026-03-09';
  // Deliberately oversized manual gain ($100k gain on $10k taxable brokerage => raw CG tax $24,300 > $10k balance)
  y.capitalGainOverrides = { acc_taxable: 100000 };
  store.accountRuleOverrides = { acc_proxy: 'investment_30pct_proxy' };
  store.years = { '2026': y };

  const spot = { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null };
  const calc = computeZakatCalculation({
    store,
    accounts: [
      { id: 'acc_taxable', name: 'Small Brokerage', type: 'investment', balance: 10000 },
      { id: 'acc_hsa', name: 'Fidelity HSA', type: 'investment', balance: 50000 },
      { id: 'acc_proxy', name: 'Passive ETF Trust', type: 'investment', balance: 40000 }, // 30% -> 12k net, 28k ded
    ],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });

  approxEqual(calc.capGainsTaxDeduction, 10000, 0.01, 'CG tax must cap at taxableInvestmentsGross ($10k)');
  approxEqual(calc.investmentOtherDeduction, 28000, 0.01, '30% proxy deduction ($28k)');
  // stocksNet = $0 (taxable) + $50,000 (HSA untouched) + $12,000 (30% proxy untouched) = $62,000
  approxEqual(calc.stocksNet, 62000, 0.01, 'Excess CG tax must never spill into HSA or 30% proxy');
  const taxLine = calc.accountLines.find((a) => a.id === 'acc_taxable')!;
  approxEqual(taxLine.taxDeduction, 10000, 0.01);
  approxEqual(taxLine.netContribution, 0, 0.01);
}

// 13. Emptied Account Cost-Basis Clamp & Cross-Account Loss Netting Reconciliation
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  const y = getActiveYearRecord(store);
  y.yearId = '2026';
  y.zakatDate = '2026-03-09';
  // Emptied account ($0 balance) carries forward old $120k cost basis -> must clamp gain to $0 (no -$120k phantom loss)
  y.costBasisOverrides = { acc_emptied: 120000 };
  // Active loss brokerage (-$20k) partially offsets active gain brokerage (+$80k) => net +$60k gain
  y.capitalGainOverrides = { acc_gain_a: 60000, acc_gain_b: 20000, acc_loss: -20000 };
  store.years = { '2026': y };

  const spot = { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null };
  const calc = computeZakatCalculation({
    store,
    accounts: [
      { id: 'acc_emptied', name: 'Closed Brokerage', type: 'investment', balance: 0 },
      { id: 'acc_gain_a', name: 'Brokerage A', type: 'investment', balance: 100000 },
      { id: 'acc_gain_b', name: 'Brokerage B', type: 'investment', balance: 50000 },
      { id: 'acc_loss', name: 'Brokerage C', type: 'investment', balance: 40000 },
      { id: 'acc_hsa', name: 'HealthEquity HSA', type: 'investment', balance: 10000 },
    ],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });

  const emptiedLine = calc.accountLines.find((a) => a.id === 'acc_emptied')!;
  assert.equal(emptiedLine.capitalGain, 0, 'Emptied account with carried-forward costBasis must clamp gain to $0');

  approxEqual(calc.totalCapitalGains, 60000, 0.01, 'Net taxable gains = 60k + 20k - 20k = 60k');
  approxEqual(calc.capGainsTaxDeduction, 60000 * 0.243, 0.01, 'Net CG tax = 60k * 24.3%');

  const taxableLines = calc.accountLines.filter((a) => a.rule === 'taxable_investment');
  const sumTaxableDeductions = taxableLines.reduce((s, a) => s + a.taxDeduction, 0);
  approxEqual(sumTaxableDeductions, calc.capGainsTaxDeduction, 0.001, 'Σ(taxable line.taxDeduction) === capGainsTaxDeduction');

  const invLines = calc.accountLines.filter((a) => a.bucket === 'investment' && a.rule !== 'exempt');
  const sumInvNet = invLines.reduce((s, a) => s + a.netContribution, 0);
  approxEqual(sumInvNet, calc.stocksNet, 0.001, 'Σ(investment line.netContribution) === stocksNet');
}

// 14. Synced Credit Card Positive Overpayment / Refund Increases Net Wealth
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  const y = getActiveYearRecord(store);
  y.yearId = '2026';
  y.zakatDate = '2026-03-09';
  store.years = { '2026': y };

  const spot = { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null };
  const calc = computeZakatCalculation({
    store,
    accounts: [
      { id: 'acc_chk', name: 'Checking', type: 'checking', balance: 50000 },
      { id: 'acc_cc_refund', name: 'Chase Sapphire', type: 'credit card', balance: 400 }, // overpayment/refund credit
      { id: 'acc_cc_owed', name: 'Amex Gold', type: 'credit card', balance: -1000 },
    ],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });

  const refundLine = calc.accountLines.find((a) => a.id === 'acc_cc_refund')!;
  assert.equal(refundLine.rule, 'debt_deductible');
  approxEqual(refundLine.netContribution, 400, 0.01, 'Positive synced CC balance must contribute +$400');
  // creditCardsTotal = 1000 - 400 = 600 -> savingsNet = 50000 - 600 = 49400
  approxEqual(calc.creditCardsTotal, 600, 0.01);
  approxEqual(calc.savingsNet, 49400, 0.01, 'Positive CC refund must increase net wealth rather than deduct');
}

// 15. Account Classification & Default Zakat Rule Accuracy
{
  assert.equal(
    getAccountCategory({ id: 'c1', name: 'Chase Checking (...0401)', type: 'account', balance: 25000 }, {}),
    'cash',
    'Last-4 ...0401 must not trigger 401k retirement classification'
  );
  assert.equal(
    getAccountCategory({ id: 'c2', name: 'Automated Investing', type: 'account', balance: 85000 }, {}),
    'investment_taxable',
    'Automated Investing must not match auto loan'
  );
  const studentCc = { id: 'c3', name: 'Discover it Student', type: 'account', balance: -1200 };
  const studentCat = getAccountCategory(studentCc, {});
  assert.equal(studentCat, 'credit_card', 'Discover it Student must classify as credit_card');
  assert.equal(inferDefaultZakatRule(studentCc, studentCat).defaultRule, 'debt_deductible');

  assert.equal(
    getAccountCategory({ id: 'c4', name: 'Citi Double Cash', type: 'account', balance: -800 }, {}),
    'credit_card',
    'Citi Double Cash must classify as credit_card before cash'
  );
  const cardanoCat = getAccountCategory({ id: 'c5', name: 'Cardano Wallet', type: 'account', balance: 5000 }, {});
  assert.notEqual(cardanoCat, 'credit_card', 'Cardano Wallet must not match credit card');
  assert.equal(cardanoCat, 'investment_taxable');

  assert.equal(
    getAccountCategory(
      {
        id: 'c6',
        name: 'INDIVIDUAL - TOD',
        orgName: 'Fidelity',
        type: 'account',
        balance: 200000,
        holdings: [{ symbol: 'VTI', marketValue: 200000, costBasis: 150000 }],
      },
      {}
    ),
    'investment_taxable',
    'INDIVIDUAL - TOD with Fidelity holdings must classify as investment_taxable'
  );

  const hraAcc = { id: 'c7', name: 'HealthEquity HRA', orgName: 'HealthEquity', type: 'account', balance: 3000 };
  const hraRule = inferDefaultZakatRule(hraAcc, 'cash');
  assert.equal(hraRule.isHsa, false, 'HealthEquity HRA must not be classified as HSA');
  assert.notEqual(hraRule.defaultRule, 'hsa_full');
}

// 16. Cash-Sweep Regex Precision & Zero Auto-Gain on basisStatus === 'none'
{
  // Fidelity SPAXX** without explicit costBasis is treated as 100% basis cash sweep; UUP is NOT a cash sweep
  const withUup = deriveAccountCapitalGain({
    balance: 10500,
    holdings: [
      { id: 'h1', symbol: 'SPAXX**', description: 'Fidelity Government Money Market', marketValue: 500, costBasis: null },
      { id: 'h2', symbol: 'UUP', description: 'Invesco DB US Dollar Index Bullish Fund', marketValue: 10000, costBasis: null },
    ],
  });
  const spaxxDetail = withUup.holdingDetails.find((h) => h.symbol === 'SPAXX**')!;
  const uupDetail = withUup.holdingDetails.find((h) => h.symbol === 'UUP')!;
  assert.equal(spaxxDetail.isCashSweep, true, 'SPAXX** must be recognized as cash sweep');
  assert.equal(spaxxDetail.hasBasis, true, 'Unpriced cash sweep must default to costBasis=marketValue');
  assert.equal(uupDetail.isCashSweep, false, 'Invesco DB US Dollar Index (UUP) must NOT be treated as cash sweep');
  assert.equal(withUup.basisStatus, 'none', 'Equity lacking basis must result in basisStatus === none');
  assert.equal(withUup.autoGain, 0, 'basisStatus === none must return autoGain: 0');
  assert.equal(withUup.autoCostBasis, null, 'basisStatus === none must return autoCostBasis: null');

  // Cash-sweep-only account with SPAXX** -> 100% basis coverage and $0 gain
  const pureSweep = deriveAccountCapitalGain({
    balance: 5000,
    holdings: [{ id: 'h1', symbol: 'SPAXX**', description: 'Fidelity Gov MMF', marketValue: 5000, costBasis: null }],
  });
  assert.equal(pureSweep.basisCoveragePct, 100);
  assert.equal(pureSweep.basisStatus, 'full');
  assert.equal(pureSweep.autoGain, 0);
}

// 17. Payroll Auto-Detection & Accrued Pay Owed Edge Cases
{
  const accounts = [
    { id: 'chk_p', name: 'Primary Checking', type: 'checking', balance: 15000 },
    { id: 'sav_p', name: 'Primary Savings', type: 'savings', balance: 15000 },
    { id: 'jnt', name: 'Joint Checking', type: 'checking', balance: 20000 },
  ];
  const ownership = { chk_p: 'primary' as const, sav_p: 'primary' as const, jnt: 'joint' as const };

  // (a) Excludes future paychecks strictly > zakatDateIso
  const futureOnly = detectEarnerLatestPaycheck(
    [{ id: 't1', accountId: 'chk_p', date: '2026-03-06', amount: 5000, description: 'ACME PAYROLL DIRECT DEP', category: 'Income' }],
    accounts,
    {},
    ownership,
    'primary',
    '2026-03-04'
  );
  assert.equal(futureOnly, null, 'Future paycheck after zakatDateIso must be excluded');

  // (b) Excludes Interest/Dividends categories & CAPITAL GAIN DIST even when more recent than payroll
  const filteredNoise = detectEarnerLatestPaycheck(
    [
      { id: 't1', accountId: 'chk_p', date: '2026-02-27', amount: 4800, description: 'ACME CORP PAYROLL', category: 'Income' },
      { id: 't2', accountId: 'chk_p', date: '2026-03-08', amount: 42.5, description: 'ALLY BANK CREDIT', category: 'Interest' },
      { id: 't3', accountId: 'chk_p', date: '2026-03-08', amount: 75, description: 'BROKER CASH CREDIT', category: 'Dividends' },
      { id: 't4', accountId: 'chk_p', date: '2026-03-08', amount: 120, description: 'VANGUARD CAPITAL GAIN DIST', category: 'Other' },
    ],
    accounts,
    {},
    ownership,
    'primary',
    '2026-03-09'
  );
  assert.equal(filteredNoise?.lastPaycheckDate, '2026-02-27');
  approxEqual(filteredNoise?.paycheckAmount ?? 0, 4800, 0.01, 'Non-salary inflows must not clobber real payroll');

  // (c) Enforces 45-day lookback cap
  const tooOld = detectEarnerLatestPaycheck(
    [{ id: 't1', accountId: 'chk_p', date: '2026-01-10', amount: 5000, description: 'ACME CORP PAYROLL', category: 'Income' }],
    accounts,
    {},
    ownership,
    'primary',
    '2026-03-09' // 58 days later > 45
  );
  assert.equal(tooOld, null, 'Paycheck older than 45 days before zakatDateIso must be excluded');

  // (d) Sums same-day split direct deposits
  const splitDep = detectEarnerLatestPaycheck(
    [
      { id: 't1', accountId: 'sav_p', date: '2026-03-06', amount: 1000, description: 'ACME CORP PAYROLL', category: 'Income' },
      { id: 't2', accountId: 'chk_p', date: '2026-03-06', amount: 4000, description: 'ACME CORP PAYROLL', category: 'Income' },
    ],
    accounts,
    {},
    ownership,
    'primary',
    '2026-03-09'
  );
  assert.equal(splitDep?.lastPaycheckDate, '2026-03-06');
  approxEqual(splitDep?.paycheckAmount ?? 0, 5000, 0.01, 'Same-day split direct deposits must sum to $5,000');

  // (e) Short-name word boundary ("Ed" must NOT match "UNITED")
  const profiles = {
    primaryName: 'Alex',
    partnerName: 'Ed',
    jointName: 'Joint',
    primaryPayrollKeywords: ['united'],
    partnerPayrollKeywords: [],
  };
  assert.equal(matchOwnerByPayrollDescription('UNITED HEALTH PAYROLL DIRECT DEP', profiles), 'primary');
  assert.equal(matchOwnerByPayrollDescription('CREDITED PAYROLL DEPOSIT', { ...profiles, primaryPayrollKeywords: [] }), null);
  assert.equal(matchOwnerByPayrollDescription('PAYROLL FOR ED SMITH', { ...profiles, primaryPayrollKeywords: [] }), 'partner');

  // (f) payLagDays === 0 accrues 0 days on payday itself; payLagDays === 4 preserves 11 / 6 Sheet parity
  const zeroLagPayday = computePayOwedForEarner(
    'primary',
    'Primary',
    { enabled: true, useAutoDetect: false, lastPaycheckDate: '2026-03-09', paycheckAmount: 5000, payLagDays: 0, workdaysPerPaycheck: 10 },
    null,
    '2026-03-09'
  );
  assert.equal(zeroLagPayday.daysOwed, 0, 'payLagDays === 0 must accrue 0 days on payday itself');
  assert.equal(zeroLagPayday.amountOwed, 0);

  const sheetParityA = computePayOwedForEarner(
    'primary',
    'Primary',
    { enabled: true, useAutoDetect: false, lastPaycheckDate: '2026-02-27', paycheckAmount: 4823.01, payLagDays: 4, workdaysPerPaycheck: 10 },
    null,
    '2026-03-09'
  );
  const sheetParityB = computePayOwedForEarner(
    'partner',
    'Partner',
    { enabled: true, useAutoDetect: false, lastPaycheckDate: '2026-03-06', paycheckAmount: 5259.79, payLagDays: 4, workdaysPerPaycheck: 10 },
    null,
    '2026-03-09'
  );
  assert.equal(sheetParityA.daysOwed, 11, 'payLagDays === 4 must preserve 11-day Sheet parity');
  assert.equal(sheetParityB.daysOwed, 6, 'payLagDays === 4 must preserve 6-day Sheet parity');

  // (g) Stale & future manual paychecks bounded to 0 with isStalePaycheck
  const staleManual = computePayOwedForEarner(
    'primary',
    'Primary',
    { enabled: true, useAutoDetect: false, lastPaycheckDate: '2025-08-01', paycheckAmount: 5000, payLagDays: 4, workdaysPerPaycheck: 10 },
    null,
    '2026-03-09'
  );
  assert.equal(staleManual.isStalePaycheck, true);
  assert.equal(staleManual.daysOwed, 0);
  assert.equal(staleManual.amountOwed, 0);

  const futureManual = computePayOwedForEarner(
    'primary',
    'Primary',
    { enabled: true, useAutoDetect: false, lastPaycheckDate: '2026-03-11', paycheckAmount: 5000, payLagDays: 4, workdaysPerPaycheck: 10 },
    null,
    '2026-03-09'
  );
  assert.equal(futureManual.daysOwed, 0, 'Future manual paycheck must clamp daysOwed to 0 even with payLagDays=4');
  assert.equal(futureManual.amountOwed, 0);
}

// 18. createNewZakatYear Carry-Forward (manualAccounts, rothBasisOverrides, cleared lastPaycheckDate)
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  const y = getActiveYearRecord(store);
  y.yearId = '2026';
  y.zakatDate = '2026-03-09';
  y.rothBasisOverrides = { acc_roth: 35000 };
  y.manualAccounts = [
    { id: 'm_1', name: 'External Savings', bucket: 'bank', balance: 15000, rule: 'liquid_full', owner: 'joint' },
  ];
  y.payOwed.primary = {
    enabled: true,
    useAutoDetect: false,
    lastPaycheckDate: '2026-02-27',
    paycheckAmount: 5000,
    payLagDays: 4,
    workdaysPerPaycheck: 10,
  };
  store.years = { '2026': y };

  const store2027 = createNewZakatYear(store, '2027', '2027-02-27');
  const y27 = store2027.years['2027'];
  assert.equal(y27.manualAccounts.length, 1, 'manualAccounts must carry forward to new year');
  assert.equal(y27.manualAccounts[0].name, 'External Savings');
  assert.notEqual(y27.manualAccounts[0].id, 'm_1', 'Carried manual accounts must receive fresh IDs');
  assert.equal(y27.rothBasisOverrides['acc_roth'], 35000, 'rothBasisOverrides must carry forward');
  assert.equal(y27.payOwed.primary.useAutoDetect, false, 'useAutoDetect preference must be preserved');
  assert.equal(y27.payOwed.primary.lastPaycheckDate, '', 'lastPaycheckDate must clear on new year');

  const calc27 = computeZakatCalculation({
    store: store2027,
    accounts: [],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null },
  });
  assert.equal(calc27.payOwedTotal, 0, 'New year with cleared lastPaycheckDate must produce $0 phantom accrued pay');
}

// 19. Strict Sanitizer Rejecting "", null, false, Infinity & Malformed lockedSnapshot
{
  const sanitized = sanitizeZakatSettings({
    version: 2,
    activeYearId: '2026',
    defaultExtraFloat: null,
    taxRates: {
      earlyWithdrawal: null,
      incomeFederal: '',
      incomeState: false,
      capGainsFederal: Infinity,
      capGainsState: '',
      hsaEarlyPenalty: null,
    },
    years: {
      '2026': {
        yearId: '2026',
        zakatDate: '2026-02-31', // invalid calendar date
        status: 'locked',
        extraFloat: null,
        costBasisOverrides: { acc_a: '', acc_b: null, acc_c: false, acc_d: Infinity, acc_e: 12000 },
        rothBasisOverrides: { acc_r: '', acc_r2: 5000 },
        manualAccounts: [
          { id: 'm1', name: 'Manual Roth', bucket: 'retirement', balance: 20000, rule: 'retirement_roth', rothBasis: '' },
        ],
        payOwed: {
          primary: { enabled: true, useAutoDetect: true, payLagDays: null, workdaysPerPaycheck: '' },
          partner: { enabled: true, useAutoDetect: true, payLagDays: '', workdaysPerPaycheck: false },
        },
        lockedSnapshot: {}, // malformed empty object
      },
      '2025': {
        yearId: '2025',
        zakatDate: '2025-03-20',
        status: 'locked',
        lockedSnapshot: [], // malformed array
      },
    },
  });

  assert.equal(sanitized.defaultExtraFloat, 100, 'null defaultExtraFloat must fall back to 100');
  assert.equal(sanitized.taxRates.earlyWithdrawal, 0.1);
  assert.equal(sanitized.taxRates.incomeFederal, 0.35);
  assert.equal(sanitized.taxRates.incomeState, 0.093);
  assert.equal(sanitized.taxRates.capGainsFederal, 0.15);
  assert.equal(sanitized.taxRates.capGainsState, 0.093);
  assert.equal(sanitized.taxRates.hsaEarlyPenalty, 0.2);

  const y26 = sanitized.years['2026'];
  const y25 = sanitized.years['2025'];
  assert.notEqual(y26.zakatDate, '2026-02-31', 'Invalid calendar date 2026-02-31 must be rejected');
  assert.equal(y26.status, 'live', 'Malformed {} lockedSnapshot must downgrade status to live');
  assert.equal(y26.lockedSnapshot, null);
  assert.equal(y25.status, 'live', 'Malformed [] lockedSnapshot must downgrade status to live');
  assert.equal(y25.lockedSnapshot, null);
  assert.equal(y26.extraFloat, 100);
  assert.equal(y26.costBasisOverrides['acc_a'], undefined, 'Empty string costBasis override must not coerce to 0');
  assert.equal(y26.costBasisOverrides['acc_c'], undefined);
  assert.equal(y26.costBasisOverrides['acc_d'], undefined);
  assert.equal(y26.costBasisOverrides['acc_e'], 12000);
  assert.equal(y26.rothBasisOverrides['acc_r'], undefined, 'Empty string rothBasis override must not coerce to 0');
  assert.equal(y26.rothBasisOverrides['acc_r2'], 5000);
  assert.equal(y26.manualAccounts[0].rothBasis, null, 'Empty string manual rothBasis must sanitize to null');
  assert.equal(y26.payOwed.primary.payLagDays, 4);
  assert.equal(y26.payOwed.partner.payLagDays, 4);

  // Must compute cleanly without throwing
  const safeCalc = computeZakatCalculation({
    store: sanitized,
    accounts: [],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null },
  });
  computeZakatHistorySummary(sanitized, safeCalc);

  // migrateV1ToV2 must reject Infinity and preserve v1 custom overrides & updatedAt > 0
  const v1Migrated = sanitizeZakatSettings({
    selectedYear: 2025,
    includeRetirement: true,
    customCash: 15000,
    customInvestments: 40000,
    customRetirement: 25000,
    customLiabilities: 3000,
    additionalBusiness: Infinity,
    additionalGold: Infinity,
    paidAmount: Infinity,
  });
  assert.equal(v1Migrated.years['2025'].businessItems.length, 0, 'Infinity additionalBusiness must be rejected');
  assert.equal(v1Migrated.years['2025'].liquidItems.length, 0, 'Infinity additionalGold must be rejected');
  assert.equal(v1Migrated.years['2025'].distributions.length, 0, 'Infinity paidAmount must be rejected');
  assert.equal(v1Migrated.years['2025'].manualAccounts.length, 4, 'v1 custom balances must migrate as manualAccounts');
  assert.ok(v1Migrated.updatedAt > 0, 'migrateV1ToV2 must stamp positive updatedAt');
}

// 20. createHistoricalZakatYear Overwrite Guard & Exact Paid Target / Completion Math
{
  let store = createDefaultZakatStore();
  store.activeYearId = '2026';
  store.years = { '2026': { ...getActiveYearRecord(store), yearId: '2026', zakatDate: '2026-03-09' } };
  assert.equal(hasZakatYear(store, '2026'), true);
  assert.equal(hasZakatYear(store, '2023'), false);

  // Default overwrite: false must NOT clobber existing active 2026 year
  const blocked = createHistoricalZakatYear(store, {
    yearId: '2026',
    zakatDate: '2026-03-09',
    netZakatableWealth: 100000,
    zakatPaid: 2500,
  });
  assert.equal(blocked.years['2026'].status, 'live', 'Default overwrite: false must protect existing year');

  // Explicit overwrite: true replaces existing year
  store = createHistoricalZakatYear(store, {
    yearId: '2023',
    zakatDate: '2023-04-11',
    netZakatableWealth: 0,
    zakatPaid: 3123, // non-multiple of $50
    extraFloat: 0,
  });
  store = createHistoricalZakatYear(store, {
    yearId: '2024',
    zakatDate: '2024-03-30',
    netZakatableWealth: 100100,
    zakatPaid: 2502.5, // exact 2.5%
    extraFloat: 0,
  });
  store = createHistoricalZakatYear(store, {
    yearId: '2025',
    zakatDate: '2025-03-20',
    netZakatableWealth: 120000,
    zakatPaid: 3100,
    extraFloat: 100,
  });
  store = createHistoricalZakatYear(store, {
    yearId: '2023',
    zakatDate: '2023-04-11',
    netZakatableWealth: 0,
    zakatPaid: 3223,
    extraFloat: 0,
    overwrite: true,
  });

  store = createHistoricalZakatYear(store, {
    yearId: '2022',
    zakatDate: '2022-04-21',
    netZakatableWealth: 2000,
    zakatPaid: 50,
    extraFloat: 100, // 0 < paid <= extraFloat must clamp extraFloat to 0 so targetTotal === 50
  });

  const c26 = computeZakatCalculation({
    store,
    accounts: [],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null },
  });
  const hist = computeZakatHistorySummary(store, c26);
  const e22 = hist.entries.find((e) => e.yearId === '2022')!;
  const e23 = hist.entries.find((e) => e.yearId === '2023')!;
  const e24 = hist.entries.find((e) => e.yearId === '2024')!;
  const e25 = hist.entries.find((e) => e.yearId === '2025')!;

  assert.equal(store.years['2022'].extraFloat, 0, 'extraFloat must clamp to 0 when 0 < paid <= extraFloat');
  assert.equal(store.years['2022'].lockedSnapshot?.summary.roundedZakatBase, 50);
  approxEqual(e22.targetTotal, 50, 0.01, '2022 targetTotal must equal paid ($50), never $0');
  assert.equal(e22.paidPct, 100);
  approxEqual(e23.targetTotal, 3223, 0.01, 'overwrite: true must update 2023 targetTotal === paid');
  assert.equal(e23.paidPct, 100);
  assert.equal(e23.remainingToDistribute, 0);
  approxEqual(e24.targetTotal, 2502.5, 0.01, '2024 targetTotal === exact paid');
  assert.equal(e24.paidPct, 100);
  approxEqual(e25.targetTotal, 3100, 0.01, '2025 targetTotal === paid (base 3000 + float 100)');
  assert.equal(e25.paidPct, 100);
  assert.equal(hist.completedYearsCount, 4, 'All 4 completed historical years must be counted');
}

// 21. Locked Snapshot Freezes goldLines, silverLines, extraFloat, nisabStandard, nisabWeightStandard
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2025';
  store.nisabStandard = 'silver';
  store.nisabWeightStandard = 'hanafi'; // 612.36g silver
  store.goldItems = [{ id: 'g1', name: '24K Coin', weightGrams: 10, karat: 24 }];
  store.silverItems = [{ id: 's1', name: 'Fine Bar', weightGrams: 100, fineness: 999 }];
  const y25 = { ...getActiveYearRecord(store), yearId: '2025', zakatDate: '2025-03-20', extraFloat: 100 as ZakatExtraFloat };
  store.years = { '2025': y25 };

  const spot = { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null };
  const preLock = computeZakatCalculation({
    store,
    accounts: [{ id: 'a1', name: 'Checking', type: 'checking', balance: 50000 }],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });

  y25.status = 'locked';
  y25.lockedSnapshot = createLockedSnapshot(preLock, spot, {
    nisabStandard: store.nisabStandard,
    nisabWeightStandard: store.nisabWeightStandard,
  });

  // Mutate store-level metals, nisab standards, and year extraFloat AFTER locking
  store.goldItems.push({ id: 'g2', name: '24K Bar', weightGrams: 50, karat: 24 });
  store.silverItems.push({ id: 's2', name: 'Sterling', weightGrams: 200, fineness: 925 });
  store.nisabStandard = 'gold';
  store.nisabWeightStandard = 'standard';
  y25.extraFloat = 200;

  const postLock = computeZakatCalculation({
    store,
    accounts: [{ id: 'a1', name: 'Checking', type: 'checking', balance: 999999 }],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { ...spot, goldPerGram: 500, silverPerGram: 10 },
  });

  assert.equal(postLock.goldLines.length, 1, 'Locked goldLines must remain frozen despite store.goldItems edits');
  assert.equal(postLock.silverLines.length, 1, 'Locked silverLines must remain frozen despite store.silverItems edits');
  approxEqual(postLock.goldTotalGrams, 10, 0.001);
  approxEqual(postLock.goldTotal, preLock.goldTotal, 0.01);
  assert.equal(postLock.extraFloat, 100, 'Locked extraFloat must remain frozen at 100');
  assert.equal(postLock.totalTargetToDistribute, preLock.totalTargetToDistribute);
  approxEqual(postLock.silverNisabGrams, 612.36, 0.01, 'Locked Hanafi silver nisab grams must remain frozen');
  approxEqual(postLock.nisabThreshold, preLock.nisabThreshold, 0.01);
}

// 22. Unlocked Non-Active Year isUncomputed Handling in computeZakatHistorySummary
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  const y25 = {
    ...getActiveYearRecord(store),
    yearId: '2025',
    zakatDate: '2025-03-20',
    status: 'live' as const,
    distributions: [
      { id: 'd1', recipient: 'Charity A', amount: 1000, distributed: true },
      { id: 'd2', recipient: 'Charity B', amount: 2000, distributed: false },
    ],
  };
  const y24 = {
    ...getActiveYearRecord(store),
    yearId: '2024',
    zakatDate: '2024-03-30',
    status: 'live' as const,
    distributions: [],
  };
  const y23 = {
    ...getActiveYearRecord(store),
    yearId: '2023',
    zakatDate: '2023-04-11',
    status: 'live' as const,
    // Even if all planned rows ($500) are checked, an unlocked/uncomputed year must NOT count as completed
    distributions: [{ id: 'd23', recipient: 'Partial Only', amount: 500, distributed: true }],
  };
  const y26 = { ...getActiveYearRecord(store), yearId: '2026', zakatDate: '2026-03-09', status: 'live' as const };
  store.years = { '2023': y23, '2024': y24, '2025': y25, '2026': y26 };

  const c26 = computeZakatCalculation({
    store,
    accounts: [{ id: 'a1', name: 'Checking', type: 'checking', balance: 100000 }],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null },
  });
  const hist = computeZakatHistorySummary(store, c26);
  const e26 = hist.entries.find((e) => e.yearId === '2026')!;
  const e25 = hist.entries.find((e) => e.yearId === '2025')!;
  const e24 = hist.entries.find((e) => e.yearId === '2024')!;
  const e23 = hist.entries.find((e) => e.yearId === '2023')!;

  assert.equal(e26.isUncomputed, false);
  assert.equal(e25.isUncomputed, true, 'Unlocked non-active year must be flagged isUncomputed: true');
  assert.equal(e24.isUncomputed, true);
  assert.equal(e23.isUncomputed, true);
  assert.equal(e24.paidPct, 0);
  approxEqual(e25.targetTotal, 3000, 0.01);
  approxEqual(e25.remainingToDistribute, 2000, 0.01);
  assert.equal(hist.completedYearsCount, 0, 'Unlocked/uncomputed past years must never count toward completedYearsCount');

  // activeCalc matching yearRecord override attributes live metrics to activeCalc.yearId, not store.activeYearId
  const c25Override = computeZakatCalculation({
    store,
    yearRecord: y25,
    accounts: [{ id: 'a1', name: 'Checking', type: 'checking', balance: 100000 }],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null },
  });
  const histOverride = computeZakatHistorySummary(store, c25Override);
  assert.equal(histOverride.entries.find((e) => e.yearId === '2025')?.isActive, true);
  assert.equal(histOverride.entries.find((e) => e.yearId === '2026')?.isUncomputed, true);
}

// 23. IEEE-754 CEILING(zakatOwed, 50) Stability & Distribution Epsilon / 99% Cap
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  const y = getActiveYearRecord(store);
  y.yearId = '2026';
  y.zakatDate = '2026-03-09';
  y.extraFloat = 0;
  // Choose wealth so zakatOwed = 750.0000000000001 (30,000.000000000004 * 0.025)
  y.liquidItems = [{ id: 'l1', name: 'Exact Multiple', amount: 30000 + 4e-12, currency: 'USD' }];
  // Distribute $749.90 ($0.10 short -> must cap at 99%, never round to 100%)
  y.distributions = [{ id: 'd1', recipient: 'Org', amount: 749.9, distributed: true }];
  store.years = { '2026': y };

  const spot = { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null };
  const calcShort = computeZakatCalculation({
    store,
    accounts: [],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });
  assert.equal(calcShort.roundedZakatBase, 750, 'IEEE-754 drift $750.0000000000001 must stay $750 (not jump to $800)');
  assert.equal(calcShort.distributionPct, 99, 'Unpaid distribution ($749.90 / $750) must cap at 99%');
  approxEqual(calcShort.remainingToDistribute, 0.1, 0.001);

  // Within sub-cent epsilon ($749.997 / $750) -> treated as 100% paid and $0 remaining
  y.distributions = [{ id: 'd1', recipient: 'Org', amount: 749.997, distributed: true }];
  const calcEps = computeZakatCalculation({
    store,
    accounts: [],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: spot,
  });
  assert.equal(calcEps.remainingToDistribute, 0, 'Sub-cent residual (< $0.005) must normalize to $0');
  assert.equal(calcEps.remainingUnallocated, 0);
  assert.equal(calcEps.distributionPct, 100);
}

// 24. ownerScope ('primary' / 'partner') Scales 'joint' Accounts to 50% Share
{
  const store = createDefaultZakatStore();
  store.activeYearId = '2026';
  const y = getActiveYearRecord(store);
  y.yearId = '2026';
  y.zakatDate = '2026-03-09';
  y.ownerScope = 'primary';
  y.manualAccounts = [
    { id: 'm_jnt', name: 'Joint Manual Cash', bucket: 'bank', balance: 20000, rule: 'liquid_full', owner: 'joint' },
    { id: 'm_prt', name: 'Partner Manual Cash', bucket: 'bank', balance: 15000, rule: 'liquid_full', owner: 'partner' },
  ];
  store.years = { '2026': y };

  const spot = { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null };
  const accounts = [
    { id: 'acc_jnt', name: 'Joint Checking', type: 'checking', balance: 100000 },
    { id: 'acc_pri', name: 'Primary Checking', type: 'checking', balance: 40000 },
    { id: 'acc_prt', name: 'Partner Checking', type: 'checking', balance: 30000 },
  ];
  const ownership = { acc_jnt: 'joint' as const, acc_pri: 'primary' as const, acc_prt: 'partner' as const };

  const calcPrimary = computeZakatCalculation({ store, accounts, transactions: [], classifications: {}, ownership, spotPrices: spot });
  // Primary: 50% of 100k joint (50k) + 40k primary + 50% of 20k joint manual (10k) = 100k
  approxEqual(calcPrimary.bankTotal, 100000, 0.01, 'Primary scope must include 50% of joint accounts');

  y.ownerScope = 'partner';
  const calcPartner = computeZakatCalculation({ store, accounts, transactions: [], classifications: {}, ownership, spotPrices: spot });
  // Partner: 50% of 100k joint (50k) + 30k partner + 50% of 20k joint manual (10k) + 15k partner manual = 105k
  approxEqual(calcPartner.bankTotal, 105000, 0.01, 'Partner scope must include 50% of joint accounts');

  y.ownerScope = 'all';
  const calcAll = computeZakatCalculation({ store, accounts, transactions: [], classifications: {}, ownership, spotPrices: spot });
  // Primary + Partner must equal Household ('all') exactly (zero double-counting of joint accounts!)
  approxEqual(calcPrimary.bankTotal + calcPartner.bankTotal, calcAll.bankTotal, 0.01, 'Primary + Partner must equal Household total');
}

// 25. Hijri Calendar & Date Helper Edge Cases
{
  // Non-skip when prevZakatDate differs from configured lunarDay
  assert.equal(
    suggestNextHijriZakatDate('2026-05-15', { month: 9, day: 20 }),
    '2027-02-27',
    'suggestNextHijriZakatDate(2026-05-15, 20 Ramadan) must resolve to 2027-02-27 without skipping 2027'
  );

  // Double-occurrence Gregorian year (2032 has two 20th of Ramadans: Jan 4 & Dec 23)
  const occ2032 = resolveLunarDaysForGregorianYear({ month: 9, day: 20 }, 2032);
  assert.equal(occ2032.length, 2, '2032 must return both occurrences of 20th of Ramadan');
  assert.equal(occ2032[0].gregorianDate, '2032-01-04');
  assert.equal(occ2032[1].gregorianDate, '2032-12-23');

  // Active year on 2nd occurrence resolves activeYearResolvedDate to the closer Dec 23 date
  const store32 = createDefaultZakatStore();
  store32.activeYearId = '2032 (12-23)';
  store32.lunarZakatDay = { month: 9, day: 20 };
  store32.years = {
    '2032 (12-23)': { ...getActiveYearRecord(store32), yearId: '2032 (12-23)', zakatDate: '2032-12-23' },
  };
  const calc32 = computeZakatCalculation({
    store: store32,
    accounts: [],
    transactions: [],
    classifications: {},
    ownership: {},
    spotPrices: { goldPerGram: 100, silverPerGram: 2, fxRates: { USD: 1 }, cryptoPrices: {}, source: 'test', updatedAt: null },
  });
  assert.equal(calc32.lunarAnniversary?.activeYearResolvedDate, '2032-12-23');
  assert.equal(calc32.lunarAnniversary?.activeDateMatchesLunarDay, true);

  // Feb 29 date sanitization on non-leap year vs leap year
  const feb29San = sanitizeZakatSettings({
    version: 2,
    activeYearId: '2025',
    years: {
      '2025': { yearId: '2025', zakatDate: '2025-02-29' }, // invalid
      '2024': { yearId: '2024', zakatDate: '2024-02-29' }, // valid leap day
    },
  });
  assert.notEqual(feb29San.years['2025'].zakatDate, '2025-02-29', 'Non-leap 2025-02-29 must be rejected');
  assert.equal(feb29San.years['2024'].zakatDate, '2024-02-29', 'Valid leap day 2024-02-29 must be preserved');

  // addDaysIso(NaN) & countNetworkDays -0 normalization
  assert.equal(addDaysIso('2026-03-09', NaN), '2026-03-09', 'addDaysIso with NaN must return original date');
  assert.equal(addDaysIso('2026-03-09', Infinity), '2026-03-09');
  const weekendInv = countNetworkDays('2026-03-08', '2026-03-07');
  assert.equal(Object.is(weekendInv, 0), true, 'Inverted weekend-only countNetworkDays must normalize -0 to +0');
}

console.log('✅ All Zakat engine, pitfall guard, snapshot, history, basis-coverage, FX, payroll, classification, Hijri, and migration tests passed!');
