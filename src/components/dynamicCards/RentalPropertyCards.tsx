import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Home, DollarSign, Percent, TrendingUp, ShieldCheck, Users, Wrench,
  Calendar, ArrowUpRight, ArrowDownRight, Edit3, Plus, CheckCircle,
  AlertCircle, Building, PieChart as PieIcon, FileText, Check, X, Info,
  LineChart, Activity
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  ReferenceLine
} from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, normalizeDensity } from '../../layoutConfig';
import {
  CARD_DESIGN_RULES,
  UNIFIED_BAR_RADIUS_TUPLE,
  NORDIC_AREA_CURSOR,
  NORDIC_AREA_CHART_MARGIN,
  NORDIC_AREA_YAXIS_PADDING,
  getNordicActiveDot,
  getEdgeMinMaxLabels,
  computeAreaYDomain,
} from '../../cardDesignRules';
import { CardIconBadge, CardMetricStrip, CardProgressBar, ChartEdgeMinMaxTicks, ChartPeriodDelta, SegmentedPillControl, UNIFIED_CHART_GRID_PROPS } from '../cards/CardPrimitives';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { RentalProperty, MaintenanceExpense, PropertyUpgrade, RentalCalculations } from '../../types/rental';
import { calculateRentalMetrics } from '../../lib/rentalStorage';
import { makeCurrencyAxisFormatter, useStableGradientId } from '../../lib/chartPlottingUtils';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { getLocalIsoDate, parseLocalDate } from '../../lib/transactionUtils';
import { useChartReplayWave } from '../../lib/motionConfig';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';

interface RentalCardProps {
  key?: React.Key;
  property: RentalProperty;
  onUpdateProperty: (updated: RentalProperty) => void;
  maintenanceExpenses: MaintenanceExpense[];
  upgrades?: PropertyUpgrade[];
  onAddExpense: (expense: MaintenanceExpense) => void;
  height: CardHeight;
  size: CardSize;
  layoutDensity?: string;
  isEditMode?: boolean;
  THEME: {
    bg: string;
    card: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    alert: string;
  };
}

export function RentalPropertyOverviewCard({
  property,
  onUpdateProperty,
  maintenanceExpenses = [],
  upgrades = [],
  height,
  size,
  layoutDensity,
  THEME,
  isEditMode,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const [isEditing, setIsEditing] = useState(false);
  const closeEditing = React.useCallback(() => setIsEditing(false), []);
  const editModalRef = useModalBehavior(isEditing, closeEditing);
  const [editForm, setEditForm] = useState(property);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);

  const isH1 = height === 1;
  const isH2 = height === 2;
  const isH3 = height === 3;
  const isH4 = height === 4;
  const isSmall = size === 'small';
  const isWide = size === 'large';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProperty(editForm);
    setIsEditing(false);
  };

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex items-center justify-between select-text gap-2", padding)}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <Home className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className={getCardHeaderTitleClass(height)}>{property.name}</h2>
              <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-[#27272A] text-emerald-400 shrink-0">
                {property.propertyType}
              </span>
            </div>
            <p className="text-[11px] text-[#A1A1AA] truncate mt-0.5">{property.address}</p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-xs sm:text-sm font-bold text-[#F4F4F5]">
            ${property.estimatedMarketValue.toLocaleString()}
          </div>
          <span className="text-[10px] text-emerald-400 font-medium block">
            {property.mortgageBalance > 0
              ? `$${metrics.equity.toLocaleString()} Equity`
              : `100% Owned (Cash)`}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0 mb-2 sm:mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <Building className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className={getCardHeaderTitleClass(height)}>{property.name}</h2>
              <span className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider px-1.5 sm:px-2 py-0.5 rounded bg-[#27272A] text-emerald-400 border border-emerald-500/20 shrink-0">
                {property.propertyType}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-[#A1A1AA] truncate mt-0.5">{property.address}, {property.city} {property.state}</p>
          </div>
        </div>
        {isEditMode && (
          <button
            onClick={() => {
              setEditForm(property);
              setIsEditing(true);
            }}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-xs text-blue-400 hover:text-blue-300 transition-all flex items-center gap-1.5 shrink-0 shadow-sm"
            title="Edit property details, valuation, and mortgage (Settings Mode)"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Edit Property</span>
          </button>
        )}
      </div>

      {/* Main Stats Grid */}
      <div className={clsx("grid my-auto grid-cols-2 @card-wide:grid-cols-4", (isH2 || isH3) ? "gap-1.5" : "gap-2 sm:gap-2.5")}>
        <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", (isH2 || isH3) ? "px-2 py-1" : "p-2 sm:p-2.5")}>
          <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block uppercase font-medium truncate">Market Valuation</span>
          <span className="text-sm sm:text-base font-semibold text-[#F4F4F5] tabular-nums mt-0.5 block truncate">
            ${property.estimatedMarketValue.toLocaleString()}
          </span>
          {!isH2 && (
            <span className={clsx("text-[10px] text-emerald-400 font-medium items-center gap-0.5 mt-0.5 truncate", isH3 ? "hidden @card-wide:flex" : "flex")}>
              <ArrowUpRight className="w-3 h-3 shrink-0" />
              <span className="truncate">+{(((property.estimatedMarketValue - property.purchasePrice) / Math.max(1, property.purchasePrice)) * 100).toFixed(1)}% gain</span>
            </span>
          )}
        </div>

        {property.mortgageBalance > 0 ? (
          <>
            <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", (isH2 || isH3) ? "px-2 py-1" : "p-2 sm:p-2.5")}>
              <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block uppercase font-medium truncate">Mortgage Balance</span>
              <span className="text-sm sm:text-base font-semibold text-[#F4F4F5] tabular-nums mt-0.5 block truncate">
                ${property.mortgageBalance.toLocaleString()}
              </span>
              {!isH2 && (
                <span className={clsx("text-[10px] text-[#A1A1AA] tabular-nums mt-0.5 truncate", isH3 ? "hidden @card-wide:block" : "block")}>
                  {property.interestRate}% 30-Yr Fixed
                </span>
              )}
            </div>

            <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", (isH2 || isH3) ? "px-2 py-1" : "p-2 sm:p-2.5")}>
              <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block uppercase font-medium truncate">Net Equity</span>
              <span className="text-sm sm:text-base font-semibold text-emerald-400 tabular-nums mt-0.5 block truncate">
                ${metrics.equity.toLocaleString()}
              </span>
              {!isH2 && (
                <span className={clsx("text-[10px] text-[#A1A1AA] mt-0.5 truncate", isH3 ? "hidden @card-wide:block" : "block")}>
                  {(100 - metrics.loanToValue).toFixed(1)}% Owned
                </span>
              )}
            </div>

            <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", (isH2 || isH3) ? "px-2 py-1" : "p-2 sm:p-2.5")}>
              <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block uppercase font-medium truncate">Loan-to-Value</span>
              <span className="text-sm sm:text-base font-semibold text-[#F4F4F5] tabular-nums mt-0.5 block truncate">
                {metrics.loanToValue.toFixed(1)}%
              </span>
              {!isH2 && (
                <span className={clsx("text-[10px] text-emerald-400 font-medium mt-0.5 truncate", isH3 ? "hidden @card-wide:block" : "block")}>
                  Healthy (&lt;75%)
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", (isH2 || isH3) ? "px-2 py-1" : "p-2 sm:p-2.5")}>
              <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block uppercase font-medium truncate">Purchase Price</span>
              <span className="text-sm sm:text-base font-semibold text-[#F4F4F5] tabular-nums mt-0.5 block truncate">
                ${property.purchasePrice.toLocaleString()}
              </span>
              {!isH2 && (
                <span className={clsx("text-[10px] text-emerald-400 mt-0.5 truncate whitespace-nowrap tabular-nums", isH3 ? "hidden @card-wide:block" : "block")}>
                  Acquired {property.acquireDate || property.yearAcquired}
                </span>
              )}
            </div>

            <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", (isH2 || isH3) ? "px-2 py-1" : "p-2 sm:p-2.5")}>
              <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block uppercase font-medium truncate">Capital Gain</span>
              <span className="text-sm sm:text-base font-semibold text-emerald-400 tabular-nums mt-0.5 block truncate">
                +${Math.max(0, property.estimatedMarketValue - property.purchasePrice).toLocaleString()}
              </span>
              {!isH2 && (
                <span className={clsx("text-[10px] text-emerald-400 font-medium items-center gap-0.5 mt-0.5 truncate", isH3 ? "hidden @card-wide:flex" : "flex")}>
                  <ArrowUpRight className="w-3 h-3 shrink-0" />
                  <span className="truncate">Unrealized Gain</span>
                </span>
              )}
            </div>

            <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", (isH2 || isH3) ? "px-2 py-1" : "p-2 sm:p-2.5")}>
              <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] block uppercase font-medium truncate">Net Cash Flow</span>
              <div className="inline-flex items-baseline mt-0.5 max-w-full">
                <span className={clsx("text-sm sm:text-base font-semibold tabular-nums truncate", metrics.annualNetCashFlow >= 0 ? "text-emerald-400" : "text-rose-400")}>
                  {metrics.annualNetCashFlow >= 0 ? '+' : '-'}${Math.abs(Math.round(metrics.annualNetCashFlow)).toLocaleString()}
                </span>
                <span className="text-[10.5px] font-normal text-[#A1A1AA] ml-0.5 shrink-0">/yr</span>
              </div>
              {!isH2 && (
                <span className={clsx("text-[10px] text-[#A1A1AA] mt-0.5 truncate tabular-nums", isH3 ? "hidden @card-wide:block" : "block")}>
                  {metrics.monthlyNetCashFlow >= 0 ? '+' : '-'}${Math.abs(Math.round(metrics.monthlyNetCashFlow)).toLocaleString()}/mo Net
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Expanded Details for H3/H4 */}
      {(isH3 || isH4) && (
        <div className={clsx("border-t border-[#27272A] grid gap-1.5 text-xs shrink-0 grid-cols-2 @card-wide:grid-cols-4", isH3 ? "mt-1.5 pt-1.5" : "mt-3 pt-3")}>
          <div className="flex flex-col min-w-0">
            <span className="text-[#A1A1AA] truncate">Acquisition Date</span>
            <span className="font-semibold text-emerald-400 mt-0.5 truncate tabular-nums">{property.acquireDate || property.yearAcquired}</span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[#A1A1AA] truncate">
              {property.mortgageBalance > 0 ? "Purchase Price" : "Building Basis"}
            </span>
            <span className="font-semibold text-[#F4F4F5] mt-0.5 truncate tabular-nums">
              ${(property.mortgageBalance > 0 ? property.purchasePrice : Math.max(0, property.purchasePrice - property.landValue)).toLocaleString()}
            </span>
          </div>
          {property.mortgageBalance > 0 ? (
            <div className="flex flex-col min-w-0">
              <span className="text-[#A1A1AA] truncate">Monthly Debt</span>
              <span className="font-semibold text-[#F4F4F5] mt-0.5 truncate tabular-nums">
                ${property.monthlyMortgagePI.toLocaleString()}/mo
              </span>
            </div>
          ) : (
            <div className="flex flex-col min-w-0">
              <span className="text-[#A1A1AA] truncate">Occupancy</span>
              <span className="font-semibold text-emerald-400 mt-0.5 truncate tabular-nums">
                {property.units.length} Units · {Math.round(metrics.occupancyRate)}%
              </span>
            </div>
          )}
          <div className="flex flex-col min-w-0">
            <span className="text-[#A1A1AA] truncate">Management</span>
            <span className="font-semibold text-emerald-400 mt-0.5 truncate">
              {property.isSelfManaged ? 'Self-Managed (0%)' : 'Managed (8%)'}
            </span>
          </div>
        </div>
      )}

      {/* Interactive Modal to Edit Property */}
      {isEditing && typeof document !== 'undefined' && createPortal(
        <div
          ref={editModalRef}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setIsEditing(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Edit Rental Property Details"
        >
          <div
            className="bg-[#18181B] border border-[#27272A] rounded-2xl w-full max-w-lg p-5 sm:p-6 shadow-2xl text-[#F4F4F5] max-h-[90vh] overflow-y-auto no-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#27272A] pb-3 mb-4">
              <h2 className="font-bold text-base text-[#F4F4F5] flex items-center gap-2">
                <Building className="w-4 h-4 text-emerald-400" />
                <span>Edit Rental Property Details</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="Close modal"
                className="text-[#A1A1AA] hover:text-[#F4F4F5] p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Property Name</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Property Type</label>
                  <select
                    value={editForm.propertyType}
                    onChange={(e) => setEditForm({ ...editForm, propertyType: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
                  >
                    <option value="single_family">Single Family Home</option>
                    <option value="duplex">Duplex (2 Units)</option>
                    <option value="triplex">Triplex (3 Units)</option>
                    <option value="fourplex">Fourplex (4 Units)</option>
                    <option value="condo">Condo / Townhouse</option>
                    <option value="commercial">Commercial / Mixed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[#A1A1AA] mb-1">Street Address</label>
                <input
                  type="text"
                  value={editForm.address}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">City</label>
                  <input
                    type="text"
                    value={editForm.city}
                    onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">State</label>
                  <input
                    type="text"
                    value={editForm.state}
                    onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Zip Code</label>
                  <input
                    type="text"
                    value={editForm.zip}
                    onChange={(e) => setEditForm({ ...editForm, zip: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                  />
                </div>
                <div>
                  <label className="block text-emerald-400 font-medium mb-1">Acquire Date</label>
                  <input
                    type="date"
                    value={editForm.acquireDate || `${editForm.yearAcquired || 2021}-01-15`}
                    onChange={(e) => {
                      const d = e.target.value;
                      const yr = parseInt(d.split('-')[0], 10) || editForm.yearAcquired;
                      setEditForm({ ...editForm, acquireDate: d, yearAcquired: yr });
                    }}
                    className="w-full px-2 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#27272A]">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Current Estimated Market Value ($)</label>
                  <input
                    type="number"
                    value={editForm.estimatedMarketValue}
                    onChange={(e) => setEditForm({ ...editForm, estimatedMarketValue: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                    step="1000"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Original Purchase Price ($)</label>
                  <input
                    type="number"
                    value={editForm.purchasePrice}
                    onChange={(e) => setEditForm({ ...editForm, purchasePrice: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                    step="1000"
                  />
                </div>
              </div>

              {/* Annual Expenses */}
              <div className="pt-2 border-t border-[#27272A] space-y-2">
                <label className="block text-xs font-semibold text-[#F4F4F5] uppercase tracking-wide">
                  Annual Property Expenses ($/year)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Annual Property Tax</label>
                    <input
                      type="number"
                      value={editForm.annualPropertyTax ?? (editForm.monthlyPropertyTax ? editForm.monthlyPropertyTax * 12 : 3600)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, annualPropertyTax: val, monthlyPropertyTax: val / 12 });
                      }}
                      className="w-full px-2 py-1.5 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Annual Insurance</label>
                    <input
                      type="number"
                      value={editForm.annualInsurance ?? (editForm.monthlyInsurance ? editForm.monthlyInsurance * 12 : 1440)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, annualInsurance: val, monthlyInsurance: val / 12 });
                      }}
                      className="w-full px-2 py-1.5 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Annual HOA Dues</label>
                    <input
                      type="number"
                      value={editForm.annualHoa ?? (editForm.monthlyHoa ? editForm.monthlyHoa * 12 : 0)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, annualHoa: val, monthlyHoa: val / 12 });
                      }}
                      className="w-full px-2 py-1.5 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Annual Maintenance</label>
                    <input
                      type="number"
                      value={editForm.annualMaintenance ?? 2400}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, annualMaintenance: val });
                      }}
                      className="w-full px-2 py-1.5 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Financing Method Toggle */}
              <div className="pt-2 border-t border-[#27272A] space-y-2">
                <label className="block text-[#A1A1AA] text-xs font-medium">Financing Method</label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#27272A] border border-[#3F3F46]">
                  <button
                    type="button"
                    onClick={() => {
                      setEditForm({
                        ...editForm,
                        financingType: 'cash',
                        mortgageBalance: 0,
                        interestRate: 0,
                        monthlyMortgagePI: 0,
                        initialCashInvested: editForm.purchasePrice,
                      });
                    }}
                    className={clsx(
                      "py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1",
                      editForm.financingType !== 'mortgage' && editForm.mortgageBalance === 0
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                    )}
                  >
                    <span>💵 Purchased in Cash (Free & Clear)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const bal = editForm.mortgageBalance > 0 ? editForm.mortgageBalance : Math.round(editForm.purchasePrice * 0.75);
                      setEditForm({
                        ...editForm,
                        financingType: 'mortgage',
                        mortgageBalance: bal,
                        interestRate: editForm.interestRate > 0 ? editForm.interestRate : 6.5,
                        monthlyMortgagePI: editForm.monthlyMortgagePI > 0 ? editForm.monthlyMortgagePI : Math.round(bal * 0.00632),
                      });
                    }}
                    className={clsx(
                      "py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1",
                      editForm.financingType === 'mortgage' || editForm.mortgageBalance > 0
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                    )}
                  >
                    <span>🏦 Financed (Mortgage Loan)</span>
                  </button>
                </div>

                {editForm.financingType === 'mortgage' || editForm.mortgageBalance > 0 ? (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div>
                      <label className="block text-[#A1A1AA] mb-1 text-xs">Mortgage Balance ($)</label>
                      <input
                        type="number"
                        value={editForm.mortgageBalance}
                        onChange={(e) => setEditForm({ ...editForm, mortgageBalance: parseFloat(e.target.value) || 0 })}
                        className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[#A1A1AA] mb-1 text-xs">Interest Rate (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.interestRate}
                        onChange={(e) => setEditForm({ ...editForm, interestRate: parseFloat(e.target.value) || 0 })}
                        className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[#A1A1AA] mb-1 text-xs">Monthly P&I ($)</label>
                      <input
                        type="number"
                        value={editForm.monthlyMortgagePI}
                        onChange={(e) => setEditForm({ ...editForm, monthlyMortgagePI: parseFloat(e.target.value) || 0 })}
                        className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs tabular-nums"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>Purchased in cash (Free & Clear). 100% unencumbered equity.</span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl border border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold shadow-lg shadow-emerald-500/20"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export function RentalCashflowPnlCard({
  property,
  onUpdateProperty,
  maintenanceExpenses = [],
  upgrades = [],
  height,
  size,
  layoutDensity,
  THEME,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const [viewMode, setViewMode] = useState<'monthly' | 'annual'>('monthly');
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isCash = property.monthlyMortgagePI === 0;
  const multiplier = viewMode === 'annual' ? 12 : 1;
  const isH1 = height === 1;
  const isH2 = height === 2;
  const isSmall = size === 'small';

  const annualTax = property.annualPropertyTax !== undefined ? Number(property.annualPropertyTax) : (Number(property.monthlyPropertyTax) || 0) * 12;
  const annualIns = property.annualInsurance !== undefined ? Number(property.annualInsurance) : (Number(property.monthlyInsurance) || 0) * 12;
  const annualHoa = property.annualHoa !== undefined ? Number(property.annualHoa) : (Number(property.monthlyHoa) || 0) * 12;
  const annualMaint = property.annualMaintenance !== undefined ? Number(property.annualMaintenance) : 2400;
  const annualMgmt = (Number(property.monthlyManagementFee) || 0) * 12;

  const grossRent = viewMode === 'annual' ? metrics.annualGrossRent : metrics.grossMonthlyRent;
  const mortgagePI = (Number(property.monthlyMortgagePI) || 0) * multiplier;
  const propertyTax = viewMode === 'annual' ? annualTax : annualTax / 12;
  const insurance = viewMode === 'annual' ? annualIns : annualIns / 12;
  const hoa = viewMode === 'annual' ? annualHoa : annualHoa / 12;
  const maintenanceEst = viewMode === 'annual' ? annualMaint : annualMaint / 12;
  const mgmtFee = viewMode === 'annual' ? annualMgmt : annualMgmt / 12;
  const totalExpenses = mortgagePI + propertyTax + insurance + hoa + maintenanceEst + mgmtFee;
  const netCashFlow = grossRent - totalExpenses;

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-6 h-6 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
              <DollarSign className="w-3.5 h-3.5" />
            </div>
            <h2 className={getCardHeaderTitleClass(height)}>Net Rental Cash Flow</h2>
          </div>
          <span className="text-[11px] font-semibold text-emerald-400 tabular-nums shrink-0 whitespace-nowrap">
            +${Math.round(grossRent).toLocaleString()} in
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-auto min-w-0">
          <div className="inline-flex items-baseline min-w-0">
            <CurrencyDisplay
              value={Math.round(metrics.monthlyNetCashFlow)}
              showSign="always"
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-emerald-400")}
            />
            <span className="text-xs font-medium text-[#71717A] ml-0.5 shrink-0">/mo</span>
          </div>
          <span className="hidden @card-std:inline text-[11px] text-rose-400 tabular-nums shrink-0 whitespace-nowrap">
            -${Math.round(totalExpenses).toLocaleString()} out
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header */}
      <div className={clsx("flex items-center justify-between gap-2 shrink-0 min-w-0", (isH2 || height === 3) ? "mb-1.5" : "mb-2 sm:mb-3")}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <DollarSign className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(height)}>Rental Cash Flow & P&L</h2>
            <p className="text-[11px] sm:text-xs text-[#A1A1AA] truncate">
              {isCash ? "Gross Operating Income vs. Annualized Property Expenses" : "Operating Income vs. Debt & Annualized Expenses"}
            </p>
          </div>
        </div>

        <div className="shrink-0 max-w-full overflow-x-auto no-scrollbar">
          <SegmentedPillControl
            options={[
              { id: 'monthly' as const, label: 'Monthly', shortLabel: 'Mo' },
              { id: 'annual' as const, label: 'Annual', shortLabel: 'Yr' },
            ]}
            value={viewMode}
            onChange={setViewMode}
            tone="emerald"
            ariaLabel="Rental P&L period"
          />
        </div>
      </div>

      {/* Top Banner KPI */}
      <div className={clsx("rounded-xl bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30 flex items-center justify-between gap-2 shrink-0 min-w-0", isH2 ? "px-2.5 py-1.5 mb-1.5" : height === 3 ? "p-2 mb-1.5" : "p-2.5 sm:p-3 mb-2")}>
        <div className="min-w-0">
          <span className="text-[10px] uppercase font-semibold text-[var(--pf-pos-ink)] block tracking-wider truncate">
            Net {viewMode === 'annual' ? 'Annual' : 'Monthly'} Cash Flow
          </span>
          <span className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-[var(--pf-ink)] block mt-0.5")}>
            <CurrencyDisplay value={Math.round(netCashFlow)} showSign="always" showCents={false} animate compactLargeOnMobile={false} />
          </span>
        </div>
        <div className="text-right shrink-0">
          <span className="text-[10px] text-[var(--pf-ink-sec)] block">
            <span className="@card-std:hidden">NOI</span>
            <span className="hidden @card-std:inline">Net Operating Income</span>
          </span>
          <span className="text-xs sm:text-sm font-semibold text-[var(--pf-ink)]">
            <CurrencyDisplay value={Math.round(viewMode === 'annual' ? metrics.annualNOI : metrics.monthlyNOI)} showSign="always" showCents={false} secondary animate compactLargeOnMobile={false} />
          </span>
        </div>
      </div>

      {/* Breakdown Rows */}
      {isH2 ? (
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col justify-center gap-1 text-xs">
          <div className="flex items-center justify-between rounded-lg bg-[#18181B] border border-[#27272A] px-2 py-1 min-w-0 gap-2">
            <span className="font-medium text-[#F4F4F5] truncate">Gross Rent ({property.units.length} units)</span>
            <span className="font-semibold text-emerald-400 shrink-0 tabular-nums">+${Math.round(grossRent).toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#18181B]/70 border border-[#27272A] px-2 py-1 min-w-0 gap-2">
            <span className="text-[#A1A1AA] truncate">Total OpEx{!isCash ? ' & Mortgage' : ''}</span>
            <span className="tabular-nums text-rose-400 font-semibold shrink-0">-${Math.round((isCash ? 0 : mortgagePI) + propertyTax + insurance + hoa + maintenanceEst + mgmtFee).toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <div className={clsx(
          "flex-1 min-h-0 overflow-hidden no-scrollbar pr-0.5 text-xs",
          height === 3 ? "space-y-1" : "space-y-1.5"
        )}>
          {/* Gross Rent */}
          <div className={clsx("flex items-center justify-between rounded-lg bg-[#18181B] border border-[#27272A] min-w-0 gap-2", height === 3 ? "px-2 py-1" : "p-1.5 sm:p-2")}>
            <span className="font-medium text-[#F4F4F5] flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="truncate">Gross Rental Income ({property.units.length} units)</span>
            </span>
            <span className="font-semibold text-emerald-400 shrink-0 tabular-nums">+${Math.round(grossRent).toLocaleString()}</span>
          </div>

          {/* Mortgage P&I - Only shown if mortgaged */}
          {!isCash && (
            <div className={clsx("flex items-center justify-between rounded-lg bg-[#18181B]/70 border border-[#27272A] min-w-0 gap-2", height === 3 ? "px-2 py-1" : "p-1.5 sm:p-2")}>
              <span className="text-[#A1A1AA] flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                <span className="truncate">Mortgage P&amp;I</span>
              </span>
              <span className="tabular-nums text-[#F4F4F5] shrink-0">-${Math.round(mortgagePI).toLocaleString()}</span>
            </div>
          )}

          {/* Property Taxes */}
          <div className={clsx("flex items-center justify-between rounded-lg bg-[#18181B]/70 border border-[#27272A] min-w-0 gap-2", height === 3 ? "px-2 py-1" : "p-1.5 sm:p-2")}>
            <span className="text-[#A1A1AA] flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              <span className="truncate">{height === 3 ? 'Property Taxes' : `Property Taxes ($${annualTax.toLocaleString()}/yr)`}</span>
            </span>
            <span className="tabular-nums text-[#F4F4F5] shrink-0">-${Math.round(propertyTax).toLocaleString()}</span>
          </div>

          {/* Landlord Insurance */}
          <div className={clsx("flex items-center justify-between rounded-lg bg-[#18181B]/70 border border-[#27272A] min-w-0 gap-2", height === 3 ? "px-2 py-1" : "p-1.5 sm:p-2")}>
            <span className="text-[#A1A1AA] flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
              <span className="truncate">{height === 3 ? 'Insurance' : `Landlord Insurance ($${annualIns.toLocaleString()}/yr)`}</span>
            </span>
            <span className="tabular-nums text-[#F4F4F5] shrink-0">-${Math.round(insurance).toLocaleString()}</span>
          </div>

          {/* HOA Dues (if any) */}
          {annualHoa > 0 && height >= 4 && (
            <div className="flex items-center justify-between rounded-lg bg-[#18181B]/70 border border-[#27272A] p-1.5 sm:p-2 min-w-0 gap-2">
              <span className="text-[#A1A1AA] flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                <span className="truncate">HOA Dues (${annualHoa.toLocaleString()}/yr)</span>
              </span>
              <span className="tabular-nums text-[#F4F4F5] shrink-0">-${Math.round(hoa).toLocaleString()}</span>
            </div>
          )}

          {/* Maintenance Reserve */}
          <div className={clsx("flex items-center justify-between rounded-lg bg-[#18181B]/70 border border-[#27272A] min-w-0 gap-2", height === 3 ? "px-2 py-1" : "p-1.5 sm:p-2")}>
            <span className="text-[#A1A1AA] flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-purple-400 shrink-0" />
              <span className="truncate">{height === 3 ? 'Maintenance' : `Maintenance & CapEx ($${annualMaint.toLocaleString()}/yr)`}</span>
            </span>
            <span className="tabular-nums text-[#F4F4F5] shrink-0">-${Math.round(maintenanceEst).toLocaleString()}</span>
          </div>

          {/* Management Fee (if any) */}
          {annualMgmt > 0 && height >= 4 && (
            <div className="flex items-center justify-between rounded-lg bg-[#18181B]/70 border border-[#27272A] p-1.5 sm:p-2 min-w-0 gap-2">
              <span className="text-[#A1A1AA] flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-indigo-400 shrink-0" />
                <span className="truncate">Mgmt Fee (${annualMgmt.toLocaleString()}/yr)</span>
              </span>
              <span className="tabular-nums text-[#F4F4F5] shrink-0">-${Math.round(mgmtFee).toLocaleString()}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function RentalInvestmentMetricsCard({
  property,
  maintenanceExpenses = [],
  upgrades = [],
  height,
  size,
  layoutDensity,
  THEME,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isCash = property.monthlyMortgagePI === 0;
  const invested = Number(property.initialCashInvested) || Math.max(0, (Number(property.purchasePrice) || 0) - (Number(property.mortgageBalance) || 0)) || 350000;
  const appreciation = property.estimatedMarketValue * 0.03;
  const monthlyRate = (Number(property.interestRate) || 0) / 100 / 12;
  const monthlyPI = Number(property.monthlyMortgagePI) || 0;
  let principalPaydown = 0;
  if (monthlyPI > 0 && Number(property.mortgageBalance) > 0 && monthlyRate > 0 && monthlyPI > Number(property.mortgageBalance) * monthlyRate) {
    let bal = Number(property.mortgageBalance);
    for (let m = 0; m < 12 && bal > 0; m++) {
      const interest = bal * monthlyRate;
      const principal = Math.min(bal, monthlyPI - interest);
      principalPaydown += principal;
      bal -= principal;
    }
  } else if (monthlyPI > 0) {
    principalPaydown = monthlyPI * 12 * 0.35;
  }
  const totalReturn = metrics.annualNetCashFlow + principalPaydown + appreciation;
  const totalRoi = ((totalReturn / Math.max(1, invested)) * 100).toFixed(1);
  const isH1 = height === 1;
  const isH2 = height === 2;
  const isCompact = normalizeDensity(layoutDensity) === 'compact';

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-6 h-6 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
              <Percent className="w-3.5 h-3.5" />
            </div>
            <h2 className={getCardHeaderTitleClass(height)}>Investment Yield</h2>
          </div>
          <span className="text-[11px] font-semibold text-emerald-400 tabular-nums shrink-0 whitespace-nowrap">
            CoC {metrics.cashOnCashReturn.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-auto min-w-0">
          <div className="inline-flex items-baseline min-w-0">
            <span className={clsx(getKpiHeroSizeClass(height), "kpi-hero font-semibold leading-none text-emerald-400 tabular-nums")}>
              {metrics.capRate.toFixed(2)}%
            </span>
            <span className="text-xs font-medium text-[#A1A1AA] ml-1 shrink-0">Cap</span>
          </div>
          <span className="hidden @card-std:inline text-[11px] text-[#A1A1AA] tabular-nums shrink-0 whitespace-nowrap">
            {isCash
              ? `OER ${((metrics.monthlyOperatingExpenses / Math.max(1, metrics.grossMonthlyRent)) * 100).toFixed(0)}%`
              : `DSCR ${metrics.dscr.toFixed(2)}x`}
            {' · '}GRM {metrics.grossRentMultiplier.toFixed(1)}x
          </span>
        </div>
      </div>
    );
  }

  const isTightH2 = isH2 && isCompact;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
      {/* Header */}
      <div className={clsx("flex items-center justify-between gap-2 shrink-0 min-w-0", isTightH2 ? "mb-1" : isH2 ? "mb-1.5" : "mb-2 sm:mb-3")}>
        <div className="flex items-center gap-2 min-w-0">
          <div className={clsx(
            "rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0",
            isH2 ? "w-6 h-6" : "w-8 h-8"
          )}>
            <Percent className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className={getCardHeaderTitleClass(height)}>Key Investment Metrics</h2>
            {!isH2 && (
              <p className="text-[11px] sm:text-xs text-[#A1A1AA] truncate">Institutional Return &amp; Solvency Benchmarks</p>
            )}
          </div>
        </div>
      </div>

      {/* 4 Core Real Estate Metrics */}
      <div className={clsx("grid my-auto grid-cols-2 @card-wide:grid-cols-4", isH2 ? "gap-1.5" : "gap-2 sm:gap-2.5")}>
        {/* Cap Rate */}
        <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] relative group min-w-0", isH2 ? "p-1.5" : "p-2 sm:p-2.5")}>
          <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] uppercase font-medium truncate whitespace-nowrap">Cap Rate</span>
            <span className="hidden @card-narrow:inline text-[9px] px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-semibold shrink-0 whitespace-nowrap">
              Top 20%
            </span>
          </div>
          <span className={clsx("font-semibold text-[#F4F4F5] block tabular-nums truncate", isH2 ? "mt-0.5 text-sm sm:text-base leading-tight" : "mt-1 text-base sm:text-xl")}>
            {metrics.capRate.toFixed(2)}%
          </span>
          {!isH2 && <p className="text-[9px] sm:text-[10px] text-[#71717A] mt-0.5 truncate">Annual NOI / Value</p>}
        </div>

        {/* Cash-on-Cash Return */}
        <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] relative group min-w-0", isH2 ? "p-1.5" : "p-2 sm:p-2.5")}>
          <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] uppercase font-medium truncate whitespace-nowrap">Cash-on-Cash</span>
            <span className="hidden @card-narrow:inline text-[9px] px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-semibold shrink-0 whitespace-nowrap">
              {metrics.cashOnCashReturn >= 7 ? "Excellent" : "Solid"}
            </span>
          </div>
          <span className={clsx("font-semibold text-emerald-400 block tabular-nums truncate", isH2 ? "mt-0.5 text-sm sm:text-base leading-tight" : "mt-1 text-base sm:text-xl")}>
            {metrics.cashOnCashReturn.toFixed(2)}%
          </span>
          {!isH2 && (
            <p className="text-[9px] sm:text-[10px] text-[#71717A] mt-0.5 truncate">
              Net Return / ${Math.round(invested / 1000)}k
            </p>
          )}
        </div>

        {/* Debt Coverage when mortgaged, or Operating Expense Ratio when cash */}
        {isCash ? (
          <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] relative group min-w-0", isH2 ? "p-1.5" : "p-2 sm:p-2.5")}>
            <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
              <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] uppercase font-medium truncate whitespace-nowrap">OpEx Ratio</span>
              <span className="hidden @card-narrow:inline text-[9px] px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-semibold shrink-0 whitespace-nowrap">
                Optimal
              </span>
            </div>
            <span className={clsx("font-semibold text-[#F4F4F5] block tabular-nums truncate", isH2 ? "mt-0.5 text-sm sm:text-base leading-tight" : "mt-1 text-base sm:text-xl")}>
              {((metrics.monthlyOperatingExpenses / Math.max(1, metrics.grossMonthlyRent)) * 100).toFixed(1)}%
            </span>
            {!isH2 && <p className="text-[9px] sm:text-[10px] text-[#71717A] mt-0.5 truncate">Expenses / Revenue</p>}
          </div>
        ) : (
          <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] relative group min-w-0", isH2 ? "p-1.5" : "p-2 sm:p-2.5")}>
            <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
              <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] uppercase font-medium truncate whitespace-nowrap">Debt Cover</span>
              <span className="hidden @card-narrow:inline text-[9px] px-1 py-0.5 rounded bg-blue-500/15 text-blue-400 font-semibold shrink-0 whitespace-nowrap">
                Bankable
              </span>
            </div>
            <span className={clsx("font-semibold text-[#F4F4F5] block tabular-nums truncate", isH2 ? "mt-0.5 text-sm sm:text-base leading-tight" : "mt-1 text-base sm:text-xl")}>
              {metrics.dscr.toFixed(2)}x
            </span>
            {!isH2 && <p className="text-[9px] sm:text-[10px] text-[#71717A] mt-0.5 truncate">NOI / Debt Service</p>}
          </div>
        )}

        {/* Gross Rent Multiplier */}
        <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] relative group min-w-0", isH2 ? "p-1.5" : "p-2 sm:p-2.5")}>
          <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-[#A1A1AA] uppercase font-medium truncate whitespace-nowrap">Gross Rent Mult.</span>
            <span className="hidden @card-narrow:inline text-[9px] px-1 py-0.5 rounded bg-purple-500/15 text-purple-400 font-semibold shrink-0 whitespace-nowrap">
              Favorable
            </span>
          </div>
          <span className={clsx("font-semibold text-[#F4F4F5] block tabular-nums truncate", isH2 ? "mt-0.5 text-sm sm:text-base leading-tight" : "mt-1 text-base sm:text-xl")}>
            {metrics.grossRentMultiplier.toFixed(1)}x
          </span>
          {!isH2 && <p className="text-[9px] sm:text-[10px] text-[#71717A] mt-0.5 truncate">Price / Annual Rent</p>}
        </div>
      </div>

      {!isH2 && (
        <div className="rounded-xl bg-[#18181B]/50 border border-[#27272A] flex items-center justify-between text-[11px] sm:text-xs text-[#A1A1AA] shrink-0 mt-2 p-2 min-w-0 gap-2">
          <span className="truncate pr-2">Total Return (Cash Flow {isCash ? '' : '+ Amort. '} + 3% Apprec.)</span>
          <span className="font-semibold text-emerald-400 shrink-0 tabular-nums">~${Math.round(totalReturn).toLocaleString()}/yr ({totalRoi}% ROI)</span>
        </div>
      )}
    </div>
  );
}

export function RentalTenantLeasesCard({
  property,
  onUpdateProperty,
  height,
  size,
  layoutDensity,
  THEME,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null);
  const isH1 = height === 1;
  const isH2 = height === 2;
  const isSmall = size === 'small';

  const togglePaymentStatus = (unitId: string) => {
    const updatedUnits = property.units.map((u) => {
      if (u.id === unitId) {
        const nextStatus = u.paymentStatus === 'paid' ? 'pending' : 'paid';
        return {
          ...u,
          paymentStatus: nextStatus as any,
          lastPaymentDate: nextStatus === 'paid' ? getLocalIsoDate() : u.lastPaymentDate,
        };
      }
      return u;
    });
    onUpdateProperty({ ...property, units: updatedUnits });
  };

  const occupiedCount = property.units.filter((u) => u.status === 'occupied').length;
  const occupancyPct = property.units.length > 0 ? Math.round((occupiedCount / property.units.length) * 100) : 100;

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex items-center justify-between min-h-0 overflow-hidden select-text gap-2", padding)}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-6 h-6 rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
            <Users className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(height)}>Tenant &amp; Lease Tracker</h2>
            <span className="text-[10px] text-emerald-400 font-medium block truncate">
              {occupiedCount}/{property.units.length} Units · {occupancyPct}%
            </span>
          </div>
        </div>
        <div className="hidden @card-std:flex items-center gap-1 shrink-0 max-w-[50%] overflow-x-auto no-scrollbar">
          {property.units.slice(0, 2).map((u, idx) => (
            <button
              type="button"
              key={u.id}
              onClick={() => togglePaymentStatus(u.id)}
              className={clsx(
                "px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-all flex items-center gap-1 shrink-0 cursor-pointer",
                u.paymentStatus === 'paid'
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                  : "bg-amber-500/15 border-amber-500/30 text-amber-400"
              )}
              title={`Toggle payment for ${u.unitNumber}`}
            >
              <span>U{idx + 1}:</span>
              <span>{u.paymentStatus === 'paid' ? 'Paid' : 'Due'}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
      {/* Header */}
      <div className={clsx("flex items-center justify-between gap-2 shrink-0 min-w-0", isH2 ? "mb-1.5" : "mb-2 sm:mb-3")}>
        <div className="flex items-center gap-2 min-w-0">
          <div className={clsx("rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0", isH2 ? "w-6 h-6" : "w-8 h-8")}>
            <Users className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className={getCardHeaderTitleClass(height)}>Tenant &amp; Lease Tracker</h2>
            <p className="text-[10.5px] sm:text-xs text-[#A1A1AA] truncate">{occupiedCount}/{property.units.length} Units · {occupancyPct}% Occupied</p>
          </div>
        </div>
      </div>

      {/* Units List */}
      <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden pr-0.5">
        {property.units.slice(0, isH2 ? 1 : height === 3 ? 2 : 4).map((unit) => {
          const endDate = parseLocalDate(unit.leaseEndDate);
          const today = new Date();
          const daysLeft = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
          const isExpiringSoon = daysLeft <= 60 && daysLeft > 0;

          return (
            <div
              key={unit.id}
              className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] transition-all", isH2 ? "p-2 space-y-1" : "p-2 sm:p-2.5 space-y-1.5")}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-xs sm:text-sm text-[#F4F4F5] truncate">{unit.unitNumber}</span>
                    <span className="hidden @card-narrow:inline text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/20 shrink-0">
                      Occupied
                    </span>
                  </div>
                  <span className="text-[11px] sm:text-xs text-[#A1A1AA] block mt-0.5 truncate">{unit.tenantName}</span>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-xs sm:text-sm font-bold text-[#F4F4F5] block tabular-nums">${unit.monthlyRent.toLocaleString()}/mo</span>
                  <button
                    onClick={() => togglePaymentStatus(unit.id)}
                    className={clsx(
                      "text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all mt-0.5 inline-flex items-center gap-1",
                      unit.paymentStatus === 'paid'
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25"
                        : "bg-amber-500/15 border-amber-500/30 text-amber-400 hover:bg-amber-500/25"
                    )}
                    title="Click to toggle payment status"
                  >
                    {unit.paymentStatus === 'paid' ? (
                      <>
                        <Check className="w-2.5 h-2.5" /> Paid
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-2.5 h-2.5" /> Due
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1.5 border-t border-[#27272A]/70 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-[#A1A1AA] min-w-0">
                <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                  <Calendar className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="font-medium text-[#F4F4F5] truncate min-w-0">
                    <span className="hidden @card-std:inline">Lease: {unit.leaseStartDate || 'N/A'} → </span>
                    <span className="@card-std:hidden">Ends </span>
                    {unit.leaseEndDate || 'End N/A'}
                  </span>
                  {isExpiringSoon && (
                    <span className="hidden @card-std:inline text-amber-400 font-semibold shrink-0">({daysLeft}d)</span>
                  )}
                </div>
                <span className="hidden @card-std:inline shrink-0 text-zinc-400 whitespace-nowrap">Deposit: ${unit.securityDeposit ? unit.securityDeposit.toLocaleString() : '0'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RentalMaintenanceCapexCard({
  property,
  onUpdateProperty,
  maintenanceExpenses,
  onAddExpense,
  height,
  size,
  layoutDensity,
  THEME,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const closeModal = React.useCallback(() => setIsModalOpen(false), []);
  const modalRef = useModalBehavior(isModalOpen, closeModal);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<any>('repairs');
  const [taxType, setTaxType] = useState<any>('immediate_expense');
  const [vendor, setVendor] = useState('');

  const reserveFund = property.maintenanceReserveFund;
  const reserveTarget = property.maintenanceReserveTarget || 10000;
  const reservePct = Math.min(100, Math.round((reserveFund / reserveTarget) * 100));
  const isH1 = height === 1;
  const isH2 = height === 2;
  const isSmall = size === 'small';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !amount) return;
    const newExp: MaintenanceExpense = {
      id: `maint-${Date.now()}`,
      propertyId: property.id,
      date: getLocalIsoDate(),
      title,
      category,
      amount: parseFloat(amount) || 0,
      taxDeductibleType: taxType,
      status: 'completed',
      vendor: vendor || 'Independent Contractor',
    };
    onAddExpense(newExp);
    setIsModalOpen(false);
    setTitle('');
    setAmount('');
    setVendor('');
  };

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-6 h-6 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
              <Wrench className="w-3.5 h-3.5" />
            </div>
            <h2 className={getCardHeaderTitleClass(height)}>Maintenance Reserve</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            aria-label="Log repair or maintenance expense"
            className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-amber-600 hover:bg-amber-500 text-white transition flex items-center gap-1 shadow-sm shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden @card-narrow:inline">Log</span>
          </button>
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-auto min-w-0">
          <CurrencyDisplay
            value={reserveFund}
            showCents={false}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-amber-400")}
          />
          <span className="text-[11px] text-[#A1A1AA] tabular-nums shrink-0 whitespace-nowrap">
            {reservePct}% Funded
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text relative", padding)}>
      {/* Header */}
      <div className={clsx("flex items-center justify-between gap-2 shrink-0", (isH2 || height === 3) ? "mb-1.5" : "mb-2 sm:mb-3")}>
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
            <Wrench className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className={getCardHeaderTitleClass(height)}>Maintenance & CapEx Fund</h2>
            <p className="text-[11px] sm:text-xs text-[#A1A1AA] truncate">Reserve Liquidity & Schedule E Repair Log</p>
          </div>
        </div>

        <button
          type="button"
          aria-label="Log repair or maintenance expense"
          onClick={() => setIsModalOpen(true)}
          className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-xs text-amber-400 transition-all flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Log Repair</span>
        </button>
      </div>

      {/* Reserve Meter */}
      <div className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] shrink-0", (isH2 || height === 3) ? "p-2 mb-1.5" : "p-2.5 sm:p-3 mb-2 sm:mb-3")}>
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-[#A1A1AA] text-[11px] sm:text-xs">Maintenance Reserve Escrow</span>
          <span className="font-bold text-[#F4F4F5] text-[11px] sm:text-xs">
            ${reserveFund.toLocaleString()} / ${reserveTarget.toLocaleString()} ({reservePct}%)
          </span>
        </div>
        <CardProgressBar
          pct={reservePct}
          color="var(--pf-ochre)"
          size="micro"
          ariaLabel="Maintenance reserve escrow funding"
        />
      </div>

      {/* Recent Repairs List */}
      <div className="space-y-1.5 flex-1 overflow-hidden pr-1 text-xs">
        {[...maintenanceExpenses]
          .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
          .slice(0, height === 2 ? 1 : (height === 3 ? (layoutDensity === 'compact' ? 2 : 3) : 6))
          .map((exp) => (
          <div
            key={exp.id}
            className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] flex items-center justify-between gap-2", (isH2 || height === 3) ? "p-1.5 sm:p-2" : "p-2 sm:p-2.5")}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-medium text-[#F4F4F5] truncate block text-[11px] sm:text-xs">{exp.title}</span>
                {exp.sourceTransactionId && (
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-400/25 shrink-0">
                    Synced
                  </span>
                )}
              </div>
              <span className="text-[10px] text-[#A1A1AA] flex items-center gap-1.5 mt-0.5 truncate">
                <span>{exp.date}</span>
                <span>•</span>
                <span className="capitalize">{exp.category.replace('_', ' ')}</span>
                <span>•</span>
                <span className="text-emerald-400 tabular-nums truncate">
                  {exp.taxDeductibleType === 'immediate_expense' ? '100% Tax Write-Off' : 'CapEx Depreciable'}
                </span>
              </span>
            </div>
            <span className="font-bold text-[#F4F4F5] shrink-0 tabular-nums text-xs sm:text-sm">-${exp.amount.toLocaleString()}</span>
          </div>
        ))}
      </div>

      {/* Modal to Log Expense */}
      {isModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={modalRef}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Log Maintenance or Repair Expense"
        >
          <div
            className="bg-[#18181B] border border-[#27272A] rounded-2xl w-full max-w-md p-5 shadow-2xl text-[#F4F4F5] max-h-[90vh] overflow-y-auto card-scroll-container"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#27272A] pb-3 mb-4">
              <h2 className="font-bold text-sm text-[#F4F4F5] flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-400" />
                <span>Log Maintenance / Repair Expense</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdd} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#A1A1AA] mb-1">Expense Description</label>
                <input
                  type="text"
                  placeholder="e.g. Garbage Disposal Replacement"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Cost ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="250.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                  >
                    <option value="plumbing">Plumbing</option>
                    <option value="hvac">HVAC / Heating</option>
                    <option value="electrical">Electrical</option>
                    <option value="appliance">Appliance</option>
                    <option value="repairs">General Repairs</option>
                    <option value="capital_improvement">Capital Improvement</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[#A1A1AA] mb-1">Tax Classification</label>
                <select
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                >
                  <option value="immediate_expense">Immediate Expense (100% Tax Write-Off This Year)</option>
                  <option value="depreciable_capex">Capital Improvement (Depreciable Asset)</option>
                </select>
              </div>

              <div>
                <label className="block text-[#A1A1AA] mb-1">Vendor / Contractor</label>
                <input
                  type="text"
                  placeholder="e.g. Cascade Plumbing"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl border border-[#27272A] text-[#A1A1AA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold"
                >
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export function RentalTaxDepreciationCard({
  property,
  maintenanceExpenses = [],
  upgrades = [],
  height,
  size,
  layoutDensity,
  THEME,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isH1 = height === 1;
  const isH2 = height === 2;
  const isSmall = size === 'small';

  const recoveryYears = metrics.recoveryYears;
  const estimatedAnnualInterest = metrics.estimatedAnnualInterest;
  const annualOpEx = metrics.monthlyOperatingExpenses * 12;
  const immediateDeductions = metrics.immediateDeductions;
  const taxableIncome = metrics.taxableRentalIncome;
  const shieldPct = metrics.annualGrossRent > 0 ? Math.min(100, (metrics.taxShieldedIncome / metrics.annualGrossRent) * 100) : 100;

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-6 h-6 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <h2 className={getCardHeaderTitleClass(height)}>Schedule E Tax Shield</h2>
          </div>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-semibold shrink-0 whitespace-nowrap">
            {shieldPct.toFixed(0)}% Shielded
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-auto min-w-0">
          <div className="inline-flex items-baseline min-w-0">
            <CurrencyDisplay
              value={-Math.round(metrics.annualDepreciation)}
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-emerald-400")}
            />
            <span className="text-xs font-medium text-[#71717A] ml-0.5 shrink-0">/yr</span>
          </div>
          <span className="hidden @card-std:inline text-[11px] text-[#71717A] shrink-0 whitespace-nowrap">
            {recoveryYears}-Yr Basis
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      {/* Header */}
      <div className={clsx("flex items-center justify-between gap-2 shrink-0 min-w-0", (isH2 || height === 3) ? "mb-1" : "mb-2 sm:mb-3")}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-7 h-7 @card-std:w-8 @card-std:h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <FileText className="w-3.5 h-3.5 @card-std:w-4 @card-std:h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(height)}>
              <span className="@card-wide:hidden">Schedule E Tax Shield</span>
              <span className="hidden @card-wide:inline">Schedule E Tax Shield &amp; Depreciation</span>
            </h2>
            {!isH2 && (
              <p className="text-[11px] sm:text-xs text-[#A1A1AA] truncate">
                {recoveryYears}-Year {property.propertyType === 'commercial' ? 'Commercial' : 'Residential'} MACRS Asset Depreciation
              </p>
            )}
          </div>
        </div>
      </div>

      <div className={clsx("rounded-xl bg-[#18181B] border border-emerald-500/20 space-y-0.5 shrink-0 min-w-0", isH2 ? "px-2 py-1.5 mb-1" : height === 3 ? "p-2 mb-1.5" : "p-2.5 sm:p-3 mb-2 sm:mb-3")}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-[11px] sm:text-xs text-[#A1A1AA] truncate">Annual Depreciation</span>
          <span className="text-xs @card-std:text-sm sm:text-base font-bold text-emerald-400 tabular-nums shrink-0">
            -${Math.round(metrics.annualDepreciation).toLocaleString()}/yr
          </span>
        </div>
        {!isH2 && (
          <p className="text-[10px] sm:text-[11px] text-[#71717A] truncate">
            Calculated on ${Math.max(0, (property.purchasePrice || 0) - (property.landValue || 0)).toLocaleString()} building basis over {recoveryYears} years (+ CapEx upgrades).
          </p>
        )}
      </div>

      <div className={clsx("text-xs flex-1 overflow-hidden min-h-0 min-w-0", (isH2 || height === 3) ? "space-y-1" : "space-y-1.5")}>
        <div className={clsx("flex items-center justify-between gap-2 rounded-lg bg-[#18181B] border border-[#27272A] min-w-0", isH2 ? "px-2 py-1" : height === 3 ? "p-1.5" : "p-1.5 sm:p-2")}>
          <span className="text-[#A1A1AA] text-[11px] sm:text-xs truncate">Annual Gross Rent</span>
          <span className="font-semibold text-[#F4F4F5] tabular-nums text-xs sm:text-sm shrink-0">+${Math.round(metrics.annualGrossRent).toLocaleString()}</span>
        </div>
        {!isH2 && estimatedAnnualInterest > 0 && (
          <div className={clsx("flex items-center justify-between gap-2 rounded-lg bg-[#18181B] border border-[#27272A] min-w-0", height === 3 ? "p-1.5" : "p-1.5 sm:p-2")}>
            <span className="text-[#A1A1AA] text-[11px] sm:text-xs truncate">Mortgage Interest Write-Off</span>
            <span className="font-semibold text-rose-400 tabular-nums text-xs sm:text-sm shrink-0">-${Math.round(estimatedAnnualInterest).toLocaleString()}</span>
          </div>
        )}
        <div className={clsx("flex items-center justify-between gap-2 rounded-lg bg-[#18181B] border border-[#27272A] min-w-0", isH2 ? "px-2 py-1" : height === 3 ? "p-1.5" : "p-1.5 sm:p-2")}>
          <span className="text-[#A1A1AA] text-[11px] sm:text-xs truncate">Operating Expenses</span>
          <span className="font-semibold text-rose-400 tabular-nums text-xs sm:text-sm shrink-0">-${Math.round(annualOpEx + immediateDeductions).toLocaleString()}</span>
        </div>
        {!isH2 && (
          <div className={clsx("flex items-center justify-between gap-2 rounded-lg bg-[#18181B] border border-[#27272A] min-w-0", height === 3 ? "p-1.5" : "p-1.5 sm:p-2")}>
            <span className="text-[#A1A1AA] text-[11px] sm:text-xs truncate">MACRS Depreciation ({recoveryYears}-Yr)</span>
            <span className="font-semibold text-emerald-400 tabular-nums text-xs sm:text-sm shrink-0">-${Math.round(metrics.annualDepreciation).toLocaleString()}</span>
          </div>
        )}
      </div>

      <div className={clsx("rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-2 text-xs shrink-0 min-w-0", isH2 ? "mt-1 px-2 py-1" : height === 3 ? "mt-1.5 p-1.5 sm:p-2" : "mt-2 p-2 sm:p-2.5")}>
        <span className="text-emerald-400 font-medium text-[11px] sm:text-xs truncate min-w-0">Est. Taxable Income</span>
        <span className="font-bold text-emerald-300 tabular-nums text-xs sm:text-sm shrink-0 truncate">
          {taxableIncome <= 0 ? '$0 (100% Shielded)' : `$${Math.round(taxableIncome).toLocaleString()} (${shieldPct.toFixed(0)}%)`}
        </span>
      </div>
    </div>
  );
}

// KPI Stat Cards for Height 1-4
interface RentalStatCardProps {
  key?: React.Key;
  property: RentalProperty;
  upgrades?: PropertyUpgrade[];
  maintenanceExpenses?: MaintenanceExpense[];
  height?: CardHeight;
  THEME: any;
  layoutDensity?: string;
}

export function RentalStatCashflowCard({ property, upgrades, maintenanceExpenses, height = 1, THEME, layoutDensity }: RentalStatCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  return (
    <div className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <DollarSign className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </div>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="sm:hidden">Cashflow</span>
            <span className="hidden sm:inline">Net Rental Cashflow</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, "inline-flex items-baseline min-w-0 shrink-0")}>
        <CurrencyDisplay
          value={metrics.monthlyNetCashFlow}
          showSign="always"
          showCents={false}
          animate
          compactLargeOnMobile={false}
          className={clsx(heroSizeClass, "font-semibold text-emerald-400")}
        />
        <span className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] font-normal ml-0.5 shrink-0">/mo</span>
      </div>

      <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-emerald-400 font-medium tabular-nums truncate shrink-0">
        +${metrics.annualNetCashFlow.toLocaleString()}/yr
      </div>
    </div>
  );
}

export function RentalStatEquityCard({ property, upgrades, maintenanceExpenses, height = 1, THEME, layoutDensity }: RentalStatCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isCash = property.monthlyMortgagePI === 0;
  return (
    <div className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
            <Home className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </div>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="sm:hidden">Equity</span>
            <span className="hidden sm:inline">Property Equity</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={metrics.equity}
          showCents={false}
          animate
          compactLargeOnMobile={false}
          className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
        />
      </div>

      <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-emerald-400 font-medium tabular-nums truncate shrink-0">
        {isCash ? '100% Free & Clear' : `${metrics.loanToValue.toFixed(1)}% LTV`}
      </div>
    </div>
  );
}

export function RentalStatOccupancyCard({ property, upgrades, maintenanceExpenses, height = 1, THEME, layoutDensity }: RentalStatCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const occupiedCount = property.units.filter((u) => u.status === 'occupied').length;
  return (
    <div className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
            <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </div>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="sm:hidden">Occupancy</span>
            <span className="hidden sm:inline">Occupancy Rate</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
        <span className={clsx("kpi-hero inline-flex items-baseline whitespace-nowrap font-semibold text-[var(--pf-ink)] tabular-nums", heroSizeClass)}>
          {Math.round(metrics.occupancyRate)}%
        </span>
      </div>

      <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-emerald-400 font-medium tabular-nums truncate shrink-0">
        {occupiedCount}/{property.units.length} Units ({occupiedCount === property.units.length ? 'Full' : `${property.units.length - occupiedCount} Vacant`})
      </div>
    </div>
  );
}

export function RentalStatGrossIncomeCard({ property, upgrades, maintenanceExpenses, height = 1, THEME, layoutDensity }: RentalStatCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  return (
    <div className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
            <Building className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </div>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="sm:hidden">Gross Rent</span>
            <span className="hidden sm:inline">Gross Rental Inflow</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, "inline-flex items-baseline min-w-0 shrink-0")}>
        <CurrencyDisplay
          value={metrics.grossMonthlyRent}
          showCents={false}
          animate
          compactLargeOnMobile={false}
          className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
        />
        <span className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] font-normal ml-0.5 shrink-0">/mo</span>
      </div>

      <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums truncate shrink-0">
        ${metrics.annualGrossRent.toLocaleString()}/yr
      </div>
    </div>
  );
}

// =========================================================================
// GRAPH 1: RENTAL CASH FLOW TREND & BREAKDOWN (12-MONTH TRAILING / RUN-RATE)
// =========================================================================
export function RentalCashflowTrendCard({
  property,
  maintenanceExpenses = [],
  upgrades = [],
  height = 3,
  size = 'medium',
  layoutDensity,
  THEME,
  isEditMode = false,
}: RentalCardProps) {
  const { cssColor: cashflowStroke } = useChartColor('rental_cashflow_trend', 'emerald');
  const padding = getCardPadding(height, layoutDensity);
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const cashflowChartWave = useChartReplayWave(chartType);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const cashflowGradId = useStableGradientId('colorCashflow');
  const isCash = property.monthlyMortgagePI === 0;
  const isH1 = height === 1;
  const isH2 = height === 2;
  const isSmall = size === 'small';

  const baseGross = metrics.grossMonthlyRent;
  const fixedTax = (property.annualPropertyTax !== undefined ? property.annualPropertyTax / 12 : property.monthlyPropertyTax) || 0;
  const fixedIns = (property.annualInsurance !== undefined ? property.annualInsurance / 12 : property.monthlyInsurance) || 0;
  const fixedHoa = (property.annualHoa !== undefined ? property.annualHoa / 12 : property.monthlyHoa) || 0;
  const fixedMgmt = Number(property.monthlyManagementFee) || 0;
  const fixedMortgage = Number(property.monthlyMortgagePI) || 0;

  const now = new Date();
  const monthlyMaintReserve = (Number(property.annualMaintenance) || 0) / 12;
  const rawChartData = Array.from({ length: 12 }).map((_, idx) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (11 - idx), 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthLabel = d.toLocaleDateString('en-US', { month: 'short' });

    const loggedMaintForMonth = maintenanceExpenses
      .filter((exp) => exp && (!exp.propertyId || exp.propertyId === property.id) && String(exp.date || '').slice(0, 7) === monthKey)
      .reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);

    const maintCost = maintenanceExpenses.length > 0 ? loggedMaintForMonth : monthlyMaintReserve;
    const gross = baseGross;
    const totalExpExact = fixedMortgage + fixedTax + fixedIns + fixedHoa + fixedMgmt + maintCost;
    const netExact = gross - totalExpExact;

    return {
      month: monthLabel,
      grossRent: gross,
      expenses: Math.round(totalExpExact),
      netCashFlow: Math.round(netExact),
      netCashFlowExact: netExact,
      mortgage: fixedMortgage,
      operatingExp: fixedTax + fixedIns + fixedHoa + fixedMgmt + maintCost,
    };
  });
  const chartData = rawChartData;

  const avgMonthlyNetExact = rawChartData.reduce((acc, d) => acc + d.netCashFlowExact, 0) / rawChartData.length;
  const avgMonthlyNet = Math.round(avgMonthlyNetExact);
  const totalAnnualNet = Math.round(rawChartData.reduce((acc, d) => acc + d.netCashFlowExact, 0));

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <TrendingUp className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Cash Flow Trend</h2>
          </div>
          <span className="text-[11px] font-semibold text-[var(--pf-ink)] tabular-nums shrink-0 whitespace-nowrap">
            +${totalAnnualNet.toLocaleString()} LTM
          </span>
        </div>
        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx("flex items-baseline justify-start flex-wrap mt-auto min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <span className="inline-flex items-baseline min-w-0">
            <CurrencyDisplay
              value={avgMonthlyNet}
              showSign="always"
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-[var(--pf-ink)]")}
            />
            <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/mo</span>
          </span>
          <span className="hidden @card-std:inline text-[11px] text-[var(--pf-pos-ink)] shrink-0 whitespace-nowrap leading-none">
            Positive Inflow
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      {/* Band 1 + Band 2: Canonical Monochrome Header + 26px Hero & Option A Inline Delta */}
      <div className="flex flex-col gap-1 shrink-0 min-w-0 mb-1.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <TrendingUp className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Rental Cash Flow Trend</h2>
            {isEditMode && (
              <ChartColorPicker
                cardId="rental_cashflow_trend"
                defaultColorId="emerald"
                label="Rental Cash Flow"
                compact
              />
            )}
          </div>

          {/* Chart View Toggle */}
          <div className="shrink-0 max-w-full overflow-x-auto no-scrollbar">
            <SegmentedPillControl
              options={[
                { id: 'area' as const, label: 'Net Area', shortLabel: 'Net' },
                { id: 'bar' as const, label: 'In vs Out' },
              ]}
              value={chartType}
              onChange={setChartType}
              tone="emerald"
              ariaLabel="Rental cash flow chart mode"
            />
          </div>
        </div>

        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx("flex items-baseline justify-start flex-wrap tabular-nums min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <span className="inline-flex items-baseline min-w-0 shrink-0">
            <CurrencyDisplay
              value={avgMonthlyNet}
              showSign="always"
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-[var(--pf-ink)]")}
            />
            <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-0.5 leading-none">/mo</span>
          </span>
          <ChartPeriodDelta
            isPositive={totalAnnualNet >= 0}
            amountLabel={`${totalAnnualNet >= 0 ? '+' : '-'}$${Math.abs(totalAnnualNet).toLocaleString()}`}
            detail=" LTM"
          />
        </div>
      </div>

      {/* KPI Stats Strip */}
      {!isH2 && (
        <CardMetricStrip
          className="mb-1.5 shrink-0"
          columns={3}
          items={[
            {
              label: 'Avg Net / Mo',
              value: (
                <CurrencyDisplay value={avgMonthlyNet} showSign="always" showCents={false} animate compactLargeOnMobile={false} />
              ),
              valueClassName: 'text-[var(--pf-pos-ink)]',
            },
            {
              label: 'Gross Inflow',
              value: (
                <span className="inline-flex items-baseline">
                  <CurrencyDisplay value={baseGross} showCents={false} animate compactLargeOnMobile={false} />
                  <span className="text-[11px] font-normal text-[var(--pf-ink-muted)] ml-0.5">/mo</span>
                </span>
              ),
              valueClassName: 'text-[var(--pf-ink)]',
            },
            {
              label: 'Net Margin',
              value: `${baseGross > 0 ? ((avgMonthlyNetExact / baseGross) * 100).toFixed(1) : '0.0'}%`,
              valueClassName: 'text-[var(--pf-pos-ink)]',
            },
          ]}
        />
      )}

      {/* Responsive Graph Container */}
      <div data-chart-wave={cashflowChartWave} className="w-full flex-1 min-h-[84px] md:min-h-[72px] mt-1 relative">
        {chartType === 'area' && (() => {
          const cfVals = chartData.map((d) => d.netCashFlow);
          const cfFormatter = makeCurrencyAxisFormatter(cfVals);
          const edgeTicks = getEdgeMinMaxLabels(cfVals, cfFormatter);
          return <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} />;
        })()}
        <ResponsiveContainer width="100%" height="100%" debounce={60}>
          {chartType === 'area' ? (
            <AreaChart data={chartData} margin={NORDIC_AREA_CHART_MARGIN}>
              <defs>
                <linearGradient id={cashflowGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={cashflowStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                  <stop offset="100%" stopColor={cashflowStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                </linearGradient>
              </defs>
              <XAxis dataKey="month" stroke="var(--pf-ink-muted)" fontSize={10} tickLine={false} axisLine={false} minTickGap={22} />
              <YAxis hide domain={computeAreaYDomain(chartData.map((d) => d.netCashFlow))} padding={NORDIC_AREA_YAXIS_PADDING} />
              <Tooltip
                cursor={NORDIC_AREA_CURSOR}
                contentStyle={{
                  backgroundColor: 'var(--pf-surface)',
                  borderRadius: '10px',
                  border: '1px solid var(--pf-border-strong)',
                  color: 'var(--pf-ink)',
                  fontSize: '11.5px',
                }}
                formatter={(value: number, name: string) => [
                  `$${value.toLocaleString()}`,
                  name === 'netCashFlow' ? 'Net Cash Flow' : name === 'grossRent' ? 'Gross Rent' : 'Expenses',
                ]}
              />
              <Area
                isAnimationActive={false}
                type="monotone"
                dataKey="netCashFlow"
                name="Net Cash Flow"
                stroke={cashflowStroke}
                strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                fillOpacity={1}
                fill={`url(#${cashflowGradId})`}
                dot={false}
                activeDot={getNordicActiveDot(cashflowStroke)}
              />
            </AreaChart>
          ) : (
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
              <XAxis dataKey="month" stroke="var(--pf-ink-muted)" fontSize={10} tickLine={false} axisLine={false} minTickGap={22} />
              <YAxis
                width={48}
                tickCount={4}
                stroke="var(--pf-ink-muted)"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                tickFormatter={makeCurrencyAxisFormatter(chartData.flatMap(d => [d.grossRent, d.expenses]))}
              />
              <Tooltip
                cursor={false}
                contentStyle={{
                  backgroundColor: 'var(--pf-surface)',
                  borderRadius: '10px',
                  border: '1px solid var(--pf-border-strong)',
                  color: 'var(--pf-ink)',
                  fontSize: '12px',
                }}
                formatter={(value: number) => [`$${value.toLocaleString()}`]}
              />
              <Bar dataKey="grossRent" name="Gross Rent" fill={cashflowStroke} radius={UNIFIED_BAR_RADIUS_TUPLE} maxBarSize={14} activeBar isAnimationActive={false} />
              <Bar dataKey="expenses" name="Expenses" fill="var(--pf-neg)" radius={UNIFIED_BAR_RADIUS_TUPLE} maxBarSize={14} activeBar isAnimationActive={false} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Footer Legend */}
      <div className="mt-1.5 pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <span className="flex items-center gap-1 min-w-0 truncate">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cashflowStroke }} />
            <span className="truncate">Rents (${(baseGross * 12).toLocaleString()}/yr)</span>
          </span>
          <span className="hidden @card-std:flex items-center gap-1 shrink-0">
            <span className="w-2 h-2 rounded-full bg-[var(--pf-neg)] shrink-0" />
            <span>Outflows</span>
          </span>
        </div>
        <span className="hidden @card-wide:inline text-[var(--pf-pos-ink)] font-semibold tabular-nums shrink-0 whitespace-nowrap">
          +${totalAnnualNet.toLocaleString()} Net / Year
        </span>
      </div>
    </div>
  );
}

// =========================================================================
// GRAPH 2: PROPERTY EQUITY OVER TIME (HISTORICAL & PROJECTED AMORTIZATION)
// =========================================================================
export function RentalEquityOverTimeCard({
  property,
  maintenanceExpenses = [],
  upgrades = [],
  height = 3,
  size = 'medium',
  layoutDensity,
  THEME,
  isEditMode = false,
}: RentalCardProps) {
  const { cssColor: equityStroke } = useChartColor('rental_equity_over_time', 'blue');
  const padding = getCardPadding(height, layoutDensity);
  const [timeframe, setTimeframe] = useState<'5yr' | '10yr' | '30yr'>('10yr');
  const equityChartWave = useChartReplayWave(timeframe);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const equityGradId = useStableGradientId('colorEquity');
  const loanGradId = useStableGradientId('colorLoan');
  const isCash = property.monthlyMortgagePI === 0;
  const isH1 = height === 1;
  const isH2 = height === 2;
  const isSmall = size === 'small';

  const currentVal = property.estimatedMarketValue;
  const currentLoan = property.mortgageBalance;
  const currentYear = new Date().getFullYear();
  const yearsSpan = timeframe === '5yr' ? 5 : timeframe === '10yr' ? 10 : 30;

  // Project property value with a conservative 3.2% annual appreciation
  // and standard monthly mortgage amortization using property interestRate & monthlyMortgagePI
  const monthlyRate = (Number(property.interestRate) || 0) / 100 / 12;
  const monthlyPI = Number(property.monthlyMortgagePI) || 0;
  const projectionData = Array.from({ length: yearsSpan + 1 }).map((_, i) => {
    const yr = currentYear + i;
    const exactValue = currentVal * Math.pow(1.032, i);

    let exactLoanRemaining = 0;
    if (!isCash && currentLoan > 0) {
      if (monthlyPI > currentLoan * monthlyRate) {
        let bal = currentLoan;
        const months = i * 12;
        for (let m = 0; m < months && bal > 0; m++) {
          const interest = bal * monthlyRate;
          const principal = Math.min(bal, monthlyPI - interest);
          bal = Math.max(0, bal - principal);
        }
        exactLoanRemaining = bal;
      } else {
        const remainingRatio = Math.max(0, 1 - (i * 12) / 360);
        exactLoanRemaining = currentLoan * remainingRatio;
      }
    }

    const exactEquity = Math.max(0, exactValue - exactLoanRemaining);
    const equityPct = exactValue > 0 ? Math.round((exactEquity / exactValue) * 100) : 100;

    return {
      year: i === 0 ? 'Now' : `'${String(yr).slice(-2)}`,
      fullYear: yr,
      propertyValue: Math.round(exactValue),
      loanBalance: Math.round(exactLoanRemaining),
      equity: Math.round(exactEquity),
      exactEquity,
      equityPercent: equityPct,
    };
  });

  const equityYAxisFormatter = makeCurrencyAxisFormatter(
    projectionData.flatMap((d) => [d.equity, ...(!isCash && currentLoan > 0 ? [d.loanBalance] : [])])
  );

  const projectedEndingEquityExact = projectionData[projectionData.length - 1].exactEquity;
  const projectedEndingEquity = Math.round(projectedEndingEquityExact);
  const equityGrowthExact = projectedEndingEquityExact - metrics.equity;
  const equityGrowth = Math.round(equityGrowthExact);

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <Building className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Equity Trajectory</h2>
          </div>
          <span className="text-[11px] font-semibold text-[var(--pf-pos-ink)] tabular-nums shrink-0 whitespace-nowrap">
            +${equityGrowth.toLocaleString()}
          </span>
        </div>
        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx("flex items-baseline justify-start flex-wrap mt-auto min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <CurrencyDisplay
            value={metrics.equity}
            showCents={false}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-[var(--pf-ink)]")}
          />
          <span className="hidden @card-std:inline text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate leading-none">
            &rarr; ${projectedEndingEquity.toLocaleString()}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      {/* Band 1 + Band 2: Canonical Monochrome Header + 26px Hero & Option A Inline Delta */}
      <div className="flex flex-col gap-1 shrink-0 min-w-0 mb-1.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <Building className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Equity Growth Over Time</h2>
            {isEditMode && (
              <ChartColorPicker
                cardId="rental_equity_over_time"
                defaultColorId="blue"
                label="Equity Trajectory"
                compact
              />
            )}
          </div>

          {/* Time Horizon Selector */}
          <div className="shrink-0 max-w-full overflow-x-auto no-scrollbar">
            <SegmentedPillControl
              options={[
                { id: '5yr' as const, label: '5 Years', shortLabel: '5YR' },
                { id: '10yr' as const, label: '10 Years', shortLabel: '10YR' },
                { id: '30yr' as const, label: '30 Years', shortLabel: '30YR' },
              ]}
              value={timeframe}
              onChange={setTimeframe}
              tone="blue"
              ariaLabel="Equity projection horizon"
            />
          </div>
        </div>

        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx("flex items-baseline justify-start flex-wrap tabular-nums min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <CurrencyDisplay
            value={projectedEndingEquity}
            showCents={false}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-[var(--pf-ink)] shrink-0")}
          />
          <ChartPeriodDelta
            isPositive={equityGrowth >= 0}
            amountLabel={`${equityGrowth >= 0 ? '+' : '-'}$${Math.abs(equityGrowth).toLocaleString()}`}
            detail={
              <span className="hidden @card-std:inline">
                {` (+${metrics.equity > 0 ? Math.round((equityGrowthExact / metrics.equity) * 100) : 0}% ${timeframe.toUpperCase()})`}
              </span>
            }
          />
        </div>
      </div>

      {/* Metric Cards Row */}
      {!isH2 && (
        <CardMetricStrip
          className="mb-1.5 shrink-0"
          columns={3}
          items={[
            {
              label: 'Current Equity',
              value: <CurrencyDisplay value={metrics.equity} showCents={false} animate compactLargeOnMobile={false} />,
              valueClassName: 'text-[var(--pf-ink)]',
              subLabel: isCash ? '100% Owned' : `${(100 - metrics.loanToValue).toFixed(1)}% Owned`,
              subLabelClassName: 'text-[var(--pf-pos-ink)]',
            },
            {
              label: `Projected (${timeframe})`,
              value: <CurrencyDisplay value={projectedEndingEquity} showCents={false} animate compactLargeOnMobile={false} />,
              labelClassName: 'text-[var(--pf-accent-ink)]',
              valueClassName: 'text-[var(--pf-accent-ink)]',
              subLabel: 'At 3.2% CAGR',
            },
            {
              label: 'Equity Built',
              value: <CurrencyDisplay value={equityGrowth} showSign="always" showCents={false} animate compactLargeOnMobile={false} />,
              labelClassName: 'text-[var(--pf-pos-ink)]',
              valueClassName: 'text-[var(--pf-pos-ink)]',
              subLabel: `+${metrics.equity > 0 ? Math.round((equityGrowthExact / metrics.equity) * 100) : 0}% Gain`,
            },
          ]}
        />
      )}

      {/* Chart Canvas */}
      {(() => {
        const eqVals = projectionData.flatMap((d) =>
          !isCash && currentLoan > 0 ? [d.equity, d.loanBalance] : [d.equity]
        );
        const edgeTicks = getEdgeMinMaxLabels(eqVals, equityYAxisFormatter);
        const eqYDomain = computeAreaYDomain(eqVals, { floorZero: true });
        return (
          <div data-chart-wave={equityChartWave} className="w-full flex-1 min-h-[84px] md:min-h-[72px] mt-1 relative">
            <ChartEdgeMinMaxTicks minLabel={edgeTicks.minLabel} maxLabel={edgeTicks.maxLabel} />
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <AreaChart data={projectionData} margin={NORDIC_AREA_CHART_MARGIN}>
                <defs>
                  <linearGradient id={equityGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={equityStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                    <stop offset="100%" stopColor={equityStroke} stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                  </linearGradient>
                  <linearGradient id={loanGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--pf-neg)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                    <stop offset="100%" stopColor="var(--pf-neg)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="year" stroke="var(--pf-ink-muted)" fontSize={10} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis hide domain={eqYDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                <Tooltip
                  cursor={NORDIC_AREA_CURSOR}
                  contentStyle={{
                    backgroundColor: 'var(--pf-surface)',
                    borderRadius: '8px',
                    border: '1px solid var(--pf-border-strong)',
                    color: 'var(--pf-ink)',
                    fontSize: '11.5px',
                  }}
                  formatter={(value: number, name: string) => [
                    `$${value.toLocaleString()}`,
                    name === 'equity'
                      ? 'Net Equity'
                      : name === 'propertyValue'
                      ? 'Property Valuation'
                      : 'Mortgage Debt',
                  ]}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="equity"
                  name="Net Equity"
                  stroke={equityStroke}
                  strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                  fillOpacity={1}
                  fill={`url(#${equityGradId})`}
                  dot={false}
                  activeDot={getNordicActiveDot(equityStroke)}
                />
                {!isCash && currentLoan > 0 && (
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="loanBalance"
                    name="Mortgage Debt"
                    stroke="var(--pf-neg)"
                    strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx}
                    strokeDasharray="4 4"
                    fillOpacity={1}
                    fill={`url(#${loanGradId})`}
                    dot={false}
                    activeDot={getNordicActiveDot('var(--pf-neg)')}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        );
      })()}

      {/* Legend & Details (shown at H3/H4 so H2 keeps full vertical plot height) */}
      {!isH2 && (
        <div className="mt-2 pt-2 border-t border-[var(--pf-border)] flex items-center justify-between text-[11px] text-[var(--pf-ink-muted)] shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: equityStroke }} />
              Net Equity
            </span>
            {!isCash && currentLoan > 0 && (
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--pf-neg)] shrink-0" />
                Remaining Debt
              </span>
            )}
          </div>
          <span className="text-[var(--pf-ink-muted)] text-[10px]">
            {isCash ? 'Free & clear compound growth' : 'Accelerating amortization curve'}
          </span>
        </div>
      )}
    </div>
  );
}

