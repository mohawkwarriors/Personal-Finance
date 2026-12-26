import { describe, expect, it } from 'vitest';
import { computeZakatCalculation, createLockedSnapshot } from '../zakatEngine';
import { DEFAULT_ZAKAT_SETTINGS } from '../zakatStorage';

const SPOT = {
  goldPerGram: 95,
  silverPerGram: 1.1,
  source: 'fallback' as const,
  updatedAt: '',
  fxRates: { USD: 1 },
  cryptoPrices: {},
};

const BASE_CTX = {
  transactions: [],
  classifications: {},
  ownership: {},
  spotPrices: SPOT,
};

describe('zakatEngine', () => {
  it('sets totalTargetToDistribute to 0 when wealth is below Nisab (even with extraFloat configured)', () => {
    const store = structuredClone(DEFAULT_ZAKAT_SETTINGS);
    store.years[store.activeYearId].extraFloat = 100;
    const calc = computeZakatCalculation({ store, accounts: [], ...BASE_CTX });
    expect(calc.isNisabMet).toBe(false);
    expect(calc.zakatOwed).toBe(0);
    expect(calc.totalTargetToDistribute).toBe(0);
  });

  it('flags unknown foreign currency codes in missingFxCurrencies rather than treating 1:1 USD', () => {
    const store = structuredClone(DEFAULT_ZAKAT_SETTINGS);
    store.years[store.activeYearId].liquidItems = [
      { id: 'fx1', name: 'Mystery Cash', amount: 1000, currency: 'XYZ' },
    ];
    const calc = computeZakatCalculation({ store, accounts: [], ...BASE_CTX });
    expect(calc.missingFxCurrencies).toContain('XYZ');
  });

  it('rounds positive obligation above Nisab cleanly and preserves gold/silver in locked snapshots', () => {
    const store = structuredClone(DEFAULT_ZAKAT_SETTINGS);
    const yr = store.years[store.activeYearId];
    yr.extraFloat = 100;
    store.goldItems = [{ id: 'au1', name: 'Coin', weightGrams: 10, karat: 24 }];
    store.silverItems = [{ id: 'ag1', name: 'Bar', weightGrams: 100, fineness: 999 }];

    const liveCalc = computeZakatCalculation({
      store,
      accounts: [{ id: 'chk1', name: 'Checking', type: 'checking', balance: 50_000 }],
      ...BASE_CTX,
    });
    expect(liveCalc.isNisabMet).toBe(true);
    expect(liveCalc.zakatOwed).toBeGreaterThan(0);
    expect(liveCalc.totalTargetToDistribute).toBeGreaterThanOrEqual(liveCalc.zakatOwed);

    const snapshot = createLockedSnapshot(liveCalc, SPOT);
    expect(snapshot.goldItems?.length).toBe(1);
    expect(snapshot.silverItems?.length).toBe(1);

    // Lock snapshot and verify totals remain frozen even if live balances/spot change drastically
    yr.status = 'locked';
    yr.lockedSnapshot = snapshot;
    const frozenCalc = computeZakatCalculation({
      store,
      accounts: [{ id: 'chk1', name: 'Checking', type: 'checking', balance: 9_999_999 }],
      ...BASE_CTX,
      spotPrices: { ...SPOT, goldPerGram: 500 },
    });
    expect(frozenCalc.zakatOwed).toBeCloseTo(liveCalc.zakatOwed, 2);
  });

  it('does not apply investment capital-gains deduction to HSA accounts', () => {
    const store = structuredClone(DEFAULT_ZAKAT_SETTINGS);
    const calc = computeZakatCalculation({
      store,
      accounts: [
        { id: 'hsa1', name: 'Fidelity HSA', type: 'investment', balance: 20_000 },
      ],
      ...BASE_CTX,
    });
    expect(calc.capGainsTaxDeduction).toBe(0);
  });
});
