import React, { useState, useEffect, useCallback, useMemo, useRef, useTransition, startTransition, Suspense, lazy } from 'react';
import { motion, AnimatePresence, MotionConfig, LayoutGroup } from 'framer-motion';
import { RefreshCw, AlertTriangle, Wallet, CheckCircle2, ExternalLink, X, ShieldCheck, Layers, Sliders, Settings, Sparkles, Sun, Moon } from 'lucide-react';
import clsx from 'clsx';
import { format, formatDistanceToNow } from 'date-fns';
import { SPRING_PILL, SPRING_MODAL, BACKDROP_ENTER, EXIT_FAST, TabActivationContext } from './lib/motionConfig';
import { LayoutConfig, loadLayoutConfig, saveLayoutConfig, flushPendingLayoutSave, parseLayoutConfigObject, hasPersistedLayoutConfig, DisplayDensity, normalizeDensity, DEFAULT_LAYOUT, getCardDefinitionsWithDynamicAccounts } from './layoutConfig';
import { CardRenderProps } from './components/CardRegistry';
import type { LearnedCategoryRule } from './components/modals/MonthlyExpenseTaggingModal';
import { TabCardRenderer, LayoutConfigUpdater } from './components/TabCardRenderer';
import { RentalPropertyToolbar } from './components/RentalPropertyToolbar';
import { BrandIcon } from './components/BrandIcon';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ToastBanner, ToastItem } from './components/ToastBanner';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AccountDetailDrawer } from './components/AccountDetailDrawer';
import { DesktopSidebar, SidebarTabBalanceMap, renderNavTabIcon } from './components/DesktopSidebar';
import { EditModeDock } from './components/EditModeDock';
import { formatCompactBalance } from './components/CurrencyDisplay';
import { useModalBehavior } from './hooks/useModalBehavior';

const AccountCategorizationModal = lazy(() =>
  import('./components/AccountCategorizationModal').then((m) => ({ default: m.AccountCategorizationModal }))
);
const SmartCategorizationRulesModal = lazy(() =>
  import('./components/SmartCategorizationRulesModal').then((m) => ({ default: m.SmartCategorizationRulesModal }))
);

import {
  AccountCategory,
  AccountOwnership,
  AccountClassificationMap,
  AccountCustomNamesMap,
  AccountVisibilityMap,
  AccountOwnershipMap,
  loadAccountClassifications,
  saveAccountClassifications,
  loadAccountCustomNames,
  saveAccountCustomNames,
  loadAccountVisibility,
  saveAccountVisibility,
  loadAccountOwnership,
  saveAccountOwnership,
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
} from './lib/rentalStorage';
import {
  loadZakatSettings,
  syncZakatSettingsFromServer,
} from './lib/zakatStorage';
import {
  loadFinanceTrackerData,
} from './hooks/useFinanceData';
import {
  calculateCategorySpending,
  detectRecurringObligations,
  isEligibleSpendTransaction,
  invalidateTransactionCategoryCache,
  deduplicateAndSanitizeTransactions,
  filterVisibleSanitizedTransactions,
  buildTransactionsByAccountMap,
  isGenuineMerchantRefund,
  isTrueIncomeTransaction,
  computeNetSpendOutflow,
} from './lib/transactionUtils';

type Transaction = { id: string; date: string; amount: number; description: string; category: string; status: string; accountName: string; accountId?: string; };
type TimeframeOption = 'YTD' | '3M' | '6M' | '1Y';
const VALID_TIMEFRAMES: readonly TimeframeOption[] = ['YTD', '3M', '6M', '1Y'] as const;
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

const DEMO_FALLBACK_ACCOUNTS = [
  { id: 'demo_cash_1', name: 'Chase Checking', balance: 8450, category: 'cash', ownership: 'joint', orgName: 'Chase' },
  { id: 'demo_cash_2', name: 'High Yield Savings', balance: 24200, category: 'cash', ownership: 'joint', orgName: 'Marcus by Goldman' },
  { id: 'demo_inv_1', name: 'Vanguard Index Fund', balance: 68500, category: 'investment_taxable', ownership: 'saahir', orgName: 'Vanguard' },
  { id: 'demo_inv_2', name: 'Fidelity Brokerage', balance: 46350, category: 'investment_taxable', ownership: 'yasmeen', orgName: 'Fidelity' },
  { id: 'demo_ret_1', name: 'Tech 401(k)', balance: 94800, category: 'investment_retirement', ownership: 'saahir', orgName: 'Empower' },
  { id: 'demo_ret_2', name: 'Roth IRA', balance: 38200, category: 'investment_retirement', ownership: 'yasmeen', orgName: 'Vanguard' },
  { id: 'demo_liab_1', name: 'Chase Sapphire Reserve', balance: -2450, category: 'credit_card', ownership: 'joint', orgName: 'Chase' },
  { id: 'demo_liab_2', name: 'Amex Gold Card', balance: -1850, category: 'credit_card', ownership: 'joint', orgName: 'American Express' },
];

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
}

interface KeepAliveTabPanelProps {
  tabId: ValidTabId;
  isActive: boolean;
  activationWave: number;
  isMobile: boolean;
  layoutConfig: LayoutConfig;
  onChangeLayout: (updater: LayoutConfigUpdater, options?: { immediate?: boolean }) => void;
  cardProps: CardRenderProps;
  isEditMode: boolean;
  setIsEditMode: (val: boolean) => void;
  rentalToolbarProps?: KeepAliveRentalToolbarProps;
}

const KeepAliveTabPanel = React.memo<KeepAliveTabPanelProps>(
  function KeepAliveTabPanel({
    tabId,
    isActive,
    activationWave,
    isMobile,
    layoutConfig,
    onChangeLayout,
    cardProps,
    isEditMode,
    setIsEditMode,
    rentalToolbarProps,
  }) {
    const tabActivationValue = useMemo(
      () => ({ wave: activationWave, isActive }),
      [activationWave, isActive]
    );

    const visitTier = activationWave <= 1 ? 'cold' : 'warm';
    const visitWave = activationWave > 0 ? (activationWave % 2 === 1 ? 'a' : 'b') : undefined;

    return (
      <TabActivationContext.Provider value={tabActivationValue}>
        <div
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
          <TabCardRenderer
            activeTab={tabId}
            layoutConfig={layoutConfig}
            onChangeLayout={onChangeLayout}
            cardProps={cardProps}
            isEditMode={isEditMode}
            setIsEditMode={setIsEditMode}
            isMobile={isMobile}
          />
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
      prev.layoutConfig === next.layoutConfig &&
      prev.onChangeLayout === next.onChangeLayout &&
      prev.cardProps === next.cardProps &&
      prev.isEditMode === next.isEditMode &&
      prev.setIsEditMode === next.setIsEditMode &&
      prev.rentalToolbarProps === next.rentalToolbarProps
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
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((timer) => clearTimeout(timer));
      toastTimersRef.current.clear();
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
    toastTimersRef.current.set(id, timer);
  }, []);

  const toggleColorMode = useCallback(() => {
    const next = colorMode === 'dark' ? 'light' : 'dark';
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
    setColorMode(next);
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

  const [showZakatTab, setShowZakatTab] = useState<boolean>(() => {
    if (parseTabFromHash() === 'zakat') return true;
    return localStorage.getItem('finance_show_zakat_tab') === 'true'; // false by default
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
    setLruMountedTabs((prev) => {
      const filtered = prev.filter((t) => t !== activeTab && (showZakatTab || t !== 'zakat'));
      const next = [...filtered, activeTab];
      const capped = next.length > maxMounted ? next.slice(next.length - maxMounted) : next;
      if (capped.length === prev.length && capped.every((t, i) => t === prev[i])) {
        return prev;
      }
      return capped;
    });
  }, [activeTab, isMobile, showZakatTab]);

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
      if (hashTab === 'zakat') setShowZakatTab(true);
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

  // Linked Account Custom Classifications, Visibility & Ownership (Dynamic tab routing)
  const [classifications, setClassifications] = useState<AccountClassificationMap>(() => loadAccountClassifications());
  const [customNames, setCustomNames] = useState<AccountCustomNamesMap>(() => loadAccountCustomNames());
  const [visibility, setVisibility] = useState<AccountVisibilityMap>(() => loadAccountVisibility());
  const [ownership, setOwnership] = useState<AccountOwnershipMap>(() => loadAccountOwnership());
  const [isCategorizationModalOpen, setIsCategorizationModalOpen] = useState(false);
  const [hasOpenedCategorizationModal, setHasOpenedCategorizationModal] = useState(false);
  const [isSmartRulesModalOpen, setIsSmartRulesModalOpen] = useState(false);
  const [hasOpenedSmartRulesModal, setHasOpenedSmartRulesModal] = useState(false);

  useEffect(() => {
    if (isCategorizationModalOpen) setHasOpenedCategorizationModal(true);
  }, [isCategorizationModalOpen]);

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
      await fetch(`/api/accounts/${accountId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
    } catch (e) {
      console.error('Failed to patch account name on server', e);
    }
  };

  const handleToggleZakatTab = useCallback((show: boolean) => {
    setShowZakatTab(show);
    localStorage.setItem('finance_show_zakat_tab', String(show));
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ showZakatTab: show }),
    }).catch(() => {});
    if (!show && displayTabRef.current === 'zakat') {
      handleSelectTab('overview');
    }
  }, [handleSelectTab]);

  const visibleTabs = React.useMemo(() => {
    const tabs: { id: 'overview' | 'networth' | 'cash' | 'investments' | 'retirement' | 'spending' | 'income' | 'rentals' | 'zakat'; label: string }[] = [
      { id: 'overview', label: 'Overview' },
      { id: 'networth', label: 'Net Worth' },
      { id: 'cash', label: 'Cash' },
      { id: 'investments', label: 'Investments' },
      { id: 'retirement', label: 'Retirement' },
      { id: 'spending', label: 'Spending' },
      { id: 'income', label: 'Income' },
      { id: 'rentals', label: 'Rental Property' },
    ];
    if (showZakatTab) {
      tabs.push({ id: 'zakat', label: 'Zakat' });
    }
    return tabs;
  }, [showZakatTab]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, input, select, textarea, [role="slider"], .recharts-responsive-container, canvas, a, [data-no-tab-swipe="true"]'
      )
    ) {
      return;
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
    touchSwipeRef.current.endX = e.targetTouches[0].clientX;
    touchSwipeRef.current.endY = e.targetTouches[0].clientY;
  }, []);

  const handleTouchEnd = useCallback(() => {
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
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountSnapshots, setAccountSnapshots] = useState<{ accountId: string; date: string; balance: number }[]>([]);

  // Real Data vs Demo Data mode toggle state
  const [dataSourceMode, setDataSourceMode] = useState<'real' | 'demo'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('personal_finance_data_source_mode');
      if (saved === 'real' || saved === 'demo') return saved;
    }
    return 'demo'; // Default to demo so starter dashboard is rich, but toggleable to real live data anytime
  });

  const [categoryRulesVersion, setCategoryRulesVersion] = useState(0);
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

  const handleSetDataSourceMode = async (mode: 'real' | 'demo') => {
    setDataSourceMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('personal_finance_data_source_mode', mode);
      localStorage.setItem('personal_finance_data_source_mode_explicit', 'true');
    }
    if (mode === 'demo') {
      if (!transactions.some((t) => t.id.startsWith('seed_'))) {
        try {
          await fetch('/api/transactions/seed-demo', { method: 'POST' });
          await fetchTransactions();
        } catch (err) {
          console.error('Failed to load demo transactions', err);
        }
      }
    }
  };

  const effectiveAccounts = React.useMemo(() => {
    if (dataSourceMode === 'real') {
      return accounts.filter((a) => !a.id.startsWith('demo_'));
    }
    return accounts.length > 0 ? accounts : DEMO_FALLBACK_ACCOUNTS;
  }, [accounts, dataSourceMode]);

  const effectiveTransactions = React.useMemo(() => {
    const raw =
      dataSourceMode === 'real'
        ? transactions.filter((t) => !t.id.startsWith('seed_') && !t.id.startsWith('demo_'))
        : transactions;
    return deduplicateAndSanitizeTransactions(raw, effectiveAccounts, classifications);
  }, [transactions, dataSourceMode, effectiveAccounts, classifications]);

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
  const [netWorthTimeframe, setNetWorthTimeframeState] = useState<TimeframeOption>(() =>
    loadPersistedOption('pf_tf_networth', VALID_TIMEFRAMES, '1Y')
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
  const [investmentsTimeframe, setInvestmentsTimeframeState] = useState<TimeframeOption>(() =>
    loadPersistedOption('pf_tf_investments', VALID_TIMEFRAMES, '1Y')
  );
  const [investmentsViewMode, setInvestmentsViewModeState] = useState<'breakout' | 'total' | 'vanguard' | 'fidelity'>(() =>
    loadPersistedOption('pf_view_investments', VALID_INV_MODES, 'breakout')
  );
  const [retirementTimeframe, setRetirementTimeframeState] = useState<TimeframeOption>(() =>
    loadPersistedOption('pf_tf_retirement', VALID_TIMEFRAMES, '1Y')
  );
  const [retirementViewMode, setRetirementViewModeState] = useState<'breakout' | 'total'>(() =>
    loadPersistedOption('pf_view_retirement', VALID_RET_MODES, 'breakout')
  );

  const setNetWorthTimeframe = useCallback((tf: TimeframeOption) => {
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
  const setInvestmentsTimeframe = useCallback((tf: TimeframeOption) => {
    setInvestmentsTimeframeState(tf);
    try { localStorage.setItem('pf_tf_investments', tf); } catch {}
  }, []);
  const setInvestmentsViewMode = useCallback((mode: 'breakout' | 'total' | 'vanguard' | 'fidelity') => {
    setInvestmentsViewModeState(mode);
    try { localStorage.setItem('pf_view_investments', mode); } catch {}
  }, []);
  const setRetirementTimeframe = useCallback((tf: TimeframeOption) => {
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

  const handleToggleSpendingCategory = useCallback((catName: string) => {
    setSpendingHiddenCategories((prev) => {
      const safePrev = Array.isArray(prev) ? prev : [];
      const next = safePrev.includes(catName) ? safePrev.filter((c) => c !== catName) : [...safePrev, catName];
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem('spending_hidden_categories', JSON.stringify(next));
      }
      fetch('/api/account-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spendingHiddenCategories: next }),
      }).catch(() => {});
      return next;
    });
  }, []);

  // Tab Layout Customization (Show/Hide cards, sizing & reordering)
  const [layoutConfig, setLayoutConfig] = useState<LayoutConfig>(() => loadLayoutConfig());
  // Gate initial card grid only on brand-new visits without persisted layout to guarantee CLS = 0.000
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(() => !hasPersistedLayoutConfig());
  const [isEditLayoutMode, setIsEditLayoutMode] = useState(false);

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

  // Retirement Projection Settings & Filter
  const [retirementPersonFilter, setRetirementPersonFilter] = useState<'joint' | 'saahir' | 'yasmeen'>('joint');
  const [retirementAnnualReturn, setRetirementAnnualReturn] = useState<number>(7); // 7% annualized
  const [retirementTargetYear, setRetirementTargetYear] = useState<number>(2055);

  // Credit Card Carousel Index & Info Dropdown Toggle
  const [creditCardCarouselIndex, setCreditCardCarouselIndex] = useState<number>(0);
  const [isCreditCardDetailsOpen, setIsCreditCardDetailsOpen] = useState<boolean>(false);

  // Rental Property Portfolio State & Handlers
  const [rentalProperties, setRentalProperties] = useState<RentalProperty[]>(() => loadRentalProperties());
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(() => {
    const props = loadRentalProperties();
    return props[0]?.id || '';
  });
  const [rentalExpenses, setRentalExpenses] = useState<MaintenanceExpense[]>(() => loadMaintenanceExpenses());
  const [rentalUpgrades, setRentalUpgrades] = useState<PropertyUpgrade[]>(() => loadPropertyUpgrades());

  const handleAddRentalProperty = useCallback((newProperty: RentalProperty) => {
    setRentalProperties((prev) => {
      const updatedList = [newProperty, ...prev];
      saveRentalProperties(updatedList);
      return updatedList;
    });
    setSelectedPropertyId(newProperty.id);
  }, []);

  const handleUpdateRentalProperty = useCallback((updated: RentalProperty) => {
    setRentalProperties((prev) => {
      const updatedList = prev.map((p) => (p.id === updated.id ? updated : p));
      saveRentalProperties(updatedList);
      return updatedList;
    });
  }, []);

  const handleDeleteRentalProperty = useCallback((id: string) => {
    setRentalProperties((prev) => {
      const updatedList = prev.filter((p) => p.id !== id);
      saveRentalProperties(updatedList);
      setSelectedPropertyId((curId) =>
        curId === id && updatedList.length > 0 ? updatedList[0].id : curId
      );
      return updatedList;
    });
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

  // Filter expenses and upgrades for current property
  const activePropertyExpenses = React.useMemo(() => {
    if (!currentRentalProperty) return rentalExpenses;
    return rentalExpenses.filter((e) => !e.propertyId || e.propertyId === currentRentalProperty.id);
  }, [rentalExpenses, currentRentalProperty]);

  const activePropertyUpgrades = React.useMemo(() => {
    if (!currentRentalProperty) return rentalUpgrades;
    return rentalUpgrades.filter((u) => !u.propertyId || u.propertyId === currentRentalProperty.id);
  }, [rentalUpgrades, currentRentalProperty]);

  // SimpleFIN Bridge status & configuration modal
  const [simpleFinStatus, setSimpleFinStatus] = useState<{
    connected: boolean;
    mode: 'live' | 'demo';
    maskedUrl?: string | null;
    lastSyncedAt?: number | null;
  } | null>(null);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const configModalRef = useModalBehavior(isConfigModalOpen, () => setIsConfigModalOpen(false));
  const [tokenInput, setTokenInput] = useState('');
  const [isSubmittingToken, setIsSubmittingToken] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSuccess, setConfigSuccess] = useState<string | null>(null);

  const txFetchSeqRef = useRef(0);
  const syncTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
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

  const applyAccountSettings = useCallback((data: any): AccountCustomNamesMap => {
    let effectiveCustomNames = loadAccountCustomNames();
    if (!data || typeof data !== 'object') return effectiveCustomNames;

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

    // Sync Classifications
    if (data.classifications && Object.keys(data.classifications).length > 0) {
      setClassifications((prev) => {
        const merged = { ...prev, ...data.classifications };
        saveAccountClassifications(merged, false);
        return merged;
      });
    } else {
      const localClass = loadAccountClassifications();
      if (Object.keys(localClass).length > 0) {
        needsServerPush = true;
        pushPayload.classifications = localClass;
      }
    }

    // Sync Visibility
    if (data.visibility && Object.keys(data.visibility).length > 0) {
      setVisibility((prev) => {
        const merged = { ...prev, ...data.visibility };
        saveAccountVisibility(merged, false);
        return merged;
      });
    } else {
      const localVis = loadAccountVisibility();
      if (Object.keys(localVis).length > 0) {
        needsServerPush = true;
        pushPayload.visibility = localVis;
      }
    }

    // Sync Ownership
    if (data.ownership && Object.keys(data.ownership).length > 0) {
      setOwnership((prev) => {
        const merged = { ...prev, ...data.ownership };
        saveAccountOwnership(merged, false);
        return merged;
      });
    } else {
      const localOwn = loadAccountOwnership();
      if (Object.keys(localOwn).length > 0) {
        needsServerPush = true;
        pushPayload.ownership = localOwn;
      }
    }

    // Sync showZakatTab
    if (typeof data.showZakatTab === 'boolean') {
      setShowZakatTab(data.showZakatTab);
      try { localStorage.setItem('finance_show_zakat_tab', String(data.showZakatTab)); } catch {}
    } else if (localStorage.getItem('finance_show_zakat_tab') !== null) {
      needsServerPush = true;
      pushPayload.showZakatTab = localStorage.getItem('finance_show_zakat_tab') === 'true';
    }

    // Sync Zakat settings
    if (data.zakatSettings && typeof data.zakatSettings === 'object') {
      syncZakatSettingsFromServer(data.zakatSettings);
    } else if (
      localStorage.getItem('personal_finance_zakat_settings_v1') !== null ||
      localStorage.getItem('persoanal_finance_zakat_settings_v1') !== null
    ) {
      needsServerPush = true;
      pushPayload.zakatSettings = loadZakatSettings();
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

    // If server was missing any client slice, push all populated local slices in one request
    if (needsServerPush && Object.keys(pushPayload).length > 0) {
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
    const timeoutId = setTimeout(() => controller.abort(), 1500);

    const bootstrapApp = async () => {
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
            if (
              payload.transactions.some(
                (t: any) =>
                  !String(t.id).startsWith('seed_') &&
                  !String(t.id).startsWith('demo_') &&
                  !String(t.id).startsWith('tx_')
              )
            ) {
              const explicitMode = localStorage.getItem('personal_finance_data_source_mode_explicit');
              if (explicitMode !== 'true') {
                setDataSourceMode('real');
                try { localStorage.setItem('personal_finance_data_source_mode', 'real'); } catch {}
              }
            }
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
            if (payload.simpleFinStatus.connected && typeof window !== 'undefined') {
              const explicitMode = localStorage.getItem('personal_finance_data_source_mode_explicit');
              if (explicitMode !== 'true') {
                setDataSourceMode('real');
                try { localStorage.setItem('personal_finance_data_source_mode', 'real'); } catch {}
              }
            }
          }

          syncLocalRulesInBackground();
        }
      } catch (e: any) {
        if (e?.name !== 'AbortError') {
          console.warn('Bootstrap hydration fallback', e);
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
  }, []);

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

  const fetchAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/accounts', { headers: { 'Accept': 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const savedCustomNames = loadAccountCustomNames();
          const mapped = data.map((acc: any) => ({
            ...acc,
            name: savedCustomNames[acc.id] || acc.name,
          }));
          setAccounts(mapped);
        }
      }
    } catch (e) {
      console.error('Failed to load accounts', e);
    }
  }, []);

  const fetchAccountSnapshots = async () => {
    try {
      const res = await fetch('/api/account-snapshots', { headers: { 'Accept': 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setAccountSnapshots(data);
        }
      }
    } catch (e) {
      console.error('Failed to load account snapshots', e);
    }
  };

  const fetchSimpleFinStatus = async () => {
    try {
      const res = await fetch('/api/simplefin/status', { headers: { 'Accept': 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        setSimpleFinStatus(data);
        if (data.connected && typeof window !== 'undefined') {
          const explicitMode = localStorage.getItem('personal_finance_data_source_mode_explicit');
          if (explicitMode !== 'true') {
            setDataSourceMode('real');
            localStorage.setItem('personal_finance_data_source_mode', 'real');
          }
        }
      }
    } catch (e) {
      console.warn('Failed to load SimpleFIN status', e);
    }
  };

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
      const data = await res.json();
      if (res.ok && data.success) {
        setConfigSuccess(data.message);
        setTokenInput('');
        setDataSourceMode('real');
        if (typeof window !== 'undefined') {
          localStorage.setItem('personal_finance_data_source_mode', 'real');
        }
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

  const fetchTransactions = useCallback(async () => {
    const seq = ++txFetchSeqRef.current;
    try {
      const resPromise = fetch('/api/transactions', { headers: { 'Accept': 'application/json' } });
      syncLocalRulesInBackground();

      const res = await resPromise;
      const contentType = res.headers.get('content-type') || '';
      if (seq !== txFetchSeqRef.current) return;
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (seq !== txFetchSeqRef.current) return;
        if (Array.isArray(data)) {
          setTransactions(data);
          // If real SimpleFIN transactions exist and user didn't explicitly pick demo, ensure real mode
          if (data.some((t: any) => !String(t.id).startsWith('seed_') && !String(t.id).startsWith('demo_') && !String(t.id).startsWith('tx_'))) {
            const explicitMode = localStorage.getItem('personal_finance_data_source_mode_explicit');
            if (explicitMode !== 'true') {
              setDataSourceMode('real');
              localStorage.setItem('personal_finance_data_source_mode', 'real');
            }
          }
        }
      }
    } catch (e) {
      console.warn('Failed to fetch transactions', e);
    }
  }, [syncLocalRulesInBackground]);

  const handleSync = async () => {
    syncTimersRef.current.forEach((t) => clearTimeout(t));
    syncTimersRef.current = [];
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchTransactions();
        await fetchAccounts();
        await fetchAccountSnapshots();
        await fetchSimpleFinStatus();
        setSyncFeedback({
          message: data.mode === 'live' ? 'Synced with SimpleFIN' : 'Synced (Demo Feed)',
          isError: false
        });
      } else {
        setSyncFeedback({
          message: data?.error || 'Sync failed',
          isError: true
        });
      }
    } catch (e) {
      console.warn('Sync connection warning', e);
      setSyncFeedback({
        message: 'Sync connection error',
        isError: true
      });
    } finally {
      syncTimersRef.current.push(setTimeout(() => setIsSyncing(false), 1200));
      syncTimersRef.current.push(setTimeout(() => setSyncFeedback(null), 4000));
    }
  };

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
  const isLiveDataMode = dataSourceMode === 'real' || isSimpleFinConnected;

  const cashMonthlyData = React.useMemo(() => {
    const months = getMonthsForTimeframe(cashTimeframe);

    const cashAccs = activeVisibleAccounts.filter(a => getAccountCategory(a, classifications) === 'cash');
    const isCheckingAcc = (a: any) => a.name?.toLowerCase().includes('check') || a.type === 'checking';
    const checkingAccs = cashAccs.filter(isCheckingAcc);
    const savingsAccs = cashAccs.filter(a => !isCheckingAcc(a));

    let currentChecking = checkingAccs.reduce((acc, a) => acc + Math.max(0, Number(a.balance) || 0), 0);
    let currentSavings = savingsAccs.reduce((acc, a) => acc + Math.max(0, Number(a.balance) || 0), 0);

    const hasLiveAccounts = activeVisibleAccounts.length > 0 || isLiveDataMode;
    const currentTotal = hasLiveAccounts ? (currentChecking + currentSavings) : 12400;
    if (!hasLiveAccounts) {
      currentChecking = 8450;
      currentSavings = 3950;
    }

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
  }, [cashTimeframe, activeVisibleAccounts, classifications, isLiveDataMode]);

  const spendingBarData = React.useMemo(() => {
    const months = getMonthsForTimeframe(spendingTimeframe);
    const expenses = effectiveTransactions.filter(t =>
      isEligibleSpendTransaction(t, activeVisibleAccounts, classifications, {}, effectiveTransactions)
    );

    const monthlyTotals: Record<string, number> = {};
    expenses.forEach(tx => {
      if (!tx.date) return;
      const txDate = new Date(tx.date.includes('T') ? tx.date : `${tx.date}T12:00:00`);
      if (isNaN(txDate.getTime())) return;
      const amt = Number(tx.amount);
      if (isNaN(amt)) return;
      const key = `${format(txDate, 'MMM')}-${txDate.getFullYear()}`;

      if (amt < 0) {
        monthlyTotals[key] = (monthlyTotals[key] || 0) + Math.abs(amt);
      } else if (isGenuineMerchantRefund(tx, activeVisibleAccounts, classifications)) {
        monthlyTotals[key] = (monthlyTotals[key] || 0) - amt;
      }
    });

    const baselineSpending = [3420, 3680, 3510, 3890, 3620, 3750, 3580, 3820, 3690, 3540, 3710, 3650];
    const baselinePriorYear = [3140, 3350, 3280, 3510, 3320, 3420, 3270, 3490, 3360, 3240, 3390, 3320];

    return months.map((m) => {
      const key = `${m.month}-${m.year}`;
      const priorKey = `${m.month}-${m.year - 1}`;
      let amount = Math.max(0, monthlyTotals[key] || 0);
      if (amount === 0 && !isLiveDataMode) {
        const baseIndex = m.fullDate.getMonth() % baselineSpending.length;
        amount = baselineSpending[baseIndex];
      }

      const priorYearAmount = !isLiveDataMode
        ? baselinePriorYear[m.fullDate.getMonth() % baselinePriorYear.length]
        : Math.max(0, monthlyTotals[priorKey] || 0);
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
      };
    });
  }, [effectiveTransactions, spendingTimeframe, activeVisibleAccounts, classifications, isLiveDataMode]);

  const avgMonthlySpend = React.useMemo(() => {
    if (!spendingBarData.length) return 0;
    const total = spendingBarData.reduce((acc, d) => acc + d.amount, 0);
    return total / spendingBarData.length;
  }, [spendingBarData]);

  const avgPriorYearSpend = React.useMemo(() => {
    if (!spendingBarData.length) return 0;
    const total = spendingBarData.reduce((acc, d) => acc + d.priorYearAmount, 0);
    return total / spendingBarData.length;
  }, [spendingBarData]);

  const totalYoYDiff = React.useMemo(() => {
    const diff = avgMonthlySpend - avgPriorYearSpend;
    const pct = avgPriorYearSpend > 0 ? (diff / avgPriorYearSpend) * 100 : 0;
    return {
      diff: Number(diff.toFixed(2)),
      pct: Number(pct.toFixed(1)),
      isHigher: diff > 0,
    };
  }, [avgMonthlySpend, avgPriorYearSpend]);

  // Non-retirement vs. Retirement Accounts Data Structure (Saahir & Yasmeen) - Demo fallback
  const retirementAccounts = React.useMemo(() => [
    {
      id: 'ret-1',
      name: 'Fidelity 401(k)',
      institution: 'Fidelity Investments',
      type: 'Traditional 401(k)',
      owner: 'saahir' as const,
      ownerLabel: 'Saahir',
      balance: 45000,
      monthlyContribution: 950, // ~$11,400/yr
      employerMatchMonthly: 450,
      color: '#10B981'
    },
    {
      id: 'ret-2',
      name: 'Vanguard Roth IRA',
      institution: 'Vanguard',
      type: 'Roth IRA',
      owner: 'saahir' as const,
      ownerLabel: 'Saahir',
      balance: 14500,
      monthlyContribution: 583, // Max $7,000/yr
      employerMatchMonthly: 0,
      color: '#34D399'
    },
    {
      id: 'ret-3',
      name: 'Empower 403(b)',
      institution: 'Empower Retirement',
      type: '403(b) Retirement',
      owner: 'yasmeen' as const,
      ownerLabel: 'Yasmeen',
      balance: 38200,
      monthlyContribution: 850,
      employerMatchMonthly: 400,
      color: '#A855F7'
    },
    {
      id: 'ret-4',
      name: 'Charles Schwab Roth IRA',
      institution: 'Charles Schwab',
      type: 'Roth IRA',
      owner: 'yasmeen' as const,
      ownerLabel: 'Yasmeen',
      balance: 12100,
      monthlyContribution: 583, // Max $7,000/yr
      employerMatchMonthly: 0,
      color: '#C084FC'
    },
  ], []);

  // Full Household Retirement Accounts (Saahir, Yasmeen, Joint) - other cards remain as is
  const activeRetirementAccounts = React.useMemo(() => {
    const liveRetirementAccs = activeVisibleAccounts.filter(a =>
      getAccountCategory(a, classifications) === 'investment_retirement'
    );
    if (liveRetirementAccs.length > 0) {
      return liveRetirementAccs.map((a) => {
        const own = getAccountOwnership(a, ownership);
        const ownLabel = own === 'saahir' ? 'Saahir' : own === 'yasmeen' ? 'Yasmeen' : 'Joint';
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
          color: own === 'saahir' ? '#10B981' : own === 'yasmeen' ? '#A855F7' : '#6366F1'
        };
      });
    }
    // If the user is in Real Data mode or has connected SimpleFIN, do not show fake demo accounts
    if (isLiveDataMode) {
      return [];
    }
    return retirementAccounts;
  }, [activeVisibleAccounts, retirementAccounts, isLiveDataMode, classifications, ownership]);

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
    const hasLiveInvestments = liveInvestAccs.length > 0;

    const currentSaahir = hasLiveInvestments
      ? liveInvestAccs.filter(a => getAccountOwnership(a, ownership) === 'saahir').reduce((sum, a) => sum + Math.max(0, a.balance), 0)
      : (isLiveDataMode ? 0 : 68500);

    const currentYasmeen = hasLiveInvestments
      ? liveInvestAccs.filter(a => getAccountOwnership(a, ownership) === 'yasmeen').reduce((sum, a) => sum + Math.max(0, a.balance), 0)
      : (isLiveDataMode ? 0 : 46350);

    const currentJoint = hasLiveInvestments
      ? liveInvestAccs.filter(a => getAccountOwnership(a, ownership) === 'joint').reduce((sum, a) => sum + Math.max(0, a.balance), 0)
      : 0;

    return months.map((m, idx) => {
      const distance = months.length - 1 - idx;
      const factor = distance === 0 ? 1 : 1 / Math.pow(1.12, distance / 12);
      const saahir = currentSaahir > 0 ? currentSaahir * factor : 0;
      const yasmeen = currentYasmeen > 0 ? currentYasmeen * factor : 0;
      const joint = currentJoint > 0 ? currentJoint * factor : 0;
      const total = saahir + yasmeen + joint;

      return {
        month: m.month,
        year: m.year,
        saahir,
        yasmeen,
        joint,
        total,
      };
    });
  }, [investmentsTimeframe, activeVisibleAccounts, ownership, classifications, isLiveDataMode]);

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

    let empBase = 0;
    let rothBase = 0;

    if (activeRetirementAccounts.length > 0 || isLiveDataMode) {
      empBase = empPlans.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
      rothBase = rothPlans.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
    } else {
      empBase = 83200; // Demo
      rothBase = 26600; // Demo
    }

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
  }, [retirementTimeframe, activeRetirementAccounts, isLiveDataMode, retirementTotalBalance]);

  // Recurring Expenses Data (Dynamically detected from verified bank ledger transactions)
  const recurringExpensesList = React.useMemo(() => {
    const autoDetected = detectRecurringObligations(effectiveTransactions, visibility);
    if (autoDetected.length > 0) {
      return autoDetected;
    }
    if (isLiveDataMode) {
      return [];
    }
    // Fallback sample data if no live transactions exist yet
    return [
      { id: 'rec-1', name: 'Apartment Rent / Lease', category: 'Housing', amount: 1800.00, frequency: 'Monthly', dueDay: '1st', paidFrom: 'Checking Account', logoBg: 'bg-emerald-500/10 text-emerald-400', isUpcoming: true },
      { id: 'rec-2', name: 'Comcast Fiber Internet', category: 'Utilities', amount: 80.00, frequency: 'Monthly', dueDay: '12th', paidFrom: 'Checking Account', logoBg: 'bg-cyan-500/10 text-cyan-400', isUpcoming: false },
      { id: 'rec-3', name: 'Electric & Gas (PG&E)', category: 'Utilities', amount: 145.00, frequency: 'Monthly', dueDay: '18th', paidFrom: 'Checking Account', logoBg: 'bg-amber-500/10 text-amber-400', isUpcoming: true },
      { id: 'rec-4', name: 'Netflix Premium', category: 'Entertainment', amount: 22.99, frequency: 'Monthly', dueDay: '20th', paidFrom: 'Credit Card', logoBg: 'bg-rose-500/10 text-rose-400', isUpcoming: true },
      { id: 'rec-5', name: 'Spotify Family', category: 'Entertainment', amount: 16.99, frequency: 'Monthly', dueDay: '25th', paidFrom: 'Credit Card', logoBg: 'bg-emerald-500/10 text-emerald-400', isUpcoming: false },
      { id: 'rec-6', name: 'Auto & Renters Insurance', category: 'Insurance', amount: 185.50, frequency: 'Monthly', dueDay: '28th', paidFrom: 'Checking Account', logoBg: 'bg-blue-500/10 text-blue-400', isUpcoming: false },
    ];
  }, [effectiveTransactions, visibility, isLiveDataMode, categoryRulesVersion]);

  const totalMonthlyRecurring = React.useMemo(() => {
    return recurringExpensesList.reduce((acc, item) => acc + item.amount, 0);
  }, [recurringExpensesList]);

  // Credit Cards Portfolio (Me & Wife)
  const creditCardsList = React.useMemo(() => [
    {
      id: 'cc-1',
      name: 'Chase Sapphire Preferred',
      owner: 'me' as const,
      ownerLabel: 'Me',
      last4: '4821',
      network: 'Visa Signature',
      balance: 1420.50,
      limit: 15000,
      apr: '21.49%',
      dueDate: 'Oct 14',
      closingDate: 'Sep 22',
      cashback: '3x Dining, 2x Travel',
      gradient: 'from-blue-900 via-indigo-950 to-zinc-950',
      accentColor: '#3B82F6'
    },
    {
      id: 'cc-2',
      name: 'Amex Gold',
      owner: 'wife' as const,
      ownerLabel: 'Yasmeen',
      last4: '1005',
      network: 'American Express',
      balance: 1150.00,
      limit: 15000,
      apr: '19.99%',
      dueDate: 'Oct 18',
      closingDate: 'Sep 26',
      cashback: '4x Dining, 4x Supermarkets',
      gradient: 'from-amber-950 via-yellow-950 to-zinc-950',
      accentColor: '#F59E0B'
    },
    {
      id: 'cc-3',
      name: 'Chase Freedom Unlimited (Joint)',
      owner: 'joint' as const,
      ownerLabel: 'Joint',
      last4: '6338',
      network: 'Visa Platinum',
      balance: 620.00,
      limit: 10000,
      apr: '20.24%',
      dueDate: 'Oct 25',
      closingDate: 'Oct 02',
      cashback: '1.5% Everything',
      gradient: 'from-emerald-950 via-teal-950 to-zinc-950',
      accentColor: '#10B981'
    },
    {
      id: 'cc-4',
      name: 'Apple Card (Goldman Sachs)',
      owner: 'me' as const,
      ownerLabel: 'Me',
      last4: '2049',
      network: 'Mastercard',
      balance: 310.00,
      limit: 9000,
      apr: '18.49%',
      dueDate: 'Oct 31',
      closingDate: 'Oct 31',
      cashback: '2% Apple Pay, 3% Apple',
      gradient: 'from-zinc-800 via-neutral-900 to-black',
      accentColor: '#A1A1AA'
    },
  ], []);

  // Credit card accounts formatted for CardRegistry
  const activeCreditCardsList = React.useMemo(() => {
    const liveCreditAccs = activeVisibleAccounts.filter(a =>
      getAccountCategory(a, classifications) === 'credit_card'
    );
    if (liveCreditAccs.length > 0) {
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
    }
    // If user is in Real Data mode or has synced bank accounts, do not show mock credit cards if they have none
    if (isLiveDataMode) {
      return [];
    }
    return creditCardsList;
  }, [activeVisibleAccounts, isLiveDataMode, classifications, creditCardsList]);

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

  const cardRenderProps: CardRenderProps = useMemo(
    () => ({
      THEME,
      accounts: activeVisibleAccounts,
      allAccounts: enrichedAccounts,
      accountSnapshots,
      dataSourceMode,
      visibility,
      ownership,
      customTitles: EMPTY_STR_RECORD,
      customIcons: EMPTY_STR_RECORD,
      transactions: visibleEffectiveTransactions,
      transactionsByAccount,
      learnedRules,
      netWorthData,
      netWorthTimeframe,
      setNetWorthTimeframe,
      cashTimeframe,
      setCashTimeframe,
      cashMonthlyData,
      isCashExpanded,
      setIsCashExpanded,
      assetsLiabilitiesMonthlyData,
      totalSpending,
      currentMonthName,
      spendingData,
      spendingHiddenCategories,
      onToggleSpendingCategory: handleToggleSpendingCategory,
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
      retirementAccountsList: retirementAccounts,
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
      spendingTimeframe,
      setSpendingTimeframe,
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
      isSimpleFinConnected: isLiveDataMode,
      classifications,
      fetchTransactions,
      fetchAccounts,
      computedRollups,
    }),
    [
      THEME,
      activeVisibleAccounts,
      enrichedAccounts,
      accountSnapshots,
      dataSourceMode,
      visibility,
      ownership,
      visibleEffectiveTransactions,
      transactionsByAccount,
      learnedRules,
      netWorthData,
      netWorthTimeframe,
      cashTimeframe,
      cashMonthlyData,
      isCashExpanded,
      assetsLiabilitiesMonthlyData,
      totalSpending,
      currentMonthName,
      spendingData,
      spendingHiddenCategories,
      handleToggleSpendingCategory,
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
      retirementAccounts,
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
      spendingTimeframe,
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
      isLiveDataMode,
      classifications,
      fetchTransactions,
      fetchAccounts,
      computedRollups,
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
    }),
    [
      rentalProperties,
      currentRentalProperty?.id,
      handleAddRentalProperty,
      handleUpdateRentalProperty,
      handleDeleteRentalProperty,
    ]
  );

  const currentTabDensity = normalizeDensity(layoutConfig[activeTab]?.layoutDensity);
  const handleCycleDensity = useCallback(() => {
    if (isTabPending) return;
    const cycle: DisplayDensity[] = ['compact', 'comfortable', 'spacious'];
    handleUpdateLayoutConfig((prev) => {
      const prevTab = prev[activeTab] || DEFAULT_LAYOUT[activeTab] || DEFAULT_LAYOUT.overview;
      const curDensity = normalizeDensity(prevTab.layoutDensity);
      const nextDensity = cycle[(cycle.indexOf(curDensity) + 1) % cycle.length];
      return {
        ...prev,
        [activeTab]: {
          ...prevTab,
          layoutDensity: nextDensity,
        },
      };
    });
  }, [activeTab, isTabPending, handleUpdateLayoutConfig]);

  const handleApplyDensityAllTabs = useCallback(() => {
    if (isTabPending) return;
    handleUpdateLayoutConfig((prev) => {
      const updated: LayoutConfig = { ...prev };
      const allTabKeys = Array.from(new Set([...Object.keys(DEFAULT_LAYOUT), ...Object.keys(updated)]));
      for (const tabKey of allTabKeys) {
        const baseTab = updated[tabKey] || DEFAULT_LAYOUT[tabKey];
        if (!baseTab) continue;
        updated[tabKey] = {
          ...DEFAULT_LAYOUT[tabKey],
          ...baseTab,
          layoutDensity: currentTabDensity,
        };
      }
      return updated;
    });
    pushToast(`Applied ${currentTabDensity} density to all tabs`, 'info');
  }, [currentTabDensity, isTabPending, handleUpdateLayoutConfig, pushToast]);

  const handleMatchAllIconsToApp = useCallback(() => {
    if (isTabPending) return;
    handleUpdateLayoutConfig((prev) => {
      const prevTab = prev[activeTab] || DEFAULT_LAYOUT[activeTab] || DEFAULT_LAYOUT.overview;
      const hiddenSet = new Set(prevTab.hiddenCards || []);
      const allDefs = getCardDefinitionsWithDynamicAccounts(activeTab, activeVisibleAccounts, classifications);
      const allCardIds = Array.from(new Set([...(prevTab.cardOrder || []), ...allDefs.map((d) => d.id)]));
      const visible = allCardIds.filter((id) => !hiddenSet.has(id));
      const nextIcons = { ...(prevTab.customIcons || {}) };
      for (const cardId of visible) {
        nextIcons[cardId] = 'app_icon';
      }
      return {
        ...prev,
        [activeTab]: {
          ...prevTab,
          customIcons: nextIcons,
        },
      };
    });
    pushToast('Matched card icons to app emblem', 'success');
  }, [activeTab, isTabPending, activeVisibleAccounts, classifications, handleUpdateLayoutConfig, pushToast]);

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
      spending: formatCompactBalance(computedRollups.realSpending),
      income: formatCompactBalance(computedRollups.realInflow, true),
    };
  }, [computedRollups, rentalProperties.length]);

  const activeTabLabel = useMemo(
    () => visibleTabs.find((t) => t.id === displayTab)?.label || 'Overview',
    [visibleTabs, displayTab]
  );

  const headerSyncInfo = useMemo(
    () => getSyncTimestampInfo(simpleFinStatus?.lastSyncedAt),
    [simpleFinStatus?.lastSyncedAt]
  );

  return (
    <MotionConfig reducedMotion="user">
    <div
      className={clsx(
        "min-h-dvh font-sans antialiased transition-colors duration-200 flex flex-col md:flex-row",
        THEME.bg,
        THEME.textPrimary
      )}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Desktop Collapsible Grouped Sidebar (md+) */}
      <DesktopSidebar
        activeTab={displayTab}
        visibleTabs={visibleTabs}
        tabBalances={sidebarTabBalances}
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
        onOpenSimpleFinModal={handleOpenSimpleFinModal}
      />

      {/* Mobile Slim Sticky Top Bar (< md) */}
      <header className="sticky top-0 z-40 md:hidden border-b border-[var(--pf-border)] bg-[var(--pf-sidebar)]/92 backdrop-blur-xl px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 flex items-center justify-center shrink-0">
              <BrandIcon className="w-full h-full" />
            </div>
            <span className="font-semibold text-sm tracking-[-0.015em] text-[var(--pf-ink)] truncate">
              Personal Finance
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleColorMode}
              className="pf-pressable min-h-[44px] min-w-[44px] p-2 rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] transition-colors cursor-pointer flex items-center justify-center"
              title={colorMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label={colorMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {colorMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleOpenSimpleFinModal}
              className="pf-pressable min-h-[44px] min-w-[44px] p-2 rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] transition-colors cursor-pointer flex items-center justify-center relative"
              title={simpleFinStatus?.connected ? "Configure SimpleFIN Bank Connection (Connected)" : "Configure SimpleFIN Bank Connection"}
              aria-label={simpleFinStatus?.connected ? "Configure SimpleFIN Bank Connection (Connected)" : "Configure SimpleFIN Bank Connection"}
            >
              <ShieldCheck className="w-4 h-4" />
              <span
                className={clsx(
                  "absolute top-2 right-2 w-1.5 h-1.5 rounded-full",
                  simpleFinStatus?.connected ? "bg-[var(--pf-pos)]" : "bg-[var(--pf-ochre)]"
                )}
              />
            </button>

            <button
              type="button"
              onClick={handleToggleEditModeCallback}
              className={clsx(
                "pf-pressable min-h-[44px] min-w-[44px] p-2 rounded-[6px] border transition-colors cursor-pointer flex items-center justify-center",
                isEditLayoutMode
                  ? "bg-[var(--pf-accent)] border-[var(--pf-accent)] text-white"
                  : "bg-[var(--pf-surface)] border-[var(--pf-border)] text-[var(--pf-ink-sec)]"
              )}
              title={isEditLayoutMode ? "Exit Edit Mode" : "Enter Edit Mode"}
              aria-label={isEditLayoutMode ? "Exit Edit Mode" : "Enter Edit Mode"}
            >
              <Settings className={clsx("w-4 h-4 transition-transform duration-300", isEditLayoutMode && "rotate-90")} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main
          className={clsx(
            "w-full max-w-[1320px] mx-auto px-3 sm:px-5 lg:px-7 py-3 sm:py-6",
            isEditLayoutMode ? "pb-36 md:pb-24" : "pb-24 md:pb-12"
          )}
        >
          {/* Unified Tab Page Header (Desktop & Mobile) */}
          <div className="flex flex-wrap items-end justify-between gap-2 mb-2.5 sm:mb-5">
            <div className="min-w-0">
              <h1
                key={displayTab}
                className="pf-title-expressive text-lg sm:text-[22px] font-semibold tracking-[-0.02em] text-[var(--pf-ink)] leading-tight"
              >
                {activeTabLabel}
              </h1>
              <p className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span
                  className={clsx(
                    "inline-block w-1.5 h-1.5 rounded-full shrink-0",
                    simpleFinStatus?.connected ? "bg-[var(--pf-pos)]" : "bg-[var(--pf-ochre)]"
                  )}
                />
                <span>
                  {simpleFinStatus?.connected
                    ? `Synced ${headerSyncInfo.relative}`
                    : dataSourceMode === 'demo'
                      ? 'Demo workspace'
                      : 'Not connected'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {activeVisibleAccounts.length} {activeVisibleAccounts.length === 1 ? 'account' : 'accounts'}
                </span>
              </p>
            </div>

            {/* Header Quick Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleEditModeCallback}
                aria-label={isEditLayoutMode ? "Exit Edit Mode" : "Customize layout"}
                title={isEditLayoutMode ? "Exit layout customization" : "Customize cards & layout"}
                className={clsx(
                  "pf-pressable px-3 py-2 min-h-[44px] sm:min-h-0 sm:px-2.5 sm:py-1.5 rounded-[6px] border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer",
                  isEditLayoutMode
                    ? "bg-[var(--pf-accent)] border-[var(--pf-accent)] text-white"
                    : "bg-[var(--pf-surface)] border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
                )}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{isEditLayoutMode ? 'Editing' : 'Customize'}</span>
              </button>
            </div>
          </div>

          {/* Mobile Quick-Jump Live Pill Strip (< md) — gated on isMobile to avoid hidden Framer Motion layout work on desktop */}
          {isMobile && (
            <LayoutGroup id="mobile-quick-pills">
              <div
                data-no-tab-swipe="true"
                className="md:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5 mb-0.5 -mx-3 px-3 touch-pan-x"
              >
                {visibleTabs.map((tab) => {
                  const isActive = displayTab === tab.id;
                  const bal = sidebarTabBalances[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleSelectTab(tab.id)}
                      className={clsx(
                        "pf-pressable relative shrink-0 px-3 py-2 min-h-[44px] rounded-[6px] border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer",
                        isActive
                          ? "border-transparent text-[var(--pf-accent-ink)] font-semibold"
                          : "bg-[var(--pf-surface)] border-[var(--pf-border)] text-[var(--pf-ink-sec)]"
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="mobile-quick-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-[6px] bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/45 pointer-events-none"
                        />
                      )}
                      <span className={clsx("relative z-10", isActive ? "text-[var(--pf-accent-ink)]" : "text-[var(--pf-ink-muted)]")}>
                        {renderNavTabIcon(tab.id, "w-3 h-3")}
                      </span>
                      <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
                      {bal && (
                        <span className="relative z-10 tabular-nums opacity-70 text-[10.5px] whitespace-nowrap">
                          {bal}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          )}

          {/* Lazy-Mounted Keep-Alive LRU Tab Host (gated on first-visit bootstrap for CLS = 0.000) */}
          <div className="relative">
            {isBootstrapping ? (
              <div
                aria-busy="true"
                aria-label="Loading workspace layout"
                className="min-h-[60vh] grid grid-cols-12 gap-3.5 sm:gap-4"
              >
                <div className="col-span-6 md:col-span-4 h-[115px] rounded-[10px] border border-[var(--pf-border)] bg-[var(--pf-surface)] animate-pulse" />
                <div className="col-span-6 md:col-span-4 h-[115px] rounded-[10px] border border-[var(--pf-border)] bg-[var(--pf-surface)] animate-pulse" />
                <div className="col-span-6 md:col-span-4 h-[115px] rounded-[10px] border border-[var(--pf-border)] bg-[var(--pf-surface)] animate-pulse" />
                <div className="col-span-12 h-[345px] rounded-[10px] border border-[var(--pf-border)] bg-[var(--pf-surface)] animate-pulse" />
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
                    layoutConfig={layoutConfig}
                    onChangeLayout={handleUpdateLayoutConfig}
                    cardProps={cardRenderProps}
                    isEditMode={isEditLayoutMode && isActive}
                    setIsEditMode={setIsEditLayoutMode}
                    rentalToolbarProps={tabId === 'rentals' ? rentalToolbarProps : undefined}
                  />
                );
              })
            )}
          </div>
        </main>
      </div>

      {/* Single Floating Edit Mode Dock (z-40 — safely below all z-50 modals) */}
      <EditModeDock
        isOpen={isEditLayoutMode}
        activeTabLabel={activeTabLabel}
        currentDensity={currentTabDensity}
        onCycleDensity={handleCycleDensity}
        onApplyDensityAllTabs={handleApplyDensityAllTabs}
        accountsCount={enrichedAccounts.length}
        onOpenAccountsModal={() => {
          setHasOpenedCategorizationModal(true);
          setIsCategorizationModalOpen(true);
        }}
        onOpenSmartRulesModal={() => {
          setHasOpenedSmartRulesModal(true);
          setIsSmartRulesModalOpen(true);
        }}
        showZakatTab={showZakatTab}
        onToggleZakatTab={handleToggleZakatTab}
        onMatchAllIconsToApp={handleMatchAllIconsToApp}
        onDone={() => handleToggleEditLayoutMode(false)}
        sidebarCollapsed={sidebarCollapsed}
      />

      {/* SimpleFIN Bridge Modal (Semantic tokens for both Dark & Light modes) */}
      <AnimatePresence>
        {isConfigModalOpen && (
          <motion.div
            ref={configModalRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: BACKDROP_ENTER }}
            exit={{ opacity: 0, transition: EXIT_FAST }}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            onClick={() => setIsConfigModalOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="SimpleFIN Bank Integration"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING_MODAL }}
              exit={{ opacity: 0, scale: 0.96, y: 6, transition: EXIT_FAST }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[10px] w-full max-w-lg p-5 sm:p-6 shadow-2xl relative text-[var(--pf-ink)] max-h-[88vh] overflow-y-auto card-scroll-container"
            >
              <button
                type="button"
                onClick={() => setIsConfigModalOpen(false)}
                className="absolute top-4 right-4 sm:top-5 sm:right-5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] rounded-[6px] hover:bg-[var(--pf-surface-alt)] flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3 mb-5 pb-3 border-b border-[var(--pf-border)]">
                <div className="w-10 h-10 rounded-[8px] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-[var(--pf-pos-ink)]" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--pf-ink)]">SimpleFIN Bank Integration</h2>
                  <p className="text-xs text-[var(--pf-ink-sec)]">Secure, direct read-only bank feeds and synchronization</p>
                </div>
              </div>

              {/* Data Source Mode Toggle Under Syncing Setting */}
              <div className="bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] rounded-[8px] p-3.5 mb-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[var(--pf-ink)] flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />
                      <span>Data Source Mode</span>
                    </div>
                    <p className="text-[11px] text-[var(--pf-ink-sec)] mt-0.5">
                      Toggle whether the dashboard reflects real live bank feeds or sample demo figures
                    </p>
                  </div>

                  <div className="inline-flex items-center p-0.5 bg-[var(--pf-surface)] border border-[var(--pf-border)] rounded-[6px] self-start sm:self-auto shrink-0">
                    <button
                      type="button"
                      id="modal-toggle-real-data-btn"
                      onClick={() => handleSetDataSourceMode('real')}
                      className={clsx(
                        "px-3 py-1.5 min-h-[40px] sm:min-h-0 rounded-[5px] text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer",
                        dataSourceMode === 'real'
                          ? "bg-[var(--pf-pos)] text-white font-semibold"
                          : "text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
                      )}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Real Data</span>
                    </button>

                    <button
                      type="button"
                      id="modal-toggle-demo-data-btn"
                      onClick={() => handleSetDataSourceMode('demo')}
                      className={clsx(
                        "px-3 py-1.5 min-h-[40px] sm:min-h-0 rounded-[5px] text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer",
                        dataSourceMode === 'demo'
                          ? "bg-[var(--pf-accent)] text-white font-semibold"
                          : "text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]"
                      )}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Demo Data</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--pf-border)] flex items-center justify-between text-[11px]">
                  <span className="text-[var(--pf-ink-sec)] flex items-center gap-1.5">
                    <span>Active mode:</span>
                    <span className={clsx(
                      "font-semibold px-2 py-0.5 rounded-[4px] border text-[10px]",
                      dataSourceMode === 'real'
                        ? "bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)]"
                        : "bg-[var(--pf-accent-bg)] border-[var(--pf-accent)]/30 text-[var(--pf-accent-ink)]"
                    )}>
                      {dataSourceMode === 'real' ? '● Real Live Data' : '★ Demo Sample Data'}
                    </span>
                  </span>
                  <span className="text-[10px] text-[var(--pf-ink-muted)] hidden sm:inline">
                    {dataSourceMode === 'real'
                      ? (simpleFinStatus?.connected ? 'Live synced SimpleFIN transactions & accounts' : 'Showing real empty state (no sample data)')
                      : 'Sample transactions, accounts & payroll models'}
                  </span>
                </div>
              </div>

              {/* Sync & Data Management Action Panel */}
              {(() => {
                const syncInfo = getSyncTimestampInfo(simpleFinStatus?.lastSyncedAt);
                return (
                  <div className="bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] rounded-[8px] p-4 mb-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-[var(--pf-ink)] flex items-center gap-1.5 mb-1">
                          <RefreshCw className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
                          <span>Synchronize Transactions</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[10px] text-[var(--pf-ink-sec)] font-mono">
                          <span>Last Synced: <strong className="text-[var(--pf-ink)] font-medium">{syncInfo.formatted}</strong></span>
                          <span>•</span>
                          <span className="text-[var(--pf-pos-ink)] font-semibold bg-[var(--pf-pos-bg)] px-1.5 py-0.5 rounded-[4px] border border-[var(--pf-pos)]/25">{syncInfo.relative}</span>
                          <span>•</span>
                          <span>Auto-syncs hourly</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          id="modal-sync-btn"
                          onClick={handleSync}
                          disabled={isSyncing}
                          className={clsx(
                            "px-3.5 py-2 rounded-[6px] text-xs font-medium border shrink-0 flex items-center gap-2 transition-colors cursor-pointer",
                            isSyncing
                              ? "border-[var(--pf-pos)]/40 bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] cursor-wait"
                              : "border-[var(--pf-border-strong)] text-[var(--pf-ink)] bg-[var(--pf-surface)] hover:bg-[var(--pf-active-bg)]"
                          )}
                        >
                          <RefreshCw className={clsx("w-3.5 h-3.5", isSyncing && "animate-spin text-[var(--pf-pos-ink)]")} />
                          <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
                        </button>
                      </div>
                    </div>

                    {syncFeedback && (
                      <motion.div
                        initial={{ opacity: 0, y: 2 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={clsx(
                          "text-xs inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border mt-2",
                          syncFeedback.isError
                            ? "border-[var(--pf-neg)]/35 text-[var(--pf-neg-ink)] bg-[var(--pf-neg-bg)]"
                            : "border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)] bg-[var(--pf-pos-bg)]"
                        )}
                      >
                        {!syncFeedback.isError && <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>{syncFeedback.message}</span>
                      </motion.div>
                    )}
                  </div>
                );
              })()}

              {/* Connected Accounts List (if any synced) */}
              {accounts.length > 0 && (
                <div className="bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] rounded-[8px] p-3.5 mb-5 space-y-2">
                  <div className="text-xs font-semibold text-[var(--pf-ink)] flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
                      <span>Live Synced Bank Accounts ({accounts.length})</span>
                    </span>
                    <span className="text-[10px] text-[var(--pf-pos-ink)] font-mono bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 px-2 py-0.5 rounded-[4px]">
                      Active
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 card-scroll-container">
                    {accounts.map(acc => (
                      <div key={acc.id} className="flex items-center justify-between p-2 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border)] text-xs">
                        <div>
                          <span className="font-medium text-[var(--pf-ink)] block">{acc.name}</span>
                          <span className="text-[10px] text-[var(--pf-ink-muted)]">{acc.orgName || 'Bank / Institution'}</span>
                        </div>
                        <div className="text-right">
                          <span className={clsx("font-mono font-semibold tabular-nums", acc.balance >= 0 ? "text-[var(--pf-pos-ink)]" : "text-[var(--pf-neg-ink)]")}>
                            {acc.balance < 0 ? '-' : ''}${Math.abs(acc.balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Step by Step Guide */}
              <div className="bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] rounded-[8px] p-4 mb-5 space-y-2.5 text-xs text-[var(--pf-ink-sec)]">
                <div className="font-medium text-[var(--pf-ink)] flex items-center justify-between">
                  <span>How to connect your bank accounts:</span>
                  <a
                    href="https://beta-bridge.simplefin.org"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--pf-accent-ink)] hover:underline"
                  >
                    <span>SimpleFIN Bridge</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[var(--pf-ink-sec)] pl-1">
                  <li>Log in to your <strong className="text-[var(--pf-ink)]">SimpleFIN Bridge</strong> account.</li>
                  <li>Link your bank, credit, or investment accounts.</li>
                  <li>Generate a <strong className="text-[var(--pf-ink)]">Setup Token</strong> (or copy your Access URL).</li>
                  <li>Paste the token below to initiate automatic transaction sync.</li>
                </ol>
              </div>

              {/* Form Input */}
              <form onSubmit={handleSaveSimpleFin} className="space-y-4">
                <div>
                  <label htmlFor="simplefin-token-input" className="block text-xs font-medium text-[var(--pf-ink-sec)] mb-1.5">
                    SimpleFIN Setup Token or Access URL
                  </label>
                  <input
                    id="simplefin-token-input"
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste setup token (base64) or access URL..."
                    className="w-full px-3.5 py-2.5 bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] rounded-[6px] text-xs font-mono text-[var(--pf-ink)] placeholder:text-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-accent)] transition-colors"
                  />
                </div>

                {configError && (
                  <div className="p-3 rounded-[8px] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/35 text-[var(--pf-neg-ink)] text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{configError}</span>
                  </div>
                )}

                {configSuccess && (
                  <div className="p-3 rounded-[8px] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/35 text-[var(--pf-pos-ink)] text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{configSuccess}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-[var(--pf-ink-muted)]">
                    Keys are stored locally in your database.
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsConfigModalOpen(false)}
                      className="px-4 py-2 rounded-[6px] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingToken || !tokenInput.trim()}
                      className={clsx(
                        "px-4 py-2 rounded-[6px] text-xs font-semibold transition-all flex items-center gap-1.5",
                        isSubmittingToken || !tokenInput.trim()
                          ? "bg-[var(--pf-accent)]/30 text-[var(--pf-ink-muted)] cursor-not-allowed"
                          : "bg-[var(--pf-accent)] hover:opacity-90 text-white cursor-pointer"
                      )}
                    >
                      {isSubmittingToken ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Connecting...</span>
                        </>
                      ) : (
                        <span>Save &amp; Connect</span>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Linked Accounts & Tab Categorization Modal (deferred until first open, then kept mounted for exit animation) */}
      {hasOpenedCategorizationModal && (
        <Suspense fallback={null}>
          <AccountCategorizationModal
            isOpen={isCategorizationModalOpen}
            onClose={() => setIsCategorizationModalOpen(false)}
            accounts={enrichedAccounts}
            classifications={classifications}
            visibility={visibility}
            ownership={ownership}
            onUpdateClassification={handleUpdateClassification}
            onUpdateVisibility={handleUpdateVisibility}
            onUpdateOwnership={handleUpdateOwnership}
            onResetClassifications={handleResetClassifications}
            onUpdateAccountName={handleUpdateAccountName}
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

      <OfflineIndicator />

      {isMobile && (
        <MobileBottomNav
          activeTab={displayTab}
          visibleTabs={visibleTabs}
          tabBalances={sidebarTabBalances}
          colorMode={colorMode}
          onSelectTab={handleSelectTab}
        />
      )}

      <AccountDetailDrawer
        account={inspectedAccount}
        transactions={effectiveTransactions}
        colorMode={colorMode}
        onClose={handleCloseAccountDrawer}
        onNavigateTab={handleSelectTab}
      />

      <ToastBanner
        toasts={toasts}
        colorMode={colorMode}
        isEditMode={isEditLayoutMode}
        onDismiss={dismissToast}
      />
    </div>
    </MotionConfig>
  );
}
