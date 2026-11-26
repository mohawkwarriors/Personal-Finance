import { useState, useEffect } from 'react';
import { FinanceData, Asset, Liability } from '../types';

const STORAGE_KEY = 'finance_tracker_data';

export const defaultFinanceData: FinanceData = {
  assets: [],
  liabilities: [],
  monthlyIncome: 0,
  monthlyExpenses: 0,
  anticipatedTaxesYearly: 0,
};

export function loadFinanceTrackerData(): FinanceData {
  if (typeof window === 'undefined' || !window.localStorage) return defaultFinanceData;
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return defaultFinanceData;
      }
      const safeAssets = Array.isArray(parsed.assets) ? parsed.assets : [];
      const safeLiabilities = Array.isArray(parsed.liabilities)
        ? parsed.liabilities.filter((l: any) => {
            if (!l || typeof l !== 'object') return false;
            const t = String(l.type || '').toLowerCase();
            const n = String(l.name || '').toLowerCase();
            return !(t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage'));
          })
        : [];
      return {
        ...defaultFinanceData,
        ...parsed,
        assets: safeAssets,
        liabilities: safeLiabilities,
        monthlyIncome: Number.isFinite(Number(parsed.monthlyIncome)) ? Number(parsed.monthlyIncome) : 0,
        monthlyExpenses: Number.isFinite(Number(parsed.monthlyExpenses)) ? Number(parsed.monthlyExpenses) : 0,
        anticipatedTaxesYearly: Number.isFinite(Number(parsed.anticipatedTaxesYearly)) ? Number(parsed.anticipatedTaxesYearly) : 0,
      };
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      return defaultFinanceData;
    }
  }
  return defaultFinanceData;
}

export function saveFinanceTrackerData(data: FinanceData) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Failed to save finance tracker data', e);
  }
  fetch('/api/account-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ financeTrackerData: data }),
  }).catch(() => {});
}

export function useFinanceData() {
  const [data, setData] = useState<FinanceData>(() => loadFinanceTrackerData());

  useEffect(() => {
    saveFinanceTrackerData(data);
  }, [data]);

  const addAsset = (asset: Asset) => {
    setData((prev) => ({ ...prev, assets: [...prev.assets, asset] }));
  };

  const removeAsset = (id: string) => {
    setData((prev) => ({ ...prev, assets: prev.assets.filter((a) => a.id !== id) }));
  };

  const addLiability = (liability: Liability) => {
    setData((prev) => ({ ...prev, liabilities: [...prev.liabilities, liability] }));
  };

  const removeLiability = (id: string) => {
    setData((prev) => ({ ...prev, liabilities: prev.liabilities.filter((l) => l.id !== id) }));
  };

  const updateGeneralData = (updates: Partial<Omit<FinanceData, 'assets' | 'liabilities'>>) => {
    setData((prev) => ({ ...prev, ...updates }));
  };

  const addPlaidAccessToken = (token: string) => {
    setData((prev) => ({ 
      ...prev, 
      plaidAccessTokens: [...(prev.plaidAccessTokens || []), token] 
    }));
  };

  const updatePlaidAccounts = (plaidAccounts: any[]) => {
    setData(prev => {
      // Very basic sync: just replace existing Plaid assets/liabilities or add new ones
      const nonPlaidAssets = prev.assets.filter(a => !a.isPlaid);
      const nonPlaidLiabilities = prev.liabilities.filter(l => !l.isPlaid);
      
      const plaidAssets: Asset[] = [];
      const plaidLiabilities: Liability[] = [];

      plaidAccounts.forEach(acc => {
        // Simple mapping
        if (acc.type === 'depository' || acc.type === 'investment' || acc.type === 'brokerage') {
          plaidAssets.push({
            id: acc.account_id,
            name: acc.name,
            type: acc.type === 'depository' ? 'cash' : 'investment',
            value: acc.balances.current || 0,
            zakatable: true, // simplified default
            growthRate: acc.type === 'depository' ? 1 : 7,
            isPlaid: true,
          });
        } else if (acc.type === 'credit' || acc.type === 'loan') {
          plaidLiabilities.push({
            id: acc.account_id,
            name: acc.name,
            type: acc.type === 'credit' ? 'credit' : 'loan',
            value: acc.balances.current || 0,
            deductibleFromZakat: true,
            isPlaid: true,
          });
        }
      });

      return {
        ...prev,
        assets: [...nonPlaidAssets, ...plaidAssets],
        liabilities: [...nonPlaidLiabilities, ...plaidLiabilities]
      };
    });
  };

  const updatePlaidTransactions = (plaidTransactions: any[]) => {
    setData(prev => {
      const mapCategory = (cats: string[]) => {
        if (!cats || cats.length === 0) return 'Needs Review';
        const str = cats.join(' ').toLowerCase();
        if (str.includes('rental') || str.includes('tenant') || str.includes('property manage')) return 'Rental Property Expenses';
        if (str.includes('grocer') || str.includes('supermarket')) return 'Groceries';
        if (str.includes('restaurant') || str.includes('food') || str.includes('drink') || str.includes('dining')) return 'Dining';
        if (str.includes('rent') || str.includes('mortgage') || str.includes('housing')) return 'Rent';
        if (str.includes('car') || str.includes('auto') || str.includes('gas station') || str.includes('service station') || str.includes('fuel') || str.includes('uber') || str.includes('lyft')) return 'Car';
        if (str.includes('util') || str.includes('electric') || str.includes('water')) return 'Utilities';
        if (str.includes('subscri') || str.includes('recurring')) return 'Subscriptions';
        if (str.includes('gas')) return 'Car';
        if (str.includes('entertain') || str.includes('movie') || str.includes('stream')) return 'Entertainment';
        if (str.includes('travel') || str.includes('flight') || str.includes('hotel')) return 'Travel';
        if (str.includes('health') || str.includes('beauty') || str.includes('medical') || str.includes('fitness') || str.includes('gym') || str.includes('salon') || str.includes('spa')) return 'Health / Beauty';
        if (str.includes('tax') || str.includes('irs') || str.includes('ftb')) return 'Taxes';
        if (str.includes('transfer') || str.includes('zelle') || str.includes('venmo')) return 'Transfers';
        if (str.includes('shop') || str.includes('store') || str.includes('cloth')) return 'Shopping';
        return 'Other';
      };

      const formattedTxs = plaidTransactions.map(t => ({
        id: t.transaction_id,
        name: t.name,
        amount: t.amount,
        date: t.date,
        category: mapCategory(t.category)
      }));

      return {
        ...prev,
        transactions: formattedTxs
      };
    });
  };

  return {
    data,
    addAsset,
    removeAsset,
    addLiability,
    removeLiability,
    updateGeneralData,
    addPlaidAccessToken,
    updatePlaidAccounts,
    updatePlaidTransactions,
  };
}
