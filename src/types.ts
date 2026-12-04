export type AppTabId =
  | 'overview'
  | 'networth'
  | 'cash'
  | 'investments'
  | 'retirement'
  | 'spending'
  | 'income'
  | 'rentals'
  | 'goals'
  | 'zakat';

export type AssetType = 'cash' | 'investment' | 'property' | 'crypto' | 'other';
export type LiabilityType = 'mortgage' | 'loan' | 'credit' | 'other';

export interface Asset {
  id: string;
  name: string;
  type: AssetType;
  value: number;
  zakatable: boolean;
  growthRate: number;
  isPlaid?: boolean;
}

export interface Liability {
  id: string;
  name: string;
  type: LiabilityType;
  value: number;
  deductibleFromZakat: boolean;
  isPlaid?: boolean;
}

export interface Transaction {
  id: string;
  name: string;
  amount: number;
  date: string;
  category: string;
}

export interface FinanceData {
  assets: Asset[];
  liabilities: Liability[];
  monthlyIncome: number;
  monthlyExpenses: number;
  anticipatedTaxesYearly: number;
  plaidAccessTokens?: string[];
  transactions?: Transaction[];
  incomeType?: 'single' | 'dual';
  person1Income?: number;
  person2Income?: number;
  person1Label?: string;
  person2Label?: string;
}
