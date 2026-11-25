import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { RefreshCw, AlertTriangle, Wallet, CheckCircle2, ExternalLink, X, ShieldCheck, Layers, Sliders, Settings, Sparkles, Sun, Moon, Eye, EyeOff, Search } from 'lucide-react';
import clsx from 'clsx';
import { format, formatDistanceToNow } from 'date-fns';
import { LayoutConfig, loadLayoutConfig, saveLayoutConfig, flushPendingLayoutSave, parseLayoutConfigObject, DisplayDensity, normalizeDensity, DEFAULT_LAYOUT } from './layoutConfig';
import { CardRenderProps } from './components/CardRegistry';
import { TabCardRenderer, LayoutConfigUpdater } from './components/TabCardRenderer';
import { RentalPropertyToolbar } from './components/RentalPropertyToolbar';
import { BrandIcon } from './components/BrandIcon';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CommandPalette } from './components/CommandPalette';
import { ToastBanner, ToastItem } from './components/ToastBanner';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AccountDetailDrawer } from './components/AccountDetailDrawer';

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
} from './components/dynamicCards/ZakatCalculatorCards';
import {
  loadFinanceTrackerData,
} from './hooks/useFinanceData';
import {
  calculateCategorySpending,
  detectRecurringObligations,
  isEligibleSpendTransaction,
  invalidateTransactionCategoryCache,
  deduplicateAndSanitizeTransactions,
  isGenuineMerchantRefund,
  isTrueIncomeTransaction,
  computeNetSpendOutflow,
} from './lib/transactionUtils';

type Transaction = { id: string; date: string; amount: number; description: string; category: string; status: string; accountName: string; accountId?: string; };
type TimeframeOption = 'YTD' | '3M' | '6M' | '1Y';

export type ColorMode = 'dark' | 'light';

const DARK_THEME = {
  mode: 'dark' as ColorMode,
  bg: 'bg-[#09090B]',
  card: 'bg-[#111113]',
  border: 'border-white/[0.07]',
  textPrimary: 'text-[#F4F4F5]',
  textSecondary: 'text-[#A1A1AA]',
  accent: 'text-emerald-400',
  alert: 'text-rose-400',
};

const LIGHT_THEME = {
  mode: 'light' as ColorMode,
  bg: 'bg-[#F5F5F7]',
  card: 'bg-[#FFFFFF]',
  border: 'border-black/[0.06]',
  textPrimary: 'text-[#09090B]',
  textSecondary: 'text-[#71717A]',
  accent: 'text-emerald-600',
  alert: 'text-rose-600',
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
  '#10B981', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#F43F5E',
  '#F59E0B', '#14B8A6', '#0EA5E9', '#64748B', '#71717A', '#A1A1AA'
];

const PAGE_VARIANTS = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.12, ease: 'easeOut' } },
  exit: { opacity: 0, transition: { duration: 0.05 } }
};

const NOOP_HOVER = (_val: string | null) => {};
const EMPTY_STR_RECORD: Record<string, string> = {};

export default function App() {
  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem('personal_finance_color_mode');
      if (saved === 'light' || saved === 'dark') return saved;
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
    }
    return 'dark';
  });

  const THEME = colorMode === 'light' ? LIGHT_THEME : DARK_THEME;

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const toggleColorMode = useCallback(() => {
    const next = colorMode === 'dark' ? 'light' : 'dark';
    setColorMode(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('personal_finance_color_mode', next);
    }
    pushToast(next === 'light' ? 'Light appearance' : 'Dark appearance', 'info');
  }, [colorMode, pushToast]);

  const [isPrivacyMode, setIsPrivacyMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      return localStorage.getItem('personal_finance_privacy_mode') === 'true';
    }
    return false;
  });

  const togglePrivacyMode = useCallback(() => {
    setIsPrivacyMode((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('personal_finance_privacy_mode', String(next));
      }
      pushToast(next ? 'Privacy mode enabled' : 'Balances revealed', 'info');
      return next;
    });
  }, [pushToast]);

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [inspectedAccount, setInspectedAccount] = useState<any | null>(null);

  useEffect(() => {
    const handleOpenDrawer = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) setInspectedAccount(detail);
    };
    window.addEventListener('open-account-drawer', handleOpenDrawer);
    return () => window.removeEventListener('open-account-drawer', handleOpenDrawer);
  }, []);

  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '.') {
        e.preventDefault();
        togglePrivacyMode();
      }
    };
    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [togglePrivacyMode]);

  const [showZakatTab, setShowZakatTab] = useState<boolean>(() => {
    return localStorage.getItem('finance_show_zakat_tab') === 'true'; // false by default
  });

  const [activeTab, setActiveTab] = useState<'overview' | 'networth' | 'cash' | 'investments' | 'retirement' | 'spending' | 'income' | 'rentals' | 'zakat'>('overview');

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
  const [isSmartRulesModalOpen, setIsSmartRulesModalOpen] = useState(false);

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

  const handleToggleZakatTab = (show: boolean) => {
    setShowZakatTab(show);
    localStorage.setItem('finance_show_zakat_tab', String(show));
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ showZakatTab: show }),
    }).catch(() => {});
    if (!show && activeTab === 'zakat') {
      setActiveTab('overview');
    }
  };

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
    if (target?.closest('button, input, select, textarea, [role="slider"], .recharts-responsive-container, canvas, a')) {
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

      const currentIndex = visibleTabs.findIndex((t) => t.id === activeTab);
      if (currentIndex !== -1) {
        if (isLeftSwipe && currentIndex < visibleTabs.length - 1) {
          setActiveTab(visibleTabs[currentIndex + 1].id);
        } else if (isRightSwipe && currentIndex > 0) {
          setActiveTab(visibleTabs[currentIndex - 1].id);
        }
      }
    }
    touchSwipeRef.current = { startX: null, startY: null, endX: null, endY: null };
  }, [visibleTabs, activeTab]);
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

  useEffect(() => {
    const onRulesUpdated = () => setCategoryRulesVersion((v) => v + 1);
    window.addEventListener('category-rules-updated', onRulesUpdated);
    return () => window.removeEventListener('category-rules-updated', onRulesUpdated);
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
  const [netWorthData, setNetWorthData] = useState<any[]>([]);
  const [netWorthTimeframe, setNetWorthTimeframe] = useState<TimeframeOption>('1Y');
  const [cashTimeframe, setCashTimeframe] = useState<TimeframeOption>('1Y');
  const [spendingTimeframe, setSpendingTimeframe] = useState<TimeframeOption>('1Y');
  const [showSpendAvgOverlay, setShowSpendAvgOverlay] = useState<boolean>(true);
  const [showSpendPriorYearOverlay, setShowSpendPriorYearOverlay] = useState<boolean>(true);
  const [isSpendOverlayMenuOpen, setIsSpendOverlayMenuOpen] = useState(false);
  const [investmentsTimeframe, setInvestmentsTimeframe] = useState<TimeframeOption>('1Y');
  const [investmentsViewMode, setInvestmentsViewMode] = useState<'breakout' | 'total' | 'vanguard' | 'fidelity'>('breakout');
  const [retirementTimeframe, setRetirementTimeframe] = useState<TimeframeOption>('1Y');
  const [retirementViewMode, setRetirementViewMode] = useState<'breakout' | 'total'>('breakout');
  const [retirementChartHorizon, setRetirementChartHorizon] = useState<'trend' | 'projection'>('trend');
  const [isCashExpanded, setIsCashExpanded] = useState(false);
  const [isExpensesExpanded, setIsExpensesExpanded] = useState(false);
  const [spendingHiddenCategories, setSpendingHiddenCategories] = useState<string[]>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const cached = localStorage.getItem('spending_hidden_categories');
        if (cached) return JSON.parse(cached);
      } catch {}
    }
    return [];
  });

  const handleToggleSpendingCategory = useCallback((catName: string) => {
    setSpendingHiddenCategories((prev) => {
      const next = prev.includes(catName) ? prev.filter((c) => c !== catName) : [...prev, catName];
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
    setIsEditLayoutMode((prev) => {
      const nextVal = typeof val === 'boolean' ? val : !prev;
      if (!nextVal) {
        // Flush any pending debounced layout edits immediately when leaving Settings mode
        flushPendingLayoutSave(false);
      }
      return nextVal;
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
  const [tokenInput, setTokenInput] = useState('');
  const [isSubmittingToken, setIsSubmittingToken] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSuccess, setConfigSuccess] = useState<string | null>(null);

  const fetchSettingsAndLayout = async () => {
    // 1. Synchronize Layout with timestamp conflict-resolution
    try {
      const res = await fetch('/api/layout', { headers: { 'Accept': 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        const localTimestamp = Number(localStorage.getItem('finance_layout_last_updated_at') || 0);
        const serverTimestamp = Number(data.updatedAt || 0);

        if (data.layoutConfig && typeof data.layoutConfig === 'object' && Object.keys(data.layoutConfig).length > 0) {
          // If server layout is valid:
          // Update client if server is newer or client has no recorded local edits (e.g. after container restart or fresh session)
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
            // Client has local customized layout (or server is older): push local layout to server
            const localConfig = loadLayoutConfig();
            fetch('/api/layout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
              body: JSON.stringify({ layoutConfig: localConfig, updatedAt: localTimestamp || Date.now() }),
            }).catch(() => {});
          }
        } else {
          // Server DB has no layout stored yet: push current local config up to server DB
          const localConfig = loadLayoutConfig();
          if (localConfig) {
            fetch('/api/layout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
              body: JSON.stringify({ layoutConfig: localConfig, updatedAt: localTimestamp || Date.now() }),
            }).catch(() => {});
          }
        }
      }
    } catch (e) {
      console.error('Failed to sync persistent layout from database', e);
    }

    // 2. Synchronize Account & App Settings (custom names, classifications, visibility, ownership, zakat, rentals, manual data)
    try {
      const res = await fetch('/api/account-settings', { headers: { 'Accept': 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        let needsServerPush = false;
        const pushPayload: any = {};

        if (data) {
          // Sync Custom Account Names
          if (data.customNames && Object.keys(data.customNames).length > 0) {
            setCustomNames((prev) => {
              const merged = { ...prev, ...data.customNames };
              saveAccountCustomNames(merged, false);
              return merged;
            });
          } else {
            const localNames = loadAccountCustomNames();
            if (Object.keys(localNames).length > 0) {
              needsServerPush = true;
              pushPayload.customNames = localNames;
            }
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
            localStorage.setItem('finance_show_zakat_tab', String(data.showZakatTab));
          } else if (localStorage.getItem('finance_show_zakat_tab') !== null) {
            const curZakat = localStorage.getItem('finance_show_zakat_tab') === 'true';
            needsServerPush = true;
            pushPayload.showZakatTab = curZakat;
          }

          // Sync Zakat settings
          if (data.zakatSettings && typeof data.zakatSettings === 'object') {
            syncZakatSettingsFromServer(data.zakatSettings);
          } else if (
            localStorage.getItem('personal_finance_zakat_settings_v1') !== null ||
            localStorage.getItem('persoanal_finance_zakat_settings_v1') !== null
          ) {
            const localZakat = loadZakatSettings();
            needsServerPush = true;
            pushPayload.zakatSettings = localZakat;
          }

          // Sync Rental data
          if (data.rentalProperties || data.rentalExpenses || data.rentalUpgrades) {
            syncRentalDataFromServer(data);
            if (data.rentalProperties) setRentalProperties(data.rentalProperties);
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
        }
      }
    } catch (e) {
      console.error('Failed to sync account settings from database', e);
    }
  };

  useEffect(() => {
    // Initial parallel fetch without waterfall blocking
    fetchSettingsAndLayout();
    fetchTransactions();
    fetchAccounts();
    fetchAccountSnapshots();
    generateProjectionData();
    fetchSimpleFinStatus();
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
    try {
      // Fetch transactions immediately without blocking behind rules sync
      const resPromise = fetch('/api/transactions', { headers: { 'Accept': 'application/json' } });

      // Background sync of local category rules and manual overrides
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const localRules = JSON.parse(localStorage.getItem('finance_learned_category_rules') || '[]');
          const localOverrides = JSON.parse(localStorage.getItem('finance_transaction_category_overrides') || '{}');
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
      }

      const res = await resPromise;
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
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
  }, []);

  const handleSync = async () => {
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
      setTimeout(() => setIsSyncing(false), 1200);
      setTimeout(() => setSyncFeedback(null), 4000);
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
    if (spendingHiddenCategories.length > 0) {
      data = data.filter((item) => !spendingHiddenCategories.includes(item.name));
    }
    return data;
  }, [effectiveTransactions, visibility, spendingHiddenCategories, effectiveAccounts, classifications, categoryRulesVersion]);

  const currentMonthName = React.useMemo(() => {
    const expenses = effectiveTransactions.filter((t) => Number(t.amount) < 0 && t.date);
    if (expenses.length > 0) {
      const sorted = [...expenses].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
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

    const hasLiveAccounts = activeVisibleAccounts.length > 0;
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
  }, [cashTimeframe, activeVisibleAccounts, classifications]);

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
    // If the user has connected SimpleFIN (live mode), do not show fake demo accounts
    if (isSimpleFinConnected) {
      return [];
    }
    return retirementAccounts;
  }, [activeVisibleAccounts, retirementAccounts, isSimpleFinConnected, classifications, ownership]);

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
      : (isSimpleFinConnected ? 0 : 68500);

    const currentYasmeen = hasLiveInvestments
      ? liveInvestAccs.filter(a => getAccountOwnership(a, ownership) === 'yasmeen').reduce((sum, a) => sum + Math.max(0, a.balance), 0)
      : (isSimpleFinConnected ? 0 : 46350);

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
  }, [investmentsTimeframe, activeVisibleAccounts, ownership, classifications, isSimpleFinConnected]);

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

    if (isSimpleFinConnected) {
      if (activeRetirementAccounts.length > 0) {
        empBase = empPlans.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
        rothBase = rothPlans.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
      }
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
  }, [retirementTimeframe, activeRetirementAccounts, isSimpleFinConnected, retirementTotalBalance]);

  // Recurring Expenses Data (Dynamically detected from verified bank ledger transactions)
  const recurringExpensesList = React.useMemo(() => {
    const autoDetected = detectRecurringObligations(effectiveTransactions, visibility);
    if (autoDetected.length > 0) {
      return autoDetected;
    }
    if (dataSourceMode === 'real' && isSimpleFinConnected) {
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
  }, [effectiveTransactions, visibility, dataSourceMode, isSimpleFinConnected, categoryRulesVersion]);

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
          limit: Number(a.availableBalance) > 0 ? Number(a.availableBalance) + bal : 10000,
          apr: 'Variable',
          dueDate: 'Auto-Pay',
          closingDate: 'Monthly',
          cashback: 'Synced via SimpleFIN',
          gradient: idx % 2 === 0 ? 'from-blue-900 via-indigo-950 to-zinc-950' : 'from-cyan-950 via-sky-950 to-zinc-950',
          accentColor: idx % 2 === 0 ? '#3B82F6' : '#06B6D4'
        };
      });
    }
    // If user has synced bank accounts, do not show mock credit cards if they have none
    if (accounts.length > 0) {
      return [];
    }
    return creditCardsList;
  }, [activeVisibleAccounts, accounts.length, classifications, creditCardsList]);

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
    const totalRentalMonthlyIncome = rentalProperties.reduce(
      (sum: number, p: any) => sum + calculateRentalMetrics(p, rentalUpgrades, rentalExpenses).grossMonthlyRent,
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

    const incomeTxs = effectiveTransactions.filter((t: any) =>
      isTrueIncomeTransaction(t, activeVisibleAccounts, classifications, effectiveTransactions)
    );
    const incomeMonthsCount = Math.max(1, new Set(incomeTxs.map((t: any) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
    const bankInflow = incomeTxs.reduce((sum: number, t: any) => sum + Number(t.amount), 0) / incomeMonthsCount;
    const realInflow = bankInflow + totalRentalMonthlyIncome;

    const realSpending =
      totalSpending || Math.max(0, computeNetSpendOutflow(effectiveTransactions, activeVisibleAccounts, classifications));

    return {
      totalRentalValue,
      totalRentalMonthlyIncome,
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
    };
  }, [
    rentalProperties,
    rentalUpgrades,
    rentalExpenses,
    activeVisibleAccounts,
    classifications,
    retirementTotalBalance,
    effectiveTransactions,
    totalSpending,
  ]);

  const pageVariants = PAGE_VARIANTS;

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
      transactions: effectiveTransactions,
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
      setActiveTab,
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
      isSimpleFinConnected,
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
      effectiveTransactions,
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
      isSimpleFinConnected,
      classifications,
      fetchTransactions,
      fetchAccounts,
      computedRollups,
    ]
  );

  const currentTabDensity = normalizeDensity(layoutConfig[activeTab]?.layoutDensity);
  const handleCycleDensity = useCallback(() => {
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
  }, [activeTab, handleUpdateLayoutConfig]);

  return (
    <MotionConfig reducedMotion="user">
    <div 
      data-privacy={isPrivacyMode ? "true" : "false"}
      className={clsx(
        "min-h-screen font-sans antialiased transition-colors duration-200",
        colorMode === 'light' ? "theme-light" : "theme-dark",
        THEME.bg,
        THEME.textPrimary
      )}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <nav className={clsx(
        "sticky top-0 z-50 border-b backdrop-blur-xl py-2.5 md:py-0 transition-colors duration-200",
        colorMode === 'light'
          ? "border-black/[0.06] bg-white/85"
          : "border-white/[0.06] bg-[#09090B]/85"
      )}>
        <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row md:items-center md:min-h-16 justify-between gap-2 md:gap-4">
          
          {/* Row 1 on Mobile: Logo & Brand Name on Left, Actions on Right */}
          <div className="flex items-center justify-between w-full md:w-auto shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 flex items-center justify-center shrink-0">
                <BrandIcon className="w-full h-full" />
              </div>
              <span className={clsx(
                "font-semibold text-sm sm:text-[15px] tracking-[-0.015em] leading-tight",
                colorMode === 'light'
                  ? "text-[#09090B]"
                  : "text-[#F4F4F5]"
              )}>
                Personal Finance
              </span>
            </div>
            
            {/* Mobile Actions (Search, Privacy, Theme, Sync Status & Settings Gear) */}
            <div className="flex items-center gap-1.5 md:hidden">
              <button
                type="button"
                onClick={() => setIsCommandPaletteOpen(true)}
                className={clsx(
                  "min-h-[40px] min-w-[40px] p-2 rounded-xl border transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95",
                  colorMode === 'light'
                    ? "bg-white border-black/[0.08] text-zinc-700"
                    : "bg-[#141417] border-white/[0.08] text-zinc-300"
                )}
                title="Quick Search & Commands"
                aria-label="Quick Search & Commands"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={togglePrivacyMode}
                className={clsx(
                  "min-h-[40px] min-w-[40px] p-2 rounded-xl border transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95",
                  isPrivacyMode
                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-500"
                    : colorMode === 'light'
                    ? "bg-white border-black/[0.08] text-zinc-700"
                    : "bg-[#141417] border-white/[0.08] text-zinc-300"
                )}
                title={isPrivacyMode ? "Show Balances" : "Hide Balances"}
                aria-label={isPrivacyMode ? "Show Balances" : "Hide Balances"}
              >
                {isPrivacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={toggleColorMode}
                className={clsx(
                  "min-h-[40px] min-w-[40px] p-2 rounded-xl border transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95",
                  colorMode === 'light'
                    ? "bg-white border-black/[0.08] text-zinc-700"
                    : "bg-[#141417] border-white/[0.08] text-zinc-300"
                )}
                title={colorMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
                aria-label={colorMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
              >
                {colorMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => { setIsConfigModalOpen(true); setConfigError(null); setConfigSuccess(null); }}
                className={clsx(
                  "min-h-[40px] min-w-[40px] p-2 rounded-xl border transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95 relative",
                  colorMode === 'light'
                    ? "bg-white border-black/[0.08] text-zinc-700"
                    : "bg-[#141417] border-white/[0.08] text-zinc-300"
                )}
                title={simpleFinStatus?.connected ? "SimpleFIN Bridge: Connected" : "Configure SimpleFIN Bridge"}
                aria-label={simpleFinStatus?.connected ? "SimpleFIN Bridge: Connected" : "Configure SimpleFIN Bridge"}
              >
                <RefreshCw className={clsx("w-4 h-4", isSyncing && "animate-spin")} />
                <span className={clsx(
                  "absolute top-2 right-2 w-1.5 h-1.5 rounded-full",
                  simpleFinStatus?.connected ? "bg-emerald-500" : "bg-amber-500"
                )} />
              </button>
              
              <button
                type="button"
                onClick={() => handleToggleEditLayoutMode()}
                className={clsx(
                  "min-h-[40px] min-w-[40px] p-2 rounded-xl border transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95",
                  isEditLayoutMode
                    ? "bg-zinc-100 border-zinc-300 text-zinc-900"
                    : colorMode === 'light'
                    ? "bg-white border-black/[0.08] text-zinc-700"
                    : "bg-[#141417] border-white/[0.08] text-zinc-300"
                )}
                title="Customize Layout"
                aria-label="Customize Layout"
              >
                <Settings className={clsx("w-4 h-4 transition-transform duration-300", isEditLayoutMode && "rotate-90")} />
              </button>
            </div>
          </div>

          {/* Row 2 on Desktop (Normal in-line tabs with spring layoutId indicator) - Hidden on Mobile */}
          <div className="hidden md:flex items-center gap-3 sm:gap-4 min-w-0 flex-1 w-full md:w-auto md:ml-3">
            <div className={clsx("h-4 w-px shrink-0 hidden md:block", colorMode === 'light' ? "bg-black/[0.08]" : "bg-white/[0.08]")} aria-hidden="true" />
            <nav 
              role="tablist"
              aria-label="Section Headers" 
              className={clsx(
                "inline-flex items-center gap-0.5 p-1 rounded-xl overflow-x-auto no-scrollbar min-w-0 snap-x snap-mandatory touch-pan-x border",
                colorMode === 'light'
                  ? "bg-zinc-200/50 border-black/[0.04]"
                  : "bg-[#121215] border-white/[0.05]"
              )}
            >
              {visibleTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id);
                    }}
                    className={clsx(
                      "relative px-3 py-1 rounded-lg text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 flex items-center cursor-pointer", 
                      isActive 
                        ? colorMode === 'light'
                          ? "text-[#09090B] font-semibold"
                          : "text-[#F4F4F5] font-semibold" 
                        : colorMode === 'light'
                          ? "text-zinc-500 hover:text-zinc-900"
                          : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="desktop-active-tab"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        className={clsx(
                          "absolute inset-0 rounded-lg",
                          colorMode === 'light'
                            ? "bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                            : "bg-[#222227] shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
                        )}
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Row 1 right-aligned actions on Desktop */}
          <div className="hidden md:flex items-center gap-2 shrink-0 ml-2">
            {/* ⌘K Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setIsCommandPaletteOpen(true)}
              title="Quick Search & Commands (⌘K)"
              aria-label="Open Command Palette"
              className={clsx(
                "flex items-center gap-2 px-2.5 min-h-9 rounded-lg text-xs font-medium border transition-all duration-150 cursor-pointer",
                colorMode === 'light'
                  ? "bg-white hover:bg-zinc-50 border-black/[0.08] text-zinc-500 hover:text-zinc-900"
                  : "bg-[#141417] hover:bg-[#1C1C21] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
              )}
            >
              <Search className="w-3.5 h-3.5" />
              <kbd className={clsx(
                "px-1.5 py-0.5 text-[10px] font-mono rounded border leading-none",
                colorMode === 'light'
                  ? "bg-zinc-100 border-black/[0.06] text-zinc-500"
                  : "bg-zinc-900 border-white/[0.08] text-zinc-400"
              )}>
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              id="simplefin-config-btn"
              onClick={() => { setIsConfigModalOpen(true); setConfigError(null); setConfigSuccess(null); }}
              title={simpleFinStatus?.connected ? "SimpleFIN Bridge: Connected" : "Configure SimpleFIN Bridge"}
              className={clsx(
                "flex items-center gap-2 px-3 min-h-9 rounded-lg text-xs font-medium border transition-all duration-150 cursor-pointer",
                colorMode === 'light'
                  ? "bg-white hover:bg-zinc-50 border-black/[0.08] text-zinc-700"
                  : "bg-[#141417] hover:bg-[#1C1C21] border-white/[0.08] text-zinc-300"
              )}
            >
              <span className={clsx(
                "w-1.5 h-1.5 rounded-full shrink-0",
                simpleFinStatus?.connected ? "bg-emerald-500" : "bg-amber-500"
              )} />
              <span>{simpleFinStatus?.connected ? 'Synced' : 'Connect Bank'}</span>
            </button>

            {/* Privacy Mode Toggle Button */}
            <button
              type="button"
              onClick={togglePrivacyMode}
              title={isPrivacyMode ? "Show Balances (⌘.)" : "Hide Balances (⌘.)"}
              aria-label={isPrivacyMode ? "Show Balances" : "Hide Balances"}
              className={clsx(
                "w-9 h-9 rounded-lg border flex items-center justify-center transition-all shrink-0 cursor-pointer",
                isPrivacyMode
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-500"
                  : colorMode === 'light'
                  ? "bg-white hover:bg-zinc-50 border-black/[0.08] text-zinc-600"
                  : "bg-[#141417] hover:bg-[#1C1C21] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
              )}
            >
              {isPrivacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>

            {/* Color Mode (Light/Dark) Toggle Button */}
            <button
              type="button"
              onClick={toggleColorMode}
              title={colorMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label={colorMode === 'dark' ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className={clsx(
                "w-9 h-9 rounded-lg border flex items-center justify-center transition-all shrink-0 cursor-pointer",
                colorMode === 'light'
                  ? "bg-white hover:bg-zinc-50 border-black/[0.08] text-zinc-600"
                  : "bg-[#141417] hover:bg-[#1C1C21] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
              )}
            >
              {colorMode === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* Settings Gear Toggle Button */}
            <button
              type="button"
              id="layout-settings-toggle-btn"
              onClick={() => handleToggleEditLayoutMode()}
              title={isEditLayoutMode ? "Layout & Property Editing: ON (Click to lock & save)" : "Layout & Property Editing: OFF (Click to edit)"}
              aria-label="Toggle layout customization and property editing mode"
              className={clsx(
                "w-9 h-9 rounded-lg border flex items-center justify-center transition-all shrink-0 group relative cursor-pointer",
                isEditLayoutMode
                  ? colorMode === 'light'
                    ? "bg-zinc-900 border-zinc-900 text-white"
                    : "bg-zinc-100 border-zinc-200 text-zinc-900"
                  : colorMode === 'light'
                  ? "bg-white hover:bg-zinc-50 border-black/[0.08] text-zinc-600"
                  : "bg-[#141417] hover:bg-[#1C1C21] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
              )}
            >
              <Settings className={clsx("w-3.5 h-3.5 transition-transform duration-300", isEditLayoutMode ? "rotate-90" : "group-hover:rotate-45")} />
            </button>
          </div>
        </div>

        {/* Unified Secondary Customization Sub-Bar (Desktop & Mobile) when Settings / Edit Layout Mode is ON */}
        {isEditLayoutMode && (
          <div className={clsx(
            "border-t transition-colors",
            colorMode === 'light'
              ? "border-black/[0.06] bg-zinc-50/90"
              : "border-white/[0.06] bg-[#0D0D10]/90"
          )}>
            <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 select-none">
              <div className="hidden md:flex items-center gap-2 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20 font-semibold text-[11px]">
                  <Sliders className="w-3 h-3" />
                  <span>Workspace Customization</span>
                </span>
                <span className="text-[11px] text-zinc-500">
                  Drag cards or adjust width/height &amp; density below
                </span>
              </div>

              <div className="flex items-center justify-start md:justify-end gap-1.5 sm:gap-2 w-full md:w-auto overflow-x-auto no-scrollbar">
                <PWAInstallButton variant="compact" />

                <button
                  type="button"
                  onClick={handleCycleDensity}
                  className={clsx(
                    "px-2.5 min-h-8 rounded-lg text-[11px] sm:text-xs font-medium border transition-all flex items-center gap-1.5 shrink-0 cursor-pointer capitalize",
                    colorMode === 'light'
                      ? "bg-white hover:bg-zinc-100 border-black/[0.08] text-zinc-700"
                      : "bg-[#18181B] hover:bg-[#27272A] border-white/[0.08] text-zinc-200"
                  )}
                  title={`Display Density: ${currentTabDensity}. Click to toggle between Compact, Comfortable, and Spacious.`}
                >
                  <Layers className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Density: {currentTabDensity}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsCategorizationModalOpen(true)}
                  className={clsx(
                    "px-2.5 min-h-8 rounded-lg text-[11px] sm:text-xs font-medium border transition-all flex items-center gap-1.5 shrink-0 cursor-pointer",
                    colorMode === 'light'
                      ? "bg-white hover:bg-zinc-100 border-black/[0.08] text-zinc-700"
                      : "bg-[#18181B] hover:bg-[#27272A] border-white/[0.08] text-zinc-200"
                  )}
                  title="Configure account visibility, ownership, custom names, and dynamic tab categorization"
                >
                  <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Accounts</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-zinc-800 text-zinc-300 tabular-nums">
                    {accounts.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsSmartRulesModalOpen(true)}
                  className={clsx(
                    "px-2.5 min-h-8 rounded-lg text-[11px] sm:text-xs font-medium border transition-all flex items-center gap-1.5 shrink-0 cursor-pointer",
                    colorMode === 'light'
                      ? "bg-white hover:bg-zinc-100 border-black/[0.08] text-zinc-700"
                      : "bg-[#18181B] hover:bg-[#27272A] border-white/[0.08] text-zinc-200"
                  )}
                  title="View and teach custom merchant categorization rules"
                >
                  <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Smart Rules</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleZakatTab(!showZakatTab)}
                  className={clsx(
                    "px-2.5 min-h-8 rounded-lg text-[11px] sm:text-xs font-medium border transition-all flex items-center gap-1.5 shrink-0 cursor-pointer",
                    showZakatTab
                      ? colorMode === 'light'
                        ? "bg-emerald-50 border-emerald-500/30 text-emerald-700"
                        : "bg-zinc-800 border-white/[0.12] text-zinc-100"
                      : colorMode === 'light'
                        ? "bg-white border-black/[0.08] text-zinc-500"
                        : "bg-[#18181B] border-white/[0.06] text-zinc-400 hover:text-zinc-200"
                  )}
                  title="Toggle Zakat tab visibility in navigation"
                >
                  <span>Zakat:</span>
                  <span className={showZakatTab ? "text-emerald-400 font-semibold" : "text-zinc-500 font-medium"}>
                    {showZakatTab ? 'On' : 'Off'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </nav>

      <main className="max-w-7xl mx-auto px-3 sm:px-4 py-6 sm:py-8 pb-24 md:pb-10">
        {activeTab === 'rentals' && currentRentalProperty && (
          <RentalPropertyToolbar
            properties={rentalProperties}
            selectedPropertyId={currentRentalProperty.id}
            onSelectProperty={setSelectedPropertyId}
            onAddProperty={handleAddRentalProperty}
            onUpdateProperty={handleUpdateRentalProperty}
            onDeleteProperty={handleDeleteRentalProperty}
            isEditMode={isEditLayoutMode}
          />
        )}

        <TabCardRenderer
          activeTab={activeTab}
          layoutConfig={layoutConfig}
          onChangeLayout={handleUpdateLayoutConfig}
          cardProps={cardRenderProps}
          pageVariants={pageVariants}
          isEditMode={isEditLayoutMode}
          setIsEditMode={setIsEditLayoutMode}
        />
      </main>

      {/* SimpleFIN Bridge Modal */}
      <AnimatePresence>
        {isConfigModalOpen && (
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            onClick={() => setIsConfigModalOpen(false)}
            role="dialog"
            aria-modal="true"
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#18181B] border border-[#27272A] rounded-2xl sm:rounded-3xl w-full max-w-lg p-5 sm:p-6 shadow-2xl relative text-[#F4F4F5] max-h-[88vh] overflow-y-auto"
            >
              <button 
                onClick={() => setIsConfigModalOpen(false)}
                className="absolute top-4 right-4 sm:top-5 sm:right-5 text-[#A1A1AA] hover:text-[#F4F4F5] min-h-[44px] min-w-[44px] rounded-xl hover:bg-[#27272A] flex items-center justify-center transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3 mb-5 pb-3 border-b border-[#27272A]">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold tracking-tight">SimpleFIN Bank Integration</h3>
                  <p className="text-xs text-[#A1A1AA]">Secure, direct read-only bank feeds and synchronization</p>
                </div>
              </div>

              {/* Data Source Mode Toggle Under Syncing Setting */}
              <div className="bg-[#0A0A0A] border border-[#27272A] rounded-xl p-3.5 mb-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Data Source Mode</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Toggle whether the dashboard reflects real live bank feeds or sample demo figures
                    </p>
                  </div>

                  {/* Toggle button under syncing setting */}
                  <div className="inline-flex items-center p-1 bg-[#18181B] border border-[#27272A] rounded-xl self-start sm:self-auto shrink-0 shadow-inner">
                    <button
                      type="button"
                      id="modal-toggle-real-data-btn"
                      onClick={() => handleSetDataSourceMode('real')}
                      className={clsx(
                        "px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer",
                        dataSourceMode === 'real'
                          ? "bg-emerald-500 text-black font-semibold shadow-md shadow-emerald-500/25"
                          : "text-zinc-400 hover:text-white hover:bg-white/5"
                      )}
                    >
                      <ShieldCheck className={clsx("w-3.5 h-3.5", dataSourceMode === 'real' ? "text-black" : "text-emerald-400")} />
                      <span>Real Data</span>
                    </button>

                    <button
                      type="button"
                      id="modal-toggle-demo-data-btn"
                      onClick={() => handleSetDataSourceMode('demo')}
                      className={clsx(
                        "px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer",
                        dataSourceMode === 'demo'
                          ? "bg-blue-600 text-white font-semibold shadow-md shadow-blue-500/25"
                          : "text-zinc-400 hover:text-white hover:bg-white/5"
                      )}
                    >
                      <Sparkles className={clsx("w-3.5 h-3.5", dataSourceMode === 'demo' ? "text-white" : "text-blue-400")} />
                      <span>Demo Data</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#27272A]/70 flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <span>Active mode:</span>
                    <span className={clsx(
                      "font-semibold px-2 py-0.5 rounded-md border text-[10px]",
                      dataSourceMode === 'real'
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                        : "bg-blue-500/10 border-blue-500/30 text-blue-400"
                    )}>
                      {dataSourceMode === 'real' ? '● Real Live Data' : '★ Demo Sample Data'}
                    </span>
                  </span>
                  <span className="text-[10px] text-zinc-500 hidden sm:inline">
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
                  <div className="bg-[#0A0A0A] border border-[#27272A] rounded-xl p-4 mb-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-white flex items-center gap-1.5 mb-1">
                          <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Synchronize Transactions</span>
                        </div>
                        
                        {/* Integrated compact Last Synced indicator */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[10px] text-zinc-400 font-mono">
                          <span>Last Synced: <strong className="text-zinc-200 font-medium">{syncInfo.formatted}</strong></span>
                          <span>•</span>
                          <span className="text-emerald-400 font-semibold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">{syncInfo.relative}</span>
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
                            "px-3.5 py-2 rounded-xl text-xs font-medium border shrink-0 flex items-center gap-2 transition-all",
                            isSyncing
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400 cursor-wait"
                              : "border-[#27272A] text-white bg-[#18181B] hover:bg-[#27272A] hover:border-[#3F3F46]"
                          )}
                        >
                          <RefreshCw className={clsx("w-3.5 h-3.5", isSyncing && "animate-spin text-emerald-400")} />
                          <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
                        </button>
                      </div>
                    </div>

                    {syncFeedback && (
                      <motion.div
                        initial={{ opacity: 0, y: 2 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={clsx(
                          "text-xs inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border mt-2",
                          syncFeedback.isError
                            ? "border-rose-500/30 text-rose-400 bg-rose-500/10"
                            : "border-emerald-500/30 text-emerald-400 bg-emerald-500/10"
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
                <div className="bg-[#0A0A0A] border border-[#27272A] rounded-xl p-3.5 mb-5 space-y-2">
                  <div className="text-xs font-semibold text-white flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Live Synced Bank Accounts ({accounts.length})</span>
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                      Active
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {accounts.map(acc => (
                      <div key={acc.id} className="flex items-center justify-between p-2 rounded-lg bg-[#18181B] border border-[#27272A] text-xs">
                        <div>
                          <span className="font-medium text-white block">{acc.name}</span>
                          <span className="text-[10px] text-zinc-400">{acc.orgName || 'Bank / Institution'}</span>
                        </div>
                        <div className="text-right">
                          <span className={clsx("font-mono font-semibold", acc.balance >= 0 ? "text-emerald-400" : "text-rose-400")}>
                            {acc.balance < 0 ? '-' : ''}${Math.abs(acc.balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Step by Step Guide */}
              <div className="bg-[#0A0A0A] border border-[#27272A] rounded-xl p-4 mb-5 space-y-2.5 text-xs text-[#A1A1AA]">
                <div className="font-medium text-white flex items-center justify-between">
                  <span>How to connect your bank accounts:</span>
                  <a 
                    href="https://beta-bridge.simplefin.org" 
                    target="_blank" 
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                  >
                    <span>SimpleFIN Bridge</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-zinc-300 pl-1">
                  <li>Log in to your <strong>SimpleFIN Bridge</strong> account.</li>
                  <li>Link your bank, credit, or investment accounts.</li>
                  <li>Generate a <strong>Setup Token</strong> (or copy your Access URL).</li>
                  <li>Paste the token below to initiate automatic transaction sync.</li>
                </ol>
              </div>

              {/* Form Input */}
              <form onSubmit={handleSaveSimpleFin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    SimpleFIN Setup Token or Access URL
                  </label>
                  <input
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste setup token (base64) or access URL..."
                    className="w-full px-3.5 py-2.5 bg-[#0A0A0A] border border-[#27272A] rounded-xl text-xs font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>

                {configError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{configError}</span>
                  </div>
                )}

                {configSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{configSuccess}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-zinc-500">
                    Keys are stored locally in your database.
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsConfigModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-[#27272A] text-xs font-medium text-zinc-300 hover:bg-[#27272A] transition-colors"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingToken || !tokenInput.trim()}
                      className={clsx(
                        "px-4 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5",
                        isSubmittingToken || !tokenInput.trim()
                          ? "bg-emerald-500/30 text-emerald-300/50 cursor-not-allowed"
                          : "bg-emerald-500 hover:bg-emerald-400 text-black font-semibold shadow-lg shadow-emerald-500/20"
                      )}
                    >
                      {isSubmittingToken ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Connecting...</span>
                        </>
                      ) : (
                        <span>Save & Connect</span>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Linked Accounts & Tab Categorization Modal */}
      {isCategorizationModalOpen && (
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

      {/* Smart Categorization & Learning Engine Modal */}
      {isSmartRulesModalOpen && (
        <Suspense fallback={null}>
          <SmartCategorizationRulesModal
            isOpen={isSmartRulesModalOpen}
            onClose={() => setIsSmartRulesModalOpen(false)}
            onRulesUpdated={fetchTransactions}
          />
        </Suspense>
      )}

      <OfflineIndicator />

      <MobileBottomNav
        activeTab={activeTab}
        visibleTabs={visibleTabs}
        colorMode={colorMode}
        onSelectTab={setActiveTab}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        colorMode={colorMode}
        isPrivacyMode={isPrivacyMode}
        isEditLayoutMode={isEditLayoutMode}
        visibleTabs={visibleTabs}
        accounts={enrichedAccounts}
        onSelectTab={setActiveTab}
        onTogglePrivacy={togglePrivacyMode}
        onToggleColorMode={toggleColorMode}
        onOpenSyncModal={() => { setIsConfigModalOpen(true); setConfigError(null); setConfigSuccess(null); }}
        onToggleEditMode={() => handleToggleEditLayoutMode()}
        onOpenAccountsModal={() => setIsCategorizationModalOpen(true)}
        onOpenSmartRulesModal={() => setIsSmartRulesModalOpen(true)}
        onInspectAccount={(acc) => setInspectedAccount(acc)}
      />

      <AccountDetailDrawer
        account={inspectedAccount}
        transactions={transactions}
        colorMode={colorMode}
        isPrivacyMode={isPrivacyMode}
        onClose={() => setInspectedAccount(null)}
        onNavigateTab={setActiveTab}
      />

      <ToastBanner
        toasts={toasts}
        colorMode={colorMode}
        onDismiss={dismissToast}
      />
    </div>
    </MotionConfig>
  );
}
