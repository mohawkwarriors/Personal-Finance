import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Wallet, Banknote, LineChart, PiggyBank, CreditCard,
  ChevronDown, ArrowUpRight,
  Sparkles, Check, Building2
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import clsx from 'clsx';
import { CARD_DESIGN_RULES, CardHeight, CardSize, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass } from '../../layoutConfig';
import {
  STANDARD_TREND_TIMEFRAME_OPTIONS,
  NORDIC_AREA_CURSOR,
  NORDIC_AREA_CHART_MARGIN,
  NORDIC_AREA_YAXIS_PADDING,
  computeAreaYDomain,
  getNordicActiveDot,
  getEdgeMinMaxLabels,
  getCardHeaderTitleClass,
  getCardIconBadgeClass,
  type DynamicTrendTimeframe,
  getDynamicTrendTimeframeOptions,
} from '../../cardDesignRules';
import {
  clampTimeframeToProfile,
  computeBalanceHistoryProfile,
} from '../../lib/historyWindowUtils';
import {
  PlotGranularity,
  PlotGranularityBar,
  getSavedPlotGranularity,
  savePlotGranularity,
  generateAccountTrajectory,
  aggregateAccountSnapshots,
  buildAccountFallbackMap,
  makeCurrencyAxisFormatter,
  useStableGradientId,
  AccountSnapshotPoint
} from '../../lib/chartPlottingUtils';
import { useChartColor, type GraphColorId } from '../../lib/chartColorUtils';
import { getAccountCategory, getAccountOwnership, isLiabilityAccount, AccountClassificationMap, AccountOwnershipMap } from '../../lib/accountClassification';
import { SegmentedPillControl } from '../SegmentedPillControl';
import { OwnerBadge, ChartEdgeMinMaxTicks, ChartPeriodDelta, NordicDateChipTooltip } from '../cards/CardPrimitives';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { useChartReplayWave } from '../../lib/motionConfig';

const DEEP_DIVE_TF_OPTIONS = STANDARD_TREND_TIMEFRAME_OPTIONS;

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

  // 1. Timeframe state ('3M' | '6M' | '9M' | 'YTD' | '1Y') with localStorage persistence
  const [timeframe, setTimeframe] = useState<DynamicTrendTimeframe>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(`account_deep_dive_timeframe_${cardId}`);
      if (saved && ['YTD', '3M', '6M', '9M', '1Y'].includes(saved)) {
        return saved as DynamicTrendTimeframe;
      }
    }
    return '1Y';
  });

  const handleSelectTimeframe = (tf: DynamicTrendTimeframe) => {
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

  // Use connected real accounts directly
  const rawAccounts = accountsList || [];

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

  // Ensure current selection stays valid taking into account async loading or disconnection of accounts
  useEffect(() => {
    const saved = getSavedAccountId();
    if (saved) {
      if (saved === 'all' || filteredCandidateAccounts.some((a) => String(a.id) === String(saved))) {
        if (selectedAccountId !== saved) {
          setSelectedAccountId(saved);
        }
        return;
      }
      // Saved account no longer exists in loaded live accounts -> reset cleanly to 'all'
      if (filteredCandidateAccounts.length > 0) {
        if (selectedAccountId !== 'all') {
          setSelectedAccountId('all');
        }
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            localStorage.setItem(`account_deep_dive_selected_${cardId}`, 'all');
            localStorage.setItem(`account_deep_dive_selected_${tabKey}`, 'all');
          } catch {}
        }
        return;
      }
    }

    if (selectedAccountId === 'all') return;

    const exists = filteredCandidateAccounts.some((a) => String(a.id) === String(selectedAccountId));
    if (!exists && filteredCandidateAccounts.length > 0) {
      setSelectedAccountId('all');
    }
  }, [filteredCandidateAccounts, cardId, tabKey, selectedAccountId]);

  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; openUp: boolean; maxHeight: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const handleSelectAccount = (id: string) => {
    setSelectedAccountId(id);
    setIsAccountMenuOpen(false);
    setScrubPoint(null);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(`account_deep_dive_selected_${cardId}`, id);
      localStorage.setItem(`account_deep_dive_selected_${tabKey}`, id);
    }
  };

  const selectedAccount = useMemo(() => {
    if (selectedAccountId === 'all') return null;
    return filteredCandidateAccounts.find((a) => String(a.id) === String(selectedAccountId)) || null;
  }, [selectedAccountId, filteredCandidateAccounts]);

  // Compute balance and meta (respecting signed liability balances so debt is never added as positive cash)
  const isAllAccounts = selectedAccountId === 'all' || !selectedAccount;

  const getSignedAccountBalance = useCallback(
    (acc: any): number => {
      const bal = Number(acc?.balance) || 0;
      if (isLiabilityAccount(acc, classifications) && bal > 0) {
        return -bal;
      }
      return bal;
    },
    [classifications]
  );

  const totalCandidateBalance = useMemo(() => {
    return filteredCandidateAccounts.reduce((sum, a) => sum + getSignedAccountBalance(a), 0);
  }, [filteredCandidateAccounts, getSignedAccountBalance]);

  const currentBalance = useMemo(() => {
    if (isAllAccounts) {
      return totalCandidateBalance;
    }
    return getSignedAccountBalance(selectedAccount);
  }, [isAllAccounts, totalCandidateBalance, selectedAccount, getSignedAccountBalance]);

  // Account categorization & visual styling
  const accCat = selectedAccount ? getAccountCategory(selectedAccount, classifications) : 'cash';
  const isRetirement = selectedAccount
    ? accCat === 'investment_retirement'
    : tabKey === 'retirement';
  const isInvestment = !isRetirement && (selectedAccount
    ? accCat === 'investment_taxable'
    : tabKey === 'investments');
  const rawAvailBalance =
    !isAllAccounts && selectedAccount?.availableBalance !== undefined && selectedAccount?.availableBalance !== null
      ? Number(selectedAccount.availableBalance)
      : null;
  const uninvestedCashBalance =
    CARD_DESIGN_RULES.accountCard.showUninvestedCashOnInvestmentAccounts &&
    (isInvestment || isRetirement) &&
    rawAvailBalance !== null &&
    Number.isFinite(rawAvailBalance) &&
    rawAvailBalance > 0.01 &&
    Math.abs(rawAvailBalance - currentBalance) > 0.01
      ? rawAvailBalance
      : null;

  const stableGradPrefix = useStableGradientId(`grad_${cardId}`);
  let defaultColorId: GraphColorId = 'emerald';
  let gradientId = `${stableGradPrefix}_cash`;
  let Icon = Banknote;

  if (isRetirement) {
    defaultColorId = 'purple';
    gradientId = `${stableGradPrefix}_ret`;
    Icon = PiggyBank;
  } else if (isInvestment) {
    defaultColorId = 'blue';
    gradientId = `${stableGradPrefix}_inv`;
    Icon = LineChart;
  }

  // Accurate aggregate label ("All Cash" only when scoped to cash; "All Accounts" for multi-category tabs)
  const scopeLabel = useMemo(() => {
    if (tabKey === 'cash') return 'Cash';
    if (tabKey === 'investments') return 'Investments';
    if (tabKey === 'retirement') return 'Retirement';
    const distinctCats = new Set(
      filteredCandidateAccounts.map((a) => getAccountCategory(a, classifications))
    );
    if (distinctCats.size === 1) {
      const only = Array.from(distinctCats)[0];
      if (only === 'cash') return 'Cash';
      if (only === 'investment_taxable') return 'Investments';
      if (only === 'investment_retirement') return 'Retirement';
      if (only === 'credit_card') return 'Credit Cards';
      if (only === 'loan_debt') return 'Loans';
    }
    return 'Accounts';
  }, [tabKey, filteredCandidateAccounts, classifications]);

  const { cssColor: themeStroke } = useChartColor(cardId, defaultColorId);

  // Profile growth style for curve calculation
  const growthProfile = isRetirement ? 'moderate' : isInvestment ? 'aggressive' : 'cash';
  const seed = (selectedAccount?.name || 'seed').charCodeAt(0) % 10;

  // Filter transactions strictly to candidate accounts when "All Accounts" is selected
  const scopedTransactions = useMemo(() => {
    if (!transactions || transactions.length === 0) return [];
    if (!isAllAccounts) return transactions;
    const candidateIds = new Set(filteredCandidateAccounts.map((a) => String(a.id)));
    const candidateNames = new Set(
      filteredCandidateAccounts.map((a) => (a.name || '').toLowerCase()).filter(Boolean)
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
    const activeList = isAllAccounts
      ? filteredCandidateAccounts
      : (selectedAccount ? [selectedAccount] : []);
    if (activeList.length === 0) return [];

    const ids = activeList.map((a) => String(a.id));
    const liabilityIdSet = new Set(
      activeList
        .filter((a) => isLiabilityAccount(a, classifications))
        .map((a) => String(a.id))
    );
    const normalizedSnapshots = accountSnapshots.map((s) => {
      if (!s || !liabilityIdSet.has(String(s.accountId))) return s;
      const rawBal = Number(s.balance) || 0;
      return rawBal > 0 ? { ...s, balance: -rawBal } : s;
    });
    const fallbackMap = buildAccountFallbackMap(activeList, getSignedAccountBalance);
    return aggregateAccountSnapshots(ids, normalizedSnapshots, fallbackMap);
  }, [isAllAccounts, filteredCandidateAccounts, selectedAccount, accountSnapshots, classifications, getSignedAccountBalance]);

  // Only reconstruct from cash-flow transactions on cash/credit accounts (never on investment/retirement accounts)
  const reconstructFromTransactions = selectedAccount
    ? (!isInvestment && !isRetirement)
    : (tabKey === 'cash' || tabKey === 'spending');

  // Strict per-account history profile (only applied to Cash/Spending accounts; Investment/Retirement keep STANDARD_TREND_TIMEFRAME_OPTIONS)
  const accountHistoryProfile = useMemo(() => {
    if (!reconstructFromTransactions || !isSimpleFinConnected || filteredCandidateAccounts.length === 0) {
      return null;
    }
    let accountOnlyTxs = scopedTransactions;
    if (!isAllAccounts && selectedAccount) {
      const selId = String(selectedAccount.id);
      const selNameLower = String(selectedAccount.name || '').toLowerCase();
      accountOnlyTxs = (transactions || []).filter((tx) => {
        if (tx.accountId != null && tx.accountId !== '') {
          return String(tx.accountId) === selId;
        }
        if (tx.accountName && selNameLower) {
          return String(tx.accountName).toLowerCase() === selNameLower;
        }
        return false;
      });
    }
    return computeBalanceHistoryProfile({
      transactions: accountOnlyTxs,
      snapshots: scopedSnapshots,
      reconstructFromTransactions: true,
      isLiveMode: true,
    });
  }, [
    reconstructFromTransactions,
    isSimpleFinConnected,
    filteredCandidateAccounts.length,
    isAllAccounts,
    selectedAccount,
    scopedTransactions,
    transactions,
    scopedSnapshots,
  ]);

  const tfOptions = useMemo(
    () => (accountHistoryProfile ? getDynamicTrendTimeframeOptions(accountHistoryProfile) : DEEP_DIVE_TF_OPTIONS),
    [accountHistoryProfile]
  );

  const effectiveTimeframe = accountHistoryProfile
    ? clampTimeframeToProfile(timeframe, accountHistoryProfile, { allowYtd: false })
    : (timeframe === '9M' ? '1Y' : timeframe);

  // Generate clean graph points (always passing verified selectedAccount?.id so deleted saved IDs never break tx matching)
  const resolvedAccountId = selectedAccount ? String(selectedAccount.id) : 'all';
  const trajectoryData = useMemo(() => {
    return generateAccountTrajectory(
      currentBalance,
      effectiveTimeframe,
      granularity,
      growthProfile,
      seed,
      scopedTransactions,
      resolvedAccountId,
      selectedAccount?.name,
      {
        reconstructFromTransactions,
        snapshots: scopedSnapshots,
      }
    );
  }, [
    currentBalance,
    effectiveTimeframe,
    granularity,
    growthProfile,
    seed,
    scopedTransactions,
    resolvedAccountId,
    selectedAccount?.name,
    reconstructFromTransactions,
    scopedSnapshots,
  ]);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(trajectoryData.map((d) => d.amount)),
    [trajectoryData]
  );

  const trajectoryYDomain = useMemo(
    () => computeAreaYDomain(trajectoryData.map((d) => d.amount), { floorZero: false }),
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
  const chartReplayWave = useChartReplayWave(`${effectiveTimeframe}|${resolvedAccountId}|${granularity}`);

  const isH2 = effectiveHeight === 2;

  const toggleAccountMenu = useCallback(() => {
    if (isAccountMenuOpen) {
      setIsAccountMenuOpen(false);
      return;
    }
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(340, Math.max(240, window.innerWidth - 24));
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const margin = 12;
    const gap = 6;
    const chromePad = 10; // outer menu padding + border
    const desiredListMax = 280;
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - margin - gap);
    const spaceAbove = Math.max(0, rect.top - margin - gap);
    const openUp = spaceBelow < desiredListMax + chromePad && spaceAbove > spaceBelow;
    const availableSpace = openUp ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(desiredListMax, Math.floor(availableSpace - chromePad)));
    const top = openUp ? rect.top - gap : rect.bottom + gap;
    setMenuPos({ top, left, width, openUp, maxHeight });
    setIsAccountMenuOpen(true);
  }, [isAccountMenuOpen]);

  useEffect(() => {
    if (!isAccountMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsAccountMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAccountMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onWindowChange = (e?: Event) => {
      if (e && e.target && menuRef.current?.contains(e.target as Node)) return;
      setIsAccountMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onWindowChange);
    window.addEventListener('scroll', onWindowChange, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onWindowChange);
      window.removeEventListener('scroll', onWindowChange, true);
    };
  }, [isAccountMenuOpen]);

  const accountTriggerLabel = selectedAccount
    ? selectedAccount.name
    : `All ${scopeLabel} (${filteredCandidateAccounts.length})`;

  const accountPickerTrigger = (
    <button
      ref={triggerRef}
      type="button"
      onClick={toggleAccountMenu}
      aria-haspopup="listbox"
      aria-expanded={isAccountMenuOpen}
      aria-label="Select account to inspect"
      title={accountTriggerLabel}
      style={{ maxWidth: isH2 ? 180 : CARD_DESIGN_RULES.graphControls.maxInlineSelectWidthPx }}
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-surface-alt)]/80 border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink)] font-medium transition-colors cursor-pointer min-w-0 max-w-full",
        isH2 ? "h-7 sm:h-6 px-2.5 text-[11px]" : "h-7 px-3 text-xs"
      )}
    >
      <span className="truncate leading-snug">{accountTriggerLabel}</span>
      <ChevronDown
        className={clsx(
          "w-3.5 h-3.5 text-[var(--pf-ink-muted)] shrink-0 transition-transform duration-150",
          isAccountMenuOpen && "rotate-180"
        )}
      />
    </button>
  );

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text relative", padding)}>
      {/* Band 1: Unified Header Row with Canonical Title + Top-Right Timeframe Slider */}
      <div className={clsx(
        isH1 ? "min-h-6" : "min-h-8 sm:min-h-7",
        "flex items-center justify-between gap-2 shrink-0 min-w-0"
      )}>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <div className={clsx(
            getCardIconBadgeClass(effectiveHeight),
            "flex items-center justify-center shrink-0 bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)]"
          )}>
            <Icon className="w-3.5 h-3.5" />
          </div>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            {isH1 && selectedAccount ? selectedAccount.name : cardTitle}
          </h2>
        </div>

        {isH1 ? (
          <span className="hidden @card-narrow:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] shrink-0">
            {effectiveTimeframe}
          </span>
        ) : (
          <div className="shrink-0 max-w-full overflow-x-auto no-scrollbar">
            <SegmentedPillControl
              options={tfOptions}
              value={effectiveTimeframe}
              onChange={handleSelectTimeframe}
              accentColor={themeStroke}
              ariaLabel="Account history timeframe"
            />
          </div>
        )}
      </div>

      {/* Portaled Compact Account Picker Popover */}
      {isAccountMenuOpen && menuPos && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          aria-label="Select account"
          style={{
            top: menuPos.top,
            left: menuPos.left,
            width: menuPos.width,
            transform: menuPos.openUp ? 'translateY(-100%)' : undefined,
          }}
          className="fixed z-50 rounded-[var(--pf-radius-menu)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-xl p-1 text-[var(--pf-ink)]"
        >
          <div
            style={{ maxHeight: menuPos.maxHeight }}
            className="overflow-y-auto card-scroll-container space-y-0.5"
          >
            <button
              type="button"
              role="option"
              aria-selected={isAllAccounts}
              onClick={() => handleSelectAccount('all')}
              className={clsx(
                "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--pf-radius-sm)] text-left transition-colors cursor-pointer",
                isAllAccounts
                  ? "bg-[var(--pf-surface-alt)] text-[var(--pf-ink)]"
                  : "hover:bg-[var(--pf-surface-alt)]/70 text-[var(--pf-ink-sec)]"
              )}
            >
              <span className="text-xs font-medium truncate">
                All {scopeLabel} ({filteredCandidateAccounts.length})
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-medium tabular-nums text-[var(--pf-ink-sec)]">
                  {totalCandidateBalance < 0
                    ? `-$${Math.abs(totalCandidateBalance).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                    : `$${totalCandidateBalance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
                </span>
                {isAllAccounts && <Check className="w-3.5 h-3.5 text-[var(--pf-ink)]" />}
              </span>
            </button>
            {filteredCandidateAccounts.map((a) => {
              const isSelected = selectedAccount?.id === a.id && !isAllAccounts;
              const o = getAccountOwnership(a, ownership);
              const balNum = getSignedAccountBalance(a);
              const formattedBal =
                balNum < 0
                  ? `-$${Math.abs(balNum).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                  : `$${balNum.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
              return (
                <button
                  key={a.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelectAccount(a.id)}
                  className={clsx(
                    "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--pf-radius-sm)] text-left transition-colors cursor-pointer",
                    isSelected
                      ? "bg-[var(--pf-surface-alt)] text-[var(--pf-ink)]"
                      : "hover:bg-[var(--pf-surface-alt)]/70 text-[var(--pf-ink-sec)]"
                  )}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span className="text-xs font-medium truncate text-[var(--pf-ink)]">
                      {a.name}
                    </span>
                    {o && <OwnerBadge owner={o} size="compact" />}
                  </div>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] tabular-nums text-[var(--pf-ink-sec)]">
                      {formattedBal}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[var(--pf-ink)]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )}

      {/* Plotting Resolution Granularity & Color Control (Appears when settings is toggled on) */}
      {isEditMode && !isH1 && (
        <PlotGranularityBar
          className="mt-1.5 animate-fadeIn shrink-0"
          granularity={granularity}
          onChange={handleSelectGranularity}
          themeColor={isRetirement ? 'indigo' : isInvestment ? 'blue' : 'emerald'}
          colorCardId={cardId}
          defaultColorId={defaultColorId}
          colorLabel={cardTitle}
        />
      )}

      {/* Band 2 & Band 2b: Hero Balance, Period Delta, Compact Account Picker & Metadata */}
      {isH1 ? (
        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx("mt-1 flex items-baseline justify-start flex-wrap shrink-0 min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <CurrencyDisplay
            value={displayBalance}
            animate
            instant={Boolean(scrubPoint)}
            compactLargeOnMobile
            className={clsx(getKpiHeroSizeClass(effectiveHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
          />
          <ChartPeriodDelta
            isPositive={isPositiveChange}
            amountLabel={`${isPositiveChange ? '+' : '-'}$${Math.abs(changeDiff).toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
            className="hidden @card-std:inline-flex"
          />
        </div>
      ) : isH2 ? (
        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className="mt-1 mb-1 flex items-center justify-between gap-2 shrink-0 min-w-0"
        >
          <div className={clsx("flex items-baseline flex-wrap min-w-0 flex-1", CARD_DESIGN_RULES.areaChart.deltaGapClass)}>
            <CurrencyDisplay
              value={displayBalance}
              animate
              instant={Boolean(scrubPoint)}
              className={clsx(getKpiHeroSizeClass(effectiveHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
            />
            <ChartPeriodDelta
              isPositive={isPositiveChange}
              amountLabel={`${isPositiveChange ? '+' : '-'}$${Math.abs(changeDiff).toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
              className="hidden @card-std:inline-flex"
            />
          </div>
          <div className="hidden @card-std:flex min-w-0 max-w-[180px] shrink justify-end">
            {accountPickerTrigger}
          </div>
        </div>
      ) : (
        <>
          <div
            data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
            className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-start flex-wrap shrink-0 min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}
          >
            <CurrencyDisplay
              value={displayBalance}
              animate
              instant={Boolean(scrubPoint)}
              className={clsx(getKpiHeroSizeClass(effectiveHeight), "font-semibold text-[var(--pf-ink)] leading-none shrink-0")}
            />
            <ChartPeriodDelta
              isPositive={isPositiveChange}
              amountLabel={`${isPositiveChange ? '+' : '-'}$${Math.abs(changeDiff).toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
              detail={
                <span className="hidden @card-std:inline">
                  {' '}({isPositiveChange ? '+' : ''}{changePct.toFixed(1)}% {scrubPoint ? `· ${scrubPoint.label}` : effectiveTimeframe})
                </span>
              }
            />
          </div>

          <div className="mt-1.5 mb-1.5 flex items-center justify-between gap-2 shrink-0 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {accountPickerTrigger}
              {(scrubPoint || selectedAccount?.orgName || uninvestedCashBalance !== null) && (
                <div className="hidden @card-std:inline-flex items-center gap-1.5 text-xs text-[var(--pf-ink-muted)] min-w-0 truncate">
                  {scrubPoint ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      <span className="truncate">Viewing {scrubPoint.label}</span>
                    </span>
                  ) : (
                    <>
                      {selectedAccount?.orgName && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <Building2 className="w-3 h-3 text-[var(--pf-ink-muted)] shrink-0" />
                          <span className="truncate">{selectedAccount.orgName}</span>
                        </span>
                      )}
                      {uninvestedCashBalance !== null && (
                        <span className="tabular-nums kpi-value truncate">
                          {selectedAccount?.orgName ? '· ' : ''}Uninvested cash:{' '}
                          <span className="font-medium text-[var(--pf-ink-sec)]">
                            ${uninvestedCashBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="hidden @card-std:flex items-center gap-1.5 shrink-0">
              {selectedAccount && (
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent('open-account-drawer', {
                        detail: {
                          ...selectedAccount,
                          category: getAccountCategory(selectedAccount, classifications),
                        },
                      })
                    )
                  }
                  className="group pf-interactive-row pf-pressable text-[10px] font-medium px-2 py-0.5 rounded-full border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink)] cursor-pointer inline-flex items-center gap-1"
                  title="Inspect account transactions and activity"
                >
                  <span>Inspect</span>
                  <span className="pf-nudge-diag">
                    <ArrowUpRight className="w-3 h-3 opacity-70 group-hover:opacity-100" />
                  </span>
                </button>
              )}
              {owner && <OwnerBadge owner={owner} size="compact" />}
              <span className="hidden @card-wide:inline-block text-[10px] font-medium px-2 py-0.5 rounded-full border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]">
                {granularity.charAt(0).toUpperCase() + granularity.slice(1)} Plot
              </span>
            </div>
          </div>
        </>
      )}

      {/* Chart Canvas: Option D Minimalist Nordic Hairline with live inline scrubbing */}
      {!isH1 && (() => {
        const edgeTicks = getEdgeMinMaxLabels(
          trajectoryData.map((d) => d.amount),
          yAxisTickFormatter
        );
        return (
          <>
          <div
            data-chart-wave={chartReplayWave}
            role="img"
            aria-label={`Account balance history over ${timeframe}. ${trajectoryData.length} data points.`}
            className={clsx(
              "w-full flex-1 min-h-0 overflow-hidden relative",
              isH2 ? "min-h-[72px]" : "min-h-[120px]"
            )}
          >
            <ChartEdgeMinMaxTicks
              minLabel={edgeTicks.minLabel}
              maxLabel={edgeTicks.maxLabel}
              bottomOffsetClass="bottom-[30px]"
            />
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <AreaChart
                data={trajectoryData}
                margin={NORDIC_AREA_CHART_MARGIN}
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
                    <stop offset="0%" stopColor={themeStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                    <stop offset="100%" stopColor={themeStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  stroke="var(--pf-border)"
                  tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis hide domain={trajectoryYDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                <Tooltip
                  cursor={NORDIC_AREA_CURSOR}
                  content={<NordicDateChipTooltip />}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="amount"
                  stroke={themeStroke}
                  strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                  fillOpacity={1}
                  fill={`url(#${gradientId})`}
                  dot={false}
                  activeDot={getNordicActiveDot(themeStroke)}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="sr-only"><table>
            <caption>Account balance history ({timeframe})</caption>
            <thead>
              <tr>
                <th>Date</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {trajectoryData.map((d, i) => (
                <tr key={String(d.label ?? i)}>
                  <td>{String(d.label ?? '')}</td>
                  <td>${Math.round(Number(d.amount) || 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          </>
        );
      })()}
    </div>
  );
});
