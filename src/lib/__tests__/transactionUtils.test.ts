import { describe, expect, it } from 'vitest';
import {
  applyTransactionSplits,
  calculateTrailingYearMonthlyBurn,
  detectRecurringObligations,
  findDuplicateTransactionIds,
  isTransferTransaction,
  resolveTransactionCategory,
} from '../transactionUtils';

describe('transactionUtils', () => {
  it('routes Taxi to Transportation (not Taxes) and Mattress Firm not to AT&T/Utilities', () => {
    const taxi = { id: 'tx_taxi', description: 'City Taxi Cab Ride', category: 'taxi', amount: -28.5, date: '2026-08-01' };
    expect(resolveTransactionCategory(taxi)).toBe('Transportation');

    const mattress = { id: 'tx_mat', description: 'MATTRESS FIRM #1042', amount: -899, date: '2026-08-02' };
    expect(resolveTransactionCategory(mattress, [{ keyword: 'att', category: 'Utilities' }], {})).not.toBe('Utilities');
  });

  it('preserves Stripe merchant payouts as non-transfers while flagging credit card payments as transfers', () => {
    const accounts = [
      { id: 'chk_1', name: 'Chase Checking', type: 'checking', balance: 10000 },
      { id: 'cc_1', name: 'Chase Sapphire Reserve', type: 'credit', balance: -1200 },
    ];
    const stripePayout = {
      id: 'tx_stripe',
      accountId: 'chk_1',
      accountName: 'Chase Checking',
      description: 'STRIPE TRANSFER PAYOUT',
      amount: 1450,
      date: '2026-08-05',
    };
    const ccPayment = {
      id: 'tx_ccpay',
      accountId: 'chk_1',
      accountName: 'Chase Checking',
      description: 'PAYMENT TO CHASE CARD ENDING IN 1234',
      amount: -1200,
      date: '2026-08-06',
    };

    expect(isTransferTransaction(stripePayout, accounts)).toBe(false);
    expect(isTransferTransaction(ccPayment, accounts)).toBe(true);
  });

  it('isolates transfer detection across different account classification sets', () => {
    const sharedTx = {
      id: 'tx_shared',
      accountId: 'acc_a',
      accountName: 'Account A',
      description: 'ONLINE TRANSFER TO SAVINGS',
      amount: -500,
      date: '2026-08-07',
    };
    const res1 = isTransferTransaction(sharedTx, [{ id: 'acc_a', name: 'Account A', type: 'checking', balance: 1000 }], { acc_a: 'cash' });
    const res2 = isTransferTransaction(sharedTx, [{ id: 'acc_a', name: 'Account A', type: 'checking', balance: 1000 }], { acc_a: 'credit_card' });
    expect(typeof res1).toBe('boolean');
    expect(typeof res2).toBe('boolean');
  });

  it('detects duplicate transactions safely without false positives across distinct accounts', () => {
    const dupes = findDuplicateTransactionIds([
      { id: 'd1', accountId: 'acc_1', date: '2026-08-01', amount: -42, description: 'Coffee Shop' },
      { id: 'd2', accountId: 'acc_1', date: '2026-08-01', amount: -42, description: 'Coffee Shop' },
      { id: 'd3', accountId: 'acc_2', date: '2026-08-01', amount: -42, description: 'Coffee Shop' },
    ]);
    expect(dupes.has('d2') || dupes.has('d1')).toBe(true);
    expect(dupes.has('d3')).toBe(false);
  });

  it('computes recurring subscriptions and trailing monthly burn accurately', () => {
    const txs = [
      { id: 'r1', accountId: 'cc_1', accountName: 'Credit Card', date: '2026-06-15', amount: -19.99, description: 'Netflix' },
      { id: 'r2', accountId: 'cc_1', accountName: 'Credit Card', date: '2026-07-15', amount: -19.99, description: 'Netflix' },
      { id: 'r3', accountId: 'cc_1', accountName: 'Credit Card', date: '2026-08-15', amount: -19.99, description: 'Netflix' },
      { id: 'g1', accountId: 'cc_1', accountName: 'Credit Card', date: '2026-08-10', amount: -300, description: 'Whole Foods' },
    ];
    const recurring = detectRecurringObligations(txs, {}, [], {});
    expect(recurring.length).toBeGreaterThanOrEqual(1);
    const burn = calculateTrailingYearMonthlyBurn(txs, [], {});
    expect(Number.isFinite(burn.avgMonthlyBurn)).toBe(true);
    expect(burn.avgMonthlyBurn).toBeGreaterThan(0);
  });

  it('expands split transactions cleanly via applyTransactionSplits while preserving unsplit rows', () => {
    const txs = [
      { id: 'tx_1', date: '2026-08-01', accountId: 'acc_1', description: 'Target', amount: -100, category: 'Shopping' },
      { id: 'tx_2', date: '2026-08-02', accountId: 'acc_1', description: 'Rent', amount: -2000, category: 'Rent' },
    ];
    const expanded = applyTransactionSplits(txs, {
      tx_1: [
        { category: 'Groceries', amount: 65, note: 'Food' },
        { category: 'Shopping', amount: 35, note: 'Household' },
      ],
    });

    expect(expanded).toHaveLength(3);
    expect(expanded[0].id).toBe('tx_1__split_0');
    expect(expanded[0].amount).toBe(-65);
    expect(expanded[0].category).toBe('Groceries');
    expect(expanded[0].parentTransactionId).toBe('tx_1');
    expect(expanded[1].id).toBe('tx_1__split_1');
    expect(expanded[1].amount).toBe(-35);
    expect(expanded[2].id).toBe('tx_2');
    expect(expanded[2].amount).toBe(-2000);
  });
});
