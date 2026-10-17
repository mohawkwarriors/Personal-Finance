import React, { useState, useMemo, useEffect } from 'react';
import {
  Wallet, Banknote, LineChart, PiggyBank, CreditCard,
  ChevronDown, SlidersHorizontal, ArrowUpRight, ArrowDownRight,
  Sparkles, Check, Building2
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import {
  PlotGranularity,
  GRANULARITY_OPTIONS,
  getSavedPlotGranularity,
  savePlotGranularity,
  generateAccountTrajectory
} from '../../lib/chartPlottingUtils';
import { getAccountCategory, getAccountOwnership, AccountClassificationMap, AccountOwnershipMap } from '../../lib/accountClassification';

export interface AccountHistoryDeepDiveCardProps {
  cardId: string;
  tabKey?: 'overview' | 'networth' | 'cash' | 'investments' | 'retirement' | 'spending' | 'income' | 'rentals' | 'zakat' | string;
  accountsList: any[];
  classifications: AccountClassificationMap;
  ownership: AccountOwnershipMap;
  isSimpleFinConnected: boolean;
  transactions?: any[];
  cardHeight?: CardHeight;
  cardWidth?: CardSize;
  THEME: {
    bg: string;
    card: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    alert: string;
  };
  isEditMode?: boolean;
  customTitles?: Record<string, string>;
  getTitle?: (id: string, fallback: string) => string;
}

// Demo fallback accounts if no live accounts connected
const DEMO_ACCOUNTS_FALLBACK = [
  { id: 'demo_chase_checking', name: 'Chase Checking', balance: 8450, availableBalance: 8120, category: 'cash', orgName: 'Chase', ownership: 'joint', type: 'checking' },
  { id: 'demo_ally_savings', name: 'Ally High-Yield Savings', balance: 3950, availableBalance: 3950, category: 'cash', orgName: 'Ally Bank', ownership: 'joint', type: 'savings' },
  { id: 'demo_vanguard_brokerage', name: 'Vanguard Brokerage', balance: 62500, category: 'investment_taxable', orgName: 'Vanguard', ownership: 'saahir', type: 'brokerage' },
  { id: 'demo_fidelity_individual', name: 'Fidelity Individual', balance: 22600, category: 'investment_taxable', orgName: 'Fidelity', ownership: 'saahir', type: 'investment' },
  { id: 'demo_fidelity_401k', name: 'Fidelity 401(k)', balance: 83200, category: 'investment_retirement', orgName: 'Fidelity', ownership: 'saahir', type: '401k' },
  { id: 'demo_vanguard_roth', name: 'Vanguard Roth IRA', balance: 26600, category: 'investment_retirement', orgName: 'Vanguard', ownership: 'yasmeen', type: 'roth_ira' },
];

export const AccountHistoryDeepDiveCard: React.FC<AccountHistoryDeepDiveCardProps> = ({
  cardId,
  tabKey = 'overview',
  accountsList,
  classifications,
  ownership,
  isSimpleFinConnected,
  transactions,
  cardHeight = 3,
  cardWidth = 'medium',
  THEME,
  isEditMode = false,
  customTitles = {},
  getTitle,
}) => {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 3;
  const padding = getCardPadding(effectiveHeight);
  const isH1 = effectiveHeight === 1;

  // 1. Timeframe state ('YTD' | '3M' | '6M' | '1Y') with localStorage persistence
  const [timeframe, setTimeframe] = useState<'YTD' | '3M' | '6M' | '1Y'>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(`account_deep_dive_timeframe_${cardId}`);
      if (saved && ['YTD', '3M', '6M', '1Y'].includes(saved)) {
        return saved as 'YTD' | '3M' | '6M' | '1Y';
      }
    }
    return '3M';
  });

  const handleSelectTimeframe = (tf: 'YTD' | '3M' | '6M' | '1Y') => {
    setTimeframe(tf);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(`account_deep_dive_timeframe_${cardId}`, tf);
    }
  };

  // 2. Plotting Granularity state ('daily' | 'weekly' | 'bi-weekly' | 'monthly')
  const [granularity, setGranularity] = useState<PlotGranularity>(() => {
    return getSavedPlotGranularity(cardId, 'monthly');
  });

  useEffect(() => {
    const onGranularitySync = () => {
      setGranularity(getSavedPlotGranularity(cardId, 'monthly'));
    };
    window.addEventListener('plot-granularity-sync', onGranularitySync);
    return () => window.removeEventListener('plot-granularity-sync', onGranularitySync);
  }, [cardId]);

  const handleSelectGranularity = (opt: PlotGranularity) => {
    setGranularity(opt);
    savePlotGranularity(cardId, opt);
  };

  // Determine candidate accounts based on the current tab
  const rawAccounts = accountsList && accountsList.length > 0 ? accountsList : DEMO_ACCOUNTS_FALLBACK;

  const filteredCandidateAccounts = useMemo(() => {
    const matched = rawAccounts.filter((a) => {
      const cat = getAccountCategory(a, classifications);
      const accType = (a.type || '').toLowerCase();
      const name = (a.name || '').toLowerCase();

      if (tabKey === 'cash') {
        return cat === 'cash' || accType.includes('check') || accType.includes('sav') || accType.includes('dep');
      }
      if (tabKey === 'investments') {
        return cat === 'investment_taxable' || (!cat.includes('retire') && (accType.includes('invest') || accType.includes('broker') || accType.includes('stock') || accType.includes('crypto')));
      }
      if (tabKey === 'retirement') {
        return cat === 'investment_retirement' || accType.includes('retire') || accType.includes('401') || accType.includes('ira') || accType.includes('403') || name.includes('401') || name.includes('roth');
      }
      if (tabKey === 'spending') {
        return cat === 'credit_card' || cat === 'cash' || cat === 'loan_debt' || accType.includes('card') || accType.includes('check');
      }
      if (tabKey === 'income') {
        return cat === 'cash' || cat === 'investment_taxable' || accType.includes('check') || accType.includes('sav');
      }
      if (tabKey === 'zakat') {
        return cat === 'cash' || cat === 'investment_taxable' || cat === 'investment_retirement';
      }
      // For overview, networth, rentals, or other tabs: show all accounts
      return true;
    });

    return matched.length > 0 ? matched : rawAccounts;
  }, [rawAccounts, tabKey, classifications]);

  // Selected account memory getter
  const getSavedAccountId = (): string | null => {
    if (typeof window !== 'undefined' && window.localStorage) {
      return localStorage.getItem(`account_deep_dive_selected_${cardId}`) ||
             localStorage.getItem(`account_deep_dive_selected_${tabKey}`) ||
             null;
    }
    return null;
  };

  // Selected account state (stored in localStorage per card/tab so choice persists across app exits/reloads)
  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => {
    const saved = getSavedAccountId();
    if (saved) return saved;
    return 'all';
  });

  // Ensure current selection stays valid taking into account async loading of accounts
  useEffect(() => {
    const saved = getSavedAccountId();
    if (saved) {
      if (saved === 'all' || filteredCandidateAccounts.some(a => a.id === saved)) {
        if (selectedAccountId !== saved) {
          setSelectedAccountId(saved);
        }
        return;
      }
    }

    if (selectedAccountId === 'all') return;

    const exists = filteredCandidateAccounts.some(a => a.id === selectedAccountId);
    if (!exists && filteredCandidateAccounts.length > 0) {
      if (!saved) {
        setSelectedAccountId('all');
      }
    }
  }, [filteredCandidateAccounts, cardId, tabKey]);

  const handleSelectAccount = (id: string) => {
    setSelectedAccountId(id);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(`account_deep_dive_selected_${cardId}`, id);
      localStorage.setItem(`account_deep_dive_selected_${tabKey}`, id);
    }
  };

  const selectedAccount = useMemo(() => {
    if (selectedAccountId === 'all') return null;
    return filteredCandidateAccounts.find(a => a.id === selectedAccountId) || filteredCandidateAccounts[0] || null;
  }, [selectedAccountId, filteredCandidateAccounts]);

  // Compute balance and meta
  const isAllAccounts = selectedAccountId === 'all' || !selectedAccount;

  const currentBalance = useMemo(() => {
    if (isAllAccounts) {
      return filteredCandidateAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
    }
    return Number(selectedAccount.balance) || 0;
  }, [isAllAccounts, filteredCandidateAccounts, selectedAccount]);

  const availableBalance = !isAllAccounts && selectedAccount?.availableBalance !== undefined && selectedAccount?.availableBalance !== null
    ? Number(selectedAccount.availableBalance)
    : null;

  // Account categorization & visual styling
  const accCat = selectedAccount ? getAccountCategory(selectedAccount, classifications) : 'cash';
  const isRetirement = accCat === 'investment_retirement' || tabKey === 'retirement';
  const isInvestment = !isRetirement && (accCat === 'investment_taxable' || tabKey === 'investments');
  const isCash = !isRetirement && !isInvestment;

  let themeStroke = '#10B981'; // Emerald for cash
  let gradientId = `grad_${cardId}_cash`;
  let Icon = Banknote;
  let categoryLabel = 'Cash';

  if (isRetirement) {
    themeStroke = '#A855F7'; // Purple for retirement
    gradientId = `grad_${cardId}_ret`;
    Icon = PiggyBank;
    categoryLabel = 'Retirement';
  } else if (isInvestment) {
    themeStroke = '#3B82F6'; // Blue for taxable investments
    gradientId = `grad_${cardId}_inv`;
    Icon = LineChart;
    categoryLabel = 'Investment';
  }

  // Profile growth style for curve calculation
  const growthProfile = isRetirement ? 'moderate' : isInvestment ? 'aggressive' : 'cash';
  const seed = (selectedAccount?.name || 'seed').charCodeAt(0) % 10;

  // Generate clean graph points (with NO dots for each month)
  const trajectoryData = useMemo(() => {
    return generateAccountTrajectory(
      currentBalance,
      timeframe,
      granularity,
      growthProfile,
      seed,
      transactions,
      selectedAccountId,
      selectedAccount?.name
    );
  }, [currentBalance, timeframe, granularity, growthProfile, seed, transactions, selectedAccountId, selectedAccount?.name]);

  // Calculate change over timeframe
  const firstPointVal = trajectoryData[0]?.amount || currentBalance;
  const changeDiff = currentBalance - firstPointVal;
  const changePct = firstPointVal > 0 ? (changeDiff / firstPointVal) * 100 : 0;
  const isPositiveChange = changeDiff >= 0;

  // Title calculation
  const defaultTitle = tabKey === 'cash'
    ? 'Cash Account History'
    : tabKey === 'investments'
    ? 'Investment Account History'
    : tabKey === 'retirement'
    ? 'Retirement Account History'
    : 'Account Balance & Performance';
  const cardTitle = getTitle ? getTitle(cardId, defaultTitle) : (customTitles[cardId] || defaultTitle);

  const owner = selectedAccount ? getAccountOwnership(selectedAccount, ownership) : null;
  const ownerLabel = owner === 'saahir' ? 'Saahir' : owner === 'yasmeen' ? 'Yasmeen' : owner === 'joint' ? 'Joint' : null;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      {/* Top Header: Account Dropdown & Timeframe Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className={clsx("w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border",
            isCash ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
            isInvestment ? "bg-blue-500/10 border-blue-500/20 text-blue-400" :
            "bg-purple-500/10 border-purple-500/20 text-purple-400"
          )}>
            <Icon className="w-4 h-4" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
                {cardTitle}
              </span>
            </div>

            {/* Account Selector Dropdown */}
            <div className="relative inline-block mt-0.5 max-w-full">
              <select
                value={selectedAccountId}
                onChange={(e) => handleSelectAccount(e.target.value)}
                className="w-full appearance-none bg-[#18181B] hover:bg-[#27272A] text-[#F4F4F5] text-xs sm:text-sm font-semibold rounded-lg pl-2.5 pr-7 py-1 border border-[#3F3F46]/60 hover:border-[#71717A] focus:outline-none focus:ring-1 focus:ring-emerald-500 transition-colors cursor-pointer truncate"
              >
                <option value="all">
                  All {categoryLabel} Accounts Combined ({filteredCandidateAccounts.length})
                </option>
                {filteredCandidateAccounts.map((a) => {
                  const o = getAccountOwnership(a, ownership);
                  const oTag = o === 'saahir' ? ' (Saahir)' : o === 'yasmeen' ? ' (Yasmeen)' : o === 'joint' ? ' (Joint)' : '';
                  return (
                    <option key={a.id} value={a.id}>
                      {a.name}{oTag} · ${Number(a.balance || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </option>
                  );
                })}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Standard YTD, 3M, 6M, 1Y Timeframe Buttons */}
        <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
          <div className="flex items-center bg-[#27272A] p-0.5 rounded-lg border border-[#3F3F46]/60">
            {(['YTD', '3M', '6M', '1Y'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => handleSelectTimeframe(tf)}
                className={clsx(
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer",
                  timeframe === tf
                    ? "bg-[#10B981] text-[#0A0A0A] font-semibold shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Plotting Resolution Granularity Control (Appears when settings is toggled on) */}
      {isEditMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 mt-2 rounded-lg bg-[#18181B] border border-blue-500/30 text-xs shrink-0 animate-fadeIn">
          <div className="flex items-center gap-1.5 text-blue-300 font-medium">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Plotting Resolution:</span>
          </div>
          <div className="flex items-center gap-1 bg-[#27272A] p-0.5 rounded-md border border-[#3F3F46]/60">
            {GRANULARITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => handleSelectGranularity(opt.id)}
                className={clsx(
                  "px-2 py-0.5 text-[11px] font-medium rounded transition-all cursor-pointer",
                  granularity === opt.id
                    ? "bg-blue-500 text-white font-semibold"
                    : "text-zinc-400 hover:text-white"
                )}
                title={`Plot graph at ${opt.label.toLowerCase()} intervals`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Account Balance KPI & Metadata row */}
      <div className={clsx("flex flex-wrap items-baseline justify-between gap-3 shrink-0", isH1 ? "my-1" : "my-2")}>
        <div>
          <div className="flex items-baseline gap-2.5">
            <span className={clsx(
              isH1 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl",
              "font-semibold tracking-tight text-[#F4F4F5]"
            )}>
              ${currentBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>

            <span className={clsx(
              "text-xs font-medium flex items-center gap-0.5",
              isPositiveChange ? "text-emerald-400" : "text-rose-400"
            )}>
              {isPositiveChange ? <ArrowUpRight className="w-3.5 h-3.5 inline" /> : <ArrowDownRight className="w-3.5 h-3.5 inline" />}
              {isPositiveChange ? '+' : ''}${Math.abs(changeDiff).toLocaleString(undefined, { maximumFractionDigits: 0 })}
              {' '}({isPositiveChange ? '+' : ''}{changePct.toFixed(1)}% {timeframe})
            </span>
          </div>

          <div className="flex items-center gap-2 mt-0.5 text-xs text-zinc-400">
            {selectedAccount?.orgName && (
              <span className="flex items-center gap-1">
                <Building2 className="w-3 h-3 text-zinc-500" />
                {selectedAccount.orgName}
              </span>
            )}
            {availableBalance !== null && availableBalance !== currentBalance && (
              <span>
                · Available: ${availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            )}
            {isAllAccounts && (
              <span>
                Combined portfolio across {filteredCandidateAccounts.length} accounts
              </span>
            )}
          </div>
        </div>

        {/* Badges */}
        <div className="flex items-center gap-1.5">
          {ownerLabel && (
            <span className={clsx(
              "text-[10px] font-semibold px-2 py-0.5 rounded-full border",
              owner === 'saahir' ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' :
              owner === 'yasmeen' ? 'text-purple-400 bg-purple-500/10 border-purple-500/20' :
              'text-indigo-400 bg-indigo-500/10 border-indigo-500/20'
            )}>
              {ownerLabel}
            </span>
          )}
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-zinc-700 bg-zinc-800 text-zinc-300">
            {granularity.charAt(0).toUpperCase() + granularity.slice(1)} Plot
          </span>
        </div>
      </div>

      {/* Chart Canvas: CLEAN AREA CHART with NO dots for each month */}
      {!isH1 && (
        <div className="w-full flex-1 min-h-[140px] relative">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trajectoryData} margin={{ top: 8, right: 10, left: -15, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={themeStroke} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={themeStroke} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="label"
                stroke="#27272A"
                tick={{ fill: '#A1A1AA', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                minTickGap={20}
              />
              <YAxis
                stroke="#27272A"
                tick={{ fill: '#A1A1AA', fontSize: 10 }}
                tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                axisLine={false}
                tickLine={false}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#18181B',
                  border: '1px solid #27272A',
                  borderRadius: '8px',
                  color: '#F4F4F5',
                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
                  fontSize: '12px'
                }}
                formatter={(val: number) => [`$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 'Balance']}
                labelFormatter={(lbl: string) => `Date: ${lbl}`}
              />
              {/* NOTE: dot={false} ensures no points are plotted for each month for a super clean graph */}
              <Area
                type="monotone"
                dataKey="amount"
                stroke={themeStroke}
                strokeWidth={2.5}
                fillOpacity={1}
                fill={`url(#${gradientId})`}
                dot={false}
                activeDot={{ r: 4, stroke: themeStroke, strokeWidth: 2, fill: '#18181B' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};
