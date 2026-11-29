import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import {
  Wallet, CreditCard, Building2, PieChart, ChevronDown, ChevronUp,
  ExternalLink, ShieldCheck, PiggyBank, LineChart, Landmark, Users, User,
  ArrowUpRight, Search, Sliders, Eye, Sparkles, X, CheckCircle2, TrendingUp, TrendingDown, Home,
  Settings2, RefreshCw
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass } from '../../layoutConfig';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { getAccountCategory, isAssetAccount, isLiabilityAccount, CATEGORY_LABELS, OWNERSHIP_CONFIG, AccountOwnership, AccountClassificationMap } from '../../lib/accountClassification';
import { loadRentalProperties, loadMaintenanceExpenses } from '../../lib/rentalStorage';
import { makeCurrencyAxisFormatter, useStableGradientId } from '../../lib/chartPlottingUtils';
import { RentalProperty, MaintenanceExpense } from '../../types/rental';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { useChartReplayWave } from '../../lib/motionConfig';

function formatCompactSignedCurrency(val: number): string {
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  return `${sign}$${(abs / 1_000).toFixed(1)}k`;
}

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
  isSimpleFinConnected?: boolean;
  customTitles?: Record<string, string>;
  rentalProperties?: RentalProperty[];
  rentalExpenses?: MaintenanceExpense[];
  classifications?: AccountClassificationMap;
}

// Demo fallback data when no live bank accounts are connected
const DEMO_ASSET_ACCOUNTS = [
  { id: 'demo_a1', name: 'Chase Premier Checking', orgName: 'Chase', balance: 12400, type: 'checking', category: 'cash', ownership: 'joint' },
  { id: 'demo_a2', name: 'Ally High-Yield Savings', orgName: 'Ally Bank', balance: 28500, type: 'savings', category: 'cash', ownership: 'joint' },
  { id: 'demo_a3', name: 'Vanguard Taxable Brokerage', orgName: 'Vanguard', balance: 62500, type: 'brokerage', category: 'investment_taxable', ownership: 'saahir' },
  { id: 'demo_a4', name: 'Fidelity Employer 401(k)', orgName: 'Fidelity', balance: 30000, type: '401k', category: 'investment_retirement', ownership: 'saahir' },
  { id: 'demo_a5', name: 'Vanguard Roth IRA', orgName: 'Vanguard', balance: 14100, type: 'roth_ira', category: 'investment_retirement', ownership: 'yasmeen' },
];

const DEMO_LIABILITY_ACCOUNTS = [
  { id: 'demo_l1', name: 'Chase Sapphire Reserve', orgName: 'Chase', balance: -1850, type: 'credit', category: 'credit_card', ownership: 'joint' },
  { id: 'demo_l2', name: 'Amex Gold Preferred', orgName: 'American Express', balance: -1150, type: 'credit', category: 'credit_card', ownership: 'saahir' },
  { id: 'demo_l3', name: 'Apartment Monthly Rent', orgName: 'Property Management', balance: -1800, type: 'rent', category: 'rent', ownership: 'joint' },
];

// =========================================================================
// 1. TOTAL ASSETS BREAKDOWN CARD (nw_card_total_assets)
// =========================================================================
export const TotalAssetsBreakdownCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  customTitles = {},
  rentalProperties,
  classifications = {},
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const assetsModalRef = useModalBehavior(isModalOpen, () => setIsModalOpen(false));
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  const hasLiveAccounts = accounts.length > 0 || isSimpleFinConnected;
  const assetAccounts = hasLiveAccounts
    ? accounts.filter((a) => isAssetAccount(a, classifications))
    : DEMO_ASSET_ACCOUNTS;

  // Rental real estate properties
  const rentalPropsList = useMemo(
    () => (rentalProperties !== undefined ? rentalProperties : loadRentalProperties()),
    [rentalProperties]
  );
  const rentalRealEstateTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.estimatedMarketValue) || 0), 0);

  // Split liquid & invested assets into distinct categories strictly matching Cash, Investments, and Retirement tabs:
  const cashAssets = assetAccounts.filter((a) => {
    return getAccountCategory(a, classifications) === 'cash';
  });

  const investmentAssets = assetAccounts.filter((a) => {
    return getAccountCategory(a, classifications) === 'investment_taxable';
  });

  const retirementAssets = assetAccounts.filter((a) => {
    return getAccountCategory(a, classifications) === 'investment_retirement';
  });

  const otherAssets = assetAccounts.filter((a) => {
    const cat = getAccountCategory(a, classifications);
    return cat !== 'cash' && cat !== 'investment_taxable' && cat !== 'investment_retirement';
  });

  const cashTotal = cashAssets.reduce((sum, a) => sum + Number(a.balance), 0);
  const investmentsTotal = investmentAssets.reduce((sum, a) => sum + Number(a.balance), 0);
  const retirementTotal = retirementAssets.reduce((sum, a) => sum + Number(a.balance), 0);
  const otherTotal = otherAssets.reduce((sum, a) => sum + Number(a.balance), 0);

  // Total gross assets including rental property valuation
  const totalAssets = cashTotal + investmentsTotal + retirementTotal + rentalRealEstateTotal + otherTotal;

  const filteredAssetsModal = assetAccounts.filter((a) => {
    const q = searchTerm.toLowerCase();
    return (a.name || '').toLowerCase().includes(q) || (a.orgName || '').toLowerCase().includes(q);
  });

  const filteredRentalsModal = rentalPropsList.filter((p) => {
    const q = searchTerm.toLowerCase();
    return (p.name || '').toLowerCase().includes(q) || (p.address || '').toLowerCase().includes(q) || (p.city || '').toLowerCase().includes(q);
  });

  const totalItemCount = assetAccounts.length + rentalPropsList.length;

  return (
    <>
      <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
        {/* Top Header & Hero Balance */}
        <div className="shrink-0">
          <div className="h-5 sm:h-6 flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs md:text-sm font-medium block truncate text-[var(--pf-ink-sec)]">
              {customTitles['nw_card_total_assets'] || 'Total Assets'}
            </span>
            <button
              onClick={() => setIsModalOpen(true)}
              aria-label="Inspect itemized asset breakdown"
              className="px-2.5 py-1 rounded-full bg-zinc-800/70 hover:bg-zinc-800 text-zinc-300 border border-white/[0.06] text-[10px] font-medium transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
              title="Inspect itemized asset breakdown"
            >
              <Eye className="w-3 h-3 text-zinc-400" />
              <span>{totalItemCount} Assets</span>
            </button>
          </div>
          <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "min-w-0")}>
            <CurrencyDisplay
              value={totalAssets}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)]")}
            />
          </div>
        </div>

        {/* Category Breakdown Progress Bar */}
        {!isH1 && totalAssets > 0 && (
          <div className={clsx("my-2 shrink-0 flex-1 flex flex-col justify-center", isH2 ? "space-y-3" : "space-y-2.5")}>
            <div className="w-full h-2.5 rounded-full bg-zinc-800 overflow-hidden">
              <div className="pf-meter-bar w-full h-full flex gap-0.5">
              {cashTotal > 0 && (
                <div
                  style={{ width: `${(cashTotal / totalAssets) * 100}%` }}
                  className="h-full bg-emerald-500 transition-all"
                  title={`Cash: $${cashTotal.toLocaleString()} (${((cashTotal / totalAssets) * 100).toFixed(1)}%)`}
                />
              )}
              {investmentsTotal > 0 && (
                <div
                  style={{ width: `${(investmentsTotal / totalAssets) * 100}%` }}
                  className="h-full bg-indigo-500 transition-all"
                  title={`Investments: $${investmentsTotal.toLocaleString()} (${((investmentsTotal / totalAssets) * 100).toFixed(1)}%)`}
                />
              )}
              {retirementTotal > 0 && (
                <div
                  style={{ width: `${(retirementTotal / totalAssets) * 100}%` }}
                  className="h-full bg-violet-500 transition-all"
                  title={`Retirement: $${retirementTotal.toLocaleString()} (${((retirementTotal / totalAssets) * 100).toFixed(1)}%)`}
                />
              )}
              {rentalRealEstateTotal > 0 && (
                <div
                  style={{ width: `${(rentalRealEstateTotal / totalAssets) * 100}%` }}
                  className="h-full bg-sky-500 transition-all"
                  title={`Rentals / Real Estate: $${rentalRealEstateTotal.toLocaleString()} (${((rentalRealEstateTotal / totalAssets) * 100).toFixed(1)}%)`}
                />
              )}
              {otherTotal > 0 && (
                <div
                  style={{ width: `${(otherTotal / totalAssets) * 100}%` }}
                  className="h-full bg-teal-500 transition-all"
                  title={`Other: $${otherTotal.toLocaleString()} (${((otherTotal / totalAssets) * 100).toFixed(1)}%)`}
                />
              )}
              </div>
            </div>

            {/* Category Legend Underneath - Clean hairline-separated columns instead of nested boxes */}
            <div
              className={clsx(
                "grid pt-1 w-full",
                otherTotal > 0 && isH2 ? "grid-cols-3 xl:grid-cols-5 gap-x-2 gap-y-1.5" : "grid-cols-2 xl:grid-cols-4 gap-x-3 gap-y-2"
              )}
            >
              {cashTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Cash</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((cashTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${(cashTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {investmentsTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Investments</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((investmentsTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${(investmentsTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {retirementTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-violet-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Retirement</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((retirementTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${(retirementTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {rentalRealEstateTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Rentals</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((rentalRealEstateTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${(rentalRealEstateTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {otherTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Other</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((otherTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${(otherTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Itemized Accounts List */}
        {isH1 ? (
          <div className="text-[11px] text-[#A1A1AA] truncate flex items-center justify-between mt-auto">
            <span>{totalItemCount} Asset Items (incl. Real Estate)</span>
            <button
              onClick={() => setIsModalOpen(true)}
              className="text-zinc-300 hover:text-[#F4F4F5] cursor-pointer font-medium"
            >
              View Breakdown
            </button>
          </div>
        ) : isH2 ? null : (
          <div className="pt-2 border-t border-white/[0.06] flex-1 min-h-0 overflow-hidden divide-y divide-white/[0.05] pr-0.5">
            {rentalPropsList.slice(0, 1).map((p) => {
              const val = Number(p.estimatedMarketValue);
              const pct = totalAssets > 0 ? (val / totalAssets) * 100 : 0;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between py-2 px-1 hover:bg-white/[0.02] transition-all text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <Home className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="font-medium text-[#F4F4F5] truncate">{p.name}</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                        Real Estate
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      <span>{p.address}</span>
                      <span>·</span>
                      <span className="tabular-nums">{pct.toFixed(1)}% of assets</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="tabular-nums font-semibold text-[#F4F4F5] block">
                      ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              );
            })}

            {assetAccounts.slice(0, cardHeight === 3 ? 2 : 5).map((acc) => {
              const bal = Number(acc.balance);
              const pct = totalAssets > 0 ? (bal / totalAssets) * 100 : 0;
              const own = (acc.ownership || 'joint') as AccountOwnership;
              const ownConfig = OWNERSHIP_CONFIG[own] || OWNERSHIP_CONFIG.joint;

              return (
                <div
                  key={acc.id}
                  className="flex items-center justify-between py-2 px-1 hover:bg-white/[0.02] transition-all text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-[#F4F4F5] truncate">{acc.name}</span>
                      {acc.ownership && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                          {ownConfig.label}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      {acc.orgName && <span>{acc.orgName}</span>}
                      <span>·</span>
                      <span className="tabular-nums">{pct.toFixed(1)}% of total</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="tabular-nums font-semibold text-[#F4F4F5] block">
                      ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Itemized Asset Accounts Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isModalOpen && (
            <div
              className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6"
              onClick={() => setIsModalOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Total Assets Itemized Breakdown"
            >
              <motion.div
                ref={assetsModalRef}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-[#18181B] border border-[#27272A] rounded-2xl w-[96vw] max-w-3xl p-5 sm:p-7 shadow-2xl relative text-[#F4F4F5] flex flex-col max-h-[88vh]"
              >
                <button
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close modal"
                  className="absolute top-5 right-5 text-[#A1A1AA] hover:text-[#F4F4F5] p-2 rounded-xl hover:bg-[#27272A] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

              <div className="flex items-center gap-3.5 mb-5 pb-4 border-b border-[#27272A] pr-10">
                <div className="w-10 h-10 rounded-xl bg-zinc-800/60 border border-white/[0.06] flex items-center justify-center text-zinc-300 shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2 flex-wrap">
                    <span>Total Assets Itemized Breakdown</span>
                    <span className="text-xs tabular-nums font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                      ${totalAssets.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </h2>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {totalItemCount} asset holdings across liquid depository accounts, investments, and rental real estate.
                  </p>
                </div>
              </div>

              {/* Search filter */}
              <div className="mb-4">
                <input
                  type="text"
                  aria-label="Filter asset holdings"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter asset holdings by name, property, or institution..."
                  className="w-full px-4 py-2 bg-[#121214] border border-[#27272A] rounded-xl text-xs text-[#F4F4F5] focus:outline-none focus:border-zinc-500"
                />
              </div>

              {/* Itemized List */}
              <div className="overflow-y-auto flex-1 divide-y divide-white/[0.06] pr-1 card-scroll-container">
                {filteredRentalsModal.map((p) => {
                  const val = Number(p.estimatedMarketValue);
                  const pct = totalAssets > 0 ? (val / totalAssets) * 100 : 0;
                  return (
                    <div
                      key={p.id}
                      className="py-3.5 px-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <Home className="w-4 h-4 text-zinc-400 shrink-0" />
                          <span className="font-semibold text-sm text-[#F4F4F5] truncate">{p.name}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                            Real Estate Asset
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-zinc-400 text-[11px] flex-wrap">
                          <span>{p.address}, {p.city} {p.state}</span>
                          <span>·</span>
                          <span>{p.propertyType.replace('_', ' ').toUpperCase()}</span>
                          <span>·</span>
                          <span className="tabular-nums text-zinc-300 font-medium">{pct.toFixed(1)}% of total net assets</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="tabular-nums font-semibold text-[#F4F4F5] text-sm block">
                          ${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-medium">Estimated Market Value</span>
                      </div>
                    </div>
                  );
                })}

                {filteredAssetsModal.map((acc) => {
                  const bal = Number(acc.balance);
                  const pct = totalAssets > 0 ? (bal / totalAssets) * 100 : 0;
                  const cat = getAccountCategory(acc);
                  const catLabel = CATEGORY_LABELS[cat]?.label || 'Asset';
                  const own = (acc.ownership || 'joint') as AccountOwnership;
                  const ownConfig = OWNERSHIP_CONFIG[own] || OWNERSHIP_CONFIG.joint;

                  return (
                    <div
                      key={acc.id}
                      className="py-3.5 px-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-[#F4F4F5] truncate">{acc.name}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                            {ownConfig.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                          {acc.orgName && <span>{acc.orgName}</span>}
                          <span>·</span>
                          <span>{catLabel}</span>
                          <span>·</span>
                          <span className="tabular-nums text-zinc-300 font-medium">{pct.toFixed(1)}% of assets</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="tabular-nums font-semibold text-[#F4F4F5] text-sm block">
                          ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#27272A] mt-4 flex items-center justify-between text-xs text-zinc-400">
                <span>{filteredAssetsModal.length + filteredRentalsModal.length} holdings listed</span>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2 bg-zinc-800 hover:bg-zinc-700 text-[#F4F4F5] font-medium rounded-xl transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body
      )}
    </>
  );
};

// =========================================================================
// 2. TOTAL LIABILITIES BREAKDOWN CARD (nw_card_total_liabilities)
// =========================================================================
export const TotalLiabilitiesBreakdownCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  customTitles = {},
  rentalProperties,
  rentalExpenses,
  classifications = {},
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const liabilitiesModalRef = useModalBehavior(isModalOpen, () => setIsModalOpen(false));
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  const hasLiveAccounts = accounts.length > 0 || isSimpleFinConnected;
  const liabilityAccounts = hasLiveAccounts
    ? accounts.filter((a) => {
        if (!isLiabilityAccount(a, classifications)) return false;
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        const resolvedCat = getAccountCategory(a, classifications);
        // Remove loans and personal mortgages per previous customization
        if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt') {
          return false;
        }
        return true;
      })
    : DEMO_LIABILITY_ACCOUNTS;

  const rentalPropsList = useMemo(
    () => (rentalProperties !== undefined ? rentalProperties : loadRentalProperties()),
    [rentalProperties]
  );

  const rentalPropsWithDebt = rentalPropsList.filter((p) => (Number(p.mortgageBalance) || 0) > 0);
  const rentalLiabilitiesTotal = rentalPropsWithDebt.reduce((sum, p) => sum + (Number(p.mortgageBalance) || 0), 0);

  const rentLiabilities = liabilityAccounts.filter((a) => {
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    const c = (a.category || '').toLowerCase();
    return t.includes('rent') || n.includes('rent') || c.includes('rent') || t.includes('lease') || n.includes('lease');
  });
  const creditCards = liabilityAccounts.filter((a) => {
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    const c = (a.category || '').toLowerCase();
    const resolvedCat = getAccountCategory(a, classifications);
    return !rentLiabilities.includes(a) && (resolvedCat === 'credit_card' || t.includes('credit') || n.includes('card') || n.includes('visa') || n.includes('amex') || n.includes('mastercard') || c === 'credit_card');
  });
  const otherLiabilities = liabilityAccounts.filter((a) => !creditCards.includes(a) && !rentLiabilities.includes(a));

  const creditTotal = Math.abs(creditCards.reduce((sum, a) => sum + Math.abs(Number(a.balance)), 0));
  const rentTotal = Math.abs(rentLiabilities.reduce((sum, a) => sum + Math.abs(Number(a.balance)), 0));
  const otherTotal = Math.abs(otherLiabilities.reduce((sum, a) => sum + Math.abs(Number(a.balance)), 0));

  const totalLiabilities = creditTotal + rentTotal + rentalLiabilitiesTotal + otherTotal;

  const filteredLiabilitiesModal = liabilityAccounts.filter((a) => {
    const q = searchTerm.toLowerCase();
    return (a.name || '').toLowerCase().includes(q) || (a.orgName || '').toLowerCase().includes(q);
  });

  const totalDebtsCount = liabilityAccounts.length + rentalPropsWithDebt.length;

  return (
    <>
      <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
        {/* Top Header & Hero Balance */}
        <div className="shrink-0">
          <div className="h-5 sm:h-6 flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs md:text-sm font-medium block truncate text-[var(--pf-ink-sec)]">
              {customTitles['nw_card_total_liabilities'] || 'Total Liabilities'}
            </span>
            <button
              onClick={() => setIsModalOpen(true)}
              aria-label="Inspect itemized liabilities breakdown"
              className="px-2.5 py-1 rounded-full bg-zinc-800/70 hover:bg-zinc-800 text-zinc-300 border border-white/[0.06] text-[10px] font-medium transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
              title="Inspect itemized liabilities breakdown"
            >
              <Eye className="w-3 h-3 text-zinc-400" />
              <span>{totalDebtsCount} Debts</span>
            </button>
          </div>
          <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "min-w-0")}>
            <CurrencyDisplay
              value={totalLiabilities > 0 ? -totalLiabilities : 0}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-[var(--pf-ink)]")}
            />
          </div>
        </div>

        {/* Subcategories progress bar */}
        {!isH1 && totalLiabilities > 0 && (
          <div className={clsx("my-2 shrink-0 flex-1 flex flex-col justify-center", isH2 ? "space-y-3" : "space-y-2.5")}>
            <div className="w-full h-2.5 rounded-full bg-zinc-800 overflow-hidden">
              <div className="pf-meter-bar w-full h-full flex gap-0.5">
              {creditTotal > 0 && (
                <div
                  style={{ width: `${(creditTotal / totalLiabilities) * 100}%` }}
                  className="h-full bg-amber-500 transition-all"
                  title={`Credit Cards: $${creditTotal.toLocaleString()} (${((creditTotal / totalLiabilities) * 100).toFixed(1)}%)`}
                />
              )}
              {rentTotal > 0 && (
                <div
                  style={{ width: `${(rentTotal / totalLiabilities) * 100}%` }}
                  className="h-full bg-rose-500 transition-all"
                  title={`Personal Rent: $${rentTotal.toLocaleString()} (${((rentTotal / totalLiabilities) * 100).toFixed(1)}%)`}
                />
              )}
              {rentalLiabilitiesTotal > 0 && (
                <div
                  style={{ width: `${(rentalLiabilitiesTotal / totalLiabilities) * 100}%` }}
                  className="h-full bg-violet-500 transition-all"
                  title={`Rental Property Expenses: $${rentalLiabilitiesTotal.toLocaleString()} (${((rentalLiabilitiesTotal / totalLiabilities) * 100).toFixed(1)}%)`}
                />
              )}
              {otherTotal > 0 && (
                <div
                  style={{ width: `${(otherTotal / totalLiabilities) * 100}%` }}
                  className="h-full bg-zinc-500 transition-all"
                  title={`Other: $${otherTotal.toLocaleString()} (${((otherTotal / totalLiabilities) * 100).toFixed(1)}%)`}
                />
              )}
              </div>
            </div>

            {/* Category Legend Underneath */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-x-3 gap-y-2 pt-1 w-full">
              {creditTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Credit Cards</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((creditTotal / totalLiabilities) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${creditTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              )}

              {rentTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Rent</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((rentTotal / totalLiabilities) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${rentTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              )}

              {rentalLiabilitiesTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-violet-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Rental Debt</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((rentalLiabilitiesTotal / totalLiabilities) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${rentalLiabilitiesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              )}

              {otherTotal > 0 && (
                <div className="flex items-start gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-zinc-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-zinc-400 truncate">Other</span>
                      <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">{((otherTotal / totalLiabilities) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#F4F4F5] text-xs sm:text-sm block truncate mt-0.5">
                      ${otherTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Itemized Accounts List */}
        {isH1 ? (
          <div className="text-[11px] text-[#A1A1AA] truncate flex items-center justify-between mt-auto">
            <span>{totalDebtsCount} Liabilities</span>
            <button
              onClick={() => setIsModalOpen(true)}
              className="text-zinc-300 hover:text-[#F4F4F5] cursor-pointer font-medium"
            >
              View Breakdown
            </button>
          </div>
        ) : isH2 ? null : (
          <div className="pt-2 border-t border-white/[0.06] flex-1 min-h-0 overflow-hidden divide-y divide-white/[0.05] pr-0.5">
            {rentalPropsWithDebt.slice(0, 1).map((p) => {
              const debtAmt = Number(p.mortgageBalance) || 0;
              const pct = totalLiabilities > 0 ? (debtAmt / totalLiabilities) * 100 : 0;
              return (
                <div
                  key={`rental-debt-${p.id}`}
                  className="flex items-center justify-between py-2 px-1 hover:bg-white/[0.02] transition-all text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="font-medium text-[#F4F4F5] truncate">{p.name}</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                        Rental Mortgage
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      <span>{p.city}, {p.state}</span>
                      <span>·</span>
                      <span className="tabular-nums">{pct.toFixed(1)}% of liabilities</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="tabular-nums font-semibold text-[#F4F4F5] block">
                      -${debtAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              );
            })}

            {liabilityAccounts.slice(0, cardHeight === 3 ? 2 : 5).map((acc) => {
              const bal = Math.abs(Number(acc.balance));
              const pct = totalLiabilities > 0 ? (bal / totalLiabilities) * 100 : 0;
              const own = (acc.ownership || 'joint') as AccountOwnership;
              const ownConfig = OWNERSHIP_CONFIG[own] || OWNERSHIP_CONFIG.joint;

              return (
                <div
                  key={acc.id}
                  className="flex items-center justify-between py-2 px-1 hover:bg-white/[0.02] transition-all text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-[#F4F4F5] truncate">{acc.name}</span>
                      {acc.ownership && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                          {ownConfig.label}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      {acc.orgName && <span>{acc.orgName}</span>}
                      <span>·</span>
                      <span className="tabular-nums">{pct.toFixed(1)}% of total</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="tabular-nums font-semibold text-[#F4F4F5] block">
                      -${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Itemized Liabilities Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isModalOpen && (
            <div
              className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6"
              onClick={() => setIsModalOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Total Liabilities Itemized Breakdown"
            >
              <motion.div
                ref={liabilitiesModalRef}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-[#18181B] border border-[#27272A] rounded-2xl w-[96vw] max-w-3xl p-5 sm:p-7 shadow-2xl relative text-[#F4F4F5] flex flex-col max-h-[88vh]"
              >
                <button
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close modal"
                  className="absolute top-5 right-5 text-[#A1A1AA] hover:text-[#F4F4F5] p-2 rounded-xl hover:bg-[#27272A] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

              <div className="flex items-center gap-3.5 mb-5 pb-4 border-b border-[#27272A] pr-10">
                <div className="w-10 h-10 rounded-xl bg-zinc-800/60 border border-white/[0.06] flex items-center justify-center text-zinc-300 shrink-0">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2 flex-wrap">
                    <span>Total Liabilities Itemized Breakdown</span>
                    <span className="text-xs tabular-nums font-semibold text-rose-400 bg-rose-500/10 px-2.5 py-0.5 rounded-full border border-rose-500/20">
                      -${totalLiabilities.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </h2>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {totalDebtsCount} liability accounts and obligations forming your total debt & recurring property liabilities.
                  </p>
                </div>
              </div>

              {/* Search filter */}
              <div className="mb-4">
                <input
                  type="text"
                  aria-label="Filter liability accounts"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter liability accounts by name, property, or institution..."
                  className="w-full px-4 py-2 bg-[#121214] border border-[#27272A] rounded-xl text-xs text-[#F4F4F5] focus:outline-none focus:border-zinc-500"
                />
              </div>

              {/* Itemized List */}
              <div className="overflow-y-auto flex-1 divide-y divide-white/[0.06] pr-1">
                {rentalPropsWithDebt.map((p) => {
                  const debtAmt = Number(p.mortgageBalance) || 0;
                  const pct = totalLiabilities > 0 ? (debtAmt / totalLiabilities) * 100 : 0;
                  return (
                    <div
                      key={p.id}
                      className="py-3.5 px-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-[#F4F4F5] truncate">{p.name} - Mortgage Balance</span>
                          <span className="text-[10px] px-2 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                            Rental Mortgage
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                          <span>{p.city}, {p.state}</span>
                          <span>·</span>
                          <span className="tabular-nums text-zinc-300 font-medium">{pct.toFixed(1)}% of liabilities</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="tabular-nums font-semibold text-[#F4F4F5] text-sm block">
                          -${debtAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {filteredLiabilitiesModal.map((acc) => {
                  const bal = Math.abs(Number(acc.balance));
                  const pct = totalLiabilities > 0 ? (bal / totalLiabilities) * 100 : 0;
                  const own = (acc.ownership || 'joint') as AccountOwnership;
                  const ownConfig = OWNERSHIP_CONFIG[own] || OWNERSHIP_CONFIG.joint;

                  return (
                    <div
                      key={acc.id}
                      className="py-3.5 px-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-[#F4F4F5] truncate">{acc.name}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                            {ownConfig.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                          {acc.orgName && <span>{acc.orgName}</span>}
                          <span>·</span>
                          <span className="capitalize">{acc.type || 'Liability'}</span>
                          <span>·</span>
                          <span className="tabular-nums text-zinc-300 font-medium">{pct.toFixed(1)}% of liabilities</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="tabular-nums font-semibold text-[#F4F4F5] text-sm block">
                          -${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#27272A] mt-4 flex items-center justify-between text-xs text-zinc-400">
                <span>{filteredLiabilitiesModal.length + rentalPropsWithDebt.length} obligations listed</span>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2 bg-zinc-800 hover:bg-zinc-700 text-[#F4F4F5] font-medium rounded-xl transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body
      )}
    </>
  );
};

// =========================================================================
// 3. NET WORTH PROJECTION CARD (nw_projection_10yr)
// =========================================================================
export interface NetWorthProjectionCardProps extends CardProps {
  computedNetWorth?: number;
  computedTotalAssets?: number;
  computedTotalLiabilities?: number;
}

export const NetWorthProjectionCard: React.FC<NetWorthProjectionCardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  customTitles = {},
  rentalProperties,
  rentalExpenses,
  classifications = {},
  computedNetWorth,
  computedTotalAssets,
  computedTotalLiabilities,
}) => {
  const [horizonYears, setHorizonYears] = useState<number>(10);
  const [cagrRate, setCagrRate] = useState<number>(0.07);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(1000);
  const [showConfig, setShowConfig] = useState<boolean>(false);

  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  const hasLiveAccounts = accounts.length > 0 || isSimpleFinConnected;
  const assetAccounts = hasLiveAccounts
    ? accounts.filter((a) => isAssetAccount(a, classifications))
    : DEMO_ASSET_ACCOUNTS;

  const rentalPropsList = useMemo(
    () => (rentalProperties !== undefined ? rentalProperties : loadRentalProperties()),
    [rentalProperties]
  );
  const rentalRealEstateTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.estimatedMarketValue) || 0), 0);

  const liveAssetsTotal = assetAccounts.reduce((sum, a) => sum + Number(a.balance), 0) + rentalRealEstateTotal;

  const liabilityAccounts = hasLiveAccounts
    ? accounts.filter((a) => {
        if (!isLiabilityAccount(a, classifications)) return false;
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        const resolvedCat = getAccountCategory(a, classifications);
        if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt') {
          return false;
        }
        return true;
      })
    : DEMO_LIABILITY_ACCOUNTS;

  const rentalLiabilitiesTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.mortgageBalance) || 0), 0);

  const liveLiabilitiesTotal = liabilityAccounts.reduce((sum, a) => sum + Math.abs(Number(a.balance)), 0) + rentalLiabilitiesTotal;

  const exactNetWorth = computedNetWorth !== undefined
    ? computedNetWorth
    : (liveAssetsTotal - liveLiabilitiesTotal);

  const currentYear = new Date().getFullYear();
  const monthlyRate = Math.pow(1 + cagrRate, 1 / 12) - 1;

  const dynamicProjectionData: { year: number; value: number; gain: number; contributed: number }[] = [];
  let runningVal = exactNetWorth;
  let runningContributed = 0;

  for (let i = 0; i <= horizonYears; i++) {
    const yr = currentYear + i;
    const investmentGainExact = Math.max(0, runningVal - exactNetWorth - runningContributed);
    dynamicProjectionData.push({
      year: yr,
      value: Math.round(runningVal),
      gain: Math.round(investmentGainExact),
      contributed: Math.round(runningContributed),
    });
    if (i < horizonYears) {
      for (let m = 0; m < 12; m++) {
        runningVal = runningVal * (1 + monthlyRate) + monthlyContribution;
      }
      runningContributed += monthlyContribution * 12;
    }
  }

  const midpointIndex = Math.floor(horizonYears / 2);
  const midpointVal = dynamicProjectionData[midpointIndex]?.value || Math.round(exactNetWorth * 1.4);
  const terminalValExact = runningVal;
  const terminalVal = Math.round(terminalValExact);
  const totalGainPct = exactNetWorth > 0
    ? Math.round(((terminalValExact - exactNetWorth) / exactNetWorth) * 100)
    : 100;
  const totalGainDollar = Math.max(0, Math.round(terminalValExact - exactNetWorth));

  const nwProjGradId = useStableGradientId('nwProjGradUnified');
  const chartReplayWave = useChartReplayWave(`${horizonYears}|${cagrRate}|${monthlyContribution}`);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      {/* Top Header: Clean 2-row layout (1-row at H1) to prevent subtitle squeezing and badge clipping */}
      <div className={clsx("flex flex-col shrink-0 min-w-0", isH1 ? "gap-0 mb-1" : "gap-1.5 mb-1.5")}>
        {/* Row 1: Title + Current NW pill | Projected Gain pill */}
        <div className={clsx("flex items-center justify-between gap-2 min-w-0", isH1 && "h-5 sm:h-6")}>
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-semibold text-sm sm:text-base text-[#F4F4F5] truncate">
              {customTitles['nw_projection_10yr'] || `${horizonYears}-Year Net Worth Projection`}
            </h2>
            <span className="hidden xl:inline-flex text-[10px] tabular-nums px-2 py-0.5 rounded-full bg-zinc-800/70 text-zinc-300 border border-white/[0.06] font-medium shrink-0 whitespace-nowrap">
              Now: {formatCompactSignedCurrency(exactNetWorth)}
            </span>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 tabular-nums font-medium border border-emerald-500/20 shrink-0 whitespace-nowrap">
            +{totalGainPct}%<span className="hidden sm:inline"> (+${(totalGainDollar / 1000).toFixed(0)}k in {horizonYears}y)</span>
          </span>
        </div>

        {/* Row 2: CAGR subtitle | Horizon Presets + Tune Button (hidden at H1 to preserve vertical budget) */}
        {!isH1 && (
          <div className="flex items-center justify-between gap-2 min-w-0">
            <p className={clsx("text-xs tabular-nums truncate min-w-0", THEME.textSecondary)}>
              {(cagrRate * 100).toFixed(0)}% <span className="hidden sm:inline">annual </span>CAGR<span className="hidden sm:inline"> + ${monthlyContribution.toLocaleString()}/mo additions</span>
            </p>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Horizon Presets */}
              <div className="flex items-center bg-[#18181B] p-0.5 rounded-lg border border-white/[0.07]">
                {[5, 10, 15, 20].map((yrs) => (
                  <button
                    type="button"
                    key={yrs}
                    onClick={() => setHorizonYears(yrs)}
                    className={clsx(
                      "px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer tabular-nums",
                      horizonYears === yrs
                        ? "bg-zinc-800 text-[#F4F4F5] shadow-sm"
                        : "text-zinc-400 hover:text-[#F4F4F5]"
                    )}
                  >
                    {yrs}Y
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowConfig(!showConfig)}
                aria-label="Adjust Growth Rate and Monthly Savings"
                className={clsx(
                  "p-1.5 rounded-lg border text-xs transition-colors cursor-pointer flex items-center gap-1",
                  showConfig
                    ? "bg-zinc-800 border-white/[0.12] text-[#F4F4F5]"
                    : "bg-[#18181B] border-white/[0.07] text-zinc-400 hover:text-[#F4F4F5]"
                )}
                title="Adjust Growth Rate & Monthly Savings"
              >
                <Sliders className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Parameter Tuning Bar when opened (overlay popover at H2 so chart never collapses) */}
      {showConfig && !isH1 && (
        <motion.div
          initial={{ opacity: 0, y: isH2 ? -4 : 0, height: isH2 ? 'auto' : 0 }}
          animate={{ opacity: 1, y: 0, height: 'auto' }}
          exit={{ opacity: 0, height: isH2 ? 'auto' : 0 }}
          className={clsx(
            "p-2.5 bg-[#18181B]/95 border rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0",
            isH2
              ? "absolute left-3 right-3 top-[68px] z-20 border-white/[0.14] shadow-2xl backdrop-blur-sm"
              : "mb-2 border-white/[0.07]"
          )}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-zinc-400 text-[11px]">Expected CAGR:</span>
            {[0.05, 0.07, 0.08, 0.10].map((rate) => (
              <button
                type="button"
                key={rate}
                onClick={() => setCagrRate(rate)}
                className={clsx(
                  "px-2 py-0.5 rounded text-[11px] font-medium tabular-nums transition-colors cursor-pointer",
                  cagrRate === rate
                    ? "bg-zinc-800 text-[#F4F4F5] border border-white/[0.12]"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-white/[0.06]"
                )}
              >
                {Math.round(rate * 100)}%
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-zinc-400 text-[11px]">Monthly Savings:</span>
            {[0, 500, 1000, 1500, 2000].map((amt) => (
              <button
                type="button"
                key={amt}
                onClick={() => setMonthlyContribution(amt)}
                className={clsx(
                  "px-2 py-0.5 rounded text-[11px] font-medium tabular-nums transition-colors cursor-pointer",
                  monthlyContribution === amt
                    ? "bg-zinc-800 text-[#F4F4F5] border border-white/[0.12]"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-white/[0.06]"
                )}
              >
                ${amt >= 1000 ? `${amt / 1000}k` : amt}/mo
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {isH1 ? (
        /* Height 1 Summary */
        <div className="grid grid-cols-3 divide-x divide-white/[0.06] my-auto text-center py-0.5">
          <div className="px-1.5 min-w-0">
            <span className="text-[10px] leading-tight text-[#A1A1AA] block truncate">Current ({currentYear})</span>
            <span className="text-xs sm:text-sm leading-tight font-semibold text-[#F4F4F5] tabular-nums block mt-0.5">
              {formatCompactSignedCurrency(exactNetWorth)}
            </span>
          </div>
          <div className="px-1.5 min-w-0">
            <span className="text-[10px] leading-tight text-[#A1A1AA] block truncate">Year {midpointIndex} ({currentYear + midpointIndex})</span>
            <span className="text-xs sm:text-sm leading-tight font-semibold text-[#F4F4F5] tabular-nums block mt-0.5">
              {formatCompactSignedCurrency(midpointVal)}
            </span>
          </div>
          <div className="px-1.5 min-w-0">
            <span className="text-[10px] leading-tight text-[#A1A1AA] block truncate">Year {horizonYears} ({currentYear + horizonYears})</span>
            <span className="text-xs sm:text-sm leading-tight font-semibold text-emerald-400 tabular-nums block mt-0.5">
              {formatCompactSignedCurrency(terminalVal)}
            </span>
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 min-h-0 flex flex-col justify-between gap-1">
          <div data-chart-wave={chartReplayWave} className="w-full h-[175px] md:h-auto md:flex-1 md:min-h-0 relative">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <AreaChart data={dynamicProjectionData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={nwProjGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="year"
                  stroke="#27272A"
                  tick={{ fill: '#A1A1AA', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  width={48}
                  stroke="#27272A"
                  tick={{ fill: '#A1A1AA', fontSize: 10 }}
                  tickFormatter={makeCurrencyAxisFormatter(dynamicProjectionData.map((d: any) => d.value))}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#18181B', border: '1px solid #3F3F46', borderRadius: '10px', color: '#F4F4F5', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}
                  itemStyle={{ color: '#10B981' }}
                  formatter={(value: number, name: string, item: any) => [
                    `$${value.toLocaleString()} (+${item.payload.gain > 0 ? '$' + item.payload.gain.toLocaleString() : '$0'} growth)`,
                    'Projected Net Worth'
                  ]}
                  labelFormatter={(label) => `Year ${label} (${Number(label) - currentYear === 0 ? 'Current Baseline' : `${Number(label) - currentYear} yrs from now`})`}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="value"
                  name="Net Worth"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill={`url(#${nwProjGradId})`}
                  dot={false}
                  activeDot={{ r: 4, stroke: '#10B981', strokeWidth: 2, fill: '#18181B' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Milestone Footer */}
          <div className="grid grid-cols-3 divide-x divide-white/[0.06] pt-2 border-t border-white/[0.06] text-center shrink-0 mt-0.5">
            <div className="px-2">
              <span className="text-[10px] text-zinc-400 block font-medium">Current Net Worth</span>
              <span className="text-xs sm:text-sm font-semibold text-[#F4F4F5] tabular-nums">
                {formatCompactSignedCurrency(exactNetWorth)}
              </span>
            </div>
            <div className="px-2">
              <span className="text-[10px] text-zinc-400 block font-medium">{midpointIndex}-Year Milestone</span>
              <span className="text-xs sm:text-sm font-semibold text-[#F4F4F5] tabular-nums">
                {formatCompactSignedCurrency(midpointVal)}
              </span>
            </div>
            <div className="px-2">
              <span className="text-[10px] text-zinc-400 block font-medium">{horizonYears}-Year Target</span>
              <span className="text-xs sm:text-sm font-semibold text-emerald-400 tabular-nums">
                {formatCompactSignedCurrency(terminalVal)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

