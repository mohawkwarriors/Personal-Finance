import { describe, expect, it } from 'vitest';
import { getAccountCategory, isLiabilityAccount } from '../accountClassification';

describe('accountClassification', () => {
  it('classifies Citi Double Cash as credit_card before generic cash matching', () => {
    const acc = { id: 'c1', name: 'Citi Double Cash Card', type: 'account', balance: -640 };
    expect(getAccountCategory(acc, {})).toBe('credit_card');
    expect(isLiabilityAccount(acc, {})).toBe(true);
  });

  it('honors explicit cash classification override on Fidelity CMA', () => {
    const acc = { id: 'fid_cma', name: 'Fidelity Cash Management', type: 'investment', balance: 18_500 };
    expect(getAccountCategory(acc, { fid_cma: 'cash' })).toBe('cash');
    expect(isLiabilityAccount(acc, { fid_cma: 'cash' })).toBe(false);
  });

  it('uses word-boundary matching so substrings like Mirage/Admiral/Auto-Save do not misclassify', () => {
    expect(getAccountCategory({ id: 'a1', name: 'Mirage Checking', type: 'checking', balance: 2000 }, {})).toBe('cash');
    expect(getAccountCategory({ id: 'a2', name: 'Admiral Savings', type: 'savings', balance: 5000 }, {})).toBe('cash');
    expect(getAccountCategory({ id: 'a3', name: 'Auto-Save Vault', type: 'savings', balance: 1500 }, {})).toBe('cash');
    expect(getAccountCategory({ id: 'a4', name: 'Traditional IRA', type: 'investment', balance: 50000 }, {})).toBe('investment_retirement');
    expect(getAccountCategory({ id: 'a5', name: 'Rivian Auto Loan', type: 'loan', balance: -24600 }, {})).toBe('loan_debt');
  });
});
