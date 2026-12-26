import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Sliders, Eye, Check, Banknote, CreditCard, TrendingUp, PiggyBank, Landmark, SlidersHorizontal, Settings, ChevronDown, X, Target
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar, CartesianGrid } from 'recharts';
import clsx from 'clsx';
import { getAccountCategory, getAccountOwnership, getOwnerDisplayName, isAssetAccount, isLiabilityAccount, AccountClassificationMap, AccountOwnershipMap } from '../../lib/accountClassification';
import { CardHeight, CardSize, getCardPadding, getKpiHeroSizeClass } from '../../layoutConfig';
import {
  CARD_DESIGN_RULES,
  UNIFIED_BAR_RADIUS_TUPLE,
  UNIFIED_CHART_GRID_PROPS,
  STANDARD_TREND_TIMEFRAME_OPTIONS,
  NORDIC_AREA_CURSOR,
  NORDIC_AREA_CHART_MARGIN,
  NORDIC_AREA_YAXIS_PADDING,
  getNordicActiveDot,
  getEdgeMinMaxLabels,
  computeAreaYDomain,
  getCardHeaderTitleClass,
  type DynamicTrendTimeframe,
  getDynamicTrendTimeframeOptions,
} from '../../cardDesignRules';
import {
  clampTimeframeToProfile,
  computeBalanceHistoryProfile,
} from '../../lib/historyWindowUtils';
import { CardIconBadge, CardMetricStrip, ChartEdgeMinMaxTicks, ChartPeriodDelta, NordicDateChipTooltip } from '../cards/CardPrimitives';
import {
  PlotGranularity,
  PlotGranularityBar,
  getSavedPlotGranularity,
  savePlotGranularity,
  generateAccountTrajectory,
  aggregateAccountSnapshots,
  buildAccountFallbackMap,
  formatSnapshotStartLabel,
  computeNetWorthMomReconciliation,
  makeCurrencyAxisFormatter,
  useStableGradientId
} from '../../lib/chartPlottingUtils';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { GraphToggleChip, SegmentedPillControl } from '../SegmentedPillControl';
import { useChartReplayWave } from '../../lib/motionConfig';
import { CollapsibleTray } from '../MotionPrimitives';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';
import { CurrencyDisplay } from '../CurrencyDisplay';

const TF_OPTIONS = STANDARD_TREND_TIMEFRAME_OPTIONS;

function formatTrendCompactDelta(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(2)}k`;
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

const VIEW_MODE_OPTIONS = [
  { id: 'breakout' as const, label: 'Breakout' },
  { id: 'total' as const, label: 'Total' },
];

function getPersonFilterOptions() {
  return [
    { id: 'joint' as const, label: getOwnerDisplayName('joint') },
    { id: 'primary' as const, label: getOwnerDisplayName('primary') },
    { id: 'partner' as const, label: getOwnerDisplayName('partner') },
  ];
}

const GraphAccountFilterPortal: React.FC<{
  title: string;
  buttonTitle: string;
  candidateAccounts: any[];
  selectedIds: string[];
  toggleAccount: (id: string) => void;
  selectAll: () => void;
  selectNone: () => void;
  showNegativeColor?: boolean;
  positiveColorClass?: string;
}> = ({
  title,
  buttonTitle,
  candidateAccounts,
  selectedIds,
  toggleAccount,
  selectAll,
  selectNone,
  showNegativeColor = false,
  positiveColorClass = 'text-[#F4F4F5]',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const closePortal = React.useCallback(() => setIsOpen(false), []);
  const modalRef = useModalBehavior(isOpen, closePortal);

  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] transition-colors cursor-pointer font-medium"
        title={buttonTitle}
      >
        <span>Accounts ({selectedIds.length}/{candidateAccounts.length})</span>
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>

      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={modalRef}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Filter chart accounts'}
        >
          <div
            className="w-full max-w-sm bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-menu)] shadow-2xl p-4 flex flex-col gap-2.5 text-[var(--pf-ink)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--pf-border)] pb-2.5">
              <span className="text-xs font-semibold text-[var(--pf-ink)]">{title}</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={selectAll} className="text-[11px] text-[var(--pf-accent-ink)] hover:underline cursor-pointer">All</button>
                <span className="text-[10px] text-[var(--pf-ink-muted)]">·</span>
                <button type="button" onClick={selectNone} className="text-[11px] text-[var(--pf-accent-ink)] hover:underline cursor-pointer">None</button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close account filter"
                  className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] ml-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1 pr-1 card-scroll-container">
              {candidateAccounts.map((a) => {
                const bal = Number(a.balance) || 0;
                const balColor = showNegativeColor
                  ? (bal < 0 ? 'text-[var(--pf-neg-ink)]' : 'text-[var(--pf-pos-ink)]')
                  : positiveColorClass;
                return (
                  <label key={a.id} className="flex items-center justify-between p-1.5 rounded-[6px] hover:bg-[var(--pf-surface-alt)] cursor-pointer text-xs transition-colors">
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(a.id)}
                        onChange={() => toggleAccount(a.id)}
                        className="rounded border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)] text-[var(--pf-accent)] cursor-pointer"
                      />
                      <div className="truncate">
                        <span className="font-medium text-[var(--pf-ink)] truncate block">{a.name}</span>
                        {a.orgName && <span className="text-[9px] text-[var(--pf-ink-muted)] block leading-none">{a.orgName}</span>}
                      </div>
                    </div>
                    <span className={clsx('tabular-nums text-[11px]', balColor)}>
                      ${(showNegativeColor ? Math.abs(bal) : Math.max(0, bal)).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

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

function areStringArraysEqual(a: string[], b: string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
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

  const setSelectedIdsIfChanged = (next: string[]) => {
    setSelectedIds((prev) => (areStringArraysEqual(prev, next) ? prev : next));
  };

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
        setSelectedIdsIfChanged(candidateIds);
        return;
      }

      try {
        const parsed = JSON.parse(rawSaved);
        if (Array.isArray(parsed)) {
          // If user explicitly saved an empty selection ("None"), preserve it.
          // If saved IDs are stale demo_* IDs while live accounts are now loaded, reset to live IDs.
          if (parsed.length === 0) {
            setSelectedIdsIfChanged([]);
            return;
          }
          const candidateSet = new Set(candidateIds);
          const validSaved = parsed.filter((id: string) => candidateSet.has(id));
          if (validSaved.length > 0) {
            setSelectedIdsIfChanged(validSaved);
          } else if (hasLiveAccounts && parsed.every((id: string) => String(id).startsWith('demo_'))) {
            setSelectedIdsIfChanged(candidateIds);
          } else {
            setSelectedIdsIfChanged([]);
          }
        }
      } catch {
        setSelectedIdsIfChanged(candidateIds);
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

  const setSelection = (nextIds: string[]) => {
    setSelectedIds(nextIds);
    saveGraphAccounts(cardId, nextIds);
  };

  return { selectedIds, toggleAccount, selectAll, selectNone, setSelection };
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
  rentalProperties?: any[];
}

export const AssetsLiabilitiesHistoryCard: React.FC<AssetsLiabilitiesHistoryCardProps> = React.memo(function AssetsLiabilitiesHistoryCard(props) {
  const { cardHeight, THEME, accountsList, classifications, isSimpleFinConnected, padding, isH1, getTitle, rentalProperties = [] } = props;
  const { cssColor: assetsColor } = useChartColor('nw_assets_liabilities_history', 'emerald');
  const chartReplayWave = useChartReplayWave(props.netWorthTimeframe);

  const hasLiveAccounts = accountsList.length > 0;
  const candidateAccounts = useMemo(() => {
    const bankEntries: any[] = [];
    accountsList.forEach((a) => {
      if (isAssetAccount(a, classifications)) {
        bankEntries.push({
          ...a,
          __alKind: 'asset' as const,
        });
        return;
      }
      if (isLiabilityAccount(a, classifications)) {
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        const resolvedCat = getAccountCategory(a, classifications);
        // Mirror NetWorthMonthlyTrendCard & getRealBankLiabilities: exclude non-rental loans/mortgages
        if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt') {
          return;
        }
        const absBal = Math.abs(Number(a.balance) || 0);
        bankEntries.push({
          ...a,
          balance: -absBal,
          __alKind: 'liability' as const,
        });
      }
    });

    const rentalEntries: any[] = [];
    (Array.isArray(rentalProperties) ? rentalProperties : []).forEach((p: any) => {
      if (!p || typeof p !== 'object') return;
      const val = Number(p.estimatedMarketValue) || 0;
      const mort = Number(p.mortgageBalance) || 0;
      if (val > 0) {
        rentalEntries.push({
          id: `rental_asset_${p.id}`,
          name: `${p.name || 'Rental Property'} (Real Estate)`,
          balance: val,
          category: 'real_estate',
          orgName: p.address || 'Real Estate Portfolio',
          __alKind: 'asset' as const,
        });
      }
      if (mort > 0) {
        rentalEntries.push({
          id: `rental_liab_${p.id}`,
          name: `${p.name || 'Rental Property'} Mortgage`,
          balance: -mort,
          category: 'loan_debt',
          orgName: p.address || 'Real Estate Mortgage',
          __alKind: 'liability' as const,
        });
      }
    });

    return [...bankEntries, ...rentalEntries];
  }, [accountsList, classifications, rentalProperties]);

  const { selectedIds, toggleAccount, selectAll, selectNone } = useSyncedGraphAccounts(
    'nw_assets_liabilities_history',
    candidateAccounts,
    hasLiveAccounts
  );

  const isCandidateLiability = (a: any) => a.__alKind === 'liability';

  const scaledData = useMemo(() => {
    const fullAssets = candidateAccounts.filter((a) => !isCandidateLiability(a) && Number(a.balance) > 0).reduce((sum, a) => sum + Number(a.balance), 0);
    const fullLiab = candidateAccounts.filter((a) => isCandidateLiability(a)).reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);

    const selectedAssets = candidateAccounts.filter((a) => selectedIds.includes(a.id) && !isCandidateLiability(a) && Number(a.balance) > 0).reduce((sum, a) => sum + Number(a.balance), 0);
    const selectedLiab = candidateAccounts.filter((a) => selectedIds.includes(a.id) && isCandidateLiability(a)).reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);

    const assetsRatio = fullAssets > 0 ? selectedAssets / fullAssets : 0;
    const liabRatio = fullLiab > 0 ? selectedLiab / fullLiab : 0;

    return props.assetsLiabilitiesMonthlyData.map(d => ({
      ...d,
      assets: Number((d.assets * assetsRatio).toFixed(2)),
      liabilities: Number((d.liabilities * liabRatio).toFixed(2)),
    }));
  }, [selectedIds, candidateAccounts, props.assetsLiabilitiesMonthlyData]);

  const activeAssetsTotal = useMemo(() => {
    return candidateAccounts.filter((a) => selectedIds.includes(a.id) && !isCandidateLiability(a) && Number(a.balance) > 0).reduce((sum, a) => sum + Number(a.balance), 0);
  }, [selectedIds, candidateAccounts]);

  const activeLiabilitiesTotal = useMemo(() => {
    return candidateAccounts.filter((a) => selectedIds.includes(a.id) && isCandidateLiability(a)).reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);
  }, [selectedIds, candidateAccounts]);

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
    <div key="nw_assets_liabilities_history" className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text relative", padding || getCardPadding(cardHeight))}>
      <div className={clsx("flex flex-col gap-1 shrink-0 min-w-0", !isH1 && "mb-1.5")}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <Landmark className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              {getTitle('nw_assets_liabilities_history', 'Assets & Liabilities History')}
            </h2>

            {/* Account Settings Overlay Dropdown Select Box (Only visible when Settings is on) */}
            {props.isEditMode && !isH1 && (
              <>
                <GraphAccountFilterPortal
                  title="Display Accounts"
                  buttonTitle="Choose displayed accounts"
                  candidateAccounts={candidateAccounts}
                  selectedIds={selectedIds}
                  toggleAccount={toggleAccount}
                  selectAll={selectAll}
                  selectNone={selectNone}
                  showNegativeColor={true}
                />
                <ChartColorPicker
                  cardId="nw_assets_liabilities_history"
                  defaultColorId="emerald"
                  label="Assets & Liabilities"
                  compact
                />
              </>
            )}
          </div>

          {!isH1 && (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
              <SegmentedPillControl
                options={TF_OPTIONS}
                value={props.netWorthTimeframe}
                onChange={props.setNetWorthTimeframe}
                tone="emerald"
                ariaLabel="Net worth timeframe"
              />
            </div>
          )}
        </div>

        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx("flex items-baseline justify-start flex-wrap gap-x-3 gap-y-1 min-w-0", isH1 && "my-auto")}
        >
          <CurrencyDisplay
            value={activeNetWorth}
            animate
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
          />
          <div className="hidden @card-std:flex items-center gap-2.5 text-[11px] @card-std:text-xs min-w-0 overflow-hidden tabular-nums text-[var(--pf-ink-sec)]">
            <span className="flex items-center gap-1 truncate">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: assetsColor }} />
              <span className="truncate">Assets (${(activeAssetsTotal / 1000).toFixed(1)}k)</span>
            </span>
            <span className="flex items-center gap-1 truncate shrink-0">
              <span className="w-2 h-2 rounded-full bg-[var(--pf-neg)] shrink-0" />
              <span className="truncate">Liab (${(activeLiabilitiesTotal / 1000).toFixed(1)}k)</span>
            </span>
          </div>
        </div>
      </div>

      {!isH1 && (
        <div data-chart-wave={chartReplayWave} className="w-full flex-1 min-h-[76px] overflow-hidden relative">
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <BarChart data={scaledData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
              <XAxis dataKey="month" stroke="var(--pf-border)" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={22} />
              <YAxis
                width={48}
                tickCount={4}
                stroke="var(--pf-border)"
                tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }}
                tickFormatter={yAxisTickFormatter}
                axisLine={false}
                tickLine={false}
                domain={yDomain}
              />
              <Tooltip
                cursor={false}
                contentStyle={{ backgroundColor: 'var(--pf-surface)', border: '1px solid var(--pf-border-strong)', borderRadius: '10px', color: 'var(--pf-ink)' }}
                formatter={(val, name) => [`$${Number(val ?? 0).toLocaleString()}`, name === 'assets' ? 'Assets' : 'Liabilities']}
              />
              <Bar
                dataKey="assets"
                fill={assetsColor}
                radius={UNIFIED_BAR_RADIUS_TUPLE}
                activeBar
                isAnimationActive={false}
              />
              <Bar
                dataKey="liabilities"
                fill="var(--pf-neg)"
                radius={UNIFIED_BAR_RADIUS_TUPLE}
                activeBar
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
});


// -------------------------------------------------------------------------
// 2. Cash Monthly Trend Card
// -------------------------------------------------------------------------
interface CashMonthlyTrendCardProps extends CommonProps {
  cashMonthlyData: any[];
  cashTimeframe: DynamicTrendTimeframe;
  setCashTimeframe: (tf: DynamicTrendTimeframe) => void;
  transactions?: any[];
}

export const CashMonthlyTrendCard: React.FC<CashMonthlyTrendCardProps> = React.memo(function CashMonthlyTrendCard(props) {
  const { cardHeight, THEME, accountsList, classifications, isSimpleFinConnected, padding, isH1, getTitle } = props;

  const hasLiveAccounts = accountsList.length > 0;
  const candidateAccounts = useMemo(() => {
    return accountsList.filter(a => getAccountCategory(a, classifications) === 'cash');
  }, [accountsList, classifications]);

  const { selectedIds, toggleAccount, selectAll, selectNone } = useSyncedGraphAccounts(
    'cash_monthly_trend',
    candidateAccounts,
    hasLiveAccounts
  );

  const [granularity, setGranularity] = useState<PlotGranularity>(() => {
    return getSavedPlotGranularity('cash_monthly_trend', 'monthly');
  });
  const { cssColor: cashStroke } = useChartColor('cash_monthly_trend', 'emerald');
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

  const cashSnapshots = useMemo(() => {
    const selectedAccounts = candidateAccounts.filter((a) => selectedIds.includes(a.id));
    const fallbackMap = buildAccountFallbackMap(selectedAccounts, (a) => Math.max(0, Number(a.balance) || 0));
    return aggregateAccountSnapshots(selectedIds, props.accountSnapshots, fallbackMap);
  }, [candidateAccounts, selectedIds, props.accountSnapshots]);

  const selectedCashHistoryProfile = useMemo(
    () =>
      computeBalanceHistoryProfile({
        transactions: selectedCashTransactions,
        snapshots: cashSnapshots,
        reconstructFromTransactions: true,
        isLiveMode: isSimpleFinConnected && hasLiveAccounts,
      }),
    [selectedCashTransactions, cashSnapshots, isSimpleFinConnected, hasLiveAccounts]
  );

  const cashTfOptions = useMemo(
    () => getDynamicTrendTimeframeOptions(selectedCashHistoryProfile),
    [selectedCashHistoryProfile]
  );
  const effectiveCashTf = clampTimeframeToProfile(props.cashTimeframe, selectedCashHistoryProfile, {
    allowYtd: false,
  });
  const cashChartWave = useChartReplayWave(`${effectiveCashTf}|${granularity}`);

  const scaledData = useMemo(() => {
    if (granularity !== 'monthly' || (hasLiveAccounts && (selectedCashTransactions.length > 0 || cashSnapshots.length > 1))) {
      return generateAccountTrajectory(
        activeTotal,
        effectiveCashTf,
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
  }, [granularity, activeTotal, effectiveCashTf, selectedIds, candidateAccounts, props.cashMonthlyData, hasLiveAccounts, selectedCashTransactions, cashSnapshots]);

  const [scrubPoint, setScrubPoint] = useState<{ label: string; amount: number } | null>(null);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(scaledData.map(d => d.amount)),
    [scaledData]
  );

  const edgeTicks = useMemo(
    () => getEdgeMinMaxLabels(scaledData.map(d => d.amount), yAxisTickFormatter),
    [scaledData, yAxisTickFormatter]
  );

  const periodDelta = useMemo(() => {
    if (!scaledData || scaledData.length < 2) return null;
    const first = Number(scaledData[0]?.amount);
    const last = Number(scaledData[scaledData.length - 1]?.amount);
    if (!Number.isFinite(first) || !Number.isFinite(last)) return null;
    const diff = last - first;
    const pct = Math.abs(first) > 0.01 ? (diff / Math.abs(first)) * 100 : 0;
    return { diff, pct };
  }, [scaledData]);

  const yDomain = useMemo(
    () => computeAreaYDomain(scaledData.map((d) => d.amount), { floorZero: false, padRatio: 0.03, minPad: 500 }),
    [scaledData]
  );

  return (
    <div key="cash_monthly_trend" className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text relative", padding || getCardPadding(cardHeight))}>
      <div className={clsx("flex flex-col gap-1 shrink-0 min-w-0", !isH1 && "mb-1.5")}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <Banknote className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              {getTitle('cash_monthly_trend', 'Monthly Cash Balance')}
            </h2>

            {/* Account Settings Overlay Dropdown Select Box (Only visible when Settings is on) */}
            {props.isEditMode && !isH1 && (
              <GraphAccountFilterPortal
                title="Display Cash Accounts"
                buttonTitle="Choose displayed cash accounts"
                candidateAccounts={candidateAccounts}
                selectedIds={selectedIds}
                toggleAccount={toggleAccount}
                selectAll={selectAll}
                selectNone={selectNone}
              />
            )}
          </div>

          {!isH1 && (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
              <SegmentedPillControl
                options={cashTfOptions}
                value={effectiveCashTf}
                onChange={(tf) => {
                  setScrubPoint(null);
                  props.setCashTimeframe(tf);
                }}
                tone="emerald"
                ariaLabel="Cash timeframe"
              />
            </div>
          )}
        </div>

        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx(
            "flex items-baseline justify-start flex-wrap tabular-nums min-w-0",
            CARD_DESIGN_RULES.areaChart.deltaGapClass,
            isH1 && "my-auto"
          )}
        >
          <CurrencyDisplay
            value={scrubPoint ? scrubPoint.amount : activeTotal}
            animate
            instant={Boolean(scrubPoint)}
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
          />
          {!isH1 && scrubPoint ? (
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-[var(--pf-ink-sec)] shrink-0 whitespace-nowrap leading-none">
              <span>{scrubPoint.label}</span>
            </span>
          ) : periodDelta ? (
            <ChartPeriodDelta
              isPositive={periodDelta.diff >= 0}
              amountLabel={`${periodDelta.diff >= 0 ? '+' : ''}${formatTrendCompactDelta(periodDelta.diff)}`}
              detail={` (${periodDelta.diff >= 0 ? '+' : ''}${periodDelta.pct.toFixed(1)}% ${effectiveCashTf})`}
              className={isH1 ? 'hidden @card-std:inline-flex' : undefined}
            />
          ) : null}
        </div>
      </div>

      {/* Plotting Resolution Granularity Selector when Settings is ON */}
      {props.isEditMode && !isH1 && (
        <PlotGranularityBar
          granularity={granularity}
          onChange={handleSelectGranularity}
          colorCardId="cash_monthly_trend"
          defaultColorId="emerald"
          colorLabel="Monthly Cash Balance"
          className="mb-2 shrink-0"
        />
      )}

      {!isH1 && (
        <div data-chart-wave={cashChartWave} className="w-full flex-1 min-h-[76px] overflow-hidden relative">
          <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} bottomOffsetClass="bottom-[30px]" />
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart
              data={scaledData}
              margin={NORDIC_AREA_CHART_MARGIN}
              onMouseMove={(state: any) => {
                if (!state || state.isTooltipActive === false) return;
                const rawIdx = state.activeTooltipIndex;
                const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
                const pt =
                  state.activePayload?.[0]?.payload ??
                  (Number.isInteger(idx) && idx >= 0 && idx < scaledData.length ? scaledData[idx] : null);
                if (pt && typeof pt.amount === 'number') {
                  const lbl = String(granularity === 'monthly' ? (pt.month ?? pt.label ?? '') : (pt.label ?? pt.month ?? ''));
                  setScrubPoint({ label: lbl, amount: pt.amount });
                }
              }}
              onMouseLeave={() => setScrubPoint(null)}
            >
              <defs>
                <linearGradient id={cashGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={cashStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor={cashStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
              </defs>
              <XAxis dataKey={granularity === 'monthly' ? 'month' : 'label'} stroke="var(--pf-border)" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={22} />
              <YAxis hide domain={yDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
              <Tooltip
                cursor={NORDIC_AREA_CURSOR}
                content={<NordicDateChipTooltip />}
              />
              <Area
                type="monotone"
                dataKey="amount"
                stroke={cashStroke}
                strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                fillOpacity={1}
                fill={`url(#${cashGradId})`}
                isAnimationActive={false}
                dot={false}
                activeDot={getNordicActiveDot(cashStroke)}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
});


// -------------------------------------------------------------------------
// 2b. Net Worth Monthly Trend Card (matches Monthly Cash Balance shell)
// -------------------------------------------------------------------------
interface NetWorthMonthlyTrendCardProps extends CommonProps {
  assetsLiabilitiesMonthlyData: any[];
  netWorthTimeframe: 'YTD' | '3M' | '6M' | '1Y';
  setNetWorthTimeframe: (tf: 'YTD' | '3M' | '6M' | '1Y') => void;
  rentalProperties?: any[];
}

export const NetWorthMonthlyTrendCard: React.FC<NetWorthMonthlyTrendCardProps> = React.memo(function NetWorthMonthlyTrendCard(props) {
  const { cardHeight, accountsList, classifications, isSimpleFinConnected, padding, isH1, getTitle, rentalProperties = [] } = props;

  const hasLiveAccounts = accountsList.length > 0;
  const candidateAccounts = useMemo(() => {
    const bankEntries: any[] = [];
    accountsList.forEach((a) => {
      if (isAssetAccount(a, classifications)) {
        bankEntries.push({
          ...a,
          __nwKind: 'asset' as const,
          __nwSignedBalance: Number(a.balance) || 0,
        });
        return;
      }
      if (isLiabilityAccount(a, classifications)) {
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        const resolvedCat = getAccountCategory(a, classifications);
        // Mirror getRealBankLiabilities: exclude non-rental loans/mortgages so total matches Net Worth KPI 1:1
        if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt') {
          return;
        }
        const absBal = Math.abs(Number(a.balance) || 0);
        bankEntries.push({
          ...a,
          balance: -absBal,
          __nwKind: 'liability' as const,
          __nwSignedBalance: -absBal,
        });
      }
    });

    const rentalEntries: any[] = [];
    (Array.isArray(rentalProperties) ? rentalProperties : []).forEach((p: any) => {
      if (!p || typeof p !== 'object') return;
      const val = Number(p.estimatedMarketValue) || 0;
      const mort = Number(p.mortgageBalance) || 0;
      if (val > 0) {
        rentalEntries.push({
          id: `rental_asset_${p.id}`,
          name: `${p.name || 'Rental Property'} (Real Estate)`,
          balance: val,
          category: 'real_estate',
          orgName: p.address || 'Real Estate Portfolio',
          __nwKind: 'asset' as const,
          __nwIsRental: true,
          __nwSignedBalance: val,
        });
      }
      if (mort > 0) {
        rentalEntries.push({
          id: `rental_liab_${p.id}`,
          name: `${p.name || 'Rental Property'} Mortgage`,
          balance: -mort,
          category: 'loan_debt',
          orgName: p.address || 'Real Estate Mortgage',
          __nwKind: 'liability' as const,
          __nwIsRental: true,
          __nwSignedBalance: -mort,
        });
      }
    });

    return [...bankEntries, ...rentalEntries];
  }, [accountsList, classifications, rentalProperties]);

  const { selectedIds, toggleAccount, selectAll, selectNone } = useSyncedGraphAccounts(
    'nw_monthly_trend',
    candidateAccounts,
    hasLiveAccounts || candidateAccounts.length > 0
  );

  const [granularity, setGranularity] = useState<PlotGranularity>(() => {
    return getSavedPlotGranularity('nw_monthly_trend', 'monthly');
  });
  const { cssColor: nwStroke } = useChartColor('nw_monthly_trend', 'emerald');
  const nwGradId = useStableGradientId('netWorthGradientDynamic');

  useEffect(() => {
    const onSync = () => setGranularity(getSavedPlotGranularity('nw_monthly_trend', 'monthly'));
    window.addEventListener('plot-granularity-sync', onSync);
    return () => window.removeEventListener('plot-granularity-sync', onSync);
  }, []);

  const handleSelectGranularity = (opt: PlotGranularity) => {
    setGranularity(opt);
    savePlotGranularity('nw_monthly_trend', opt);
  };

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedAccounts = useMemo(
    () => candidateAccounts.filter((a) => selectedIdSet.has(a.id)),
    [candidateAccounts, selectedIdSet]
  );

  const activeAssetsTotal = useMemo(
    () => selectedAccounts.filter((a) => a.__nwKind === 'asset').reduce((sum, a) => sum + (Number(a.__nwSignedBalance) || 0), 0),
    [selectedAccounts]
  );

  const activeLiabilitiesTotal = useMemo(
    () => selectedAccounts.filter((a) => a.__nwKind === 'liability').reduce((sum, a) => sum + Math.abs(Number(a.__nwSignedBalance) || 0), 0),
    [selectedAccounts]
  );

  const activeNetWorth = activeAssetsTotal - activeLiabilitiesTotal;

  // Build normalized signed daily snapshots across selected bank accounts + constant selected rental equity
  const netWorthSnapshots = useMemo(() => {
    if (!props.accountSnapshots || props.accountSnapshots.length === 0) return [];
    const selectedBank = selectedAccounts.filter((a) => !a.__nwIsRental);
    if (selectedBank.length === 0) return [];

    const liabilityIdSet = new Set(
      selectedBank.filter((a) => a.__nwKind === 'liability').map((a) => String(a.id))
    );
    const bankIds = selectedBank.map((a) => String(a.id));
    const bankIdSet = new Set(bankIds);

    const normalizedSnaps = props.accountSnapshots
      .filter((s) => s && bankIdSet.has(String(s.accountId)))
      .map((s) => {
        const rawBal = Number(s.balance) || 0;
        const signedBal = liabilityIdSet.has(String(s.accountId)) ? -Math.abs(rawBal) : rawBal;
        return { ...s, balance: signedBal };
      });

    const fallbackMap = buildAccountFallbackMap(
      selectedBank,
      (a) => Number(a.__nwSignedBalance) || 0
    );
    const combinedBank = aggregateAccountSnapshots(bankIds, normalizedSnaps, fallbackMap);
    if (combinedBank.length === 0) return [];

    const selectedRentalNet = selectedAccounts
      .filter((a) => a.__nwIsRental)
      .reduce((sum, a) => sum + (Number(a.__nwSignedBalance) || 0), 0);

    if (selectedRentalNet === 0) return combinedBank;
    return combinedBank.map((pt) => ({ ...pt, balance: pt.balance + selectedRentalNet }));
  }, [selectedAccounts, props.accountSnapshots]);

  const nwChartWave = useChartReplayWave(`${props.netWorthTimeframe}|${granularity}`);

  const scaledData = useMemo(() => {
    if (granularity !== 'monthly' || (hasLiveAccounts && isSimpleFinConnected && netWorthSnapshots.length > 1)) {
      return generateAccountTrajectory(
        activeNetWorth,
        props.netWorthTimeframe,
        granularity,
        'moderate',
        0,
        undefined,
        undefined,
        undefined,
        { reconstructFromTransactions: false, snapshots: netWorthSnapshots }
      );
    }

    const fullAssets = candidateAccounts
      .filter((a) => a.__nwKind === 'asset')
      .reduce((sum, a) => sum + (Number(a.__nwSignedBalance) || 0), 0);
    const fullLiab = candidateAccounts
      .filter((a) => a.__nwKind === 'liability')
      .reduce((sum, a) => sum + Math.abs(Number(a.__nwSignedBalance) || 0), 0);

    const assetsRatio = fullAssets > 0 ? activeAssetsTotal / fullAssets : 0;
    const liabRatio = fullLiab > 0 ? activeLiabilitiesTotal / fullLiab : 0;

    return props.assetsLiabilitiesMonthlyData.map((d) => {
      const assets = (Number(d.assets) || 0) * assetsRatio;
      const liabilities = (Number(d.liabilities) || 0) * liabRatio;
      return {
        ...d,
        label: d.month,
        assets,
        liabilities,
        amount: assets - liabilities,
      };
    });
  }, [
    granularity,
    hasLiveAccounts,
    isSimpleFinConnected,
    netWorthSnapshots,
    activeNetWorth,
    activeAssetsTotal,
    activeLiabilitiesTotal,
    candidateAccounts,
    props.netWorthTimeframe,
    props.assetsLiabilitiesMonthlyData,
  ]);

  const [scrubPoint, setScrubPoint] = useState<{ label: string; amount: number } | null>(null);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(scaledData.map((d) => d.amount)),
    [scaledData]
  );

  const edgeTicks = useMemo(
    () => getEdgeMinMaxLabels(scaledData.map((d) => d.amount), yAxisTickFormatter),
    [scaledData, yAxisTickFormatter]
  );

  const periodDelta = useMemo(() => {
    if (!scaledData || scaledData.length < 2) return null;
    const first = Number(scaledData[0]?.amount);
    const last = Number(scaledData[scaledData.length - 1]?.amount);
    if (!Number.isFinite(first) || !Number.isFinite(last)) return null;
    const diff = last - first;
    const pct = Math.abs(first) > 0.01 ? (diff / Math.abs(first)) * 100 : 0;
    return { diff, pct };
  }, [scaledData]);

  const yDomain = useMemo(
    () => computeAreaYDomain(scaledData.map((d) => d.amount), { floorZero: false, padRatio: 0.03, minPad: 500 }),
    [scaledData]
  );

  const snapshotStartLabel = useMemo(
    () => (isSimpleFinConnected ? formatSnapshotStartLabel(netWorthSnapshots) : null),
    [isSimpleFinConnected, netWorthSnapshots]
  );

  const momRecon = useMemo(
    () =>
      isSimpleFinConnected
        ? computeNetWorthMomReconciliation({
            accounts: accountsList,
            snapshots: props.accountSnapshots || [],
            getCategory: (a) => getAccountCategory(a, classifications),
            isLiability: (a) => isLiabilityAccount(a, classifications),
            currentNetWorth: activeNetWorth,
          })
        : null,
    [isSimpleFinConnected, accountsList, props.accountSnapshots, classifications, activeNetWorth]
  );

  const formatReconDelta = (v: number) => {
    const rounded = Math.round(v);
    if (rounded === 0) return '$0';
    return `${rounded > 0 ? '+' : ''}${formatTrendCompactDelta(rounded)}`;
  };

  return (
    <div key="nw_monthly_trend" className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text relative", padding || getCardPadding(cardHeight))}>
      <div className={clsx("flex flex-col gap-1 shrink-0 min-w-0", !isH1 && "mb-1.5")}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <Landmark className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              {getTitle('nw_monthly_trend', 'Monthly Net Worth')}
            </h2>

            {props.isEditMode && !isH1 && (
              <GraphAccountFilterPortal
                title="Display Net Worth Accounts"
                buttonTitle="Choose displayed assets, liabilities, and rental properties"
                candidateAccounts={candidateAccounts}
                selectedIds={selectedIds}
                toggleAccount={toggleAccount}
                selectAll={selectAll}
                selectNone={selectNone}
                showNegativeColor={true}
              />
            )}
          </div>

          {!isH1 && (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
              <SegmentedPillControl
                options={TF_OPTIONS}
                value={props.netWorthTimeframe}
                onChange={(tf) => {
                  setScrubPoint(null);
                  props.setNetWorthTimeframe(tf);
                }}
                tone="emerald"
                ariaLabel="Net worth timeframe"
              />
            </div>
          )}
        </div>

        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx(
            "flex items-baseline justify-start flex-wrap tabular-nums min-w-0",
            CARD_DESIGN_RULES.areaChart.deltaGapClass,
            isH1 && "my-auto"
          )}
        >
          <CurrencyDisplay
            value={scrubPoint ? scrubPoint.amount : activeNetWorth}
            animate
            instant={Boolean(scrubPoint)}
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
          />
          {!isH1 && scrubPoint ? (
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-[var(--pf-ink-sec)] shrink-0 whitespace-nowrap leading-none">
              <span>{scrubPoint.label}</span>
            </span>
          ) : periodDelta ? (
            <ChartPeriodDelta
              isPositive={periodDelta.diff >= 0}
              amountLabel={`${periodDelta.diff >= 0 ? '+' : ''}${formatTrendCompactDelta(periodDelta.diff)}`}
              detail={` (${periodDelta.diff >= 0 ? '+' : ''}${periodDelta.pct.toFixed(1)}% ${props.netWorthTimeframe})`}
              className={isH1 ? 'hidden @card-std:inline-flex' : undefined}
            />
          ) : null}
          {!isH1 && !scrubPoint && snapshotStartLabel && (
            <span className="hidden @card-wide:inline text-[10.5px] font-medium text-[var(--pf-ink-muted)] shrink-0 whitespace-nowrap leading-none">
              · {snapshotStartLabel}
            </span>
          )}
        </div>
      </div>

      {props.isEditMode && !isH1 && (
        <PlotGranularityBar
          granularity={granularity}
          onChange={handleSelectGranularity}
          colorCardId="nw_monthly_trend"
          defaultColorId="emerald"
          colorLabel="Monthly Net Worth"
          className="mb-2 shrink-0"
        />
      )}

      {!isH1 && (
        <>
          <div
            data-chart-wave={nwChartWave}
            role="img"
            aria-label={`Monthly net worth trend over ${props.netWorthTimeframe}. Current net worth $${Math.round(activeNetWorth).toLocaleString()}${snapshotStartLabel ? `. ${snapshotStartLabel}` : ''}.`}
            className="w-full flex-1 min-h-[76px] overflow-hidden relative"
          >
            <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} bottomOffsetClass="bottom-[30px]" />
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <AreaChart
                data={scaledData}
                margin={NORDIC_AREA_CHART_MARGIN}
                onMouseMove={(state: any) => {
                  if (!state || state.isTooltipActive === false) return;
                  const rawIdx = state.activeTooltipIndex;
                  const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
                  const pt =
                    state.activePayload?.[0]?.payload ??
                    (Number.isInteger(idx) && idx >= 0 && idx < scaledData.length ? scaledData[idx] : null);
                  if (pt && typeof pt.amount === 'number') {
                    const lbl = String(granularity === 'monthly' ? (pt.month ?? pt.label ?? '') : (pt.label ?? pt.month ?? ''));
                    setScrubPoint({ label: lbl, amount: pt.amount });
                  }
                }}
                onMouseLeave={() => setScrubPoint(null)}
              >
                <defs>
                  <linearGradient id={nwGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={nwStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                    <stop offset="100%" stopColor={nwStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                  </linearGradient>
                </defs>
                <XAxis dataKey={granularity === 'monthly' ? 'month' : 'label'} stroke="var(--pf-border)" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={22} />
                <YAxis hide domain={yDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                <Tooltip
                  cursor={NORDIC_AREA_CURSOR}
                  content={<NordicDateChipTooltip />}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke={nwStroke}
                  strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                  fillOpacity={1}
                  fill={`url(#${nwGradId})`}
                  isAnimationActive={false}
                  dot={false}
                  activeDot={getNordicActiveDot(nwStroke)}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="sr-only"><table>
            <caption>Monthly net worth trend ({props.netWorthTimeframe})</caption>
            <thead>
              <tr>
                <th>Period</th>
                <th>Net Worth</th>
              </tr>
            </thead>
            <tbody>
              {scaledData.map((pt, i) => (
                <tr key={String(pt.label ?? pt.month ?? i)}>
                  <td>{String(granularity === 'monthly' ? (pt.month ?? pt.label ?? '') : (pt.label ?? pt.month ?? ''))}</td>
                  <td>${Math.round(Number(pt.amount) || 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table></div>

          {cardHeight >= 3 && momRecon && (
            <div className="mt-1.5 pt-1.5 border-t border-[var(--pf-border)] shrink-0">
              <CardMetricStrip
                compact
                divided
                items={[
                  {
                    id: 'nw_recon_cash',
                    label: 'Cash Δ',
                    value: formatReconDelta(momRecon.cashDelta),
                    valueClassName: momRecon.cashDelta >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]',
                  },
                  {
                    id: 'nw_recon_inv',
                    label: 'Invest Δ',
                    value: formatReconDelta(momRecon.investDelta),
                    valueClassName: momRecon.investDelta >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]',
                  },
                  {
                    id: 'nw_recon_debt',
                    label: 'Debt Paydown',
                    value: formatReconDelta(momRecon.debtPaydown),
                    valueClassName: momRecon.debtPaydown >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]',
                  },
                  {
                    id: 'nw_recon_other',
                    label: 'Other/Prop Δ',
                    value: formatReconDelta(momRecon.otherDelta),
                    valueClassName: momRecon.otherDelta >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]',
                  },
                ]}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
});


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

export const InvestPortfolioTrendCard: React.FC<InvestPortfolioTrendCardProps> = React.memo(function InvestPortfolioTrendCard(props) {
  const { cardHeight, THEME, accountsList, classifications, ownership, isSimpleFinConnected, padding, isH1, getTitle } = props;

  const hasLiveAccounts = accountsList.length > 0;
  const candidateAccounts = useMemo(() => {
    return accountsList.filter(a =>
      getAccountCategory(a, classifications) === 'investment_taxable'
    );
  }, [accountsList, classifications]);

  const { selectedIds, toggleAccount, selectAll, selectNone } = useSyncedGraphAccounts(
    'inv_portfolio_trend',
    candidateAccounts,
    hasLiveAccounts
  );

  const [granularity, setGranularity] = useState<PlotGranularity>(() => {
    return getSavedPlotGranularity('inv_portfolio_trend', 'monthly');
  });
  const { cssColor: invStroke } = useChartColor('inv_portfolio_trend', 'emerald');
  const invTotalGradId = useStableGradientId('invNonRetTotalGradDynamic');
  const invPrimaryGradId = useStableGradientId('invNonRetPrimaryGradDynamic');
  const invPartnerGradId = useStableGradientId('invNonRetPartnerGradDynamic');
  const invJointGradId = useStableGradientId('invNonRetJointGradDynamic');
  const invChartWave = useChartReplayWave(`${props.investmentsTimeframe}|${granularity}|${props.investmentsViewMode}`);
  const [, setProfileTick] = useState(0);

  useEffect(() => {
    const onProfiles = () => setProfileTick((n) => n + 1);
    window.addEventListener('pf:owner-profiles-updated', onProfiles);
    return () => window.removeEventListener('pf:owner-profiles-updated', onProfiles);
  }, []);

  useEffect(() => {
    const onSync = () => setGranularity(getSavedPlotGranularity('inv_portfolio_trend', 'monthly'));
    window.addEventListener('plot-granularity-sync', onSync);
    return () => window.removeEventListener('plot-granularity-sync', onSync);
  }, []);

  const handleSelectGranularity = (opt: PlotGranularity) => {
    setGranularity(opt);
    savePlotGranularity('inv_portfolio_trend', opt);
  };

  const fullPrimary = useMemo(() => candidateAccounts.filter(a => getAccountOwnership(a, ownership) === 'primary').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [candidateAccounts, ownership]);
  const fullPartner = useMemo(() => candidateAccounts.filter(a => getAccountOwnership(a, ownership) === 'partner').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [candidateAccounts, ownership]);
  const fullJoint = useMemo(() => candidateAccounts.filter(a => getAccountOwnership(a, ownership) === 'joint').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [candidateAccounts, ownership]);

  const currentPrimary = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && getAccountOwnership(a, ownership) === 'primary').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts, ownership]);
  const currentPartner = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && getAccountOwnership(a, ownership) === 'partner').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts, ownership]);
  const currentJoint = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && getAccountOwnership(a, ownership) === 'joint').reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts, ownership]);

  const displayTrendTotal = currentPrimary + currentPartner + currentJoint;

  const investSnapshots = useMemo(() => {
    const selectedAccounts = candidateAccounts.filter((a) => selectedIds.includes(a.id));
    const fallbackMap = buildAccountFallbackMap(selectedAccounts, (a) => Math.max(0, Number(a.balance) || 0));
    return aggregateAccountSnapshots(selectedIds, props.accountSnapshots, fallbackMap);
  }, [candidateAccounts, selectedIds, props.accountSnapshots]);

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
      const pRatio = displayTrendTotal > 0 ? currentPrimary / displayTrendTotal : 0;
      const sRatio = displayTrendTotal > 0 ? currentPartner / displayTrendTotal : 0;
      const jRatio = displayTrendTotal > 0 ? currentJoint / displayTrendTotal : 0;
      return basePoints.map(pt => ({
        ...pt,
        month: pt.label,
        total: pt.amount,
        primary: Number((pt.amount * pRatio).toFixed(2)),
        partner: Number((pt.amount * sRatio).toFixed(2)),
        joint: Number((pt.amount * jRatio).toFixed(2)),
      }));
    }

    const pRatio = fullPrimary > 0 ? currentPrimary / fullPrimary : 0;
    const sRatio = fullPartner > 0 ? currentPartner / fullPartner : 0;
    const jRatio = fullJoint > 0 ? currentJoint / fullJoint : 0;

    return props.nonRetirementInvestmentsMonthlyData.map(d => {
      const primary = Number(((d.primary ?? 0) * pRatio).toFixed(2));
      const partner = Number(((d.partner ?? 0) * sRatio).toFixed(2));
      const joint = Number(((d.joint ?? 0) * jRatio).toFixed(2));
      return {
        ...d,
        primary,
        partner,
        joint,
        total: Number((primary + partner + joint).toFixed(2)),
      };
    });
  }, [granularity, displayTrendTotal, props.investmentsTimeframe, selectedIds, fullPrimary, fullPartner, fullJoint, currentPrimary, currentPartner, currentJoint, props.nonRetirementInvestmentsMonthlyData, hasLiveAccounts, investSnapshots]);

  const [scrubPoint, setScrubPoint] = useState<{ label: string; amount: number } | null>(null);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(
      props.investmentsViewMode === 'total'
        ? scaledData.map(d => d.total)
        : scaledData.flatMap(d => [d.primary, d.partner, ...(currentJoint > 0 ? [d.joint] : [])])
    ),
    [scaledData, props.investmentsViewMode, currentJoint]
  );

  const edgeTicks = useMemo(
    () =>
      getEdgeMinMaxLabels(
        props.investmentsViewMode === 'total'
          ? scaledData.map(d => d.total)
          : scaledData.flatMap(d => [d.primary, d.partner, ...(currentJoint > 0 ? [d.joint] : [])]),
        yAxisTickFormatter
      ),
    [scaledData, props.investmentsViewMode, currentJoint, yAxisTickFormatter]
  );

  const yDomain = useMemo(() => {
    const vals =
      props.investmentsViewMode === 'total'
        ? scaledData.map((d) => d.total)
        : scaledData.flatMap((d) => [d.primary, d.partner, ...(currentJoint > 0 ? [d.joint] : [])]);
    return computeAreaYDomain(vals, { floorZero: false, padRatio: 0.03, minPad: 1000 });
  }, [scaledData, props.investmentsViewMode, currentJoint]);

  const periodDelta = useMemo(() => {
    if (!scaledData || scaledData.length < 2) return null;
    const first = Number(scaledData[0]?.total) || 0;
    const last = Number(scaledData[scaledData.length - 1]?.total) || 0;
    const diff = last - first;
    const pct = first > 0 ? (diff / first) * 100 : 0;
    return { diff, pct };
  }, [scaledData]);

  return (
    <div key="inv_portfolio_trend" className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text relative", padding || getCardPadding(cardHeight))}>
      <div className={clsx("flex flex-col gap-1 shrink-0 min-w-0", !isH1 && "mb-1.5")}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <TrendingUp className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              {getTitle('inv_portfolio_trend', 'Investments')}
            </h2>

            {/* Account Settings Overlay Dropdown Select Box (Only visible when Settings is on) */}
            {props.isEditMode && !isH1 && (
              <GraphAccountFilterPortal
                title="Display Investments"
                buttonTitle="Choose displayed investment accounts"
                candidateAccounts={candidateAccounts}
                selectedIds={selectedIds}
                toggleAccount={toggleAccount}
                selectAll={selectAll}
                selectNone={selectNone}
              />
            )}
          </div>

          {!isH1 && (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
              <div className="hidden @card-wide:inline-flex shrink-0">
                <SegmentedPillControl
                  options={VIEW_MODE_OPTIONS}
                  value={props.investmentsViewMode === 'total' ? 'total' : 'breakout'}
                  onChange={(mode) => {
                    setScrubPoint(null);
                    props.setInvestmentsViewMode(mode);
                  }}
                  tone="emerald"
                  ariaLabel="Investments view mode"
                />
              </div>

              <SegmentedPillControl
                options={TF_OPTIONS}
                value={props.investmentsTimeframe}
                onChange={(tf) => {
                  setScrubPoint(null);
                  props.setInvestmentsTimeframe(tf);
                }}
                tone="emerald"
                ariaLabel="Investments timeframe"
              />
            </div>
          )}
        </div>

        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx("flex items-baseline justify-between gap-2 tabular-nums min-w-0", isH1 && "my-auto")}
        >
          <div className={clsx("flex items-baseline justify-start flex-wrap min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}>
            <CurrencyDisplay
              value={props.investmentsViewMode === 'total' && scrubPoint ? scrubPoint.amount : displayTrendTotal}
              animate
              instant={Boolean(props.investmentsViewMode === 'total' && scrubPoint)}
              className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
            />
            {!isH1 && props.investmentsViewMode === 'total' && scrubPoint ? (
              <span className="hidden @card-wide:inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-[var(--pf-ink-sec)] shrink-0 whitespace-nowrap leading-none">
                <span>{scrubPoint.label}</span>
              </span>
            ) : periodDelta ? (
              <ChartPeriodDelta
                isPositive={periodDelta.diff >= 0}
                amountLabel={`${periodDelta.diff >= 0 ? '+' : ''}${formatTrendCompactDelta(periodDelta.diff)}`}
                detail={` (${periodDelta.diff >= 0 ? '+' : ''}${periodDelta.pct.toFixed(1)}% ${props.investmentsTimeframe})`}
                className={isH1 ? 'hidden @card-std:inline-flex' : 'hidden @card-wide:inline-flex'}
              />
            ) : null}
          </div>

          {!isH1 && (
            <div className="hidden @card-std:inline-flex @card-wide:hidden shrink-0 max-w-full overflow-x-auto no-scrollbar self-center">
              <SegmentedPillControl
                options={VIEW_MODE_OPTIONS}
                value={props.investmentsViewMode === 'total' ? 'total' : 'breakout'}
                onChange={(mode) => {
                  setScrubPoint(null);
                  props.setInvestmentsViewMode(mode);
                }}
                tone="emerald"
                ariaLabel="Investments view mode"
              />
            </div>
          )}
        </div>
      </div>

      {/* Plotting Resolution Granularity Selector when Settings is ON */}
      {props.isEditMode && !isH1 && (
        <PlotGranularityBar
          granularity={granularity}
          onChange={handleSelectGranularity}
          colorCardId="inv_portfolio_trend"
          defaultColorId="emerald"
          colorLabel="Investments Portfolio"
          className="mb-2 shrink-0"
        />
      )}

      {!isH1 && (
        <div data-chart-wave={invChartWave} className="w-full flex-1 min-h-[76px] overflow-hidden relative">
          <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} bottomOffsetClass="bottom-[30px]" />
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart
              data={scaledData}
              margin={NORDIC_AREA_CHART_MARGIN}
              onMouseMove={(state: any) => {
                if (props.investmentsViewMode !== 'total' || !state || state.isTooltipActive === false) return;
                const rawIdx = state.activeTooltipIndex;
                const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
                const pt =
                  state.activePayload?.[0]?.payload ??
                  (Number.isInteger(idx) && idx >= 0 && idx < scaledData.length ? scaledData[idx] : null);
                if (pt && typeof pt.total === 'number') {
                  const lbl = String(granularity === 'monthly' ? (pt.month ?? pt.label ?? '') : (pt.label ?? pt.month ?? ''));
                  setScrubPoint({ label: lbl, amount: pt.total });
                }
              }}
              onMouseLeave={() => setScrubPoint(null)}
            >
              <defs>
                <linearGradient id={invTotalGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={invStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor={invStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
                <linearGradient id={invPrimaryGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--pf-owner-primary)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor="var(--pf-owner-primary)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
                <linearGradient id={invPartnerGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--pf-owner-partner)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor="var(--pf-owner-partner)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
                <linearGradient id={invJointGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--pf-owner-joint)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor="var(--pf-owner-joint)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
              </defs>
              <XAxis dataKey={granularity === 'monthly' ? 'month' : 'label'} stroke="var(--pf-border)" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={22} />
              <YAxis hide domain={yDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
              {props.investmentsViewMode === 'total' ? (
                <Tooltip cursor={NORDIC_AREA_CURSOR} content={<NordicDateChipTooltip />} />
              ) : (
                <Tooltip
                  cursor={NORDIC_AREA_CURSOR}
                  contentStyle={{ backgroundColor: 'var(--pf-surface)', border: '1px solid var(--pf-border-strong)', borderRadius: '8px', color: 'var(--pf-ink)', fontSize: '11.5px' }}
                  formatter={(val, name) => [`$${Number(val ?? 0).toLocaleString()}`, String(name ?? '')]}
                />
              )}
              {props.investmentsViewMode === 'total' ? (
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Investments"
                  stroke={invStroke}
                  strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                  fill={`url(#${invTotalGradId})`}
                  isAnimationActive={false}
                  dot={false}
                  activeDot={getNordicActiveDot(invStroke)}
                />
              ) : (
                <>
                  <Area
                    type="monotone"
                    dataKey="primary"
                    name={`${getOwnerDisplayName('primary')} Investments ($${(currentPrimary/1000).toFixed(1)}k)`}
                    stroke="var(--pf-owner-primary)"
                    strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx}
                    fill={`url(#${invPrimaryGradId})`}
                    isAnimationActive={false}
                    dot={false}
                    activeDot={getNordicActiveDot('var(--pf-owner-primary)')}
                  />
                  <Area
                    type="monotone"
                    dataKey="partner"
                    name={`${getOwnerDisplayName('partner')} Investments ($${(currentPartner/1000).toFixed(1)}k)`}
                    stroke="var(--pf-owner-partner)"
                    strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx}
                    fill={`url(#${invPartnerGradId})`}
                    isAnimationActive={false}
                    dot={false}
                    activeDot={getNordicActiveDot('var(--pf-owner-partner)')}
                  />
                  {currentJoint > 0 && (
                    <Area
                      type="monotone"
                      dataKey="joint"
                      name={`${getOwnerDisplayName('joint')} Investments ($${(currentJoint/1000).toFixed(1)}k)`}
                      stroke="var(--pf-owner-joint)"
                      strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx}
                      fill={`url(#${invJointGradId})`}
                      isAnimationActive={false}
                      dot={false}
                      activeDot={getNordicActiveDot('var(--pf-owner-joint)')}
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
});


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
  retirementPersonFilter: 'joint' | 'primary' | 'partner';
  setRetirementPersonFilter: (filter: 'joint' | 'primary' | 'partner') => void;
  retirementChartHorizon?: 'trend' | 'projection';
  setRetirementChartHorizon?: (horizon: 'trend' | 'projection') => void;
}

const TARGET_YEAR_OPTIONS = [
  { id: '2055', label: '2055' },
  { id: '2060', label: '2060' },
  { id: '2065', label: '2065' },
] as const;

const RETURN_RATE_OPTIONS = [
  { id: '5', label: '5%' },
  { id: '6', label: '6%' },
  { id: '7', label: '7%' },
  { id: '8', label: '8%' },
  { id: '10', label: '10%' },
] as const;

export const RetirementMonthlyTrendCard: React.FC<RetirementMonthlyTrendCardProps> = React.memo(function RetirementMonthlyTrendCard(props) {
  const { cardHeight, THEME, accountsList, classifications, ownership, isSimpleFinConnected, padding, isH1, getTitle } = props;
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [, setProfileTick] = useState(0);

  useEffect(() => {
    const onProfiles = () => setProfileTick((n) => n + 1);
    window.addEventListener('pf:owner-profiles-updated', onProfiles);
    return () => window.removeEventListener('pf:owner-profiles-updated', onProfiles);
  }, []);

  // Local card-only ownership filter so toggling it changes only this card's graph while other cards remain as is
  const [cardPersonFilter, setCardPersonFilter] = useState<'joint' | 'primary' | 'partner'>('joint');

  const hasLiveAccounts = accountsList.length > 0;
  
  // All household retirement accounts
  const allRetirementAccounts = useMemo(() => {
    return accountsList.filter(a => getAccountCategory(a, classifications) === 'investment_retirement');
  }, [accountsList, classifications]);

  // Candidate accounts filtered by THIS card's ownership toggle
  const candidateAccounts = useMemo(() => {
    if (cardPersonFilter === 'primary') {
      return allRetirementAccounts.filter(a => getAccountOwnership(a, ownership) === 'primary');
    }
    if (cardPersonFilter === 'partner') {
      return allRetirementAccounts.filter(a => getAccountOwnership(a, ownership) === 'partner');
    }
    return allRetirementAccounts;
  }, [allRetirementAccounts, cardPersonFilter, ownership]);

  const { selectedIds, toggleAccount, setSelection } = useSyncedGraphAccounts(
    'inv_retirement_bento',
    allRetirementAccounts,
    hasLiveAccounts
  );

  const candidateIdSet = useMemo(
    () => new Set(candidateAccounts.map((a) => String(a.id))),
    [candidateAccounts]
  );

  // Scoped selection & handlers so switching to Primary/Partner never shows impossible counts like "Accounts (4/2)"
  // and clicking All/None only mutates the active owner's subset without clobbering the other owner.
  const visibleSelectedIds = useMemo(
    () => selectedIds.filter((id) => candidateIdSet.has(String(id))),
    [selectedIds, candidateIdSet]
  );

  const selectAllCandidates = () => {
    const merged = new Set(selectedIds.map(String));
    candidateAccounts.forEach((a) => merged.add(String(a.id)));
    setSelection(Array.from(merged));
  };

  const selectNoneCandidates = () => {
    setSelection(selectedIds.filter((id) => !candidateIdSet.has(String(id))));
  };

  const [granularity, setGranularity] = useState<PlotGranularity>(() => {
    return getSavedPlotGranularity('inv_retirement_bento', 'monthly');
  });
  const { cssColor: retStroke } = useChartColor('inv_retirement_bento', 'purple');
  const retTotalGradId = useStableGradientId('invRetTotalGradDynamic');
  const retEmpGradId = useStableGradientId('invRetEmployerGradDynamic');
  const retRothGradId = useStableGradientId('invRetRothGradDynamic');
  const retChartWave = useChartReplayWave(`${props.retirementTimeframe}|${granularity}|${cardPersonFilter}|${props.retirementViewMode}`);

  useEffect(() => {
    const onSync = () => setGranularity(getSavedPlotGranularity('inv_retirement_bento', 'monthly'));
    window.addEventListener('plot-granularity-sync', onSync);
    return () => window.removeEventListener('plot-granularity-sync', onSync);
  }, []);

  const handleSelectGranularity = (opt: PlotGranularity) => {
    setGranularity(opt);
    savePlotGranularity('inv_retirement_bento', opt);
  };

  const fullEmp = useMemo(() => allRetirementAccounts.filter(a => a.type !== 'roth_ira' && !a.name.toLowerCase().includes('roth')).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [allRetirementAccounts]);
  const fullRoth = useMemo(() => allRetirementAccounts.filter(a => a.type === 'roth_ira' || a.name.toLowerCase().includes('roth')).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [allRetirementAccounts]);

  const currentEmp = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && (a.type !== 'roth_ira' && !a.name.toLowerCase().includes('roth'))).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts]);
  const currentRoth = useMemo(() => candidateAccounts.filter(a => selectedIds.includes(a.id) && (a.type === 'roth_ira' || a.name.toLowerCase().includes('roth'))).reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0), [selectedIds, candidateAccounts]);

  const activeTotal = currentEmp + currentRoth;

  const cardMonthlyContribution = useMemo(() => {
    if (!hasLiveAccounts && !isSimpleFinConnected) {
      if (cardPersonFilter === 'primary') return 1400;
      if (cardPersonFilter === 'partner') return 1250;
      return 2650;
    }
    const fullTotal = allRetirementAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
    const ratio = fullTotal > 0 ? activeTotal / fullTotal : 0;
    return Math.round(props.retirementTotalMonthlyContribution * ratio);
  }, [hasLiveAccounts, isSimpleFinConnected, cardPersonFilter, allRetirementAccounts, activeTotal, props.retirementTotalMonthlyContribution]);

  const retSnapshots = useMemo(() => {
    const selectedAccounts = candidateAccounts.filter((a) => selectedIds.includes(a.id));
    const fallbackMap = buildAccountFallbackMap(selectedAccounts, (a) => Math.max(0, Number(a.balance) || 0));
    return aggregateAccountSnapshots(
      selectedAccounts.map((a) => a.id),
      props.accountSnapshots,
      fallbackMap
    );
  }, [candidateAccounts, selectedIds, props.accountSnapshots]);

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

  const [scrubPoint, setScrubPoint] = useState<{ label: string; amount: number } | null>(null);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(
      props.retirementViewMode === 'total'
        ? scaledData.map(d => d.total)
        : scaledData.flatMap(d => [d.employerPlans, d.rothIRAs])
    ),
    [scaledData, props.retirementViewMode]
  );

  const edgeTicks = useMemo(
    () =>
      getEdgeMinMaxLabels(
        props.retirementViewMode === 'total'
          ? scaledData.map(d => d.total)
          : scaledData.flatMap(d => [d.employerPlans, d.rothIRAs]),
        yAxisTickFormatter
      ),
    [scaledData, props.retirementViewMode, yAxisTickFormatter]
  );

  const yDomain = useMemo(() => {
    const vals =
      props.retirementViewMode === 'total'
        ? scaledData.map((d) => d.total)
        : scaledData.flatMap((d) => [d.employerPlans, d.rothIRAs]);
    return computeAreaYDomain(vals, { floorZero: false, padRatio: 0.03, minPad: 1000 });
  }, [scaledData, props.retirementViewMode]);

  return (
    <div key="inv_retirement_bento" className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text relative", padding || getCardPadding(cardHeight))}>
      <div className={clsx("flex flex-col gap-1 shrink-0 min-w-0", !isH1 && "mb-1.5")}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <PiggyBank className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              Retirement
            </h2>

            {/* Account Settings Overlay Dropdown Select Box (Only visible when Settings is on) */}
            {props.isEditMode && !isH1 && (
              <GraphAccountFilterPortal
                title="Display Retirement"
                buttonTitle="Choose displayed retirement accounts"
                candidateAccounts={candidateAccounts}
                selectedIds={visibleSelectedIds}
                toggleAccount={toggleAccount}
                selectAll={selectAllCandidates}
                selectNone={selectNoneCandidates}
                positiveColorClass="text-[var(--pf-pos-ink)]"
              />
            )}

            <span className="hidden @card-wide:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] shrink-0">
              Tax-Advantaged
            </span>
          </div>

          {!isH1 && (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
              {/* Timeframe Presets (Year / Horizon Buttons) */}
              <SegmentedPillControl
                options={TF_OPTIONS}
                value={props.retirementTimeframe}
                onChange={(tf) => {
                  setScrubPoint(null);
                  props.setRetirementTimeframe(tf);
                }}
                tone="purple"
                ariaLabel="Retirement timeframe"
              />

              {/* Options Dropdown Toggle Button */}
              <GraphToggleChip
                pressed={isOptionsOpen}
                onClick={() => setIsOptionsOpen(!isOptionsOpen)}
                tone="purple"
                ariaLabel="Toggle chart options"
                ariaExpanded={isOptionsOpen}
                title="Toggle Options"
                icon={<ChevronDown className={clsx("w-3.5 h-3.5 transition-transform duration-200", isOptionsOpen && "rotate-180")} />}
              />
            </div>
          )}
        </div>

        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx(
            "flex items-baseline justify-start flex-wrap tabular-nums min-w-0",
            CARD_DESIGN_RULES.areaChart.deltaGapClass,
            isH1 && "my-auto"
          )}
        >
          <CurrencyDisplay
            value={props.retirementViewMode === 'total' && scrubPoint ? scrubPoint.amount : activeTotal}
            animate
            instant={Boolean(props.retirementViewMode === 'total' && scrubPoint)}
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
          />
          {!isH1 && props.retirementViewMode === 'total' && scrubPoint ? (
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-[var(--pf-ink-sec)] shrink-0 whitespace-nowrap leading-none">
              <span>{scrubPoint.label}</span>
            </span>
          ) : (
            <span className="hidden @card-std:inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-[var(--pf-pos-ink)] shrink-0 whitespace-nowrap leading-none">
              +${cardMonthlyContribution.toLocaleString()}/mo
            </span>
          )}
        </div>
      </div>

      {/* Dynamic Collapsible Options Panel (Shifts the graph smoothly) */}
      <CollapsibleTray isOpen={isOptionsOpen && !isH1} className="shrink-0">
        <div className="mb-2 p-2 bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
          {/* Ownership Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--pf-ink-muted)] text-[11px] font-medium">Ownership:</span>
            <SegmentedPillControl
              options={getPersonFilterOptions()}
              value={cardPersonFilter}
              onChange={(val) => {
                setScrubPoint(null);
                setCardPersonFilter(val);
              }}
              tone="purple"
              ariaLabel="Retirement ownership filter"
            />
          </div>

          {/* View Mode: Breakout vs Total */}
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--pf-ink-muted)] text-[11px] font-medium">View Mode:</span>
            <SegmentedPillControl
              options={VIEW_MODE_OPTIONS}
              value={props.retirementViewMode}
              onChange={(mode) => {
                setScrubPoint(null);
                props.setRetirementViewMode(mode);
              }}
              tone="purple"
              ariaLabel="Retirement view mode"
            />
          </div>
        </div>
      </CollapsibleTray>

      {/* Plotting Resolution Granularity & Color Control when Settings is ON */}
      {props.isEditMode && !isH1 && (
        <PlotGranularityBar
          granularity={granularity}
          onChange={handleSelectGranularity}
          themeColor="indigo"
          colorCardId="inv_retirement_bento"
          defaultColorId="purple"
          colorLabel="Retirement Trend"
          className="mb-2 shrink-0"
        />
      )}

      {!isH1 && (
        <div data-chart-wave={retChartWave} className="w-full flex-1 min-h-[76px] overflow-hidden relative">
          <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} bottomOffsetClass="bottom-[30px]" />
          <ResponsiveContainer width="100%" height="100%" debounce={60}>
            <AreaChart
              data={scaledData}
              margin={NORDIC_AREA_CHART_MARGIN}
              onMouseMove={(state: any) => {
                if (props.retirementViewMode !== 'total' || !state || state.isTooltipActive === false) return;
                const rawIdx = state.activeTooltipIndex;
                const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
                const pt =
                  state.activePayload?.[0]?.payload ??
                  (Number.isInteger(idx) && idx >= 0 && idx < scaledData.length ? scaledData[idx] : null);
                if (pt && typeof pt.total === 'number') {
                  const lbl = String(granularity === 'monthly' ? (pt.month ?? pt.label ?? '') : (pt.label ?? pt.month ?? ''));
                  setScrubPoint({ label: lbl, amount: pt.total });
                }
              }}
              onMouseLeave={() => setScrubPoint(null)}
            >
              <defs>
                <linearGradient id={retTotalGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={retStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor={retStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
                <linearGradient id={retEmpGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={retStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor={retStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
                <linearGradient id={retRothGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--pf-pos)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor="var(--pf-pos)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
              </defs>
              <XAxis dataKey={granularity === 'monthly' ? 'month' : 'label'} stroke="var(--pf-border)" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={22} />
              <YAxis hide domain={yDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
              {props.retirementViewMode === 'total' ? (
                <Tooltip cursor={NORDIC_AREA_CURSOR} content={<NordicDateChipTooltip />} />
              ) : (
                <Tooltip
                  cursor={NORDIC_AREA_CURSOR}
                  contentStyle={{ backgroundColor: 'var(--pf-surface)', border: '1px solid var(--pf-border-strong)', borderRadius: '8px', color: 'var(--pf-ink)', fontSize: '11.5px' }}
                  formatter={(val, name) => [`$${Number(val ?? 0).toLocaleString()}`, String(name ?? '')]}
                />
              )}
              {props.retirementViewMode === 'total' ? (
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Retirement"
                  stroke={retStroke}
                  strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                  fill={`url(#${retTotalGradId})`}
                  isAnimationActive={false}
                  dot={false}
                  activeDot={getNordicActiveDot(retStroke)}
                />
              ) : (
                <>
                  <Area
                    type="monotone"
                    dataKey="employerPlans"
                    name={`Employer Plans ($${(currentEmp/1000).toFixed(1)}k)`}
                    stroke={retStroke}
                    strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx}
                    fill={`url(#${retEmpGradId})`}
                    isAnimationActive={false}
                    dot={false}
                    activeDot={getNordicActiveDot(retStroke)}
                  />
                  <Area
                    type="monotone"
                    dataKey="rothIRAs"
                    name={`Roth IRAs ($${(currentRoth/1000).toFixed(1)}k)`}
                    stroke="var(--pf-pos)"
                    strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx}
                    fill={`url(#${retRothGradId})`}
                    isAnimationActive={false}
                    dot={false}
                    activeDot={getNordicActiveDot('var(--pf-pos)')}
                  />
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
});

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

export const RetirementProjectionCard: React.FC<RetirementProjectionCardProps> = React.memo(function RetirementProjectionCard(props) {
  const { cardHeight, THEME, padding, isH1 } = props;
  const { cssColor: projStroke } = useChartColor('inv_retirement_projection', 'ochre');
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const retProjNestGradId = useStableGradientId('invRetProjNestGrad');
  const retProjContribGradId = useStableGradientId('invRetProjContribGrad');
  const retProjChartWave = useChartReplayWave(`${props.retirementTargetYear}|${props.retirementAnnualReturn}`);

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
    <div key="inv_retirement_projection" className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text relative", padding || getCardPadding(cardHeight))}>
      {/* Header */}
      <div className={clsx("flex flex-col gap-1 shrink-0 min-w-0", !isH1 && "mb-1.5")}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <Target className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>Retirement Projection</h2>
            {props.isEditMode && !isH1 && (
              <ChartColorPicker
                cardId="inv_retirement_projection"
                defaultColorId="ochre"
                label="Retirement Projection"
                compact
              />
            )}
            <span className={clsx(
              isH1 ? "hidden @card-narrow:inline-flex" : "hidden @card-wide:inline-flex",
              "text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] tabular-nums shrink-0"
            )}>
              {yearsRemaining} yrs left
            </span>
          </div>

          {!isH1 && (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
              {/* Year Buttons (Only Year shown as buttons as requested) */}
              <SegmentedPillControl
                options={TARGET_YEAR_OPTIONS}
                value={String(targetYear)}
                onChange={(yr) => props.setRetirementTargetYear(Number(yr))}
                tone="amber"
                ariaLabel="Target retirement year"
              />

              {/* Options Dropdown Toggle Button */}
              <GraphToggleChip
                pressed={isOptionsOpen}
                onClick={() => setIsOptionsOpen(!isOptionsOpen)}
                tone="amber"
                ariaLabel="Toggle chart options"
                ariaExpanded={isOptionsOpen}
                title="Toggle Options"
                icon={<ChevronDown className={clsx("w-3.5 h-3.5 transition-transform duration-200", isOptionsOpen && "rotate-180")} />}
              />
            </div>
          )}
        </div>

        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx("flex items-baseline justify-between gap-2 tabular-nums min-w-0", isH1 && "my-auto")}
        >
          <div className={clsx("flex items-baseline justify-start flex-wrap min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}>
            <CurrencyDisplay
              value={terminalBalance}
              showCents={false}
              animate
              className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
            />
            <span className="hidden @card-std:inline-flex text-[11px] sm:text-xs font-medium tabular-nums text-[var(--pf-pos-ink)] shrink-0 whitespace-nowrap leading-none">
              4%: +${Math.round(monthlySafeWithdrawal).toLocaleString()}/mo
            </span>
          </div>

          {!isH1 && (
            <span className="hidden @card-narrow:inline-flex @card-wide:hidden text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] tabular-nums shrink-0 self-center">
              {yearsRemaining} yrs left
            </span>
          )}
        </div>
      </div>

      {/* Dynamic Collapsible Options Panel (Shifts the graph down smoothly) */}
      <CollapsibleTray isOpen={isOptionsOpen && !isH1} className="shrink-0">
        <div className="mb-2 p-2 bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Fine Tuning Exact Year */}
          <div className="flex items-center gap-2">
            <span className="text-[var(--pf-ink-muted)] text-[11px] font-medium">Exact Year:</span>
            <div className="flex items-center bg-[var(--pf-control-track)] rounded-full border border-[var(--pf-border)] overflow-hidden text-xs h-8 sm:h-7">
              <button
                type="button"
                onClick={() => props.setRetirementTargetYear(Math.max(currentYear + 1, targetYear - 1))}
                className="pf-pressable px-2.5 h-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-all font-semibold cursor-pointer"
                title="Minus 1 Year"
              >
                -
              </button>
              <span className="px-2.5 h-full inline-flex items-center font-semibold tabular-nums text-[var(--pf-ink)] border-x border-[var(--pf-border)] min-w-[46px] justify-center">
                {targetYear}
              </span>
              <button
                type="button"
                onClick={() => props.setRetirementTargetYear(Math.min(2075, targetYear + 1))}
                className="pf-pressable px-2.5 h-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-all font-semibold cursor-pointer"
                title="Plus 1 Year"
              >
                +
              </button>
            </div>
          </div>

          {/* Investment Rate of Return */}
          <div className="flex items-center gap-2">
            <span className="text-[var(--pf-ink-muted)] text-[11px] font-medium">Expected Return:</span>
            <SegmentedPillControl
              options={RETURN_RATE_OPTIONS}
              value={String(props.retirementAnnualReturn)}
              onChange={(rate) => props.setRetirementAnnualReturn(Number(rate))}
              tone="amber"
              ariaLabel="Expected annual return rate"
            />
          </div>
        </div>
      </CollapsibleTray>

      {/* Content Chart / Metrics */}
      {!isH1 && (
        (() => {
          const projVals = props.retirementProjectionData.flatMap((d: any) => [
            Number(d.balance) || 0,
            Number(d.contributions) || 0,
          ]);
          const projFormatter = makeCurrencyAxisFormatter(projVals);
          const edgeTicks = getEdgeMinMaxLabels(projVals, projFormatter);
          const projYDomain = computeAreaYDomain(projVals, { floorZero: true });
          return (
            <div data-chart-wave={retProjChartWave} className="w-full flex-1 min-h-[76px] overflow-hidden relative">
              <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} bottomOffsetClass="bottom-[30px]" />
              <ResponsiveContainer width="100%" height="100%" debounce={60}>
                <AreaChart data={props.retirementProjectionData} margin={NORDIC_AREA_CHART_MARGIN}>
                  <defs>
                    <linearGradient id={retProjNestGradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={projStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                      <stop offset="100%" stopColor={projStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                    </linearGradient>
                    <linearGradient id={retProjContribGradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#9B82C9" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                      <stop offset="100%" stopColor="#9B82C9" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="year" stroke="var(--pf-border)" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={24} />
                  <YAxis hide domain={projYDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                  <Tooltip
                    cursor={NORDIC_AREA_CURSOR}
                    contentStyle={{ backgroundColor: 'var(--pf-surface)', border: '1px solid var(--pf-border-strong)', borderRadius: '8px', color: 'var(--pf-ink)', fontSize: '11.5px' }}
                    formatter={(val, name) => [`$${Number(val ?? 0).toLocaleString()}`, String(name ?? '')]}
                  />
                  <Area
                    type="monotone"
                    dataKey="balance"
                    name="Projected Nest Egg"
                    stroke={projStroke}
                    strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                    fill={`url(#${retProjNestGradId})`}
                    isAnimationActive={false}
                    dot={false}
                    activeDot={getNordicActiveDot(projStroke)}
                  />
                  <Area
                    type="monotone"
                    dataKey="contributions"
                    name="Principal Contributions"
                    stroke="#9B82C9"
                    strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx}
                    fill={`url(#${retProjContribGradId})`}
                    isAnimationActive={false}
                    dot={false}
                    activeDot={getNordicActiveDot('#9B82C9')}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          );
        })()
      )}
    </div>
  );
});
