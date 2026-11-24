import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Sliders, Eye, Check, Banknote, CreditCard, TrendingUp, PiggyBank, Landmark, SlidersHorizontal, Settings, ChevronDown
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar } from 'recharts';
import clsx from 'clsx';
import { getAccountCategory, getAccountOwnership, AccountClassificationMap, AccountOwnershipMap } from '../../lib/accountClassification';
import { CardHeight, CardSize } from '../../layoutConfig';
import {
  PlotGranularity,
  PlotGranularityBar,
  getSavedPlotGranularity,
  savePlotGranularity,
  generateAccountTrajectory,
  aggregateAccountSnapshots,
  makeCurrencyAxisFormatter,
  useStableGradientId
} from '../../lib/chartPlottingUtils';

// Demo datasets
const DEMO_ASSETS = [
  { id: 'demo_cash_1', name: 'Chase Checking', balance: 8450, category: 'cash', ownership: 'joint', orgName: 'Chase' },
  { id: 'demo_cash_2', name: 'Ally Savings', balance: 3950, category: 'cash', ownership: 'joint', orgName: 'Ally Bank' },
  { id: 'demo_inv_1', name: 'Vanguard Brokerage', balance: 62500, category: 'investment_taxable', ownership: 'saahir', orgName: 'Vanguard' },
  { id: 'demo_inv_2', name: 'Fidelity Individual', balance: 22600, category: 'investment_taxable', ownership: 'saahir', orgName: 'Fidelity' },
  { id: 'demo_ret_1', name: 'Fidelity 401(k)', balance: 83200, category: 'investment_retirement', ownership: 'saahir', orgName: 'Fidelity' },
  { id: 'demo_ret_2', name: 'Vanguard Roth IRA', balance: 26600, category: 'investment_retirement', ownership: 'yasmeen', orgName: 'Vanguard' },
];

const DEMO_LIABILITIES = [
  { id: 'demo_liab_1', name: 'Chase Sapphire', balance: -1850, category: 'credit_card', ownership: 'joint', orgName: 'Chase' },
  { id: 'demo_liab_2', name: 'Amex Gold', balance: -1150, category: 'credit_card', ownership: 'saahir', orgName: 'American Express' },
];

// Helper to load/save selection
function getSavedGraphAccounts(cardId: string, defaultIds: string[]): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return defaultIds;
  try {
    const raw = localStorage.getItem(`graph_accounts_filter_${cardId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return defaultIds;
}

function saveGraphAccounts(cardId: string, ids: string[]) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(`graph_accounts_filter_${cardId}`, JSON.stringify(ids));
  } catch {}
  fetch('/api/account-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      graphAccountFilters: { [cardId]: ids },
    }),
  }).catch(() => {});
}

function useSyncedGraphAccounts(
  cardId: string,
  candidateAccounts: any[],
  hasLiveAccounts: boolean
) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const defaultIds = candidateAccounts.map((a) => a.id);
    return getSavedGraphAccounts(cardId, defaultIds);
  });

  useEffect(() => {
    const syncFromStorageOrDefaults = () => {
      const candidateIds = candidateAccounts.map((a) => a.id);
      if (candidateIds.length === 0) return;

      let rawSaved: string | null = null;
      try {
        rawSaved = typeof window !== 'undefined' && window.localStorage
          ? localStorage.getItem(`graph_accounts_filter_${cardId}`)
          : null;
      } catch {}

      if (rawSaved === null) {
        setSelectedIds(candidateIds);
        return;
      }

      try {
        const parsed = JSON.parse(rawSaved);
        if (Array.isArray(parsed)) {
          // If user explicitly saved an empty selection ("None"), preserve it.
          // If saved IDs are stale demo_* IDs while live accounts are now loaded, reset to live IDs.
          if (parsed.length === 0) {
            setSelectedIds([]);
            return;
          }
          const candidateSet = new Set(candidateIds);
          const validSaved = parsed.filter((id: string) => candidateSet.has(id));
          if (validSaved.length > 0) {
            setSelectedIds(validSaved);
          } else if (hasLiveAccounts && parsed.every((id: string) => String(id).startsWith('demo_'))) {
            setSelectedIds(candidateIds);
          } else {
            setSelectedIds([]);
          }
        }
      } catch {
        setSelectedIds(candidateIds);
      }
    };

    syncFromStorageOrDefaults();
    window.addEventListener('graph-accounts-sync', syncFromStorageOrDefaults);
    return () => window.removeEventListener('graph-accounts-sync', syncFromStorageOrDefaults);
  }, [cardId, candidateAccounts, hasLiveAccounts]);

  const toggleAccount = (id: string) => {
    const updated = selectedIds.includes(id)
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id];
    setSelectedIds(updated);
    saveGraphAccounts(cardId, updated);
  };

  const selectAll = () => {
    const allIds = candidateAccounts.map((a) => a.id);
    setSelectedIds(allIds);
    saveGraphAccounts(cardId, allIds);
  };

  const selectNone = () => {
    setSelectedIds([]);
    saveGraphAccounts(cardId, []);
  };

  return { selectedIds, toggleAccount, selectAll, selectNone };
}

interface CommonProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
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
  accountsList: any[];
  classifications: AccountClassificationMap;
  ownership: AccountOwnershipMap;
  isSimpleFinConnected: boolean;
  padding: string;
  isH1: boolean;
  getTitle: (id: string, fallback: string) => string;
  isEditMode?: boolean;
  accountSnapshots?: { accountId: string; date: string; balance: number }[];
}

// -------------------------------------------------------------------------
// 1. Assets & Liabilities History Card
// -------------------------------------------------------------------------
interface AssetsLiabilitiesHistoryCardProps extends CommonProps {
  assetsLiabilitiesMonthlyData: any[];
  netWorthTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setNetWorthTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
}

export const AssetsLiabilitiesHistoryCard: React.FC<AssetsLiabilitiesHistoryCardProps> = (props) => {
  const { cardHeight, THEME, accountsList, classifications, isSimpleFinConnected, padding, isH1, getTitle } = props;
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasLiveAccounts = accountsList.length > 0;
  const candidateAccounts = useMemo(() => {
    if (hasLiveAccounts) {
      // Remove loans and mortgages per user request
      return accountsList.filter((a) => {
        const bal = Number(a.balance);
        if (bal < 0) {
          const t = (a.type || '').toLowerCase();
          const n = (a.name || '').toLowerCase();
          if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage')) {
            return false;
          }
        }
        return true;
      });
    }
    return [...DEMO_ASSETS, ...DEMO_LIABILITIES];
  }, [hasLiveAccounts, accountsList]);

  const { selectedIds, toggleAccount, selectAll, selectNone } = useSyncedGraphAccounts(
    'nw_assets_liabilities_history',
    candidateAccounts,
    hasLiveAccounts
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsSettingsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isLiabilityAccount = (a: any) => {
    const bal = Number(a.balance);
    const cat = getAccountCategory(a, classifications);
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    return bal < 0 || cat === 'credit_card' || t.includes('credit') || n.includes('card');
  };

  const scaledData = useMemo(() => {
    const fullAssets = candidateAccounts.filter(a => !isLiabilityAccount(a) && Number(a.balance) > 0).reduce((sum, a) => sum + Number(a.balance), 0);
    const fullLiab = candidateAccounts.filter(a => isLiabilityAccount(a)).reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);

    const selectedAssets = candidateAccounts.filter(a => selectedIds.includes(a.id) && !isLiabilityAccount(a) && Number(a.balance) > 0).reduce((sum, a) => sum + Number(a.balance), 0);
    const selectedLiab = candidateAccounts.filter(a => selectedIds.includes(a.id) && isLiabilityAccount(a)).reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);

    const assetsRatio = fullAssets > 0 ? selectedAssets / fullAssets : 0;
    const liabRatio = fullLiab > 0 ? selectedLiab / fullLiab : 0;

    return props.assetsLiabilitiesMonthlyData.map(d => ({
      ...d,
      assets: Number((d.assets * assetsRatio).toFixed(2)),
      liabilities: Number((d.liabilities * liabRatio).toFixed(2)),
    }));
  }, [selectedIds, candidateAccounts, props.assetsLiabilitiesMonthlyData, classifications]);

  const activeAssetsTotal = useMemo(() => {
    return candidateAccounts.filter(a => selectedIds.includes(a.id) && !isLiabilityAccount(a) && Number(a.balance) > 0).reduce((sum, a) => sum + Number(a.balance), 0);
  }, [selectedIds, candidateAccounts, classifications]);

  const activeLiabilitiesTotal = useMemo(() => {
    return candidateAccounts.filter(a => selectedIds.includes(a.id) && isLiabilityAccount(a)).reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);
  }, [selectedIds, candidateAccounts, classifications]);

  const activeNetWorth = activeAssetsTotal - activeLiabilitiesTotal;

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(scaledData.flatMap(d => [d.assets, d.liabilities])),
    [scaledData]
  );

  const yDomain = useMemo(() => {
    if (!scaledData || scaledData.length === 0) return ['auto', 'auto'];
    let minVal = Infinity;
    let maxVal = -Infinity;
    scaledData.forEach(d => {
      if (d.assets !== undefined && d.assets < minVal) minVal = d.assets;
      if (d.assets !== undefined && d.assets > maxVal) maxVal = d.assets;
      if (d.liabilities !== undefined && d.liabilities < minVal) minVal = d.liabilities;
      if (d.liabilities !== undefined && d.liabilities > maxVal) maxVal = d.liabilities;
    });
    if (minVal === Infinity || maxVal === -Infinity) return ['auto', 'auto'];
    const paddingVal = (maxVal - minVal) * 0.05 || maxVal * 0.02 || 1000;
    const computedMin = Math.max(0, Math.floor(minVal - paddingVal));
    const computedMax = Math.ceil(maxVal + paddingVal);
    return [computedMin, computedMax];
  }, [scaledData]);

  return (
    <div key="nw_assets_liabilities_history" className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 shrink-0">
        <div>
          <h3 className="font-medium text-sm sm:text-base flex items-center gap-1.5">
            <span>{getTitle('nw_assets_liabilities_history', 'Assets & Liabilities History')}</span>
            
            {/* Account Settings Overlay Dropdown Select Box (Only visible when Settings is on) */}
            {props.isEditMode && !isH1 && (
              <div className="relative inline-block text-left" ref={containerRef}>
                <button
                  onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] bg-[#27272A]/40 hover:bg-[#27272A]/80 border border-[#3F3F46]/30 transition-all cursor-pointer font-medium"
                  title="Choose displayed accounts"
                >
                  <span>Accounts ({selectedIds.length}/{candidateAccounts.length})</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>
                
                {isSettingsOpen && (
                  <div className="absolute left-0 mt-1.5 w-64 bg-[#18181B] border border-[#27272A] rounded-xl shadow-2xl p-2.5 z-50 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between border-b border-[#27272A] pb-1.5">
                      <span className="text-xs font-semibold text-white">Display Accounts</span>
                      <div className="flex gap-1.5">
                        <button onClick={selectAll} className="text-[10px] text-blue-400 hover:underline cursor-pointer">All</button>
                        <span className="text-[10px] text-zinc-600">·</span>
                        <button onClick={selectNone} className="text-[10px] text-blue-400 hover:underline cursor-pointer">None</button>
                      </div>
                    </div>
                    <div className={clsx("overflow-y-auto space-y-1 pr-1 card-scroll-container", cardHeight === 2 ? "max-h-28" : "max-h-48")}>
                      {candidateAccounts.map(a => (
                        <label key={a.id} className="flex items-center justify-between p-1.5 rounded hover:bg-[#27272A] cursor-pointer text-xs transition-colors">
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(a.id)}
                              onChange={() => toggleAccount(a.id)}
                              className="rounded border-[#3F3F46] bg-[#18181B] text-[#10B981] focus:ring-emerald-500/20 cursor-pointer"
                            />
                            <div className="truncate">
                              <span className="font-medium text-[#F4F4F5] truncate block">{a.name}</span>
                              {a.orgName && <span className="text-[9px] text-zinc-500 block leading-none">{a.orgName}</span>}
                            </div>
                          </div>
                          <span className={clsx("font-mono text-[11px]", Number(a.balance) < 0 ? "text-rose-400" : "text-emerald-400")}>
                            ${Math.abs(Number(a.balance) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </h3>
          <div className="flex items-center gap-3 mt-0.5 text-xs">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" /> Assets (${(activeAssetsTotal / 1000).toFixed(1)}k)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#F43F5E]" /> Liabilities (${(activeLiabilitiesTotal / 1000).toFixed(1)}k)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <div className="flex items-center bg-[#18181B] p-0.5 rounded-lg border border-white/[0.07]">
            {(['YTD', '3M', '6M', '1Y'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => props.setNetWorthTimeframe(tf)}
                className={clsx(
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-all",
                  props.netWorthTimeframe === tf ? "bg-zinc-800 text-[#F4F4F5] shadow-sm" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isH1 ? (
        <div className="grid grid-cols-3 divide-x divide-white/[0.06] my-auto text-center py-1">
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Assets</span>
            <span className="text-xs sm:text-sm font-semibold tabular-nums text-[#F4F4F5]">
              ${(activeAssetsTotal / 1000).toFixed(1)}k
            </span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Liabilities</span>
            <span className="text-xs sm:text-sm font-semibold tabular-nums text-rose-400">
              -${(activeLiabilitiesTotal / 1000).toFixed(1)}k
            </span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Net Worth</span>
            <span className="text-xs sm:text-sm font-semibold tabular-nums text-[#F4F4F5]">
              ${(activeNetWorth / 1000).toFixed(1)}k
            </span>
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 min-h-0 relative">
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <BarChart data={scaledData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <XAxis dataKey="month" stroke="#27272A" tick={{ fill: '#A1A1AA', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis
                width={48}
                stroke="#27272A"
                tick={{ fill: '#A1A1AA', fontSize: 10 }}
                tickFormatter={yAxisTickFormatter}
                axisLine={false}
                tickLine={false}
                domain={yDomain}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '8px', color: '#F4F4F5' }}
                formatter={(val: number, name: string) => [`$${val.toLocaleString()}`, name === 'assets' ? 'Assets' : 'Liabilities']}
              />
              <Bar dataKey="assets" fill="#10B981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="liabilities" fill="#F43F5E" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};


// -------------------------------------------------------------------------
// 2. Cash Monthly Trend Card
// -------------------------------------------------------------------------
interface CashMonthlyTrendCardProps extends CommonProps {
  cashMonthlyData: any[];
  cashTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setCashTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
  transactions?: any[];
}

export const CashMonthlyTrendCard: React.FC<CashMonthlyTrendCardProps> = (props) => {
  const { cardHeight, THEME, accountsList, classifications, isSimpleFinConnected, padding, isH1, getTitle } = props;
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasLiveAccounts = accountsList.length > 0;
  const candidateAccounts = useMemo(() => {
    const raw = hasLiveAccounts ? accountsList : [...DEMO_ASSETS];
    return raw.filter(a => getAccountCategory(a, classifications) === 'cash');
  }, [hasLiveAccounts, accountsList, classifications]);

  const { selectedIds, toggleAccount, selectAll, selectNone } = useSyncedGraphAccounts(
    'cash_monthly_trend',
    candidateAccounts,
    hasLiveAccounts
  );

  const [granularity, setGranularity] = useState<PlotGranularity>(() => {
    return getSavedPlotGranularity('cash_monthly_trend', 'monthly');
  });
  const cashGradId = useStableGradientId('cashGradientDynamic');

  useEffect(() => {
    const onSync = () => setGranularity(getSavedPlotGranularity('cash_monthly_trend', 'monthly'));
    window.addEventListener('plot-granularity-sync', onSync);
    return () => window.removeEventListener('plot-granularity-sync', onSync);
  }, []);

  const handleSelectGranularity = (opt: PlotGranularity) => {
    setGranularity(opt);
    savePlotGranularity('cash_monthly_trend', opt);
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsSettingsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeTotal = useMemo(() => {
    return candidateAccounts.filter(a => selectedIds.includes(a.id)).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
  }, [selectedIds, candidateAccounts]);

  const selectedCashTransactions = useMemo(() => {
    if (!hasLiveAccounts || !props.transactions || props.transactions.length === 0) return [];
    const selectedAccounts = candidateAccounts.filter(a => selectedIds.includes(a.id));
    if (selectedAccounts.length === 0) return [];
    const selectedAccountIds = new Set(selectedAccounts.map(a => String(a.id)));
    const selectedAccountNames = new Set(
      selectedAccounts.map(a => (a.name || '').toLowerCase()).filter(Boolean)
    );
    return props.transactions.filter((tx) => {
      if (tx.accountId != null && tx.accountId !== '') {
        return selectedAccountIds.has(String(tx.accountId));
      }
      if (tx.accountName) {
        return selectedAccountNames.has(String(tx.accountName).toLowerCase());
      }
      return false;
    });
  }, [hasLiveAccounts, props.transactions, candidateAccounts, selectedIds]);

  const cashSnapshots = useMemo(
    () => aggregateAccountSnapshots(selectedIds, props.accountSnapshots),
    [selectedIds, props.accountSnapshots]
  );

  const scaledData = useMemo(() => {
    if (granularity !== 'monthly' || (hasLiveAccounts && (selectedCashTransactions.length > 0 || cashSnapshots.length > 1))) {
      return generateAccountTrajectory(
        activeTotal,
        props.cashTimeframe,
        granularity,
        'cash',
        0,
        selectedCashTransactions,
        undefined,
        undefined,
        { reconstructFromTransactions: true, snapshots: cashSnapshots }
      );
    }

    const fullChecking = candidateAccounts.filter(a => a.name.toLowerCase().includes('check') || a.type === 'checking').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
    const fullSavings = candidateAccounts.filter(a => !a.name.toLowerCase().includes('check') && a.type !== 'checking').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

    const selChecking = candidateAccounts.filter(a => selectedIds.includes(a.id) && (a.name.toLowerCase().includes('check') || a.type === 'checking')).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
    const selSavings = candidateAccounts.filter(a => selectedIds.includes(a.id) && !(a.name.toLowerCase().includes('check') || a.type === 'checking')).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

    const checkingRatio = fullChecking > 0 ? selChecking / fullChecking : 0;
    const savingsRatio = fullSavings > 0 ? selSavings / fullSavings : 0;

    return props.cashMonthlyData.map(d => {
      const checking = Number((d.checking * checkingRatio).toFixed(2));
      const savings = Number((d.savings * savingsRatio).toFixed(2));
      return {
        ...d,
        checking,
        savings,
        amount: Number((checking + savings).toFixed(2)),
      };
    });
  }, [granularity, activeTotal, props.cashTimeframe, selectedIds, candidateAccounts, props.cashMonthlyData, hasLiveAccounts, selectedCashTransactions, cashSnapshots]);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(scaledData.map(d => d.amount)),
    [scaledData]
  );

  const yDomain = useMemo(() => {
    if (!scaledData || scaledData.length === 0) return ['auto', 'auto'];
    const values = scaledData.map(d => d.amount).filter(v => typeof v === 'number');
    if (values.length === 0) return ['auto', 'auto'];
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = maxVal - minVal;
    const pad = range * 0.03 || maxVal * 0.01 || 500;
    const computedMin = Math.max(0, Math.floor(minVal - pad));
    const computedMax = Math.ceil(maxVal + pad);
    return [computedMin, computedMax];
  }, [scaledData]);

  return (
    <div key="cash_monthly_trend" className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 shrink-0">
        <div>
          <h3 className="font-medium text-sm sm:text-base flex items-center gap-1.5">
            <span>{getTitle('cash_monthly_trend', 'Monthly Cash Balance')}</span>
            
            {/* Account Settings Overlay Dropdown Select Box (Only visible when Settings is on) */}
            {props.isEditMode && !isH1 && (
              <div className="relative inline-block text-left" ref={containerRef}>
                <button
                  onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] bg-[#27272A]/40 hover:bg-[#27272A]/80 border border-[#3F3F46]/30 transition-all cursor-pointer font-medium"
                  title="Choose displayed cash accounts"
                >
                  <span>Accounts ({selectedIds.length}/{candidateAccounts.length})</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>
                
                {isSettingsOpen && (
                  <div className="absolute left-0 mt-1.5 w-64 bg-[#18181B] border border-[#27272A] rounded-xl shadow-2xl p-2.5 z-50 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between border-b border-[#27272A] pb-1.5">
                      <span className="text-xs font-semibold text-white">Display Cash Accounts</span>
                      <div className="flex gap-1.5">
                        <button onClick={selectAll} className="text-[10px] text-blue-400 hover:underline cursor-pointer">All</button>
                        <span className="text-[10px] text-zinc-600">·</span>
                        <button onClick={selectNone} className="text-[10px] text-blue-400 hover:underline cursor-pointer">None</button>
                      </div>
                    </div>
                    <div className={clsx("overflow-y-auto space-y-1 pr-1 card-scroll-container", cardHeight === 2 ? "max-h-28" : "max-h-48")}>
                      {candidateAccounts.map(a => (
                        <label key={a.id} className="flex items-center justify-between p-1.5 rounded hover:bg-[#27272A] cursor-pointer text-xs transition-colors">
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(a.id)}
                              onChange={() => toggleAccount(a.id)}
                              className="rounded border-[#3F3F46] bg-[#18181B] text-[#10B981] focus:ring-emerald-500/20 cursor-pointer"
                            />
                            <div className="truncate">
                              <span className="font-medium text-[#F4F4F5] truncate block">{a.name}</span>
                              {a.orgName && <span className="text-[9px] text-zinc-500 block leading-none">{a.orgName}</span>}
                            </div>
                          </div>
                          <span className="tabular-nums text-[11px] text-[#F4F4F5]">
                            ${Math.max(0, Number(a.balance) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </h3>
          <p className={clsx("text-xs mt-0.5 tabular-nums", THEME.textSecondary)}>
            Liquidity total: ${activeTotal.toLocaleString()}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <div className="flex items-center bg-[#18181B] p-0.5 rounded-lg border border-white/[0.07]">
            {(['YTD', '3M', '6M', '1Y'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => props.setCashTimeframe(tf)}
                className={clsx(
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-all",
                  props.cashTimeframe === tf ? "bg-zinc-800 text-[#F4F4F5] shadow-sm" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Plotting Resolution Granularity Selector when Settings is ON */}
      {props.isEditMode && (
        <PlotGranularityBar
          granularity={granularity}
          onChange={handleSelectGranularity}
          className="mb-2"
        />
      )}

      {isH1 ? (
        <div className="grid grid-cols-2 divide-x divide-white/[0.06] my-auto text-center py-1">
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Total Liquid</span>
            <span className="text-sm font-semibold tabular-nums text-[#F4F4F5]">
              ${activeTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Status</span>
            <span className="text-sm font-semibold text-emerald-400">Connected</span>
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 min-h-0 relative">
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart data={scaledData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={cashGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey={granularity === 'monthly' ? 'month' : 'label'} stroke="#27272A" tick={{ fill: '#A1A1AA', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis
                width={48}
                stroke="#27272A"
                tick={{ fill: '#A1A1AA', fontSize: 10 }}
                tickFormatter={yAxisTickFormatter}
                axisLine={false}
                tickLine={false}
                domain={yDomain}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '8px', color: '#F4F4F5' }}
                formatter={(val: number) => [`$${val.toLocaleString()}`, 'Cash Balance']}
              />
              <Area
                type="monotone"
                dataKey="amount"
                stroke="#10B981"
                strokeWidth={2.5}
                fillOpacity={1}
                fill={`url(#${cashGradId})`}
                isAnimationActive={false}
                dot={false}
                activeDot={{ r: 4, stroke: '#10B981', strokeWidth: 2, fill: '#18181B' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};


// -------------------------------------------------------------------------
// 3. Combined Investments Portfolio Trend Card
// -------------------------------------------------------------------------
interface InvestPortfolioTrendCardProps extends CommonProps {
  nonRetirementInvestmentsMonthlyData: any[];
  investmentsTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setInvestmentsTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
  investmentsViewMode: 'breakout' | 'total' | 'vanguard' | 'fidelity';
  setInvestmentsViewMode: (mode: 'breakout' | 'total' | 'vanguard' | 'fidelity') => void;
}

export const InvestPortfolioTrendCard: React.FC<InvestPortfolioTrendCardProps> = (props) => {
  const { cardHeight, THEME, accountsList, classifications, ownership, isSimpleFinConnected, padding, isH1, getTitle } = props;
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasLiveAccounts = accountsList.length > 0;
  const candidateAccounts = useMemo(() => {
    const raw = hasLiveAccounts ? accountsList : [...DEMO_ASSETS];
    return raw.filter(a =>
      getAccountCategory(a, classifications) === 'investment_taxable'
    );
  }, [hasLiveAccounts, accountsList, classifications]);

  const { selectedIds, toggleAccount, selectAll, selectNone } = useSyncedGraphAccounts(
    'inv_portfolio_trend',
    candidateAccounts,
    hasLiveAccounts
  );

  const [granularity, setGranularity] = useState<PlotGranularity>(() => {
    return getSavedPlotGranularity('inv_portfolio_trend', 'monthly');
  });
  const invTotalGradId = useStableGradientId('invNonRetTotalGradDynamic');
  const invSaahirGradId = useStableGradientId('invNonRetSaahirGradDynamic');
  const invYasmeenGradId = useStableGradientId('invNonRetYasmeenGradDynamic');
  const invJointGradId = useStableGradientId('invNonRetJointGradDynamic');

  useEffect(() => {
    const onSync = () => setGranularity(getSavedPlotGranularity('inv_portfolio_trend', 'monthly'));
    window.addEventListener('plot-granularity-sync', onSync);
    return () => window.removeEventListener('plot-granularity-sync', onSync);
  }, []);

  const handleSelectGranularity = (opt: PlotGranularity) => {
    setGranularity(opt);
    savePlotGranularity('inv_portfolio_trend', opt);
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsSettingsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fullSaahir = useMemo(() => candidateAccounts.filter(a => getAccountOwnership(a, ownership) === 'saahir').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [candidateAccounts, ownership]);
  const fullYasmeen = useMemo(() => candidateAccounts.filter(a => getAccountOwnership(a, ownership) === 'yasmeen').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [candidateAccounts, ownership]);
  const fullJoint = useMemo(() => candidateAccounts.filter(a => getAccountOwnership(a, ownership) === 'joint').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [candidateAccounts, ownership]);

  const currentSaahir = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && getAccountOwnership(a, ownership) === 'saahir').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts, ownership]);
  const currentYasmeen = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && getAccountOwnership(a, ownership) === 'yasmeen').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts, ownership]);
  const currentJoint = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && getAccountOwnership(a, ownership) === 'joint').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts, ownership]);

  const displayTrendTotal = currentSaahir + currentYasmeen + currentJoint;

  const investSnapshots = useMemo(
    () => aggregateAccountSnapshots(selectedIds, props.accountSnapshots),
    [selectedIds, props.accountSnapshots]
  );

  const scaledData = useMemo(() => {
    if (granularity !== 'monthly' || (hasLiveAccounts && investSnapshots.length > 1)) {
      const basePoints = generateAccountTrajectory(
        displayTrendTotal,
        props.investmentsTimeframe,
        granularity,
        'aggressive',
        0,
        undefined,
        undefined,
        undefined,
        { reconstructFromTransactions: false, snapshots: investSnapshots }
      );
      const sRatio = displayTrendTotal > 0 ? currentSaahir / displayTrendTotal : 0;
      const yRatio = displayTrendTotal > 0 ? currentYasmeen / displayTrendTotal : 0;
      const jRatio = displayTrendTotal > 0 ? currentJoint / displayTrendTotal : 0;
      return basePoints.map(pt => ({
        ...pt,
        month: pt.label,
        total: pt.amount,
        saahir: Number((pt.amount * sRatio).toFixed(2)),
        yasmeen: Number((pt.amount * yRatio).toFixed(2)),
        joint: Number((pt.amount * jRatio).toFixed(2)),
      }));
    }

    const sRatio = fullSaahir > 0 ? currentSaahir / fullSaahir : 0;
    const yRatio = fullYasmeen > 0 ? currentYasmeen / fullYasmeen : 0;
    const jRatio = fullJoint > 0 ? currentJoint / fullJoint : 0;

    return props.nonRetirementInvestmentsMonthlyData.map(d => {
      const saahir = Number((d.saahir * sRatio).toFixed(2));
      const yasmeen = Number((d.yasmeen * yRatio).toFixed(2));
      const joint = Number((d.joint * jRatio).toFixed(2));
      return {
        ...d,
        saahir,
        yasmeen,
        joint,
        total: Number((saahir + yasmeen + joint).toFixed(2)),
      };
    });
  }, [granularity, displayTrendTotal, props.investmentsTimeframe, selectedIds, fullSaahir, fullYasmeen, fullJoint, currentSaahir, currentYasmeen, currentJoint, props.nonRetirementInvestmentsMonthlyData, hasLiveAccounts, investSnapshots]);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(
      props.investmentsViewMode === 'total'
        ? scaledData.map(d => d.total)
        : scaledData.flatMap(d => [d.saahir, d.yasmeen, ...(currentJoint > 0 ? [d.joint] : [])])
    ),
    [scaledData, props.investmentsViewMode, currentJoint]
  );

  const yDomain = useMemo(() => {
    if (!scaledData || scaledData.length === 0) return ['auto', 'auto'];
    let minVal = Infinity;
    let maxVal = -Infinity;
    scaledData.forEach(d => {
      if (props.investmentsViewMode === 'total') {
        if (d.total < minVal) minVal = d.total;
        if (d.total > maxVal) maxVal = d.total;
      } else {
        if (d.saahir < minVal) minVal = d.saahir;
        if (d.saahir > maxVal) maxVal = d.saahir;
        if (d.yasmeen < minVal) minVal = d.yasmeen;
        if (d.yasmeen > maxVal) maxVal = d.yasmeen;
        if (currentJoint > 0) {
          if (d.joint < minVal) minVal = d.joint;
          if (d.joint > maxVal) maxVal = d.joint;
        }
      }
    });
    if (minVal === Infinity || maxVal === -Infinity) return ['auto', 'auto'];
    const range = maxVal - minVal;
    const pad = range * 0.03 || maxVal * 0.01 || 1000;
    const computedMin = Math.max(0, Math.floor(minVal - pad));
    const computedMax = Math.ceil(maxVal + pad);
    return [computedMin, computedMax];
  }, [scaledData, props.investmentsViewMode, currentJoint]);

  const trendSubtitle = isSimpleFinConnected
    ? (candidateAccounts.length > 0
        ? `Total: $${displayTrendTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })} across selected investment accounts`
        : `Total: $0.00 · No investment accounts connected`)
    : `Total: $${displayTrendTotal.toLocaleString(undefined, { minimumFractionDigits: 0 })} across Saahir ($${(currentSaahir/1000).toFixed(1)}k) & Yasmeen ($${(currentYasmeen/1000).toFixed(1)}k)`;

  return (
    <div key="inv_portfolio_trend" className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 shrink-0">
        <div>
          <h3 className="font-medium text-sm sm:text-base flex items-center gap-1.5">
            <span>{getTitle('inv_portfolio_trend', 'Investments')}</span>
            
            {/* Account Settings Overlay Dropdown Select Box (Only visible when Settings is on) */}
            {props.isEditMode && !isH1 && (
              <div className="relative inline-block text-left" ref={containerRef}>
                <button
                  onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] bg-[#27272A]/40 hover:bg-[#27272A]/80 border border-[#3F3F46]/30 transition-all cursor-pointer font-medium"
                  title="Choose displayed investment accounts"
                >
                  <span>Accounts ({selectedIds.length}/{candidateAccounts.length})</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>
                
                {isSettingsOpen && (
                  <div className="absolute left-0 mt-1.5 w-64 bg-[#18181B] border border-[#27272A] rounded-xl shadow-2xl p-2.5 z-50 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between border-b border-[#27272A] pb-1.5">
                      <span className="text-xs font-semibold text-white">Display Investments</span>
                      <div className="flex gap-1.5">
                        <button onClick={selectAll} className="text-[10px] text-blue-400 hover:underline cursor-pointer">All</button>
                        <span className="text-[10px] text-zinc-600">·</span>
                        <button onClick={selectNone} className="text-[10px] text-blue-400 hover:underline cursor-pointer">None</button>
                      </div>
                    </div>
                    <div className={clsx("overflow-y-auto space-y-1 pr-1 card-scroll-container", cardHeight === 2 ? "max-h-28" : "max-h-48")}>
                      {candidateAccounts.map(a => (
                        <label key={a.id} className="flex items-center justify-between p-1.5 rounded hover:bg-[#27272A] cursor-pointer text-xs transition-colors">
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(a.id)}
                              onChange={() => toggleAccount(a.id)}
                              className="rounded border-[#3F3F46] bg-[#18181B] text-[#10B981] focus:ring-emerald-500/20 cursor-pointer"
                            />
                            <div className="truncate">
                              <span className="font-medium text-[#F4F4F5] truncate block">{a.name}</span>
                              {a.orgName && <span className="text-[9px] text-zinc-500 block leading-none">{a.orgName}</span>}
                            </div>
                          </div>
                          <span className="tabular-nums text-[11px] text-[#F4F4F5]">
                            ${Math.max(0, Number(a.balance) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </h3>
          <p className={clsx("text-xs mt-0.5 tabular-nums", THEME.textSecondary)}>
            {trendSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
          <div className="flex items-center bg-[#18181B] p-0.5 rounded-lg border border-white/[0.07]">
            {(['breakout', 'total'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => props.setInvestmentsViewMode(mode)}
                className={clsx(
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-all capitalize",
                  props.investmentsViewMode === mode ? "bg-zinc-800 text-[#F4F4F5] shadow-sm" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="flex items-center bg-[#18181B] p-0.5 rounded-lg border border-white/[0.07]">
            {(['YTD', '3M', '6M', '1Y'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => props.setInvestmentsTimeframe(tf)}
                className={clsx(
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-all",
                  props.investmentsTimeframe === tf ? "bg-zinc-800 text-[#F4F4F5] shadow-sm" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Plotting Resolution Granularity Selector when Settings is ON */}
      {props.isEditMode && (
        <PlotGranularityBar
          granularity={granularity}
          onChange={handleSelectGranularity}
          className="mb-2"
        />
      )}

      {isH1 ? (
        <div className="grid grid-cols-3 divide-x divide-white/[0.06] my-auto text-center py-1">
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Portfolio Total</span>
            <span className="text-sm font-semibold tabular-nums text-[#F4F4F5]">${displayTrendTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Status</span>
            <span className="text-sm font-semibold tabular-nums text-emerald-400">{isSimpleFinConnected ? `${candidateAccounts.filter(a => selectedIds.includes(a.id)).length} Active` : '+$10,750'}</span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">S&P Benchmark</span>
            <span className="text-sm font-semibold tabular-nums text-zinc-300">+13.2%</span>
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 min-h-0 relative">
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart data={scaledData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={invTotalGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={invSaahirGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={invYasmeenGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#A855F7" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#A855F7" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={invJointGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis dataKey={granularity === 'monthly' ? 'month' : 'label'} stroke="#27272A" tick={{ fill: '#A1A1AA', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis
                width={48}
                stroke="#27272A"
                tick={{ fill: '#A1A1AA', fontSize: 10 }}
                tickFormatter={yAxisTickFormatter}
                axisLine={false}
                tickLine={false}
                domain={yDomain}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '8px', color: '#F4F4F5' }}
                formatter={(val: number, name: string) => [`$${val.toLocaleString()}`, name]}
              />
              {props.investmentsViewMode === 'total' ? (
                <Area
                  type="linear"
                  dataKey="total"
                  name="Total Investments"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fill={`url(#${invTotalGradId})`}
                  isAnimationActive={false}
                dot={false}
                  activeDot={{ r: 4, stroke: '#10B981', strokeWidth: 2, fill: '#18181B' }}
                />
              ) : (
                <>
                  <Area
                    type="linear"
                    dataKey="saahir"
                    name={`Saahir's Investments ($${(currentSaahir/1000).toFixed(1)}k)`}
                    stroke="#10B981"
                    strokeWidth={2}
                    fill={`url(#${invSaahirGradId})`}
                    isAnimationActive={false}
                dot={false}
                    activeDot={{ r: 4, stroke: '#10B981', strokeWidth: 2, fill: '#18181B' }}
                  />
                  <Area
                    type="linear"
                    dataKey="yasmeen"
                    name={`Yasmeen's Investments ($${(currentYasmeen/1000).toFixed(1)}k)`}
                    stroke="#A855F7"
                    strokeWidth={2}
                    fill={`url(#${invYasmeenGradId})`}
                    isAnimationActive={false}
                dot={false}
                    activeDot={{ r: 4, stroke: '#A855F7', strokeWidth: 2, fill: '#18181B' }}
                  />
                  {currentJoint > 0 && (
                    <Area
                      type="linear"
                      dataKey="joint"
                      name={`Joint Investments ($${(currentJoint/1000).toFixed(1)}k)`}
                      stroke="#6366F1"
                      strokeWidth={2}
                      fill={`url(#${invJointGradId})`}
                      isAnimationActive={false}
                dot={false}
                      activeDot={{ r: 4, stroke: '#6366F1', strokeWidth: 2, fill: '#18181B' }}
                    />
                  )}
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};


// -------------------------------------------------------------------------
// 4. Retirement Monthly Trend Card
// -------------------------------------------------------------------------
interface RetirementMonthlyTrendCardProps extends CommonProps {
  retirementMonthlyData: any[];
  retirementTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setRetirementTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
  retirementViewMode: 'breakout' | 'total';
  setRetirementViewMode: (mode: 'breakout' | 'total') => void;
  retirementTotalBalance: number;
  retirementTotalMonthlyContribution: number;
  retirementPersonFilter: 'joint' | 'saahir' | 'yasmeen';
  setRetirementPersonFilter: (filter: 'joint' | 'saahir' | 'yasmeen') => void;
  retirementChartHorizon?: 'trend' | 'projection';
  setRetirementChartHorizon?: (horizon: 'trend' | 'projection') => void;
}

export const RetirementMonthlyTrendCard: React.FC<RetirementMonthlyTrendCardProps> = (props) => {
  const { cardHeight, THEME, accountsList, classifications, ownership, isSimpleFinConnected, padding, isH1, getTitle } = props;
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Local card-only ownership filter so toggling it changes only this card's graph while other cards remain as is
  const [cardPersonFilter, setCardPersonFilter] = useState<'joint' | 'saahir' | 'yasmeen'>('joint');

  const hasLiveAccounts = accountsList.length > 0;
  
  // All household retirement accounts
  const allRetirementAccounts = useMemo(() => {
    const raw = hasLiveAccounts ? accountsList : [...DEMO_ASSETS];
    return raw.filter(a => getAccountCategory(a, classifications) === 'investment_retirement');
  }, [hasLiveAccounts, accountsList, classifications]);

  // Candidate accounts filtered by THIS card's ownership toggle
  const candidateAccounts = useMemo(() => {
    if (cardPersonFilter === 'saahir') {
      return allRetirementAccounts.filter(a => getAccountOwnership(a, ownership) === 'saahir');
    }
    if (cardPersonFilter === 'yasmeen') {
      return allRetirementAccounts.filter(a => getAccountOwnership(a, ownership) === 'yasmeen');
    }
    return allRetirementAccounts;
  }, [allRetirementAccounts, cardPersonFilter, ownership]);

  const { selectedIds, toggleAccount, selectAll, selectNone } = useSyncedGraphAccounts(
    'inv_retirement_bento',
    allRetirementAccounts,
    hasLiveAccounts
  );

  const [granularity, setGranularity] = useState<PlotGranularity>(() => {
    return getSavedPlotGranularity('inv_retirement_bento', 'monthly');
  });
  const retTotalGradId = useStableGradientId('invRetTotalGradDynamic');
  const retEmpGradId = useStableGradientId('invRetEmployerGradDynamic');
  const retRothGradId = useStableGradientId('invRetRothGradDynamic');

  useEffect(() => {
    const onSync = () => setGranularity(getSavedPlotGranularity('inv_retirement_bento', 'monthly'));
    window.addEventListener('plot-granularity-sync', onSync);
    return () => window.removeEventListener('plot-granularity-sync', onSync);
  }, []);

  const handleSelectGranularity = (opt: PlotGranularity) => {
    setGranularity(opt);
    savePlotGranularity('inv_retirement_bento', opt);
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsSettingsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fullEmp = useMemo(() => allRetirementAccounts.filter(a => a.type !== 'roth_ira' && !a.name.toLowerCase().includes('roth')).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [allRetirementAccounts]);
  const fullRoth = useMemo(() => allRetirementAccounts.filter(a => a.type === 'roth_ira' || a.name.toLowerCase().includes('roth')).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [allRetirementAccounts]);

  const currentEmp = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && (a.type !== 'roth_ira' && !a.name.toLowerCase().includes('roth'))).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts]);
  const currentRoth = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && (a.type === 'roth_ira' || a.name.toLowerCase().includes('roth'))).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts]);

  const activeTotal = currentEmp + currentRoth;

  const cardMonthlyContribution = useMemo(() => {
    if (!hasLiveAccounts) {
      if (cardPersonFilter === 'saahir') return 1400;
      if (cardPersonFilter === 'yasmeen') return 1250;
      return 2650;
    }
    const fullTotal = allRetirementAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
    const ratio = fullTotal > 0 ? activeTotal / fullTotal : 0;
    return Math.round(props.retirementTotalMonthlyContribution * ratio);
  }, [hasLiveAccounts, cardPersonFilter, allRetirementAccounts, activeTotal, props.retirementTotalMonthlyContribution]);

  const retSnapshots = useMemo(
    () => aggregateAccountSnapshots(
      candidateAccounts.filter(a => selectedIds.includes(a.id)).map(a => a.id),
      props.accountSnapshots
    ),
    [candidateAccounts, selectedIds, props.accountSnapshots]
  );

  const scaledData = useMemo(() => {
    if (granularity !== 'monthly' || (hasLiveAccounts && retSnapshots.length > 1)) {
      const basePoints = generateAccountTrajectory(
        activeTotal,
        props.retirementTimeframe,
        granularity,
        'moderate',
        0,
        undefined,
        undefined,
        undefined,
        { reconstructFromTransactions: false, snapshots: retSnapshots }
      );
      const empRatio = activeTotal > 0 ? currentEmp / activeTotal : 0;
      const rothRatio = activeTotal > 0 ? currentRoth / activeTotal : 0;
      return basePoints.map(pt => ({
        ...pt,
        month: pt.label,
        total: pt.amount,
        employerPlans: Number((pt.amount * empRatio).toFixed(2)),
        rothIRAs: Number((pt.amount * rothRatio).toFixed(2)),
      }));
    }

    if (!hasLiveAccounts) {
      const demoRatio = activeTotal > 0 ? activeTotal / 109800 : 0;
      return props.retirementMonthlyData.map(d => {
        const employerPlans = Number((d.employerPlans * (fullEmp > 0 ? currentEmp / fullEmp : demoRatio)).toFixed(2));
        const rothIRAs = Number((d.rothIRAs * (fullRoth > 0 ? currentRoth / fullRoth : demoRatio)).toFixed(2));
        return {
          ...d,
          employerPlans,
          rothIRAs,
          total: Number((employerPlans + rothIRAs).toFixed(2)),
        };
      });
    }

    const empRatio = fullEmp > 0 ? currentEmp / fullEmp : 0;
    const rothRatio = fullRoth > 0 ? currentRoth / fullRoth : 0;

    return props.retirementMonthlyData.map(d => {
      const employerPlans = Number((d.employerPlans * empRatio).toFixed(2));
      const rothIRAs = Number((d.rothIRAs * rothRatio).toFixed(2));
      return {
        ...d,
        employerPlans,
        rothIRAs,
        total: Number((employerPlans + rothIRAs).toFixed(2)),
      };
    });
  }, [granularity, activeTotal, props.retirementTimeframe, hasLiveAccounts, fullEmp, fullRoth, currentEmp, currentRoth, props.retirementMonthlyData, retSnapshots]);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(
      props.retirementViewMode === 'total'
        ? scaledData.map(d => d.total)
        : scaledData.flatMap(d => [d.employerPlans, d.rothIRAs])
    ),
    [scaledData, props.retirementViewMode]
  );

  const yDomain = useMemo(() => {
    if (!scaledData || scaledData.length === 0) return ['auto', 'auto'];
    let minVal = Infinity;
    let maxVal = -Infinity;
    scaledData.forEach(d => {
      if (props.retirementViewMode === 'total') {
        if (d.total < minVal) minVal = d.total;
        if (d.total > maxVal) maxVal = d.total;
      } else {
        if (d.employerPlans < minVal) minVal = d.employerPlans;
        if (d.employerPlans > maxVal) maxVal = d.employerPlans;
        if (d.rothIRAs < minVal) minVal = d.rothIRAs;
        if (d.rothIRAs > maxVal) maxVal = d.rothIRAs;
      }
    });
    if (minVal === Infinity || maxVal === -Infinity) return ['auto', 'auto'];
    const range = maxVal - minVal;
    const pad = range * 0.03 || maxVal * 0.01 || 1000;
    const computedMin = Math.max(0, Math.floor(minVal - pad));
    const computedMax = Math.ceil(maxVal + pad);
    return [computedMin, computedMax];
  }, [scaledData, props.retirementViewMode]);

  return (
    <div key="inv_retirement_bento" className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 shrink-0">
        <div>
          <h3 className="font-medium text-sm sm:text-base flex items-center gap-1.5">
            <span>Retirement</span>
            
            {/* Account Settings Overlay Dropdown Select Box (Only visible when Settings is on) */}
            {props.isEditMode && !isH1 && (
              <div className="relative inline-block text-left" ref={containerRef}>
                <button
                  onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] bg-[#27272A]/40 hover:bg-[#27272A]/80 border border-[#3F3F46]/30 transition-all cursor-pointer font-medium"
                  title="Choose displayed retirement accounts"
                >
                  <span>Accounts ({selectedIds.length}/{candidateAccounts.length})</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>
                
                {isSettingsOpen && (
                  <div className="absolute left-0 mt-1.5 w-64 bg-[#18181B] border border-[#27272A] rounded-xl shadow-2xl p-2.5 z-50 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between border-b border-[#27272A] pb-1.5">
                      <span className="text-xs font-semibold text-white">Display Retirement</span>
                      <div className="flex gap-1.5">
                        <button onClick={selectAll} className="text-[10px] text-blue-400 hover:underline cursor-pointer">All</button>
                        <span className="text-[10px] text-zinc-600">·</span>
                        <button onClick={selectNone} className="text-[10px] text-blue-400 hover:underline cursor-pointer">None</button>
                      </div>
                    </div>
                    <div className={clsx("overflow-y-auto space-y-1 pr-1 card-scroll-container", cardHeight === 2 ? "max-h-28" : "max-h-48")}>
                      {candidateAccounts.map(a => (
                        <label key={a.id} className="flex items-center justify-between p-1.5 rounded hover:bg-[#27272A] cursor-pointer text-xs transition-colors">
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(a.id)}
                              onChange={() => toggleAccount(a.id)}
                              className="rounded border-[#3F3F46] bg-[#18181B] text-[#10B981] focus:ring-emerald-500/20 cursor-pointer"
                            />
                            <div className="truncate">
                              <span className="font-medium text-[#F4F4F5] truncate block">{a.name}</span>
                              {a.orgName && <span className="text-[9px] text-zinc-500 block leading-none">{a.orgName}</span>}
                            </div>
                          </div>
                          <span className="font-mono text-[11px] text-emerald-400">
                            ${Math.max(0, Number(a.balance) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-white/[0.06] bg-zinc-800/70 text-zinc-300">
              Tax-Advantaged
            </span>
          </h3>
          <p className={clsx("text-xs mt-0.5 tabular-nums", THEME.textSecondary)}>
            Total: ${activeTotal.toLocaleString()} · Monthly: +${cardMonthlyContribution}/mo
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
          {/* Timeframe Presets (Year / Horizon Buttons) */}
          <div className="flex items-center bg-[#18181B] p-0.5 rounded-lg border border-white/[0.07]">
            {(['YTD', '3M', '6M', '1Y'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => props.setRetirementTimeframe(tf)}
                className={clsx(
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer",
                  props.retirementTimeframe === tf ? "bg-zinc-800 text-[#F4F4F5] shadow-sm" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Options Dropdown Toggle Button */}
          <button
            onClick={() => setIsOptionsOpen(!isOptionsOpen)}
            className={clsx(
              "p-1.5 text-xs font-medium rounded-lg border transition-all flex items-center justify-center cursor-pointer",
              isOptionsOpen
                ? "bg-zinc-800 border-white/[0.12] text-[#F4F4F5]"
                : "bg-[#18181B] border-white/[0.07] text-[#A1A1AA] hover:text-[#F4F4F5]"
            )}
            title="Toggle Options"
          >
            <ChevronDown className={clsx("w-3.5 h-3.5 transition-transform", isOptionsOpen && "rotate-180")} />
          </button>
        </div>
      </div>

      {/* Dynamic Collapsible Options Panel (Shifts the graph) */}
      {isOptionsOpen && (
        <div className="mb-2 p-2 bg-[#18181B]/95 border border-white/[0.07] rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
          {/* Ownership Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-zinc-400 text-[11px] font-medium">Ownership:</span>
            <div className="flex items-center bg-zinc-900 p-0.5 rounded-lg border border-white/[0.07]">
              {(['joint', 'saahir', 'yasmeen'] as const).map((filter) => {
                const label = filter === 'joint' ? 'Joint' : filter === 'saahir' ? 'Saahir' : 'Yasmeen';
                return (
                  <button
                    type="button"
                    key={filter}
                    onClick={() => setCardPersonFilter(filter)}
                    className={clsx(
                      "px-2 py-0.5 text-xs font-medium rounded-md transition-all capitalize cursor-pointer",
                      cardPersonFilter === filter ? "bg-zinc-800 text-[#F4F4F5] font-semibold" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* View Mode: Breakout vs Total */}
          <div className="flex items-center gap-1.5">
            <span className="text-zinc-400 text-[11px] font-medium">View Mode:</span>
            <div className="flex items-center bg-zinc-900 p-0.5 rounded-lg border border-white/[0.07]">
              {(['breakout', 'total'] as const).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  onClick={() => props.setRetirementViewMode(mode)}
                  className={clsx(
                    "px-2.5 py-0.5 text-xs font-medium rounded-md transition-all capitalize cursor-pointer",
                    props.retirementViewMode === mode ? "bg-zinc-800 text-[#F4F4F5] font-semibold" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Plotting Resolution Granularity Selector when Settings is ON */}
      {props.isEditMode && (
        <PlotGranularityBar
          granularity={granularity}
          onChange={handleSelectGranularity}
          className="mb-2"
        />
      )}

      {isH1 ? (
        <div className="grid grid-cols-3 divide-x divide-white/[0.06] my-auto text-center py-1">
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Retirement Total</span>
            <span className="text-sm font-semibold tabular-nums text-[#F4F4F5]">${activeTotal.toLocaleString()}</span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Monthly Savings</span>
            <span className="text-sm font-semibold tabular-nums text-emerald-400">+${props.retirementTotalMonthlyContribution}/mo</span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">YTD Gain</span>
            <span className="text-sm font-semibold tabular-nums text-emerald-400">+$13,100</span>
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 min-h-0 relative">
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart data={scaledData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={retTotalGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={retEmpGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={retRothGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis dataKey={granularity === 'monthly' ? 'month' : 'label'} stroke="#27272A" tick={{ fill: '#A1A1AA', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis
                width={48}
                stroke="#27272A"
                tick={{ fill: '#A1A1AA', fontSize: 10 }}
                tickFormatter={yAxisTickFormatter}
                axisLine={false}
                tickLine={false}
                domain={yDomain}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '8px', color: '#F4F4F5' }}
                formatter={(val: number, name: string) => [`$${val.toLocaleString()}`, name]}
              />
              {props.retirementViewMode === 'total' ? (
                <Area
                  type="linear"
                  dataKey="total"
                  name="Total Retirement"
                  stroke="#6366F1"
                  strokeWidth={2.5}
                  fill={`url(#${retTotalGradId})`}
                  isAnimationActive={false}
                dot={false}
                  activeDot={{ r: 4, stroke: '#6366F1', strokeWidth: 2, fill: '#18181B' }}
                />
              ) : (
                <>
                  <Area
                    type="linear"
                    dataKey="employerPlans"
                    name={`Employer Plans ($${(currentEmp/1000).toFixed(1)}k)`}
                    stroke="#6366F1"
                    strokeWidth={2}
                    fill={`url(#${retEmpGradId})`}
                    isAnimationActive={false}
                dot={false}
                    activeDot={{ r: 4, stroke: '#6366F1', strokeWidth: 2, fill: '#18181B' }}
                  />
                  <Area
                    type="linear"
                    dataKey="rothIRAs"
                    name={`Roth IRAs ($${(currentRoth/1000).toFixed(1)}k)`}
                    stroke="#10B981"
                    strokeWidth={2}
                    fill={`url(#${retRothGradId})`}
                    isAnimationActive={false}
                dot={false}
                    activeDot={{ r: 4, stroke: '#10B981', strokeWidth: 2, fill: '#18181B' }}
                  />
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 5. Retirement Projection Card
// =========================================================================
export interface RetirementProjectionCardProps extends CommonProps {
  retirementProjectionData: any[];
  retirementTargetYear: number;
  setRetirementTargetYear: (yr: number) => void;
  retirementAnnualReturn: number;
  setRetirementAnnualReturn: (rate: number) => void;
  retirementTotalMonthlyContribution: number;
}

export const RetirementProjectionCard: React.FC<RetirementProjectionCardProps> = (props) => {
  const { cardHeight, THEME, padding, isH1 } = props;
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const retProjNestGradId = useStableGradientId('invRetProjNestGrad');
  const retProjContribGradId = useStableGradientId('invRetProjContribGrad');

  const currentYear = new Date().getFullYear();
  const targetYear = props.retirementTargetYear || 2055;
  const yearsRemaining = Math.max(1, targetYear - currentYear);
  const terminalData = props.retirementProjectionData && props.retirementProjectionData.length > 0
    ? props.retirementProjectionData[props.retirementProjectionData.length - 1]
    : null;
  const terminalBalance = terminalData?.balance || 0;
  const totalContributed = terminalData?.contributions || 0;
  const compoundGrowth = Math.max(0, terminalBalance - totalContributed);
  // 4% safe withdrawal rule for annual retirement income:
  const annualSafeWithdrawal = terminalBalance * 0.04;
  const monthlySafeWithdrawal = annualSafeWithdrawal / 12;

  return (
    <div key="inv_retirement_projection" className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2 mb-2 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-medium text-sm sm:text-base">Retirement Projection</h3>
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-800/70 text-zinc-300 border border-white/[0.06] tabular-nums">
              {yearsRemaining} yrs left
            </span>
          </div>
          <p className={clsx("text-xs mt-0.5 tabular-nums", THEME.textSecondary)}>
            Projected Target Balance: <span className="text-[#F4F4F5] font-semibold">${terminalBalance.toLocaleString()}</span> · Safe Paycheck: <span className="text-emerald-400 font-semibold">+${Math.round(monthlySafeWithdrawal).toLocaleString()}/mo</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
          {/* Year Buttons (Only Year shown as buttons as requested) */}
          <div className="flex items-center bg-[#18181B] p-0.5 rounded-lg border border-white/[0.07]">
            {[2055, 2060, 2065].map((yr) => (
              <button
                key={yr}
                onClick={() => props.setRetirementTargetYear(yr)}
                className={clsx(
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer tabular-nums",
                  targetYear === yr ? "bg-zinc-800 text-[#F4F4F5] shadow-sm" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                )}
              >
                {yr}
              </button>
            ))}
          </div>

          {/* Options Dropdown Toggle Button */}
          <button
            onClick={() => setIsOptionsOpen(!isOptionsOpen)}
            className={clsx(
              "p-1.5 text-xs font-medium rounded-lg border transition-all flex items-center justify-center cursor-pointer",
              isOptionsOpen
                ? "bg-zinc-800 border-white/[0.12] text-[#F4F4F5]"
                : "bg-[#18181B] border-white/[0.07] text-[#A1A1AA] hover:text-[#F4F4F5]"
            )}
            title="Toggle Options"
          >
            <ChevronDown className={clsx("w-3.5 h-3.5 transition-transform", isOptionsOpen && "rotate-180")} />
          </button>
        </div>
      </div>

      {/* Dynamic Collapsible Options Panel (Shifts the graph down dynamically) */}
      {isOptionsOpen && (
        <div className="mb-2 p-2 bg-[#18181B]/95 border border-white/[0.07] rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          {/* Fine Tuning Exact Year */}
          <div className="flex items-center gap-2">
            <span className="text-zinc-400 text-[11px] font-medium">Exact Year:</span>
            <div className="flex items-center bg-zinc-900 rounded-lg border border-white/[0.07] overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => props.setRetirementTargetYear(Math.max(currentYear + 1, targetYear - 1))}
                className="px-2.5 py-1 text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-zinc-800 transition-all font-semibold cursor-pointer"
                title="Minus 1 Year"
              >
                -
              </button>
              <span className="px-2.5 py-1 font-semibold tabular-nums text-[#F4F4F5] bg-[#18181B] border-x border-white/[0.07] min-w-[46px] text-center">
                {targetYear}
              </span>
              <button
                type="button"
                onClick={() => props.setRetirementTargetYear(Math.min(2075, targetYear + 1))}
                className="px-2.5 py-1 text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-zinc-800 transition-all font-semibold cursor-pointer"
                title="Plus 1 Year"
              >
                +
              </button>
            </div>
          </div>

          {/* Investment Rate of Return */}
          <div className="flex items-center gap-2">
            <span className="text-zinc-400 text-[11px] font-medium">Expected Return:</span>
            <div className="flex items-center bg-zinc-900 p-0.5 rounded-lg border border-white/[0.07]">
              {[5, 6, 7, 8, 10].map((rate) => (
                <button
                  type="button"
                  key={rate}
                  onClick={() => props.setRetirementAnnualReturn(rate)}
                  className={clsx(
                    "px-2 py-0.5 text-xs font-medium rounded-md transition-all cursor-pointer tabular-nums",
                    props.retirementAnnualReturn === rate ? "bg-zinc-800 text-[#F4F4F5] font-semibold" : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                  )}
                >
                  {rate}%
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Content Chart / Metrics */}
      {isH1 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-white/[0.06] my-auto text-center py-1">
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Target Year</span>
            <span className="text-sm font-semibold tabular-nums text-[#F4F4F5]">{targetYear} ({yearsRemaining} yrs)</span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Projected Nest Egg</span>
            <span className="text-sm font-semibold tabular-nums text-[#F4F4F5]">${terminalBalance.toLocaleString()}</span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Compound Growth</span>
            <span className="text-sm font-semibold tabular-nums text-emerald-400">+${compoundGrowth.toLocaleString()}</span>
          </div>
          <div className="px-2">
            <span className="text-[11px] text-[#A1A1AA] block">Monthly 4% Paycheck</span>
            <span className="text-sm font-semibold tabular-nums text-emerald-400">+${Math.round(monthlySafeWithdrawal).toLocaleString()}/mo</span>
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 min-h-0 relative">
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart data={props.retirementProjectionData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={retProjNestGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={retProjContribGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis dataKey="year" stroke="#27272A" tick={{ fill: '#A1A1AA', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis width={48} stroke="#27272A" tick={{ fill: '#A1A1AA', fontSize: 10 }} tickFormatter={makeCurrencyAxisFormatter(props.retirementProjectionData.map((d: any) => Number(d.balance) || 0))} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#18181B', border: '1px solid #27272A', borderRadius: '8px', color: '#F4F4F5' }}
                formatter={(val: number, name: string) => [`$${val.toLocaleString()}`, name]}
              />
              <Area
                type="monotone"
                dataKey="balance"
                name="Projected Nest Egg"
                stroke="#F59E0B"
                strokeWidth={2.5}
                fill={`url(#${retProjNestGradId})`}
                isAnimationActive={false}
                dot={false}
                activeDot={{ r: 4, stroke: '#F59E0B', strokeWidth: 2, fill: '#18181B' }}
              />
              <Area
                type="monotone"
                dataKey="contributions"
                name="Principal Contributions"
                stroke="#6366F1"
                strokeWidth={1.5}
                fill={`url(#${retProjContribGradId})`}
                isAnimationActive={false}
                dot={false}
                activeDot={{ r: 4, stroke: '#6366F1', strokeWidth: 2, fill: '#18181B' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};
