import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Wallet,
  ArrowRightLeft,
  TrendingUp,
  Layers,
  PiggyBank,
  Banknote,
  Building2,
  Calculator,
  RefreshCw,
  Sliders,
  Sparkles,
  Settings,
  X,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import clsx from 'clsx';
import { PWAInstallButton } from './PWAInstallButton';

interface MobileBottomNavProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  visibleTabs: Array<{ id: string; label: string }>;
  onOpenSyncModal: () => void;
  onOpenCategorizationModal: () => void;
  onOpenSmartRulesModal: () => void;
  onToggleLayoutMode: () => void;
  isEditLayoutMode: boolean;
  isSimpleFinConnected: boolean;
  isSyncing: boolean;
  accountCount: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  visibleTabs,
  onOpenSyncModal,
  onOpenCategorizationModal,
  onOpenSmartRulesModal,
  onToggleLayoutMode,
  isEditLayoutMode,
  isSimpleFinConnected,
  isSyncing,
  accountCount,
}) => {
  const [isMoreDrawerOpen, setIsMoreDrawerOpen] = useState(false);

  // The 4 primary quick destinations in thumb reach
  const primaryTabs = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'cash', label: 'Cash', icon: Wallet },
    { id: 'spending', label: 'Spending', icon: ArrowRightLeft },
    { id: 'investments', label: 'Invest', icon: TrendingUp },
  ];

  // Secondary destinations mapped for the "More" drawer
  const secondaryTabsConfig = [
    { id: 'retirement', label: 'Retirement', icon: PiggyBank, desc: '401(k), IRA & FIRE modeling' },
    { id: 'income', label: 'Income', icon: Banknote, desc: 'Salary, cash inflow & payroll' },
    { id: 'rentals', label: 'Rental Property', icon: Building2, desc: 'Real estate, cap rate & NOI' },
    { id: 'zakat', label: 'Zakat', icon: Calculator, desc: 'Annual wealth & charity dues' },
  ];

  const availableSecondaryTabs = secondaryTabsConfig.filter((sec) =>
    visibleTabs.some((t) => t.id === sec.id)
  );

  const isSecondaryActive = availableSecondaryTabs.some((sec) => sec.id === activeTab);
  const activeSecondaryTab = availableSecondaryTabs.find((sec) => sec.id === activeTab);

  const handleSelectTab = (tabId: string) => {
    onSelectTab(tabId);
    setIsMoreDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Fixed Mobile Bottom Dock (Navigation Anchor) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-[#0A0A0C]/95 backdrop-blur-xl border-t border-[#27272A]/80 px-2 pt-1 pb-[max(env(safe-area-inset-bottom),10px)] shadow-[0_-8px_30px_rgba(0,0,0,0.6)] select-none"
      >
        <div className="grid grid-cols-5 items-center justify-around gap-1 max-w-md mx-auto">
          {primaryTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={clsx(
                  "relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 cursor-pointer min-h-[48px] active:scale-95",
                  isActive
                    ? "text-emerald-400 font-semibold bg-emerald-500/10"
                    : "text-[#71717A] hover:text-[#D4D4D8] active:bg-[#18181B]"
                )}
              >
                <Icon className={clsx("w-5 h-5 transition-transform duration-200", isActive && "scale-110 text-emerald-400")} />
                <span className="text-[10px] tracking-tight leading-none mt-1">
                  {tab.label}
                </span>
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-0.5 shadow-sm shadow-emerald-400/50" />
                )}
              </button>
            );
          })}

          {/* 5th button: "More" Drawer Trigger */}
          <button
            type="button"
            onClick={() => setIsMoreDrawerOpen(true)}
            className={clsx(
              "relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 cursor-pointer min-h-[48px] active:scale-95",
              isSecondaryActive || isMoreDrawerOpen
                ? "text-emerald-400 font-semibold bg-emerald-500/10"
                : "text-[#71717A] hover:text-[#D4D4D8] active:bg-[#18181B]"
            )}
          >
            <Layers className={clsx("w-5 h-5 transition-transform duration-200", (isSecondaryActive || isMoreDrawerOpen) && "scale-110 text-emerald-400")} />
            <span className="text-[10px] tracking-tight leading-none mt-1 truncate max-w-[58px]">
              {isSecondaryActive && activeSecondaryTab ? activeSecondaryTab.label.split(' ')[0] : 'More'}
            </span>
            {isSecondaryActive ? (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-0.5 shadow-sm shadow-emerald-400/50" />
            ) : (
              <span className="w-1 h-1 rounded-full bg-zinc-600 mt-0.5" />
            )}
          </button>
        </div>
      </nav>

      {/* "More" Bottom Sheet Drawer */}
      <AnimatePresence>
        {isMoreDrawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMoreDrawerOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />

            {/* Bottom Sheet Modal Container */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative w-full bg-[#121215] border-t border-[#27272A] rounded-t-3xl p-5 pb-[max(env(safe-area-inset-bottom),24px)] shadow-2xl z-10 max-h-[85vh] overflow-y-auto"
            >
              {/* Drag Handle Bar Affordance */}
              <div className="w-12 h-1.5 bg-[#3F3F46] rounded-full mx-auto mb-4 opacity-80" />

              <div className="flex items-center justify-between pb-3.5 border-b border-[#27272A] mb-4">
                <div>
                  <h3 className="text-base font-bold text-[#F4F4F5] tracking-tight">More Sections & Tools</h3>
                  <p className="text-xs text-[#71717A]">Quick navigation and finance controls</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMoreDrawerOpen(false)}
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#A1A1AA] hover:text-white bg-[#18181B] border border-[#27272A] transition-colors"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Secondary Tabs Grid */}
              <div className="space-y-2 mb-6">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A] px-1">
                  Additional Dashboards
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableSecondaryTabs.map((sec) => {
                    const isTabActive = activeTab === sec.id;
                    const SecIcon = sec.icon;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => handleSelectTab(sec.id)}
                        className={clsx(
                          "w-full p-3 rounded-2xl border transition-all text-left flex items-center justify-between min-h-[56px] active:scale-[0.98]",
                          isTabActive
                            ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-300"
                            : "bg-[#18181B] border-[#27272A] text-[#F4F4F5] hover:bg-[#202024]"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={clsx(
                              "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border",
                              isTabActive
                                ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400"
                                : "bg-[#27272A]/50 border-[#3F3F46]/50 text-[#A1A1AA]"
                            )}
                          >
                            <SecIcon className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-sm font-semibold leading-tight">{sec.label}</div>
                            <div className="text-[11px] text-[#71717A] mt-0.5">{sec.desc}</div>
                          </div>
                        </div>
                        {isTabActive ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#71717A] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Actions & Settings Drawer Section */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A] px-1">
                  Settings & Data Feeds
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {/* Bank Feeds & Sync */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreDrawerOpen(false);
                      onOpenSyncModal();
                    }}
                    className="w-full p-3 rounded-2xl border border-[#27272A] bg-[#18181B] hover:bg-[#202024] text-left flex items-center justify-between min-h-[56px] active:scale-[0.98] transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                        <RefreshCw className={clsx("w-5 h-5", isSyncing && "animate-spin")} />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white leading-tight">SimpleFIN Bank Feeds</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          {isSimpleFinConnected ? 'Connected · Live Sync Ready' : 'Configure Bridge & Sync'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={clsx(
                        "text-[11px] font-medium px-2 py-0.5 rounded-full border",
                        isSimpleFinConnected
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-red-500/10 border-red-500/30 text-red-300"
                      )}
                    >
                      {isSimpleFinConnected ? 'Connected' : 'Setup'}
                    </span>
                  </button>

                  {/* Linked Accounts */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreDrawerOpen(false);
                      onOpenCategorizationModal();
                    }}
                    className="w-full p-3 rounded-2xl border border-[#27272A] bg-[#18181B] hover:bg-[#202024] text-left flex items-center justify-between min-h-[56px] active:scale-[0.98] transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                        <Sliders className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white leading-tight">Linked Accounts</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          Manage ownership, rename & toggle visibility ({accountCount})
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#71717A] shrink-0" />
                  </button>

                  {/* Smart Rules */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreDrawerOpen(false);
                      onOpenSmartRulesModal();
                    }}
                    className="w-full p-3 rounded-2xl border border-[#27272A] bg-[#18181B] hover:bg-[#202024] text-left flex items-center justify-between min-h-[56px] active:scale-[0.98] transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white leading-tight">Smart Rules</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">Automatic merchant category matching</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#71717A] shrink-0" />
                  </button>

                  {/* Customize Layout */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreDrawerOpen(false);
                      onToggleLayoutMode();
                    }}
                    className={clsx(
                      "w-full p-3 rounded-2xl border text-left flex items-center justify-between min-h-[56px] active:scale-[0.98] transition-all",
                      isEditLayoutMode
                        ? "bg-blue-600/20 border-blue-500/50 text-white"
                        : "border-[#27272A] bg-[#18181B] hover:bg-[#202024] text-white"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={clsx(
                          "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border",
                          isEditLayoutMode
                            ? "bg-blue-500 text-white border-blue-400"
                            : "bg-[#27272A]/50 border-[#3F3F46]/50 text-[#A1A1AA]"
                        )}
                      >
                        <Settings className={clsx("w-5 h-5", isEditLayoutMode && "rotate-90 text-white")} />
                      </div>
                      <div>
                        <div className="text-sm font-semibold leading-tight">Customize Dashboard</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          {isEditLayoutMode ? 'Editing Mode is ON (tap to lock)' : 'Reorder, resize & hide cards'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={clsx(
                        "text-[11px] font-medium px-2 py-0.5 rounded-full border",
                        isEditLayoutMode
                          ? "bg-blue-500/20 border-blue-400 text-blue-300 font-bold"
                          : "bg-zinc-800 border-zinc-700 text-zinc-400"
                      )}
                    >
                      {isEditLayoutMode ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Install App: only shown when settings is toggled on */}
                  {isEditLayoutMode && (
                    <div className="p-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between min-h-[56px] transition-all">
                      <div>
                        <div className="text-sm font-semibold text-emerald-400 leading-tight">Install App</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">Android APK, GitHub OTA or Web App</div>
                      </div>
                      <PWAInstallButton variant="full" />
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
