import React, { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef, useTransition, useDeferredValue, startTransition, Suspense, lazy } from 'react';
import { flushSync } from 'react-dom';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { ShieldCheck, Layers, Sliders, Settings, RefreshCw, Download, Sparkles, Eye, EyeOff, AlertTriangle, X } from 'lucide-react';
import clsx from 'clsx';
import { format, formatDistanceToNow } from 'date-fns';
import {
  TabActivationContext,
  usePrefersReducedMotion,
  getPrefersReducedMotion,
  SPRING_SNAPPY,
  EXIT_FAST,
} from './lib/motionConfig';
import { LayoutConfig, DisplayDensity, normalizeDensity, loadLayoutConfig, saveLayoutConfig, flushPendingLayoutSave, parseLayoutConfigObject, hasPersistedLayoutConfig } from './layoutConfig';
import { CardRenderProps } from './components/CardRegistry';
import type { LearnedCategoryRule } from './components/modals/MonthlyExpenseTaggingModal';
import { TabCardRenderer, LayoutConfigUpdater } from './components/TabCardRenderer';
import { RentalPropertyToolbar } from './components/RentalPropertyToolbar';
import { GoalsPlanToolbar, GoalsPlanToolbarProps } from './components/GoalsPlanToolbar';
import { BrandIcon } from './components/BrandIcon';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ToastBanner, ToastItem } from './components/ToastBanner';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MobilePullToRefresh } from './components/MobilePullToRefresh';
import type { PullRefreshResult } from './hooks/usePullToRefresh';
import { hasOpenModal } from './hooks/useModalBehavior';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AccountDetailDrawer } from './components/AccountDetailDrawer';
import { DesktopSidebar, SidebarTabBalanceMap } from './components/DesktopSidebar';
import { formatCompactBalance } from './components/CurrencyDisplay';
import { ThemeModeIcon } from './components/MotionPrimitives';
import { SegmentedPillControl } from './components/SegmentedPillControl';

const AccountsModal = lazy(() =>
  import('./components/AccountsModal').then((m) => ({ default: m.AccountsModal }))
);
const SmartCategorizationRulesModal = lazy(() =>
  import('./components/SmartCategorizationRulesModal').then((m) => ({ default: m.SmartCategorizationRulesModal }))
);
const GoalEditorModal = lazy(() =>
  import('./components/modals/GoalEditorModal').then((m) => ({ default: m.GoalEditorModal }))
);
const PlanningAssumptionsModal = lazy(() =>
  import('./components/modals/PlanningAssumptionsModal').then((m) => ({ default: m.PlanningAssumptionsModal }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const CsvImportModal = lazy(() =>
  import('./components/modals/CsvImportModal').then((m) => ({ default: m.CsvImportModal }))
);
const BackupSecurityModal = lazy(() =>
  import('./components/modals/BackupSecurityModal').then((m) => ({ default: m.BackupSecurityModal }))
);
const RentalEmptyStateCard = lazy(() =>
  import('./components/dynamicCards/RentalPropertyCards').then((m) => ({ default: m.RentalEmptyStateCard }))
);
import { GuidedVaultSetupCard } from './components/GuidedVaultSetupCard';

import {
  AccountCategory,
  AccountOwnership,
  AccountClassificationMap,
  AccountCustomNamesMap,
  AccountVisibilityMap,
  AccountOwnershipMap,
  OwnerProfiles,
  OwnershipColorId,
  OwnershipColorMap,
  DEFAULT_OWNERSHIP_COLORS,
  getActiveOwnerProfiles,
  setActiveOwnerProfiles,
  normalizeOwnerProfiles,
  getOwnerDisplayName,
  normalizeAccountOwnershipMap,
  loadAccountClassifications,
  saveAccountClassifications,
  loadAccountCustomNames,
  saveAccountCustomNames,
  loadAccountVisibility,
  saveAccountVisibility,
  loadAccountOwnership,
  saveAccountOwnership,
  loadAccountOwnershipColors,
  saveAccountOwnershipColors,
  normalizeOwnershipColors,
  applyOwnershipColorCssVars,
  isAccountHidden,
  getAccountOwnership,
  getAccountCategory,
  isAssetAccount,
  isLiabilityAccount,
  getRealBankAssets,
  getRealBankLiabilities,
  getEffectiveCreditLimit,
} from './lib/accountClassification';
import { RentalProperty, MaintenanceExpense, PropertyUpgrade } from './types/rental';
import {
  loadRentalProperties,
  saveRentalProperties,
  loadMaintenanceExpenses,
  saveMaintenanceExpenses,
  loadPropertyUpgrades,
  savePropertyUpgrades,
  syncRentalDataFromServer,
  calculateRentalMetrics,
  getSampleRentalBundle,
} from './lib/rentalStorage';
import {
  loadZakatSettings,
  syncZakatSettingsFromServer,
} from './lib/zakatStorage';
import type {
  FinancialGoal,
  GoalTemplateId,
  GoalsPlanState,
  ScenarioPreset,
  WhatIfOverrides,
} from './types/goals';
import type { AssumptionsModalTab } from './components/modals/PlanningAssumptionsModal';
import {
  DEFAULT_WHAT_IF_OVERRIDES,
  createSampleGoalsPlan,
  loadGoalsPlan,
  saveGoalsPlan,
  syncGoalsPlanFromServer,
} from './lib/goalsStorage';
import { syncEmergencyFundConfigFromServer } from './lib/emergencyFundStorage';
import {
  deriveLiveBaselineSnapshot,
  runGoalsSimulation,
  runScenarioComparison,
} from './lib/goalsEngine';
import type {
  CardBenefitPerk,
  CardRewardsState,
  EvaluatedPerk,
  PerkKind,
  PerkTxMatchSuggestion,
  PerkUsageRecord,
  RewardPointsPool,
  RewardRedemptionRecord,
  RewardsReminderPrefs,
  TrackedRewardCard,
} from './types/rewards';
import type { RewardsDirectoryTab } from './components/modals/CardRewardsModals';
import {
  CARD_REWARDS_SAVE_ERROR_EVENT,
  CARD_REWARDS_STORAGE_KEY,
  createSampleCardRewardsState,
  loadCardRewardsState,
  saveCardRewardsState,
  syncCardRewardsFromServer,
} from './lib/rewardsStorage';
import {
  addDaysLocal,
  buildCardsFromDetectedSuggestions,
  computeRewardsBadgeCounts,
  computeRewardsPortfolioSummary,
  detectUnlinkedCreditCardAccounts,
  evaluateAllPerks,
  getLocalTodayKey,
  matchPerkTransactions,
  type DetectedCardSuggestion,
} from './lib/rewardsEngine';
import { downloadPerksIcsFile, generatePerksIcsCalendar } from './lib/rewardsIcs';
const AllPerksDirectoryModal = lazy(() =>
  import('./components/modals/CardRewardsModals').then((m) => ({ default: m.AllPerksDirectoryModal }))
);
const CardEditorModal = lazy(() =>
  import('./components/modals/CardRewardsModals').then((m) => ({ default: m.CardEditorModal }))
);
const PerkEditorModal = lazy(() =>
  import('./components/modals/CardRewardsModals').then((m) => ({ default: m.PerkEditorModal }))
);
const LogPerkUsageModal = lazy(() =>
  import('./components/modals/CardRewardsModals').then((m) => ({ default: m.LogPerkUsageModal }))
);
const RedemptionLogModal = lazy(() =>
  import('./components/modals/CardRewardsModals').then((m) => ({ default: m.RedemptionLogModal }))
);
import {
  SidebarNavGroup,
  cloneDefaultSidebarNavGroups,
  flattenSidebarTabOrder,
  loadSidebarNavGroups,
  sanitizeSidebarNavGroups,
  saveSidebarNavGroups,
} from './lib/sidebarNavConfig';
import {
  loadFinanceTrackerData,
} from './hooks/useFinanceData';
import { useSystemUpdater } from './hooks/useSystemUpdater';
import {
  calculateCategorySpending,
  cleanTransactionName,
  detectRecurringObligations,
  getRentalPropertyTransactions,
  inferRentalMaintenanceCategory,
  isEligibleSpendTransaction,
  invalidateTransactionCategoryCache,
  deduplicateAndSanitizeTransactions,
  filterVisibleSanitizedTransactions,
  buildTransactionsByAccountMap,
  isGenuineMerchantRefund,
  isTrueIncomeTransaction,
  computeNetSpendOutflow,
  resolveTransactionCategory,
  type TransactionSplitRecord,
} from './lib/transactionUtils';
import {
  computeTransactionHistoryProfile,
  computeBalanceHistoryProfile,
  clampTimeframeToProfile,
  type DynamicTimeframeId,
  type HistoryWindowProfile,
} from './lib/historyWindowUtils';
import { aggregateAccountSnapshots } from './lib/chartPlottingUtils';

type Transaction = { id: string; date: string; amount: number; description: string; category: string; status: string; accountName: string; accountId?: string; };
type StandardTimeframeOption = 'YTD' | '3M' | '6M' | '1Y';
const VALID_STANDARD_TIMEFRAMES: readonly StandardTimeframeOption[] = ['YTD', '3M', '6M', '1Y'] as const;
type TimeframeOption = DynamicTimeframeId;
const VALID_TIMEFRAMES: readonly TimeframeOption[] = ['YTD', '3M', '6M', '9M', '1Y'] as const;
const VALID_INV_MODES = ['breakout', 'total', 'vanguard', 'fidelity'] as const;
const VALID_RET_MODES = ['breakout', 'total'] as const;

function loadPersistedOption<T extends string>(key: string, validValues: readonly T[], fallback: T): T {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const saved = localStorage.getItem(key);
    if (saved && (validValues as readonly string[]).includes(saved)) {
      return saved as T;
    }
  } catch {}
  return fallback;
}

export type ColorMode = 'dark' | 'light';

// Stable CSS-variable theme object: toggling Dark/Light only flips html.theme-dark/theme-light (0 React card re-renders)
const SHARED_THEME = {
  bg: 'bg-[var(--pf-canvas)]',
  card: 'bg-[var(--pf-surface)]',
  border: 'border-[var(--pf-border)]',
  textPrimary: 'text-[var(--pf-ink)]',
  textSecondary: 'text-[var(--pf-ink-sec)]',
  accent: 'text-[var(--pf-pos-ink)]',
  alert: 'text-[var(--pf-neg-ink)]',
};

const SECTION_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'networth', label: 'Net Worth' },
  { id: 'cash', label: 'Cash' },
  { id: 'investments', label: 'Investments' },
  { id: 'retirement', label: 'Retirement' },
  { id: 'spending', label: 'Spending' },
  { id: 'income', label: 'Income' },
  { id: 'rentals', label: 'Rental Property' },
  { id: 'goals', label: 'Goals' },
  { id: 'zakat', label: 'Zakat' },
] as const;

type ValidTabId = typeof SECTION_TABS[number]['id'];
const VALID_TAB_IDS = new Set<string>(SECTION_TABS.map((t) => t.id));

function parseTabFromHash(): ValidTabId | null {
  if (typeof window === 'undefined') return null;
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash) return null;
  if (rawHash.startsWith('tab=')) {
    const candidate = rawHash.slice(4).trim();
    if (VALID_TAB_IDS.has(candidate)) return candidate as ValidTabId;
  }
  if (VALID_TAB_IDS.has(rawHash)) return rawHash as ValidTabId;
  return null;
}

const PIE_COLORS = [
  '#5C9CE6', '#64B88E', '#D9A760', '#E07A70', '#8E959C', '#4FA8A6',
  '#7C85C9', '#C88B6E', '#6DA39D', '#9B8FB5', '#A1A6AB', '#747A80'
];

const NOOP_HOVER = (_val: string | null) => {};
const EMPTY_STR_RECORD: Record<string, string> = {};

interface KeepAliveRentalToolbarProps {
  properties: RentalProperty[];
  selectedPropertyId: string;
  onSelectProperty: (id: string) => void;
  onAddProperty: (prop: RentalProperty) => void;
  onUpdateProperty: (prop: RentalProperty) => void;
  onDeleteProperty: (id: string) => void;
  onLoadSample?: () => void;
}

interface KeepAliveTabPanelProps {
  tabId: ValidTabId;
  isActive: boolean;
  activationWave: number;
  isMobile: boolean;
  colorMode: ColorMode;
  layoutConfig: LayoutConfig;
  onChangeLayout: (updater: LayoutConfigUpdater, options?: { immediate?: boolean }) => void;
  cardProps: CardRenderProps;
  isEditMode: boolean;
  setIsEditMode: (val: boolean) => void;
  rentalToolbarProps?: KeepAliveRentalToolbarProps;
  goalsToolbarProps?: GoalsPlanToolbarProps;
}

const KeepAliveTabPanel = React.memo<KeepAliveTabPanelProps>(
  function KeepAliveTabPanel({
    tabId,
    isActive,
    activationWave,
    isMobile,
    colorMode,
    layoutConfig,
    onChangeLayout,
    cardProps,
    isEditMode,
    setIsEditMode,
    rentalToolbarProps,
    goalsToolbarProps,
  }) {
    const panelRef = useRef<HTMLDivElement | null>(null);
    const lastVisibleThemeRef = useRef<ColorMode>(colorMode);

    // Suppress CSS transitions for 1 frame when waking a cached tab after a Dark/Light flip so cards settle instantly with 0 flash
    useLayoutEffect(() => {
      if (!isActive) return;
      const el = panelRef.current;
      if (el && lastVisibleThemeRef.current !== colorMode) {
        el.setAttribute('data-theme-sync', 'true');
        void el.offsetWidth;
        const raf1 = requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            el.removeAttribute('data-theme-sync');
          });
        });
        lastVisibleThemeRef.current = colorMode;
        return () => {
          cancelAnimationFrame(raf1);
          el.removeAttribute('data-theme-sync');
        };
      }
      lastVisibleThemeRef.current = colorMode;
    }, [isActive, colorMode]);

    const tabActivationValue = useMemo(
      () => ({ wave: activationWave, isActive }),
      [activationWave, isActive]
    );

    const visitTier = activationWave <= 1 ? 'cold' : 'warm';
    const visitWave = activationWave > 0 ? (activationWave % 2 === 1 ? 'a' : 'b') : undefined;

    return (
      <TabActivationContext.Provider value={tabActivationValue}>
        <div
          ref={panelRef}
          data-tab-panel={tabId}
          data-active={isActive ? 'true' : 'false'}
          data-visit={isActive ? visitTier : undefined}
          data-visit-wave={isActive ? visitWave : undefined}
          aria-hidden={!isActive || undefined}
          inert={!isActive ? true : undefined}
          className={
            isActive
              ? 'relative block'
              : 'absolute inset-x-0 top-0 h-0 overflow-hidden invisible pointer-events-none select-none'
          }
          style={isActive ? undefined : { contentVisibility: 'hidden' }}
        >
          {tabId === 'rentals' && rentalToolbarProps && (
            <RentalPropertyToolbar
              properties={rentalToolbarProps.properties}
              selectedPropertyId={rentalToolbarProps.selectedPropertyId}
              onSelectProperty={rentalToolbarProps.onSelectProperty}
              onAddProperty={rentalToolbarProps.onAddProperty}
              onUpdateProperty={rentalToolbarProps.onUpdateProperty}
              onDeleteProperty={rentalToolbarProps.onDeleteProperty}
              isEditMode={isEditMode}
            />
          )}
          {tabId === 'goals' && goalsToolbarProps && (
            <GoalsPlanToolbar {...goalsToolbarProps} />
          )}
          {tabId === 'rentals' && rentalToolbarProps && rentalToolbarProps.properties.length === 0 ? (
            <Suspense fallback={null}>
              <RentalEmptyStateCard
                layoutDensity={cardProps.layoutDensity}
                onLoadSample={rentalToolbarProps.onLoadSample}
              />
            </Suspense>
          ) : (
            <TabCardRenderer
              activeTab={tabId}
              layoutConfig={layoutConfig}
              onChangeLayout={onChangeLayout}
              cardProps={cardProps}
              isEditMode={isEditMode}
              setIsEditMode={setIsEditMode}
              isMobile={isMobile}
            />
          )}
        </div>
      </TabActivationContext.Provider>
    );
  },
  (prev, next) => {
    // Inactive panels skip all React reconciliation while hidden and reconcile cleanly upon reactivation
    if (!prev.isActive && !next.isActive) return true;
    return (
      prev.tabId === next.tabId &&
      prev.isActive === next.isActive &&
      prev.activationWave === next.activationWave &&
      prev.isMobile === next.isMobile &&
      prev.colorMode === next.colorMode &&
      prev.layoutConfig === next.layoutConfig &&
      prev.onChangeLayout === next.onChangeLayout &&
      prev.cardProps === next.cardProps &&
      prev.isEditMode === next.isEditMode &&
      prev.setIsEditMode === next.setIsEditMode &&
      prev.rentalToolbarProps === next.rentalToolbarProps &&
      prev.goalsToolbarProps === next.goalsToolbarProps
    );
  }
);

export default function App() {
  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem('personal_finance_color_mode');
      if (saved === 'light' || saved === 'dark') return saved;
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
    }
    return 'dark';
  });

  const THEME = SHARED_THEME;

  // Keep <html> class, data-theme, and mobile browser theme-color synchronized (fixes portal modals in light mode)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.remove('theme-light', 'theme-dark');
    root.classList.add(colorMode === 'light' ? 'theme-light' : 'theme-dark');
    root.setAttribute('data-theme', colorMode);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', colorMode === 'light' ? '#F7F9FC' : '#16181A');
    }
  }, [colorMode]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      return localStorage.getItem('pf_sidebar_collapsed') === 'true';
    }
    return false;
  });

  const handleToggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem('pf_sidebar_collapsed', String(next));
      }
      return next;
    });
  }, []);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimersRef = useRef<
    Map<string, { timer: ReturnType<typeof setTimeout> | null; remainingMs: number; startedAt: number }>
  >(new Map());

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((entry) => {
        if (entry.timer) clearTimeout(entry.timer);
      });
      toastTimersRef.current.clear();
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing?.timer) {
      clearTimeout(existing.timer);
    }
    toastTimersRef.current.delete(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pauseToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (!existing || !existing.timer) return;
    clearTimeout(existing.timer);
    const elapsed = Date.now() - existing.startedAt;
    toastTimersRef.current.set(id, {
      timer: null,
      remainingMs: Math.max(200, existing.remainingMs - elapsed),
      startedAt: Date.now(),
    });
  }, []);

  const resumeToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (!existing || existing.timer) return;
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, existing.remainingMs);
    toastTimersRef.current.set(id, {
      timer,
      remainingMs: existing.remainingMs,
      startedAt: Date.now(),
    });
  }, []);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const durationMs = tone === 'warning' ? 4200 : 2800;
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => {
      const existing = prev.find((t) => t.message === message && t.tone === tone);
      if (existing) {
        const old = toastTimersRef.current.get(existing.id);
        if (old && old.timer !== null) clearTimeout(old.timer);
        const timer = setTimeout(() => {
          toastTimersRef.current.delete(existing.id);
          setToasts((cur) => cur.filter((t) => t.id !== existing.id));
        }, durationMs);
        toastTimersRef.current.set(existing.id, { timer, remainingMs: durationMs, startedAt: Date.now() });
        return prev;
      }
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((cur) => cur.filter((t) => t.id !== id));
      }, durationMs);
      toastTimersRef.current.set(id, { timer, remainingMs: durationMs, startedAt: Date.now() });
      return [...prev.slice(-2), { id, message, tone }];
    });
  }, []);

  const toggleColorMode = useCallback(() => {
    const next = colorMode === 'dark' ? 'light' : 'dark';
    const applyThemeDom = (syncReact: boolean) => {
      if (typeof document !== 'undefined') {
        const root = document.documentElement;
        root.classList.add('theme-switching');
        root.classList.remove('theme-light', 'theme-dark');
        root.classList.add(next === 'light' ? 'theme-light' : 'theme-dark');
        root.setAttribute('data-theme', next);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            root.classList.remove('theme-switching');
          });
        });
      }
      if (syncReact) {
        flushSync(() => {
          setColorMode(next);
        });
      } else {
        setColorMode(next);
      }
    };

    const docWithTransition = typeof document !== 'undefined'
      ? (document as Document & { startViewTransition?: (cb: () => void) => { finished?: Promise<void> } })
      : null;

    if (docWithTransition?.startViewTransition && !getPrefersReducedMotion()) {
      try {
        docWithTransition.startViewTransition(() => applyThemeDom(true));
      } catch {
        applyThemeDom(false);
      }
    } else {
      applyThemeDom(false);
    }

    if (typeof window !== 'undefined') {
      try { localStorage.setItem('personal_finance_color_mode', next); } catch {}
    }
    pushToast(next === 'light' ? 'Light appearance' : 'Dark appearance', 'info');
  }, [colorMode, pushToast]);

  const [inspectedAccount, setInspectedAccount] = useState<any | null>(null);

  useEffect(() => {
    const handleOpenDrawer = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) setInspectedAccount(detail);
    };
    window.addEventListener('open-account-drawer', handleOpenDrawer);
    return () => window.removeEventListener('open-account-drawer', handleOpenDrawer);
  }, []);

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [hiddenTabs, setHiddenTabs] = useState<ValidTabId[]>(() => {
    const hashTab = parseTabFromHash();
    let initial: ValidTabId[] = ['zakat'];
    if (typeof window !== 'undefined' && window.localStorage) {
      const savedHidden = localStorage.getItem('finance_hidden_tabs_v1');
      if (savedHidden !== null) {
        try {
          const parsed = JSON.parse(savedHidden);
          if (Array.isArray(parsed)) {
            const valid = parsed.filter((id): id is ValidTabId => typeof id === 'string' && VALID_TAB_IDS.has(id));
            // Guarantee at least one tab remains visible
            initial = valid.length < SECTION_TABS.length ? valid : ['zakat'];
          }
        } catch {}
      } else {
        const legacyShowZakat = localStorage.getItem('finance_show_zakat_tab') === 'true';
        initial = legacyShowZakat ? [] : ['zakat'];
      }
    }
    if (hashTab && initial.includes(hashTab)) {
      return initial.filter((t) => t !== hashTab);
    }
    return initial;
  });

  const [activeTab, setActiveTabState] = useState<ValidTabId>(() => {
    const hashTab = parseTabFromHash();
    if (hashTab) return hashTab;
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem('pf_active_tab');
      if (saved && VALID_TAB_IDS.has(saved)) return saved as ValidTabId;
    }
    return 'overview';
  });
  const [displayTab, setDisplayTab] = useState<ValidTabId>(activeTab);
  const [tabActivationWaves, setTabActivationWaves] = useState<Partial<Record<ValidTabId, number>>>(() => ({
    [activeTab]: 1,
  }));
  const [isTabPending, startTabTransition] = useTransition();
  const displayTabRef = useRef<ValidTabId>(displayTab);
  displayTabRef.current = displayTab;

  const handleSelectTab = useCallback((nextTab: ValidTabId, options?: { pushHistory?: boolean }) => {
    if (!VALID_TAB_IDS.has(nextTab)) return;
    const isChanging = displayTabRef.current !== nextTab;
    setDisplayTab(nextTab);
    startTabTransition(() => {
      setActiveTabState(nextTab);
      if (isChanging) {
        setTabActivationWaves((prev) => ({
          ...prev,
          [nextTab]: (prev[nextTab] ?? 0) + 1,
        }));
      }
    });
    if (isChanging && typeof window !== 'undefined') {
      if (options?.pushHistory !== false) {
        try {
          const targetHash = `#tab=${nextTab}`;
          if (window.location.hash !== targetHash) {
            window.history.pushState({ tab: nextTab }, '', targetHash);
          }
        } catch {}
      }
      try {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      } catch {
        window.scrollTo(0, 0);
      }
    }
  }, []);

  // Track visited tabs in LRU order (capped to 4 on mobile, 9 on desktop) while rendering in stable SECTION_TABS DOM order
  const [lruMountedTabs, setLruMountedTabs] = useState<ValidTabId[]>(() => [activeTab]);
  useEffect(() => {
    const maxMounted = isMobile ? 4 : 9;
    const hiddenSet = new Set<ValidTabId>(hiddenTabs);
    setLruMountedTabs((prev) => {
      const filtered = prev.filter((t) => t !== activeTab && !hiddenSet.has(t));
      const next = [...filtered, activeTab];
      const capped = next.length > maxMounted ? next.slice(next.length - maxMounted) : next;
      if (capped.length === prev.length && capped.every((t, i) => t === prev[i])) {
        return prev;
      }
      return capped;
    });
  }, [activeTab, isMobile, hiddenTabs]);

  const stableMountedTabs = useMemo(() => {
    const mountedSet = new Set<ValidTabId>(lruMountedTabs);
    mountedSet.add(activeTab);
    return SECTION_TABS.map((t) => t.id).filter((id) => mountedSet.has(id));
  }, [lruMountedTabs, activeTab]);

  // Persist active tab to localStorage and initialize empty URL hash without overwriting history entries
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('pf_active_tab', activeTab);
      if (!window.location.hash) {
        window.history.replaceState({ tab: activeTab }, '', `#tab=${activeTab}`);
      }
    } catch {}
  }, [activeTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      const hashTab = parseTabFromHash() ?? 'overview';
      setHiddenTabs((prev) => (prev.includes(hashTab) ? prev.filter((t) => t !== hashTab) : prev));
      handleSelectTab(hashTab, { pushHistory: false });
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, [handleSelectTab]);

  // Touch swipe ref (avoids triggering React re-renders on every touchmove pixel)
  const touchSwipeRef = useRef<{
    startX: number | null;
    startY: number | null;
    endX: number | null;
    endY: number | null;
  }>({ startX: null, startY: null, endX: null, endY: null });

  // Linked Account Custom Classifications, Visibility, Ownership & Person Colors
  const [classifications, setClassifications] = useState<AccountClassificationMap>(() => loadAccountClassifications());
  const [customNames, setCustomNames] = useState<AccountCustomNamesMap>(() => loadAccountCustomNames());
  const [visibility, setVisibility] = useState<AccountVisibilityMap>(() => loadAccountVisibility());
  const [ownership, setOwnership] = useState<AccountOwnershipMap>(() => loadAccountOwnership());
  const [ownershipColors, setOwnershipColors] = useState<OwnershipColorMap>(() => loadAccountOwnershipColors());
  const [ownerProfiles, setOwnerProfiles] = useState<OwnerProfiles>(() => getActiveOwnerProfiles());
  const [hasOpenedAccountsModal, setHasOpenedAccountsModal] = useState(false);
  const [accountsModalInitialDrawer, setAccountsModalInitialDrawer] = useState<null | 'bridge' | 'profiles' | 'security' | 'manual'>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [hasOpenedCommandPalette, setHasOpenedCommandPalette] = useState(false);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);
  const [hasOpenedCsvImport, setHasOpenedCsvImport] = useState(false);
  const [isBackupSecurityOpen, setIsBackupSecurityOpen] = useState(false);
  const [hasOpenedBackupSecurity, setHasOpenedBackupSecurity] = useState(false);

  const openCommandPalette = useCallback(() => {
    setHasOpenedCommandPalette(true);
    setIsCommandPaletteOpen(true);
  }, []);

  const openCsvImport = useCallback(() => {
    setHasOpenedCsvImport(true);
    setIsCsvImportOpen(true);
  }, []);

  const openBackupSecurity = useCallback(() => {
    setHasOpenedBackupSecurity(true);
    setIsBackupSecurityOpen(true);
  }, []);

  const isCommandPaletteOpenRef = useRef(false);
  isCommandPaletteOpenRef.current = isCommandPaletteOpen;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!isCommandPaletteOpenRef.current && hasOpenModal()) {
          return;
        }
        e.preventDefault();
        setHasOpenedCommandPalette(true);
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const [isSmartRulesModalOpen, setIsSmartRulesModalOpen] = useState(false);
  const [hasOpenedSmartRulesModal, setHasOpenedSmartRulesModal] = useState(false);

  useEffect(() => {
    applyOwnershipColorCssVars(ownershipColors, colorMode);
  }, [ownershipColors, colorMode]);

  useEffect(() => {
    if (isSmartRulesModalOpen) setHasOpenedSmartRulesModal(true);
  }, [isSmartRulesModalOpen]);

  const handleUpdateClassification = (accountId: string, category: AccountCategory) => {
    const updated = { ...classifications, [accountId]: category };
    setClassifications(updated);
    saveAccountClassifications(updated);
  };

  const handleUpdateVisibility = (accountId: string, isHidden: boolean) => {
    const updated = { ...visibility, [accountId]: isHidden };
    setVisibility(updated);
    saveAccountVisibility(updated);
  };

  const handleUpdateOwnership = (accountId: string, accountOwnership: AccountOwnership) => {
    const updated = { ...ownership, [accountId]: accountOwnership };
    setOwnership(updated);
    saveAccountOwnership(updated);
  };

  const handleUpdateOwnershipColor = (owner: AccountOwnership, colorId: OwnershipColorId) => {
    const updated = { ...ownershipColors, [owner]: colorId };
    setOwnershipColors(updated);
    saveAccountOwnershipColors(updated);
  };

  const handleResetOwnershipColors = () => {
    const defaults = { ...DEFAULT_OWNERSHIP_COLORS };
    setOwnershipColors(defaults);
    saveAccountOwnershipColors(defaults);
  };

  const handleUpdateOwnerProfiles = (nextProfiles: OwnerProfiles) => {
    const normalized = setActiveOwnerProfiles(nextProfiles, true);
    setOwnerProfiles(normalized);
  };

  const handleResetClassifications = () => {
    setClassifications({});
    saveAccountClassifications({});
  };

  const handleUpdateAccountName = async (accountId: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;

    const targetAccount = accounts.find((a) => a.id === accountId);
    const oldName = targetAccount?.name;

    // 1. Update customNames state and localStorage
    const updatedCustomNames = { ...customNames, [accountId]: trimmed };
    setCustomNames(updatedCustomNames);
    saveAccountCustomNames(updatedCustomNames);

    // 2. Update accounts state immediately
    setAccounts((prevAccounts) =>
      prevAccounts.map((acc) => (acc.id === accountId ? { ...acc, name: trimmed } : acc))
    );

    // 3. Update transactions state if accountName matches oldName
    if (oldName && oldName !== trimmed) {
      setTransactions((prevTxs) =>
        prevTxs.map((tx) =>
          tx.accountName === oldName || tx.accountName?.toLowerCase() === oldName.toLowerCase()
            ? { ...tx, accountName: trimmed }
            : tx
        )
      );
    }

    // 4. Send PATCH to backend API
    try {
      await fetch(`/api/accounts/${encodeURIComponent(accountId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
    } catch (e) {
      console.error('Failed to patch account name on server', e);
    }
  };

  const [sidebarNavGroups, setSidebarNavGroups] = useState<SidebarNavGroup[]>(() =>
    loadSidebarNavGroups()
  );

  const handleChangeNavGroups = useCallback(
    (updater: (prev: SidebarNavGroup[]) => SidebarNavGroup[]) => {
      setSidebarNavGroups((prev) => saveSidebarNavGroups(updater(prev)));
    },
    []
  );

  const handleResetNavGroups = useCallback(() => {
    setSidebarNavGroups(saveSidebarNavGroups(cloneDefaultSidebarNavGroups()));
    pushToast('Reset sidebar groups & order to defaults', 'info');
  }, [pushToast]);

  const allTabs = React.useMemo(() => {
    const labelById = new Map<ValidTabId, string>(SECTION_TABS.map((t) => [t.id, t.label]));
    const orderedIds = flattenSidebarTabOrder(sidebarNavGroups);
    return orderedIds
      .filter((id): id is ValidTabId => labelById.has(id as ValidTabId))
      .map((id) => ({ id, label: labelById.get(id) || id }));
  }, [sidebarNavGroups]);

  const visibleTabs = React.useMemo(() => {
    const hiddenSet = new Set<ValidTabId>(hiddenTabs);
    return allTabs.filter((t) => !hiddenSet.has(t.id));
  }, [allTabs, hiddenTabs]);

  const hiddenTabsRef = useRef<ValidTabId[]>(hiddenTabs);
  hiddenTabsRef.current = hiddenTabs;
  const isEditLayoutModeRef = useRef<boolean>(false);

  const handleToggleTabVisibility = useCallback((tabId: ValidTabId) => {
    const prev = hiddenTabsRef.current;
    const isCurrentlyHidden = prev.includes(tabId);
    let next: ValidTabId[];
    let fallbackTab: ValidTabId | null = null;
    if (isCurrentlyHidden) {
      next = prev.filter((id) => id !== tabId);
    } else {
      if (SECTION_TABS.length - prev.length <= 1) {
        return;
      }
      next = [...prev, tabId];
      if (displayTabRef.current === tabId) {
        const nextHiddenSet = new Set<ValidTabId>(next);
        fallbackTab = SECTION_TABS.find((t) => !nextHiddenSet.has(t.id))?.id || 'overview';
      }
    }
    hiddenTabsRef.current = next;
    setHiddenTabs(next);
    if (fallbackTab) {
      handleSelectTab(fallbackTab);
    }
    const zakatVisible = !next.includes('zakat');
    try {
      localStorage.setItem('finance_hidden_tabs_v1', JSON.stringify(next));
      localStorage.setItem('finance_show_zakat_tab', String(zakatVisible));
    } catch {}
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hiddenTabs: next, showZakatTab: zakatVisible }),
    }).catch(() => {});
  }, [handleSelectTab]);

  const mainContentRef = useRef<HTMLElement | null>(null);

  const handleTouchCancel = useCallback(() => {
    touchSwipeRef.current = { startX: null, startY: null, endX: null, endY: null };
  }, []);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchSwipeRef.current = { startX: null, startY: null, endX: null, endY: null };
    // Never hijack touch gestures while a modal/drawer is open, in Edit Mode, or during multi-touch pinch/zoom
    if (isEditLayoutModeRef.current || hasOpenModal()) return;
    if (e.touches.length !== 1 || e.targetTouches.length !== 1) return;

    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        '[role="dialog"], [aria-modal="true"], button, input, select, textarea, [role="slider"], .recharts-responsive-container, canvas, a, [data-no-tab-swipe="true"]'
      )
    ) {
      return;
    }

    // Bail if touch begins inside a horizontally scrollable container (tables, tab bars, pill strips, legends)
    let cur: HTMLElement | null = target;
    const rootBoundary = e.currentTarget as HTMLElement | null;
    while (cur && cur !== rootBoundary && cur !== document.body) {
      if (cur.scrollWidth > cur.clientWidth + 4) {
        const overflowX = window.getComputedStyle(cur).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') {
          return;
        }
      }
      cur = cur.parentElement;
    }

    touchSwipeRef.current = {
      startX: e.targetTouches[0].clientX,
      startY: e.targetTouches[0].clientY,
      endX: null,
      endY: null,
    };
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (touchSwipeRef.current.startX === null) return;
    if (e.touches.length !== 1 || e.targetTouches.length !== 1 || isEditLayoutModeRef.current || hasOpenModal()) {
      touchSwipeRef.current = { startX: null, startY: null, endX: null, endY: null };
      return;
    }
    touchSwipeRef.current.endX = e.targetTouches[0].clientX;
    touchSwipeRef.current.endY = e.targetTouches[0].clientY;
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (isEditLayoutModeRef.current || hasOpenModal()) {
      touchSwipeRef.current = { startX: null, startY: null, endX: null, endY: null };
      return;
    }
    const { startX, startY, endX, endY } = touchSwipeRef.current;
    if (startX === null || endX === null || startY === null || endY === null) return;
    const distanceX = startX - endX;
    const distanceY = startY - endY;

    // Only switch tabs if swipe was primarily horizontal and exceeded 60px
    if (Math.abs(distanceX) > Math.abs(distanceY) * 1.4 && Math.abs(distanceX) > 60) {
      const isLeftSwipe = distanceX > 0; // Swipe Left -> Next Tab
      const isRightSwipe = distanceX < 0; // Swipe Right -> Previous Tab

      const currentIndex = visibleTabs.findIndex((t) => t.id === displayTabRef.current);
      if (currentIndex !== -1) {
        if (isLeftSwipe && currentIndex < visibleTabs.length - 1) {
          handleSelectTab(visibleTabs[currentIndex + 1].id);
        } else if (isRightSwipe && currentIndex > 0) {
          handleSelectTab(visibleTabs[currentIndex - 1].id);
        }
      }
    }
    touchSwipeRef.current = { startX: null, startY: null, endX: null, endY: null };
  }, [visibleTabs, handleSelectTab]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ message: string; isError?: boolean } | null>(null);
  const {
    updateState: systemUpdateState,
    isApplying: isApplyingUpdate,
    isWaitingReconnect: isWaitingUpdateReconnect,
    applyUpdate: handleApplyUpdate,
  } = useSystemUpdater();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountSnapshots, setAccountSnapshots] = useState<{ accountId: string; date: string; balance: number }[]>([]);

  const [categoryRulesVersion, setCategoryRulesVersion] = useState(0);
  const [transactionSplits, setTransactionSplits] = useState<Record<string, TransactionSplitRecord[]>>({});
  const handleTransactionSplitsChange = useCallback(
    (txId: string, nextSplits: TransactionSplitRecord[] | null) => {
      setTransactionSplits((prev) => {
        const next = { ...prev };
        if (nextSplits && nextSplits.length > 0) {
          next[txId] = nextSplits;
        } else {
          delete next[txId];
        }
        return next;
      });
    },
    []
  );

  const [learnedRules, setLearnedRules] = useState<LearnedCategoryRule[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const cached = localStorage.getItem('finance_learned_category_rules');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            return parsed.filter((r): r is LearnedCategoryRule =>
              Boolean(r && typeof r === 'object' && typeof (r as any).keyword === 'string')
            );
          }
          localStorage.removeItem('finance_learned_category_rules');
        }
      } catch {
        try {
          localStorage.removeItem('finance_learned_category_rules');
        } catch {}
      }
    }
    return [];
  });

  // Initial learnedRules hydrate via /api/bootstrap; this listener refreshes when user adds/edits rules
  useEffect(() => {
    let isMounted = true;
    const loadRules = () => {
      fetch('/api/categories/rules')
        .then((res) => (res.ok ? res.json() : []))
        .then((rules) => {
          if (isMounted && Array.isArray(rules)) {
            const clean = rules.filter((r): r is LearnedCategoryRule =>
              Boolean(r && typeof r === 'object' && typeof (r as any).keyword === 'string')
            );
            setLearnedRules(clean);
            if (typeof window !== 'undefined' && window.localStorage) {
              try {
                localStorage.setItem('finance_learned_category_rules', JSON.stringify(clean));
              } catch {}
            }
          }
        })
        .catch(() => {});
    };
    const onRulesUpdated = () => {
      setCategoryRulesVersion((v) => v + 1);
      loadRules();
    };
    window.addEventListener('category-rules-updated', onRulesUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('category-rules-updated', onRulesUpdated);
    };
  }, []);

  const effectiveAccounts = React.useMemo(() => {
    return accounts.filter((a) => !String(a.id).startsWith('demo_'));
  }, [accounts]);

  const effectiveTransactions = React.useMemo(() => {
    const raw = transactions.filter((t) => !String(t.id).startsWith('seed_') && !String(t.id).startsWith('demo_'));
    return deduplicateAndSanitizeTransactions(raw, effectiveAccounts, classifications);
  }, [transactions, effectiveAccounts, classifications]);

  const enrichedAccounts = React.useMemo(() => {
    return effectiveAccounts.map((acc) => ({
      ...acc,
      name: customNames[acc.id] || acc.name,
      isHidden: isAccountHidden(acc, visibility),
      ownership: getAccountOwnership(acc, ownership),
    }));
  }, [effectiveAccounts, customNames, visibility, ownership]);

  const activeVisibleAccounts = React.useMemo(() => {
    return enrichedAccounts.filter((acc) => !acc.isHidden);
  }, [enrichedAccounts]);

  const visibleEffectiveTransactions = React.useMemo(() => {
    return filterVisibleSanitizedTransactions(
      effectiveTransactions,
      enrichedAccounts,
      activeVisibleAccounts,
      visibility,
      classifications
    );
  }, [effectiveTransactions, enrichedAccounts, activeVisibleAccounts, visibility, classifications]);

  const transactionsByAccount = React.useMemo(() => {
    return buildTransactionsByAccountMap(visibleEffectiveTransactions, activeVisibleAccounts);
  }, [visibleEffectiveTransactions, activeVisibleAccounts]);
  const [netWorthData, setNetWorthData] = useState<any[]>([]);
  const [netWorthTimeframe, setNetWorthTimeframeState] = useState<StandardTimeframeOption>(() =>
    loadPersistedOption('pf_tf_networth', VALID_STANDARD_TIMEFRAMES, '1Y')
  );
  const [cashTimeframe, setCashTimeframeState] = useState<TimeframeOption>(() =>
    loadPersistedOption('pf_tf_cash', VALID_TIMEFRAMES, '1Y')
  );
  const [spendingTimeframe, setSpendingTimeframeState] = useState<TimeframeOption>(() =>
    loadPersistedOption('pf_tf_spending', VALID_TIMEFRAMES, '1Y')
  );
  const [showSpendAvgOverlay, setShowSpendAvgOverlay] = useState<boolean>(true);
  const [showSpendPriorYearOverlay, setShowSpendPriorYearOverlay] = useState<boolean>(true);
  const [isSpendOverlayMenuOpen, setIsSpendOverlayMenuOpen] = useState(false);
  const [investmentsTimeframe, setInvestmentsTimeframeState] = useState<StandardTimeframeOption>(() =>
    loadPersistedOption('pf_tf_investments', VALID_STANDARD_TIMEFRAMES, '1Y')
  );
  const [investmentsViewMode, setInvestmentsViewModeState] = useState<'breakout' | 'total' | 'vanguard' | 'fidelity'>(() =>
    loadPersistedOption('pf_view_investments', VALID_INV_MODES, 'breakout')
  );
  const [retirementTimeframe, setRetirementTimeframeState] = useState<StandardTimeframeOption>(() =>
    loadPersistedOption('pf_tf_retirement', VALID_STANDARD_TIMEFRAMES, '1Y')
  );
  const [retirementViewMode, setRetirementViewModeState] = useState<'breakout' | 'total'>(() =>
    loadPersistedOption('pf_view_retirement', VALID_RET_MODES, 'breakout')
  );

  const setNetWorthTimeframe = useCallback((tf: StandardTimeframeOption) => {
    setNetWorthTimeframeState(tf);
    try { localStorage.setItem('pf_tf_networth', tf); } catch {}
  }, []);
  const setCashTimeframe = useCallback((tf: TimeframeOption) => {
    setCashTimeframeState(tf);
    try { localStorage.setItem('pf_tf_cash', tf); } catch {}
  }, []);
  const setSpendingTimeframe = useCallback((tf: TimeframeOption) => {
    setSpendingTimeframeState(tf);
    try { localStorage.setItem('pf_tf_spending', tf); } catch {}
  }, []);
  const setInvestmentsTimeframe = useCallback((tf: StandardTimeframeOption) => {
    setInvestmentsTimeframeState(tf);
    try { localStorage.setItem('pf_tf_investments', tf); } catch {}
  }, []);
  const setInvestmentsViewMode = useCallback((mode: 'breakout' | 'total' | 'vanguard' | 'fidelity') => {
    setInvestmentsViewModeState(mode);
    try { localStorage.setItem('pf_view_investments', mode); } catch {}
  }, []);
  const setRetirementTimeframe = useCallback((tf: StandardTimeframeOption) => {
    setRetirementTimeframeState(tf);
    try { localStorage.setItem('pf_tf_retirement', tf); } catch {}
  }, []);
  const setRetirementViewMode = useCallback((mode: 'breakout' | 'total') => {
    setRetirementViewModeState(mode);
    try { localStorage.setItem('pf_view_retirement', mode); } catch {}
  }, []);

  const [retirementChartHorizon, setRetirementChartHorizon] = useState<'trend' | 'projection'>('trend');
  const [isCashExpanded, setIsCashExpanded] = useState(false);
  const [isExpensesExpanded, setIsExpensesExpanded] = useState(false);
  const [spendingHiddenCategories, setSpendingHiddenCategories] = useState<string[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const cached = localStorage.getItem('spending_hidden_categories');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            return parsed.filter((x): x is string => typeof x === 'string');
          }
          localStorage.removeItem('spending_hidden_categories');
        }
      } catch {
        try {
          localStorage.removeItem('spending_hidden_categories');
        } catch {}
      }
    }
    return [];
  });

  const spendingHiddenCategoriesRef = useRef<string[]>(spendingHiddenCategories);
  spendingHiddenCategoriesRef.current = spendingHiddenCategories;

  const handleSetSpendingHiddenCategories = useCallback((nextHidden: string[]) => {
    const clean = Array.from(new Set(nextHidden.filter((x): x is string => typeof x === 'string')));
    spendingHiddenCategoriesRef.current = clean;
    setSpendingHiddenCategories(clean);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.setItem('spending_hidden_categories', JSON.stringify(clean));
      } catch {}
    }
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spendingHiddenCategories: clean }),
    }).catch(() => {});
  }, []);

  const handleToggleSpendingCategory = useCallback((catName: string) => {
    const safePrev = Array.isArray(spendingHiddenCategoriesRef.current)
      ? spendingHiddenCategoriesRef.current
      : [];
    const next = safePrev.includes(catName)
      ? safePrev.filter((c) => c !== catName)
      : [...safePrev, catName];
    handleSetSpendingHiddenCategories(next);
  }, [handleSetSpendingHiddenCategories]);

  // Tab Layout Customization (Show/Hide cards, sizing & reordering)
  const [layoutConfig, setLayoutConfig] = useState<LayoutConfig>(() => loadLayoutConfig());
  // Gate initial card grid only on brand-new visits without persisted layout to guarantee CLS = 0.000
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(() => !hasPersistedLayoutConfig());
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [bootstrapRetryNonce, setBootstrapRetryNonce] = useState<number>(0);
  const [isEditLayoutMode, setIsEditLayoutMode] = useState(false);
  isEditLayoutModeRef.current = isEditLayoutMode;

  const handleUpdateLayoutConfig = useCallback(
    (updater: LayoutConfigUpdater, options?: { immediate?: boolean }) => {
      const timestamp = Date.now();
      setLayoutConfig((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (next === prev) return prev;
        saveLayoutConfig(next, timestamp, options);
        return next;
      });
    },
    []
  );

  const activeDisplayDensity: DisplayDensity = normalizeDensity(
    layoutConfig[displayTab]?.layoutDensity ?? layoutConfig.overview?.layoutDensity
  );

  const handleSetActiveDensity = useCallback(
    (nextDensity: DisplayDensity) => {
      const normalized = normalizeDensity(nextDensity);
      handleUpdateLayoutConfig(
        (prev) => {
          const updated: LayoutConfig = { ...prev };
          (Object.keys(updated) as ValidTabId[]).forEach((tabKey) => {
            if (updated[tabKey]) {
              updated[tabKey] = { ...updated[tabKey], layoutDensity: normalized };
            }
          });
          return updated;
        },
        { immediate: true }
      );
      const label =
        normalized === 'compact' ? 'Compact' : normalized === 'spacious' ? 'Spacious' : 'Balanced';
      pushToast(`Display density set to ${label}`, 'info');
    },
    [handleUpdateLayoutConfig, pushToast]
  );

  const handleOpenSmartRulesModal = useCallback(() => {
    setHasOpenedSmartRulesModal(true);
    setIsSmartRulesModalOpen(true);
  }, []);

  const handleToggleEditLayoutMode = useCallback((val?: boolean) => {
    startTransition(() => {
      setIsEditLayoutMode((prev) => {
        const nextVal = typeof val === 'boolean' ? val : !prev;
        if (!nextVal) {
          // Defer pending layout flush off the critical paint frame when leaving Settings mode
          setTimeout(() => flushPendingLayoutSave(false), 0);
        }
        return nextVal;
      });
    });
  }, []);

  // Dev-only in-memory audit hook (tree-shaken from production builds) for Playwright full-matrix card inspection
  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return;
    (window as any).__PF_AUDIT__ = {
      setLayout: (next: LayoutConfig) => setLayoutConfig(next),
      setTab: (tab: ValidTabId) => {
        setHiddenTabs((prev) => (prev.includes(tab) ? prev.filter((t) => t !== tab) : prev));
        handleSelectTab(tab);
      },
      setTheme: (mode: ColorMode) => setColorMode(mode),
      setEditMode: (val: boolean) => setIsEditLayoutMode(val),
    };
    return () => {
      delete (window as any).__PF_AUDIT__;
    };
  }, [handleSelectTab]);

  // Retirement Projection Settings & Filter
  const [retirementPersonFilter, setRetirementPersonFilter] = useState<'joint' | 'primary' | 'partner'>('joint');
  const [retirementAnnualReturn, setRetirementAnnualReturn] = useState<number>(7); // 7% annualized
  const [retirementTargetYear, setRetirementTargetYear] = useState<number>(2055);

  // Credit Card Carousel Index & Info Dropdown Toggle
  const [creditCardCarouselIndex, setCreditCardCarouselIndex] = useState<number>(0);
  const [isCreditCardDetailsOpen, setIsCreditCardDetailsOpen] = useState<boolean>(false);

  // Rental Property Portfolio State & Handlers
  const [rentalProperties, setRentalProperties] = useState<RentalProperty[]>(() => loadRentalProperties());
  const rentalPropertiesRef = useRef<RentalProperty[]>(rentalProperties);
  rentalPropertiesRef.current = rentalProperties;
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(() => {
    const props = loadRentalProperties();
    return props[0]?.id || '';
  });
  const [rentalExpenses, setRentalExpenses] = useState<MaintenanceExpense[]>(() => loadMaintenanceExpenses());
  const [rentalUpgrades, setRentalUpgrades] = useState<PropertyUpgrade[]>(() => loadPropertyUpgrades());

  // Goals & Future Financial Planning State & Handlers
  const [goalsPlan, setGoalsPlan] = useState<GoalsPlanState>(() => loadGoalsPlan());
  const goalsPlanRef = useRef<GoalsPlanState>(goalsPlan);
  goalsPlanRef.current = goalsPlan;
  const [goalsWhatIf, setGoalsWhatIf] = useState<WhatIfOverrides>(DEFAULT_WHAT_IF_OVERRIDES);
  const deferredGoalsWhatIf = useDeferredValue(goalsWhatIf);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(() => loadGoalsPlan().goals[0]?.id || null);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [hasOpenedGoalModal, setHasOpenedGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [goalModalTemplate, setGoalModalTemplate] = useState<GoalTemplateId | undefined>(undefined);
  const [isAssumptionsModalOpen, setIsAssumptionsModalOpen] = useState(false);
  const [hasOpenedAssumptionsModal, setHasOpenedAssumptionsModal] = useState(false);
  const [assumptionsModalTab, setAssumptionsModalTab] = useState<AssumptionsModalTab>('cashflow');

  const handleUpdateGoalsPlan = useCallback((updater: (prev: GoalsPlanState) => GoalsPlanState) => {
    const next = saveGoalsPlan(updater(goalsPlanRef.current));
    goalsPlanRef.current = next;
    setGoalsPlan(next);
  }, []);

  const handleSaveGoal = useCallback((saved: FinancialGoal) => {
    const prev = goalsPlanRef.current;
    const exists = prev.goals.some((g) => g.id === saved.id);
    const nextGoals = exists
      ? prev.goals.map((g) => (g.id === saved.id ? saved : g))
      : [...prev.goals, saved];
    const nextPlan = saveGoalsPlan({ ...prev, goals: nextGoals });
    goalsPlanRef.current = nextPlan;
    setGoalsPlan(nextPlan);
    setSelectedGoalId(saved.id);
  }, []);

  const handleDeleteGoal = useCallback((goalId: string) => {
    const prev = goalsPlanRef.current;
    const nextGoals = prev.goals
      .filter((g) => g.id !== goalId)
      .map((g, idx) => ({ ...g, priority: idx + 1 }));
    const nextPlan = saveGoalsPlan({ ...prev, goals: nextGoals });
    goalsPlanRef.current = nextPlan;
    setGoalsPlan(nextPlan);
    setSelectedGoalId((cur) => (cur === goalId ? nextGoals[0]?.id || null : cur));
  }, []);

  const handleChangeGoalsPreset = useCallback((preset: ScenarioPreset) => {
    setGoalsWhatIf((prev) => ({ ...prev, preset }));
  }, []);

  const handleResetGoalsWhatIf = useCallback(() => {
    setGoalsWhatIf(DEFAULT_WHAT_IF_OVERRIDES);
  }, []);

  const handleOpenAddGoalModal = useCallback((template?: GoalTemplateId) => {
    setHasOpenedGoalModal(true);
    setEditingGoal(null);
    setGoalModalTemplate(template);
    setIsGoalModalOpen(true);
  }, []);

  const handleOpenEditGoalModal = useCallback((goal: FinancialGoal) => {
    setHasOpenedGoalModal(true);
    setEditingGoal(goal);
    setGoalModalTemplate(goal.templateId);
    setIsGoalModalOpen(true);
  }, []);

  const handleOpenGoalsAssumptionsModal = useCallback((initialTab: AssumptionsModalTab = 'cashflow') => {
    setHasOpenedAssumptionsModal(true);
    setAssumptionsModalTab(initialTab);
    setIsAssumptionsModalOpen(true);
  }, []);

  // Credit Card Rewards, Perks & Reminders State & Modal Controls
  const [cardRewards, setCardRewards] = useState<CardRewardsState>(() => loadCardRewardsState());
  const cardRewardsRef = useRef<CardRewardsState>(cardRewards);
  cardRewardsRef.current = cardRewards;
  const [isRewardsDirOpen, setIsRewardsDirOpen] = useState(false);
  const [hasOpenedRewardsDir, setHasOpenedRewardsDir] = useState(false);
  const [rewardsDirTab, setRewardsDirTab] = useState<RewardsDirectoryTab>('perks');
  const [isRewardCardModalOpen, setIsRewardCardModalOpen] = useState(false);
  const [hasOpenedRewardCardModal, setHasOpenedRewardCardModal] = useState(false);
  const [editingRewardCard, setEditingRewardCard] = useState<TrackedRewardCard | null>(null);
  const [isPerkModalOpen, setIsPerkModalOpen] = useState(false);
  const [hasOpenedPerkModal, setHasOpenedPerkModal] = useState(false);
  const [editingPerk, setEditingPerk] = useState<CardBenefitPerk | null>(null);
  const [perkModalDefaultCardId, setPerkModalDefaultCardId] = useState<string | undefined>(undefined);
  const [perkModalDefaultKind, setPerkModalDefaultKind] = useState<PerkKind>('credit');
  const [logUsageTargetPerkId, setLogUsageTargetPerkId] = useState<string | null>(null);
  const [isRedemptionModalOpen, setIsRedemptionModalOpen] = useState(false);
  const [hasOpenedRedemptionModal, setHasOpenedRedemptionModal] = useState(false);
  const [redemptionDefaultPoolId, setRedemptionDefaultPoolId] = useState<string | undefined>(undefined);

  const commitCardRewards = useCallback((updater: (prev: CardRewardsState) => CardRewardsState) => {
    const next = saveCardRewardsState(updater(cardRewardsRef.current));
    cardRewardsRef.current = next;
    setCardRewards(next);
    return next;
  }, []);

  useEffect(() => {
    const onSaveError = (e: Event) => {
      const detail = (e as CustomEvent<{ reason?: string }>).detail;
      pushToast(detail?.reason || 'Failed to save card rewards', 'warning');
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === CARD_REWARDS_STORAGE_KEY && e.newValue) {
        const reloaded = loadCardRewardsState();
        cardRewardsRef.current = reloaded;
        setCardRewards(reloaded);
      }
    };
    window.addEventListener(CARD_REWARDS_SAVE_ERROR_EVENT, onSaveError);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CARD_REWARDS_SAVE_ERROR_EVENT, onSaveError);
      window.removeEventListener('storage', onStorage);
    };
  }, [pushToast]);

  const handleAddRentalProperty = useCallback((newProperty: RentalProperty) => {
    const updatedList = [newProperty, ...rentalPropertiesRef.current];
    saveRentalProperties(updatedList);
    rentalPropertiesRef.current = updatedList;
    setRentalProperties(updatedList);
    setSelectedPropertyId(newProperty.id);
  }, []);

  const handleUpdateRentalProperty = useCallback((updated: RentalProperty) => {
    const updatedList = rentalPropertiesRef.current.map((p) => (p.id === updated.id ? updated : p));
    saveRentalProperties(updatedList);
    rentalPropertiesRef.current = updatedList;
    setRentalProperties(updatedList);
  }, []);

  const handleDeleteRentalProperty = useCallback((id: string) => {
    const updatedList = rentalPropertiesRef.current.filter((p) => p.id !== id);
    saveRentalProperties(updatedList);
    rentalPropertiesRef.current = updatedList;
    setRentalProperties(updatedList);
    setSelectedPropertyId((curId) =>
      curId === id ? updatedList[0]?.id || '' : curId
    );
  }, []);

  const handleLoadSampleRental = useCallback(() => {
    const bundle = getSampleRentalBundle();
    saveRentalProperties(bundle.properties);
    saveMaintenanceExpenses(bundle.expenses);
    savePropertyUpgrades(bundle.upgrades);
    rentalPropertiesRef.current = bundle.properties;
    setRentalProperties(bundle.properties);
    setRentalExpenses(bundle.expenses);
    setRentalUpgrades(bundle.upgrades);
    setSelectedPropertyId(bundle.properties[0]?.id || '');
  }, []);

  const handleAddRentalExpense = useCallback((expense: MaintenanceExpense) => {
    setRentalExpenses((prev) => {
      const updatedList = [expense, ...prev];
      saveMaintenanceExpenses(updatedList);
      return updatedList;
    });
  }, []);

  const handleAddRentalUpgrade = useCallback((upgrade: PropertyUpgrade) => {
    setRentalUpgrades((prev) => {
      const updatedList = [upgrade, ...prev];
      savePropertyUpgrades(updatedList);
      return updatedList;
    });
  }, []);

  const handleUpdateRentalUpgrade = useCallback((upgrade: PropertyUpgrade) => {
    setRentalUpgrades((prev) => {
      const updatedList = prev.map((u) => (u.id === upgrade.id ? upgrade : u));
      savePropertyUpgrades(updatedList);
      return updatedList;
    });
  }, []);

  const handleDeleteRentalUpgrade = useCallback((id: string) => {
    setRentalUpgrades((prev) => {
      const updatedList = prev.filter((u) => u.id !== id);
      savePropertyUpgrades(updatedList);
      return updatedList;
    });
  }, []);

  const currentRentalProperty = useMemo(
    () => rentalProperties.find((p) => p.id === selectedPropertyId) || rentalProperties[0] || null,
    [rentalProperties, selectedPropertyId]
  );

  // Bank/card transactions tagged as 'Rental Property Expenses' automatically flow into Rentals
  const syncedRentalTransactions = React.useMemo(() => {
    return getRentalPropertyTransactions(
      visibleEffectiveTransactions,
      activeVisibleAccounts,
      classifications,
      learnedRules
    );
  }, [visibleEffectiveTransactions, activeVisibleAccounts, classifications, learnedRules, categoryRulesVersion]);

  // Filter manual expenses for current property and merge live synced rental transactions
  const activePropertyExpenses = React.useMemo(() => {
    const manual = !currentRentalProperty
      ? rentalExpenses
      : rentalExpenses.filter((e) => !e.propertyId || e.propertyId === currentRentalProperty.id);

    const existingTxIds = new Set(
      manual.map((e) => e.sourceTransactionId).filter(Boolean)
    );

    const syncedAsMaintenance: MaintenanceExpense[] = syncedRentalTransactions
      .filter((tx) => Number(tx.amount) < 0 && !existingTxIds.has(String(tx.id)))
      .map((tx) => ({
        id: `tx_rental_${tx.id}`,
        propertyId: currentRentalProperty?.id || '',
        date: String(tx.date || ''),
        title: cleanTransactionName(tx.description || tx.name || 'Rental Expense'),
        category: inferRentalMaintenanceCategory(tx.description || tx.name),
        amount: Math.abs(Number(tx.amount) || 0),
        taxDeductibleType: 'immediate_expense',
        status: 'completed',
        vendor: tx.accountName || 'Linked Card / Bank',
        notes: 'Synced automatically from tagged transaction',
        sourceTransactionId: String(tx.id),
        accountName: tx.accountName,
      }));

    return [...syncedAsMaintenance, ...manual].sort((a, b) =>
      String(b.date || '').localeCompare(String(a.date || ''))
    );
  }, [rentalExpenses, currentRentalProperty, syncedRentalTransactions]);

  const activePropertyUpgrades = React.useMemo(() => {
    if (!currentRentalProperty) return rentalUpgrades;
    return rentalUpgrades.filter((u) => !u.propertyId || u.propertyId === currentRentalProperty.id);
  }, [rentalUpgrades, currentRentalProperty]);

  // SimpleFIN Bridge status & configuration modal
  const [simpleFinStatus, setSimpleFinStatus] = useState<{
    connected: boolean;
    mode: 'live' | 'disconnected';
    maskedUrl?: string | null;
    lastSyncedAt?: number | null;
    backfillInProgress?: boolean;
    backfillTargetMonths?: number | null;
    lastBackfill?: {
      completedAt: number;
      months: number;
      syncedCount: number;
      accountsCount: number;
      chunksFetched: number;
      oldestDate: string | null;
      newestDate: string | null;
      partial: boolean;
      warnings: string[];
    } | null;
  } | null>(null);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  useEffect(() => {
    if (isConfigModalOpen) setHasOpenedAccountsModal(true);
  }, [isConfigModalOpen]);
  const [tokenInput, setTokenInput] = useState('');
  const [isSubmittingToken, setIsSubmittingToken] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSuccess, setConfigSuccess] = useState<string | null>(null);

  const simpleFinStatusRef = useRef(simpleFinStatus);
  simpleFinStatusRef.current = simpleFinStatus;

  const txFetchSeqRef = useRef(0);
  const syncTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isMountedRef = useRef(true);
  const syncInFlightRef = useRef<Promise<PullRefreshResult> | null>(null);
  const pullRefreshInFlightRef = useRef<Promise<PullRefreshResult> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      syncTimersRef.current.forEach((t) => clearTimeout(t));
      syncTimersRef.current = [];
    };
  }, []);

  const applyServerLayout = useCallback((data: any) => {
    if (!data || typeof data !== 'object') return;
    const localTimestamp = Number(localStorage.getItem('finance_layout_last_updated_at') || 0);
    const serverTimestamp = Number(data.updatedAt || 0);

    if (data.layoutConfig && typeof data.layoutConfig === 'object' && Object.keys(data.layoutConfig).length > 0) {
      if (localTimestamp === 0 || serverTimestamp >= localTimestamp) {
        const merged = parseLayoutConfigObject(data.layoutConfig);
        setLayoutConfig(merged);
        try {
          localStorage.setItem('finance_dashboard_tab_layouts_stable', JSON.stringify({ updatedAt: serverTimestamp, layoutConfig: merged }));
          localStorage.setItem('finance_dashboard_tab_layouts_v9', JSON.stringify(merged));
          if (serverTimestamp > 0) {
            localStorage.setItem('finance_layout_last_updated_at', String(serverTimestamp));
          }
        } catch {}
      } else {
        const localConfig = loadLayoutConfig();
        fetch('/api/layout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ layoutConfig: localConfig, updatedAt: localTimestamp || Date.now() }),
        }).catch(() => {});
      }
    } else {
      const localConfig = loadLayoutConfig();
      if (localConfig) {
        fetch('/api/layout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ layoutConfig: localConfig, updatedAt: localTimestamp || Date.now() }),
        }).catch(() => {});
      }
    }
  }, []);

  const lastAppliedSettingsUpdatedAtRef = useRef<number>(0);

  const applyAccountSettings = useCallback((data: any, options?: { allowPush?: boolean }): AccountCustomNamesMap => {
    const allowPush = options?.allowPush !== false;
    let effectiveCustomNames = loadAccountCustomNames();
    if (!data || typeof data !== 'object') return effectiveCustomNames;
    if (typeof data.updatedAt === 'number' && data.updatedAt > lastAppliedSettingsUpdatedAtRef.current) {
      lastAppliedSettingsUpdatedAtRef.current = data.updatedAt;
    }

    let needsServerPush = false;
    const pushPayload: any = {};

    // Sync Custom Account Names
    if (data.customNames && Object.keys(data.customNames).length > 0) {
      effectiveCustomNames = { ...effectiveCustomNames, ...data.customNames };
      saveAccountCustomNames(effectiveCustomNames, false);
      setCustomNames(effectiveCustomNames);
    } else if (Object.keys(effectiveCustomNames).length > 0) {
      needsServerPush = true;
      pushPayload.customNames = effectiveCustomNames;
    }

    const hasServerSettings = typeof data.updatedAt === 'number' && data.updatedAt > 0;

    // Sync Classifications (authoritative when server has saved settings so resets aren't resurrected)
    if (data.classifications && typeof data.classifications === 'object' && !Array.isArray(data.classifications)) {
      if (hasServerSettings || Object.keys(data.classifications).length > 0) {
        const nextClass = { ...data.classifications };
        setClassifications(nextClass);
        saveAccountClassifications(nextClass, false);
      } else {
        const localClass = loadAccountClassifications();
        if (Object.keys(localClass).length > 0) {
          needsServerPush = true;
          pushPayload.classifications = localClass;
        }
      }
    }

    // Sync Visibility (authoritative when server has saved settings so unhides aren't resurrected)
    if (data.visibility && typeof data.visibility === 'object' && !Array.isArray(data.visibility)) {
      if (hasServerSettings || Object.keys(data.visibility).length > 0) {
        const nextVis = { ...data.visibility };
        setVisibility(nextVis);
        saveAccountVisibility(nextVis, false);
      } else {
        const localVis = loadAccountVisibility();
        if (Object.keys(localVis).length > 0) {
          needsServerPush = true;
          pushPayload.visibility = localVis;
        }
      }
    }

    // Sync Ownership (authoritative when server has saved settings; normalize legacy personalized keys)
    if (data.ownership && typeof data.ownership === 'object' && !Array.isArray(data.ownership)) {
      if (hasServerSettings || Object.keys(data.ownership).length > 0) {
        const normalizedServerOwn = normalizeAccountOwnershipMap(data.ownership);
        setOwnership(normalizedServerOwn);
        saveAccountOwnership(normalizedServerOwn, false);
      } else {
        const localOwn = loadAccountOwnership();
        if (Object.keys(localOwn).length > 0) {
          needsServerPush = true;
          pushPayload.ownership = localOwn;
        }
      }
    }

    // Sync Ownership Colors
    if (data.ownershipColors && typeof data.ownershipColors === 'object') {
      const normalized = normalizeOwnershipColors(data.ownershipColors);
      setOwnershipColors(normalized);
      saveAccountOwnershipColors(normalized, false);
    } else if (localStorage.getItem('finance_account_ownership_colors') !== null) {
      needsServerPush = true;
      pushPayload.ownershipColors = loadAccountOwnershipColors();
    }

    // Sync SQLite-only Household Owner Profiles (display names & payroll keywords)
    if (data.ownerProfiles && typeof data.ownerProfiles === 'object') {
      const normalizedProfiles = setActiveOwnerProfiles(normalizeOwnerProfiles(data.ownerProfiles), false);
      setOwnerProfiles(normalizedProfiles);
    }

    // Sync hiddenTabs (with seamless migration from legacy showZakatTab)
    if (Array.isArray(data.hiddenTabs)) {
      const validHidden = data.hiddenTabs.filter(
        (id: unknown): id is ValidTabId => typeof id === 'string' && VALID_TAB_IDS.has(id)
      );
      const safeHidden: ValidTabId[] = validHidden.length < SECTION_TABS.length ? validHidden : ['zakat'];
      setHiddenTabs(safeHidden);
      try {
        localStorage.setItem('finance_hidden_tabs_v1', JSON.stringify(safeHidden));
        localStorage.setItem('finance_show_zakat_tab', String(!safeHidden.includes('zakat')));
      } catch {}
    } else if (typeof data.showZakatTab === 'boolean') {
      const migrated: ValidTabId[] = data.showZakatTab ? [] : ['zakat'];
      setHiddenTabs(migrated);
      try {
        localStorage.setItem('finance_hidden_tabs_v1', JSON.stringify(migrated));
        localStorage.setItem('finance_show_zakat_tab', String(data.showZakatTab));
      } catch {}
    } else if (localStorage.getItem('finance_hidden_tabs_v1') !== null) {
      try {
        const localHidden = JSON.parse(localStorage.getItem('finance_hidden_tabs_v1') || '[]');
        if (Array.isArray(localHidden)) {
          needsServerPush = true;
          pushPayload.hiddenTabs = localHidden;
          pushPayload.showZakatTab = !localHidden.includes('zakat');
        }
      } catch {}
    } else if (localStorage.getItem('finance_show_zakat_tab') !== null) {
      const legacyShow = localStorage.getItem('finance_show_zakat_tab') === 'true';
      needsServerPush = true;
      pushPayload.showZakatTab = legacyShow;
      pushPayload.hiddenTabs = legacyShow ? [] : ['zakat'];
    }

    // Sync sidebarNavGroups (custom group names, ordering, and tab grouping)
    if (Array.isArray(data.sidebarNavGroups) && data.sidebarNavGroups.length > 0) {
      const sanitizedGroups = sanitizeSidebarNavGroups(data.sidebarNavGroups);
      setSidebarNavGroups(sanitizedGroups);
      try {
        localStorage.setItem('finance_sidebar_nav_groups_v1', JSON.stringify(sanitizedGroups));
      } catch {}
    } else if (localStorage.getItem('finance_sidebar_nav_groups_v1') !== null) {
      needsServerPush = true;
      pushPayload.sidebarNavGroups = loadSidebarNavGroups();
    }

    // Sync Zakat settings (timestamp-safe so fresh local edits are never clobbered)
    if (data.zakatSettings && typeof data.zakatSettings === 'object') {
      const { shouldPushLocal, store: syncedZakat } = syncZakatSettingsFromServer(data.zakatSettings);
      if (shouldPushLocal) {
        needsServerPush = true;
        pushPayload.zakatSettings = syncedZakat;
      }
    } else if (
      localStorage.getItem('personal_finance_zakat_settings_v1') !== null ||
      localStorage.getItem('persoanal_finance_zakat_settings_v1') !== null
    ) {
      needsServerPush = true;
      pushPayload.zakatSettings = loadZakatSettings();
    }

    // Sync Goals & Financial Plan (timestamp-safe so fresh local edits are never clobbered)
    {
      const { plan: syncedPlan, shouldPushLocal } = syncGoalsPlanFromServer(data.goalsPlan);
      setGoalsPlan(syncedPlan);
      setSelectedGoalId((cur) => cur || syncedPlan.goals[0]?.id || null);
      if (shouldPushLocal) {
        needsServerPush = true;
        pushPayload.goalsPlan = syncedPlan;
      }
    }

    // Sync Credit Card Rewards & Perks (timestamp-safe so fresh local edits are never clobbered)
    {
      const { state: syncedRewards, shouldPushLocal } = syncCardRewardsFromServer(data.cardRewards);
      cardRewardsRef.current = syncedRewards;
      setCardRewards(syncedRewards);
      if (shouldPushLocal) {
        needsServerPush = true;
        pushPayload.cardRewards = syncedRewards;
      }
    }

    // Sync Rental data (properties, maintenance expenses, upgrades)
    if (data.rentalProperties || data.rentalExpenses || data.rentalUpgrades) {
      syncRentalDataFromServer(data);
      if (Array.isArray(data.rentalProperties)) setRentalProperties(data.rentalProperties);
      if (Array.isArray(data.rentalExpenses)) setRentalExpenses(data.rentalExpenses);
      if (Array.isArray(data.rentalUpgrades)) setRentalUpgrades(data.rentalUpgrades);
    } else {
      const localProps = loadRentalProperties();
      const localExp = loadMaintenanceExpenses();
      const localUpg = loadPropertyUpgrades();
      if (localProps.length > 0 || localExp.length > 0 || localUpg.length > 0) {
        needsServerPush = true;
        pushPayload.rentalProperties = localProps;
        pushPayload.rentalExpenses = localExp;
        pushPayload.rentalUpgrades = localUpg;
      }
    }

    // Sync Spending Hidden Categories
    if (Array.isArray(data.spendingHiddenCategories)) {
      setSpendingHiddenCategories(data.spendingHiddenCategories);
      try { localStorage.setItem('spending_hidden_categories', JSON.stringify(data.spendingHiddenCategories)); } catch {}
    } else {
      try {
        const localHidden = JSON.parse(localStorage.getItem('spending_hidden_categories') || '[]');
        if (Array.isArray(localHidden) && localHidden.length > 0) {
          needsServerPush = true;
          pushPayload.spendingHiddenCategories = localHidden;
        }
      } catch {}
    }

    // Sync Global & Per-Chart Plot Granularities
    let restoredGranularities = false;
    if (data.globalPlotGranularity) {
      try { localStorage.setItem('global_plot_granularity', data.globalPlotGranularity); } catch {}
      restoredGranularities = true;
    } else {
      const localGran = localStorage.getItem('global_plot_granularity');
      if (localGran) {
        needsServerPush = true;
        pushPayload.globalPlotGranularity = localGran;
      }
    }

    if (data.plotGranularities && typeof data.plotGranularities === 'object' && Object.keys(data.plotGranularities).length > 0) {
      try {
        const existingLocal = JSON.parse(localStorage.getItem('finance_plot_granularities') || '{}');
        const mergedGrans = { ...existingLocal, ...data.plotGranularities };
        localStorage.setItem('finance_plot_granularities', JSON.stringify(mergedGrans));
        Object.entries(mergedGrans).forEach(([cId, gran]) => {
          if (typeof gran === 'string') {
            localStorage.setItem(`graph_plot_granularity_${cId}`, gran);
            localStorage.setItem(`table_plot_granularity_${cId}`, gran);
          }
        });
        restoredGranularities = true;
      } catch {}
    } else {
      try {
        const localMap: Record<string, string> = JSON.parse(localStorage.getItem('finance_plot_granularities') || '{}');
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith('graph_plot_granularity_')) {
            const cardKey = k.replace('graph_plot_granularity_', '');
            const val = localStorage.getItem(k);
            if (cardKey && val) localMap[cardKey] = val;
          }
        }
        if (Object.keys(localMap).length > 0) {
          localStorage.setItem('finance_plot_granularities', JSON.stringify(localMap));
          needsServerPush = true;
          pushPayload.plotGranularities = localMap;
        }
      } catch {}
    }

    if (restoredGranularities && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('plot-granularity-sync'));
    }

    // Sync Per-Graph Colors
    let restoredChartColors = false;
    if (data.chartColors && typeof data.chartColors === 'object' && Object.keys(data.chartColors).length > 0) {
      try {
        const existingLocal = JSON.parse(localStorage.getItem('finance_chart_colors') || '{}');
        const sanitizedServer: Record<string, string> = {};
        for (const [k, v] of Object.entries(data.chartColors)) {
          if (typeof v === 'string' && v) sanitizedServer[k] = v;
        }
        const mergedChartColors = { ...existingLocal, ...sanitizedServer };
        localStorage.setItem('finance_chart_colors', JSON.stringify(mergedChartColors));
        restoredChartColors = true;
      } catch {}
    } else {
      try {
        const localColors = JSON.parse(localStorage.getItem('finance_chart_colors') || '{}');
        if (localColors && typeof localColors === 'object' && Object.keys(localColors).length > 0) {
          needsServerPush = true;
          pushPayload.chartColors = localColors;
        }
      } catch {}
    }

    if (restoredChartColors && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('chart-color-sync'));
    }

    // Sync graphAccountFilters from database into localStorage
    if (data.graphAccountFilters && typeof data.graphAccountFilters === 'object') {
      try {
        Object.entries(data.graphAccountFilters).forEach(([cardKey, ids]) => {
          if (Array.isArray(ids)) {
            localStorage.setItem(`graph_accounts_filter_${cardKey}`, JSON.stringify(ids));
          }
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('graph-accounts-sync'));
        }
      } catch {}
    }

    // Sync Finance Tracker Data (Manual Assets / Liabilities)
    if (data.financeTrackerData) {
      try {
        localStorage.setItem('finance_tracker_data', JSON.stringify(data.financeTrackerData));
      } catch {}
    } else {
      const localFinData = loadFinanceTrackerData();
      if (localFinData.assets.length > 0 || localFinData.liabilities.length > 0) {
        needsServerPush = true;
        pushPayload.financeTrackerData = localFinData;
      }
    }

    // Sync Emergency Fund Config (multi-account selection + target runway months)
    {
      const { config: syncedEmergencyConfig, shouldPushLocal } = syncEmergencyFundConfigFromServer(
        data.emergencyFundConfig,
        data.emergencyFundAccountId
      );
      if (shouldPushLocal) {
        needsServerPush = true;
        pushPayload.emergencyFundConfig = syncedEmergencyConfig;
        pushPayload.emergencyFundAccountId =
          syncedEmergencyConfig.mode === 'all'
            ? 'all'
            : syncedEmergencyConfig.accountIds.length === 1
              ? syncedEmergencyConfig.accountIds[0]
              : 'custom';
      }
    }

    // If server was missing any client slice, push all populated local slices in one request
    if (allowPush && needsServerPush && Object.keys(pushPayload).length > 0) {
      fetch('/api/account-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...pushPayload,
          updatedAt: Date.now(),
        }),
      }).catch(() => {});
    }

    return effectiveCustomNames;
  }, []);

  const syncLocalRulesInBackground = useCallback(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const rawRules = JSON.parse(localStorage.getItem('finance_learned_category_rules') || '[]');
      const rawOverrides = JSON.parse(localStorage.getItem('finance_transaction_category_overrides') || '{}');
      const localRules = Array.isArray(rawRules) ? rawRules : [];
      const localOverrides =
        rawOverrides && typeof rawOverrides === 'object' && !Array.isArray(rawOverrides) ? rawOverrides : {};
      // Skip background POST when user has no local rule/override changes to sync
      if (localRules.length === 0 && Object.keys(localOverrides).length === 0) {
        return;
      }
      fetch('/api/categories/rules/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules: localRules, overrides: localOverrides }),
      })
        .then((syncRes) => (syncRes.ok ? syncRes.json() : null))
        .then((syncData) => {
          if (!syncData) return;
          if (Array.isArray(syncData.rules)) {
            localStorage.setItem('finance_learned_category_rules', JSON.stringify(syncData.rules));
          }
          if (syncData.overrides && typeof syncData.overrides === 'object') {
            localStorage.setItem('finance_transaction_category_overrides', JSON.stringify(syncData.overrides));
          }
          invalidateTransactionCategoryCache();
          if (syncData.hasChanges) {
            fetch('/api/transactions', { headers: { 'Accept': 'application/json' } })
              .then((r) => (r.ok ? r.json() : null))
              .then((updatedTxs) => {
                if (Array.isArray(updatedTxs)) setTransactions(updatedTxs);
              })
              .catch(() => {});
          }
        })
        .catch(() => {});
    } catch {}
  }, []);

  // Single-roundtrip startup hydration via /api/bootstrap (replaces 8-request startup waterfall)
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const bootstrapApp = async () => {
      setBootstrapError(null);
      try {
        const res = await fetch('/api/bootstrap', {
          headers: { 'Accept': 'application/json' },
          signal: controller.signal,
        });
        const contentType = res.headers.get('content-type') || '';
        if (!cancelled && res.ok && contentType.includes('application/json')) {
          const payload = await res.json();
          if (cancelled) return;

          if (payload.layout) {
            applyServerLayout(payload.layout);
          }

          const mergedCustomNames = applyAccountSettings(payload.accountSettings);

          if (Array.isArray(payload.accounts)) {
            setAccounts(
              payload.accounts.map((acc: any) => ({
                ...acc,
                name: mergedCustomNames[acc.id] || acc.name,
              }))
            );
          }

          if (Array.isArray(payload.transactions)) {
            setTransactions(payload.transactions);
          }

          if (Array.isArray(payload.accountSnapshots)) {
            setAccountSnapshots(payload.accountSnapshots);
          }

          if (Array.isArray(payload.learnedRules)) {
            const cleanRules = payload.learnedRules.filter((r: any): r is LearnedCategoryRule =>
              Boolean(r && typeof r === 'object' && typeof r.keyword === 'string')
            );
            setLearnedRules(cleanRules);
            try { localStorage.setItem('finance_learned_category_rules', JSON.stringify(cleanRules)); } catch {}
          }

          if (payload.simpleFinStatus && typeof payload.simpleFinStatus === 'object') {
            setSimpleFinStatus(payload.simpleFinStatus);
          }

          if (
            payload.transactionSplits &&
            typeof payload.transactionSplits === 'object' &&
            !Array.isArray(payload.transactionSplits)
          ) {
            setTransactionSplits(payload.transactionSplits);
          }

          setBootstrapError(null);
          syncLocalRulesInBackground();
        } else if (!cancelled && !res.ok) {
          setBootstrapError(`Server returned ${res.status} while loading workspace data.`);
        }
      } catch (e: any) {
        if (!cancelled) {
          if (e?.name === 'AbortError') {
            setBootstrapError('Connection timed out while loading workspace data.');
          } else {
            console.warn('Bootstrap hydration fallback', e);
            setBootstrapError('Could not reach the server to refresh workspace data.');
          }
        }
        // Fall back to /api/account-settings on abort/error so fresh browsers never stay on an empty default ZakatStore
        if (!cancelled) {
          try {
            const fallbackRes = await fetch('/api/account-settings', {
              headers: { Accept: 'application/json' },
              cache: 'no-store',
            });
            const fbType = fallbackRes.headers.get('content-type') || '';
            if (!cancelled && fallbackRes.ok && fbType.includes('application/json')) {
              const fbPayload = await fallbackRes.json();
              if (!cancelled && fbPayload && typeof fbPayload === 'object') {
                applyAccountSettings(fbPayload, { allowPush: false });
              }
            }
          } catch {}
        }
      } finally {
        clearTimeout(timeoutId);
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    };

    void bootstrapApp();
    generateProjectionData();

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [bootstrapRetryNonce]);

  // Re-sync account settings (including Emergency Fund & Zakat config) across devices when returning to a tab/window
  useEffect(() => {
    let lastCheckedAt = 0;
    let inFlight = false;
    let disposed = false;

    const refreshSettings = async () => {
      if (disposed || inFlight) return;
      const now = Date.now();
      if (now - lastCheckedAt < 2000) return;
      lastCheckedAt = now;
      inFlight = true;
      try {
        const res = await fetch('/api/account-settings', {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        const contentType = res.headers.get('content-type') || '';
        if (!disposed && res.ok && contentType.includes('application/json')) {
          const payload = await res.json();
          if (disposed || !payload || typeof payload !== 'object') return;
          const serverUpdatedAt = Number(payload.updatedAt) || 0;
          if (serverUpdatedAt > lastAppliedSettingsUpdatedAtRef.current) {
            applyAccountSettings(payload, { allowPush: false });
          } else {
            // Ensure emergency fund, Zakat & card rewards settings reconcile even if legacy/clock skew kept top-level updatedAt <= ref
            syncEmergencyFundConfigFromServer(payload.emergencyFundConfig, payload.emergencyFundAccountId);
            if (payload.zakatSettings && typeof payload.zakatSettings === 'object') {
              syncZakatSettingsFromServer(payload.zakatSettings);
            }
            if (payload.cardRewards && typeof payload.cardRewards === 'object') {
              const { state: syncedRewards } = syncCardRewardsFromServer(payload.cardRewards);
              if (syncedRewards.updatedAt > cardRewardsRef.current.updatedAt) {
                cardRewardsRef.current = syncedRewards;
                setCardRewards(syncedRewards);
              }
            }
          }
        }
      } catch {
        // Silent background refresh
      } finally {
        inFlight = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshSettings();
      }
    };
    const handleFocus = () => {
      void refreshSettings();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [applyAccountSettings]);

  // Refresh local accounts & transactions from backend hourly (backend handles actual SimpleFIN hourly sync job)
  useEffect(() => {
    const hourlyRefreshInterval = setInterval(() => {
      if (simpleFinStatus?.connected) {
        fetchTransactions();
        fetchAccounts();
        fetchAccountSnapshots();
        fetchSimpleFinStatus();
      }
    }, 60 * 60 * 1000);
    return () => clearInterval(hourlyRefreshInterval);
  }, [simpleFinStatus?.connected]);

  const getSyncTimestampInfo = (lastSyncedAt?: number | null) => {
    if (!lastSyncedAt) return { formatted: 'Never synced yet', relative: 'No sync recorded' };
    try {
      const d = new Date(lastSyncedAt);
      if (isNaN(d.getTime())) return { formatted: 'Never synced yet', relative: 'No sync recorded' };
      const formatted = format(d, 'MMM d, yyyy h:mm:ss a');
      const relative = formatDistanceToNow(d, { addSuffix: true });
      return { formatted, relative };
    } catch {
      return { formatted: 'Never synced yet', relative: 'No sync recorded' };
    }
  };

  const fetchAccountsWithStatus = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/accounts', { headers: { 'Accept': 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (isMountedRef.current && Array.isArray(data)) {
          const savedCustomNames = loadAccountCustomNames();
          const mapped = data.map((acc: any) => ({
            ...acc,
            name: savedCustomNames[acc.id] || acc.name,
          }));
          setAccounts(mapped);
        }
        return true;
      }
      return false;
    } catch (e) {
      console.warn('Failed to load accounts', e);
      return false;
    }
  }, []);

  const fetchAccounts = useCallback(async () => {
    await fetchAccountsWithStatus();
  }, [fetchAccountsWithStatus]);

  const fetchAccountSnapshotsWithStatus = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/account-snapshots', { headers: { 'Accept': 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (isMountedRef.current && Array.isArray(data)) {
          setAccountSnapshots(data);
        }
        return true;
      }
      return false;
    } catch (e) {
      console.warn('Failed to load account snapshots', e);
      return false;
    }
  }, []);

  const fetchAccountSnapshots = useCallback(async () => {
    await fetchAccountSnapshotsWithStatus();
  }, [fetchAccountSnapshotsWithStatus]);

  const fetchSimpleFinStatusWithStatus = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/simplefin/status', { headers: { 'Accept': 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (isMountedRef.current) {
          setSimpleFinStatus(data);
        }
        return true;
      }
      return false;
    } catch (e) {
      console.warn('Failed to load SimpleFIN status', e);
      return false;
    }
  }, []);

  const fetchSimpleFinStatus = useCallback(async () => {
    await fetchSimpleFinStatusWithStatus();
  }, [fetchSimpleFinStatusWithStatus]);

  const handleSaveSimpleFin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    setIsSubmittingToken(true);
    setConfigError(null);
    setConfigSuccess(null);
    try {
      const res = await fetch('/api/simplefin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokenOrUrl: tokenInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setConfigSuccess(data.message);
        setTokenInput('');
        await fetchSimpleFinStatus();
        await fetchTransactions();
        await fetchAccounts();
      } else {
        setConfigError(data.error || 'Failed to connect SimpleFIN Bridge.');
      }
    } catch (err: any) {
      setConfigError(err.message || 'Connection network error');
    } finally {
      setIsSubmittingToken(false);
    }
  };

  const fetchTransactionsWithStatus = useCallback(async (): Promise<boolean> => {
    const seq = ++txFetchSeqRef.current;
    try {
      const resPromise = fetch('/api/transactions', { headers: { 'Accept': 'application/json' } });
      syncLocalRulesInBackground();

      const res = await resPromise;
      const contentType = res.headers.get('content-type') || '';
      // Superseded by a newer in-flight fetch — not a failure
      if (seq !== txFetchSeqRef.current) return true;
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (seq !== txFetchSeqRef.current) return true;
        if (isMountedRef.current && Array.isArray(data)) {
          setTransactions(data);
        }
        return true;
      }
      return false;
    } catch (e) {
      console.warn('Failed to fetch transactions', e);
      return false;
    }
  }, [syncLocalRulesInBackground]);

  const fetchTransactions = useCallback(async () => {
    await fetchTransactionsWithStatus();
  }, [fetchTransactionsWithStatus]);

  const handleSync = useCallback(async (): Promise<PullRefreshResult> => {
    if (syncInFlightRef.current) {
      return syncInFlightRef.current;
    }

    const run = (async (): Promise<PullRefreshResult> => {
      syncTimersRef.current.forEach((t) => clearTimeout(t));
      syncTimersRef.current = [];
      if (isMountedRef.current) {
        setIsSyncing(true);
        setSyncFeedback(null);
      }
      const startedAt = Date.now();
      let outcome: PullRefreshResult = { ok: false, message: 'Sync failed' };

      try {
        const res = await fetch('/api/sync', { method: 'POST' });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success) {
          const [txOk, accOk, snapOk, statusOk] = await Promise.all([
            fetchTransactionsWithStatus(),
            fetchAccountsWithStatus(),
            fetchAccountSnapshotsWithStatus(),
            fetchSimpleFinStatusWithStatus(),
          ]);
          const allRefreshed = txOk && accOk && snapOk && statusOk;
          outcome = allRefreshed
            ? { ok: true, message: 'Synced with SimpleFIN' }
            : { ok: true, message: 'Synced · partial refresh' };
          if (isMountedRef.current) {
            setSyncFeedback({
              message: outcome.message,
              isError: false,
            });
          }
        } else {
          if (data?.mode === 'disconnected') {
            void fetchSimpleFinStatusWithStatus();
          }
          const errMessage =
            typeof data?.error === 'string' && data.error.trim().length > 0
              ? data.error
              : res.status === 429
                ? 'Too many sync requests. Please wait a moment.'
                : 'Sync failed';
          outcome = { ok: false, message: errMessage };
          if (isMountedRef.current) {
            setSyncFeedback({
              message: errMessage,
              isError: true,
            });
          }
        }
      } catch (e) {
        console.warn('Sync connection warning', e);
        outcome = { ok: false, message: 'Sync connection error' };
        if (isMountedRef.current) {
          setSyncFeedback({
            message: outcome.message,
            isError: true,
          });
        }
      } finally {
        const elapsed = Date.now() - startedAt;
        if (elapsed < 350) {
          await new Promise<void>((resolve) => {
            const t = setTimeout(resolve, 350 - elapsed);
            syncTimersRef.current.push(t);
          });
        }
        syncInFlightRef.current = null;
        if (isMountedRef.current) {
          setIsSyncing(false);
          syncTimersRef.current.push(
            setTimeout(() => {
              if (isMountedRef.current) {
                setSyncFeedback(null);
              }
            }, 4000)
          );
        }
      }

      return outcome;
    })();

    syncInFlightRef.current = run;
    return run;
  }, [
    fetchTransactionsWithStatus,
    fetchAccountsWithStatus,
    fetchAccountSnapshotsWithStatus,
    fetchSimpleFinStatusWithStatus,
  ]);

  const handleMobilePullRefresh = useCallback(async (): Promise<PullRefreshResult> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      // OfflineIndicator already displays the persistent offline banner; avoid duplicate toast
      return { ok: false, offline: true, message: 'Offline' };
    }

    if (pullRefreshInFlightRef.current) {
      return pullRefreshInFlightRef.current;
    }

    const run = (async (): Promise<PullRefreshResult> => {
      try {
        const status = simpleFinStatusRef.current;
        if (status?.connected && !status?.backfillInProgress) {
          const outcome = await handleSync();
          if (!outcome.ok) {
            if (isMountedRef.current) {
              pushToast(outcome.message, 'warning');
            }
            return {
              ok: false,
              message: 'Sync failed',
            };
          }
          if (outcome.message.toLowerCase().includes('partial')) {
            if (isMountedRef.current) {
              pushToast('Synced with SimpleFIN, but some data failed to refresh', 'warning');
            }
            return {
              ok: true,
              message: 'Synced · partial refresh',
            };
          }
          return {
            ok: true,
            message: 'Synced',
          };
        }

        // Local-only / disconnected mode or server-side backfill already active: refresh all data in parallel
        if (isMountedRef.current) {
          setIsSyncing(true);
        }
        try {
          const [txOk, accOk, snapOk, statusOk] = await Promise.all([
            fetchTransactionsWithStatus(),
            fetchAccountsWithStatus(),
            fetchAccountSnapshotsWithStatus(),
            fetchSimpleFinStatusWithStatus(),
          ]);
          const allOk = txOk && accOk && snapOk && statusOk;
          if (!allOk) {
            if (isMountedRef.current) {
              pushToast('Unable to refresh data', 'warning');
            }
            return { ok: false, message: 'Refresh failed' };
          }
          return {
            ok: true,
            message: status?.backfillInProgress ? 'Refreshed · Backfill active' : 'Data refreshed',
          };
        } finally {
          if (isMountedRef.current) {
            setIsSyncing(false);
          }
        }
      } finally {
        pullRefreshInFlightRef.current = null;
      }
    })();

    pullRefreshInFlightRef.current = run;
    return run;
  }, [
    handleSync,
    pushToast,
    fetchTransactionsWithStatus,
    fetchAccountsWithStatus,
    fetchAccountSnapshotsWithStatus,
    fetchSimpleFinStatusWithStatus,
  ]);

  // If a server-side background 18M backfill is active (e.g. startup or post-setup), refresh transactions when it finishes
  useEffect(() => {
    if (!simpleFinStatus?.backfillInProgress) return;
    let cancelled = false;
    const pollId = window.setInterval(async () => {
      try {
        const res = await fetch('/api/simplefin/status', { headers: { 'Accept': 'application/json' } });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        setSimpleFinStatus(data);
        if (!data?.backfillInProgress) {
          window.clearInterval(pollId);
          await fetchTransactions();
          await fetchAccounts();
          await fetchAccountSnapshots();
        }
      } catch {}
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(pollId);
    };
  }, [simpleFinStatus?.backfillInProgress, fetchTransactions]);

  const generateProjectionData = () => {
    const realBankAssets = activeVisibleAccounts
      .filter((a: any) => isAssetAccount(a, classifications))
      .reduce((sum: number, a: any) => sum + Number(a.balance), 0);
    const rentalValueTotal = rentalProperties.reduce((sum: number, p: any) => sum + (Number(p.estimatedMarketValue) || 0), 0);
    const currentTotalAssets = realBankAssets + rentalValueTotal;

    const realBankLiabilities = activeVisibleAccounts.filter((a: any) => {
      if (!isLiabilityAccount(a, classifications)) return false;
      const t = (a.type || '').toLowerCase();
      const n = (a.name || '').toLowerCase();
      return !(t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage'));
    }).reduce((sum: number, a: any) => sum + Math.abs(Number(a.balance) || 0), 0);

    const rentalLiabilitiesTotal = rentalProperties.reduce((sum: number, p: any) => sum + (Number(p.mortgageBalance) || 0), 0);

    const currentTotalLiabilities = realBankLiabilities + rentalLiabilitiesTotal;
    const currentNetWorth = currentTotalAssets - currentTotalLiabilities;

    const currentYear = new Date().getFullYear();
    const data = [];
    let runningNetWorth = currentNetWorth;
    const annualSavingsContribution = 12000;
    const monthlySavings = annualSavingsContribution / 12;
    const cagr = 0.07;
    const monthlyRate = Math.pow(1 + cagr, 1 / 12) - 1;

    for (let i = 0; i <= 10; i++) {
      data.push({
        year: currentYear + i,
        value: Math.round(runningNetWorth),
      });
      if (i < 10) {
        for (let m = 0; m < 12; m++) {
          runningNetWorth = runningNetWorth * (1 + monthlyRate) + monthlySavings;
        }
      }
    }
    setNetWorthData(data);
  };

  useEffect(() => {
    generateProjectionData();
  }, [activeVisibleAccounts, rentalProperties, classifications]);

  const spendingData = React.useMemo(() => {
    // 1. Calculate category spending for the current target month
    let data = calculateCategorySpending(effectiveTransactions, 'current_month', visibility, effectiveAccounts, classifications);

    // 2. If no expenses in the target month but transactions exist, calculate across all active transactions
    if (data.length === 0 && effectiveTransactions.some((t) => Number(t.amount) < 0)) {
      data = calculateCategorySpending(effectiveTransactions, 'all', visibility, effectiveAccounts, classifications);
    }

    // 3. Return actual calculated data (empty array if no spending transactions exist)
    // Never inject fake fallback data with phantom "Other" categories
    // Filter out user-hidden categories (configured via Settings mode on Spending by Category card)
    if (Array.isArray(spendingHiddenCategories) && spendingHiddenCategories.length > 0) {
      data = data.filter((item) => !spendingHiddenCategories.includes(item.name));
    }
    return data;
  }, [effectiveTransactions, visibility, spendingHiddenCategories, effectiveAccounts, classifications, categoryRulesVersion]);

  const currentMonthName = React.useMemo(() => {
    const expenses = effectiveTransactions.filter((t) => Number(t.amount) < 0 && t.date);
    if (expenses.length > 0) {
      const sorted = [...expenses].sort((a, b) => new Date(b.date.includes('T') ? b.date : `${b.date}T12:00:00`).getTime() - new Date(a.date.includes('T') ? a.date : `${a.date}T12:00:00`).getTime());
      const latestDate = new Date(sorted[0].date.includes('T') ? sorted[0].date : `${sorted[0].date}T12:00:00`);
      if (!isNaN(latestDate.getTime())) {
        return format(latestDate, 'MMMM');
      }
    }
    return format(new Date(), 'MMMM');
  }, [effectiveTransactions]);

  const totalSpending = React.useMemo(() => {
    return spendingData.reduce((acc, curr) => acc + curr.value, 0);
  }, [spendingData]);

  const getMonthsForTimeframe = (timeframe: TimeframeOption) => {
    const now = new Date();
    let count = 12;
    if (timeframe === '3M') count = 3;
    else if (timeframe === '6M') count = 6;
    else if (timeframe === '9M') count = 9;
    else if (timeframe === '1Y') count = 12;
    else if (timeframe === 'YTD') count = Math.max(1, now.getMonth() + 1);

    const months: { month: string; fullDate: Date; year: number }[] = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        month: format(d, 'MMM'),
        fullDate: d,
        year: d.getFullYear(),
      });
    }
    return months;
  };

  const isSimpleFinConnected = Boolean(simpleFinStatus?.connected || accounts.length > 0);

  const cashHistoryProfile: HistoryWindowProfile = React.useMemo(() => {
    const cashAccs = activeVisibleAccounts.filter(
      (a) => getAccountCategory(a, classifications) === 'cash'
    );
    if (!isSimpleFinConnected || cashAccs.length === 0) {
      return computeBalanceHistoryProfile({ isLiveMode: false });
    }
    const cashIds = new Set(cashAccs.map((a) => String(a.id)));
    const cashNames = new Set(
      cashAccs.map((a) => String(a.name || '').toLowerCase()).filter(Boolean)
    );
    const cashTxs = visibleEffectiveTransactions.filter((tx) => {
      if (tx.accountId != null && tx.accountId !== '') return cashIds.has(String(tx.accountId));
      if (tx.accountName) return cashNames.has(String(tx.accountName).toLowerCase());
      return false;
    });
    const cashSnaps = aggregateAccountSnapshots(Array.from(cashIds), accountSnapshots);
    return computeBalanceHistoryProfile({
      transactions: cashTxs,
      snapshots: cashSnaps,
      reconstructFromTransactions: true,
      isLiveMode: true,
    });
  }, [activeVisibleAccounts, classifications, isSimpleFinConnected, visibleEffectiveTransactions, accountSnapshots]);

  const effectiveCashTimeframe = clampTimeframeToProfile(cashTimeframe, cashHistoryProfile, {
    allowYtd: false,
  });

  const cashMonthlyData = React.useMemo(() => {
    const months = getMonthsForTimeframe(effectiveCashTimeframe);

    const cashAccs = activeVisibleAccounts.filter(a => getAccountCategory(a, classifications) === 'cash');
    const isCheckingAcc = (a: any) => a.name?.toLowerCase().includes('check') || a.type === 'checking';
    const checkingAccs = cashAccs.filter(isCheckingAcc);
    const savingsAccs = cashAccs.filter(a => !isCheckingAcc(a));

    const currentChecking = checkingAccs.reduce((acc, a) => acc + Math.max(0, Number(a.balance) || 0), 0);
    const currentSavings = savingsAccs.reduce((acc, a) => acc + Math.max(0, Number(a.balance) || 0), 0);
    const currentTotal = currentChecking + currentSavings;

    return months.map((m, idx) => {
      const distance = months.length - 1 - idx;
      const growthFactor = distance === 0 ? 1 : 1 / Math.pow(1.035, distance / 12);
      const amount = Number((currentTotal * growthFactor).toFixed(2));
      const checking = Number((currentChecking * growthFactor).toFixed(2));
      const savings = Number((currentSavings * growthFactor).toFixed(2));
      return {
        month: m.month,
        year: m.year,
        amount,
        checking,
        savings,
      };
    });
  }, [effectiveCashTimeframe, activeVisibleAccounts, classifications]);

  const spendingHistoryProfile: HistoryWindowProfile = React.useMemo(
    () =>
      computeTransactionHistoryProfile({
        transactions: effectiveTransactions,
        isLiveMode: isSimpleFinConnected,
        filterFn: (tx) =>
          isEligibleSpendTransaction(
            tx,
            activeVisibleAccounts,
            classifications,
            {},
            effectiveTransactions
          ),
      }),
    [effectiveTransactions, isSimpleFinConnected, activeVisibleAccounts, classifications, categoryRulesVersion]
  );

  const effectiveSpendingTimeframe = clampTimeframeToProfile(
    spendingTimeframe,
    spendingHistoryProfile,
    { allowYtd: false }
  );

  const spendingBarData = React.useMemo(() => {
    const months = getMonthsForTimeframe(effectiveSpendingTimeframe);
    const expenses = effectiveTransactions.filter(t =>
      isEligibleSpendTransaction(t, activeVisibleAccounts, classifications, {}, effectiveTransactions)
    );

    const monthlyTotals: Record<string, number> = {};
    const monthlyCategoryTotals: Record<string, Record<string, number>> = {};
    expenses.forEach(tx => {
      if (!tx.date) return;
      const txDate = new Date(tx.date.includes('T') ? tx.date : `${tx.date}T12:00:00`);
      if (isNaN(txDate.getTime())) return;
      const amt = Number(tx.amount);
      if (isNaN(amt)) return;
      const key = `${format(txDate, 'MMM')}-${txDate.getFullYear()}`;
      const cat = resolveTransactionCategory(tx, learnedRules);

      if (amt < 0) {
        const absAmt = Math.abs(amt);
        monthlyTotals[key] = (monthlyTotals[key] || 0) + absAmt;
        if (!monthlyCategoryTotals[key]) monthlyCategoryTotals[key] = {};
        monthlyCategoryTotals[key][cat] = (monthlyCategoryTotals[key][cat] || 0) + absAmt;
      } else if (isGenuineMerchantRefund(tx, activeVisibleAccounts, classifications)) {
        monthlyTotals[key] = (monthlyTotals[key] || 0) - amt;
        if (!monthlyCategoryTotals[key]) monthlyCategoryTotals[key] = {};
        monthlyCategoryTotals[key][cat] = (monthlyCategoryTotals[key][cat] || 0) - amt;
      }
    });

    return months.map((m) => {
      const key = `${m.month}-${m.year}`;
      const priorKey = `${m.month}-${m.year - 1}`;
      const rawCatMap = monthlyCategoryTotals[key] || {};
      const categories: Record<string, number> = {};
      for (const [cat, val] of Object.entries(rawCatMap)) {
        if (val > 0.01) {
          categories[cat] = val;
        }
      }
      const amount = Math.max(0, monthlyTotals[key] || 0);
      const priorYearAmount = Math.max(0, monthlyTotals[priorKey] || 0);
      const diffVsPrior = amount - priorYearAmount;
      const pctVsPrior = priorYearAmount > 0
        ? Number((((amount - priorYearAmount) / priorYearAmount) * 100).toFixed(1))
        : 0;

      return {
        month: m.month,
        year: m.year,
        fullDate: m.fullDate,
        amount,
        priorYearAmount,
        diffVsPrior,
        pctVsPrior,
        categories,
      };
    });
  }, [effectiveTransactions, effectiveSpendingTimeframe, activeVisibleAccounts, classifications, learnedRules, categoryRulesVersion]);

  const avgMonthlySpend = React.useMemo(() => {
    if (!spendingBarData.length) return 0;
    const firstActiveIdx = spendingBarData.findIndex((d) => d.amount > 0.01);
    const activeSlice = firstActiveIdx >= 0 ? spendingBarData.slice(firstActiveIdx) : spendingBarData;
    const total = activeSlice.reduce((acc, d) => acc + d.amount, 0);
    return total / Math.max(1, activeSlice.length);
  }, [spendingBarData]);

  const avgPriorYearSpend = React.useMemo(() => {
    if (!spendingBarData.length) return 0;
    const firstActiveIdx = spendingBarData.findIndex((d) => d.priorYearAmount > 0.01);
    const activeSlice = firstActiveIdx >= 0 ? spendingBarData.slice(firstActiveIdx) : spendingBarData;
    const total = activeSlice.reduce((acc, d) => acc + d.priorYearAmount, 0);
    return total / Math.max(1, activeSlice.length);
  }, [spendingBarData]);

  const totalYoYDiff = React.useMemo(() => {
    const diff = avgMonthlySpend - avgPriorYearSpend;
    const pct = avgPriorYearSpend > 0 ? (diff / avgPriorYearSpend) * 100 : 0;
    return {
      diff: Number(diff.toFixed(0)),
      pct: Number(pct.toFixed(1)),
      isHigher: diff > 0,
    };
  }, [avgMonthlySpend, avgPriorYearSpend]);

  // Full Household Retirement Accounts (Primary, Partner, Joint)
  const activeRetirementAccounts = React.useMemo(() => {
    const liveRetirementAccs = activeVisibleAccounts.filter(a =>
      getAccountCategory(a, classifications) === 'investment_retirement'
    );
    return liveRetirementAccs.map((a) => {
      const own = getAccountOwnership(a, ownership);
      const ownLabel = getOwnerDisplayName(own, ownerProfiles);
      return {
        id: a.id,
        name: a.name,
        institution: a.orgName || 'Institution',
        type: a.type || 'Retirement Plan',
        owner: own,
        ownerLabel: ownLabel,
        balance: Math.max(0, Number(a.balance) || 0),
        monthlyContribution: 500,
        employerMatchMonthly: 0,
        color: own === 'primary' ? '#10B981' : own === 'partner' ? '#A855F7' : '#6366F1'
      };
    });
  }, [activeVisibleAccounts, classifications, ownership, ownerProfiles]);

  const retirementTotalBalance = React.useMemo(() => {
    return activeRetirementAccounts.reduce((acc, a) => acc + a.balance, 0);
  }, [activeRetirementAccounts]);

  const retirementTotalMonthlyContribution = React.useMemo(() => {
    return activeRetirementAccounts.reduce((acc, a) => acc + a.monthlyContribution + a.employerMatchMonthly, 0);
  }, [activeRetirementAccounts]);

  // Projected retirement trajectory over future years up to target year
  const retirementProjectionData = React.useMemo(() => {
    const r = Math.pow(1 + (retirementAnnualReturn / 100), 1 / 12) - 1; // effective monthly compounding rate
    const currentYear = new Date().getFullYear();
    const targetYears = Math.max(1, retirementTargetYear - currentYear);
    const data = [];
    
    let runningBalance = retirementTotalBalance;
    let totalContributed = retirementTotalBalance;
    const monthlyAdd = retirementTotalMonthlyContribution;

    data.push({
      year: currentYear,
      balance: Math.round(runningBalance),
      contributions: Math.round(totalContributed),
      growth: 0,
    });

    for (let yr = 1; yr <= targetYears; yr++) {
      for (let m = 0; m < 12; m++) {
        runningBalance = runningBalance * (1 + r) + monthlyAdd;
        totalContributed += monthlyAdd;
      }
      data.push({
        year: currentYear + yr,
        balance: Math.round(runningBalance),
        contributions: Math.round(totalContributed),
        growth: Math.round(Math.max(0, runningBalance - totalContributed)),
      });
    }
    return data;
  }, [retirementTotalBalance, retirementTotalMonthlyContribution, retirementAnnualReturn, retirementTargetYear]);

  // Non-Retirement Investment Monthly Data grouped by owner
  const nonRetirementInvestmentsMonthlyData = React.useMemo(() => {
    const months = getMonthsForTimeframe(investmentsTimeframe);
    const liveInvestAccs = activeVisibleAccounts.filter(a =>
      getAccountCategory(a, classifications) === 'investment_taxable'
    );

    const currentPrimary = liveInvestAccs
      .filter(a => getAccountOwnership(a, ownership) === 'primary')
      .reduce((sum, a) => sum + Math.max(0, a.balance), 0);

    const currentPartner = liveInvestAccs
      .filter(a => getAccountOwnership(a, ownership) === 'partner')
      .reduce((sum, a) => sum + Math.max(0, a.balance), 0);

    const currentJoint = liveInvestAccs
      .filter(a => getAccountOwnership(a, ownership) === 'joint')
      .reduce((sum, a) => sum + Math.max(0, a.balance), 0);

    return months.map((m, idx) => {
      const distance = months.length - 1 - idx;
      const factor = distance === 0 ? 1 : 1 / Math.pow(1.12, distance / 12);
      const primary = currentPrimary > 0 ? currentPrimary * factor : 0;
      const partner = currentPartner > 0 ? currentPartner * factor : 0;
      const joint = currentJoint > 0 ? currentJoint * factor : 0;
      const total = primary + partner + joint;

      return {
        month: m.month,
        year: m.year,
        primary,
        partner,
        joint,
        total,
      };
    });
  }, [investmentsTimeframe, activeVisibleAccounts, ownership, classifications]);

  // Retirement Investments Monthly Historical Data
  const retirementMonthlyData = React.useMemo(() => {
    const months = getMonthsForTimeframe(retirementTimeframe);

    const isRothAcc = (a: any) =>
      a.type?.toLowerCase().includes('ira') ||
      a.type?.toLowerCase().includes('roth') ||
      a.name?.toLowerCase().includes('ira') ||
      a.name?.toLowerCase().includes('roth');

    const rothPlans = activeRetirementAccounts.filter(isRothAcc);
    const empPlans = activeRetirementAccounts.filter(a => !isRothAcc(a));

    const empBase = empPlans.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
    const rothBase = rothPlans.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

    return months.map((m, idx) => {
      const distance = months.length - 1 - idx;
      const factor = distance === 0 ? 1 : 1 / Math.pow(1.08, distance / 12);
      const employerPlans = empBase > 0 ? empBase * factor : 0;
      const rothIRAs = rothBase > 0 ? rothBase * factor : 0;
      const total = employerPlans + rothIRAs;

      return {
        month: m.month,
        year: m.year,
        employerPlans,
        rothIRAs,
        total,
      };
    });
  }, [retirementTimeframe, activeRetirementAccounts, retirementTotalBalance]);

  // Recurring Expenses Data (Dynamically detected from verified bank ledger transactions)
  const recurringExpensesList = React.useMemo(() => {
    return detectRecurringObligations(effectiveTransactions, visibility);
  }, [effectiveTransactions, visibility, categoryRulesVersion]);

  const totalMonthlyRecurring = React.useMemo(() => {
    return recurringExpensesList.reduce((acc, item) => acc + item.amount, 0);
  }, [recurringExpensesList]);

  // Credit card accounts formatted for CardRegistry
  const activeCreditCardsList = React.useMemo(() => {
    const liveCreditAccs = activeVisibleAccounts.filter(a =>
      getAccountCategory(a, classifications) === 'credit_card'
    );
    return liveCreditAccs.map((a, idx) => {
      const bal = Math.abs(a.balance);
      return {
        id: a.id,
        name: a.name,
        owner: 'joint' as const,
        ownerLabel: a.orgName || 'Bank',
        last4: a.name.match(/\d{4}/)?.[0] || String(idx + 1).padStart(4, '0'),
        network: 'Credit Card',
        balance: bal,
        limit: getEffectiveCreditLimit(a, 5000),
        apr: 'Variable',
        dueDate: 'Auto-Pay',
        closingDate: 'Monthly',
        cashback: 'Synced via SimpleFIN',
        gradient: idx % 2 === 0 ? 'from-blue-900 via-indigo-950 to-zinc-950' : 'from-cyan-950 via-sky-950 to-zinc-950',
        accentColor: idx % 2 === 0 ? '#3B82F6' : '#06B6D4'
      };
    });
  }, [activeVisibleAccounts, classifications]);

  const creditCardAccounts = React.useMemo(() => {
    return activeCreditCardsList.map((c) => ({
      id: c.id,
      name: c.name,
      bank: c.name.split(' ')[0],
      type: c.network,
      last4: c.last4,
      balance: c.balance,
      limit: c.limit,
      apr: c.apr,
      paymentDueDate: c.dueDate,
      minPaymentDue: Math.max(25, Math.round(c.balance * 0.02)),
      cardColor: c.gradient,
      owner: c.owner,
      ownerLabel: c.ownerLabel,
    }));
  }, [activeCreditCardsList]);

  const currentCard = creditCardAccounts[creditCardCarouselIndex] || creditCardAccounts[0] || null;

  const totalCreditCardBalance = React.useMemo(() => {
    return activeCreditCardsList.reduce((acc, c) => acc + c.balance, 0);
  }, [activeCreditCardsList]);

  const totalCreditCardLimit = React.useMemo(() => {
    return activeCreditCardsList.reduce((acc, c) => acc + c.limit, 0);
  }, [activeCreditCardsList]);

  const totalCreditUtilization = React.useMemo(() => {
    return totalCreditCardLimit > 0 ? (totalCreditCardBalance / totalCreditCardLimit) * 100 : 0;
  }, [totalCreditCardBalance, totalCreditCardLimit]);

  const filteredSpendingMonthlyData = React.useMemo(() => {
    return spendingBarData.map((d) => ({
      month: d.month,
      current: Number(d.amount.toFixed(2)),
      priorYear: Number(d.priorYearAmount.toFixed(2)),
      categories: d.categories,
    }));
  }, [spendingBarData]);

  const assetsLiabilitiesMonthlyData = React.useMemo(() => {
    const months = getMonthsForTimeframe(netWorthTimeframe);
    const realAssets = getRealBankAssets(activeVisibleAccounts, classifications);

    const rentalValueTotal = rentalProperties.reduce((sum: number, p: any) => sum + (Number(p.estimatedMarketValue) || 0), 0);
    const currentAssets = realAssets + rentalValueTotal;

    const realLiabilities = getRealBankLiabilities(activeVisibleAccounts, classifications);
    const rentalLiabilitiesTotal = rentalProperties.reduce((sum: number, p: any) => sum + (Number(p.mortgageBalance) || 0), 0);

    const currentLiabilities = realLiabilities + rentalLiabilitiesTotal;

    return months.map((m, idx) => {
      const distance = months.length - 1 - idx;
      const assetsGrowth = distance === 0 ? 1 : 1 / Math.pow(1.08, distance / 12);
      const liabilitiesFactor = distance === 0 ? 1 : 1 + (distance * 0.02);

      const assets = currentAssets * assetsGrowth;
      const liabilities = Math.max(0, currentLiabilities * liabilitiesFactor);
      const netWorth = assets - liabilities;

      return {
        month: m.month,
        year: m.year,
        assets,
        liabilities,
        netWorth,
      };
    });
  }, [netWorthTimeframe, activeVisibleAccounts, rentalProperties, classifications]);

  // Precompute portfolio rollups once per data change instead of N times per card render
  const computedRollups = useMemo(() => {
    const totalRentalValue = rentalProperties.reduce((sum: number, p: any) => sum + (Number(p.estimatedMarketValue) || 0), 0);
    const rentalMetricsList = rentalProperties.map((p: any) =>
      calculateRentalMetrics(p, rentalUpgrades, rentalExpenses)
    );
    const totalRentalMonthlyIncome = rentalMetricsList.reduce((sum: number, m: any) => sum + m.grossMonthlyRent, 0);
    const totalRentalNetCashflow = rentalMetricsList.reduce(
      (sum: number, m: any) => sum + (Number(m.monthlyNetCashFlow) || 0),
      0
    );
    const totalRentalLiabilities = rentalProperties.reduce((sum: number, p: any) => sum + (Number(p.mortgageBalance) || 0), 0);

    const liquidAccounts = activeVisibleAccounts.filter((a: any) => getAccountCategory(a, classifications) === 'cash');
    const realLiquidCash = liquidAccounts.reduce((sum: number, a: any) => sum + (Number(a.balance) || 0), 0);

    const realBankAssets = getRealBankAssets(activeVisibleAccounts, classifications);
    const realBankLiabilities = getRealBankLiabilities(activeVisibleAccounts, classifications);

    const realTotalAssets = realBankAssets + totalRentalValue;
    const realTotalLiabilities = realBankLiabilities + totalRentalLiabilities;
    const realNetWorth = realTotalAssets - realTotalLiabilities;

    const checkingAcc =
      liquidAccounts.find((a: any) => (a.type || '').toLowerCase() === 'checking' || (a.name || '').toLowerCase().includes('check')) ||
      liquidAccounts[0] ||
      null;
    const savingsAcc =
      liquidAccounts.find(
        (a: any) => ((a.type || '').toLowerCase() === 'savings' || (a.name || '').toLowerCase().includes('sav')) && a.id !== checkingAcc?.id
      ) ||
      (liquidAccounts.length > 1 ? liquidAccounts.find((a: any) => a.id !== checkingAcc?.id) : null) ||
      null;

    const investAccounts = activeVisibleAccounts.filter((a: any) => getAccountCategory(a, classifications) === 'investment_taxable');
    const investTotal = investAccounts.reduce((sum: number, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0);

    const retAccs = activeVisibleAccounts.filter((a: any) => getAccountCategory(a, classifications) === 'investment_retirement');
    const retirementTotal =
      retirementTotalBalance || retAccs.reduce((sum: number, a: any) => sum + Math.max(0, Number(a.balance) || 0), 0);

    const incomeTxs = visibleEffectiveTransactions.filter((t: any) =>
      isTrueIncomeTransaction(t, activeVisibleAccounts, classifications, visibleEffectiveTransactions)
    );
    const incomeMonthsCount = Math.max(1, new Set(incomeTxs.map((t: any) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
    const bankInflow = incomeTxs.reduce((sum: number, t: any) => sum + Number(t.amount), 0) / incomeMonthsCount;
    const realInflow = bankInflow + totalRentalMonthlyIncome;

    const realSpending =
      totalSpending || Math.max(0, computeNetSpendOutflow(visibleEffectiveTransactions, activeVisibleAccounts, classifications));

    return {
      totalRentalValue,
      totalRentalMonthlyIncome,
      totalRentalNetCashflow,
      totalRentalLiabilities,
      liquidAccounts,
      realLiquidCash,
      realBankAssets,
      realBankLiabilities,
      realTotalAssets,
      realTotalLiabilities,
      realNetWorth,
      checkingAcc,
      savingsAcc,
      investAccounts,
      investTotal,
      retirementAccounts: retAccs,
      retirementTotal,
      realInflow,
      realSpending,
      incomeTransactions: incomeTxs,
    };
  }, [
    rentalProperties,
    rentalUpgrades,
    rentalExpenses,
    activeVisibleAccounts,
    classifications,
    retirementTotalBalance,
    visibleEffectiveTransactions,
    totalSpending,
  ]);

  // Precompute Goals & Financial Planning live baseline, static scenario curves, and active What-If simulation
  const liveGoalsBaseline = useMemo(
    () =>
      deriveLiveBaselineSnapshot({
        plan: goalsPlan,
        accounts: activeVisibleAccounts,
        transactions: visibleEffectiveTransactions,
        classifications,
        ownership,
        computedRollups,
        avgMonthlySpend,
        retirementTotalMonthlyContribution,
      }),
    [
      goalsPlan,
      activeVisibleAccounts,
      visibleEffectiveTransactions,
      classifications,
      ownership,
      computedRollups,
      avgMonthlySpend,
      retirementTotalMonthlyContribution,
    ]
  );

  // Scenario Comparison (Conservative / Baseline / Stretch) depends only on saved plan & live baseline —
  // NOT on live What-If slider drags — keeping slider interaction at 60fps.
  const goalsScenarioComparison = useMemo(
    () => runScenarioComparison(goalsPlan, liveGoalsBaseline),
    [goalsPlan, liveGoalsBaseline]
  );

  const goalsSimulation = useMemo(
    () => runGoalsSimulation(goalsPlan, liveGoalsBaseline, deferredGoalsWhatIf),
    [goalsPlan, liveGoalsBaseline, deferredGoalsWhatIf]
  );

  const handleLoadSampleGoalsPlan = useCallback(() => {
    const sample = createSampleGoalsPlan(goalsPlanRef.current, liveGoalsBaseline);
    const saved = saveGoalsPlan(sample);
    goalsPlanRef.current = saved;
    setGoalsPlan(saved);
    setSelectedGoalId(saved.goals[0]?.id || null);
    pushToast('Loaded editable example plan', 'info');
  }, [liveGoalsBaseline, pushToast]);

  // --- Credit Card Rewards, Perks & Reminders Memoized Engine ---
  const [rewardsTodayKey, setRewardsTodayKey] = useState<string>(() => getLocalTodayKey());
  useEffect(() => {
    let midnightTimer: number | null = null;
    const syncToday = () => {
      const next = getLocalTodayKey();
      setRewardsTodayKey((prev) => (prev === next ? prev : next));
    };
    const scheduleNextMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1, 0);
      const delayMs = Math.max(1000, Math.min(24 * 60 * 60 * 1000 + 5000, nextMidnight.getTime() - now.getTime()));
      midnightTimer = window.setTimeout(() => {
        syncToday();
        scheduleNextMidnight();
      }, delayMs);
    };
    scheduleNextMidnight();
    const onVis = () => {
      if (document.visibilityState === 'visible') syncToday();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', syncToday);
    return () => {
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', syncToday);
    };
  }, []);

  const syncedCreditAccounts = useMemo(
    () => enrichedAccounts.filter((a) => getAccountCategory(a, classifications) === 'credit_card'),
    [enrichedAccounts, classifications]
  );
  const rewardsEvaluatedPerks = useMemo(
    () => evaluateAllPerks(cardRewards, effectiveTransactions, rewardsTodayKey),
    [cardRewards, effectiveTransactions, rewardsTodayKey]
  );
  const logUsageTarget = useMemo(
    () => (logUsageTargetPerkId ? rewardsEvaluatedPerks.find((e) => e.perk.id === logUsageTargetPerkId) ?? null : null),
    [logUsageTargetPerkId, rewardsEvaluatedPerks]
  );
  const rewardsMatchSuggestions = useMemo(
    () =>
      matchPerkTransactions(
        rewardsEvaluatedPerks,
        effectiveTransactions,
        cardRewards.usages,
        cardRewards.dismissedTxMatchIds
      ),
    [rewardsEvaluatedPerks, effectiveTransactions, cardRewards.usages, cardRewards.dismissedTxMatchIds]
  );
  const rewardsSummary = useMemo(
    () => computeRewardsPortfolioSummary(cardRewards, rewardsEvaluatedPerks, rewardsTodayKey, effectiveTransactions),
    [cardRewards, rewardsEvaluatedPerks, rewardsTodayKey, effectiveTransactions]
  );
  const rewardsBadgeCounts = useMemo(
    () =>
      computeRewardsBadgeCounts(
        rewardsEvaluatedPerks,
        rewardsSummary,
        rewardsMatchSuggestions,
        cardRewards.reminderPrefs,
        rewardsTodayKey
      ),
    [rewardsEvaluatedPerks, rewardsSummary, rewardsMatchSuggestions, cardRewards.reminderPrefs, rewardsTodayKey]
  );
  const detectedCreditAccounts = useMemo(
    () => detectUnlinkedCreditCardAccounts(enrichedAccounts, cardRewards.cards, classifications, ownership),
    [enrichedAccounts, cardRewards.cards, classifications, ownership]
  );

  const handleOpenRewardsDirectory = useCallback((tab: RewardsDirectoryTab = 'perks') => {
    setRewardsDirTab(tab);
    setHasOpenedRewardsDir(true);
    setIsRewardsDirOpen(true);
  }, []);

  const handleOpenAddRewardCard = useCallback(() => {
    setEditingRewardCard(null);
    setHasOpenedRewardCardModal(true);
    setIsRewardCardModalOpen(true);
  }, []);

  const handleOpenEditRewardCard = useCallback((card: TrackedRewardCard) => {
    setEditingRewardCard(card);
    setHasOpenedRewardCardModal(true);
    setIsRewardCardModalOpen(true);
  }, []);

  const handleDuplicateRewardCard = useCallback(
    (source: TrackedRewardCard) => {
      const stamp = Date.now().toString(36);
      const rand = Math.random().toString(36).slice(2, 6);
      const nextOwner = source.ownerTag === 'primary' ? 'partner' : 'primary';
      const clonedCard: TrackedRewardCard = {
        ...source,
        id: `card_${stamp}_${rand}`,
        linkedAccountId: null,
        last4: undefined,
        nickname: `${source.nickname} (Copy)`,
        ownerTag: nextOwner,
        active: true,
        createdAt: Date.now(),
      };
      let clonedPerkCount = 0;
      commitCardRewards((prev) => {
        const sourcePerks = prev.perks.filter((p) => p.cardId === source.id);
        const clonedPerks: CardBenefitPerk[] = sourcePerks.map((p, idx) => ({
          ...p,
          id: `perk_${stamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          cardId: clonedCard.id,
        }));
        clonedPerkCount = clonedPerks.length;
        return {
          ...prev,
          cards: [clonedCard, ...prev.cards],
          perks: [...prev.perks, ...clonedPerks],
        };
      });
      pushToast(`Duplicated "${source.nickname}" with ${clonedPerkCount} ${clonedPerkCount === 1 ? 'perk' : 'perks'}`, 'success');
      setEditingRewardCard(clonedCard);
      setHasOpenedRewardCardModal(true);
      setIsRewardCardModalOpen(true);
    },
    [commitCardRewards, pushToast]
  );

  const handleOpenAddPerkModal = useCallback((defaultCardId?: string, defaultKind: PerkKind = 'credit') => {
    setEditingPerk(null);
    setPerkModalDefaultCardId(defaultCardId);
    setPerkModalDefaultKind(defaultKind);
    setHasOpenedPerkModal(true);
    setIsPerkModalOpen(true);
  }, []);

  const handleOpenEditPerkModal = useCallback((perk: CardBenefitPerk) => {
    setEditingPerk(perk);
    setHasOpenedPerkModal(true);
    setIsPerkModalOpen(true);
  }, []);

  const handleOpenRedemptionModal = useCallback((poolId?: string) => {
    setRedemptionDefaultPoolId(poolId);
    setHasOpenedRedemptionModal(true);
    setIsRedemptionModalOpen(true);
  }, []);

  const handleQuickMarkUsed = useCallback(
    (item: EvaluatedPerk) => {
      const amountUsed = item.perk.isMonetary
        ? item.amountRemaining > 0
          ? item.amountRemaining
          : item.perk.valueAmount
        : 1;
      const usage: PerkUsageRecord = {
        id: `usage_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        perkId: item.perk.id,
        cardId: item.card.id,
        periodKey: item.window.periodKey,
        amountUsed,
        date: rewardsTodayKey,
        source: 'manual',
        createdAt: Date.now(),
      };
      commitCardRewards((prev) => ({
        ...prev,
        usages: [usage, ...prev.usages],
      }));
      pushToast(`Marked "${item.perk.title}" used`, 'success');
    },
    [commitCardRewards, pushToast, rewardsTodayKey]
  );

  const handleConfirmTxMatch = useCallback(
    (s: PerkTxMatchSuggestion) => {
      const usage: PerkUsageRecord = {
        id: `usage_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        perkId: s.perkId,
        cardId: s.cardId,
        periodKey: s.periodKey,
        amountUsed: s.suggestedAmount,
        date: s.txDate,
        source: 'tx_match',
        transactionId: s.transactionId,
        note: s.txDescription.slice(0, 120),
        createdAt: Date.now(),
      };
      commitCardRewards((prev) => ({
        ...prev,
        usages: [usage, ...prev.usages],
      }));
      pushToast(`Confirmed $${s.suggestedAmount.toFixed(2)} perk credit match`, 'success');
    },
    [commitCardRewards, pushToast]
  );

  const handleConfirmAllHighMatches = useCallback(() => {
    const high = rewardsMatchSuggestions.filter((s) => s.confidence === 'high');
    if (high.length === 0) return;
    const evalMap = new Map(rewardsEvaluatedPerks.map((e) => [e.perk.id, e]));
    const remainingByPerk = new Map<string, number>();
    const now = Date.now();
    const newUsages: PerkUsageRecord[] = [];
    high.forEach((s, idx) => {
      const ev = evalMap.get(s.perkId);
      const isMonetaryCapped = Boolean(ev && ev.perk.isMonetary && ev.perk.valueAmount > 0 && !ev.perk.targetTransactionCount);
      let appliedAmount = s.suggestedAmount;
      if (isMonetaryCapped && ev) {
        if (!remainingByPerk.has(s.perkId)) {
          remainingByPerk.set(s.perkId, Math.max(0, ev.amountRemaining));
        }
        const rem = remainingByPerk.get(s.perkId)!;
        if (rem <= 0.004) return;
        appliedAmount = Math.round(Math.min(s.suggestedAmount, rem) * 100) / 100;
        remainingByPerk.set(s.perkId, Math.max(0, rem - appliedAmount));
      }
      newUsages.push({
        id: `usage_${now.toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        perkId: s.perkId,
        cardId: s.cardId,
        periodKey: s.periodKey,
        amountUsed: appliedAmount,
        date: s.txDate,
        source: 'tx_match',
        transactionId: s.transactionId,
        note: s.txDescription.slice(0, 120),
        createdAt: now,
      });
    });
    if (newUsages.length === 0) {
      pushToast('All matching perks are already filled', 'info');
      return;
    }
    commitCardRewards((prev) => ({
      ...prev,
      usages: [...newUsages, ...prev.usages],
    }));
    pushToast(`Confirmed ${newUsages.length} matched ${newUsages.length === 1 ? 'credit' : 'credits'}`, 'success');
  }, [commitCardRewards, pushToast, rewardsEvaluatedPerks, rewardsMatchSuggestions]);

  const handleDismissTxMatch = useCallback(
    (matchKey: string) => {
      commitCardRewards((prev) => ({
        ...prev,
        dismissedTxMatchIds: Array.from(new Set([...prev.dismissedTxMatchIds, matchKey])),
      }));
      pushToast('Dismissed transaction match', 'info');
    },
    [commitCardRewards, pushToast]
  );

  const handleSnoozePerk = useCallback(
    (perkId: string, periodKey: string, days: number) => {
      const snoozedUntil = addDaysLocal(rewardsTodayKey, days);
      commitCardRewards((prev) => ({
        ...prev,
        snoozes: {
          ...prev.snoozes,
          [perkId]: { periodKey, snoozedUntil },
        },
      }));
      pushToast(`Snoozed reminder until ${snoozedUntil}`, 'info');
    },
    [commitCardRewards, pushToast, rewardsTodayKey]
  );

  const handleClearSnooze = useCallback(
    (perkId: string) => {
      commitCardRewards((prev) => {
        const next = { ...prev.snoozes };
        delete next[perkId];
        return { ...prev, snoozes: next };
      });
      pushToast('Reminder unsnoozed', 'info');
    },
    [commitCardRewards, pushToast]
  );

  const handleSaveRewardCard = useCallback(
    (card: TrackedRewardCard, newPerks: CardBenefitPerk[], newPool: RewardPointsPool | null) => {
      commitCardRewards((prev) => {
        const exists = prev.cards.some((c) => c.id === card.id);
        return {
          ...prev,
          cards: exists ? prev.cards.map((c) => (c.id === card.id ? card : c)) : [card, ...prev.cards],
          perks: newPerks.length > 0 ? [...prev.perks, ...newPerks] : prev.perks,
          pointsPools: newPool ? [...prev.pointsPools, newPool] : prev.pointsPools,
        };
      });
      pushToast(`Saved ${card.nickname}`, 'success');
    },
    [commitCardRewards, pushToast]
  );

  const handleDeleteRewardCard = useCallback(
    (cardId: string) => {
      commitCardRewards((prev) => {
        const removedPerkIds = new Set(prev.perks.filter((p) => p.cardId === cardId).map((p) => p.id));
        const nextSnoozes = { ...prev.snoozes };
        for (const pid of removedPerkIds) delete nextSnoozes[pid];
        const nextDismissed = prev.dismissedTxMatchIds.filter((key) => {
          const perkIdPart = key.split('::')[0];
          return !removedPerkIds.has(perkIdPart);
        });
        return {
          ...prev,
          cards: prev.cards.filter((c) => c.id !== cardId),
          perks: prev.perks.filter((p) => p.cardId !== cardId),
          usages: prev.usages.filter((u) => u.cardId !== cardId),
          snoozes: nextSnoozes,
          dismissedTxMatchIds: nextDismissed,
        };
      });
      pushToast('Removed card and its perks', 'info');
    },
    [commitCardRewards, pushToast]
  );

  const handleToggleCardActive = useCallback(
    (cardId: string) => {
      let nextActive = true;
      commitCardRewards((prev) => ({
        ...prev,
        cards: prev.cards.map((c) => {
          if (c.id !== cardId) return c;
          nextActive = !c.active;
          return { ...c, active: nextActive };
        }),
      }));
      pushToast(nextActive ? 'Restored card' : 'Archived card', 'info');
    },
    [commitCardRewards, pushToast]
  );

  const handleSavePerk = useCallback(
    (perk: CardBenefitPerk) => {
      commitCardRewards((prev) => {
        const exists = prev.perks.some((p) => p.id === perk.id);
        return {
          ...prev,
          perks: exists ? prev.perks.map((p) => (p.id === perk.id ? perk : p)) : [...prev.perks, perk],
        };
      });
      pushToast(`Saved "${perk.title}"`, 'success');
    },
    [commitCardRewards, pushToast]
  );

  const handleDeletePerk = useCallback(
    (perkId: string) => {
      commitCardRewards((prev) => {
        const nextSnoozes = { ...prev.snoozes };
        delete nextSnoozes[perkId];
        return {
          ...prev,
          perks: prev.perks.filter((p) => p.id !== perkId),
          usages: prev.usages.filter((u) => u.perkId !== perkId),
          snoozes: nextSnoozes,
          dismissedTxMatchIds: prev.dismissedTxMatchIds.filter((k) => !k.startsWith(`${perkId}::`)),
        };
      });
      setLogUsageTargetPerkId((cur) => (cur === perkId ? null : cur));
      pushToast('Deleted perk', 'info');
    },
    [commitCardRewards, pushToast]
  );

  const handleTogglePerkEnabled = useCallback(
    (perkId: string) => {
      commitCardRewards((prev) => ({
        ...prev,
        perks: prev.perks.map((p) => (p.id === perkId ? { ...p, enabled: !p.enabled } : p)),
      }));
    },
    [commitCardRewards]
  );

  const handleLogPerkUsage = useCallback(
    (usage: PerkUsageRecord) => {
      commitCardRewards((prev) => ({
        ...prev,
        usages: [usage, ...prev.usages],
      }));
      pushToast('Logged perk usage', 'success');
    },
    [commitCardRewards, pushToast]
  );

  const handleDeletePerkUsage = useCallback(
    (usageId: string) => {
      commitCardRewards((prev) => ({
        ...prev,
        usages: prev.usages.filter((u) => u.id !== usageId),
      }));
      pushToast('Removed usage entry', 'info');
    },
    [commitCardRewards, pushToast]
  );

  const handleSaveRedemption = useCallback(
    (rec: RewardRedemptionRecord, deductFromPool: boolean) => {
      commitCardRewards((prev) => {
        const pool = prev.pointsPools.find((p) => p.id === rec.poolId);
        const stamped: RewardRedemptionRecord = {
          ...rec,
          deductedFromPool: deductFromPool,
          poolNameSnapshot: rec.poolNameSnapshot || pool?.name,
        };
        return {
          ...prev,
          redemptions: [stamped, ...prev.redemptions],
          pointsPools: deductFromPool
            ? prev.pointsPools.map((p) =>
                p.id === rec.poolId
                  ? { ...p, balancePoints: Math.max(0, p.balancePoints - rec.pointsSpent), updatedAt: Date.now() }
                  : p
              )
            : prev.pointsPools,
        };
      });
      pushToast('Logged redemption', 'success');
    },
    [commitCardRewards, pushToast]
  );

  const handleDeleteRedemption = useCallback(
    (redemptionId: string) => {
      let refundedPoints = 0;
      commitCardRewards((prev) => {
        const target = prev.redemptions.find((r) => r.id === redemptionId);
        const shouldRefund = Boolean(
          target && target.deductedFromPool && prev.pointsPools.some((p) => p.id === target.poolId)
        );
        if (shouldRefund && target) refundedPoints = Math.round(target.pointsSpent);
        return {
          ...prev,
          redemptions: prev.redemptions.filter((r) => r.id !== redemptionId),
          pointsPools:
            shouldRefund && target
              ? prev.pointsPools.map((p) =>
                  p.id === target.poolId
                    ? { ...p, balancePoints: p.balancePoints + target.pointsSpent, updatedAt: Date.now() }
                    : p
                )
              : prev.pointsPools,
        };
      });
      pushToast(
        refundedPoints > 0
          ? `Deleted redemption & refunded ${refundedPoints.toLocaleString()} pts`
          : 'Deleted redemption',
        'info'
      );
    },
    [commitCardRewards, pushToast]
  );

  const handleSavePool = useCallback(
    (pool: RewardPointsPool) => {
      commitCardRewards((prev) => {
        const exists = prev.pointsPools.some((p) => p.id === pool.id);
        return {
          ...prev,
          pointsPools: exists ? prev.pointsPools.map((p) => (p.id === pool.id ? pool : p)) : [...prev.pointsPools, pool],
        };
      });
    },
    [commitCardRewards]
  );

  const handleDeletePool = useCallback(
    (poolId: string) => {
      commitCardRewards((prev) => ({
        ...prev,
        pointsPools: prev.pointsPools.filter((p) => p.id !== poolId),
        cards: prev.cards.map((c) => (c.pointsPoolId === poolId ? { ...c, pointsPoolId: null } : c)),
      }));
      pushToast('Deleted points pool', 'info');
    },
    [commitCardRewards, pushToast]
  );

  const handleSaveReminderPrefs = useCallback(
    (prefs: RewardsReminderPrefs) => {
      commitCardRewards((prev) => ({ ...prev, reminderPrefs: prefs }));
      pushToast('Saved reminder preferences', 'success');
    },
    [commitCardRewards, pushToast]
  );

  const handleDismissCriticalBanner = useCallback(() => {
    commitCardRewards((prev) => ({
      ...prev,
      reminderPrefs: { ...prev.reminderPrefs, dismissedBannerDate: rewardsTodayKey },
    }));
  }, [commitCardRewards, rewardsTodayKey]);

  const handleLoadSampleCards = useCallback(() => {
    const sample = createSampleCardRewardsState(rewardsTodayKey);
    const saved = saveCardRewardsState(sample);
    cardRewardsRef.current = saved;
    setCardRewards(saved);
    pushToast('Loaded sample credit cards & perks', 'info');
  }, [pushToast, rewardsTodayKey]);

  const handleAutoImportDetectedCards = useCallback(
    (suggestions: DetectedCardSuggestion[]) => {
      if (suggestions.length === 0) return;
      commitCardRewards((prev) => {
        const built = buildCardsFromDetectedSuggestions(suggestions, prev.pointsPools);
        return {
          ...prev,
          cards: [...prev.cards, ...built.cards],
          perks: [...prev.perks, ...built.perks],
          pointsPools: [...prev.pointsPools, ...built.newPools],
        };
      });
      pushToast(`Added ${suggestions.length} detected ${suggestions.length === 1 ? 'card' : 'cards'}`, 'success');
    },
    [commitCardRewards, pushToast]
  );

  const handleExportRewardsIcs = useCallback(() => {
    const ics = generatePerksIcsCalendar(
      rewardsEvaluatedPerks,
      rewardsSummary,
      rewardsTodayKey,
      cardRewards.reminderPrefs
    );
    downloadPerksIcsFile(ics);
    pushToast('Downloaded credit-card-perks-reminders.ics', 'success');
  }, [cardRewards.reminderPrefs, pushToast, rewardsEvaluatedPerks, rewardsSummary, rewardsTodayKey]);

  const handleJumpToSpendingPerks = useCallback(() => {
    handleSelectTab('spending');
    window.setTimeout(() => {
      const el = document.querySelector('[data-card-id="spend_rewards_perks"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 180);
  }, [handleSelectTab]);

  const rewardsBundle = useMemo(
    () => ({
      state: cardRewards,
      evaluatedPerks: rewardsEvaluatedPerks,
      matchSuggestions: rewardsMatchSuggestions,
      summary: rewardsSummary,
      badgeCounts: rewardsBadgeCounts,
      detectedAccounts: detectedCreditAccounts,
      handlers: {
        onQuickMarkUsed: handleQuickMarkUsed,
        onConfirmTxMatch: handleConfirmTxMatch,
        onDismissTxMatch: handleDismissTxMatch,
        onSnoozePerk: handleSnoozePerk,
        onClearSnooze: handleClearSnooze,
        onOpenLogUsage: (item: EvaluatedPerk) => setLogUsageTargetPerkId(item.perk.id),
        onOpenEditPerk: (item: EvaluatedPerk) => handleOpenEditPerkModal(item.perk),
        onOpenAddCard: handleOpenAddRewardCard,
        onOpenEditCard: handleOpenEditRewardCard,
        onOpenAllPerksModal: handleOpenRewardsDirectory,
        onOpenRedemptionModal: handleOpenRedemptionModal,
        onLoadSampleCards: handleLoadSampleCards,
        onAutoImportDetected: handleAutoImportDetectedCards,
        onExportIcs: handleExportRewardsIcs,
        onJumpToSpendingPerks: handleJumpToSpendingPerks,
        onUpdatePool: handleSavePool,
      },
    }),
    [
      cardRewards,
      rewardsEvaluatedPerks,
      rewardsMatchSuggestions,
      rewardsSummary,
      rewardsBadgeCounts,
      detectedCreditAccounts,
      handleQuickMarkUsed,
      handleConfirmTxMatch,
      handleDismissTxMatch,
      handleSnoozePerk,
      handleClearSnooze,
      handleOpenEditPerkModal,
      handleOpenAddRewardCard,
      handleOpenEditRewardCard,
      handleOpenRewardsDirectory,
      handleOpenRedemptionModal,
      handleLoadSampleCards,
      handleAutoImportDetectedCards,
      handleExportRewardsIcs,
      handleJumpToSpendingPerks,
      handleSavePool,
    ]
  );

  const sidebarTabAlertCounts = useMemo(
    () => (rewardsBadgeCounts.sidebarBadgeCount > 0 ? { spending: rewardsBadgeCounts.sidebarBadgeCount } : undefined),
    [rewardsBadgeCounts.sidebarBadgeCount]
  );
  const sidebarTabAlertCritical = useMemo(
    () => (rewardsBadgeCounts.criticalCount > 0 ? { spending: true } : undefined),
    [rewardsBadgeCounts.criticalCount]
  );

  const cardRenderProps = useMemo<CardRenderProps & { ownerProfiles?: OwnerProfiles }>(
    () => ({
      THEME,
      accounts: activeVisibleAccounts,
      allAccounts: enrichedAccounts,
      accountSnapshots,
      visibility,
      ownership,
      ownerProfiles,
      customTitles: EMPTY_STR_RECORD,
      customIcons: EMPTY_STR_RECORD,
      transactions: visibleEffectiveTransactions,
      transactionsByAccount,
      learnedRules,
      transactionSplits,
      onTransactionSplitsChange: handleTransactionSplitsChange,
      netWorthData,
      netWorthTimeframe,
      setNetWorthTimeframe,
      cashTimeframe: effectiveCashTimeframe,
      setCashTimeframe,
      cashHistoryProfile,
      cashMonthlyData,
      isCashExpanded,
      setIsCashExpanded,
      assetsLiabilitiesMonthlyData,
      totalSpending,
      currentMonthName,
      spendingData,
      spendingHiddenCategories,
      onToggleSpendingCategory: handleToggleSpendingCategory,
      onSetSpendingHiddenCategories: handleSetSpendingHiddenCategories,
      hoveredCategory: null,
      setHoveredCategory: NOOP_HOVER,
      PIE_COLORS,
      setActiveTab: handleSelectTab,
      investmentsTimeframe,
      setInvestmentsTimeframe,
      investmentsViewMode,
      setInvestmentsViewMode,
      nonRetirementInvestmentsMonthlyData,
      retirementTimeframe,
      setRetirementTimeframe,
      retirementViewMode,
      setRetirementViewMode,
      retirementChartHorizon,
      setRetirementChartHorizon,
      retirementMonthlyData,
      retirementPersonFilter,
      setRetirementPersonFilter,
      retirementAnnualReturn,
      setRetirementAnnualReturn,
      retirementTargetYear,
      setRetirementTargetYear,
      retirementAccountsList: activeRetirementAccounts,
      filteredRetirementAccounts: activeRetirementAccounts,
      retirementTotalBalance,
      retirementTotalMonthlyContribution,
      retirementProjectionData,
      totalYoYDiff,
      avgMonthlySpend,
      avgPriorYearSpend,
      showSpendAvgOverlay,
      showSpendPriorYearOverlay,
      isSpendOverlayMenuOpen,
      setIsSpendOverlayMenuOpen,
      spendingTimeframe: effectiveSpendingTimeframe,
      setSpendingTimeframe,
      spendingHistoryProfile,
      filteredSpendingMonthlyData,
      creditCardCarouselIndex,
      setCreditCardCarouselIndex,
      isCreditCardDetailsOpen,
      setIsCreditCardDetailsOpen,
      creditCardAccounts,
      currentCard,
      totalCreditCardBalance,
      totalCreditCardLimit,
      totalCreditUtilization,
      hoveredRecurringExpense: null,
      setHoveredRecurringExpense: NOOP_HOVER,
      recurringExpensesList,
      totalMonthlyRecurring,
      isExpensesExpanded,
      setIsExpensesExpanded,
      rentalProperty: currentRentalProperty,
      rentalProperties,
      onUpdateRentalProperty: handleUpdateRentalProperty,
      rentalExpenses: activePropertyExpenses,
      onAddRentalExpense: handleAddRentalExpense,
      rentalUpgrades: activePropertyUpgrades,
      onAddRentalUpgrade: handleAddRentalUpgrade,
      onUpdateRentalUpgrade: handleUpdateRentalUpgrade,
      onDeleteRentalUpgrade: handleDeleteRentalUpgrade,
      isEditMode: false,
      isSimpleFinConnected,
      classifications,
      fetchTransactions,
      fetchAccounts,
      computedRollups,
      goalsPlan,
      goalsSimulation,
      goalsScenarioComparison,
      goalsWhatIf,
      selectedGoalId,
      onSelectGoalId: setSelectedGoalId,
      onUpdateGoalsPlan: handleUpdateGoalsPlan,
      onUpdateGoalsWhatIf: setGoalsWhatIf,
      onResetGoalsWhatIf: handleResetGoalsWhatIf,
      onOpenAddGoalModal: handleOpenAddGoalModal,
      onOpenEditGoalModal: handleOpenEditGoalModal,
      onOpenGoalsAssumptionsModal: handleOpenGoalsAssumptionsModal,
      onLoadSampleGoalsPlan: handleLoadSampleGoalsPlan,
      rewardsBundle,
    }),
    [
      THEME,
      activeVisibleAccounts,
      enrichedAccounts,
      accountSnapshots,
      visibility,
      ownership,
      ownerProfiles,
      visibleEffectiveTransactions,
      transactionsByAccount,
      learnedRules,
      transactionSplits,
      handleTransactionSplitsChange,
      netWorthData,
      netWorthTimeframe,
      effectiveCashTimeframe,
      cashHistoryProfile,
      cashMonthlyData,
      isCashExpanded,
      assetsLiabilitiesMonthlyData,
      totalSpending,
      currentMonthName,
      spendingData,
      spendingHiddenCategories,
      handleToggleSpendingCategory,
      handleSetSpendingHiddenCategories,
      handleSelectTab,
      investmentsTimeframe,
      investmentsViewMode,
      nonRetirementInvestmentsMonthlyData,
      retirementTimeframe,
      retirementViewMode,
      retirementChartHorizon,
      retirementMonthlyData,
      retirementPersonFilter,
      retirementAnnualReturn,
      retirementTargetYear,
      activeRetirementAccounts,
      retirementTotalBalance,
      retirementTotalMonthlyContribution,
      retirementProjectionData,
      totalYoYDiff,
      avgMonthlySpend,
      avgPriorYearSpend,
      showSpendAvgOverlay,
      showSpendPriorYearOverlay,
      isSpendOverlayMenuOpen,
      effectiveSpendingTimeframe,
      spendingHistoryProfile,
      filteredSpendingMonthlyData,
      creditCardCarouselIndex,
      isCreditCardDetailsOpen,
      creditCardAccounts,
      currentCard,
      totalCreditCardBalance,
      totalCreditCardLimit,
      totalCreditUtilization,
      recurringExpensesList,
      totalMonthlyRecurring,
      isExpensesExpanded,
      currentRentalProperty,
      rentalProperties,
      handleUpdateRentalProperty,
      activePropertyExpenses,
      handleAddRentalExpense,
      activePropertyUpgrades,
      handleAddRentalUpgrade,
      handleUpdateRentalUpgrade,
      handleDeleteRentalUpgrade,
      isSimpleFinConnected,
      classifications,
      fetchTransactions,
      fetchAccounts,
      computedRollups,
      goalsPlan,
      goalsSimulation,
      goalsScenarioComparison,
      goalsWhatIf,
      selectedGoalId,
      handleUpdateGoalsPlan,
      handleResetGoalsWhatIf,
      handleOpenAddGoalModal,
      handleOpenEditGoalModal,
      handleOpenGoalsAssumptionsModal,
      handleLoadSampleGoalsPlan,
      rewardsBundle,
    ]
  );

  const rentalToolbarProps = useMemo<KeepAliveRentalToolbarProps>(
    () => ({
      properties: rentalProperties,
      selectedPropertyId: currentRentalProperty?.id || '',
      onSelectProperty: setSelectedPropertyId,
      onAddProperty: handleAddRentalProperty,
      onUpdateProperty: handleUpdateRentalProperty,
      onDeleteProperty: handleDeleteRentalProperty,
      onLoadSample: handleLoadSampleRental,
    }),
    [
      rentalProperties,
      currentRentalProperty?.id,
      handleAddRentalProperty,
      handleUpdateRentalProperty,
      handleDeleteRentalProperty,
      handleLoadSampleRental,
    ]
  );

  const goalsToolbarProps = useMemo<GoalsPlanToolbarProps>(
    () => ({
      plan: goalsPlan,
      simulation: goalsSimulation,
      whatIf: goalsWhatIf,
      onChangePreset: handleChangeGoalsPreset,
      onResetWhatIf: handleResetGoalsWhatIf,
      onOpenAddGoal: () => handleOpenAddGoalModal(),
      onOpenAssumptions: handleOpenGoalsAssumptionsModal,
    }),
    [
      goalsPlan,
      goalsSimulation,
      goalsWhatIf,
      handleChangeGoalsPreset,
      handleResetGoalsWhatIf,
      handleOpenAddGoalModal,
      handleOpenGoalsAssumptionsModal,
    ]
  );

  const handleOpenSimpleFinModal = useCallback(() => {
    setIsConfigModalOpen(true);
    setConfigError(null);
    setConfigSuccess(null);
  }, []);

  const handleToggleEditModeCallback = useCallback(() => {
    handleToggleEditLayoutMode();
  }, [handleToggleEditLayoutMode]);

  const handleCloseAccountDrawer = useCallback(() => {
    setInspectedAccount(null);
  }, []);

  // Deterministic live balances for DesktopSidebar & Mobile Quick-Jump Pills (single-source parity with computedRollups)
  const sidebarTabBalances: SidebarTabBalanceMap = useMemo(() => {
    return {
      overview: formatCompactBalance(computedRollups.realNetWorth),
      networth: formatCompactBalance(computedRollups.realNetWorth),
      cash: formatCompactBalance(computedRollups.realLiquidCash),
      investments: formatCompactBalance(computedRollups.investTotal),
      retirement: formatCompactBalance(computedRollups.retirementTotal),
      rentals:
        rentalProperties.length > 0
          ? `${formatCompactBalance(computedRollups.totalRentalNetCashflow, true)}/m`
          : undefined,
      goals:
        goalsSimulation.effectiveMonthlyIncome > 0 || goalsPlan.goals.length > 0
          ? `${formatCompactBalance(goalsSimulation.effectiveMonthlySurplus, true)}/m`
          : undefined,
      spending: formatCompactBalance(computedRollups.realSpending),
      income: formatCompactBalance(computedRollups.realInflow, true),
    };
  }, [computedRollups, rentalProperties.length, goalsSimulation.effectiveMonthlyIncome, goalsSimulation.effectiveMonthlySurplus, goalsPlan.goals.length]);

  const activeTabLabel = useMemo(
    () => allTabs.find((t) => t.id === displayTab)?.label || 'Overview',
    [allTabs, displayTab]
  );

  const headerSyncInfo = useMemo(
    () => getSyncTimestampInfo(simpleFinStatus?.lastSyncedAt),
    [simpleFinStatus?.lastSyncedAt]
  );

  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <MotionConfig reducedMotion={prefersReducedMotion ? 'always' : 'never'}>
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:px-3.5 focus:py-2 focus:rounded-full focus:bg-[var(--pf-accent)] focus:text-[var(--pf-on-accent)] focus:text-xs focus:font-semibold focus:shadow-lg"
    >
      Skip to main content
    </a>
    <div
      className={clsx(
        "min-h-dvh font-sans antialiased flex flex-col md:flex-row",
        THEME.bg,
        THEME.textPrimary
      )}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      {/* Desktop Collapsible Grouped Sidebar (md+) */}
      <DesktopSidebar
        activeTab={displayTab}
        visibleTabs={visibleTabs}
        allTabs={allTabs}
        hiddenTabs={hiddenTabs}
        onToggleTabVisibility={handleToggleTabVisibility}
        navGroups={sidebarNavGroups}
        onChangeNavGroups={handleChangeNavGroups}
        onResetNavGroups={handleResetNavGroups}
        tabBalances={sidebarTabBalances}
        tabAlertCounts={sidebarTabAlertCounts}
        tabAlertCritical={sidebarTabAlertCritical}
        showLiveBalances={true}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={handleToggleSidebarCollapsed}
        onSelectTab={handleSelectTab}
        colorMode={colorMode}
        onToggleColorMode={toggleColorMode}
        isEditMode={isEditLayoutMode}
        onToggleEditMode={handleToggleEditModeCallback}
        isSimpleFinConnected={Boolean(simpleFinStatus?.connected)}
        isSyncing={isSyncing}
        accountCount={activeVisibleAccounts.length}
        lastSyncedRelative={headerSyncInfo.relative}
        lastSyncedFormatted={headerSyncInfo.formatted}
        onOpenSimpleFinModal={handleOpenSimpleFinModal}
      />

      {/* Mobile Slim Sticky Top Bar (< md) with iOS safe-area-inset-top clearance */}
      <header className="sticky top-0 z-40 md:hidden border-b border-[var(--pf-border)] bg-[var(--pf-sidebar)]/92 backdrop-blur-xl px-3 pt-[max(env(safe-area-inset-top,0px),10px)] pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 flex items-center justify-center shrink-0">
              <BrandIcon className="w-full h-full" />
            </div>
            <span className="font-semibold text-[13.5px] tracking-[-0.015em] text-[var(--pf-ink)] whitespace-nowrap truncate">
              Personal Finance
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <PWAInstallButton variant="compact" />

            <button
              type="button"
              onClick={toggleColorMode}
              className="pf-pressable min-h-[44px] min-w-[44px] p-2 rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] transition-colors cursor-pointer flex items-center justify-center"
              title={colorMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label={colorMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              <ThemeModeIcon colorMode={colorMode} className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleOpenSimpleFinModal}
              aria-haspopup="dialog"
              aria-expanded={isConfigModalOpen}
              className="pf-pressable min-h-[44px] min-w-[44px] p-2 rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] transition-colors cursor-pointer flex items-center justify-center relative"
              title={
                isSyncing
                  ? 'Syncing financial data…'
                  : simpleFinStatus?.connected
                    ? `Accounts · ${activeVisibleAccounts.length} ${activeVisibleAccounts.length === 1 ? 'account' : 'accounts'} · Synced ${headerSyncInfo.relative}`
                    : `Accounts · ${activeVisibleAccounts.length} ${activeVisibleAccounts.length === 1 ? 'account' : 'accounts'} · Not connected`
              }
              aria-label={
                isSyncing
                  ? 'Accounts — Syncing financial data'
                  : simpleFinStatus?.connected
                    ? `Accounts — ${activeVisibleAccounts.length} ${activeVisibleAccounts.length === 1 ? 'account' : 'accounts'}, Synced ${headerSyncInfo.relative}`
                    : 'Accounts — Connect Bank'
              }
            >
              {isSyncing ? (
                <RefreshCw className="w-4 h-4 text-[var(--pf-accent-ink)] animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              )}
              <span
                aria-hidden="true"
                className={clsx(
                  "absolute top-2 right-2 w-1.5 h-1.5 rounded-full",
                  isSyncing
                    ? "bg-[var(--pf-accent)] animate-pulse"
                    : simpleFinStatus?.connected
                      ? "bg-[var(--pf-pos)]"
                      : "bg-[var(--pf-ochre)]"
                )}
              />
            </button>

            <button
              type="button"
              onClick={handleToggleEditModeCallback}
              aria-pressed={isEditLayoutMode}
              className={clsx(
                "pf-pressable min-h-[44px] min-w-[44px] p-2 rounded-[6px] border transition-colors cursor-pointer flex items-center justify-center",
                isEditLayoutMode
                  ? "bg-[var(--pf-accent)] border-[var(--pf-accent)] text-[var(--pf-on-accent)]"
                  : "bg-[var(--pf-surface)] border-[var(--pf-border)] text-[var(--pf-ink-sec)]"
              )}
              title={isEditLayoutMode ? "Exit Edit Mode" : "Enter Edit Mode"}
              aria-label={isEditLayoutMode ? "Exit Edit Mode" : "Enter Edit Mode"}
            >
              <Settings className={clsx("w-4 h-4 transition-transform duration-300", isEditLayoutMode && "rotate-90")} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {isMobile && (
          <MobilePullToRefresh
            targetRef={mainContentRef}
            enabled={!isBootstrapping && !isEditLayoutMode}
            isSimpleFinConnected={Boolean(simpleFinStatus?.connected)}
            onRefresh={handleMobilePullRefresh}
            onPullEngage={handleTouchCancel}
          />
        )}
        <main
          id="main-content"
          ref={mainContentRef}
          tabIndex={-1}
          className="w-full max-w-[1320px] mx-auto px-3 sm:px-5 lg:px-7 py-3 sm:py-6 pb-24 md:pb-12 focus:outline-none"
        >
          {/* Unified Tab Page Header (Desktop & Mobile) + Inline Edit Mode Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5 sm:mb-5">
            <div className="min-w-0">
              <h1
                key={displayTab}
                className="pf-title-expressive text-lg sm:text-[22px] font-semibold tracking-[-0.02em] text-[var(--pf-ink)] leading-tight"
              >
                {activeTabLabel}
              </h1>
            </div>

            {isEditLayoutMode && (
              <div className="flex flex-wrap items-center gap-2 max-w-full">
                <SegmentedPillControl<DisplayDensity>
                  value={activeDisplayDensity}
                  onChange={handleSetActiveDensity}
                  tone="blue"
                  ariaLabel="Display density"
                  options={[
                    { id: 'compact', label: 'Compact' },
                    { id: 'comfortable', label: 'Balanced' },
                    { id: 'spacious', label: 'Spacious' },
                  ]}
                />

                <button
                  type="button"
                  onClick={handleOpenSmartRulesModal}
                  className="pf-pressable h-8 sm:h-7 px-3 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface)] hover:bg-[var(--pf-surface-alt)] text-xs font-medium text-[var(--pf-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title="Manage automatic transaction categorization rules"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" aria-hidden="true" />
                  <span>Smart Rules</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile, Tablet & Collapsed-Sidebar Tab Visibility Panel (inline in Edit Mode, zero floating dock) */}
          {isEditLayoutMode && (
            <div
              className={clsx(
                'mb-3.5 p-3 rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border)] space-y-2',
                !sidebarCollapsed && 'lg:hidden'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                  Visible Navigation Tabs
                </span>
                <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                  {visibleTabs.length}/{allTabs.length} shown
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {allTabs.map((tab) => {
                  const isHiddenTab = hiddenTabs.includes(tab.id);
                  const canHide = isHiddenTab || visibleTabs.length > 1;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      disabled={!canHide}
                      aria-pressed={!isHiddenTab}
                      onClick={() => handleToggleTabVisibility(tab.id)}
                      className={clsx(
                        'pf-pressable min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                        isHiddenTab
                          ? 'bg-[var(--pf-surface-alt)]/50 border-dashed border-[var(--pf-border-strong)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                          : 'bg-[var(--pf-accent-bg)] border-[var(--pf-accent)]/35 text-[var(--pf-accent-ink)]'
                      )}
                    >
                      {isHiddenTab ? (
                        <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Explicit Bootstrap Failure / Retry Banner */}
          {bootstrapError && !isBootstrapping && (
            <div
              role="alert"
              className="mb-3.5 px-3.5 py-2.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/35 text-[var(--pf-ochre-ink)] text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-medium">{bootstrapError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBootstrapping(true);
                  setBootstrapRetryNonce((n) => n + 1);
                }}
                className="pf-pressable px-3 py-1 rounded-full bg-[var(--pf-accent)] text-[var(--pf-on-accent)] text-xs font-semibold hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Guided Onboarding Card for Fresh Vaults with Zero Accounts */}
          {displayTab === 'overview' && activeVisibleAccounts.length === 0 && !isBootstrapping && (
            <GuidedVaultSetupCard
              isSimpleFinConnected={Boolean(simpleFinStatus?.connected)}
              hasAccounts={enrichedAccounts.length > 0}
              hasPasskey={false}
              hasCustomProfiles={ownerProfiles.primaryName !== 'Primary' || ownerProfiles.partnerName !== 'Partner'}
              onConnectBank={() => {
                setAccountsModalInitialDrawer('bridge');
                setHasOpenedAccountsModal(true);
                setIsConfigModalOpen(true);
              }}
              onImportCsv={openCsvImport}
              onAddManualAccount={() => {
                setAccountsModalInitialDrawer('manual');
                setHasOpenedAccountsModal(true);
                setIsConfigModalOpen(true);
              }}
              onOpenSecurity={() => {
                setAccountsModalInitialDrawer('security');
                setHasOpenedAccountsModal(true);
                setIsConfigModalOpen(true);
              }}
              onOpenProfiles={() => {
                setAccountsModalInitialDrawer('profiles');
                setHasOpenedAccountsModal(true);
                setIsConfigModalOpen(true);
              }}
            />
          )}

          {/* Thin Dismissible Critical Expiring Card Perks Strip (Overview & Spending only, <= 3d left) */}
          {!isBootstrapping &&
            rewardsBadgeCounts.hasCriticalStrip &&
            (displayTab === 'overview' || displayTab === 'spending') && (
              <div
                role="status"
                data-rewards-critical-strip="true"
                className="mb-3.5 px-3.5 py-2 rounded-[var(--pf-radius-sm)] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-xs flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5"
              >
                <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1 basis-[210px]">
                  <span className="w-2 h-2 mt-1 sm:mt-0 rounded-full bg-[var(--pf-neg)] shrink-0" aria-hidden="true" />
                  <span className="text-[var(--pf-neg-ink)] font-semibold min-w-0 break-words leading-snug">
                    {rewardsBadgeCounts.criticalCount} card {rewardsBadgeCounts.criticalCount === 1 ? 'perk' : 'perks'} expiring soon
                    {rewardsSummary.totalCriticalValue > 0 ? ` ($${Math.round(rewardsSummary.totalCriticalValue).toLocaleString()})` : ''}
                  </span>
                  <span className="hidden sm:inline text-[var(--pf-ink-sec)] truncate min-w-0">
                    {rewardsEvaluatedPerks
                      .filter((e) => e.urgency === 'critical')
                      .slice(0, 2)
                      .map((e) => `${e.card.nickname}${e.card.last4 ? ` •${e.card.last4}` : ''}: ${e.perk.title}`)
                      .join(' · ')}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  <button
                    type="button"
                    onClick={
                      displayTab === 'spending'
                        ? () => {
                            const el = document.querySelector('[data-card-id="spend_rewards_perks"]');
                            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            else handleOpenRewardsDirectory('perks');
                          }
                        : handleJumpToSpendingPerks
                    }
                    className="pf-pressable min-h-[32px] sm:min-h-0 px-1 text-[var(--pf-accent-ink)] font-semibold hover:underline cursor-pointer whitespace-nowrap inline-flex items-center"
                  >
                    Review Perks →
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissCriticalBanner}
                    aria-label="Dismiss expiring perks reminder for today"
                    className="min-w-[32px] min-h-[32px] sm:min-w-0 sm:min-h-0 p-1 rounded-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface)]/40 inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

          {/* Lazy-Mounted Keep-Alive LRU Tab Host (gated on first-visit bootstrap for CLS = 0.000) */}
          <div className="relative">
            {isBootstrapping ? (
              <div
                aria-busy="true"
                aria-label="Loading workspace layout"
                className="min-h-[60vh] grid grid-cols-12 gap-[11px] sm:gap-4"
              >
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="col-span-12 md:col-span-4 h-[108px] rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-3.5 flex flex-col justify-between"
                  >
                    <div className="skeleton-shimmer h-3 w-24 rounded-[4px]" />
                    <div className="skeleton-shimmer h-7 w-36 rounded-[5px]" />
                    <div className="skeleton-shimmer h-2.5 w-2/3 rounded-[4px]" />
                  </div>
                ))}
                <div className="col-span-12 h-[356px] rounded-[var(--pf-radius-card)] border border-[var(--pf-border)] bg-[var(--pf-surface)] p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-3">
                    <div className="skeleton-shimmer h-3.5 w-36 rounded-[4px]" />
                    <div className="skeleton-shimmer h-6 w-28 rounded-[6px]" />
                  </div>
                  <div className="skeleton-shimmer flex-1 mt-4 rounded-[8px]" />
                </div>
              </div>
            ) : (
              stableMountedTabs.map((tabId) => {
                const isActive = activeTab === tabId;
                return (
                  <KeepAliveTabPanel
                    key={tabId}
                    tabId={tabId}
                    isActive={isActive}
                    activationWave={tabActivationWaves[tabId] ?? (isActive ? 1 : 0)}
                    isMobile={isMobile}
                    colorMode={colorMode}
                    layoutConfig={layoutConfig}
                    onChangeLayout={handleUpdateLayoutConfig}
                    cardProps={cardRenderProps}
                    isEditMode={isEditLayoutMode && isActive}
                    setIsEditMode={setIsEditLayoutMode}
                    rentalToolbarProps={tabId === 'rentals' ? rentalToolbarProps : undefined}
                    goalsToolbarProps={tabId === 'goals' ? goalsToolbarProps : undefined}
                  />
                );
              })
            )}
          </div>
        </main>
      </div>

      {/* Unified Accounts Modal (Connected Accounts, Ownership, Person Colors, Names, Visibility, Tab Categories & Bank Sync) */}
      {hasOpenedAccountsModal && (
        <Suspense fallback={null}>
          <AccountsModal
            isOpen={isConfigModalOpen}
            initialDrawer={accountsModalInitialDrawer}
            onDataUpdated={() => {
              void fetchAccounts();
              void fetchTransactions();
            }}
            onClose={() => {
              setIsConfigModalOpen(false);
              setAccountsModalInitialDrawer(null);
            }}
            accounts={enrichedAccounts}
            classifications={classifications}
            visibility={visibility}
            ownership={ownership}
            ownershipColors={ownershipColors}
            ownerProfiles={ownerProfiles}
            colorMode={colorMode}
            onUpdateClassification={handleUpdateClassification}
            onUpdateVisibility={handleUpdateVisibility}
            onUpdateOwnership={handleUpdateOwnership}
            onUpdateOwnershipColor={handleUpdateOwnershipColor}
            onUpdateOwnerProfiles={handleUpdateOwnerProfiles}
            onResetOwnershipColors={handleResetOwnershipColors}
            onResetClassifications={handleResetClassifications}
            onUpdateAccountName={handleUpdateAccountName}
            isSimpleFinConnected={Boolean(simpleFinStatus?.connected)}
            syncInfo={getSyncTimestampInfo(simpleFinStatus?.lastSyncedAt)}
            isSyncing={isSyncing}
            onSync={handleSync}
            isBackfillingHistory={Boolean(simpleFinStatus?.backfillInProgress)}
            syncFeedback={syncFeedback}
            tokenInput={tokenInput}
            onTokenInputChange={setTokenInput}
            onSaveSimpleFin={handleSaveSimpleFin}
            isSubmittingToken={isSubmittingToken}
            configError={configError}
            configSuccess={configSuccess}
          />
        </Suspense>
      )}

      {/* Global Cmd/Ctrl+K Command Palette (lazy-loaded on first open) */}
      {hasOpenedCommandPalette && (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            tabs={visibleTabs.map((t) => ({
              id: t.id,
              label: t.label,
              balance: sidebarTabBalances[t.id],
            }))}
            accounts={activeVisibleAccounts}
            transactions={visibleEffectiveTransactions}
            colorMode={colorMode}
            isEditMode={isEditLayoutMode}
            isSyncing={isSyncing}
            onSelectTab={handleSelectTab}
            onInspectAccount={(acc) => setInspectedAccount(acc ?? null)}
            onSyncNow={() => { void handleSync(); }}
            onToggleTheme={toggleColorMode}
            onToggleEditMode={handleToggleEditModeCallback}
            onOpenSmartRules={handleOpenSmartRulesModal}
            onOpenAccountsModal={handleOpenSimpleFinModal}
            onOpenCsvImport={openCsvImport}
            onOpenBackupSecurity={openBackupSecurity}
            onOpenRewardsPerks={() => handleOpenRewardsDirectory('perks')}
            onOpenAddRewardCard={handleOpenAddRewardCard}
            onOpenLogRedemption={() => handleOpenRedemptionModal()}
            onExportRewardsIcs={handleExportRewardsIcs}
          />
        </Suspense>
      )}

      {/* CSV / OFX / QFX Transaction Import Modal (lazy-loaded on first open) */}
      {hasOpenedCsvImport && (
        <Suspense fallback={null}>
          <CsvImportModal
            isOpen={isCsvImportOpen}
            onClose={() => setIsCsvImportOpen(false)}
            accounts={enrichedAccounts}
            onImported={() => {
              void fetchTransactions();
              void fetchAccounts();
            }}
            onOpenAddAccount={() => {
              setAccountsModalInitialDrawer('manual');
              setHasOpenedAccountsModal(true);
              setIsConfigModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Encrypted Backups, Audit Log & CPA Tax Packet Modal (lazy-loaded on first open) */}
      {hasOpenedBackupSecurity && (
        <Suspense fallback={null}>
          <BackupSecurityModal
            isOpen={isBackupSecurityOpen}
            onClose={() => setIsBackupSecurityOpen(false)}
          />
        </Suspense>
      )}

      {/* Goals & Financial Planning Editor Modals (deferred until first open) */}
      {hasOpenedGoalModal && (
        <Suspense fallback={null}>
          <GoalEditorModal
            isOpen={isGoalModalOpen}
            initialGoal={editingGoal}
            initialTemplate={goalModalTemplate}
            defaultPriority={goalsPlan.goals.length + 1}
            effectiveMonthlyExpenses={goalsSimulation.effectiveMonthlyExpenses}
            availableInvestmentAccounts={liveGoalsBaseline.liveFundingAccounts}
            existingGoals={goalsPlan.goals}
            existingGoalResults={goalsSimulation.goalResults}
            defaultCashYieldPct={goalsPlan.assumptions.cashYieldPct}
            defaultTaxableReturnPct={goalsPlan.assumptions.taxableReturnPct}
            defaultRetirementReturnPct={goalsPlan.assumptions.retirementReturnPct}
            defaultTaxRatePct={goalsPlan.assumptions.taxableLiquidationTaxPct}
            onSave={handleSaveGoal}
            onDelete={handleDeleteGoal}
            onClose={() => setIsGoalModalOpen(false)}
          />
        </Suspense>
      )}

      {hasOpenedAssumptionsModal && (
        <Suspense fallback={null}>
          <PlanningAssumptionsModal
            isOpen={isAssumptionsModalOpen}
            initialTab={assumptionsModalTab}
            plan={goalsPlan}
            baseline={liveGoalsBaseline}
            onSave={(updatedPlan) => {
              setGoalsPlan(saveGoalsPlan(updatedPlan));
              pushToast('Saved planning assumptions', 'success');
            }}
            onClose={() => setIsAssumptionsModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Smart Categorization & Learning Engine Modal (deferred until first open, then kept mounted for exit animation) */}
      {hasOpenedSmartRulesModal && (
        <Suspense fallback={null}>
          <SmartCategorizationRulesModal
            isOpen={isSmartRulesModalOpen}
            onClose={() => setIsSmartRulesModalOpen(false)}
            onRulesUpdated={fetchTransactions}
          />
        </Suspense>
      )}

      {/* Credit Card Rewards & Perks Modals (deferred until first open) */}
      {hasOpenedRewardsDir && (
        <Suspense fallback={null}>
          <AllPerksDirectoryModal
            isOpen={isRewardsDirOpen}
            initialTab={rewardsDirTab}
            onClose={() => setIsRewardsDirOpen(false)}
            state={cardRewards}
            evaluatedPerks={rewardsEvaluatedPerks}
            matchSuggestions={rewardsMatchSuggestions}
            summary={rewardsSummary}
            detectedAccounts={detectedCreditAccounts}
            todayLocal={rewardsTodayKey}
            onQuickMarkUsed={handleQuickMarkUsed}
            onConfirmTxMatch={handleConfirmTxMatch}
            onConfirmAllHighMatches={handleConfirmAllHighMatches}
            onDismissTxMatch={handleDismissTxMatch}
            onSnoozePerk={handleSnoozePerk}
            onClearSnooze={handleClearSnooze}
            onOpenLogUsage={(item) => setLogUsageTargetPerkId(item.perk.id)}
            onOpenAddCard={handleOpenAddRewardCard}
            onOpenEditCard={handleOpenEditRewardCard}
            onDuplicateCard={handleDuplicateRewardCard}
            onDeleteCard={handleDeleteRewardCard}
            onToggleCardActive={handleToggleCardActive}
            onOpenAddPerk={handleOpenAddPerkModal}
            onOpenEditPerk={handleOpenEditPerkModal}
            onDeletePerk={handleDeletePerk}
            onTogglePerkEnabled={handleTogglePerkEnabled}
            onOpenRedemptionModal={handleOpenRedemptionModal}
            onDeleteRedemption={handleDeleteRedemption}
            onSavePool={handleSavePool}
            onDeletePool={handleDeletePool}
            onSaveReminderPrefs={handleSaveReminderPrefs}
            onAutoImportDetected={handleAutoImportDetectedCards}
            onLoadSampleCards={handleLoadSampleCards}
            onExportIcs={handleExportRewardsIcs}
          />
        </Suspense>
      )}

      {hasOpenedRewardCardModal && (
        <Suspense fallback={null}>
          <CardEditorModal
            isOpen={isRewardCardModalOpen}
            editingCard={editingRewardCard}
            syncedCreditAccounts={syncedCreditAccounts}
            existingPools={cardRewards.pointsPools}
            ownershipMap={ownership}
            onSaveCard={handleSaveRewardCard}
            onDeleteCard={handleDeleteRewardCard}
            onClose={() => setIsRewardCardModalOpen(false)}
          />
        </Suspense>
      )}

      {hasOpenedPerkModal && (
        <Suspense fallback={null}>
          <PerkEditorModal
            isOpen={isPerkModalOpen}
            editingPerk={editingPerk}
            defaultCardId={perkModalDefaultCardId}
            defaultKind={perkModalDefaultKind}
            cards={cardRewards.cards}
            onSavePerk={handleSavePerk}
            onDeletePerk={handleDeletePerk}
            onClose={() => setIsPerkModalOpen(false)}
          />
        </Suspense>
      )}

      {logUsageTarget && (
        <Suspense fallback={null}>
          <LogPerkUsageModal
            item={logUsageTarget}
            allUsages={cardRewards.usages}
            onLogUsage={handleLogPerkUsage}
            onDeleteUsage={handleDeletePerkUsage}
            onClose={() => setLogUsageTargetPerkId(null)}
          />
        </Suspense>
      )}

      {hasOpenedRedemptionModal && (
        <Suspense fallback={null}>
          <RedemptionLogModal
            isOpen={isRedemptionModalOpen}
            defaultPoolId={redemptionDefaultPoolId}
            pools={cardRewards.pointsPools}
            onSaveRedemption={handleSaveRedemption}
            onClose={() => setIsRedemptionModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Non-intrusive GitHub Update Pill (only visible when an update is ready or rebuilding) */}
      <AnimatePresence>
        {(systemUpdateState?.updateAvailable || isWaitingUpdateReconnect) && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
            exit={{ opacity: 0, y: 8, scale: 0.96, transition: EXIT_FAST }}
            className={clsx(
              'fixed right-3 sm:right-5 z-[75] flex items-center gap-2 px-3 py-2 rounded-[var(--pf-radius-sm)] border shadow-xl backdrop-blur-md text-xs',
              isMobile ? 'bottom-[calc(76px+env(safe-area-inset-bottom,0px))]' : 'bottom-4',
              'bg-[var(--pf-surface)]/95 border-[var(--pf-border-strong)] text-[var(--pf-ink)]'
            )}
            role="status"
            aria-live="polite"
          >
            {isWaitingUpdateReconnect || systemUpdateState?.status === 'updating' || systemUpdateState?.status === 'restarting' ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-[var(--pf-accent-ink)] animate-spin shrink-0" />
                <span className="font-medium">
                  {systemUpdateState?.status === 'restarting'
                    ? 'Restarting & reloading…'
                    : `Installing update${systemUpdateState?.remoteCommit ? ` (${systemUpdateState.remoteCommit})` : ''}…`}
                </span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-[var(--pf-pos)] animate-pulse shrink-0" />
                <span className="font-medium truncate max-w-[170px] sm:max-w-[240px]">
                  Update ready{systemUpdateState?.remoteCommit ? ` (${systemUpdateState.remoteCommit})` : ''}
                </span>
                <button
                  type="button"
                  disabled={isApplyingUpdate}
                  onClick={handleApplyUpdate}
                  className="pf-pressable px-2.5 py-1 rounded-[6px] bg-[var(--pf-pos)] text-[var(--pf-on-pos)] font-semibold text-[11px] inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Download className="w-3 h-3" />
                  <span>Update</span>
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <OfflineIndicator />

      {isMobile && (
        <MobileBottomNav
          activeTab={displayTab}
          visibleTabs={visibleTabs}
          tabBalances={sidebarTabBalances}
          tabAlertCounts={sidebarTabAlertCounts}
          tabAlertCritical={sidebarTabAlertCritical}
          colorMode={colorMode}
          onSelectTab={handleSelectTab}
        />
      )}

      <AccountDetailDrawer
        account={inspectedAccount}
        transactions={effectiveTransactions}
        classifications={classifications}
        colorMode={colorMode}
        onClose={handleCloseAccountDrawer}
        onNavigateTab={handleSelectTab}
      />

      <ToastBanner
        toasts={toasts}
        colorMode={colorMode}
        isEditMode={isEditLayoutMode}
        onDismiss={dismissToast}
        onPauseToast={pauseToast}
        onResumeToast={resumeToast}
      />
    </div>
    </MotionConfig>
  );
}
