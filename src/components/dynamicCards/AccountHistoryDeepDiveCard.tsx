import React, { useState, useMemo, useEffect } from 'react';
import {
  Wallet, Banknote, LineChart, PiggyBank, CreditCard,
  ChevronDown, ArrowUpRight, ArrowDownRight,
  Sparkles, Check, Building2
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass } from '../../layoutConfig';
import {
  PlotGranularity,
  PlotGranularityBar,
  getSavedPlotGranularity,
  savePlotGranularity,
  generateAccountTrajectory,
  aggregateAccountSnapshots,
  makeCurrencyAxisFormatter,
  useStableGradientId,
  AccountSnapshotPoint
} from '../../lib/chartPlottingUtils';
import { getAccountCategory, getAccountOwnership, AccountClassificationMap, AccountOwnershipMap } from '../../lib/accountClassification';
import { SegmentedPillControl } from '../SegmentedPillControl';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { useChartReplayWave } from '../../lib/motionConfig';

const DEEP_DIVE_TF_OPTIONS = [
  { id: 'YTD' as const, label: 'YTD' },
  { id: '3M' as const, label: '3M' },
  { id: '6M' as const, label: '6M' },
  { id: '1Y' as const, label: '1Y' },
];

export interface AccountHistoryDeepDiveCardProps {
  cardId: string;
  tabKey?: 'overview' | 'networth' | 'cash' | 'investments' | 'retirement' | 'spending' | 'income' | 'rentals' | 'zakat' | string;
  accountsList: any[];
  classifications: AccountClassificationMap;
  ownership: AccountOwnershipMap;
  isSimpleFinConnected: boolean;
  transactions?: any[];
  accountSnapshots?: { accountId: string; date: string; balance: number }[];
  cardHeight?: CardHeight;
  cardWidth?: CardSize;
  layoutDensity?: string;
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

export const AccountHistoryDeepDiveCard: React.FC<AccountHistoryDeepDiveCardProps> = React.memo(function AccountHistoryDeepDiveCard({
  cardId,
  tabKey = 'overview',
  accountsList,
  classifications,
  ownership,
  isSimpleFinConnected,
  transactions,
  accountSnapshots = [],
  cardHeight = 3,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  isEditMode = false,
  customTitles = {},
  getTitle,
}) {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 3;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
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
  const rawAccounts = accountsList && accountsList.length > 0 ? accountsList : (isSimpleFinConnected ? [] : DEMO_ACCOUNTS_FALLBACK);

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
      return filteredCandidateAccounts.reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
    }
    return Number(selectedAccount.balance) || 0;
  }, [isAllAccounts, filteredCandidateAccounts, selectedAccount]);

  const availableBalance = !isAllAccounts && selectedAccount?.availableBalance !== undefined && selectedAccount?.availableBalance !== null
    ? Number(selectedAccount.availableBalance)
    : null;

  // Account categorization & visual styling
  const accCat = selectedAccount ? getAccountCategory(selectedAccount, classifications) : 'cash';
  const isRetirement = selectedAccount
    ? accCat === 'investment_retirement'
    : tabKey === 'retirement';
  const isInvestment = !isRetirement && (selectedAccount
    ? accCat === 'investment_taxable'
    : tabKey === 'investments');

  const stableGradPrefix = useStableGradientId(`grad_${cardId}`);
  let themeStroke = '#10B981'; // Emerald for cash
  let gradientId = `${stableGradPrefix}_cash`;
  let Icon = Banknote;
  let categoryLabel = 'Cash';

  if (isRetirement) {
    themeStroke = '#A855F7'; // Purple for retirement
    gradientId = `${stableGradPrefix}_ret`;
    Icon = PiggyBank;
    categoryLabel = 'Retirement';
  } else if (isInvestment) {
    themeStroke = '#3B82F6'; // Blue for taxable investments
    gradientId = `${stableGradPrefix}_inv`;
    Icon = LineChart;
    categoryLabel = 'Investment';
  }

  // Profile growth style for curve calculation
  const growthProfile = isRetirement ? 'moderate' : isInvestment ? 'aggressive' : 'cash';
  const seed = (selectedAccount?.name || 'seed').charCodeAt(0) % 10;

  // Filter transactions strictly to candidate accounts when "All Accounts" is selected
  const scopedTransactions = useMemo(() => {
    if (!transactions || transactions.length === 0) return [];
    if (!isAllAccounts) return transactions;
    const candidateIds = new Set(filteredCandidateAccounts.map(a => String(a.id)));
    const candidateNames = new Set(
      filteredCandidateAccounts.map(a => (a.name || '').toLowerCase()).filter(Boolean)
    );
    return transactions.filter((tx) => {
      if (tx.accountId != null && tx.accountId !== '') {
        return candidateIds.has(String(tx.accountId));
      }
      if (tx.accountName) {
        return candidateNames.has(String(tx.accountName).toLowerCase());
      }
      return false;
    });
  }, [transactions, isAllAccounts, filteredCandidateAccounts]);

  const scopedSnapshots: AccountSnapshotPoint[] = useMemo(() => {
    const ids = isAllAccounts
      ? filteredCandidateAccounts.map(a => String(a.id))
      : (selectedAccount ? [String(selectedAccount.id)] : []);
    return aggregateAccountSnapshots(ids, accountSnapshots);
  }, [isAllAccounts, filteredCandidateAccounts, selectedAccount, accountSnapshots]);

  // Only reconstruct from cash-flow transactions on cash/credit accounts (never on investment/retirement accounts)
  const reconstructFromTransactions = selectedAccount
    ? (!isInvestment && !isRetirement)
    : (tabKey === 'cash' || tabKey === 'spending');

  // Generate clean graph points (with NO dots for each month)
  const trajectoryData = useMemo(() => {
    return generateAccountTrajectory(
      currentBalance,
      timeframe,
      granularity,
      growthProfile,
      seed,
      scopedTransactions,
      selectedAccountId,
      selectedAccount?.name,
      {
        reconstructFromTransactions,
        snapshots: scopedSnapshots,
      }
    );
  }, [
    currentBalance,
    timeframe,
    granularity,
    growthProfile,
    seed,
    scopedTransactions,
    selectedAccountId,
    selectedAccount?.name,
    reconstructFromTransactions,
    scopedSnapshots,
  ]);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(trajectoryData.map(d => d.amount)),
    [trajectoryData]
  );

  // Live scrub state (Apple Stocks-style chart scrubbing)
  const [scrubPoint, setScrubPoint] = useState<{ label: string; amount: number } | null>(null);

  // Calculate change over timeframe (dynamically updates while scrubbing)
  const displayBalance = scrubPoint ? scrubPoint.amount : currentBalance;
  const firstPointVal = trajectoryData[0]?.amount ?? currentBalance;
  const changeDiff = displayBalance - firstPointVal;
  const changePct = Math.abs(firstPointVal) > 0 ? (changeDiff / Math.abs(firstPointVal)) * 100 : 0;
  const isPositiveChange = changeDiff >= 0;

  const formattedAbsBalance = Math.abs(displayBalance).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const [balanceWhole, balanceCents] = formattedAbsBalance.split('.');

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
  const chartReplayWave = useChartReplayWave(`${timeframe}|${selectedAccountId}|${granularity}`);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      {/* Top Header: Account Dropdown & Timeframe Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-zinc-800/60 border border-white/[0.05] text-zinc-400">
            <Icon className="w-3.5 h-3.5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-zinc-400">
                {cardTitle}
              </span>
            </div>

            {/* Account Selector Dropdown */}
            <div className="relative inline-block mt-0.5 max-w-full">
              <select
                value={selectedAccountId}
                aria-label="Select account to inspect"
                onChange={(e) => handleSelectAccount(e.target.value)}
                className="w-full appearance-none bg-[#18181B] hover:bg-[#27272A] text-[#F4F4F5] text-xs sm:text-sm font-medium rounded-lg pl-2.5 pr-7 py-1 min-h-[44px] sm:min-h-0 border border-white/[0.07] hover:border-white/[0.14] focus:outline-none transition-colors cursor-pointer truncate"
              >
                <option value="all">
                  All {categoryLabel} Accounts Combined ({filteredCandidateAccounts.length})
                </option>
                {filteredCandidateAccounts.map((a) => {
                  const o = getAccountOwnership(a, ownership);
                  const oTag = o === 'saahir' ? ' (Saahir)' : o === 'yasmeen' ? ' (Yasmeen)' : o === 'joint' ? ' (Joint)' : '';
                  const balNum = Number(a.balance || 0);
                  const formattedBal =
                    balNum < 0
                      ? `-$${Math.abs(balNum).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                      : `$${balNum.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
                  return (
                    <option key={a.id} value={a.id}>
                      {a.name}{oTag} · {formattedBal}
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
          <SegmentedPillControl
            options={DEEP_DIVE_TF_OPTIONS}
            value={timeframe}
            onChange={handleSelectTimeframe}
            variant="dark"
            ariaLabel="Account history timeframe"
          />
        </div>
      </div>

      {/* Plotting Resolution Granularity Control (Appears when settings is toggled on) */}
      {isEditMode && (
        <PlotGranularityBar
          className="mt-2 animate-fadeIn"
          granularity={granularity}
          onChange={handleSelectGranularity}
        />
      )}

      {/* Account Balance KPI & Metadata row */}
      <div className={clsx("flex flex-wrap items-baseline justify-between gap-1.5 sm:gap-2 shrink-0", getKpiAmountOffsetClass(layoutDensity), !isH1 && "mb-1.5 sm:mb-2")}>
        <div className="min-w-0">
          <div className="flex items-baseline gap-2 sm:gap-2.5 flex-wrap">
            <CurrencyDisplay
              value={displayBalance}
              animate
              instant={Boolean(scrubPoint)}
              compactLargeOnMobile={false}
              className={clsx(
                getKpiHeroSizeClass(effectiveHeight),
                "font-semibold text-[var(--pf-ink)]"
              )}
            />

            <span className={clsx(
              "text-xs font-medium tabular-nums flex items-center gap-0.5",
              isPositiveChange ? "text-emerald-400" : "text-rose-400"
            )}>
              {isPositiveChange ? <ArrowUpRight className="w-3.5 h-3.5 inline" /> : <ArrowDownRight className="w-3.5 h-3.5 inline" />}
              <span className="kpi-value">
                {isPositiveChange ? '+' : ''}${Math.abs(changeDiff).toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </span>
              {' '}({isPositiveChange ? '+' : ''}{changePct.toFixed(1)}% {scrubPoint ? `· ${scrubPoint.label}` : timeframe})
            </span>
          </div>

          {!isH1 && (
            <div className="flex items-center gap-2 mt-0.5 text-xs text-zinc-400">
              {scrubPoint ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Viewing {scrubPoint.label}</span>
                </span>
              ) : (
                <>
                  {selectedAccount?.orgName && (
                    <span className="flex items-center gap-1">
                      <Building2 className="w-3 h-3 text-zinc-500" />
                      {selectedAccount.orgName}
                    </span>
                  )}
                  {availableBalance !== null && Math.abs(availableBalance - currentBalance) > 0.005 && availableBalance > 0 && (
                    <span className="tabular-nums kpi-value">
                      · Available: ${availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  )}
                  {isAllAccounts && (
                    <span>
                      Combined portfolio across {filteredCandidateAccounts.length} accounts
                    </span>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Badges & Inspect Action */}
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedAccount && (
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new CustomEvent('open-account-drawer', { detail: selectedAccount }))
              }
              className="text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-white/[0.08] bg-zinc-800/80 hover:bg-zinc-700/80 text-zinc-200 transition-colors cursor-pointer inline-flex items-center gap-1"
              title="Inspect account transactions and activity"
            >
              <span>Inspect</span>
              <ArrowUpRight className="w-3 h-3 opacity-70" />
            </button>
          )}
          {ownerLabel && (
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-white/[0.06] bg-zinc-800/70 text-zinc-300">
              {ownerLabel}
            </span>
          )}
          {!isH1 && (
            <span className="hidden sm:inline-block text-[10px] font-medium px-2 py-0.5 rounded-full border border-white/[0.06] bg-zinc-800/70 text-zinc-400">
              {granularity.charAt(0).toUpperCase() + granularity.slice(1)} Plot
            </span>
          )}
        </div>
      </div>

      {/* Chart Canvas: CLEAN AREA CHART with live scrubbing */}
      {!isH1 && (
        <div
          data-chart-wave={chartReplayWave}
          className="w-full h-[180px] md:h-auto md:flex-1 md:min-h-0 relative"
        >
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart
              data={trajectoryData}
              margin={{ top: 8, right: 10, left: 0, bottom: 0 }}
              onMouseMove={(state: any) => {
                if (!state || state.isTooltipActive === false) return;
                const rawIdx = state.activeTooltipIndex;
                const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
                const pt =
                  state.activePayload?.[0]?.payload ??
                  (Number.isInteger(idx) && idx >= 0 && idx < trajectoryData.length
                    ? trajectoryData[idx]
                    : trajectoryData.find((d) => String(d.label) === String(state.activeLabel ?? '')));
                if (pt && typeof pt.amount === 'number') {
                  setScrubPoint({ label: String(pt.label ?? ''), amount: pt.amount });
                }
              }}
              onMouseLeave={() => setScrubPoint(null)}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={themeStroke} stopOpacity={0.26} />
                  <stop offset="95%" stopColor={themeStroke} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(161, 161, 170, 0.1)"
              />
              <XAxis
                dataKey="label"
                stroke="#27272A"
                tick={{ fill: '#A1A1AA', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                minTickGap={20}
              />
              <YAxis
                width={48}
                stroke="#27272A"
                tick={{ fill: '#A1A1AA', fontSize: 10 }}
                tickFormatter={yAxisTickFormatter}
                axisLine={false}
                tickLine={false}
                domain={['auto', 'auto']}
              />
              <Tooltip
                cursor={{ stroke: themeStroke, strokeWidth: 1, strokeDasharray: '3 3', strokeOpacity: 0.6 }}
                contentStyle={{
                  backgroundColor: 'rgba(18, 18, 22, 0.94)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '10px',
                  color: '#F4F4F5',
                  boxShadow: '0 10px 28px -5px rgba(0, 0, 0, 0.55)',
                  fontSize: '12px'
                }}
                formatter={(val: number) => [`$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 'Balance']}
                labelFormatter={(lbl: string) => `${lbl}`}
              />
              <Area
                isAnimationActive={false}
                type="monotone"
                dataKey="amount"
                stroke={themeStroke}
                strokeWidth={2.25}
                fillOpacity={1}
                fill={`url(#${gradientId})`}
                dot={false}
                activeDot={{ r: 4.5, stroke: themeStroke, strokeWidth: 2, fill: '#09090B' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
});
