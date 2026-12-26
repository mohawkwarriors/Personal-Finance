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
import { CardHeight, CardSize, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, normalizeDensity } from '../../layoutConfig';
import {
  CARD_DESIGN_RULES,
  shouldRenderCategoryPieChart,
  NORDIC_AREA_CURSOR,
  NORDIC_AREA_CHART_MARGIN,
  NORDIC_AREA_YAXIS_PADDING,
  getNordicActiveDot,
  getEdgeMinMaxLabels,
  computeAreaYDomain,
  getCardHeaderTitleClass,
} from '../../cardDesignRules';
import { CardIconBadge, CardMetricStrip, ChartEdgeMinMaxTicks, ChartPeriodDelta, GraphToggleChip, OwnerBadge, SegmentedPillControl } from '../cards/CardPrimitives';
import { CardCategoryBreakdown, CategoryBreakdownItem } from '../cards/CardCategoryBreakdown';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { getAccountCategory, isAssetAccount, isLiabilityAccount, CATEGORY_LABELS, OWNERSHIP_CONFIG, AccountOwnership, AccountClassificationMap } from '../../lib/accountClassification';
import { loadRentalProperties, loadMaintenanceExpenses } from '../../lib/rentalStorage';
import { makeCurrencyAxisFormatter, useStableGradientId } from '../../lib/chartPlottingUtils';
import { RentalProperty, MaintenanceExpense } from '../../types/rental';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { useChartReplayWave, COLLAPSE_ENTER, EXIT_FAST } from '../../lib/motionConfig';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';

function formatCompactSignedCurrency(val: number): string {
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  return `${sign}$${(abs / 1_000).toFixed(1)}k`;
}

function formatRoundedCurrency(val: number): string {
  const abs = Number.isFinite(val) ? Math.abs(val) : 0;
  return `$${Math.round(abs).toLocaleString('en-US')}`;
}

function formatCompactCurrency(val: number): string {
  const abs = Number.isFinite(val) ? Math.abs(val) : 0;
  if (abs >= 1_000_000) return `$${(abs / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (abs >= 1_000) return `$${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return `$${Math.round(abs).toLocaleString('en-US')}`;
}

const ASSET_DRILLDOWN_PALETTE = ['#64B88E', '#5C9CE6', '#9B82C9', '#C88B6E', '#D9A760', '#4FA8A6'] as const;
const LIABILITY_DRILLDOWN_PALETTE = ['#D9A760', '#E07A70', '#9B82C9', '#5C9CE6', '#4FA8A6', '#C88B6E'] as const;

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

// =========================================================================
// 1. TOTAL ASSETS BREAKDOWN CARD (nw_card_total_assets)
// =========================================================================
export const TotalAssetsBreakdownCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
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

  const assetAccounts = accounts.filter((a) => isAssetAccount(a, classifications));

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

  const coarseAssetCategories: CategoryBreakdownItem[] = [
    { id: 'cash', label: 'Cash', value: cashTotal, color: '#64B88E', formattedValue: formatRoundedCurrency(cashTotal), centerFormattedValue: formatCompactCurrency(cashTotal) },
    { id: 'investments', label: 'Investments', value: investmentsTotal, color: '#5C9CE6', formattedValue: formatRoundedCurrency(investmentsTotal), centerFormattedValue: formatCompactCurrency(investmentsTotal) },
    { id: 'retirement', label: 'Retirement', value: retirementTotal, color: '#9B82C9', formattedValue: formatRoundedCurrency(retirementTotal), centerFormattedValue: formatCompactCurrency(retirementTotal) },
    { id: 'rentals', label: 'Rentals', value: rentalRealEstateTotal, color: '#C88B6E', formattedValue: formatRoundedCurrency(rentalRealEstateTotal), centerFormattedValue: formatCompactCurrency(rentalRealEstateTotal) },
    { id: 'other', label: 'Other', value: otherTotal, color: 'var(--pf-bar-other)', formattedValue: formatRoundedCurrency(otherTotal), centerFormattedValue: formatCompactCurrency(otherTotal) },
  ]
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  const assetBreakdownItems: CategoryBreakdownItem[] = (() => {
    if (
      CARD_DESIGN_RULES.categoryBreakdown.drillDownSingleCategoryToAccounts &&
      coarseAssetCategories.length === 1
    ) {
      const drillRows = [
        ...assetAccounts
          .filter((a) => Number(a.balance) > 0)
          .map((a, idx) => ({
            id: String(a.id || `asset_acc_${idx}`),
            label: a.name || coarseAssetCategories[0].label,
            value: Number(a.balance),
          })),
        ...rentalPropsList
          .filter((p) => Number(p.estimatedMarketValue) > 0)
          .map((p, idx) => ({
            id: String(p.id || `asset_rental_${idx}`),
            label: p.name || 'Rental Property',
            value: Number(p.estimatedMarketValue),
          })),
      ].sort((a, b) => b.value - a.value);

      if (drillRows.length >= 2) {
        const capped = drillRows.length > 5 ? drillRows.slice(0, 4) : drillRows;
        const items: CategoryBreakdownItem[] = capped.map((row, idx) => ({
          id: row.id,
          label: row.label,
          value: row.value,
          color: ASSET_DRILLDOWN_PALETTE[idx % ASSET_DRILLDOWN_PALETTE.length],
          formattedValue: formatRoundedCurrency(row.value),
          centerFormattedValue: formatCompactCurrency(row.value),
        }));
        if (drillRows.length > 5) {
          const otherSum = drillRows.slice(4).reduce((s, r) => s + r.value, 0);
          if (otherSum > 0) {
            items.push({
              id: 'asset_other_rollup',
              label: 'Other',
              value: otherSum,
              color: 'var(--pf-bar-other)',
              formattedValue: formatRoundedCurrency(otherSum),
              centerFormattedValue: formatCompactCurrency(otherSum),
            });
          }
        }
        return items;
      }
      if (drillRows.length === 1) {
        return [{
          id: drillRows[0].id,
          label: drillRows[0].label,
          value: drillRows[0].value,
          color: coarseAssetCategories[0].color,
          formattedValue: formatRoundedCurrency(drillRows[0].value),
          centerFormattedValue: formatCompactCurrency(drillRows[0].value),
        }];
      }
    }
    return coarseAssetCategories;
  })();

  const pieMinHeight = CARD_DESIGN_RULES.categoryBreakdown.assetsLiabilitiesPieMinHeight;
  const pieMinCategories = CARD_DESIGN_RULES.categoryBreakdown.assetsLiabilitiesAllowSingleSlicePie
    ? 1
    : CARD_DESIGN_RULES.categoryBreakdown.pieChartMinCategories;
  const isPieMode =
    !isH1 &&
    totalAssets > 0 &&
    shouldRenderCategoryPieChart(cardHeight, assetBreakdownItems.length, pieMinHeight, pieMinCategories);

  const assetsHeroElement = (
    <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "min-w-0")}>
      <CurrencyDisplay
        value={totalAssets}
        animate
        compactLargeOnMobile={false}
        className={clsx(getKpiHeroSizeClass(cardHeight, { tier: 'summary' }), "font-semibold leading-none text-[var(--pf-ink)]")}
      />
    </div>
  );

  return (
    <>
      <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", isPieMode && "overflow-hidden", padding)}>
        {/* Top Header (& Hero Balance when not delegated to wide-H2 side-by-side pie layout) */}
        <div className="shrink-0">
          <div className="min-h-6 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <CardIconBadge height={cardHeight}>
                <Wallet className="w-3.5 h-3.5" />
              </CardIconBadge>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {customTitles['nw_card_total_assets'] || 'Total Assets'}
              </h2>
            </div>
            <button
              onClick={() => setIsModalOpen(true)}
              aria-label="Inspect itemized asset breakdown"
              className="h-[28px] px-3 rounded-full bg-[var(--pf-control-track)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] border border-transparent hover:border-[var(--pf-border)] text-[11px] font-medium transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
              title="Inspect itemized asset breakdown"
            >
              <Eye className="w-3 h-3 opacity-80" />
              <span>{totalItemCount} {totalItemCount === 1 ? 'Asset' : 'Assets'}</span>
            </button>
          </div>
          {!isPieMode && assetsHeroElement}
        </div>

        {/* Option A Dynamic Breakdown: Donut Pie Chart (H2–H4) */}
        {!isH1 && totalAssets > 0 && (
          <CardCategoryBreakdown
            items={assetBreakdownItems}
            total={totalAssets}
            height={cardHeight}
            width={cardWidth}
            density={layoutDensity}
            centerLabel="Total Assets"
            centerSublabel={`${totalItemCount} ${totalItemCount === 1 ? 'Asset' : 'Assets'}`}
            formatValue={formatCompactCurrency}
            minPieHeight={pieMinHeight}
            minPieCategories={pieMinCategories}
            heroSlot={isPieMode ? assetsHeroElement : undefined}
            className={isPieMode ? (isH2 ? "mt-0.5" : "mt-1.5") : isH2 ? "my-2 flex-1 justify-center" : "my-1.5"}
          />
        )}

        {/* Itemized Accounts List (H1 compact footer, or H3/H4 fallback) */}
        {isH1 ? (
                <div className="text-[10.5px] sm:text-[11px] leading-none text-[#A1A1AA] flex items-center justify-between gap-2 min-w-0 mt-auto">
                  <span className="truncate">{totalItemCount} Assets</span>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(true)}
                    className="text-zinc-300 hover:text-[#F4F4F5] cursor-pointer font-medium shrink-0"
                  >
                    <span className="hidden @card-narrow:inline">View Breakdown</span>
                    <span className="@card-narrow:hidden">Details</span>
                  </button>
                </div>
              ) : (isH2 || isPieMode) ? null : (
                <div className="pt-1.5 border-t border-white/[0.06] flex-1 min-h-0 overflow-hidden divide-y divide-white/[0.05] pr-0.5">
            {rentalPropsList.slice(0, 1).map((p) => {
              const val = Number(p.estimatedMarketValue);
              const pct = totalAssets > 0 ? (val / totalAssets) * 100 : 0;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between py-1.5 px-1 hover:bg-white/[0.02] transition-all text-xs min-w-0 gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Home className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="font-medium text-[#F4F4F5] truncate">{p.name}</span>
                      <span className="hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                        Real Estate
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      <span className="truncate">{p.address}</span>
                      <span className="shrink-0">·</span>
                      <span className="tabular-nums shrink-0">{pct.toFixed(1)}%</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="tabular-nums font-semibold text-[#F4F4F5] block">
                      ${val.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                </div>
              );
            })}

            {assetAccounts.slice(0, cardHeight === 3 ? (rentalPropsList.length > 0 ? 1 : 2) : (rentalPropsList.length > 0 ? 2 : 3)).map((acc) => {
              const bal = Number(acc.balance);
              const pct = totalAssets > 0 ? (bal / totalAssets) * 100 : 0;
              const own = (acc.ownership || 'joint') as AccountOwnership;

              return (
                <div
                  key={acc.id}
                  className="flex items-center justify-between py-1 px-1 hover:bg-white/[0.02] transition-all text-xs min-w-0 gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-medium text-[#F4F4F5] truncate">{acc.name}</span>
                      {acc.ownership && (
                        <OwnerBadge
                          owner={own}
                          size="compact"
                          className="hidden @card-std:inline-flex"
                        />
                      )}
                    </div>
                    <div className="text-[10.5px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      {acc.orgName && <span className="truncate">{acc.orgName}</span>}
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
                  const cat = getAccountCategory(acc, classifications);
                  const catLabel = CATEGORY_LABELS[cat]?.label || 'Asset';
                  const own = (acc.ownership || 'joint') as AccountOwnership;

                  return (
                    <div
                      key={acc.id}
                      className="py-3.5 px-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-[#F4F4F5] truncate">{acc.name}</span>
                          <OwnerBadge owner={own} size="compact" />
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

  const liabilityAccounts = accounts.filter((a) => isLiabilityAccount(a, classifications));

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
  const loanDebts = liabilityAccounts.filter((a) => {
    if (rentLiabilities.includes(a) || creditCards.includes(a)) return false;
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    const resolvedCat = getAccountCategory(a, classifications);
    return resolvedCat === 'loan_debt' || t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage');
  });
  const otherLiabilities = liabilityAccounts.filter(
    (a) => !creditCards.includes(a) && !rentLiabilities.includes(a) && !loanDebts.includes(a)
  );

  const creditTotal = Math.abs(creditCards.reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0));
  const loansTotal = Math.abs(loanDebts.reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0));
  const rentTotal = Math.abs(rentLiabilities.reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0));
  const otherTotal = Math.abs(otherLiabilities.reduce((sum, a) => sum + Math.abs(Number(a.balance) || 0), 0));

  const totalLiabilities = creditTotal + loansTotal + rentTotal + rentalLiabilitiesTotal + otherTotal;

  const filteredLiabilitiesModal = liabilityAccounts.filter((a) => {
    const q = searchTerm.toLowerCase();
    return (a.name || '').toLowerCase().includes(q) || (a.orgName || '').toLowerCase().includes(q);
  });

  const filteredRentalsDebtModal = rentalPropsWithDebt.filter((p) => {
    const q = searchTerm.toLowerCase();
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.address || '').toLowerCase().includes(q) ||
      (p.city || '').toLowerCase().includes(q) ||
      (p.state || '').toLowerCase().includes(q)
    );
  });

  const totalDebtsCount = liabilityAccounts.length + rentalPropsWithDebt.length;

  const coarseLiabilityCategories: CategoryBreakdownItem[] = [
    { id: 'credit', label: 'Credit Cards', value: creditTotal, color: '#D9A760', formattedValue: formatRoundedCurrency(creditTotal), centerFormattedValue: formatCompactCurrency(creditTotal) },
    { id: 'loans', label: 'Loans & Debt', value: loansTotal, color: '#5C9CE6', formattedValue: formatRoundedCurrency(loansTotal), centerFormattedValue: formatCompactCurrency(loansTotal) },
    { id: 'rent', label: 'Rent', value: rentTotal, color: '#E07A70', formattedValue: formatRoundedCurrency(rentTotal), centerFormattedValue: formatCompactCurrency(rentTotal) },
    { id: 'rental_debt', label: 'Rental Debt', value: rentalLiabilitiesTotal, color: '#9B82C9', formattedValue: formatRoundedCurrency(rentalLiabilitiesTotal), centerFormattedValue: formatCompactCurrency(rentalLiabilitiesTotal) },
    { id: 'other', label: 'Other', value: otherTotal, color: 'var(--pf-bar-other)', formattedValue: formatRoundedCurrency(otherTotal), centerFormattedValue: formatCompactCurrency(otherTotal) },
  ]
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  const liabilityBreakdownItems: CategoryBreakdownItem[] = (() => {
    if (
      CARD_DESIGN_RULES.categoryBreakdown.drillDownSingleCategoryToAccounts &&
      coarseLiabilityCategories.length === 1
    ) {
      const drillRows = [
        ...liabilityAccounts
          .map((a, idx) => ({
            id: String(a.id || `liab_acc_${idx}`),
            label: a.name || coarseLiabilityCategories[0].label,
            value: Math.abs(Number(a.balance) || 0),
          }))
          .filter((r) => r.value > 0),
        ...rentalPropsWithDebt
          .map((p, idx) => ({
            id: String(p.id ? `liab_rental_${p.id}` : `liab_rental_${idx}`),
            label: p.name || 'Rental Debt',
            value: Number(p.mortgageBalance) || 0,
          }))
          .filter((r) => r.value > 0),
      ].sort((a, b) => b.value - a.value);

      if (drillRows.length >= 2) {
        const capped = drillRows.length > 5 ? drillRows.slice(0, 4) : drillRows;
        const items: CategoryBreakdownItem[] = capped.map((row, idx) => ({
          id: row.id,
          label: row.label,
          value: row.value,
          color: LIABILITY_DRILLDOWN_PALETTE[idx % LIABILITY_DRILLDOWN_PALETTE.length],
          formattedValue: formatRoundedCurrency(row.value),
          centerFormattedValue: formatCompactCurrency(row.value),
        }));
        if (drillRows.length > 5) {
          const otherSum = drillRows.slice(4).reduce((s, r) => s + r.value, 0);
          if (otherSum > 0) {
            items.push({
              id: 'liab_other_rollup',
              label: 'Other',
              value: otherSum,
              color: 'var(--pf-bar-other)',
              formattedValue: formatRoundedCurrency(otherSum),
              centerFormattedValue: formatCompactCurrency(otherSum),
            });
          }
        }
        return items;
      }
      if (drillRows.length === 1) {
        return [{
          id: drillRows[0].id,
          label: drillRows[0].label,
          value: drillRows[0].value,
          color: coarseLiabilityCategories[0].color,
          formattedValue: formatRoundedCurrency(drillRows[0].value),
          centerFormattedValue: formatCompactCurrency(drillRows[0].value),
        }];
      }
    }
    return coarseLiabilityCategories;
  })();

  const pieMinHeight = CARD_DESIGN_RULES.categoryBreakdown.assetsLiabilitiesPieMinHeight;
  const pieMinCategories = CARD_DESIGN_RULES.categoryBreakdown.assetsLiabilitiesAllowSingleSlicePie
    ? 1
    : CARD_DESIGN_RULES.categoryBreakdown.pieChartMinCategories;
  const isPieMode =
    !isH1 &&
    totalLiabilities > 0 &&
    shouldRenderCategoryPieChart(cardHeight, liabilityBreakdownItems.length, pieMinHeight, pieMinCategories);

  const liabilitiesHeroElement = (
    <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "min-w-0")}>
      <CurrencyDisplay
        value={totalLiabilities > 0 ? -totalLiabilities : 0}
        animate
        compactLargeOnMobile={false}
        className={clsx(getKpiHeroSizeClass(cardHeight, { tier: 'summary' }), "font-semibold leading-none text-[var(--pf-ink)]")}
      />
    </div>
  );

  return (
    <>
      <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", isPieMode && "overflow-hidden", padding)}>
        {/* Top Header (& Hero Balance when not delegated to wide-H2 side-by-side pie layout) */}
        <div className="shrink-0">
          <div className="min-h-6 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <CardIconBadge height={cardHeight}>
                <CreditCard className="w-3.5 h-3.5" />
              </CardIconBadge>
              <h2 className={getCardHeaderTitleClass(cardHeight)}>
                {customTitles['nw_card_total_liabilities'] || 'Total Liabilities'}
              </h2>
            </div>
            <button
              onClick={() => setIsModalOpen(true)}
              aria-label="Inspect itemized liabilities breakdown"
              className="h-[28px] px-3 rounded-full bg-[var(--pf-control-track)] hover:bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] border border-transparent hover:border-[var(--pf-border)] text-[11px] font-medium transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
              title="Inspect itemized liabilities breakdown"
            >
              <Eye className="w-3 h-3 opacity-80" />
              <span>{totalDebtsCount} {totalDebtsCount === 1 ? 'Debt' : 'Debts'}</span>
            </button>
          </div>
          {!isPieMode && liabilitiesHeroElement}
        </div>

        {/* Option A Dynamic Breakdown: Donut Pie Chart (H2–H4) */}
        {!isH1 && totalLiabilities > 0 && (
          <CardCategoryBreakdown
            items={liabilityBreakdownItems}
            total={totalLiabilities}
            height={cardHeight}
            width={cardWidth}
            density={layoutDensity}
            centerLabel="Total Debt"
            centerSublabel={`${totalDebtsCount} ${totalDebtsCount === 1 ? 'Debt' : 'Debts'}`}
            valuePrefix="-"
            formatValue={formatCompactCurrency}
            minPieHeight={pieMinHeight}
            minPieCategories={pieMinCategories}
            heroSlot={isPieMode ? liabilitiesHeroElement : undefined}
            className={isPieMode ? (isH2 ? "mt-0.5" : "mt-1.5") : isH2 ? "my-2 flex-1 justify-center" : "my-1.5"}
          />
        )}

        {/* Itemized Accounts List */}
        {isH1 ? (
                <div className="text-[10.5px] sm:text-[11px] leading-none text-[#A1A1AA] flex items-center justify-between gap-2 min-w-0 mt-auto">
                  <span className="truncate">{totalDebtsCount} Liabilities</span>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(true)}
                    className="text-zinc-300 hover:text-[#F4F4F5] cursor-pointer font-medium shrink-0"
                  >
                    <span className="hidden @card-narrow:inline">View Breakdown</span>
                    <span className="@card-narrow:hidden">Details</span>
                  </button>
                </div>
              ) : (isH2 || isPieMode) ? null : (
                <div className="pt-1.5 border-t border-white/[0.06] flex-1 min-h-0 overflow-hidden divide-y divide-white/[0.05] pr-0.5">
            {rentalPropsWithDebt.slice(0, 1).map((p) => {
              const debtAmt = Number(p.mortgageBalance) || 0;
              const pct = totalLiabilities > 0 ? (debtAmt / totalLiabilities) * 100 : 0;
              return (
                <div
                  key={`rental-debt-${p.id}`}
                  className="flex items-center justify-between py-1.5 px-1 hover:bg-white/[0.02] transition-all text-xs min-w-0 gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Building2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="font-medium text-[#F4F4F5] truncate">{p.name}</span>
                      <span className="hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded border font-medium shrink-0 bg-zinc-800/70 text-zinc-300 border-white/[0.06]">
                        Rental Mortgage
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      <span className="truncate">{p.city}, {p.state}</span>
                      <span className="shrink-0">·</span>
                      <span className="tabular-nums shrink-0">{pct.toFixed(1)}%</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="tabular-nums font-semibold text-[#F4F4F5] block">
                      -${debtAmt.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                </div>
              );
            })}

            {liabilityAccounts.slice(0, cardHeight === 3 ? (rentalPropsWithDebt.length > 0 ? 1 : 2) : (rentalPropsWithDebt.length > 0 ? 2 : 3)).map((acc) => {
              const bal = Math.abs(Number(acc.balance));
              const pct = totalLiabilities > 0 ? (bal / totalLiabilities) * 100 : 0;
              const own = (acc.ownership || 'joint') as AccountOwnership;

              return (
                <div
                  key={acc.id}
                  className="flex items-center justify-between py-1 px-1 hover:bg-white/[0.02] transition-all text-xs min-w-0 gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-medium text-[#F4F4F5] truncate">{acc.name}</span>
                      {acc.ownership && (
                        <OwnerBadge
                          owner={own}
                          size="compact"
                          className="hidden @card-std:inline-flex"
                        />
                      )}
                    </div>
                    <div className="text-[10.5px] text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                      {acc.orgName && <span className="truncate">{acc.orgName}</span>}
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
              <div className="overflow-y-auto flex-1 divide-y divide-white/[0.06] pr-1 card-scroll-container">
                {filteredRentalsDebtModal.map((p) => {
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

                  return (
                    <div
                      key={acc.id}
                      className="py-3.5 px-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-[#F4F4F5] truncate">{acc.name}</span>
                          <OwnerBadge owner={own} size="compact" />
                        </div>
                        <div className="flex items-center gap-2 text-zinc-400 text-[11px]">
                          {acc.orgName && <span>{acc.orgName}</span>}
                          <span>·</span>
                          <span className="capitalize">{CATEGORY_LABELS[getAccountCategory(acc, classifications)]?.label || acc.type || 'Liability'}</span>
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
                <span>{filteredLiabilitiesModal.length + filteredRentalsDebtModal.length} obligations listed</span>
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
  isEditMode?: boolean;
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
  isEditMode = false,
}) => {
  const { cssColor: projColor } = useChartColor('nw_projection_10yr', 'emerald');
  const [horizonYears, setHorizonYears] = useState<number>(10);
  const [cagrRate, setCagrRate] = useState<number>(0.07);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(1000);
  const [showConfig, setShowConfig] = useState<boolean>(false);

  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  const assetAccounts = accounts.filter((a) => isAssetAccount(a, classifications));

  const rentalPropsList = useMemo(
    () => (rentalProperties !== undefined ? rentalProperties : loadRentalProperties()),
    [rentalProperties]
  );
  const rentalRealEstateTotal = rentalPropsList.reduce((sum, p) => sum + (Number(p.estimatedMarketValue) || 0), 0);

  const liveAssetsTotal = assetAccounts.reduce((sum, a) => sum + Number(a.balance), 0) + rentalRealEstateTotal;

  const liabilityAccounts = accounts.filter((a) => {
    if (!isLiabilityAccount(a, classifications)) return false;
    const t = (a.type || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    const resolvedCat = getAccountCategory(a, classifications);
    if (t.includes('loan') || t.includes('mortgage') || n.includes('loan') || n.includes('mortgage') || resolvedCat === 'loan_debt') {
      return false;
    }
    return true;
  });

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
      {/* Top Header: Canonical Top-Right Horizon Slider + Clean Subtitle/Gain Row */}
      <div className={clsx("flex flex-col shrink-0 min-w-0", isH1 ? "gap-0 mb-1" : "gap-1 mb-1.5")}>
        {/* Row 1: Title + Current NW pill | Horizon Presets + Tune Button (H2-H4) or Gain pill (H1) */}
        <div className={clsx("flex items-center justify-between gap-2 min-w-0", isH1 && "h-5 sm:h-6")}>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <TrendingUp className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              {customTitles['nw_projection_10yr'] || `${horizonYears}-Year Net Worth Projection`}
            </h2>
            {isEditMode && !isH1 && (
              <ChartColorPicker
                cardId="nw_projection_10yr"
                defaultColorId="emerald"
                label="Net Worth Projection"
                compact
              />
            )}
          </div>

          {isH1 ? (
            <ChartPeriodDelta
              isPositive={totalGainDollar >= 0}
              amountLabel={`${totalGainDollar >= 0 ? '+' : ''}${formatCompactSignedCurrency(totalGainDollar)}`}
              detail={
                <span className="hidden @card-std:inline">
                  {' '}(+{totalGainPct}% {horizonYears}Y)
                </span>
              }
            />
          ) : (
            <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto no-scrollbar">
              {/* Horizon Presets */}
              <SegmentedPillControl
                options={[
                  { id: '5', label: '5Y' },
                  { id: '10', label: '10Y' },
                  { id: '15', label: '15Y' },
                  { id: '20', label: '20Y' },
                ]}
                value={String(horizonYears)}
                onChange={(yr) => setHorizonYears(Number(yr))}
                tone="emerald"
                ariaLabel="Net worth projection horizon"
              />

              <GraphToggleChip
                pressed={showConfig}
                onClick={() => setShowConfig(!showConfig)}
                tone="emerald"
                ariaLabel="Adjust Growth Rate and Monthly Savings"
                ariaExpanded={showConfig}
                title="Adjust Growth Rate & Monthly Savings"
                icon={<Sliders className="w-3.5 h-3.5" />}
              />
            </div>
          )}
        </div>

        {/* Row 2: 26px Hero Projected Balance + inline Option A Projected Delta + quiet CAGR */}
        {!isH1 && (
          <div
            data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
            className={clsx(
              'flex items-baseline justify-start flex-wrap tabular-nums min-w-0',
              CARD_DESIGN_RULES.areaChart.deltaGapClass
            )}
          >
            <CurrencyDisplay
              value={terminalVal}
              showCents={false}
              animate
              className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold text-[var(--pf-ink)] leading-none shrink-0')}
            />
            <ChartPeriodDelta
              isPositive={totalGainDollar >= 0}
              amountLabel={`${totalGainDollar >= 0 ? '+' : ''}${formatCompactSignedCurrency(totalGainDollar)}`}
              detail={
                <span className="hidden @card-std:inline">
                  {' '}(+{totalGainPct}% {horizonYears}Y)
                </span>
              }
            />
            <span className="hidden @card-wide:inline text-[11px] sm:text-xs tabular-nums text-[var(--pf-ink-muted)] truncate min-w-0 leading-none">
              · {(cagrRate * 100).toFixed(0)}% CAGR + ${monthlyContribution.toLocaleString()}/mo
            </span>
          </div>
        )}
      </div>

      {/* Parameter Tuning Bar when opened (overlay popover at H2 so chart never collapses) */}
      <AnimatePresence initial={false}>
        {showConfig && !isH1 && (
          <motion.div
            key="nw-proj-tuning-bar"
            initial={{ opacity: 0, y: isH2 ? -4 : 0, height: isH2 ? 'auto' : 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto', transition: COLLAPSE_ENTER }}
            exit={{ opacity: 0, y: isH2 ? -3 : 0, height: isH2 ? 'auto' : 0, transition: EXIT_FAST }}
            className={clsx(
              "p-2.5 border rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0 overflow-hidden",
              isH2
                ? "absolute left-3 right-3 top-[78px] z-20 bg-[var(--pf-surface)] border-[var(--pf-border-strong)] shadow-xl"
                : "mb-2 bg-[var(--pf-surface-alt)] border-[var(--pf-border)]"
            )}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[var(--pf-ink-muted)] text-[11px] font-medium">Expected CAGR:</span>
              <SegmentedPillControl
                options={[0.05, 0.07, 0.08, 0.10].map((rate) => ({
                  id: String(rate),
                  label: `${Math.round(rate * 100)}%`,
                }))}
                value={String(cagrRate)}
                onChange={(val) => setCagrRate(Number(val))}
                tone="emerald"
                ariaLabel="Expected annual CAGR"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[var(--pf-ink-muted)] text-[11px] font-medium">Monthly Savings:</span>
              <SegmentedPillControl
                options={[0, 500, 1000, 1500, 2000].map((amt) => ({
                  id: String(amt),
                  label: `$${amt >= 1000 ? `${amt / 1000}k` : amt}/mo`,
                }))}
                value={String(monthlyContribution)}
                onChange={(val) => setMonthlyContribution(Number(val))}
                tone="emerald"
                ariaLabel="Monthly savings contribution"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isH1 ? (
        /* Height 1 Summary */
        <CardMetricStrip
          className="my-auto"
          divided
          items={[
            { id: 'now', label: `Now (${currentYear})`, value: formatCompactSignedCurrency(exactNetWorth), valueClassName: 'text-[var(--pf-ink)]' },
            { id: 'mid', label: `Yr ${midpointIndex}`, value: formatCompactSignedCurrency(midpointVal), valueClassName: 'text-[var(--pf-ink)]' },
            { id: 'end', label: `Yr ${horizonYears}`, value: formatCompactSignedCurrency(terminalVal), valueClassName: 'text-[var(--pf-pos-ink)]' },
          ]}
        />
      ) : (
        <div className="w-full flex-1 min-h-0 flex flex-col justify-between gap-1">
          {(() => {
            const projValues = dynamicProjectionData.map((d: any) => Number(d.value) || 0);
            const projFormatter = makeCurrencyAxisFormatter(projValues);
            const edgeTicks = getEdgeMinMaxLabels(projValues, projFormatter);
            const projYDomain = computeAreaYDomain(projValues, { floorZero: true });
            return (
              <div data-chart-wave={chartReplayWave} className="w-full flex-1 min-h-[76px] relative">
                <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} bottomOffsetClass="bottom-[30px]" />
                <ResponsiveContainer width="100%" height="100%" debounce={60}>
                  <AreaChart data={dynamicProjectionData} margin={NORDIC_AREA_CHART_MARGIN}>
                    <defs>
                      <linearGradient id={nwProjGradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={projColor} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                        <stop offset="100%" stopColor={projColor} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="year"
                      stroke="var(--pf-border)"
                      tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={24}
                    />
                    <YAxis hide domain={projYDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                    <Tooltip
                      cursor={NORDIC_AREA_CURSOR}
                      contentStyle={{ backgroundColor: 'var(--pf-surface)', border: '1px solid var(--pf-border-strong)', borderRadius: '8px', color: 'var(--pf-ink)', fontSize: '11.5px' }}
                      itemStyle={{ color: projColor }}
                      formatter={(value, _name, item: any) => {
                        const numVal = Number(value ?? 0);
                        const gain = Number(item?.payload?.gain ?? 0);
                        return [
                          `$${numVal.toLocaleString()} (+${gain > 0 ? '$' + gain.toLocaleString() : '$0'} growth)`,
                          'Projected Net Worth',
                        ];
                      }}
                      labelFormatter={(label) => `Year ${label} (${Number(label) - currentYear === 0 ? 'Current Baseline' : `${Number(label) - currentYear} yrs from now`})`}
                    />
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="value"
                      name="Net Worth"
                      stroke={projColor}
                      strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                      fillOpacity={1}
                      fill={`url(#${nwProjGradId})`}
                      dot={false}
                      activeDot={getNordicActiveDot(projColor)}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            );
          })()}

          {/* Milestone Footer (shown at H3/H4 so H2 keeps full vertical plot height) */}
          {!isH2 && (
            <div className="pt-1.5 border-t border-[var(--pf-border)] shrink-0 mt-0.5">
              <CardMetricStrip
                divided
                items={[
                  { id: 'now', label: 'Current', value: formatCompactSignedCurrency(exactNetWorth), valueClassName: 'text-[var(--pf-ink)]' },
                  { id: 'mid', label: `${midpointIndex}Y Milestone`, value: formatCompactSignedCurrency(midpointVal), valueClassName: 'text-[var(--pf-ink)]' },
                  { id: 'end', label: `${horizonYears}Y Target`, value: formatCompactSignedCurrency(terminalVal), valueClassName: 'text-[var(--pf-pos-ink)]' },
                ]}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

