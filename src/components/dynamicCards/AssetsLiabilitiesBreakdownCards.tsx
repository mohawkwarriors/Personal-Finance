import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import {
  Wallet, CreditCard, Building2, PieChart, ChevronDown, ChevronUp,
  ExternalLink, ShieldCheck, PiggyBank, LineChart, Landmark, Users, User,
  ArrowUpRight, Search, Sliders, Eye, Sparkles, X, CheckCircle2, TrendingUp, TrendingDown, Home,
  Settings2, RefreshCw
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { getAccountCategory, CATEGORY_LABELS, OWNERSHIP_CONFIG, AccountOwnership } from '../../lib/accountClassification';
import { loadRentalProperties, loadMaintenanceExpenses } from '../../lib/rentalStorage';
import { RentalProperty, MaintenanceExpense } from '../../types/rental';

interface CardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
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
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  customTitles = {},
  rentalProperties,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  const hasLiveAccounts = accounts.length > 0;
  const assetAccounts = hasLiveAccounts
    ? accounts.filter((a) => Number(a.balance) > 0)
    : DEMO_ASSET_ACCOUNTS;

  // Rental real estate properties
  const rentalPropsList = (rentalProperties && rentalProperties.length > 0)
    ? rentalProperties
    : loadRentalProperties();
  const rentalRealEstateTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.estimatedMarketValue) || 0), 0);

  // Split liquid & invested assets into distinct categories: Cash, Investments, Retirement, Rentals, and Other
  const cashAssets = assetAccounts.filter((a) => {
    const cat = getAccountCategory(a);
    const t = (a.type || '').toLowerCase();
    return cat === 'cash' || t === 'checking' || t === 'savings' || t === 'cash';
  });

  const investmentAssets = assetAccounts.filter((a) => {
    const cat = getAccountCategory(a);
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    const isRetirement = cat === 'investment_retirement' || t.includes('401') || t.includes('ira') || t.includes('retire') || t.includes('pension') || n.includes('401') || n.includes('ira') || n.includes('roth');
    return !isRetirement && (cat === 'investment_taxable' || t.includes('brokerage') || t.includes('stock') || t.includes('invest') || n.includes('brokerage') || n.includes('taxable') || n.includes('vanguard') || n.includes('fidelity'));
  });

  const retirementAssets = assetAccounts.filter((a) => {
    const cat = getAccountCategory(a);
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    return cat === 'investment_retirement' || t.includes('401') || t.includes('ira') || t.includes('retire') || t.includes('pension') || n.includes('401') || n.includes('ira') || n.includes('roth');
  });

  const otherAssets = assetAccounts.filter((a) => !cashAssets.includes(a) && !investmentAssets.includes(a) && !retirementAssets.includes(a));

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
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <span className="text-base sm:text-lg font-bold block truncate text-zinc-100 tracking-tight">
              {customTitles['nw_card_total_assets'] || 'Total Assets'}
            </span>
            <div className={clsx(
              isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl",
              "font-bold text-[#10B981] tracking-tight mt-0.5"
            )}>
              ${totalAssets.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-2.5 py-1 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-[#10B981] border border-emerald-500/20 text-[10px] font-semibold transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
            title="Inspect itemized asset breakdown"
          >
            <Eye className="w-3 h-3 text-[#10B981]" />
            <span>{totalItemCount} Assets</span>
          </button>
        </div>

        {/* Category Breakdown Progress Bar with ONLY percentages inside graph */}
        {!isH1 && totalAssets > 0 && (
          <div className={clsx("my-2 shrink-0 flex-1 flex flex-col justify-center", isH2 ? "space-y-2.5" : "space-y-2")}>
            {/* Progress Bar with only percentage numbers inside */}
            <div className={clsx("w-full bg-[#27272A] overflow-hidden flex gap-0.5 shadow-inner", isH2 ? "h-9 sm:h-10 rounded-xl" : "h-7 rounded-lg")}>
              {cashTotal > 0 && (
                <div
                  style={{ width: `${(cashTotal / totalAssets) * 100}%` }}
                  className="h-full bg-emerald-500/90 hover:bg-emerald-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Cash: $${cashTotal.toLocaleString()} (${((cashTotal / totalAssets) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((cashTotal / totalAssets) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
              {investmentsTotal > 0 && (
                <div
                  style={{ width: `${(investmentsTotal / totalAssets) * 100}%` }}
                  className="h-full bg-indigo-500/90 hover:bg-indigo-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Investments: $${investmentsTotal.toLocaleString()} (${((investmentsTotal / totalAssets) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((investmentsTotal / totalAssets) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
              {retirementTotal > 0 && (
                <div
                  style={{ width: `${(retirementTotal / totalAssets) * 100}%` }}
                  className="h-full bg-purple-500/90 hover:bg-purple-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Retirement: $${retirementTotal.toLocaleString()} (${((retirementTotal / totalAssets) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((retirementTotal / totalAssets) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
              {rentalRealEstateTotal > 0 && (
                <div
                  style={{ width: `${(rentalRealEstateTotal / totalAssets) * 100}%` }}
                  className="h-full bg-sky-500/90 hover:bg-sky-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Rentals / Real Estate: $${rentalRealEstateTotal.toLocaleString()} (${((rentalRealEstateTotal / totalAssets) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((rentalRealEstateTotal / totalAssets) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
              {otherTotal > 0 && (
                <div
                  style={{ width: `${(otherTotal / totalAssets) * 100}%` }}
                  className="h-full bg-teal-500/90 hover:bg-teal-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Other: $${otherTotal.toLocaleString()} (${((otherTotal / totalAssets) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((otherTotal / totalAssets) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
            </div>

            {/* Category Cards / Legend Underneath - Titles never get cut off */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 w-full">
              {cashTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0 shadow-sm shadow-emerald-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Cash</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((cashTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
                      ${(cashTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {investmentsTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 shrink-0 shadow-sm shadow-indigo-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Investments</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((investmentsTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
                      ${(investmentsTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {retirementTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-400 shrink-0 shadow-sm shadow-purple-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Retirement</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((retirementTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
                      ${(retirementTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {rentalRealEstateTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shrink-0 shadow-sm shadow-sky-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Rentals</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((rentalRealEstateTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
                      ${(rentalRealEstateTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {otherTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-400 shrink-0 shadow-sm shadow-teal-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Other</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((otherTotal / totalAssets) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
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
              className="text-emerald-400 hover:underline cursor-pointer font-medium"
            >
              View Breakdown
            </button>
          </div>
        ) : isH2 ? null : (
          <div className="pt-2 border-t border-[#27272A]/80 flex-1 min-h-0 overflow-hidden space-y-1.5 pr-0.5">
            {/* Show rental properties first if available */}
            {rentalPropsList.slice(0, 1).map((p) => {
              const val = Number(p.estimatedMarketValue);
              const pct = totalAssets > 0 ? (val / totalAssets) * 100 : 0;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-2 rounded-xl bg-[#18181B]/80 border border-sky-500/20 hover:border-sky-500/40 transition-all text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <Home className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="font-medium text-[#F4F4F5] truncate">{p.name}</span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded border font-semibold shrink-0 bg-sky-500/10 text-sky-400 border-sky-500/30">
                        Rental Real Estate
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      <span>{p.address}</span>
                      <span>·</span>
                      <span className="font-mono">{pct.toFixed(1)}% of assets</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-semibold text-sky-400 block">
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
                  className="flex items-center justify-between p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-[#F4F4F5] truncate">{acc.name}</span>
                      {acc.ownership && (
                        <span className={clsx("text-[9px] px-1.5 py-0.2 rounded border font-semibold shrink-0", ownConfig.badge)}>
                          {ownConfig.label}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      {acc.orgName && <span>{acc.orgName}</span>}
                      <span>·</span>
                      <span className="font-mono">{pct.toFixed(1)}% of total</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-semibold text-emerald-400 block">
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
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-[#18181B] border border-[#27272A] rounded-2xl w-[96vw] max-w-3xl p-5 sm:p-7 shadow-2xl relative text-[#F4F4F5] flex flex-col max-h-[88vh]"
            >
              <button
                onClick={() => setIsModalOpen(false)}
                className="absolute top-5 right-5 text-[#A1A1AA] hover:text-[#F4F4F5] p-2 rounded-xl hover:bg-[#27272A] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3.5 mb-5 pb-4 border-b border-[#27272A] pr-10">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold tracking-tight flex items-center gap-2 flex-wrap">
                    <span>Total Assets Itemized Breakdown</span>
                    <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                      ${totalAssets.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {totalItemCount} asset holdings across liquid depository accounts, investments, and rental real estate.
                  </p>
                </div>
              </div>

              {/* Search filter */}
              <div className="mb-4">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter asset holdings by name, property, or institution..."
                  className="w-full px-4 py-2 bg-[#121214] border border-[#27272A] rounded-xl text-xs text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Itemized List */}
              <div className="overflow-y-auto flex-1 space-y-2 pr-1">
                {/* Rental Properties */}
                {filteredRentalsModal.map((p) => {
                  const val = Number(p.estimatedMarketValue);
                  const pct = totalAssets > 0 ? (val / totalAssets) * 100 : 0;
                  return (
                    <div
                      key={p.id}
                      className="p-3.5 bg-[#121214] border border-sky-500/30 rounded-xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <Home className="w-4 h-4 text-sky-400 shrink-0" />
                          <span className="font-semibold text-sm text-white truncate">{p.name}</span>
                          <span className="text-[10px] px-2 py-0.2 rounded border font-semibold shrink-0 bg-sky-500/10 text-sky-400 border-sky-500/30">
                            Real Estate Asset
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-zinc-400 text-[11px] flex-wrap">
                          <span className="bg-[#18181B] px-2 py-0.5 rounded border border-[#27272A] text-zinc-300 font-medium">{p.address}, {p.city} {p.state}</span>
                          <span>{p.propertyType.replace('_', ' ').toUpperCase()}</span>
                          <span>·</span>
                          <span className="font-mono text-sky-400 font-medium">{pct.toFixed(1)}% of total net assets</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-sky-400 text-sm block">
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
                      className="p-3.5 bg-[#121214] border border-[#27272A] rounded-xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-white truncate">{acc.name}</span>
                          <span className={clsx("text-[10px] px-2 py-0.2 rounded border font-semibold shrink-0", ownConfig.badge)}>
                            {ownConfig.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                          {acc.orgName && <span className="bg-[#18181B] px-2 py-0.5 rounded border border-[#27272A] text-zinc-300 font-medium">{acc.orgName}</span>}
                          <span>{catLabel}</span>
                          <span>·</span>
                          <span className="font-mono text-emerald-400 font-medium">{pct.toFixed(1)}% of assets</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-emerald-400 text-sm block">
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
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

// =========================================================================
// 2. TOTAL LIABILITIES BREAKDOWN CARD (nw_card_total_liabilities)
// =========================================================================
export const TotalLiabilitiesBreakdownCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  customTitles = {},
  rentalProperties,
  rentalExpenses,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  const hasLiveAccounts = accounts.length > 0;
  const liabilityAccounts = hasLiveAccounts
    ? accounts.filter((a) => {
        const bal = Number(a.balance);
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        const c = (a.category || '').toLowerCase();
        // Remove loans and personal mortgages per previous customization
        if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage')) {
          return false;
        }
        return bal < 0 || t.includes('credit') || n.includes('card') || t.includes('rent') || n.includes('rent') || c.includes('rent');
      })
    : DEMO_LIABILITY_ACCOUNTS;

  // Rental property expenses & liabilities
  const rentalPropsList = (rentalProperties && rentalProperties.length > 0)
    ? rentalProperties
    : loadRentalProperties();

  // If rental property has mortgage balance debt, count it; otherwise include ongoing monthly property expenses / liabilities
  const rentalMortgagesTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.mortgageBalance) || 0), 0);
  const rentalMonthlyExpensesTotal = rentalPropsList.reduce((sum, p) => {
    const annTax = p.annualPropertyTax !== undefined ? Number(p.annualPropertyTax) : (Number(p.monthlyPropertyTax) || 0) * 12;
    const annIns = p.annualInsurance !== undefined ? Number(p.annualInsurance) : (Number(p.monthlyInsurance) || 0) * 12;
    const annHoa = p.annualHoa !== undefined ? Number(p.annualHoa) : (Number(p.monthlyHoa) || 0) * 12;
    const annMaint = p.annualMaintenance !== undefined ? Number(p.annualMaintenance) : 2400;
    return sum + (annTax + annIns + annHoa + annMaint) / 12;
  }, 0);
  const rentalLiabilitiesTotal = rentalMortgagesTotal > 0 ? rentalMortgagesTotal : rentalMonthlyExpensesTotal;

  // Sub-categorize liabilities: Credit Cards, Personal Rent, Rental Expenses / Debt, and Other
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
    return !rentLiabilities.includes(a) && (t.includes('credit') || n.includes('card') || n.includes('visa') || n.includes('amex') || n.includes('mastercard') || c === 'credit_card');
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

  const totalDebtsCount = liabilityAccounts.length + (rentalPropsList.length > 0 ? 2 : 0);

  return (
    <>
      <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <span className="text-base sm:text-lg font-bold block truncate text-zinc-100 tracking-tight">
              {customTitles['nw_card_total_liabilities'] || 'Total Liabilities'}
            </span>
            <div className={clsx(
              isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl",
              "font-bold text-[#F43F5E] tracking-tight mt-0.5"
            )}>
              -${totalLiabilities.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-2.5 py-1 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-[#F43F5E] border border-rose-500/20 text-[10px] font-semibold transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
            title="Inspect itemized liabilities breakdown"
          >
            <Eye className="w-3 h-3 text-[#F43F5E]" />
            <span>{totalDebtsCount} Debts</span>
          </button>
        </div>

        {/* Subcategories progress bar */}
        {!isH1 && totalLiabilities > 0 && (
          <div className={clsx("my-2 shrink-0 flex-1 flex flex-col justify-center", isH2 ? "space-y-2.5" : "space-y-2")}>
            {/* Progress Bar with only percentage numbers inside */}
            <div className={clsx("w-full bg-[#27272A] overflow-hidden flex gap-0.5 shadow-inner", isH2 ? "h-9 sm:h-10 rounded-xl" : "h-7 rounded-lg")}>
              {creditTotal > 0 && (
                <div
                  style={{ width: `${(creditTotal / totalLiabilities) * 100}%` }}
                  className="h-full bg-amber-500/90 hover:bg-amber-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Credit Cards: $${creditTotal.toLocaleString()} (${((creditTotal / totalLiabilities) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((creditTotal / totalLiabilities) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
              {rentTotal > 0 && (
                <div
                  style={{ width: `${(rentTotal / totalLiabilities) * 100}%` }}
                  className="h-full bg-rose-500/90 hover:bg-rose-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Personal Rent: $${rentTotal.toLocaleString()} (${((rentTotal / totalLiabilities) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((rentTotal / totalLiabilities) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
              {rentalLiabilitiesTotal > 0 && (
                <div
                  style={{ width: `${(rentalLiabilitiesTotal / totalLiabilities) * 100}%` }}
                  className="h-full bg-purple-500/90 hover:bg-purple-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Rental Property Expenses: $${rentalLiabilitiesTotal.toLocaleString()} (${((rentalLiabilitiesTotal / totalLiabilities) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((rentalLiabilitiesTotal / totalLiabilities) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
              {otherTotal > 0 && (
                <div
                  style={{ width: `${(otherTotal / totalLiabilities) * 100}%` }}
                  className="h-full bg-pink-500/90 hover:bg-pink-500 transition-colors flex items-center justify-center text-center px-1 overflow-hidden"
                  title={`Other: $${otherTotal.toLocaleString()} (${((otherTotal / totalLiabilities) * 100).toFixed(1)}%)`}
                >
                  <span className="text-[11px] sm:text-xs font-bold text-white truncate drop-shadow-sm font-mono">
                    {((otherTotal / totalLiabilities) * 100).toFixed(0)}%
                  </span>
                </div>
              )}
            </div>

            {/* Category Cards / Legend Underneath - Titles never get cut off */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 w-full">
              {creditTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 shadow-sm shadow-amber-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Credit Cards</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((creditTotal / totalLiabilities) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
                      ${(creditTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {rentTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400 shrink-0 shadow-sm shadow-rose-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Rent</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((rentTotal / totalLiabilities) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
                      ${(rentTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {rentalLiabilitiesTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-400 shrink-0 shadow-sm shadow-purple-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Rental Exp.</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((rentalLiabilitiesTotal / totalLiabilities) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
                      ${(rentalLiabilitiesTotal / 1000).toFixed(1)}k
                    </span>
                  </div>
                </div>
              )}

              {otherTotal > 0 && (
                <div className="flex items-center gap-2 p-1.5 sm:p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-pink-400 shrink-0 shadow-sm shadow-pink-500/30" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-medium text-zinc-300 truncate">Other</span>
                      <span className="text-[10px] text-zinc-400 font-mono font-medium shrink-0">{((otherTotal / totalLiabilities) * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-100 text-xs sm:text-sm block truncate mt-0.5">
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
            <span>{totalDebtsCount} Liabilities & Expenses</span>
            <button
              onClick={() => setIsModalOpen(true)}
              className="text-rose-400 hover:underline cursor-pointer font-medium"
            >
              View Breakdown
            </button>
          </div>
        ) : isH2 ? null : (
          <div className="pt-2 border-t border-[#27272A]/80 flex-1 min-h-0 overflow-hidden space-y-1.5 pr-0.5">
            {/* Show rental property operating obligations */}
            {rentalPropsList.slice(0, 1).map((p) => {
              const pct = totalLiabilities > 0 ? (rentalLiabilitiesTotal / totalLiabilities) * 100 : 0;
              return (
                <div
                  key={`rental-exp-${p.id}`}
                  className="flex items-center justify-between p-2 rounded-xl bg-[#18181B]/80 border border-purple-500/20 hover:border-purple-500/40 transition-all text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      <span className="font-medium text-[#F4F4F5] truncate">{p.name}</span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded border font-semibold shrink-0 bg-purple-500/10 text-purple-400 border-purple-500/30">
                        Rental Expenses
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      <span>Taxes (${Math.round((p.annualPropertyTax ?? (p.monthlyPropertyTax ? p.monthlyPropertyTax * 12 : 4080)) / 12)}/mo) + Ins (${Math.round((p.annualInsurance ?? (p.monthlyInsurance ? p.monthlyInsurance * 12 : 1500)) / 12)}/mo) + Maint (${Math.round((p.annualMaintenance ?? 2400) / 12)}/mo)</span>
                      <span>·</span>
                      <span className="font-mono">{pct.toFixed(1)}% of liabilities</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-semibold text-purple-400 block">
                      -${rentalLiabilitiesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                  className="flex items-center justify-between p-2 rounded-xl bg-[#18181B]/80 border border-[#27272A] hover:border-[#3F3F46] transition-all text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-[#F4F4F5] truncate">{acc.name}</span>
                      {acc.ownership && (
                        <span className={clsx("text-[9px] px-1.5 py-0.2 rounded border font-semibold shrink-0", ownConfig.badge)}>
                          {ownConfig.label}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      {acc.orgName && <span>{acc.orgName}</span>}
                      <span>·</span>
                      <span className="font-mono">{pct.toFixed(1)}% of debt</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-semibold text-[#F43F5E] block">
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
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-[#18181B] border border-[#27272A] rounded-2xl w-[96vw] max-w-3xl p-5 sm:p-7 shadow-2xl relative text-[#F4F4F5] flex flex-col max-h-[88vh]"
            >
              <button
                onClick={() => setIsModalOpen(false)}
                className="absolute top-5 right-5 text-[#A1A1AA] hover:text-[#F4F4F5] p-2 rounded-xl hover:bg-[#27272A] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3.5 mb-5 pb-4 border-b border-[#27272A] pr-10">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shrink-0">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold tracking-tight flex items-center gap-2 flex-wrap">
                    <span>Total Liabilities Itemized Breakdown</span>
                    <span className="text-xs font-mono font-bold text-rose-400 bg-rose-500/10 px-2.5 py-0.5 rounded-full border border-rose-500/20">
                      -${totalLiabilities.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {totalDebtsCount} liability accounts and obligations forming your total debt & recurring property liabilities.
                  </p>
                </div>
              </div>

              {/* Search filter */}
              <div className="mb-4">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter liability accounts by name, property, or institution..."
                  className="w-full px-4 py-2 bg-[#121214] border border-[#27272A] rounded-xl text-xs text-[#F4F4F5] focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Itemized List */}
              <div className="overflow-y-auto flex-1 space-y-2 pr-1">
                {/* Rental Property Expenses */}
                {rentalPropsList.map((p) => {
                  const annTax = p.annualPropertyTax !== undefined ? Number(p.annualPropertyTax) : (Number(p.monthlyPropertyTax) || 0) * 12;
                  const annIns = p.annualInsurance !== undefined ? Number(p.annualInsurance) : (Number(p.monthlyInsurance) || 0) * 12;
                  const annHoa = p.annualHoa !== undefined ? Number(p.annualHoa) : (Number(p.monthlyHoa) || 0) * 12;
                  const annMaint = p.annualMaintenance !== undefined ? Number(p.annualMaintenance) : 2400;
                  const taxesAndIns = (annTax + annIns + annHoa) / 12;
                  const maintAlloc = annMaint / 12;
                  return (
                    <React.Fragment key={p.id}>
                      <div className="p-3.5 bg-[#121214] border border-purple-500/30 rounded-xl flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-semibold text-sm text-white truncate">{p.name} - Property Taxes, Insurance & HOA Escrow</span>
                            <span className="text-[10px] px-2 py-0.2 rounded border font-semibold shrink-0 bg-purple-500/10 text-purple-400 border-purple-500/30">
                              Rental Liability
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                            <span className="bg-[#18181B] px-2 py-0.5 rounded border border-[#27272A] text-zinc-300 font-medium">{p.city}, {p.state}</span>
                            <span>Annual Tax (${annTax.toLocaleString()}) + Ins (${annIns.toLocaleString()}){annHoa > 0 ? ` + HOA ($${annHoa.toLocaleString()})` : ''}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-purple-400 text-sm block">
                            -${taxesAndIns.toFixed(2)}/mo
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 bg-[#121214] border border-purple-500/30 rounded-xl flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-semibold text-sm text-white truncate">{p.name} - Maintenance & CapEx Reserve</span>
                            <span className="text-[10px] px-2 py-0.2 rounded border font-semibold shrink-0 bg-purple-500/10 text-purple-400 border-purple-500/30">
                              Rental Liability
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                            <span className="bg-[#18181B] px-2 py-0.5 rounded border border-[#27272A] text-zinc-300 font-medium">{p.address}</span>
                            <span>Annual CapEx/Maintenance Target (${annMaint.toLocaleString()}/yr)</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-purple-400 text-sm block">
                            -${maintAlloc.toFixed(2)}/mo
                          </span>
                        </div>
                      </div>
                    </React.Fragment>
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
                      className="p-3.5 bg-[#121214] border border-[#27272A] rounded-xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-white truncate">{acc.name}</span>
                          <span className={clsx("text-[10px] px-2 py-0.2 rounded border font-semibold shrink-0", ownConfig.badge)}>
                            {ownConfig.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                          {acc.orgName && <span className="bg-[#18181B] px-2 py-0.5 rounded border border-[#27272A] text-zinc-300 font-medium">{acc.orgName}</span>}
                          <span className="capitalize">{acc.type || 'Liability'}</span>
                          <span>·</span>
                          <span className="font-mono text-rose-400 font-medium">{pct.toFixed(1)}% of liabilities</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-rose-400 text-sm block">
                          -${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#27272A] mt-4 flex items-center justify-between text-xs text-zinc-400">
                <span>{filteredLiabilitiesModal.length + (rentalPropsList.length > 0 ? 2 : 0)} obligations listed</span>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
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
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  customTitles = {},
  rentalProperties,
  rentalExpenses,
  computedNetWorth,
  computedTotalAssets,
  computedTotalLiabilities,
}) => {
  const [horizonYears, setHorizonYears] = useState<number>(10);
  const [cagrRate, setCagrRate] = useState<number>(0.07);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(1000);
  const [showConfig, setShowConfig] = useState<boolean>(false);

  const padding = getCardPadding(cardHeight);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  // Derive exact current net worth matching Total Assets & Total Liabilities cards
  const hasLiveAccounts = accounts.length > 0;
  const assetAccounts = hasLiveAccounts
    ? accounts.filter((a) => {
        const bal = Number(a.balance);
        if (bal <= 0) return false;
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        const c = (a.category || '').toLowerCase();
        if (t.includes('credit') || n.includes('credit card') || c === 'credit_card' || t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage')) {
          return false;
        }
        return true;
      })
    : DEMO_ASSET_ACCOUNTS;

  const rentalPropsList = (rentalProperties && rentalProperties.length > 0)
    ? rentalProperties
    : loadRentalProperties();
  const rentalRealEstateTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.estimatedMarketValue) || 0), 0);

  const liveAssetsTotal = assetAccounts.reduce((sum, a) => sum + Number(a.balance), 0) + rentalRealEstateTotal;

  const liabilityAccounts = hasLiveAccounts
    ? accounts.filter((a) => {
        const bal = Number(a.balance);
        const t = (a.type || '').toLowerCase();
        const n = (a.name || '').toLowerCase();
        const c = (a.category || '').toLowerCase();
        if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage')) {
          return false;
        }
        return bal < 0 || t.includes('credit') || n.includes('card') || t.includes('rent') || n.includes('rent') || c.includes('rent');
      })
    : DEMO_LIABILITY_ACCOUNTS;

  const rentalMortgagesTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.mortgageBalance) || 0), 0);
  const rentalMonthlyExpensesTotal = rentalPropsList.reduce((sum, p) => {
    const annTax = p.annualPropertyTax !== undefined ? Number(p.annualPropertyTax) : (Number(p.monthlyPropertyTax) || 0) * 12;
    const annIns = p.annualInsurance !== undefined ? Number(p.annualInsurance) : (Number(p.monthlyInsurance) || 0) * 12;
    const annHoa = p.annualHoa !== undefined ? Number(p.annualHoa) : (Number(p.monthlyHoa) || 0) * 12;
    const annMaint = p.annualMaintenance !== undefined ? Number(p.annualMaintenance) : 2400;
    return sum + (annTax + annIns + annHoa + annMaint) / 12;
  }, 0);
  const rentalLiabilitiesTotal = rentalMortgagesTotal > 0 ? rentalMortgagesTotal : rentalMonthlyExpensesTotal;

  const liveLiabilitiesTotal = liabilityAccounts.reduce((sum, a) => sum + Math.abs(Number(a.balance)), 0) + rentalLiabilitiesTotal;

  const exactNetWorth = computedNetWorth !== undefined
    ? computedNetWorth
    : (liveAssetsTotal - liveLiabilitiesTotal);

  const exactAssets = computedTotalAssets !== undefined
    ? computedTotalAssets
    : liveAssetsTotal;

  const exactLiabilities = computedTotalLiabilities !== undefined
    ? computedTotalLiabilities
    : liveLiabilitiesTotal;

  const currentYear = new Date().getFullYear();
  const annualSavingsContribution = monthlyContribution * 12;

  // Generate Year-by-Year projection trajectory starting from currentNetWorth
  const dynamicProjectionData: { year: number; value: number; gain: number; contributed: number }[] = [];
  let runningVal = exactNetWorth;
  let runningContributed = 0;

  for (let i = 0; i <= horizonYears; i++) {
    const yr = currentYear + i;
    const rounded = Math.round(runningVal);
    dynamicProjectionData.push({
      year: yr,
      value: rounded,
      gain: Math.max(0, rounded - exactNetWorth),
      contributed: runningContributed,
    });
    runningVal = runningVal * (1 + cagrRate) + annualSavingsContribution;
    runningContributed += annualSavingsContribution;
  }

  const midpointIndex = Math.floor(horizonYears / 2);
  const midpointVal = dynamicProjectionData[midpointIndex]?.value || Math.round(exactNetWorth * 1.4);
  const terminalVal = dynamicProjectionData[horizonYears]?.value || Math.round(exactNetWorth * 2.0);
  const totalGainPct = exactNetWorth > 0
    ? Math.round(((terminalVal - exactNetWorth) / exactNetWorth) * 100)
    : 100;
  const totalGainDollar = Math.max(0, terminalVal - exactNetWorth);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-sm sm:text-base text-[#F4F4F5]">
              {customTitles['nw_projection_10yr'] || `${horizonYears}-Year Net Worth Projection`}
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
              Now: ${exactNetWorth >= 1000000 ? `${(exactNetWorth / 1000000).toFixed(2)}M` : `${(exactNetWorth / 1000).toFixed(1)}k`}
            </span>
          </div>
          <p className={clsx("text-xs mt-0.5", THEME.textSecondary)}>
            {(cagrRate * 100).toFixed(0)}% annual CAGR + ${monthlyContribution.toLocaleString()}/mo ongoing additions
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {/* Horizon Presets */}
          <div className="flex items-center bg-[#18181B] p-0.5 rounded-lg border border-[#27272A]">
            {[5, 10, 15, 20].map((yrs) => (
              <button
                key={yrs}
                onClick={() => setHorizonYears(yrs)}
                className={clsx(
                  "px-2 py-0.5 text-[10px] font-medium rounded transition-colors cursor-pointer",
                  horizonYears === yrs
                    ? "bg-emerald-500 text-zinc-950 font-bold"
                    : "text-zinc-400 hover:text-white"
                )}
              >
                {yrs}Y
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowConfig(!showConfig)}
            className={clsx(
              "p-1.5 rounded-lg border text-xs transition-colors cursor-pointer flex items-center gap-1",
              showConfig
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400"
                : "bg-[#18181B] border-[#27272A] text-zinc-400 hover:text-white"
            )}
            title="Adjust Growth Rate & Monthly Savings"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>

          <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-[#10B981] font-semibold border border-emerald-500/20">
            +{totalGainPct}% (+${(totalGainDollar / 1000).toFixed(0)}k in {horizonYears}y)
          </span>
        </div>
      </div>

      {/* Parameter Tuning Bar when opened */}
      {showConfig && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-2 p-2.5 bg-[#121214] border border-[#27272A] rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs shrink-0"
        >
          <div className="flex items-center gap-2">
            <span className="text-zinc-400 text-[11px]">Expected CAGR:</span>
            {[0.05, 0.07, 0.08, 0.10].map((rate) => (
              <button
                key={rate}
                onClick={() => setCagrRate(rate)}
                className={clsx(
                  "px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer",
                  cagrRate === rate
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                    : "bg-[#18181B] text-zinc-400 hover:text-zinc-200 border border-[#27272A]"
                )}
              >
                {(rate * 100)}%
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-400 text-[11px]">Monthly Savings:</span>
            {[0, 500, 1000, 1500, 2000].map((amt) => (
              <button
                key={amt}
                onClick={() => setMonthlyContribution(amt)}
                className={clsx(
                  "px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer",
                  monthlyContribution === amt
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                    : "bg-[#18181B] text-zinc-400 hover:text-zinc-200 border border-[#27272A]"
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
        <div className="grid grid-cols-3 gap-2 my-auto text-center">
          <div className="bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Current ({currentYear})</span>
            <span className="text-sm font-semibold text-[#F4F4F5] font-mono">
              ${(exactNetWorth / 1000).toFixed(1)}k
            </span>
          </div>
          <div className="bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Year {midpointIndex} ({currentYear + midpointIndex})</span>
            <span className="text-sm font-semibold text-emerald-400 font-mono">
              ${(midpointVal / 1000).toFixed(1)}k
            </span>
          </div>
          <div className="bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Year {horizonYears} ({currentYear + horizonYears})</span>
            <span className="text-sm font-semibold text-emerald-400 font-mono">
              ${(terminalVal / 1000).toFixed(1)}k
            </span>
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 min-h-0 flex flex-col justify-between">
          <div className="w-full flex-1 min-h-[130px] relative">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dynamicProjectionData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="nwProjGradUnified" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="year"
                  stroke="#27272A"
                  tick={{ fill: '#A1A1AA', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  stroke="#27272A"
                  tick={{ fill: '#A1A1AA', fontSize: 10 }}
                  tickFormatter={(val) => val >= 1000000 ? `$${(val / 1000000).toFixed(1)}M` : `$${(val / 1000).toFixed(0)}k`}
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
                  type="monotone"
                  dataKey="value"
                  name="Net Worth"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#nwProjGradUnified)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Milestone Footer */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#27272A]/80 text-center shrink-0 mt-1">
            <div className="p-1.5 rounded-lg bg-[#18181B]/60 border border-[#27272A]/60">
              <span className="text-[10px] text-zinc-400 block font-medium">Current Net Worth</span>
              <span className="text-xs sm:text-sm font-bold text-zinc-100 font-mono">
                ${exactNetWorth >= 1000000 ? `${(exactNetWorth / 1000000).toFixed(2)}M` : `${(exactNetWorth / 1000).toFixed(1)}k`}
              </span>
            </div>
            <div className="p-1.5 rounded-lg bg-[#18181B]/60 border border-[#27272A]/60">
              <span className="text-[10px] text-emerald-400/90 block font-medium">{midpointIndex}-Year Milestone</span>
              <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono">
                ${midpointVal >= 1000000 ? `${(midpointVal / 1000000).toFixed(2)}M` : `${(midpointVal / 1000).toFixed(1)}k`}
              </span>
            </div>
            <div className="p-1.5 rounded-lg bg-[#18181B]/60 border border-[#27272A]/60">
              <span className="text-[10px] text-emerald-400/90 block font-medium">{horizonYears}-Year Target</span>
              <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono">
                ${terminalVal >= 1000000 ? `${(terminalVal / 1000000).toFixed(2)}M` : `${(terminalVal / 1000).toFixed(1)}k`}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

