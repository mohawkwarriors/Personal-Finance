import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Flame, Layers, TrendingUp, ShieldCheck, ArrowRightLeft,
  Banknote, ArrowUpRight, CheckCircle2, DollarSign,
  SlidersHorizontal, Settings2, Check, X, Landmark, PiggyBank, Search
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';
import clsx from 'clsx';
import { getDynamicLookbackPillOptions } from '../../cardDesignRules';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, normalizeDensity } from '../../layoutConfig';
import { CardMetricStrip, CardFooter, CardSegmentedBar, CardProgressBar, CardIconBadge, SegmentedPillControl } from '../cards/CardPrimitives';
import { CardCategoryBreakdown, CategoryBreakdownItem } from '../cards/CardCategoryBreakdown';
import {
  isTransferTransaction,
  isTrueIncomeTransaction,
  identifyInternalTransfersAndDuplicates,
  isEligibleSpendTransaction,
  normalizeCategory,
  calculateCategorySpending,
  calculateTrailingYearMonthlyBurn,
  computeNetSpendOutflow,
} from '../../lib/transactionUtils';
import {
  clampLookbackMonthsToProfile,
  computeTransactionHistoryProfile,
  formatLookbackWindowLabel,
  type DynamicLookbackMonths,
  type DynamicLookbackPillId,
} from '../../lib/historyWindowUtils';
import { getAccountCategory, isLiabilityAccount, getRealBankAssets, getRealBankLiabilities, getEffectiveCreditLimit, type AccountClassificationMap } from '../../lib/accountClassification';
import {
  type EmergencyFundConfig,
  EMERGENCY_FUND_CONFIG_KEY,
  EMERGENCY_FUND_LEGACY_ACCOUNT_ID_KEY,
  EMERGENCY_FUND_TARGET_MONTHS_KEY,
  EMERGENCY_FUND_SYNC_EVENT,
  loadEmergencyFundConfig,
  saveEmergencyFundConfig,
  resolveSelectedEmergencyAccounts,
} from '../../lib/emergencyFundStorage';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { CurrencyDisplay } from '../CurrencyDisplay';

interface CardProps {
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
  accounts?: any[];
  transactions?: any[];
  classifications?: AccountClassificationMap;
  isSimpleFinConnected?: boolean;
  isEditMode?: boolean;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="custom-chart-tooltip bg-[#18181B] border border-[#27272A] px-2.5 py-1.5 rounded-lg shadow-xl text-xs">
        <span className="text-[#A1A1AA] block">{label}</span>
        <span className="text-[#F4F4F5] font-semibold">{payload[0].value}</span>
      </div>
    );
  }
  return null;
};

// 1. Debt Payoff & Snowball Tracker
export const DebtPayoffSnowballCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [], classifications = {} }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const debtAccounts = accounts
    .filter((a) => {
      if (!isLiabilityAccount(a, classifications)) return false;
      const t = (a.type || '').toLowerCase();
      const n = (a.name || '').toLowerCase();
      const resolvedCat = getAccountCategory(a, classifications);
      if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt') {
        return false;
      }
      return Math.abs(Number(a.balance) || 0) > 0;
    })
    .sort((a, b) => Math.abs(Number(a.balance) || 0) - Math.abs(Number(b.balance) || 0));
  const totalDebt = debtAccounts.reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0);
  const hasDebt = totalDebt > 0;
  const primaryDebt = debtAccounts[0];
  const estimatedCreditLine = debtAccounts.reduce((sum, a) => sum + getEffectiveCreditLimit(a, 10000), 0);
  const utilizationPct = hasDebt && estimatedCreditLine > 0 ? Math.min(100, Math.max(4, (totalDebt / estimatedCreditLine) * 100)) : 100;

  return (
    <div className={clsx("w-full h-full flex flex-col select-text", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Flame className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Debt Payoff Plan</h2>
        </div>
        <span className={clsx("text-[10px] font-medium shrink-0", hasDebt ? "text-[var(--pf-neg-ink)]" : "text-[var(--pf-pos-ink)]")}>
          {hasDebt ? `${debtAccounts.length} Active` : "Debt Free"}
        </span>
      </div>

      {/* Band 2: Canonical Top-Left Hero Amount */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={totalDebt}
          animate
          compactLargeOnMobile={false}
          className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold", hasDebt ? "text-[var(--pf-neg-ink)]" : "text-[var(--pf-pos-ink)]")}
        />
        <span className="text-[10px] text-[var(--pf-ink-muted)] shrink-0">{hasDebt ? "remaining" : "balance"}</span>
      </div>

      <div className={clsx("space-y-1.5 shrink-0", isH1 ? "mt-auto pt-1" : "my-auto")}>
        {!isH1 && (
          <div className="flex justify-between text-xs text-[var(--pf-ink-sec)]">
            <span className="truncate">
              {hasDebt
                ? (debtAccounts.length > 1 && primaryDebt
                    ? `Smallest: ${primaryDebt.name}`
                    : (primaryDebt ? primaryDebt.name : `${debtAccounts.length} Debt Accounts`))
                : 'No Active Debt Detected'}
            </span>
            <span className={clsx("font-medium shrink-0", hasDebt ? "text-[var(--pf-neg-ink)]" : "text-[var(--pf-pos-ink)]")}>
              {hasDebt ? `${debtAccounts.length} Active` : "100% Cleared"}
            </span>
          </div>
        )}
        <CardProgressBar
          pct={utilizationPct}
          color={hasDebt ? 'var(--pf-neg)' : 'var(--pf-pos)'}
          size={isH1 ? 'micro' : 'standard'}
          ariaLabel="Debt payoff progress"
        />
        {!isH1 && (
          <div className="flex justify-between text-[10px] text-[var(--pf-ink-muted)] tabular-nums">
            <span>{hasDebt ? "Credit line utilization" : "Zero liabilities detected"}</span>
            <span className={hasDebt ? "text-[var(--pf-neg-ink)]" : "text-[var(--pf-pos-ink)]"}>
              {hasDebt ? `${Math.round((totalDebt / Math.max(1, estimatedCreditLine)) * 100)}% used` : "Optimal"}
            </span>
          </div>
        )}
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[var(--pf-border)] text-xs text-[var(--pf-ink-muted)] flex items-center justify-between">
          <span>{hasDebt ? `${debtAccounts.length} Accounts with balance` : "All accounts in good standing"}</span>
          <span className="text-[var(--pf-pos-ink)] font-medium">{hasDebt ? "Paydown Active" : "No debt payments"}</span>
        </div>
      )}
    </div>
  );
};

// 2. Liquidity Distribution Ratio
export const LiquidVsIlliquidRatioCard: React.FC<CardProps> = ({ cardHeight, cardWidth, layoutDensity, accounts = [], classifications = {} }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const cashAccs = accounts.filter((a) => getAccountCategory(a, classifications) === 'cash');
  const cashTotal = cashAccs.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const investAccs = accounts.filter((a) => {
    const cat = getAccountCategory(a, classifications);
    return cat === 'investment_taxable' || cat === 'investment_retirement';
  });
  const investTotal = investAccs.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const assetAccountCount = cashAccs.length + investAccs.length;
  const totalAssets = cashTotal + investTotal;
  const cashPct = totalAssets > 0 ? Math.round((cashTotal / totalAssets) * 100) : 0;
  const investPct = totalAssets > 0 ? Math.max(0, 100 - cashPct) : 0;

  return (
    <div className={clsx("w-full h-full flex flex-col min-h-0 overflow-hidden select-text", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Layers className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Liquidity Distribution</h2>
        </div>
        <span className="text-[10px] font-medium text-[var(--pf-accent-ink)] tabular-nums shrink-0">
          {cashPct}% / {investPct}%
        </span>
      </div>

      {/* Band 2: Canonical Top-Left Hero Amount */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={totalAssets}
          animate
          className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)]")}
        />
      </div>

      {isH1 ? (
        <div className="shrink-0 min-w-0 mt-auto pt-1 space-y-1">
          <CardSegmentedBar
            size="micro"
            items={[
              { id: 'cash', pct: cashPct, color: '#64B88E' },
              { id: 'invest', pct: investPct, color: '#5C9CE6' },
            ]}
            ariaLabel="Liquidity distribution"
          />
        </div>
      ) : (() => {
        const liquidityItems: CategoryBreakdownItem[] = [
          {
            id: 'liquid',
            label: 'Liquid Cash',
            value: cashTotal,
            color: '#64B88E',
            formattedValue: `$${Math.round(cashTotal).toLocaleString()}`,
          },
          {
            id: 'invested',
            label: 'Investments',
            value: investTotal,
            color: '#5C9CE6',
            formattedValue: `$${Math.round(investTotal).toLocaleString()}`,
          },
        ].filter((c) => c.value > 0);
        return (
          <CardCategoryBreakdown
            items={liquidityItems}
            total={totalAssets}
            height={cardHeight}
            width={cardWidth}
            density={layoutDensity}
            centerLabel="Liquidity"
            centerSublabel={`${assetAccountCount} ${assetAccountCount === 1 ? 'Account' : 'Accounts'}`}
            className={cardHeight >= 3 && liquidityItems.length > 1 ? "mt-1.5" : "my-auto"}
          />
        );
      })()}

      {!isH1 && (
        <CardFooter
          density={layoutDensity}
          className="mt-auto"
          left={<span>Asset Accounts: <strong>{assetAccountCount}</strong></span>}
          right={<span className="text-[var(--pf-accent-ink)] font-medium">Live Ratio</span>}
        />
      )}
    </div>
  );
};

// 3. Net Worth Compounding Velocity
export const NetWorthVelocityCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, accounts = [], transactions = [], classifications = {} }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const totalBalance = getRealBankAssets(accounts, classifications) - getRealBankLiabilities(accounts, classifications);
  const incomeTxs = transactions.filter((t) => isTrueIncomeTransaction(t, accounts, classifications, transactions));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const spendTxs = transactions.filter((t) => isEligibleSpendTransaction(t, accounts, classifications));
  const spendMonths = Math.max(1, new Set(spendTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const monthlyInflow = incomeTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0) / incomeMonths;
  const monthlyOutflow = Math.max(0, computeNetSpendOutflow(transactions, accounts, classifications)) / spendMonths;
  const netMonthly = monthlyInflow - monthlyOutflow;

  return (
    <div className={clsx("w-full h-full flex flex-col select-text", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <TrendingUp className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Net Worth Velocity</h2>
        </div>
        {!isH1 && <span className="text-[10px] text-[var(--pf-pos-ink)] font-medium shrink-0">Real-Time Delta</span>}
      </div>

      {/* Band 2: Canonical Top-Left Hero Amount */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={netMonthly}
          showSign="always"
          animate
          compactLargeOnMobile={false}
          className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold", netMonthly >= 0 ? "text-emerald-400" : "text-rose-400")}
          centsClassName={netMonthly >= 0 ? "opacity-90" : undefined}
        />
        {!isH1 && <span className="text-[10px] text-[var(--pf-ink-muted)] shrink-0">recent net flow</span>}
      </div>

      {isH1 ? (
        <div className="mt-auto pt-0.5 flex items-center justify-between text-[10.5px] sm:text-[11px] leading-tight tabular-nums shrink-0">
          <span className="text-[var(--pf-ink-muted)] truncate">In: <strong className="text-emerald-400 font-medium">+${monthlyInflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
          <span className="text-[var(--pf-ink-muted)] truncate">Out: <strong className="text-rose-400 font-medium">-${monthlyOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 my-auto text-xs">
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Total Inflows</span>
            <span className="text-base font-semibold tabular-nums text-emerald-400">+${monthlyInflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
          </div>
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A]">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Total Outflows</span>
            <span className="text-base font-semibold tabular-nums text-rose-400">-${monthlyOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Active Net Assets: <strong>${totalBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong></span>
          <span className={clsx("font-semibold", netMonthly >= 0 ? "text-emerald-400" : "text-rose-400")}>
            {netMonthly >= 0 ? "Positive Cashflow" : "Deficit"}
          </span>
        </div>
      )}
    </div>
  );
};

const EMERGENCY_TARGET_OPTIONS = [
  { id: '3' as const, label: '3M' },
  { id: '6' as const, label: '6M' },
  { id: '9' as const, label: '9M' },
  { id: '12' as const, label: '12M' },
];

// 4. Emergency Runway & Savings Account Gauge
export const EmergencyRunwayCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  accounts = [],
  transactions = [],
  classifications,
  isSimpleFinConnected = false,
  isEditMode = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const [config, setConfig] = useState<EmergencyFundConfig>(() => loadEmergencyFundConfig());
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const configModalRef = useModalBehavior(isEditMode && isConfigOpen, () => setIsConfigOpen(false));

  useEffect(() => {
    if (!isEditMode) {
      setIsConfigOpen(false);
      setSearchFilter('');
    }
  }, [isEditMode]);

  // Keep all Emergency Fund cards, browser tabs, and devices synchronized in real time
  useEffect(() => {
    const syncLocal = () => {
      setConfig(loadEmergencyFundConfig());
    };
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === EMERGENCY_FUND_CONFIG_KEY ||
        e.key === EMERGENCY_FUND_LEGACY_ACCOUNT_ID_KEY ||
        e.key === EMERGENCY_FUND_TARGET_MONTHS_KEY
      ) {
        syncLocal();
      }
    };
    window.addEventListener(EMERGENCY_FUND_SYNC_EVENT, syncLocal);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(EMERGENCY_FUND_SYNC_EVENT, syncLocal);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const cashAccounts = useMemo(
    () => accounts.filter((a: any) => getAccountCategory(a, classifications) === 'cash'),
    [accounts, classifications]
  );

  const effectiveAccounts = cashAccounts;
  const totalAllCash = effectiveAccounts.reduce((sum, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const { mode: effectiveMode, selectedAccounts } = useMemo(
    () => resolveSelectedEmergencyAccounts(config, effectiveAccounts),
    [config, effectiveAccounts]
  );

  const selectedIdSet = useMemo(() => new Set(config.accountIds), [config.accountIds]);
  const isAllMode = effectiveMode === 'all';
  const isSingleAccountMode = !isAllMode && selectedAccounts.length === 1;
  const emergencyFundBalance = isAllMode
    ? totalAllCash
    : selectedAccounts.reduce((sum, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const targetMonths = config.targetMonths;

  // Use trailing dynamic milestone monthly burn rate without intermediate rounding
  const {
    avgMonthlyBurn: actualMonthlyBurn,
    monthsCount: burnMonthsCount,
    windowMonths: burnWindowMonths,
  } = useMemo(
    () => calculateTrailingYearMonthlyBurn(transactions, accounts, classifications || {}, isSimpleFinConnected),
    [transactions, accounts, classifications, isSimpleFinConnected]
  );

  const runwayMonthsExact = actualMonthlyBurn > 0 ? emergencyFundBalance / actualMonthlyBurn : (emergencyFundBalance > 0 ? 99 : 0);
  const runwayMonths = Number(runwayMonthsExact.toFixed(1));
  const targetCushionExact = actualMonthlyBurn * targetMonths;
  const targetCushionRequired = Math.round(targetCushionExact);
  const goalFundedPct = targetCushionExact > 0 ? Math.min(100, Math.round((emergencyFundBalance / targetCushionExact) * 100)) : (emergencyFundBalance > 0 ? 100 : 0);

  const commitConfig = (next: Omit<EmergencyFundConfig, 'updatedAt'>) => {
    const saved = saveEmergencyFundConfig(next, true);
    setConfig(saved);
  };

  const handleSelectAllCash = () => {
    commitConfig({
      mode: 'all',
      accountIds: [],
      targetMonths: config.targetMonths,
    });
  };

  const handleClearSelection = () => {
    commitConfig({
      mode: 'custom',
      accountIds: [],
      targetMonths: config.targetMonths,
    });
  };

  const handleToggleAccount = (accountId: string) => {
    // When switching from 'all' mode, start from the single clicked account so users can quickly pick 1+ accounts
    if (config.mode === 'all') {
      commitConfig({
        mode: 'custom',
        accountIds: [accountId],
        targetMonths: config.targetMonths,
      });
      return;
    }

    const nextIds = config.accountIds.includes(accountId)
      ? config.accountIds.filter((id) => id !== accountId)
      : [...config.accountIds, accountId];

    // Automatically normalize back to 'all' if every live cash account is checked
    const allLiveIds = effectiveAccounts.map((a: any) => a.id);
    const nextSet = new Set(nextIds);
    const matchesAllLive = allLiveIds.length > 0 && allLiveIds.every((id) => nextSet.has(id));

    if (matchesAllLive) {
      handleSelectAllCash();
      return;
    }

    commitConfig({
      mode: 'custom',
      accountIds: nextIds,
      targetMonths: config.targetMonths,
    });
  };

  const handleSetTargetMonths = (months: number) => {
    commitConfig({
      mode: config.mode,
      accountIds: config.accountIds,
      targetMonths: months,
    });
  };

  const filteredAccounts = effectiveAccounts.filter((acc) =>
    (acc.name || '').toLowerCase().includes(searchFilter.toLowerCase()) ||
    (acc.orgName || '').toLowerCase().includes(searchFilter.toLowerCase())
  );

  const selectionChipLabel = isAllMode
    ? 'All Cash'
    : selectedAccounts.length === 0
      ? '0 Accts'
      : isSingleAccountMode
        ? selectedAccounts[0].name
        : `${selectedAccounts.length} Accts`;

  const selectionSubLabel = isAllMode
    ? `${effectiveAccounts.length} accts`
    : isSingleAccountMode
      ? `(${selectedAccounts[0].orgName || 'Bank'})`
      : `${selectedAccounts.length} of ${effectiveAccounts.length}`;

  const progressScopeLabel = isAllMode
    ? 'Emergency Cash'
    : selectedAccounts.length === 0
      ? 'No Accounts Selected'
      : isSingleAccountMode
        ? `in ${selectedAccounts[0].name}`
        : `in ${selectedAccounts.length} Accounts`;

  return (
    <div className={clsx("w-full h-full flex flex-col select-text relative", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-pos-ink)]" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            <span className="@card-std:hidden">Emergency Runway</span>
            <span className="hidden @card-std:inline">Emergency Fund &amp; Runway</span>
          </h2>
        </div>

        {isEditMode && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsConfigOpen(true)}
              aria-label="Configure emergency fund accounts"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-control-track)] text-[var(--pf-pos-ink)] border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] transition-all cursor-pointer max-w-[160px]"
              title="Choose which cash account(s) count toward your emergency fund and runway target"
            >
              <SlidersHorizontal className="w-3 h-3 shrink-0" />
              <span className="hidden @card-narrow:inline truncate">{selectionChipLabel}</span>
            </button>
            <span className="hidden @card-wide:inline text-[10px] text-[var(--pf-ink-muted)] shrink-0 tabular-nums">
              {selectionSubLabel}
            </span>
          </div>
        )}
      </div>

      {/* Band 2: Canonical Top-Left Hero Runway */}
      <div className={clsx(isH1 ? "mt-1" : getKpiAmountOffsetClass(layoutDensity), "flex items-baseline gap-2 shrink-0 min-w-0")}>
        <div className="inline-flex items-baseline gap-1 min-w-0">
          <span className={clsx(getKpiHeroSizeClass(cardHeight), "kpi-hero font-semibold text-[var(--pf-ink)] leading-none")}>
            {runwayMonths > 90 ? '99+' : runwayMonths}
          </span>
          <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-muted)]">Mo</span>
        </div>
      </div>

      {/* Account Configuration Modal Dialog */}
      {isEditMode && isConfigOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsConfigOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Configure Emergency Fund Accounts"
        >
          <div
            ref={configModalRef}
            className="w-full max-w-md p-4 sm:p-5 bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-menu)] shadow-2xl flex flex-col justify-between overflow-hidden gap-3 text-[var(--pf-ink)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--pf-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CardIconBadge height={2}>
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
                  </CardIconBadge>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-[var(--pf-ink)] text-xs sm:text-sm truncate">Emergency Fund Accounts</h3>
                    <p className="text-[11px] text-[var(--pf-ink-muted)]">Pick one, multiple, or all cash accounts — syncs across devices</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsConfigOpen(false)}
                  aria-label="Close modal"
                  className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] p-1 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-control-track)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target Months Selector */}
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs">
                <span className="text-[var(--pf-ink-sec)] text-[11px] font-medium">Target Runway</span>
                <SegmentedPillControl
                  options={EMERGENCY_TARGET_OPTIONS}
                  value={String(targetMonths) as '3' | '6' | '9' | '12'}
                  onChange={(val) => handleSetTargetMonths(Number(val))}
                  tone="emerald"
                  ariaLabel="Emergency fund target runway months"
                />
              </div>

              {/* Quick Actions & Search */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                  {isAllMode
                    ? `All ${effectiveAccounts.length} cash accounts included`
                    : `${selectedAccounts.length} of ${effectiveAccounts.length} selected`}
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={handleSelectAllCash}
                    className="text-[var(--pf-accent-ink)] hover:underline cursor-pointer font-medium"
                  >
                    All Cash
                  </button>
                  <span className="text-[var(--pf-ink-muted)]">·</span>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:underline cursor-pointer font-medium"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {effectiveAccounts.length > 4 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--pf-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Filter cash accounts..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] focus:border-[var(--pf-border-strong)] focus:outline-none text-xs text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)]"
                  />
                </div>
              )}

              {/* Bank Accounts List */}
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 card-scroll-container" data-allow-vertical-scroll="true">
                {/* Option: All cash accounts combined */}
                <button
                  type="button"
                  onClick={handleSelectAllCash}
                  aria-pressed={isAllMode}
                  className={clsx(
                    "w-full flex items-center justify-between p-2.5 rounded-[var(--pf-radius-sm)] text-left transition-all border cursor-pointer",
                    isAllMode
                      ? "bg-[var(--pf-pos-bg,rgba(16,185,129,0.12))] border-[var(--pf-pos)]/40 text-[var(--pf-ink)]"
                      : "bg-[var(--pf-surface-alt)] border-transparent hover:border-[var(--pf-border)] text-[var(--pf-ink-sec)]"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                      <Landmark className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
                    </div>
                    <div className="truncate">
                      <span className="truncate font-medium text-xs block text-[var(--pf-ink)]">All Cash Accounts Combined</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] block">{effectiveAccounts.length} depository accounts</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums text-xs">
                    <span className="font-semibold text-[var(--pf-ink)]">${totalAllCash.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                    {isAllMode ? (
                      <div className="w-4 h-4 rounded-full bg-[var(--pf-pos)] flex items-center justify-center text-white">
                        <Check className="w-2.5 h-2.5" />
                      </div>
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-[var(--pf-border-strong)]" />
                    )}
                  </div>
                </button>

                {/* Individual Cash Accounts (Multi-Select Checkboxes) */}
                {filteredAccounts.map((acc: any) => {
                  const isChecked = !isAllMode && selectedIdSet.has(acc.id);
                  const bal = Math.max(0, Number(acc.balance) || 0);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      onClick={() => handleToggleAccount(acc.id)}
                      className={clsx(
                        "w-full flex items-center justify-between p-2.5 rounded-[var(--pf-radius-sm)] text-left transition-all border cursor-pointer",
                        isChecked
                          ? "bg-[var(--pf-pos-bg,rgba(16,185,129,0.12))] border-[var(--pf-pos)]/40 text-[var(--pf-ink)]"
                          : "bg-[var(--pf-surface-alt)] border-transparent hover:border-[var(--pf-border)] text-[var(--pf-ink-sec)]"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-6 h-6 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                          <PiggyBank className="w-3.5 h-3.5 text-[var(--pf-ink-sec)]" />
                        </div>
                        <div className="truncate">
                          <span className="truncate font-medium text-xs block text-[var(--pf-ink)]">{acc.name}</span>
                          <span className="text-[10px] text-[var(--pf-ink-muted)] block">{acc.orgName || acc.type || 'Bank Account'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums text-xs">
                        <span className="font-semibold text-[var(--pf-ink)]">${bal.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                        {isChecked ? (
                          <div className="w-4 h-4 rounded-[4px] bg-[var(--pf-pos)] flex items-center justify-center text-white">
                            <Check className="w-2.5 h-2.5" />
                          </div>
                        ) : (
                          <div className="w-4 h-4 rounded-[4px] border border-[var(--pf-border-strong)]" />
                        )}
                      </div>
                    </button>
                  );
                })}

                {filteredAccounts.length === 0 && (
                  <p className="text-center text-[11px] text-[var(--pf-ink-muted)] py-3">
                    No cash accounts match &ldquo;{searchFilter}&rdquo;.
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0 tabular-nums">
                <span className="text-[11px] text-[var(--pf-ink-muted)] block">
                  Selected: <strong className="text-[var(--pf-ink)]">${emergencyFundBalance.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong>
                  {' · '}
                  <strong className="text-[var(--pf-pos-ink)]">{runwayMonths > 90 ? '99+' : runwayMonths} Mo</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="px-3.5 py-1.5 bg-[var(--pf-ink)] hover:opacity-90 text-[var(--pf-surface)] font-medium rounded-[var(--pf-radius-sm)] text-xs transition-opacity cursor-pointer shrink-0"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Progress Bar and Goal Visual (true linear 0..scaleMaxMonths scale so bar fill matches tick labels 1:1) */}
      {(() => {
        const scaleMaxMonths = Math.max(12, targetMonths);
        const runwayScalePct =
          runwayMonthsExact > 0
            ? Math.min(100, Math.max(2, (runwayMonthsExact / scaleMaxMonths) * 100))
            : 0;
        const targetMarkerPct = Math.min(100, Math.max(0, (targetMonths / scaleMaxMonths) * 100));
        const standardTicks = [3, 6, 9].filter((m) => m < scaleMaxMonths && m !== targetMonths);

        return (
          <div className={clsx(isH1 ? "mt-auto shrink-0 space-y-0.5" : "space-y-1.5 my-auto")}>
            <div className={clsx("flex items-center justify-between gap-2 min-w-0 text-[var(--pf-ink-muted)]", isH1 ? "text-[10px] leading-tight" : "text-[11px]")}>
              <span className="font-medium text-[var(--pf-ink-sec)] truncate">
                ${(emergencyFundBalance / 1000).toFixed(1)}k<span className="hidden @card-std:inline"> {progressScopeLabel}</span>
              </span>
              <span className="shrink-0 text-[var(--pf-ink-muted)] tabular-nums">
                Goal ${(targetCushionRequired / 1000).toFixed(0)}k<span className="hidden @card-std:inline"> ({targetMonths} Mo)</span>
              </span>
            </div>
            <div className="relative">
              <CardProgressBar
                pct={runwayScalePct}
                color="var(--pf-pos)"
                size={isH1 ? 'micro' : 'standard'}
                ariaLabel="Emergency fund runway progress"
              />
              {targetMarkerPct > 0 && targetMarkerPct < 100 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[-2px] bottom-[-2px] w-[1.5px] rounded-full bg-[var(--pf-ink-sec)]/70"
                  style={{ left: `${targetMarkerPct}%`, transform: 'translateX(-50%)' }}
                />
              )}
            </div>
            {!isH1 && (
              <div className="relative h-4 text-[10px] text-[var(--pf-ink-muted)] tabular-nums select-none">
                <span className="absolute left-0 top-0">0M</span>
                {standardTicks.map((m) => {
                  const pct = (m / scaleMaxMonths) * 100;
                  return (
                    <span
                      key={m}
                      className={clsx(
                        'absolute top-0 -translate-x-1/2 whitespace-nowrap',
                        m === 9 && 'hidden @card-std:inline'
                      )}
                      style={{ left: `${pct}%` }}
                    >
                      {m}M
                    </span>
                  );
                })}
                <span
                  className={clsx(
                    'absolute top-0 text-[var(--pf-pos-ink)] font-semibold whitespace-nowrap',
                    targetMarkerPct >= 95 ? 'right-0' : '-translate-x-1/2'
                  )}
                  style={targetMarkerPct >= 95 ? undefined : { left: `${targetMarkerPct}%` }}
                >
                  {targetMonths}M Target
                </span>
                {targetMonths < scaleMaxMonths && (
                  <span className="absolute right-0 top-0 whitespace-nowrap">{scaleMaxMonths}M+</span>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {!isH1 && (
        <CardFooter
          density={layoutDensity}
          left={`$${actualMonthlyBurn.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo ${formatLookbackWindowLabel(burnWindowMonths === 12 && burnMonthsCount >= 12 ? 12 : burnMonthsCount, 'burn_footer')} avg burn`}
          right={
            <span className="text-[var(--pf-pos-ink)] font-medium tabular-nums">
              {goalFundedPct}% Funded
            </span>
          }
        />
      )}
    </div>
  );
};

// 5. Net Cash Velocity
export const NetCashVelocityCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [], transactions = [], classifications = {} }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const incomeTxs = transactions.filter((t) => isTrueIncomeTransaction(t, accounts, classifications, transactions));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const spendTxs = transactions.filter((t) => isEligibleSpendTransaction(t, accounts, classifications));
  const spendMonths = Math.max(1, new Set(spendTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalIn = incomeTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0) / incomeMonths;
  const totalOut = Math.max(0, computeNetSpendOutflow(transactions, accounts, classifications)) / spendMonths;
  const net = totalIn - totalOut;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <ArrowRightLeft className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Net Cash Velocity</h2>
        </div>
        <span className={clsx("text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 tabular-nums", net >= 0 ? "bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/25" : "bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border-[var(--pf-neg)]/25")}>
          {net >= 0 ? '+' : '-'}${Math.abs(net).toLocaleString(undefined, { maximumFractionDigits: 0 })}
        </span>
      </div>

      {isH1 ? (
        <div className="flex items-center justify-between gap-2 text-xs my-auto tabular-nums min-w-0">
          <span className="text-[var(--pf-ink-muted)] truncate">In: <strong className="text-[var(--pf-pos-ink)]">+${totalIn.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
          <span className="text-[var(--pf-ink-muted)] truncate">Out: <strong className="text-[var(--pf-neg-ink)]">-${totalOut.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
        </div>
      ) : (
        <div className="my-auto rounded-xl bg-[var(--pf-surface-alt)]/75 border border-[var(--pf-border)] py-2 px-1">
          <CardMetricStrip
            divided
            items={[
              {
                id: 'in',
                label: 'Total Inflows',
                value: `+$${totalIn.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
                valueClassName: 'text-[var(--pf-pos-ink)]',
              },
              {
                id: 'out',
                label: 'Total Outflows',
                value: `-$${totalOut.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
                valueClassName: 'text-[var(--pf-neg-ink)]',
              },
            ]}
          />
        </div>
      )}

      {!isH1 && (
        <CardFooter
          density={layoutDensity}
          left={`Transactions analyzed: ${transactions.length}`}
          right={
            <span className={net >= 0 ? "text-[var(--pf-pos-ink)] font-medium" : "text-[var(--pf-neg-ink)] font-medium"}>
              {net >= 0 ? "Positive Flow" : "Negative Flow"}
            </span>
          }
        />
      )}
    </div>
  );
};

// 6. High-Yield Savings Compounding Calculator
export const HysaYieldCalculatorCard: React.FC<CardProps> = ({ cardHeight, layoutDensity, THEME, accounts = [], classifications = {} }) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const savingsAccounts = accounts.filter((a) => {
    if (getAccountCategory(a, classifications) !== 'cash') return false;
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    return t === 'savings' || n.includes('sav') || n.includes('hysa') || n.includes('yield') || n.includes('money market');
  });

  const hasSavings = savingsAccounts.length > 0;
  const totalSavings = savingsAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
  const primaryAccount = savingsAccounts[0];
  const apy = 4.25;
  const estAnnualYield = totalSavings * (apy / 100);
  const estMonthlyYield = totalSavings * (Math.pow(1 + apy / 100, 1 / 12) - 1);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Banknote className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>HYSA Yield Accrual</h2>
            {!isH1 && (
              <span className="text-[10px] text-[var(--pf-ink-muted)] font-medium truncate block">
                {hasSavings ? `${primaryAccount.name} · ~${apy}% APY Est.` : 'No Savings Account Synced'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Band 2: Canonical Top-Left Hero Yield */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0")}>
        <div className="inline-flex items-baseline min-w-0">
          <CurrencyDisplay
            value={hasSavings ? estMonthlyYield : 0}
            showSign={hasSavings ? 'always' : 'auto'}
            showCents={false}
            animate
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-[var(--pf-pos-ink)]")}
          />
          {hasSavings && <span className="text-[11px] text-[var(--pf-ink-muted)] ml-1 shrink-0">/mo</span>}
        </div>
        <span className="text-[10px] text-[var(--pf-ink-muted)] shrink-0">{hasSavings ? 'est. interest' : 'no balance'}</span>
      </div>

      {hasSavings ? (
        isH1 ? (
          <div className="flex items-center justify-between gap-1.5 text-[10.5px] @card-std:text-xs mt-auto tabular-nums min-w-0">
            <span className="inline-flex items-center gap-0.5 min-w-0 truncate text-[var(--pf-ink-muted)]">
              <span className="shrink-0">Sav:</span>
              <strong className="text-[var(--pf-pos-ink)] truncate">${totalSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong>
            </span>
            <span className="inline-flex items-center gap-0.5 shrink-0 text-[var(--pf-ink-muted)] whitespace-nowrap">
              <span>12M:</span>
              <strong className="text-[var(--pf-ink)]">+${estAnnualYield.toFixed(0)}</strong>
            </span>
          </div>
        ) : (
          <div className="my-auto rounded-xl bg-[var(--pf-surface-alt)]/75 border border-[var(--pf-border)] py-2 px-1">
            <CardMetricStrip
              divided
              items={[
                {
                  id: 'bal',
                  label: 'Savings Balance',
                  value: `$${totalSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
                  valueClassName: 'text-[var(--pf-pos-ink)]',
                },
                {
                  id: 'yield',
                  label: '12-Mo Est. Yield',
                  value: `+$${estAnnualYield.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
                  valueClassName: 'text-[var(--pf-ink)]',
                },
              ]}
            />
          </div>
        )
      ) : (
        isH1 ? (
          <div className="text-[11px] text-[var(--pf-ink-muted)] truncate mt-auto">
            No High-Yield Savings account linked
          </div>
        ) : (
          <div className="p-2.5 rounded-xl bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] my-auto text-xs text-[var(--pf-ink-muted)] space-y-1">
            <span className="text-[var(--pf-ink)] font-medium block truncate">No High-Yield Savings Account Linked</span>
            <span className="text-[11px] block truncate">
              {accounts.length > 0
                ? `Connected banks (${accounts.length} accounts) do not include a savings account.`
                : 'Link your bank via Configure to calculate yield automatically.'}
            </span>
          </div>
        )
      )}

      {!isH1 && (
        <CardFooter
          density={layoutDensity}
          left={hasSavings ? `Accruing on $${totalSavings.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : 'No yield calculation'}
          right={<span className="text-[var(--pf-pos-ink)] font-semibold">{hasSavings ? `~${apy}% APY` : '0 accts'}</span>}
        />
      )}
    </div>
  );
};

// 7. Monthly Burn Rate & Expense Breakdown Card
export const CashBurnBreakdownDetailCard: React.FC<CardProps & { setActiveTab?: (tab: string) => void }> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
  isSimpleFinConnected = false,
  setActiveTab,
}) => {
  const density = normalizeDensity(layoutDensity);
  const isCompact = density === 'compact';
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH4 = cardHeight >= 4;

  const [selectedWindow, setSelectedWindow] = useState<DynamicLookbackMonths | 'auto'>('auto');

  const historyProfile = useMemo(
    () =>
      computeTransactionHistoryProfile({
        transactions,
        isLiveMode: isSimpleFinConnected,
        filterFn: (tx) =>
          Number(tx?.amount) < 0 &&
          isEligibleSpendTransaction(tx, accounts, classifications),
      }),
    [transactions, accounts, classifications, isSimpleFinConnected]
  );

  const activeWindowMonths = clampLookbackMonthsToProfile(selectedWindow, historyProfile);
  const windowPillOptions = useMemo(
    () => getDynamicLookbackPillOptions(historyProfile),
    [historyProfile]
  );
  const hasMultipleTiers = historyProfile.unlockedTiers.length > 1;

  // Use trailing dynamic milestone average monthly burn rate for an accurate, smoothed snapshot
  const {
    avgMonthlyBurn,
    fixedOutflow,
    variableOutflow,
    monthsCount,
    categories: sortedCategories,
  } = useMemo(
    () =>
      calculateTrailingYearMonthlyBurn(
        transactions,
        accounts,
        classifications,
        isSimpleFinConnected,
        activeWindowMonths
      ),
    [transactions, accounts, classifications, isSimpleFinConnected, activeWindowMonths]
  );

  const totalExpensesSum = avgMonthlyBurn;
  const fixedSharePct = totalExpensesSum > 0 ? (fixedOutflow / totalExpensesSum) * 100 : 0;
  const variableSharePct = totalExpensesSum > 0 ? (variableOutflow / totalExpensesSum) * 100 : 0;
  const FIXED_CATEGORY_SET = new Set([
    'Rent',
    'Mortgage',
    'Housing',
    'Utilities',
    'Subscriptions',
    'Rental Property Expenses',
    'Taxes',
    'Insurance',
    'Loans',
    'Debt',
  ]);
  const h34MaxRows = isH4 ? (isCompact ? 6 : 7) : isCompact ? 3 : 4;
  const shortAvgLabel = formatLookbackWindowLabel(activeWindowMonths, 'avg');
  const longAvgLabel = formatLookbackWindowLabel(activeWindowMonths, 'long_avg');
  const burnAdjLabel = formatLookbackWindowLabel(activeWindowMonths, 'burn_footer');
  const effectiveMonthsTag = activeWindowMonths === 12 && monthsCount >= 12 ? '1-year' : `${activeWindowMonths}-month`;

  return (
    <div className={clsx("w-full h-full flex flex-col select-text overflow-hidden", padding)}>
      {/* Band 1: Single-line Header */}
      <div className={clsx("flex items-center justify-between gap-1.5 sm:gap-2 shrink-0", isH1 ? "h-5 sm:h-6" : "min-h-6")}>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Flame className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            Burn Rate Breakdown
          </h2>
        </div>

        {!isH1 && (
          hasMultipleTiers ? (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
              <SegmentedPillControl
                options={windowPillOptions}
                value={String(activeWindowMonths) as DynamicLookbackPillId}
                onChange={(pill) => setSelectedWindow(Number(pill) as DynamicLookbackMonths)}
                tone="amber"
                ariaLabel="Burn breakdown lookback window"
              />
            </div>
          ) : (
            <span className={clsx("text-[10px] truncate shrink-0", THEME.textSecondary)}>
              <span className="hidden sm:inline">{shortAvgLabel}</span> · {sortedCategories.length} Cats
            </span>
          )
        )}
      </div>

      {/* Band 2: Canonical Top-Left Hero Burn Rate */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0", !isH1 && (isH2 ? "mb-1" : "mb-1.5"))}>
        <div className="inline-flex items-baseline min-w-0">
          <CurrencyDisplay
            value={avgMonthlyBurn}
            showCents={false}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-neg-ink)]")}
          />
          <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-muted)] ml-1">/mo</span>
        </div>
        {!isH1 && (
          <span className="text-[10px] text-[var(--pf-ink-muted)] shrink-0">
            <span className="hidden @card-std:inline">{longAvgLabel}</span>
            <span className="@card-std:hidden">Monthly Avg</span>
          </span>
        )}
      </div>

      {/* Main Content Area */}
      {isH1 ? (
        <div className="mt-auto pt-0.5 flex items-center justify-between gap-1.5 text-[10.5px] sm:text-[11px] leading-tight tabular-nums shrink-0 min-w-0">
          <span className="text-[var(--pf-ink-muted)] truncate">Fix: <strong className="text-[var(--pf-ink)] font-medium">${fixedOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong><span className="hidden @card-narrow:inline">/mo</span></span>
          <span className="text-[var(--pf-ink-muted)] truncate">Var: <strong className="text-[var(--pf-ochre-ink)] font-medium">${variableOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong><span className="hidden @card-narrow:inline">/mo</span></span>
        </div>
      ) : isH2 ? (
        /* Height 2: Unified Macro Summary + Proportion Bar + Single-Line Primary Driver (Zero Clipping) */
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-1 overflow-hidden">
          {/* Unified Fixed / Variable Summary + Proportion Bar */}
          <div className={clsx("rounded-[8px] bg-[var(--pf-surface-alt)]/75 border border-[var(--pf-border)] shrink-0", isCompact ? "px-2 py-1 space-y-1" : "px-2.5 py-1.5 space-y-1.5")}>
            <CardMetricStrip
              divided
              items={[
                {
                  id: 'fixed',
                  label: 'Fixed / Essential',
                  dotColor: 'var(--pf-neg)',
                  value: `$${fixedOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo`,
                  valueClassName: 'text-[var(--pf-neg-ink)]',
                },
                {
                  id: 'variable',
                  label: 'Variable Spend',
                  dotColor: 'var(--pf-ochre)',
                  value: `$${variableOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo`,
                  valueClassName: 'text-[var(--pf-ochre-ink)]',
                },
                {
                  id: 'share',
                  label: 'Fixed Share',
                  value: `${fixedSharePct.toFixed(0)}%`,
                  valueClassName: 'text-[var(--pf-pos-ink)]',
                },
              ]}
            />

            <CardSegmentedBar
              items={[
                {
                  id: 'fixed',
                  pct: totalExpensesSum > 0 ? Math.max(5, fixedSharePct) : 50,
                  color: 'var(--pf-neg)',
                  title: `Fixed / Essential: ${fixedSharePct.toFixed(0)}%`,
                },
                {
                  id: 'variable',
                  pct: totalExpensesSum > 0 ? Math.max(5, variableSharePct) : 50,
                  color: 'var(--pf-ochre)',
                  title: `Variable Spend: ${variableSharePct.toFixed(0)}%`,
                },
              ]}
              density={layoutDensity}
              size="standard"
              ariaLabel="Fixed vs variable burn split"
            />
          </div>

          {/* Primary Outflow Driver Highlight (Single-Row, Never Clips) */}
          {sortedCategories.length > 0 && (
            <div className={clsx("rounded-[8px] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] flex items-center justify-between gap-2 text-xs shrink-0 min-w-0", isCompact ? "px-2 py-0.5" : "px-2.5 py-1")}>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[9.5px] text-[var(--pf-ink-muted)] uppercase tracking-wider font-semibold shrink-0">
                  Top Driver
                </span>
                <span className="text-[var(--pf-border-strong)] shrink-0">·</span>
                <span className="font-semibold text-[var(--pf-ink)] truncate">
                  {sortedCategories[0].category}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 shrink-0 tabular-nums">
                <span className="font-semibold text-[var(--pf-ochre-ink)]">
                  ${sortedCategories[0].monthlyAvg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo
                </span>
                <span className="text-[10px] text-[var(--pf-ink-muted)] hidden @card-std:inline">
                  ({sortedCategories[0].pct.toFixed(0)}% of {burnAdjLabel} burn)
                </span>
              </div>
            </div>
          )}

          {/* Footer note */}
          <CardFooter
            density={layoutDensity}
            left={`Zero double-counting · Trailing ${effectiveMonthsTag} monthly avg`}
            right={
              setActiveTab ? (
                <button
                  type="button"
                  onClick={() => setActiveTab("spending")}
                  className="group pf-interactive-row text-[var(--pf-ochre-ink)] hover:underline font-medium cursor-pointer flex items-center gap-0.5 shrink-0"
                >
                  <span>Full Analysis</span>
                  <span className="pf-nudge-diag">
                    <ArrowUpRight className="w-3 h-3" />
                  </span>
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        /* Height 3 & 4: Dynamically sized categories without internal scrolling */
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-2 overflow-hidden">
          {/* Canonical CardMetricStrip (matching H2 uniform stat-strip contract) */}
          <div className="rounded-[8px] bg-[var(--pf-surface-alt)]/75 border border-[var(--pf-border)] px-2.5 py-1.5 shrink-0">
            <CardMetricStrip
              divided
              items={[
                {
                  id: 'fixed',
                  label: 'Fixed / Essential',
                  dotColor: 'var(--pf-neg)',
                  value: `$${fixedOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo`,
                  valueClassName: 'text-[var(--pf-neg-ink)]',
                },
                {
                  id: 'variable',
                  label: 'Variable Spend',
                  dotColor: 'var(--pf-ochre)',
                  value: `$${variableOutflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo`,
                  valueClassName: 'text-[var(--pf-ochre-ink)]',
                },
                {
                  id: 'share',
                  label: 'Fixed Share',
                  value: `${fixedSharePct.toFixed(0)}%`,
                  valueClassName: 'text-[var(--pf-pos-ink)]',
                },
              ]}
            />
          </div>

          {/* Clamped Category Breakdown Bars (No scroll, perfectly sized) */}
          <div className="flex-1 min-h-0 overflow-hidden space-y-1.5 py-0.5">
            {sortedCategories.slice(0, h34MaxRows).map((item) => {
              const isFixed = FIXED_CATEGORY_SET.has(item.category);
              return (
                <div
                  key={item.category}
                  className="p-1.5 px-2.5 rounded-[8px] bg-[var(--pf-surface-alt)]/60 border border-[var(--pf-border)] flex items-center justify-between text-xs gap-2 min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-medium text-[var(--pf-ink)] truncate text-[11px] sm:text-xs">
                        {item.category}
                      </span>
                      <div className="flex items-center gap-1.5 tabular-nums text-[11px] shrink-0">
                        <span className="font-semibold text-[var(--pf-ink)]">
                          ${item.monthlyAvg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo
                        </span>
                        <span className="text-[var(--pf-ink-muted)] text-[10px]">({item.pct.toFixed(0)}%)</span>
                      </div>
                    </div>

                    <CardProgressBar
                      pct={Math.min(100, Math.max(4, item.pct))}
                      color={isFixed ? 'var(--pf-neg)' : 'var(--pf-ochre)'}
                      size="micro"
                      ariaLabel={`${item.category} share of burn`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer note */}
          <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between text-[11px] text-[var(--pf-ink-muted)] shrink-0">
            <span className="truncate">
              Top {Math.min(sortedCategories.length, h34MaxRows)} of {sortedCategories.length} categories · {effectiveMonthsTag} monthly avg
            </span>
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab("spending")}
                className="group pf-interactive-row text-[var(--pf-ochre-ink)] hover:underline font-medium cursor-pointer flex items-center gap-1 shrink-0"
              >
                <span>Full Analysis</span>
                <span className="pf-nudge-diag">
                  <ArrowUpRight className="w-3 h-3" />
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
