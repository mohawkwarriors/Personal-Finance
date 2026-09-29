import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useFinanceData } from '../hooks/useFinanceData';
import { calculateFinancials, calculateProjections } from '../lib/financeCalculations';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, Legend } from 'recharts';
import { TrendingUp, Plus, Trash2, Landmark, Wallet, Receipt, TrendingDown, RefreshCw, Coins, Upload, Settings } from 'lucide-react';
import { Asset, Liability } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { motion } from 'motion/react';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';
import clsx from 'clsx';

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 15 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 24 } }
};

type Tab = 'networth' | 'cash' | 'investments' | 'zakat' | 'expenses' | 'income';

export default function FinanceDashboard() {
  const { data, addAsset, removeAsset, addLiability, removeLiability, updateGeneralData, addPlaidAccessToken, updatePlaidAccounts, updatePlaidTransactions } = useFinanceData();
  const financials = calculateFinancials(data);
  const projections = calculateProjections(data, 30);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [simpleFinToken, setSimpleFinToken] = useState('');
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const hasDemoData = useMemo(() => {
    const hasDemoTxs = (data.transactions || []).some(t => {
      const id = t.id || t.transaction_id;
      return id && (id.startsWith('demo-') || id.startsWith('salary') || id.startsWith('t') || id.startsWith('h-') || id.startsWith('seed_') || id.startsWith('tx_'));
    });
    const hasDemoAccs = (data.plaidAccounts || []).some((a: any) => a.account_id && a.account_id.startsWith('demo-'));
    return hasDemoTxs || hasDemoAccs;
  }, [data.transactions, data.plaidAccounts]);

  const incomeType = data.incomeType || 'single';
  const person1Income = data.person1Income !== undefined ? data.person1Income : data.monthlyIncome;
  const person2Income = data.person2Income !== undefined ? data.person2Income : 0;
  const person1Label = data.person1Label || 'Primary Earner';
  const person2Label = data.person2Label || 'Partner Earner';

  const [activeTab, setActiveTab] = useState<Tab>('networth');

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);
  };

  const [expensesRange, setExpensesRange] = useState<'3m' | '6m' | '12m'>('12m');
  const [expensesChartType, setExpensesChartType] = useState<'stacked' | 'total'>('stacked');
  const [expensesCategoryFilter, setExpensesCategoryFilter] = useState<string>('All');

  const [incomeRange, setIncomeRange] = useState<'3m' | '6m' | '12m'>('12m');

  const allDirectDeposits = useMemo(() => {
    if (!data.transactions) return [];
    return data.transactions.filter(t => t.amount > 0);
  }, [data.transactions]);

  const parsedSalaryStreams = useMemo(() => {
    if (!data.transactions || data.transactions.length === 0) return [];
    
    // Filter transactions representing direct deposit salary
    const salaryTxs = data.transactions.filter(t => {
      if (t.amount <= 0) return false;
      const lowerName = t.name.toLowerCase();
      const lowerCat = t.category.toLowerCase();
      return (
        lowerName.includes('payroll') ||
        lowerName.includes('paycheck') ||
        lowerName.includes('salary') ||
        lowerName.includes('direct dep') ||
        lowerName.includes('dir dep') ||
        lowerCat.includes('salary') || 
        lowerCat.includes('payroll')
      );
    });

    if (salaryTxs.length === 0) return [];

    // Group by payor name
    const groupedTxs: Record<string, typeof salaryTxs> = {};
    salaryTxs.forEach(tx => {
      if (!groupedTxs[tx.name]) {
        groupedTxs[tx.name] = [];
      }
      groupedTxs[tx.name].push(tx);
    });

    return Object.entries(groupedTxs).map(([employerName, txs]) => {
      const amounts = txs.map(tx => Math.abs(tx.amount));
      const regularCheckAmount = amounts.reduce((sum, a) => sum + a, 0) / amounts.length;

      let frequency: 'Monthly' | 'Semi-Monthly' | 'Bi-Weekly' | 'Weekly' = 'Semi-Monthly';
      let multiplier = 2;

      if (txs.length >= 2) {
        const sortedDates = txs
          .map(tx => new Date(tx.date).getTime())
          .sort((a, b) => a - b);
        
        const intervals: number[] = [];
        for (let i = 1; i < sortedDates.length; i++) {
          intervals.push((sortedDates[i] - sortedDates[i - 1]) / (1000 * 60 * 60 * 24));
        }
        const avgInterval = intervals.reduce((sum, int) => sum + int, 0) / intervals.length;

        if (avgInterval <= 9) {
          frequency = 'Weekly';
          multiplier = 4.33;
        } else if (avgInterval > 10 && avgInterval <= 16) {
          const monthlyCounts: Record<string, number> = {};
          txs.forEach(tx => {
            const m = tx.date.substring(0, 7);
            monthlyCounts[m] = (monthlyCounts[m] || 0) + 1;
          });
          const maxCounts = Object.values(monthlyCounts);
          const hasThreeCount = maxCounts.some(c => c >= 3);
          if (hasThreeCount) {
            frequency = 'Bi-Weekly';
            multiplier = 26 / 12;
          } else {
            frequency = 'Semi-Monthly';
            multiplier = 2;
          }
        } else {
          frequency = 'Monthly';
          multiplier = 1;
        }
      }

      const estimatedMonthlyNet = regularCheckAmount * multiplier;
      const estimatedYearlyNet = estimatedMonthlyNet * 12;

      return {
        employerName,
        regularCheckAmount,
        frequency,
        multiplier,
        estimatedMonthlyNet,
        estimatedYearlyNet,
        rawDeposits: txs
      };
    }).sort((a, b) => b.estimatedMonthlyNet - a.estimatedMonthlyNet);
  }, [data.transactions]);

  const filteredIncomeData = useMemo(() => {
    if (!data.transactions || data.transactions.length === 0) return { byMonth: [], total: 0 };
    
    const byMo: Record<string, number> = {};
    let total = 0;

    const now = new Date();
    const cutoffDate = new Date();
    if (incomeRange === '3m') {
      cutoffDate.setMonth(now.getMonth() - 2);
    } else if (incomeRange === '6m') {
      cutoffDate.setMonth(now.getMonth() - 5);
    } else {
      cutoffDate.setFullYear(now.getFullYear() - 1);
    }
    const cutoffTime = new Date(cutoffDate.getFullYear(), cutoffDate.getMonth(), 1).getTime();

    data.transactions.forEach(t => {
      const d = new Date(t.date);
      if (d.getTime() < cutoffTime) return;

      // Inflow/Deposit is positive
      if (t.amount > 0) {
        const amt = t.amount;
        total += amt;

        const moStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        byMo[moStr] = (byMo[moStr] || 0) + amt;
      }
    });

    const monthsArray = Object.keys(byMo).sort().map(k => ({ month: k, income: byMo[k] }));

    return { byMonth: monthsArray, total };
  }, [data.transactions, incomeRange]);

  const expensesData = useMemo(() => {
    if (!data.transactions || data.transactions.length === 0) return { byCategory: [], byMonth: [], categories: [], total: 0 };
    
    const byCat: Record<string, number> = {};
    const byMo: Record<string, Record<string, any>> = {};
    let total = 0;

    const now = new Date();
    const cutoffDate = new Date();
    if (expensesRange === '3m') {
      cutoffDate.setMonth(now.getMonth() - 2); // Current month + 2 previous
    } else if (expensesRange === '6m') {
      cutoffDate.setMonth(now.getMonth() - 5);
    } else {
      cutoffDate.setFullYear(now.getFullYear() - 1);
    }
    // Start of the cutoff month
    const cutoffTime = new Date(cutoffDate.getFullYear(), cutoffDate.getMonth(), 1).getTime();

    const uniqueCategories = new Set<string>();

    data.transactions.forEach(t => {
      const d = new Date(t.date);
      if (d.getTime() < cutoffTime) return;

      // Ledger amount: negative is an expense
      if (t.amount < 0) {
        const absVal = Math.abs(t.amount);
        total += absVal;
        byCat[t.category] = (byCat[t.category] || 0) + absVal;

        const moStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (!byMo[moStr]) byMo[moStr] = { month: moStr, spent: 0 };
        byMo[moStr][t.category] = (byMo[moStr][t.category] || 0) + absVal;
        byMo[moStr].spent += absVal;
        
        uniqueCategories.add(t.category);
      }
    });

    const categoryArray = Object.keys(byCat).map(k => ({ name: k, value: byCat[k] })).sort((a,b) => b.value - a.value);
    const monthsArray = Object.keys(byMo).sort().map(k => byMo[k]);

    return { byCategory: categoryArray, byMonth: monthsArray, categories: Array.from(uniqueCategories), total };
  }, [data.transactions, expensesRange]);

  const PIE_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#64748b'];

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const csv = event.target?.result as string;
      const lines = csv.split('\n');
      const parsedTxs = [];
      let totalAmount = 0;

      // Basic parser assuming Date, Description, Amount
      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;

        const cols = lines[i].split(',');
        if (cols.length >= 3) {
          const date = cols[0].replace(/"/g, '').trim();
          const name = cols[1].replace(/"/g, '').trim();
          let amountStr = cols[2].replace(/"/g, '').trim();
          
          // Try to handle currency symbols if present
          amountStr = amountStr.replace(/[^0-9.-]+/g,"");
          const amount = parseFloat(amountStr);

          // Only add valid numbers, standardizing the format
          if (!isNaN(amount) && date.length >= 8) {
            parsedTxs.push({
              transaction_id: uuidv4(),
              account_id: 'local-csv-import',
              date: date,
              name: name,
              amount: amount, // Positive typically means expense in some bank CSVs, we keep it as is
              category: ['Imported']
            });
            totalAmount += amount;
          }
        }
      }

      if (parsedTxs.length > 0) {
        // Find if we have a local import account, if not create one
        let accountId = 'local-csv-import';
        const existingAcc = data.assets.find(a => a.id === accountId);
        
        if (!existingAcc) {
          // create a dummy account to represent imported csv cash
          addAsset({
            id: accountId,
            name: 'Local CSV Imports',
            type: 'cash',
            value: totalAmount > 0 ? totalAmount : 0,
            zakatable: true,
            growthRate: 0
          });
        }
        
        // Merge existing with new
        const existingAsPlaidFormat = (data.transactions || []).map((t: any) => ({
          transaction_id: t.id,
          name: t.name,
          amount: t.amount,
          date: t.date,
          category: [t.category]
        }));
        
        updatePlaidTransactions([...existingAsPlaidFormat, ...parsedTxs]);
      }
      
      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleSimpleFinSubmit = async () => {
    try {
      setSettingsError(null);
      setIsSyncing(true);
      
      const res = await fetch('/api/simplefin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setup_token: simpleFinToken })
      });
      const json = await res.json();
      
      if (json.access_url) {
        addPlaidAccessToken(json.access_url); // Reusing the same storage array for convenience
        await syncSimpleFIN(json.access_url);
        setIsSettingsOpen(false);
        setSimpleFinToken('');
      } else {
        setSettingsError(json.error || 'Failed to connect SimpleFIN');
      }
    } catch (err: any) {
      setSettingsError(err.message || 'Network error');
    } finally {
      setIsSyncing(false);
    }
  };

  const syncSimpleFIN = async (accessUrl?: string) => {
    setIsSyncing(true);
    try {
      const urls = accessUrl ? [accessUrl] : data.plaidAccessTokens || [];
      const allAccounts: any[] = [];
      const allTransactions: any[] = [];

      for (const url of urls) {
        const now = new Date();
        const start = new Date();
        start.setFullYear(now.getFullYear() - 1);
        
        const startSec = Math.floor(start.getTime() / 1000);
        const endSec = Math.floor(now.getTime() / 1000);

        const res = await fetch('/api/simplefin/data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            access_url: url,
            start_date: startSec.toString(),
            end_date: endSec.toString()
          })
        });
        
        const json = await res.json();
        if (json.accounts) {
          json.accounts.forEach((acc: any) => {
            allAccounts.push({
              account_id: acc.id,
              name: `${acc.org?.name ? acc.org.name + ' - ' : ''}${acc.name}`,
              type: 'depository',
              balances: {
                current: parseFloat(acc.balance || '0')
              }
            });

            if (acc.transactions) {
              acc.transactions.forEach((t: any) => {
                const date = new Date(parseInt(t.posted) * 1000);
                allTransactions.push({
                  transaction_id: t.id,
                  account_id: acc.id,
                  date: date.toISOString().split('T')[0],
                  name: t.payee || t.description || 'Unknown',
                  // SimpleFIN has negative for expenses, positive for income.
                  // App uses positive for expenses, negative for income.
                  amount: -parseFloat(t.amount || '0'),
                  category: ['Imported']
                });
              });
            }
          });
        }
      }

      if (allAccounts.length > 0) updatePlaidAccounts(allAccounts);
      if (allTransactions.length > 0) updatePlaidTransactions(allTransactions);

    } catch (err) {
      console.error('Failed to sync SimpleFIN', err);
    } finally {
      setIsSyncing(false);
    }
  };

  // Sync on mount if URLs exist
  useEffect(() => {
    if (data.plaidAccessTokens && data.plaidAccessTokens.length > 0) {
      syncSimpleFIN();
    }
  }, []);

  const loadDemoBankData = () => {
    const mockAccounts = [
      { account_id: 'demo-chk', name: 'Checking Account', type: 'depository', balances: { current: 12400 } },
      { account_id: 'demo-inv', name: 'Index Fund Portfolio', type: 'investment', balances: { current: 85000 } },
      { account_id: 'demo-cred', name: 'Credit Card', type: 'credit', balances: { current: 2350 } }
    ];
    updatePlaidAccounts(mockAccounts);

    const now = new Date();
    const d1 = now.toISOString();
    
    const d2 = new Date();
    d2.setDate(now.getDate() - 15);
    const d2Str = d2.toISOString();

    const d3 = new Date();
    d3.setMonth(now.getMonth() - 1);
    const d3Str = d3.toISOString();

    const mockTransactions = [
      { transaction_id: 't1', name: 'Whole Foods', amount: -125.50, date: d1.split('T')[0], category: ['Groceries'] },
      { transaction_id: 't2', name: 'Con Edison', amount: -85.00, date: d1.split('T')[0], category: ['Utilities'] },
      { transaction_id: 't3', name: 'Starbucks', amount: -8.40, date: d1.split('T')[0], category: ['Restaurants'] },
      { transaction_id: 't4', name: 'Amazon', amount: -89.99, date: d2Str.split('T')[0], category: ['Shopping'] },
      { transaction_id: 't5', name: 'Verizon', amount: -65.00, date: d2Str.split('T')[0], category: ['Bills'] },
      { transaction_id: 't6', name: 'Property Management', amount: -2100.00, date: d3Str.split('T')[0], category: ['Rent'] },
      { transaction_id: 't7', name: 'Uber Eats', amount: -45.00, date: d3Str.split('T')[0], category: ['Restaurants'] },
      { transaction_id: 't8', name: 'Trader Joe\'s', amount: -95.20, date: d3Str.split('T')[0], category: ['Groceries'] },
    ];

    // Programmatically generate 12 months of W-2 salary direct deposits (semi-monthly, twice per month on the 10th and 25th)
    for (let i = 0; i < 12; i++) {
      const date1 = new Date(now.getFullYear(), now.getMonth() - i, 10);
      const date2 = new Date(now.getFullYear(), now.getMonth() - i, 25);
      
      if (date1.getTime() <= now.getTime()) {
        mockTransactions.push({
          transaction_id: `salary-1-${i}`,
          name: 'SUPERTECH CORP PAYROLL DIRECT DEPOSIT',
          amount: 3450.00, // Positive indicates credit/income
          date: date1.toISOString().split('T')[0],
          category: ['Salary']
        });
      }
      if (date2.getTime() <= now.getTime()) {
        mockTransactions.push({
          transaction_id: `salary-2-${i}`,
          name: 'SUPERTECH CORP PAYROLL DIRECT DEPOSIT',
          amount: 3450.00, // Positive indicates credit/income
          date: date2.toISOString().split('T')[0],
          category: ['Salary']
        });
      }

      // Also generate matching historical expenses so the monthly trend bar chart looks fully populated
      const expDate = new Date(now.getFullYear(), now.getMonth() - i, 5);
      if (expDate.getTime() <= now.getTime() && i > 0) { // Skip current month so we don't duplicate t1-t8
        mockTransactions.push({
          transaction_id: `h-rent-${i}`,
          name: 'Property Management',
          amount: -2100.00,
          date: expDate.toISOString().split('T')[0],
          category: ['Rent']
        });
        mockTransactions.push({
          transaction_id: `h-groceries-${i}`,
          name: 'Whole Foods',
          amount: -(Math.floor(Math.random() * 80) + 120),
          date: expDate.toISOString().split('T')[0],
          category: ['Groceries']
        });
        mockTransactions.push({
          transaction_id: `h-util-${i}`,
          name: 'Con Edison',
          amount: -(Math.floor(Math.random() * 40) + 70),
          date: expDate.toISOString().split('T')[0],
          category: ['Utilities']
        });
        mockTransactions.push({
          transaction_id: `h-restaurants-${i}`,
          name: 'Starbucks / Restaurants',
          amount: -(Math.floor(Math.random() * 50) + 30),
          date: expDate.toISOString().split('T')[0],
          category: ['Restaurants']
        });
      }
    }

    updatePlaidTransactions(mockTransactions);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-stone-300 font-sans p-4 sm:p-8">
      <OfflineIndicator />
      <div className="max-w-7xl mx-auto space-y-8">
        
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
          <div>
            <h1 className="text-xl font-light tracking-widest uppercase text-white">WealthPath <span className="text-emerald-500 font-bold">PRO</span></h1>
            <p className="text-[10px] uppercase tracking-widest text-stone-500 mt-2">Project your financial future and anticipate obligations.</p>
          </div>
          <div className="flex items-center space-x-3 mt-4 sm:mt-0">
            <PWAInstallButton />
            {data.plaidAccessTokens && data.plaidAccessTokens.length > 0 && (
              <button 
                onClick={() => syncSimpleFIN()}
                disabled={isSyncing}
                className="text-[10px] px-4 py-2 border border-stone-800 text-stone-400 rounded hover:text-white uppercase tracking-widest transition-colors flex items-center disabled:opacity-50"
              >
                <RefreshCw size={12} className={`mr-2 ${isSyncing ? 'animate-spin' : ''}`} />
                Sync
              </button>
            )}
            <button 
              onClick={loadDemoBankData}
              className="text-[10px] px-4 py-2 border border-stone-800 text-stone-400 rounded hover:text-white uppercase tracking-widest transition-colors flex items-center"
            >
              Demo Data
            </button>
            <button 
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 border border-stone-800 text-stone-400 rounded hover:text-white transition-colors flex items-center"
              title="Settings & Privacy Setup"
            >
              <Settings size={16} />
            </button>
          </div>
        </header>

        {/* Tab Navigation */}
        <div className="flex gap-8 text-xs font-medium tracking-[0.2em] uppercase border-b border-stone-800 pb-0 overflow-x-auto hide-scrollbar">
          <button onClick={() => setActiveTab('networth')} className={`pb-3 border-b-2 whitespace-nowrap transition-colors ${activeTab === 'networth' ? 'text-white border-emerald-500' : 'text-stone-500 border-transparent hover:text-white'}`}>Net Worth</button>
          <button onClick={() => setActiveTab('cash')} className={`pb-3 border-b-2 whitespace-nowrap transition-colors ${activeTab === 'cash' ? 'text-white border-emerald-500' : 'text-stone-500 border-transparent hover:text-white'}`}>Cash</button>
          <button onClick={() => setActiveTab('investments')} className={`pb-3 border-b-2 whitespace-nowrap transition-colors ${activeTab === 'investments' ? 'text-white border-emerald-500' : 'text-stone-500 border-transparent hover:text-white'}`}>Investments</button>
          <button onClick={() => setActiveTab('income')} className={`pb-3 border-b-2 whitespace-nowrap transition-colors ${activeTab === 'income' ? 'text-white border-emerald-500' : 'text-stone-500 border-transparent hover:text-white'}`}>Income</button>
          <button onClick={() => setActiveTab('expenses')} className={`pb-3 border-b-2 whitespace-nowrap transition-colors ${activeTab === 'expenses' ? 'text-white border-emerald-500' : 'text-stone-500 border-transparent hover:text-white'}`}>Expenses</button>
          <button onClick={() => setActiveTab('zakat')} className={`pb-3 border-b-2 whitespace-nowrap transition-colors ${activeTab === 'zakat' ? 'text-white border-emerald-500' : 'text-stone-500 border-transparent hover:text-white'}`}>Taxes & Zakat</button>
        </div>

        {/* Tab Content */}
        {activeTab === 'networth' && (
          <motion.div 
            key="networth"
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-8"
          >
            <motion.div 
              variants={containerVariants}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <MetricCard 
                title="Net Worth" 
                value={formatCurrency(financials.netWorth)} 
                icon={<Landmark className="text-emerald-500" size={18}/>} 
                subtitle={`Assets: ${formatCurrency(financials.totalAssets)}`}
              />
              <MetricCard 
                title="Total Liabilities" 
                value={formatCurrency(financials.totalLiabilities)} 
                icon={<TrendingDown className="text-stone-500" size={18}/>} 
                subtitle="All combined debts"
              />
              <MetricCard 
                title="Annual Savings" 
                value={formatCurrency(financials.annualSavings)} 
                icon={<TrendingUp className="text-emerald-500" size={18}/>}
                subtitle="Income - Exp - Tax - Zakat"
              />
              <MetricCard 
                title="Monthly Cashflow" 
                value={formatCurrency(data.monthlyIncome - data.monthlyExpenses)} 
                icon={<Wallet className="text-emerald-500" size={18}/>}
                subtitle="Income - Expenses"
              />
            </motion.div>

            <motion.div 
              variants={itemVariants}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              <div className="lg:col-span-1 space-y-8">
                <section className="bg-[#141414] p-6 rounded-lg border border-stone-800">
                  <h2 className="text-xs font-medium uppercase tracking-widest text-white mb-4 border-b border-stone-800 pb-3">Monthly Cashflow</h2>
                  <div className="space-y-4">
                    {/* Income Configuration Toggle */}
                    <div>
                      <label className="block text-[10px] uppercase tracking-widest text-stone-500 mb-2">Income Setup</label>
                      <div className="grid grid-cols-2 gap-2 bg-stone-950 p-1 rounded border border-stone-800">
                        <button
                          onClick={() => {
                            const p1 = data.person1Income !== undefined ? data.person1Income : data.monthlyIncome;
                            updateGeneralData({ 
                              incomeType: 'single', 
                              person1Income: p1,
                              monthlyIncome: p1 
                            });
                          }}
                          className={`py-1.5 text-center text-[10px] uppercase tracking-wider font-semibold rounded transition-colors cursor-pointer ${incomeType === 'single' ? 'bg-stone-800 text-white' : 'text-stone-500 hover:text-stone-300'}`}
                        >
                          Single Income
                        </button>
                        <button
                          onClick={() => {
                            const p1 = data.person1Income !== undefined ? data.person1Income : data.monthlyIncome;
                            const p2 = data.person2Income !== undefined ? data.person2Income : 0;
                            updateGeneralData({ 
                              incomeType: 'dual', 
                              person1Income: p1,
                              person2Income: p2,
                              monthlyIncome: p1 + p2 
                            });
                          }}
                          className={`py-1.5 text-center text-[10px] uppercase tracking-wider font-semibold rounded transition-colors cursor-pointer ${incomeType === 'dual' ? 'bg-stone-800 text-white' : 'text-stone-500 hover:text-stone-300'}`}
                        >
                          Dual Income
                        </button>
                      </div>
                    </div>

                    {/* Earner 1 Panel */}
                    <div className="space-y-2 p-3 bg-stone-950/40 rounded border border-stone-900">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] uppercase tracking-widest text-emerald-500 font-bold">
                          {incomeType === 'dual' ? 'Earner 1' : 'Primary Earner'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[9px] uppercase tracking-widest text-stone-600 mb-1">Label</label>
                          <input 
                            type="text" 
                            placeholder="Primary Earner"
                            className="w-full p-2 bg-stone-900 border border-stone-800 rounded text-white text-[11px] focus:outline-none focus:border-stone-600 transition-colors" 
                            value={person1Label} 
                            onChange={e => updateGeneralData({ person1Label: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] uppercase tracking-widest text-stone-600 mb-1">Monthly ($)</label>
                          <input 
                            type="number" 
                            className="w-full p-2 bg-stone-900 border border-stone-800 rounded text-white text-xs font-mono focus:outline-none focus:border-stone-600 transition-colors" 
                            value={person1Income || ''} 
                            onChange={e => {
                              const val = Number(e.target.value);
                              updateGeneralData({ 
                                person1Income: val,
                                monthlyIncome: incomeType === 'single' ? val : val + person2Income
                              });
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Earner 2 Panel (Conditional) */}
                    {incomeType === 'dual' && (
                      <div className="space-y-2 p-3 bg-stone-950/40 rounded border border-stone-900">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] uppercase tracking-widest text-teal-500 font-bold">Earner 2</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[9px] uppercase tracking-widest text-stone-600 mb-1">Label</label>
                            <input 
                              type="text" 
                              placeholder="Partner Earner"
                              className="w-full p-2 bg-stone-900 border border-stone-800 rounded text-white text-[11px] focus:outline-none focus:border-stone-600 transition-colors" 
                              value={person2Label} 
                              onChange={e => updateGeneralData({ person2Label: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] uppercase tracking-widest text-stone-600 mb-1">Monthly ($)</label>
                            <input 
                              type="number" 
                              className="w-full p-2 bg-stone-900 border border-stone-800 rounded text-white text-xs font-mono focus:outline-none focus:border-stone-600 transition-colors" 
                              value={person2Income || ''} 
                              onChange={e => {
                                const val = Number(e.target.value);
                                updateGeneralData({ 
                                  person2Income: val,
                                  monthlyIncome: person1Income + val
                                });
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Expenses Field */}
                    <div>
                      <label className="block text-[10px] uppercase tracking-widest text-stone-500 mb-2">Monthly Expenses ($)</label>
                      <input 
                        type="number" 
                        className="w-full p-2.5 bg-stone-900 border border-stone-800 rounded text-white text-xs font-mono focus:outline-none focus:border-stone-500 transition-colors" 
                        value={data.monthlyExpenses || ''} 
                        onChange={e => updateGeneralData({ monthlyExpenses: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </section>
                <LiabilitiesSection data={data} addLiability={addLiability} removeLiability={removeLiability} formatCurrency={formatCurrency} />
              </div>
              <div className="lg:col-span-2 space-y-8">
                <section className="bg-[#141414] p-6 rounded-lg border border-stone-800">
                  <h2 className="text-xs font-medium uppercase tracking-widest text-white mb-6 border-b border-stone-800 pb-3">30-Year Wealth Projection</h2>
                  <div className="h-80 w-full mt-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={projections} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorNetWorth" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="year" stroke="#78716c" fontSize={10} tickLine={false} axisLine={false} />
                        <YAxis 
                          stroke="#78716c" 
                          fontSize={10} 
                          tickLine={false} 
                          axisLine={false} 
                          tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                        />
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#292524" />
                        <Tooltip 
                          formatter={(value: number) => formatCurrency(value)}
                          contentStyle={{ backgroundColor: '#1c1917', borderRadius: '4px', border: '1px solid #292524', color: '#fff', fontSize: '12px' }}
                          itemStyle={{ color: '#10b981' }}
                        />
                        <Area type="monotone" dataKey="netWorth" name="Net Worth" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorNetWorth)" isAnimationActive={true} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-[10px] text-stone-500 mt-6 text-center uppercase tracking-wider">
                    Projects asset growth and assumes savings (income - expenses - taxes - zakat) are accumulated as cash.
                  </p>
                </section>
              </div>
            </motion.div>
          </motion.div>
        )}

        {activeTab === 'cash' && (
          <motion.div 
            key="cash"
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-8"
          >
            <motion.div 
              variants={containerVariants}
              className="grid grid-cols-1 md:grid-cols-3 gap-4"
            >
              <MetricCard 
                title="Total Cash & Liquid" 
                value={formatCurrency(data.assets.filter(a => a.type === 'cash').reduce((sum, a) => sum + a.value, 0))} 
                icon={<Wallet className="text-emerald-500" size={18}/>} 
                subtitle="Liquid Assets" 
              />
            </motion.div>
            <motion.div 
              variants={itemVariants}
              className="grid grid-cols-1 gap-8"
            >
              <AssetsSection 
                title="Cash & Bank Accounts"
                filter={(a: Asset) => a.type === 'cash'} 
                defaultType="cash"
                data={data} addAsset={addAsset} removeAsset={removeAsset} formatCurrency={formatCurrency} 
              />
            </motion.div>
          </motion.div>
        )}

        {activeTab === 'investments' && (
          <motion.div 
            key="investments"
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-8"
          >
            <motion.div 
              variants={containerVariants}
              className="grid grid-cols-1 md:grid-cols-3 gap-4"
            >
              <MetricCard 
                title="Total Investments" 
                value={formatCurrency(data.assets.filter(a => a.type !== 'cash').reduce((sum, a) => sum + a.value, 0))} 
                icon={<TrendingUp className="text-emerald-500" size={18}/>} 
                subtitle="Property, Crypto, Market" 
              />
            </motion.div>
            <motion.div 
              variants={itemVariants}
              className="grid grid-cols-1 gap-8"
            >
              <AssetsSection 
                title="Investment Portfolio"
                filter={(a: Asset) => a.type !== 'cash'} 
                defaultType="investment"
                data={data} addAsset={addAsset} removeAsset={removeAsset} formatCurrency={formatCurrency} 
              />
            </motion.div>
          </motion.div>
        )}

        {activeTab === 'zakat' && (
          <motion.div 
            key="zakat"
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-8"
          >
            <motion.div 
              variants={containerVariants}
              className="grid grid-cols-1 md:grid-cols-3 gap-4"
            >
              <MetricCard 
                title="Est. Annual Zakat" 
                value={formatCurrency(financials.annualZakat)} 
                icon={<Landmark className="text-emerald-500" size={18}/>} 
                subtitle="2.5% of net zakatable wealth" 
              />
              <MetricCard 
                title="Net Zakatable Wealth" 
                value={formatCurrency(financials.netZakatableWealth)} 
                icon={<Wallet className="text-emerald-500" size={18}/>} 
                subtitle="Zakatable Assets - Deductible Debt" 
              />
              <MetricCard 
                title="Anticipated Taxes" 
                value={formatCurrency(data.anticipatedTaxesYearly)} 
                icon={<Receipt className="text-stone-500" size={18}/>} 
                subtitle="Yearly estimation" 
              />
            </motion.div>

            <motion.div 
              variants={itemVariants}
              className="grid grid-cols-1 lg:grid-cols-2 gap-8"
            >
              <section className="bg-[#141414] border border-stone-800 p-6 rounded-lg">
                <h2 className="text-xs font-medium uppercase tracking-widest text-white mb-4 border-b border-stone-800 pb-3">Zakat Calculation Breakdown</h2>
                <div className="space-y-4">
                  <div className="flex justify-between">
                     <span className="text-xs text-stone-400">Total Zakatable Assets</span>
                     <span className="text-xs font-mono text-white">{formatCurrency(data.assets.filter(a => a.zakatable).reduce((sum, a) => sum + a.value, 0))}</span>
                  </div>
                  <div className="flex justify-between">
                     <span className="text-xs text-stone-400">Total Deductible Liabilities</span>
                     <span className="text-xs font-mono text-stone-400">-{formatCurrency(data.liabilities.filter(l => l.deductibleFromZakat).reduce((sum, l) => sum + l.value, 0))}</span>
                  </div>
                  <div className="flex justify-between border-t border-stone-800 pt-4">
                     <span className="text-xs text-emerald-500">Net Zakatable Wealth</span>
                     <span className="text-xs font-mono text-emerald-400">{formatCurrency(financials.netZakatableWealth)}</span>
                  </div>
                  <div className="flex justify-between border-t border-stone-800 pt-4">
                     <span className="text-xs text-emerald-500">Zakat Due (2.5%)</span>
                     <div className="text-xs font-mono text-white bg-emerald-600/20 border border-emerald-900 px-3 py-1.5 rounded">{formatCurrency(financials.annualZakat)}</div>
                  </div>
                </div>
              </section>

              <section className="bg-[#141414] border border-stone-800 p-6 rounded-lg">
                <h2 className="text-xs font-medium uppercase tracking-widest text-white mb-4 border-b border-stone-800 pb-3">Taxes Setup</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-stone-500 mb-2">Anticipated Yearly Taxes ($)</label>
                    <input 
                      type="number" 
                      className="w-full p-2.5 bg-stone-900 border border-stone-800 rounded text-white text-xs font-mono focus:outline-none focus:border-stone-500 transition-colors" 
                      value={data.anticipatedTaxesYearly || ''} 
                      onChange={e => updateGeneralData({ anticipatedTaxesYearly: Number(e.target.value) })}
                    />
                  </div>
                  <p className="text-[10px] text-stone-500 leading-relaxed max-w-sm">
                    Enter your total anticipated taxes for the year. This value is used to calculate your true Annual Savings and project your Net Worth over time.
                  </p>
                </div>
              </section>
            </motion.div>
          </motion.div>
        )}

        {activeTab === 'income' && (
          <motion.div 
            key="income"
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-8"
          >
            <motion.div 
              variants={containerVariants}
              className="grid grid-cols-1 md:grid-cols-3 gap-4"
            >
              <MetricCard 
                title="Household Monthly Income" 
                value={formatCurrency(data.monthlyIncome)} 
                icon={<TrendingUp className="text-emerald-500" size={18}/>} 
                subtitle={incomeType === 'dual' ? `${person1Label} + ${person2Label}` : 'Single earner setup'} 
              />
              <MetricCard 
                title="Auto-Detected Payroll" 
                value={formatCurrency(parsedSalaryStreams.reduce((sum, s) => sum + s.estimatedMonthlyNet, 0))} 
                icon={<Wallet className="text-emerald-500" size={18}/>} 
                subtitle={`${parsedSalaryStreams.length} active stream(s) detected`} 
              />
              <MetricCard 
                title="Annualized Net Income" 
                value={formatCurrency(data.monthlyIncome * 12)} 
                icon={<Coins className="text-emerald-400" size={18}/>} 
                subtitle={`Projected annual household net paycheck`} 
              />
            </motion.div>

            {/* Auto-detected Payroll Mapping Panel */}
            {parsedSalaryStreams.length > 0 && (
              <motion.section 
                variants={itemVariants}
                className="bg-emerald-950/10 border border-emerald-900/40 p-6 rounded-lg space-y-4"
              >
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-widest text-emerald-400">Auto-Detected Payroll Streams</h3>
                  <p className="text-[10px] text-stone-400 uppercase tracking-wider mt-1">Directly map recognized direct deposits to your monthly budget configuration</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {parsedSalaryStreams.map((stream, sIdx) => (
                    <div key={sIdx} className="flex flex-col justify-between p-4 rounded bg-stone-950 border border-stone-900 gap-3">
                      <div>
                        <p className="text-xs font-bold text-white uppercase tracking-wider">{stream.employerName}</p>
                        <p className="text-xs text-stone-400 mt-1">
                          Avg. <span className="text-emerald-400 font-mono font-medium">{formatCurrency(stream.regularCheckAmount)}</span> per paycheck on a <span className="font-medium uppercase text-[10px] tracking-wide bg-stone-850 text-stone-300 px-1.5 py-0.5 rounded">{stream.frequency}</span> schedule.
                        </p>
                        <p className="text-[10px] text-stone-500 mt-1">
                          Calculated Monthly Income: <strong className="text-white font-mono font-medium">{formatCurrency(stream.estimatedMonthlyNet)}</strong>
                        </p>
                      </div>
                      
                      <div className="flex gap-2 pt-2 border-t border-stone-900/60">
                        {incomeType === 'single' ? (
                          <button 
                            onClick={() => {
                              const amt = Math.round(stream.estimatedMonthlyNet);
                              updateGeneralData({ 
                                person1Income: amt,
                                monthlyIncome: amt 
                              });
                            }}
                            className="text-[9px] px-3 py-1.5 bg-emerald-600/10 hover:bg-emerald-600/20 active:bg-emerald-600/30 border border-emerald-500/50 hover:border-emerald-500 text-emerald-400 font-semibold rounded uppercase tracking-wider transition-colors cursor-pointer w-full text-center"
                          >
                            Apply to {person1Label}
                          </button>
                        ) : (
                          <>
                            <button 
                              onClick={() => {
                                const amt = Math.round(stream.estimatedMonthlyNet);
                                updateGeneralData({ 
                                  person1Income: amt,
                                  monthlyIncome: amt + person2Income
                                });
                              }}
                              className="text-[9px] px-3 py-1.5 bg-emerald-600/10 hover:bg-emerald-600/20 active:bg-emerald-600/30 border border-emerald-500/50 hover:border-emerald-500 text-emerald-400 font-semibold rounded uppercase tracking-wider transition-colors cursor-pointer flex-1 text-center"
                            >
                              Apply to {person1Label}
                            </button>
                            <button 
                              onClick={() => {
                                const amt = Math.round(stream.estimatedMonthlyNet);
                                updateGeneralData({ 
                                  person2Income: amt,
                                  monthlyIncome: person1Income + amt
                                });
                              }}
                              className="text-[9px] px-3 py-1.5 bg-teal-600/10 hover:bg-teal-600/20 active:bg-teal-600/30 border border-teal-500/50 hover:border-teal-500 text-teal-400 font-semibold rounded uppercase tracking-wider transition-colors cursor-pointer flex-1 text-center"
                            >
                              Apply to {person2Label}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.section>
            )}

            <motion.div 
              variants={itemVariants}
              className={`grid grid-cols-1 ${incomeType === 'dual' ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} gap-8`}
            >
              {/* Income History Chart */}
              <section className="bg-[#141414] border border-stone-800 p-6 rounded-lg">
                <div className="flex justify-between items-center w-full border-b border-stone-800 pb-3 mb-4">
                  <h2 className="text-xs font-medium uppercase tracking-widest text-white">Monthly Cash Inflow</h2>
                  <div className="flex space-x-2">
                    <button onClick={() => setIncomeRange('3m')} className={`text-[10px] px-2 py-1 rounded uppercase tracking-widest transition-colors cursor-pointer ${incomeRange === '3m' ? 'bg-stone-800 text-white' : 'text-stone-500 hover:text-white'}`}>3M</button>
                    <button onClick={() => setIncomeRange('6m')} className={`text-[10px] px-2 py-1 rounded uppercase tracking-widest transition-colors cursor-pointer ${incomeRange === '6m' ? 'bg-stone-800 text-white' : 'text-stone-500 hover:text-white'}`}>6M</button>
                    <button onClick={() => setIncomeRange('12m')} className={`text-[10px] px-2 py-1 rounded uppercase tracking-widest transition-colors cursor-pointer ${incomeRange === '12m' ? 'bg-stone-800 text-white' : 'text-stone-500 hover:text-white'}`}>1Y</button>
                  </div>
                </div>

                {filteredIncomeData.byMonth.length > 0 ? (
                  <div className="w-full h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={filteredIncomeData.byMonth}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#292524" vertical={false} />
                        <XAxis dataKey="month" stroke="#78716c" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(val: string) => {
                          const [year, month] = val.split('-');
                          const date = new Date(parseInt(year), parseInt(month) - 1);
                          return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                        }} />
                        <YAxis stroke="#78716c" fontSize={10} tickLine={false} axisLine={false} tickFormatter={val => `$${val}`} />
                        <Tooltip cursor={{ fill: '#1A1A1A' }} formatter={(val: number) => formatCurrency(val)} contentStyle={{ backgroundColor: '#1C1C1C', borderColor: '#292524', color: '#fff', fontSize: '10px' }} />
                        <Bar dataKey="income" name="Total Deposits" fill="#10b981" radius={[10, 10, 0, 0]} isAnimationActive={true} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="w-full h-64 flex items-center justify-center text-xs text-stone-500 tracking-widest uppercase">No direct deposit data</div>
                )}
              </section>

              {/* Household Income Split (Conditional) */}
              {incomeType === 'dual' && (
                <section className="bg-[#141414] border border-stone-800 p-6 rounded-lg flex flex-col justify-between">
                  <div>
                    <h2 className="text-xs font-medium uppercase tracking-widest text-white border-b border-stone-800 pb-3 mb-4">Household Income Split</h2>
                    <p className="text-[10px] text-stone-500 uppercase tracking-wider mb-6">Visualizing earner contributions to combined income</p>
                    
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-emerald-400 font-semibold uppercase tracking-wider">{person1Label}</span>
                          <span className="font-mono text-white">
                            {formatCurrency(person1Income)}{' '}
                            <span className="text-stone-500 font-normal">
                              ({Math.round((person1Income / (data.monthlyIncome || 1)) * 100)}%)
                            </span>
                          </span>
                        </div>
                        <div className="w-full bg-stone-950 h-2 rounded overflow-hidden">
                          <div 
                            className="bg-emerald-500 h-full rounded transition-all duration-500" 
                            style={{ width: `${Math.round((person1Income / (data.monthlyIncome || 1)) * 100)}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-teal-400 font-semibold uppercase tracking-wider">{person2Label}</span>
                          <span className="font-mono text-white">
                            {formatCurrency(person2Income)}{' '}
                            <span className="text-stone-500 font-normal">
                              ({Math.round((person2Income / (data.monthlyIncome || 1)) * 100)}%)
                            </span>
                          </span>
                        </div>
                        <div className="w-full bg-stone-950 h-2 rounded overflow-hidden">
                          <div 
                            className="bg-teal-500 h-full rounded transition-all duration-500" 
                            style={{ width: `${Math.round((person2Income / (data.monthlyIncome || 1)) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="border-t border-stone-800 pt-4 mt-6 flex justify-between items-center text-xs">
                    <span className="text-stone-400 uppercase tracking-widest text-[10px]">Total Household Income</span>
                    <span className="font-mono font-bold text-emerald-400 text-sm">{formatCurrency(data.monthlyIncome)}/mo</span>
                  </div>
                </section>
              )}

              {/* Direct Deposits List */}
              <section className="bg-[#141414] border border-stone-800 p-6 rounded-lg">
                <h2 className="text-xs font-medium uppercase tracking-widest text-white w-full border-b border-stone-800 pb-3 mb-4">Direct Deposits & Credits</h2>
                {allDirectDeposits.length > 0 ? (
                  <div className="space-y-4 max-h-72 overflow-y-auto pr-2 hide-scrollbar">
                    {allDirectDeposits.slice().sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((tx, idx) => (
                      <motion.div 
                        key={idx} 
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        className="flex justify-between items-center bg-[#1A1A1A] border border-stone-800 p-3 rounded"
                      >
                        <div>
                          <p className="text-xs text-white uppercase tracking-wider">{tx.name}</p>
                          <p className="text-[10px] text-stone-500 tracking-widest">{tx.date} • {tx.category}</p>
                        </div>
                        <div className="text-xs font-mono text-emerald-400">
                          +{formatCurrency(Math.abs(tx.amount))}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="w-full h-72 flex items-center justify-center text-xs text-stone-500 tracking-widest uppercase">No incoming transactions detected</div>
                )}
              </section>
            </motion.div>
          </motion.div>
        )}

        {activeTab === 'expenses' && (
          <motion.div 
            key="expenses"
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-8"
          >
            <motion.div 
              variants={itemVariants}
              className="grid grid-cols-1 md:grid-cols-2 gap-8"
            >
              {/* Expenses by Category Section */}
              <section className="bg-[#141414] border border-stone-800 p-6 rounded-lg flex flex-col items-center">
                <h2 className="text-xs font-medium uppercase tracking-widest text-white w-full border-b border-stone-800 pb-3 mb-4">Expenses by Category</h2>
                {expensesData.byCategory.length > 0 ? (
                  <>
                    {/* MOBILE VIEW: Categories with horizontal bars + horizontal breakdown bar */}
                    <div className="block md:hidden w-full flex flex-col items-center gap-4">
                      {/* Categories at Top: 2-column side by side arrangement */}
                      <div className="w-full grid grid-cols-2 gap-2 text-xs">
                        {expensesData.byCategory.map((entry, index) => {
                          const total = expensesData.byCategory.reduce((acc, curr) => acc + curr.value, 0);
                          const pct = total > 0 ? (entry.value / total) * 100 : 0;
                          return (
                            <div key={entry.name} className="flex flex-col justify-center p-2 rounded bg-[#1C1C1C] border border-stone-800 gap-1 min-w-0">
                              <div className="flex items-center gap-2 min-w-0 w-full">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }} />
                                <span className="text-stone-300 font-medium truncate">{entry.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5 pl-4.5">
                                <span className="font-semibold text-white text-xs whitespace-nowrap">{formatCurrency(entry.value)}</span>
                                <span className="text-[10px] text-stone-400 font-mono">({pct.toFixed(0)}%)</span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-[#292524] overflow-hidden mt-1">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{ width: `${Math.min(100, Math.max(3, pct))}%`, backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Horizontal Breakdown Bar like Total Assets */}
                      <div className="w-full flex flex-col gap-1.5">
                        <div className="w-full h-8 sm:h-9 rounded-xl overflow-hidden flex bg-[#1C1C1C] gap-0.5 p-0.5 border border-stone-800">
                          {expensesData.byCategory.map((entry, index) => {
                            const total = expensesData.byCategory.reduce((acc, curr) => acc + curr.value, 0);
                            const pct = total > 0 ? (entry.value / total) * 100 : 0;
                            return (
                              <div
                                key={entry.name}
                                style={{ width: `${pct}%`, backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }}
                                className="h-full transition-all relative flex items-center justify-center overflow-hidden rounded-sm hover:brightness-110 cursor-pointer"
                                title={`${entry.name}: ${formatCurrency(entry.value)} (${pct.toFixed(0)}%)`}
                              >
                                {pct > 14 && (
                                  <span className="text-[9px] font-bold text-white drop-shadow truncate px-0.5">
                                    {pct.toFixed(0)}%
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-stone-400 px-1">
                          <span>Horizontal Expense Breakdown</span>
                          <span className="font-mono text-stone-200">
                            {formatCurrency(expensesData.byCategory.reduce((acc, curr) => acc + curr.value, 0))} Total
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* NON-MOBILE VIEW: Categories on LEFT (Single Column) + Classic Recharts Pie Chart on RIGHT */}
                    <div className="hidden md:flex w-full flex-row items-center justify-between gap-6">
                      {/* Categories on Left: Single Column List */}
                      <div className="w-1/2 flex flex-col gap-2 text-xs">
                        {expensesData.byCategory.map((entry, index) => {
                          const total = expensesData.byCategory.reduce((acc, curr) => acc + curr.value, 0);
                          const pct = total > 0 ? (entry.value / total) * 100 : 0;
                          return (
                            <div key={entry.name} className="flex items-center justify-between p-2.5 rounded-xl bg-[#1C1C1C] border border-stone-800 min-w-0 gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }} />
                                <span className="text-stone-300 font-medium truncate">{entry.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="font-semibold text-white text-xs whitespace-nowrap">{formatCurrency(entry.value)}</span>
                                <span className="text-[10px] text-stone-400 font-mono">({pct.toFixed(0)}%)</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Pie graph on the Right */}
                      <div className="w-1/2 h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={expensesData.byCategory}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              innerRadius={60}
                              outerRadius={90}
                              paddingAngle={5}
                              isAnimationActive={true}
                            >
                              {expensesData.byCategory.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(val: number) => formatCurrency(val)}
                              contentStyle={{ backgroundColor: '#1C1C1C', borderColor: '#292524', color: '#fff', fontSize: '10px' }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="w-full h-72 flex items-center justify-center text-xs text-stone-500 tracking-widest uppercase">No transaction data</div>
                )}
              </section>

              {/* Transactions List */}
              <section className="bg-[#141414] border border-stone-800 p-6 rounded-lg">
                <h2 className="text-xs font-medium uppercase tracking-widest text-white w-full border-b border-stone-800 pb-3 mb-4">Recent Transactions</h2>
                {data.transactions && data.transactions.length > 0 ? (
                  <div className="space-y-4 max-h-72 overflow-y-auto pr-2 hide-scrollbar">
                    {data.transactions.slice().sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((tx, idx) => (
                      <motion.div 
                        key={idx} 
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(idx * 0.05, 0.5) }}
                        className="flex justify-between items-center bg-[#1A1A1A] border border-stone-800 p-3 rounded"
                      >
                        <div>
                           <p className="text-xs text-white uppercase tracking-wider">{tx.name}</p>
                           <p className="text-[10px] text-stone-500 tracking-widest">{tx.date} • {tx.category}</p>
                        </div>
                        <div className="text-xs font-mono text-emerald-500">
                          {formatCurrency(tx.amount)}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="w-full h-72 flex items-center justify-center text-xs text-stone-500 tracking-widest uppercase">No transaction data</div>
                )}
              </section>
            </motion.div>

            {/* Monthly Trend Bar Chart */}
            <motion.section 
              variants={itemVariants}
              className="bg-[#141414] border border-stone-800 p-6 rounded-lg"
            >
              <div className="flex justify-between items-center w-full border-b border-stone-800 pb-3 mb-4">
                <h2 className="text-xs font-medium uppercase tracking-widest text-white">Monthly Spending Trend</h2>
                <div className="flex items-center space-x-6">
                  <select 
                    value={expensesCategoryFilter} 
                    onChange={e => setExpensesCategoryFilter(e.target.value)}
                    className="bg-[#141414] text-[10px] uppercase tracking-widest text-stone-400 border border-stone-800 rounded px-2 py-1 outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="All">All Categories</option>
                    {expensesData.categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>

                  {expensesCategoryFilter === 'All' && (
                    <div className="flex space-x-2 border-l border-stone-800 pl-6">
                      <button onClick={() => setExpensesChartType('stacked')} className={`text-[10px] px-2 py-1 rounded uppercase tracking-widest transition-colors cursor-pointer ${expensesChartType === 'stacked' ? 'bg-emerald-600/20 text-emerald-500' : 'text-stone-500 hover:text-white'}`}>Category</button>
                      <button onClick={() => setExpensesChartType('total')} className={`text-[10px] px-2 py-1 rounded uppercase tracking-widest transition-colors cursor-pointer ${expensesChartType === 'total' ? 'bg-emerald-600/20 text-emerald-500' : 'text-stone-500 hover:text-white'}`}>Total</button>
                    </div>
                  )}
                  <div className="flex space-x-2 border-l border-stone-800 pl-6">
                    <button onClick={() => setExpensesRange('3m')} className={`text-[10px] px-2 py-1 rounded uppercase tracking-widest transition-colors cursor-pointer ${expensesRange === '3m' ? 'bg-stone-800 text-white' : 'text-stone-500 hover:text-white'}`}>3M</button>
                    <button onClick={() => setExpensesRange('6m')} className={`text-[10px] px-2 py-1 rounded uppercase tracking-widest transition-colors cursor-pointer ${expensesRange === '6m' ? 'bg-stone-800 text-white' : 'text-stone-500 hover:text-white'}`}>6M</button>
                    <button onClick={() => setExpensesRange('12m')} className={`text-[10px] px-2 py-1 rounded uppercase tracking-widest transition-colors cursor-pointer ${expensesRange === '12m' ? 'bg-stone-800 text-white' : 'text-stone-500 hover:text-white'}`}>1Y</button>
                  </div>
                </div>
              </div>
              {expensesData.byMonth.length > 0 ? (
                <div className="w-full h-64">
                   <ResponsiveContainer width="100%" height="100%">
                     <BarChart data={expensesData.byMonth}>
                       <CartesianGrid strokeDasharray="3 3" stroke="#292524" vertical={false} />
                       <XAxis dataKey="month" stroke="#78716c" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(val: string) => {
                         const [year, month] = val.split('-');
                         const date = new Date(parseInt(year), parseInt(month) - 1);
                         return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                       }} />
                       <YAxis stroke="#78716c" fontSize={10} tickLine={false} axisLine={false} tickFormatter={val => `$${val}`} />
                       <Tooltip cursor={{ fill: '#1A1A1A' }} formatter={(val: number) => formatCurrency(val)} contentStyle={{ backgroundColor: '#1C1C1C', borderColor: '#292524', color: '#fff', fontSize: '10px' }} />
                       {expensesCategoryFilter !== 'All' ? (
                         <Bar dataKey={expensesCategoryFilter} name={expensesCategoryFilter} fill={PIE_COLORS[expensesData.categories.indexOf(expensesCategoryFilter) % PIE_COLORS.length] || "#10b981"} radius={[10, 10, 0, 0]} isAnimationActive={true} />
                       ) : expensesChartType === 'stacked' ? (
                         <>
                           <Legend iconType="circle" wrapperStyle={{ fontSize: '10px', color: '#a8a29e' }} />
                           {expensesData.categories.map((cat, idx) => (
                             <Bar key={cat} dataKey={cat} stackId="a" fill={PIE_COLORS[idx % PIE_COLORS.length]} radius={[6, 6, 0, 0]} isAnimationActive={true} />
                           ))}
                         </>
                       ) : (
                         <Bar dataKey="spent" name="Total Spent" fill="#10b981" radius={[10, 10, 0, 0]} isAnimationActive={true} />
                       )}
                     </BarChart>
                   </ResponsiveContainer>
                </div>
              ) : (
                <div className="w-full h-64 flex items-center justify-center text-xs text-stone-500 tracking-widest uppercase">No transaction data</div>
              )}
            </motion.section>
          </motion.div>
        )}
      </div>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#0f0f0f] border border-stone-800 rounded-lg w-full max-w-md p-6 shadow-2xl relative">
            <h2 className="text-sm uppercase tracking-widest text-emerald-500 mb-6 pb-2 border-b border-stone-800">Configuration & Privacy</h2>
            
            <button 
              onClick={() => setIsSettingsOpen(false)}
              className="absolute top-4 right-4 text-stone-500 hover:text-white"
            >
              ✕
            </button>

            <div className="space-y-8">
              {/* SimpleFIN Connect */}
              <div className="space-y-3">
                <h3 className="text-xs uppercase tracking-widest text-stone-400">SimpleFIN Bridge Integration</h3>
                <p className="text-[10px] text-stone-500 leading-relaxed">
                  SimpleFIN Bridge is a privacy-first connection to your bank. Generate a Setup Token at <a href="https://bridge.simplefin.org/" target="_blank" className="text-emerald-500 hover:underline">bridge.simplefin.org</a>.
                </p>
                <div className="flex flex-col space-y-2">
                  <input
                    type="password"
                    placeholder="Enter SimpleFIN Setup Token"
                    className="w-full text-xs p-3 bg-[#141414] border border-stone-800 rounded text-white focus:outline-none focus:border-emerald-500 transition-colors"
                    value={simpleFinToken}
                    onChange={(e) => setSimpleFinToken(e.target.value)}
                  />
                  <button
                    onClick={handleSimpleFinSubmit}
                    disabled={isSyncing || !simpleFinToken}
                    className="w-full bg-emerald-600/20 border border-emerald-900 text-emerald-500 py-3 rounded text-[10px] uppercase tracking-widest hover:bg-emerald-600/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSyncing ? 'Connecting...' : 'Connect SimpleFIN'}
                  </button>
                  {settingsError && (
                    <p className="text-[10px] text-red-500 mt-1">{settingsError}</p>
                  )}
                </div>
              </div>

              {/* Local CSV Import */}
              <div className="space-y-3 pt-6 border-t border-stone-800">
                <h3 className="text-xs uppercase tracking-widest text-stone-400">Manual Offline Import</h3>
                <p className="text-[10px] text-stone-500 leading-relaxed">
                  100% private. Import raw CSV data locally. Never leaves your browser.
                </p>
                <input 
                  type="file" 
                  accept=".csv" 
                  className="hidden" 
                  ref={fileInputRef} 
                  onChange={(e) => {
                    handleFileUpload(e);
                    setIsSettingsOpen(false);
                  }} 
                />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full bg-stone-900 border border-stone-700 text-stone-300 py-3 rounded text-[10px] uppercase tracking-widest hover:bg-stone-800 transition-colors flex items-center justify-center cursor-pointer"
                >
                  <Upload size={14} className="mr-2" />
                  Select Local CSV
                </button>
              </div>

              {/* Demo Data Sandbox Toggle */}
              <div className="space-y-3 pt-6 border-t border-stone-800">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-xs uppercase tracking-widest text-stone-400">Demo Data Sandbox</h3>
                    <p className="text-[9px] text-[#A1A1AA] uppercase tracking-wider mt-1 font-semibold">
                      {hasDemoData ? 'Active (Click to purge)' : 'Inactive (Click to enable)'}
                    </p>
                  </div>
                  {/* Styled Switch / Toggle Button */}
                  <button
                    onClick={async () => {
                      if (hasDemoData) {
                        try {
                          await fetch('/api/transactions/demo', { method: 'DELETE' });
                          updatePlaidAccounts([]);
                          updatePlaidTransactions([]);
                          // Reload cleanly to clear all internal memory caches
                          window.location.reload();
                        } catch (e) {
                          console.error(e);
                        }
                      } else {
                        loadDemoBankData();
                        setIsSettingsOpen(false);
                      }
                    }}
                    className={clsx(
                      "w-12 h-6 rounded-full p-1 transition-colors duration-200 focus:outline-none cursor-pointer flex items-center",
                      hasDemoData ? "bg-emerald-500" : "bg-stone-800"
                    )}
                  >
                    <div
                      className={clsx(
                        "bg-[#0f0f0f] w-4 h-4 rounded-full shadow-md transform transition-transform duration-200",
                        hasDemoData ? "translate-x-6" : "translate-x-0"
                      )}
                    />
                  </button>
                </div>
                <p className="text-[10px] text-stone-500 leading-relaxed">
                  Toggle simulated bank connections, assets, and historical paycheck flows to instantly showcase full dashboard capabilities.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ title, value, icon, subtitle }: { title: string, value: string, icon: React.ReactNode, subtitle: string }) {
  return (
    <motion.div 
      variants={itemVariants}
      whileHover={{ y: -3, scale: 1.01, borderColor: '#78716c' }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      className="bg-[#141414] border border-stone-800 p-6 rounded-lg flex flex-col gap-1 items-start cursor-default"
    >
      <div className="flex justify-between w-full mb-2">
        <p className="text-[10px] uppercase tracking-widest text-emerald-500">{title}</p>
        {icon}
      </div>
      <p className="text-3xl lg:text-4xl font-light text-white tracking-tight leading-none mt-1">{value}</p>
      <p className="text-xs text-stone-500 mt-3">{subtitle}</p>
    </motion.div>
  );
}

function AssetsSection({ title, filter, defaultType, data, addAsset, removeAsset, formatCurrency }: any) {
  const [isAddingAsset, setIsAddingAsset] = useState(false);
  const [newAsset, setNewAsset] = useState<Partial<Asset>>({ type: defaultType, zakatable: true, growthRate: 0 });

  const handleAddAsset = () => {
    if (newAsset.name && newAsset.value !== undefined) {
      addAsset({
        id: uuidv4(),
        name: newAsset.name,
        type: newAsset.type as any,
        value: Number(newAsset.value),
        zakatable: newAsset.zakatable || false,
        growthRate: Number(newAsset.growthRate) || 0,
      });
      setIsAddingAsset(false);
      setNewAsset({ type: defaultType, zakatable: true, growthRate: 0 });
    }
  };

  const assets = data.assets.filter(filter);

  return (
    <motion.section 
      variants={itemVariants}
      className="bg-[#141414] p-6 rounded-lg border border-stone-800"
    >
      <div className="flex justify-between items-center mb-4 border-b border-stone-800 pb-3">
        <h2 className="text-xs font-medium uppercase tracking-widest text-white">{title}</h2>
        <button onClick={() => setIsAddingAsset(!isAddingAsset)} className="text-[10px] px-3 py-1.5 bg-stone-800 text-white rounded hover:bg-stone-700 flex items-center uppercase tracking-widest transition-colors cursor-pointer">
          <Plus size={14} className="mr-1"/> Add
        </button>
      </div>
      
      <div className="space-y-3">
        {assets.map((asset: Asset) => (
          <motion.div 
            key={asset.id} 
            layout
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="flex justify-between items-center p-3 bg-stone-900/50 rounded-lg border border-stone-800 hover:border-stone-700 transition-colors"
          >
            <div>
              <p className="text-xs text-white">{asset.name}</p>
              <p className="text-[10px] text-stone-500 uppercase tracking-wider whitespace-nowrap mt-1">
                {asset.type} • {asset.growthRate}%/yr • {asset.zakatable ? 'Zakatable' : 'Not Zakatable'}
              </p>
            </div>
            <div className="flex items-center space-x-3">
              <span className="text-xs font-mono text-emerald-400">{formatCurrency(asset.value)}</span>
              <button onClick={() => removeAsset(asset.id)} className="text-stone-600 hover:text-stone-400 transition-colors cursor-pointer flex items-center justify-center">
                <Trash2 size={14} />
              </button>
            </div>
          </motion.div>
        ))}
        
        {isAddingAsset && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="p-4 bg-stone-900 rounded-lg border border-stone-800 space-y-3 mt-4 overflow-hidden"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="text" placeholder="Asset Name" className="w-full text-xs p-2.5 bg-[#141414] border border-stone-800 rounded text-white focus:outline-none focus:border-emerald-500 transition-colors" value={newAsset.name || ''} onChange={e => setNewAsset({...newAsset, name: e.target.value})} />
              <input type="number" placeholder="Value ($)" className="w-full text-xs p-2.5 bg-[#141414] border border-stone-800 rounded text-white focus:outline-none focus:border-emerald-500 transition-colors" value={newAsset.value || ''} onChange={e => setNewAsset({...newAsset, value: Number(e.target.value)})} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="number" placeholder="Growth %" className="w-full text-xs p-2.5 bg-[#141414] border border-stone-800 rounded text-white focus:outline-none focus:border-emerald-500 transition-colors" value={newAsset.growthRate || ''} onChange={e => setNewAsset({...newAsset, growthRate: Number(e.target.value)})} />
                <select className="w-full text-xs p-2.5 bg-[#141414] border border-stone-800 rounded text-white focus:outline-none focus:border-emerald-500 transition-colors" value={newAsset.type} onChange={e => setNewAsset({...newAsset, type: e.target.value as any})}>
                  <option value="cash">Cash</option>
                  <option value="investment">Investment</option>
                  <option value="property">Property</option>
                  <option value="crypto">Crypto</option>
                </select>
            </div>
            <label className="flex items-center text-[10px] uppercase tracking-widest text-stone-400 space-x-2 mt-3 block cursor-pointer">
              <input type="checkbox" checked={newAsset.zakatable} onChange={e => setNewAsset({...newAsset, zakatable: e.target.checked})} className="accent-emerald-500" />
              <span>Subject to Zakat</span>
            </label>
            <div className="flex space-x-2 pt-4 border-t border-stone-800 mt-2">
              <button onClick={handleAddAsset} className="flex-1 bg-emerald-600 text-white text-[10px] uppercase tracking-widest py-2.5 rounded hover:bg-emerald-500 transition-colors cursor-pointer">Save Asset</button>
              <button onClick={() => setIsAddingAsset(false)} className="flex-1 bg-stone-800 text-stone-300 text-[10px] uppercase tracking-widest py-2.5 rounded hover:bg-stone-700 transition-colors cursor-pointer">Cancel</button>
            </div>
          </motion.div>
        )}
        {assets.length === 0 && !isAddingAsset && (
          <p className="text-[10px] uppercase tracking-widest text-stone-600 text-center py-6">No assets added.</p>
        )}
      </div>
    </motion.section>
  );
}

function LiabilitiesSection({ data, addLiability, removeLiability, formatCurrency }: any) {
  const [isAddingLiability, setIsAddingLiability] = useState(false);
  const [newLiability, setNewLiability] = useState<Partial<Liability>>({ type: 'credit', deductibleFromZakat: false });

  const handleAddLiability = () => {
    if (newLiability.name && newLiability.value !== undefined) {
      addLiability({
        id: uuidv4(),
        name: newLiability.name,
        type: newLiability.type as any,
        value: Number(newLiability.value),
        deductibleFromZakat: newLiability.deductibleFromZakat || false,
      });
      setIsAddingLiability(false);
      setNewLiability({ type: 'credit', deductibleFromZakat: false });
    }
  };

  return (
    <motion.section 
      variants={itemVariants}
      className="bg-[#141414] border border-stone-800 p-6 rounded-lg mt-6"
    >
      <div className="flex justify-between items-center mb-4 border-b border-stone-800 pb-3">
        <h2 className="text-xs font-medium uppercase tracking-widest text-white">Liabilities</h2>
        <button onClick={() => setIsAddingLiability(!isAddingLiability)} className="text-[10px] px-3 py-1.5 bg-stone-800 text-white rounded hover:bg-stone-700 flex items-center uppercase tracking-widest transition-colors cursor-pointer">
          <Plus size={14} className="mr-1"/> Add
        </button>
      </div>
      
      <div className="space-y-3">
        {data.liabilities.map((l: Liability) => (
          <motion.div 
            key={l.id} 
            layout
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="flex justify-between items-center p-3 bg-stone-900/50 rounded-lg border border-stone-800 hover:border-stone-700 transition-colors"
          >
            <div>
              <p className="text-xs text-white">{l.name}</p>
              <p className="text-[10px] text-stone-500 uppercase tracking-wider mt-1">{l.deductibleFromZakat ? 'Zakat Deductible' : 'Not Deductible'}</p>
            </div>
            <div className="flex items-center space-x-3">
              <span className="text-xs font-mono text-stone-400">{formatCurrency(l.value)}</span>
              <button onClick={() => removeLiability(l.id)} className="text-stone-600 hover:text-stone-400 transition-colors cursor-pointer flex items-center justify-center">
                <Trash2 size={14} />
              </button>
            </div>
          </motion.div>
        ))}

        {isAddingLiability && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="p-4 bg-stone-900 rounded-lg border border-stone-800 space-y-3 mt-4 overflow-hidden"
          >
            <input type="text" placeholder="Liability Name" className="w-full text-xs p-2.5 bg-[#141414] border border-stone-800 rounded text-white focus:outline-none focus:border-stone-500 transition-colors" value={newLiability.name || ''} onChange={e => setNewLiability({...newLiability, name: e.target.value})} />
            <input type="number" placeholder="Value ($)" className="w-full text-xs p-2.5 bg-[#141414] border border-stone-800 rounded text-white focus:outline-none focus:border-stone-500 transition-colors" value={newLiability.value || ''} onChange={e => setNewLiability({...newLiability, value: Number(e.target.value)})} />
            <label className="flex items-center text-[10px] uppercase tracking-widest text-stone-400 space-x-2 mt-3 block cursor-pointer">
              <input type="checkbox" checked={newLiability.deductibleFromZakat} onChange={e => setNewLiability({...newLiability, deductibleFromZakat: e.target.checked})} className="accent-stone-500" />
              <span>Deduct immediate debt from Zakat</span>
            </label>
            <div className="flex space-x-2 pt-4 border-t border-stone-800 mt-2">
              <button onClick={handleAddLiability} className="flex-1 bg-stone-200 text-stone-900 text-[10px] uppercase tracking-widest py-2.5 rounded hover:bg-white transition-colors cursor-pointer">Save Liability</button>
              <button onClick={() => setIsAddingLiability(false)} className="flex-1 bg-stone-800 text-stone-300 text-[10px] uppercase tracking-widest py-2.5 rounded hover:bg-stone-700 transition-colors cursor-pointer">Cancel</button>
            </div>
          </motion.div>
        )}
        {data.liabilities.length === 0 && !isAddingLiability && (
          <p className="text-[10px] uppercase tracking-widest text-stone-600 text-center py-6">No liabilities added.</p>
        )}
      </div>
    </motion.section>
  );
}
