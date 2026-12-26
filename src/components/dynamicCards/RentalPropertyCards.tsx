import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Home, DollarSign, Percent, TrendingUp, ShieldCheck, Users, Wrench,
  Calendar, ArrowUpRight, ArrowDownRight, Edit3, Plus, CheckCircle,
  AlertCircle, Building, PieChart as PieIcon, FileText, Check, X, Info,
  LineChart, Activity, Trash2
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
import { calculateRentalMetrics, getSampleRentalBundle, saveMaintenanceExpenses, savePropertyUpgrades, saveRentalProperties } from '../../lib/rentalStorage';
import { makeCurrencyAxisFormatter, useStableGradientId } from '../../lib/chartPlottingUtils';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { getLocalIsoDate, parseLocalDate } from '../../lib/transactionUtils';
import { useChartReplayWave } from '../../lib/motionConfig';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';

function isPropertyCash(property: RentalProperty): boolean {
  if (property.financingType === 'cash') return true;
  if (property.financingType === 'mortgage') return (Number(property.mortgageBalance) || 0) <= 0 && (Number(property.monthlyMortgagePI) || 0) <= 0;
  return (Number(property.mortgageBalance) || 0) <= 0 && (Number(property.monthlyMortgagePI) || 0) <= 0;
}

function fmtSignedUsd(val: number, suffix = ''): string {
  const rounded = Math.round(Number.isFinite(val) ? val : 0);
  return `${rounded >= 0 ? '+' : '-'}$${Math.abs(rounded).toLocaleString()}${suffix}`;
}

function fmtSignedPct(val: number, digits = 1): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `${safe >= 0 ? '+' : '-'}${Math.abs(safe).toFixed(digits)}%`;
}

interface RentalCardProps {
  key?: React.Key;
  property: RentalProperty;
  onUpdateProperty: (updated: RentalProperty) => void;
  maintenanceExpenses: MaintenanceExpense[];
  upgrades?: PropertyUpgrade[];
  onAddExpense: (expense: MaintenanceExpense) => void;
  onDeleteExpense?: (id: string) => void;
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
  layoutDensity,
  isEditMode,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const [isEditing, setIsEditing] = useState(false);
  const closeEditing = React.useCallback(() => setIsEditing(false), []);
  const editModalRef = useModalBehavior(isEditing, closeEditing);
  const [editForm, setEditForm] = useState(property);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isCash = isPropertyCash(property);
  const safeUnits = Array.isArray(property.units) ? property.units : [];
  const gainDollars = (Number(property.estimatedMarketValue) || 0) - (Number(property.purchasePrice) || 0);
  const gainPct =
    (Number(property.purchasePrice) || 0) > 0
      ? (gainDollars / Number(property.purchasePrice)) * 100
      : 0;

  const ltvMeta =
    metrics.loanToValue <= 75
      ? { label: 'Healthy (<75%)', cls: 'text-[var(--pf-pos-ink)]' }
      : metrics.loanToValue <= 85
        ? { label: 'Moderate (75–85%)', cls: 'text-[var(--pf-ochre-ink)]' }
        : { label: 'High LTV (>85%)', cls: 'text-[var(--pf-neg-ink)]' };

  const mgmtLabel = property.isSelfManaged
    ? 'Self-Managed (0%)'
    : (Number(property.monthlyManagementFee) || 0) > 0
      ? metrics.grossMonthlyRent > 0
        ? `Managed (${((Number(property.monthlyManagementFee) / metrics.grossMonthlyRent) * 100).toFixed(0)}%)`
        : `Managed ($${Math.round(Number(property.monthlyManagementFee))}/mo)`
      : 'Managed';

  const isH1 = height === 1;
  const isH2 = height === 2;
  const isH3 = height === 3;
  const isH4 = height === 4;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProperty(editForm);
    setIsEditing(false);
  };

  const modalInputCls =
    'w-full px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-pos)]';

  return (
    <>
      {isH1 ? (
        <div className={clsx('w-full h-full flex items-center justify-between select-text gap-2 min-w-0', padding)}>
          <div className="flex items-center gap-2.5 min-w-0">
            <CardIconBadge height={height}>
              <Home className="w-3.5 h-3.5" />
            </CardIconBadge>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className={getCardHeaderTitleClass(height)}>{property.name}</h2>
                <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] text-[var(--pf-pos-ink)] border border-[var(--pf-border)] shrink-0">
                  {property.propertyType.replace('_', ' ')}
                </span>
              </div>
              <p className="text-[11px] text-[var(--pf-ink-muted)] truncate mt-0.5">{property.address}</p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs sm:text-sm font-bold text-[var(--pf-ink)] tabular-nums">
              ${property.estimatedMarketValue.toLocaleString()}
            </div>
            <span className="text-[10px] text-[var(--pf-pos-ink)] font-medium block tabular-nums">
              {!isCash
                ? `$${metrics.equity.toLocaleString()} Equity`
                : '100% Owned (Cash)'}
            </span>
          </div>
        </div>
      ) : (
        <div className={clsx('w-full h-full flex flex-col justify-between select-text relative min-w-0', padding)}>
          {/* Header */}
          <div className="flex items-center justify-between gap-2 shrink-0 mb-2 sm:mb-3 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <CardIconBadge height={height}>
                <Building className="w-3.5 h-3.5" />
              </CardIconBadge>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className={getCardHeaderTitleClass(height)}>{property.name}</h2>
                  <span className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider px-1.5 sm:px-2 py-0.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-surface-alt)] text-[var(--pf-pos-ink)] border border-[var(--pf-border)] shrink-0">
                    {property.propertyType.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] truncate mt-0.5">
                  {[property.address, [property.city, property.state].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
                </p>
              </div>
            </div>
            {isEditMode && (
              <button
                type="button"
                onClick={() => {
                  setEditForm(property);
                  setIsEditing(true);
                }}
                className="px-2.5 py-1 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-xs text-[var(--pf-ink)] transition-all flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                title="Edit property details, valuation, and mortgage"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span className="hidden @card-std:inline">Edit Property</span>
              </button>
            )}
          </div>

          {/* Main Stats Grid */}
          <div className={clsx('grid my-auto grid-cols-2 @card-wide:grid-cols-4', isH2 || isH3 ? 'gap-1.5' : 'gap-2 sm:gap-2.5')}>
            <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0', isH2 || isH3 ? 'px-2 py-1' : 'p-2 sm:p-2.5')}>
              <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] block uppercase font-medium truncate">Market Valuation</span>
              <span className="text-sm sm:text-base font-semibold text-[var(--pf-ink)] tabular-nums mt-0.5 block truncate">
                ${property.estimatedMarketValue.toLocaleString()}
              </span>
              {!isH2 && (
                <span className={clsx('text-[10px] font-medium items-center gap-0.5 mt-0.5 truncate', gainPct >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]', isH3 ? 'hidden @card-wide:flex' : 'flex')}>
                  {gainPct >= 0 ? <ArrowUpRight className="w-3 h-3 shrink-0" /> : <ArrowDownRight className="w-3 h-3 shrink-0" />}
                  <span className="truncate">{fmtSignedPct(gainPct)} {gainPct >= 0 ? 'gain' : 'loss'}</span>
                </span>
              )}
            </div>

            {!isCash ? (
              <>
                <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0', isH2 || isH3 ? 'px-2 py-1' : 'p-2 sm:p-2.5')}>
                  <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] block uppercase font-medium truncate">Mortgage Balance</span>
                  <span className="text-sm sm:text-base font-semibold text-[var(--pf-ink)] tabular-nums mt-0.5 block truncate">
                    ${property.mortgageBalance.toLocaleString()}
                  </span>
                  {!isH2 && (
                    <span className={clsx('text-[10px] text-[var(--pf-ink-muted)] tabular-nums mt-0.5 truncate', isH3 ? 'hidden @card-wide:block' : 'block')}>
                      {property.interestRate}% Fixed
                    </span>
                  )}
                </div>

                <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0', isH2 || isH3 ? 'px-2 py-1' : 'p-2 sm:p-2.5')}>
                  <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] block uppercase font-medium truncate">Net Equity</span>
                  <span className="text-sm sm:text-base font-semibold text-[var(--pf-pos-ink)] tabular-nums mt-0.5 block truncate">
                    ${metrics.equity.toLocaleString()}
                  </span>
                  {!isH2 && (
                    <span className={clsx('text-[10px] text-[var(--pf-ink-muted)] mt-0.5 truncate', isH3 ? 'hidden @card-wide:block' : 'block')}>
                      {Math.max(0, 100 - metrics.loanToValue).toFixed(1)}% Owned
                    </span>
                  )}
                </div>

                <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0', isH2 || isH3 ? 'px-2 py-1' : 'p-2 sm:p-2.5')}>
                  <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] block uppercase font-medium truncate">Loan-to-Value</span>
                  <span className="text-sm sm:text-base font-semibold text-[var(--pf-ink)] tabular-nums mt-0.5 block truncate">
                    {metrics.loanToValue.toFixed(1)}%
                  </span>
                  {!isH2 && (
                    <span className={clsx('text-[10px] font-medium mt-0.5 truncate', ltvMeta.cls, isH3 ? 'hidden @card-wide:block' : 'block')}>
                      {ltvMeta.label}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0', isH2 || isH3 ? 'px-2 py-1' : 'p-2 sm:p-2.5')}>
                  <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] block uppercase font-medium truncate">Purchase Price</span>
                  <span className="text-sm sm:text-base font-semibold text-[var(--pf-ink)] tabular-nums mt-0.5 block truncate">
                    ${property.purchasePrice.toLocaleString()}
                  </span>
                  {!isH2 && (
                    <span className={clsx('text-[10px] text-[var(--pf-pos-ink)] mt-0.5 truncate whitespace-nowrap tabular-nums', isH3 ? 'hidden @card-wide:block' : 'block')}>
                      Acquired {property.acquireDate || property.yearAcquired}
                    </span>
                  )}
                </div>

                <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0', isH2 || isH3 ? 'px-2 py-1' : 'p-2 sm:p-2.5')}>
                  <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] block uppercase font-medium truncate">Capital Gain</span>
                  <span className={clsx('text-sm sm:text-base font-semibold tabular-nums mt-0.5 block truncate', gainDollars >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
                    {fmtSignedUsd(gainDollars)}
                  </span>
                  {!isH2 && (
                    <span className={clsx('text-[10px] font-medium items-center gap-0.5 mt-0.5 truncate', gainDollars >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]', isH3 ? 'hidden @card-wide:flex' : 'flex')}>
                      {gainDollars >= 0 ? <ArrowUpRight className="w-3 h-3 shrink-0" /> : <ArrowDownRight className="w-3 h-3 shrink-0" />}
                      <span className="truncate">{gainDollars >= 0 ? 'Unrealized Gain' : 'Unrealized Loss'}</span>
                    </span>
                  )}
                </div>

                <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0', isH2 || isH3 ? 'px-2 py-1' : 'p-2 sm:p-2.5')}>
                  <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] block uppercase font-medium truncate">Net Cash Flow</span>
                  <div className="inline-flex items-baseline mt-0.5 max-w-full">
                    <span className={clsx('text-sm sm:text-base font-semibold tabular-nums truncate', metrics.annualNetCashFlow >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
                      {fmtSignedUsd(metrics.annualNetCashFlow)}
                    </span>
                    <span className="text-[10.5px] font-normal text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/yr</span>
                  </div>
                  {!isH2 && (
                    <span className={clsx('text-[10px] text-[var(--pf-ink-muted)] mt-0.5 truncate tabular-nums', isH3 ? 'hidden @card-wide:block' : 'block')}>
                      {fmtSignedUsd(metrics.monthlyNetCashFlow, '/mo Net')}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Expanded Details for H3/H4 */}
          {(isH3 || isH4) && (
            <div className={clsx('border-t border-[var(--pf-border)] grid gap-1.5 text-xs shrink-0 grid-cols-2 @card-wide:grid-cols-4', isH3 ? 'mt-1.5 pt-1.5' : 'mt-3 pt-3')}>
              <div className="flex flex-col min-w-0">
                <span className="text-[var(--pf-ink-muted)] truncate">Acquisition Date</span>
                <span className="font-semibold text-[var(--pf-pos-ink)] mt-0.5 truncate tabular-nums">{property.acquireDate || property.yearAcquired}</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[var(--pf-ink-muted)] truncate">
                  {!isCash ? 'Purchase Price' : 'Building Basis'}
                </span>
                <span className="font-semibold text-[var(--pf-ink)] mt-0.5 truncate tabular-nums">
                  ${(!isCash ? property.purchasePrice : Math.max(0, property.purchasePrice - property.landValue)).toLocaleString()}
                </span>
              </div>
              {!isCash ? (
                <div className="flex flex-col min-w-0">
                  <span className="text-[var(--pf-ink-muted)] truncate">Monthly Debt</span>
                  <span className="font-semibold text-[var(--pf-ink)] mt-0.5 truncate tabular-nums">
                    ${property.monthlyMortgagePI.toLocaleString()}/mo
                  </span>
                </div>
              ) : (
                <div className="flex flex-col min-w-0">
                  <span className="text-[var(--pf-ink-muted)] truncate">Occupancy</span>
                  <span className="font-semibold text-[var(--pf-pos-ink)] mt-0.5 truncate tabular-nums">
                    {safeUnits.length} Units · {Math.round(metrics.occupancyRate)}%
                  </span>
                </div>
              )}
              <div className="flex flex-col min-w-0">
                <span className="text-[var(--pf-ink-muted)] truncate">Management</span>
                <span className="font-semibold text-[var(--pf-pos-ink)] mt-0.5 truncate">
                  {mgmtLabel}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Modal to Edit Property */}
      {isEditing && typeof document !== 'undefined' && createPortal(
        <div
          ref={editModalRef}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[90] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsEditing(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Edit Rental Property Details"
        >
          <div
            className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-lg p-5 sm:p-6 shadow-2xl text-[var(--pf-ink)] max-h-[90vh] overflow-y-auto card-scroll-container"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--pf-border)] pb-3 mb-4">
              <h2 className="font-bold text-base text-[var(--pf-ink)] flex items-center gap-2">
                <Building className="w-4 h-4 text-[var(--pf-pos-ink)]" />
                <span>Edit Rental Property Details</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="Close modal"
                className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] p-1 rounded-full hover:bg-[var(--pf-surface-alt)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">Property Name</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className={modalInputCls}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">Property Type</label>
                  <select
                    value={editForm.propertyType}
                    onChange={(e) => setEditForm({ ...editForm, propertyType: e.target.value as any })}
                    className={modalInputCls}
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
                <label className="block text-[var(--pf-ink-sec)] mb-1">Street Address</label>
                <input
                  type="text"
                  value={editForm.address}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  className={modalInputCls}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">City</label>
                  <input
                    type="text"
                    value={editForm.city}
                    onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                    className={modalInputCls}
                  />
                </div>
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">State</label>
                  <input
                    type="text"
                    value={editForm.state}
                    onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                    className={modalInputCls}
                  />
                </div>
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">Zip Code</label>
                  <input
                    type="text"
                    value={editForm.zip}
                    onChange={(e) => setEditForm({ ...editForm, zip: e.target.value })}
                    className={modalInputCls}
                  />
                </div>
                <div>
                  <label className="block text-[var(--pf-pos-ink)] font-medium mb-1">Acquire Date</label>
                  <input
                    type="date"
                    value={editForm.acquireDate || `${editForm.yearAcquired || new Date().getFullYear()}-01-15`}
                    onChange={(e) => {
                      const d = e.target.value;
                      const yr = parseInt(d.split('-')[0], 10) || editForm.yearAcquired;
                      setEditForm({ ...editForm, acquireDate: d, yearAcquired: yr });
                    }}
                    className={clsx(modalInputCls, 'px-2 tabular-nums')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--pf-border)]">
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">Market Value ($)</label>
                  <input
                    type="number"
                    value={editForm.estimatedMarketValue}
                    onChange={(e) => setEditForm({ ...editForm, estimatedMarketValue: parseFloat(e.target.value) || 0 })}
                    className={modalInputCls}
                    step="1000"
                  />
                </div>
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">Purchase Price ($)</label>
                  <input
                    type="number"
                    value={editForm.purchasePrice}
                    onChange={(e) => setEditForm({ ...editForm, purchasePrice: parseFloat(e.target.value) || 0 })}
                    className={modalInputCls}
                    step="1000"
                  />
                </div>
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">Land Value ($)</label>
                  <input
                    type="number"
                    value={editForm.landValue ?? 0}
                    onChange={(e) => setEditForm({ ...editForm, landValue: parseFloat(e.target.value) || 0 })}
                    className={modalInputCls}
                    step="1000"
                  />
                </div>
              </div>

              {/* Annual Expenses & Management / Reserve */}
              <div className="pt-2 border-t border-[var(--pf-border)] space-y-2">
                <label className="block text-xs font-semibold text-[var(--pf-ink)] uppercase tracking-wide">
                  Annual Property Expenses &amp; Reserves ($/year)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Property Tax</label>
                    <input
                      type="number"
                      value={editForm.annualPropertyTax ?? (editForm.monthlyPropertyTax ? editForm.monthlyPropertyTax * 12 : 0)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, annualPropertyTax: val, monthlyPropertyTax: val / 12 });
                      }}
                      className={clsx(modalInputCls, 'px-2 py-1.5 tabular-nums')}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Insurance</label>
                    <input
                      type="number"
                      value={editForm.annualInsurance ?? (editForm.monthlyInsurance ? editForm.monthlyInsurance * 12 : 0)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, annualInsurance: val, monthlyInsurance: val / 12 });
                      }}
                      className={clsx(modalInputCls, 'px-2 py-1.5 tabular-nums')}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">HOA Dues</label>
                    <input
                      type="number"
                      value={editForm.annualHoa ?? (editForm.monthlyHoa ? editForm.monthlyHoa * 12 : 0)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, annualHoa: val, monthlyHoa: val / 12 });
                      }}
                      className={clsx(modalInputCls, 'px-2 py-1.5 tabular-nums')}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Maintenance</label>
                    <input
                      type="number"
                      value={editForm.annualMaintenance ?? 0}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, annualMaintenance: val });
                      }}
                      className={clsx(modalInputCls, 'px-2 py-1.5 tabular-nums')}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Initial Cash In ($)</label>
                    <input
                      type="number"
                      value={editForm.initialCashInvested ?? 0}
                      onChange={(e) => setEditForm({ ...editForm, initialCashInvested: parseFloat(e.target.value) || 0 })}
                      className={clsx(modalInputCls, 'px-2 py-1.5 tabular-nums')}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Mgmt Fee ($/mo)</label>
                    <input
                      type="number"
                      value={editForm.monthlyManagementFee ?? 0}
                      onChange={(e) => {
                        const fee = parseFloat(e.target.value) || 0;
                        setEditForm({ ...editForm, monthlyManagementFee: fee, isSelfManaged: fee <= 0 });
                      }}
                      className={clsx(modalInputCls, 'px-2 py-1.5 tabular-nums')}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Reserve Fund ($)</label>
                    <input
                      type="number"
                      value={editForm.maintenanceReserveFund ?? 0}
                      onChange={(e) => setEditForm({ ...editForm, maintenanceReserveFund: parseFloat(e.target.value) || 0 })}
                      className={clsx(modalInputCls, 'px-2 py-1.5 tabular-nums')}
                    />
                  </div>
                </div>
              </div>

              {/* Financing Method Toggle */}
              <div className="pt-2 border-t border-[var(--pf-border)] space-y-2">
                <label className="block text-[var(--pf-ink-sec)] text-xs font-medium">Financing Method</label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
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
                      'py-1.5 px-2.5 rounded-[var(--pf-radius-sm)] text-xs font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer',
                      editForm.financingType !== 'mortgage' && editForm.mortgageBalance === 0
                        ? 'bg-[var(--pf-pos)] text-[var(--pf-on-pos)] shadow-sm'
                        : 'text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
                    )}
                  >
                    <span>Purchased in Cash</span>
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
                        initialCashInvested: Math.max(0, Math.round((editForm.purchasePrice || 0) - bal)),
                      });
                    }}
                    className={clsx(
                      'py-1.5 px-2.5 rounded-[var(--pf-radius-sm)] text-xs font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer',
                      editForm.financingType === 'mortgage' || editForm.mortgageBalance > 0
                        ? 'bg-[var(--pf-accent)] text-[var(--pf-on-accent)] shadow-sm'
                        : 'text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
                    )}
                  >
                    <span>Financed (Mortgage)</span>
                  </button>
                </div>

                {editForm.financingType === 'mortgage' || editForm.mortgageBalance > 0 ? (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div>
                      <label className="block text-[var(--pf-ink-muted)] mb-1 text-xs">Mortgage Balance ($)</label>
                      <input
                        type="number"
                        value={editForm.mortgageBalance}
                        onChange={(e) => setEditForm({ ...editForm, mortgageBalance: parseFloat(e.target.value) || 0 })}
                        className={clsx(modalInputCls, 'tabular-nums')}
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--pf-ink-muted)] mb-1 text-xs">Interest Rate (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.interestRate}
                        onChange={(e) => setEditForm({ ...editForm, interestRate: parseFloat(e.target.value) || 0 })}
                        className={clsx(modalInputCls, 'tabular-nums')}
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--pf-ink-muted)] mb-1 text-xs">Monthly P&amp;I ($)</label>
                      <input
                        type="number"
                        value={editForm.monthlyMortgagePI}
                        onChange={(e) => setEditForm({ ...editForm, monthlyMortgagePI: parseFloat(e.target.value) || 0 })}
                        className={clsx(modalInputCls, 'tabular-nums')}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 text-xs text-[var(--pf-pos-ink)] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Purchased in cash (Free &amp; Clear). 100% unencumbered equity.</span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--pf-border)]">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos)] hover:brightness-105 text-[var(--pf-on-pos)] font-semibold shadow-sm cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export function RentalCashflowPnlCard({
  property,
  maintenanceExpenses = [],
  upgrades = [],
  height,
  layoutDensity,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const [viewMode, setViewMode] = useState<'monthly' | 'annual'>('monthly');
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isCash = isPropertyCash(property);
  const multiplier = viewMode === 'annual' ? 12 : 1;
  const isH1 = height === 1;
  const isH2 = height === 2;
  const safeUnits = Array.isArray(property.units) ? property.units : [];

  const annualTax = property.annualPropertyTax !== undefined ? Number(property.annualPropertyTax) || 0 : (Number(property.monthlyPropertyTax) || 0) * 12;
  const annualIns = property.annualInsurance !== undefined ? Number(property.annualInsurance) || 0 : (Number(property.monthlyInsurance) || 0) * 12;
  const annualHoa = property.annualHoa !== undefined ? Number(property.annualHoa) || 0 : (Number(property.monthlyHoa) || 0) * 12;
  const annualMaint = property.annualMaintenance !== undefined ? Number(property.annualMaintenance) || 0 : 2400;
  const annualMgmt = (Number(property.monthlyManagementFee) || 0) * 12;

  const grossRent = viewMode === 'annual' ? metrics.annualGrossRent : metrics.grossMonthlyRent;
  const mortgagePI = (isCash ? 0 : Number(property.monthlyMortgagePI) || 0) * multiplier;
  const propertyTax = viewMode === 'annual' ? annualTax : annualTax / 12;
  const insurance = viewMode === 'annual' ? annualIns : annualIns / 12;
  const hoa = viewMode === 'annual' ? annualHoa : annualHoa / 12;
  const maintenanceEst = viewMode === 'annual' ? annualMaint : annualMaint / 12;
  const mgmtFee = viewMode === 'annual' ? annualMgmt : annualMgmt / 12;
  const totalExpenses = mortgagePI + propertyTax + insurance + hoa + maintenanceEst + mgmtFee;
  const netCashFlow = grossRent - totalExpenses;

  if (isH1) {
    return (
      <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <DollarSign className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Net Rental Cash Flow</h2>
          </div>
          <span className="text-[11px] font-semibold text-[var(--pf-pos-ink)] tabular-nums shrink-0 whitespace-nowrap">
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
              className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none', metrics.monthlyNetCashFlow >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}
            />
            <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/mo</span>
          </div>
          <span className="hidden @card-std:inline text-[11px] text-[var(--pf-neg-ink)] tabular-nums shrink-0 whitespace-nowrap">
            -${Math.round(totalExpenses).toLocaleString()} out
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', padding)}>
      {/* Header */}
      <div className={clsx('flex items-center justify-between gap-2 shrink-0 min-w-0', isH2 || height === 3 ? 'mb-1.5' : 'mb-2 sm:mb-3')}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={height}>
            <DollarSign className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(height)}>Rental Cash Flow &amp; P&amp;L</h2>
            <p className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] truncate">
              {isCash ? 'Gross Operating Income vs. Annualized Property Expenses' : 'Operating Income vs. Debt & Annualized Expenses'}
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
      <div
        className={clsx(
          'rounded-[var(--pf-radius-btn)] border flex items-center justify-between gap-2 shrink-0 min-w-0',
          netCashFlow >= 0
            ? 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30'
            : 'bg-[var(--pf-neg-bg)] border-[var(--pf-neg)]/30',
          isH2 ? 'px-2.5 py-1.5 mb-1.5' : height === 3 ? 'p-2 mb-1.5' : 'p-2.5 sm:p-3 mb-2'
        )}
      >
        <div className="min-w-0">
          <span className={clsx('text-[10px] uppercase font-semibold block tracking-wider truncate', netCashFlow >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
            Net {viewMode === 'annual' ? 'Annual' : 'Monthly'} Cash Flow
          </span>
          <span className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none text-[var(--pf-ink)] block mt-0.5')}>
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
          <div className="flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] px-2 py-1 min-w-0 gap-2">
            <span className="font-medium text-[var(--pf-ink)] truncate">Gross Rent ({safeUnits.length} units)</span>
            <span className="font-semibold text-[var(--pf-pos-ink)] shrink-0 tabular-nums">+${Math.round(grossRent).toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] px-2 py-1 min-w-0 gap-2">
            <span className="text-[var(--pf-ink-sec)] truncate">Total OpEx{!isCash ? ' & Mortgage' : ''}</span>
            <span className="tabular-nums text-[var(--pf-neg-ink)] font-semibold shrink-0">-${Math.round(totalExpenses).toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <div className={clsx('flex-1 min-h-0 overflow-hidden pr-0.5 text-xs', height === 3 ? 'space-y-1' : 'space-y-1.5')}>
          <div className={clsx('flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0 gap-2', height === 3 ? 'px-2 py-1' : 'p-1.5 sm:p-2')}>
            <span className="font-medium text-[var(--pf-ink)] flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-[var(--pf-pos)] shrink-0" />
              <span className="truncate">Gross Rental Income ({safeUnits.length} units)</span>
            </span>
            <span className="font-semibold text-[var(--pf-pos-ink)] shrink-0 tabular-nums">+${Math.round(grossRent).toLocaleString()}</span>
          </div>

          {!isCash && (
            <div className={clsx('flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] min-w-0 gap-2', height === 3 ? 'px-2 py-1' : 'p-1.5 sm:p-2')}>
              <span className="text-[var(--pf-ink-sec)] flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-[var(--pf-neg)] shrink-0" />
                <span className="truncate">Mortgage P&amp;I</span>
              </span>
              <span className="tabular-nums text-[var(--pf-ink)] shrink-0">-${Math.round(mortgagePI).toLocaleString()}</span>
            </div>
          )}

          <div className={clsx('flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] min-w-0 gap-2', height === 3 ? 'px-2 py-1' : 'p-1.5 sm:p-2')}>
            <span className="text-[var(--pf-ink-sec)] flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-[var(--pf-ochre)] shrink-0" />
              <span className="truncate">{height === 3 ? 'Property Taxes' : `Property Taxes ($${annualTax.toLocaleString()}/yr)`}</span>
            </span>
            <span className="tabular-nums text-[var(--pf-ink)] shrink-0">-${Math.round(propertyTax).toLocaleString()}</span>
          </div>

          <div className={clsx('flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] min-w-0 gap-2', height === 3 ? 'px-2 py-1' : 'p-1.5 sm:p-2')}>
            <span className="text-[var(--pf-ink-sec)] flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-[var(--pf-accent)] shrink-0" />
              <span className="truncate">{height === 3 ? 'Insurance' : `Landlord Insurance ($${annualIns.toLocaleString()}/yr)`}</span>
            </span>
            <span className="tabular-nums text-[var(--pf-ink)] shrink-0">-${Math.round(insurance).toLocaleString()}</span>
          </div>

          {annualHoa > 0 && height >= 4 && (
            <div className="flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] p-1.5 sm:p-2 min-w-0 gap-2">
              <span className="text-[var(--pf-ink-sec)] flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-cyan-500 shrink-0" />
                <span className="truncate">HOA Dues (${annualHoa.toLocaleString()}/yr)</span>
              </span>
              <span className="tabular-nums text-[var(--pf-ink)] shrink-0">-${Math.round(hoa).toLocaleString()}</span>
            </div>
          )}

          <div className={clsx('flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] min-w-0 gap-2', height === 3 ? 'px-2 py-1' : 'p-1.5 sm:p-2')}>
            <span className="text-[var(--pf-ink-sec)] flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-purple-400 shrink-0" />
              <span className="truncate">{height === 3 ? 'Maintenance' : `Maintenance & CapEx ($${annualMaint.toLocaleString()}/yr)`}</span>
            </span>
            <span className="tabular-nums text-[var(--pf-ink)] shrink-0">-${Math.round(maintenanceEst).toLocaleString()}</span>
          </div>

          {annualMgmt > 0 && height >= 4 && (
            <div className="flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] p-1.5 sm:p-2 min-w-0 gap-2">
              <span className="text-[var(--pf-ink-sec)] flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-indigo-400 shrink-0" />
                <span className="truncate">Mgmt Fee (${annualMgmt.toLocaleString()}/yr)</span>
              </span>
              <span className="tabular-nums text-[var(--pf-ink)] shrink-0">-${Math.round(mgmtFee).toLocaleString()}</span>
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
  layoutDensity,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isCash = isPropertyCash(property);
  const invested = Number(property.initialCashInvested) || Math.max(0, (Number(property.purchasePrice) || 0) - (Number(property.mortgageBalance) || 0)) || 1;
  const appreciation = (Number(property.estimatedMarketValue) || 0) * 0.03;
  const monthlyRate = (Number(property.interestRate) || 0) / 100 / 12;
  const monthlyPI = isCash ? 0 : Number(property.monthlyMortgagePI) || 0;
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
  const opExRatio = metrics.grossMonthlyRent > 0 ? (metrics.monthlyOperatingExpenses / metrics.grossMonthlyRent) * 100 : 0;

  // Dynamic real benchmark evaluations
  const capBadge =
    metrics.capRate >= 8
      ? { label: 'High', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
      : metrics.capRate >= 5
        ? { label: 'Solid', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
        : metrics.capRate > 0
          ? { label: 'Low', cls: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]' }
          : { label: 'Neg', cls: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]' };

  const cocBadge =
    metrics.cashOnCashReturn >= 8
      ? { label: 'Strong', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
      : metrics.cashOnCashReturn >= 4
        ? { label: 'Solid', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
        : metrics.cashOnCashReturn > 0
          ? { label: 'Modest', cls: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]' }
          : { label: 'Neg', cls: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]' };

  const opExBadge =
    metrics.grossMonthlyRent <= 0
      ? { label: 'N/A', cls: 'bg-[var(--pf-surface)] text-[var(--pf-ink-muted)]' }
      : opExRatio <= 35
        ? { label: 'Lean', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
        : opExRatio <= 50
          ? { label: 'Typical', cls: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]' }
          : { label: 'High', cls: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]' };

  const dscrBadge =
    metrics.dscr >= 1.25
      ? { label: 'Bankable', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
      : metrics.dscr >= 1.0
        ? { label: 'Tight', cls: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]' }
        : { label: 'Deficit', cls: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)]' };

  const grmBadge =
    metrics.grossRentMultiplier <= 0
      ? { label: 'N/A', cls: 'bg-[var(--pf-surface)] text-[var(--pf-ink-muted)]' }
      : metrics.grossRentMultiplier <= 10
        ? { label: 'Strong', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
        : metrics.grossRentMultiplier <= 14
          ? { label: 'Fair', cls: 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]' }
          : { label: 'Rich', cls: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]' };

  const isH1 = height === 1;
  const isH2 = height === 2;
  const isCompact = normalizeDensity(layoutDensity) === 'compact';

  if (isH1) {
    return (
      <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <Percent className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Investment Yield</h2>
          </div>
          <span className={clsx('text-[11px] font-semibold tabular-nums shrink-0 whitespace-nowrap', metrics.cashOnCashReturn >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
            CoC {metrics.cashOnCashReturn.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-auto min-w-0">
          <div className="inline-flex items-baseline min-w-0">
            <span className={clsx(getKpiHeroSizeClass(height), 'kpi-hero font-semibold leading-none tabular-nums', metrics.capRate >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
              {metrics.capRate.toFixed(2)}%
            </span>
            <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-1 shrink-0">Cap</span>
          </div>
          <span className="hidden @card-std:inline text-[11px] text-[var(--pf-ink-muted)] tabular-nums shrink-0 whitespace-nowrap">
            {isCash ? `OER ${opExRatio.toFixed(0)}%` : `DSCR ${metrics.dscr.toFixed(2)}x`}
            {' · '}GRM {metrics.grossRentMultiplier.toFixed(1)}x
          </span>
        </div>
      </div>
    );
  }

  const isTightH2 = isH2 && isCompact;

  return (
    <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
      {/* Header */}
      <div className={clsx('flex items-center justify-between gap-2 shrink-0 min-w-0', isTightH2 ? 'mb-1' : isH2 ? 'mb-1.5' : 'mb-2 sm:mb-3')}>
        <div className="flex items-center gap-2 min-w-0">
          <CardIconBadge height={height}>
            <Percent className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0">
            <h2 className={getCardHeaderTitleClass(height)}>Key Investment Metrics</h2>
            {!isH2 && (
              <p className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] truncate">Return &amp; Solvency Benchmarks</p>
            )}
          </div>
        </div>
      </div>

      {/* 4 Core Real Estate Metrics (concise labels so nothing truncates mid-word!) */}
      <div className={clsx('grid my-auto grid-cols-2 @card-wide:grid-cols-4', isH2 ? 'gap-1.5' : 'gap-2 sm:gap-2.5')}>
        {/* Cap Rate */}
        <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] relative group min-w-0', isH2 ? 'p-1.5' : 'p-2 sm:p-2.5')}>
          <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] uppercase font-medium truncate">Cap Rate</span>
            <span className={clsx('hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap', capBadge.cls)}>
              {capBadge.label}
            </span>
          </div>
          <span className={clsx('font-semibold text-[var(--pf-ink)] block tabular-nums truncate', isH2 ? 'mt-0.5 text-sm sm:text-base leading-tight' : 'mt-1 text-base sm:text-xl')}>
            {metrics.capRate.toFixed(2)}%
          </span>
          {!isH2 && <p className="text-[9.5px] sm:text-[10px] text-[var(--pf-ink-muted)] mt-0.5 truncate">Annual NOI / Value</p>}
        </div>

        {/* Cash-on-Cash Return */}
        <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] relative group min-w-0', isH2 ? 'p-1.5' : 'p-2 sm:p-2.5')}>
          <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] uppercase font-medium truncate">
              <span className="@card-wide:hidden">CoC</span>
              <span className="hidden @card-wide:inline">CoC Rate</span>
            </span>
            <span className={clsx('hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap', cocBadge.cls)}>
              {cocBadge.label}
            </span>
          </div>
          <span className={clsx('font-semibold block tabular-nums truncate', metrics.cashOnCashReturn >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]', isH2 ? 'mt-0.5 text-sm sm:text-base leading-tight' : 'mt-1 text-base sm:text-xl')}>
            {metrics.cashOnCashReturn.toFixed(2)}%
          </span>
          {!isH2 && (
            <p className="text-[9.5px] sm:text-[10px] text-[var(--pf-ink-muted)] mt-0.5 truncate">
              Net Return / ${Math.round(invested / 1000)}k
            </p>
          )}
        </div>

        {/* Debt Coverage when mortgaged, or Operating Expense Ratio when cash */}
        {isCash ? (
          <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] relative group min-w-0', isH2 ? 'p-1.5' : 'p-2 sm:p-2.5')}>
            <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
              <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] uppercase font-medium truncate">
                <span className="@card-std:hidden">OpEx %</span>
                <span className="hidden @card-std:inline">OpEx Ratio</span>
              </span>
              <span className={clsx('hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap', opExBadge.cls)}>
                {opExBadge.label}
              </span>
            </div>
            <span className={clsx('font-semibold text-[var(--pf-ink)] block tabular-nums truncate', isH2 ? 'mt-0.5 text-sm sm:text-base leading-tight' : 'mt-1 text-base sm:text-xl')}>
              {opExRatio.toFixed(1)}%
            </span>
            {!isH2 && <p className="text-[9.5px] sm:text-[10px] text-[var(--pf-ink-muted)] mt-0.5 truncate">Expenses / Revenue</p>}
          </div>
        ) : (
          <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] relative group min-w-0', isH2 ? 'p-1.5' : 'p-2 sm:p-2.5')}>
            <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
              <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] uppercase font-medium truncate">DSCR</span>
              <span className={clsx('hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap', dscrBadge.cls)}>
                {dscrBadge.label}
              </span>
            </div>
            <span className={clsx('font-semibold text-[var(--pf-ink)] block tabular-nums truncate', isH2 ? 'mt-0.5 text-sm sm:text-base leading-tight' : 'mt-1 text-base sm:text-xl')}>
              {metrics.dscr.toFixed(2)}x
            </span>
            {!isH2 && <p className="text-[9.5px] sm:text-[10px] text-[var(--pf-ink-muted)] mt-0.5 truncate">NOI / Debt Service</p>}
          </div>
        )}

        {/* Gross Rent Multiplier */}
        <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] relative group min-w-0', isH2 ? 'p-1.5' : 'p-2 sm:p-2.5')}>
          <div className="min-h-[1rem] flex items-center justify-between gap-1 min-w-0">
            <span className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] uppercase font-medium truncate">
              <span className="@card-wide:hidden">GRM</span>
              <span className="hidden @card-wide:inline">Rent Mult.</span>
            </span>
            <span className={clsx('hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap', grmBadge.cls)}>
              {grmBadge.label}
            </span>
          </div>
          <span className={clsx('font-semibold text-[var(--pf-ink)] block tabular-nums truncate', isH2 ? 'mt-0.5 text-sm sm:text-base leading-tight' : 'mt-1 text-base sm:text-xl')}>
            {metrics.grossRentMultiplier.toFixed(1)}x
          </span>
          {!isH2 && <p className="text-[9.5px] sm:text-[10px] text-[var(--pf-ink-muted)] mt-0.5 truncate">Price / Annual Rent</p>}
        </div>
      </div>

      {!isH2 && (
        <div className="rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] flex items-center justify-between text-[11px] sm:text-xs text-[var(--pf-ink-sec)] shrink-0 mt-2 p-2 min-w-0 gap-2">
          <span className="truncate pr-2">Total Return (Cash Flow {isCash ? '' : '+ Amort. '}+ 3% Apprec.)</span>
          <span className={clsx('font-semibold shrink-0 tabular-nums', totalReturn >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
            ~{fmtSignedUsd(totalReturn, '/yr')} ({totalRoi}% ROI)
          </span>
        </div>
      )}
    </div>
  );
}

export function RentalTenantLeasesCard({
  property,
  onUpdateProperty,
  height,
  layoutDensity,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const isH1 = height === 1;
  const isH2 = height === 2;
  const safeUnits = Array.isArray(property.units) ? property.units : [];

  const togglePaymentStatus = (unitId: string) => {
    const updatedUnits = safeUnits.map((u) => {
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

  const occupiedCount = safeUnits.filter((u) => u && u.status !== 'vacant').length;
  const occupancyPct = safeUnits.length > 0 ? Math.round((occupiedCount / safeUnits.length) * 100) : 100;

  if (isH1) {
    return (
      <div className={clsx('w-full h-full flex items-center justify-between min-h-0 overflow-hidden select-text gap-2', padding)}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={height}>
            <Users className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(height)}>Tenant &amp; Lease Tracker</h2>
            <span className="text-[10px] text-[var(--pf-pos-ink)] font-medium block truncate tabular-nums">
              {occupiedCount}/{safeUnits.length} Units · {occupancyPct}%
            </span>
          </div>
        </div>
        <div className="hidden @card-std:flex items-center gap-1 shrink-0 max-w-[50%] overflow-x-auto no-scrollbar">
          {safeUnits.slice(0, 2).map((u, idx) => (
            <button
              type="button"
              key={u.id}
              onClick={() => togglePaymentStatus(u.id)}
              className={clsx(
                'px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-all flex items-center gap-1 shrink-0 cursor-pointer',
                u.paymentStatus === 'paid'
                  ? 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)]'
                  : 'bg-[var(--pf-ochre-bg)] border-[var(--pf-ochre)]/30 text-[var(--pf-ochre-ink)]'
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
    <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
      {/* Header */}
      <div className={clsx('flex items-center justify-between gap-2 shrink-0 min-w-0', isH2 ? 'mb-1.5' : 'mb-2 sm:mb-3')}>
        <div className="flex items-center gap-2 min-w-0">
          <CardIconBadge height={height}>
            <Users className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0">
            <h2 className={getCardHeaderTitleClass(height)}>Tenant &amp; Lease Tracker</h2>
            <p className="text-[10.5px] sm:text-xs text-[var(--pf-ink-muted)] truncate tabular-nums">
              {occupiedCount}/{safeUnits.length} Units · {occupancyPct}% Occupied
            </p>
          </div>
        </div>
      </div>

      {/* Units List */}
      <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden pr-0.5">
        {safeUnits.slice(0, isH2 ? 1 : height === 3 ? 2 : 4).map((unit) => {
          const endDate = parseLocalDate(unit.leaseEndDate);
          const today = new Date();
          const daysLeft = Number.isFinite(endDate.getTime())
            ? Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
            : NaN;
          const isExpiringSoon = Number.isFinite(daysLeft) && daysLeft <= 60 && daysLeft > 0;
          const statusMeta =
            unit.status === 'vacant'
              ? { label: 'Vacant', cls: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border-[var(--pf-neg)]/25' }
              : unit.status === 'notice_given'
                ? { label: 'Notice', cls: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border-[var(--pf-ochre)]/25' }
                : { label: 'Occupied', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/25' };

          return (
            <div
              key={unit.id}
              className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] transition-all', isH2 ? 'p-2 space-y-1' : 'p-2 sm:p-2.5 space-y-1.5')}
            >
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-xs sm:text-sm text-[var(--pf-ink)] truncate">{unit.unitNumber}</span>
                    <span className={clsx('hidden @card-narrow:inline text-[9px] px-1.5 py-0.5 rounded-full font-semibold border shrink-0', statusMeta.cls)}>
                      {statusMeta.label}
                    </span>
                  </div>
                  <span className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] block mt-0.5 truncate">
                    {unit.status === 'vacant' ? 'Vacant Unit' : unit.tenantName || 'Unnamed Tenant'}
                  </span>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-xs sm:text-sm font-bold text-[var(--pf-ink)] block tabular-nums">${unit.monthlyRent.toLocaleString()}/mo</span>
                  <button
                    type="button"
                    onClick={() => togglePaymentStatus(unit.id)}
                    className={clsx(
                      'text-[9px] sm:text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-all mt-0.5 inline-flex items-center gap-1 cursor-pointer',
                      unit.paymentStatus === 'paid'
                        ? 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/30 text-[var(--pf-pos-ink)]'
                        : 'bg-[var(--pf-ochre-bg)] border-[var(--pf-ochre)]/30 text-[var(--pf-ochre-ink)]'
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

              <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] min-w-0">
                <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                  <Calendar className="w-3 h-3 text-[var(--pf-pos-ink)] shrink-0" />
                  <span className="font-medium text-[var(--pf-ink-sec)] truncate min-w-0">
                    <span className="hidden @card-std:inline">Lease: {unit.leaseStartDate || 'N/A'} → </span>
                    <span className="@card-std:hidden">Ends </span>
                    {unit.leaseEndDate || 'End N/A'}
                  </span>
                  {isExpiringSoon && (
                    <span className="hidden @card-std:inline text-[var(--pf-ochre-ink)] font-semibold shrink-0">({daysLeft}d)</span>
                  )}
                </div>
                <span className="hidden @card-std:inline shrink-0 text-[var(--pf-ink-muted)] whitespace-nowrap tabular-nums">
                  Deposit: ${unit.securityDeposit ? unit.securityDeposit.toLocaleString() : '0'}
                </span>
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
  maintenanceExpenses,
  onAddExpense,
  onDeleteExpense,
  height,
  layoutDensity,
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
  const [formError, setFormError] = useState<string | null>(null);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const reserveFund = Number(property.maintenanceReserveFund) || 0;
  const reserveTarget = Math.max(1, Number(property.maintenanceReserveTarget) || 10000);
  const reservePct = Math.min(100, Math.round((reserveFund / reserveTarget) * 100));
  const isH1 = height === 1;
  const isH2 = height === 2;

  const propertyExpenses = (Array.isArray(maintenanceExpenses) ? maintenanceExpenses : [])
    .filter((e) => e && (!e.propertyId || e.propertyId === property.id) && !deletedIds.has(e.id))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmt = parseFloat(amount);
    if (!title.trim() || !Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setFormError('Please enter a description and cost greater than $0.');
      return;
    }
    setFormError(null);
    const newExp: MaintenanceExpense = {
      id: `maint-${Date.now()}`,
      propertyId: property.id,
      date: getLocalIsoDate(),
      title: title.trim(),
      category,
      amount: parsedAmt,
      taxDeductibleType: taxType,
      status: 'completed',
      vendor: vendor.trim() || 'Independent Contractor',
    };
    onAddExpense(newExp);
    setIsModalOpen(false);
    setTitle('');
    setAmount('');
    setVendor('');
  };

  const handleDelete = (expId: string) => {
    if (onDeleteExpense) {
      onDeleteExpense(expId);
    } else {
      const remaining = (Array.isArray(maintenanceExpenses) ? maintenanceExpenses : []).filter((e) => e && e.id !== expId);
      saveMaintenanceExpenses(remaining);
      setDeletedIds((prev) => new Set(prev).add(expId));
    }
    setConfirmDeleteId(null);
  };

  const modalInputCls =
    'w-full px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-pos)]';

  return (
    <>
      {isH1 ? (
        <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
          <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CardIconBadge height={height}>
                <Wrench className="w-3.5 h-3.5" />
              </CardIconBadge>
              <h2 className={getCardHeaderTitleClass(height)}>Maintenance Reserve</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setIsModalOpen(true);
              }}
              aria-label="Log repair or maintenance expense"
              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] transition flex items-center gap-1 shrink-0 cursor-pointer"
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
              className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none text-[var(--pf-ochre-ink)]')}
            />
            <span className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums shrink-0 whitespace-nowrap">
              {reservePct}% Funded
            </span>
          </div>
        </div>
      ) : (
        <div className={clsx('w-full h-full flex flex-col justify-between select-text relative min-w-0', padding)}>
          {/* Header */}
          <div className={clsx('flex items-center justify-between gap-2 shrink-0 min-w-0', isH2 || height === 3 ? 'mb-1.5' : 'mb-2 sm:mb-3')}>
            <div className="flex items-center gap-2 min-w-0">
              <CardIconBadge height={height}>
                <Wrench className="w-3.5 h-3.5" />
              </CardIconBadge>
              <div className="min-w-0">
                <h2 className={getCardHeaderTitleClass(height)}>Maintenance &amp; CapEx Fund</h2>
                <p className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] truncate">Reserve Liquidity &amp; Schedule E Repair Log</p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Log repair or maintenance expense"
              onClick={() => {
                setFormError(null);
                setIsModalOpen(true);
              }}
              className="px-2.5 py-1 rounded-full border border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-xs text-[var(--pf-ink)] transition-all flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden @card-std:inline">Log Repair</span>
            </button>
          </div>

          {/* Reserve Meter */}
          <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] shrink-0', isH2 || height === 3 ? 'p-2 mb-1.5' : 'p-2.5 sm:p-3 mb-2 sm:mb-3')}>
            <div className="flex items-center justify-between text-xs mb-1 gap-2">
              <span className="text-[var(--pf-ink-sec)] text-[11px] sm:text-xs truncate">Maintenance Reserve Escrow</span>
              <span className="font-bold text-[var(--pf-ink)] text-[11px] sm:text-xs tabular-nums shrink-0">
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
          <div className="space-y-1.5 flex-1 overflow-hidden pr-0.5 text-xs">
            {propertyExpenses.length === 0 ? (
              <div className="p-3 text-center rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] text-[var(--pf-ink-muted)]">
                No logged repairs for this property.
              </div>
            ) : (
              propertyExpenses
                .slice(0, height === 2 ? 1 : height === 3 ? (layoutDensity === 'compact' ? 2 : 3) : 6)
                .map((exp) => (
                  <div
                    key={exp.id}
                    className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] flex items-center justify-between gap-2 min-w-0', isH2 || height === 3 ? 'p-1.5 sm:p-2' : 'p-2 sm:p-2.5')}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-[var(--pf-ink)] truncate block text-[11px] sm:text-xs">{exp.title}</span>
                        {exp.sourceTransactionId && (
                          <span className="px-1.5 py-0.5 rounded-[var(--pf-radius-sm)] text-[9px] font-semibold bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-border)] shrink-0">
                            Synced
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] flex items-center gap-1.5 mt-0.5 truncate">
                        <span>{exp.date}</span>
                        <span>•</span>
                        <span className="capitalize">{exp.category.replace('_', ' ')}</span>
                        <span>•</span>
                        <span className="text-[var(--pf-pos-ink)] tabular-nums truncate">
                          {exp.taxDeductibleType === 'immediate_expense' ? '100% Write-Off' : 'CapEx Basis'}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-bold text-[var(--pf-ink)] tabular-nums text-xs sm:text-sm">-${exp.amount.toLocaleString()}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmDeleteId === exp.id) {
                            handleDelete(exp.id);
                          } else {
                            setConfirmDeleteId(exp.id);
                          }
                        }}
                        aria-label={confirmDeleteId === exp.id ? `Confirm delete ${exp.title}` : `Delete ${exp.title}`}
                        title={confirmDeleteId === exp.id ? 'Click again to confirm deletion' : 'Delete repair entry'}
                        className={clsx(
                          'p-1 rounded-[var(--pf-radius-sm)] transition cursor-pointer',
                          confirmDeleteId === exp.id
                            ? 'bg-[var(--pf-neg)] text-white px-1.5 text-[10px] font-semibold'
                            : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] hover:bg-[var(--pf-neg-bg)]'
                        )}
                      >
                        {confirmDeleteId === exp.id ? 'Confirm' : <Trash2 className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* Modal to Log Expense (mounted outside H1 early return so H1 +Log button works!) */}
      {isModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={modalRef}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[90] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Log Maintenance or Repair Expense"
        >
          <div
            className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-md p-5 shadow-2xl text-[var(--pf-ink)] max-h-[90vh] overflow-y-auto card-scroll-container"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--pf-border)] pb-3 mb-4">
              <h2 className="font-bold text-sm text-[var(--pf-ink)] flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[var(--pf-ochre-ink)]" />
                <span>Log Maintenance / Repair Expense</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] p-1 rounded-full hover:bg-[var(--pf-surface-alt)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-xs text-[var(--pf-neg-ink)] font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleAdd} className="space-y-3 text-xs">
              <div>
                <label className="block text-[var(--pf-ink-sec)] mb-1">Expense Description *</label>
                <input
                  type="text"
                  placeholder="e.g. Garbage Disposal Replacement"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={modalInputCls}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">Cost ($) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="250.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={modalInputCls}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[var(--pf-ink-sec)] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={modalInputCls}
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
                <label className="block text-[var(--pf-ink-sec)] mb-1">Tax Classification</label>
                <select
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value)}
                  className={modalInputCls}
                >
                  <option value="immediate_expense">Immediate Expense (100% Tax Write-Off This Year)</option>
                  <option value="depreciable_capex">Capital Improvement (Depreciable Asset)</option>
                </select>
              </div>

              <div>
                <label className="block text-[var(--pf-ink-sec)] mb-1">Vendor / Contractor</label>
                <input
                  type="text"
                  placeholder="e.g. Cascade Plumbing"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  className={modalInputCls}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--pf-border)]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos)] hover:brightness-105 text-[var(--pf-on-pos)] font-semibold cursor-pointer"
                >
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export function RentalTaxDepreciationCard({
  property,
  maintenanceExpenses = [],
  upgrades = [],
  height,
  layoutDensity,
}: RentalCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isH1 = height === 1;
  const isH2 = height === 2;

  const recoveryYears = metrics.recoveryYears;
  const estimatedAnnualInterest = metrics.estimatedAnnualInterest;
  const annualOpEx = metrics.monthlyOperatingExpenses * 12;
  const immediateDeductions = metrics.immediateDeductions;
  const taxableIncome = metrics.taxableRentalIncome;
  const preDepreciationNet = Math.max(0, metrics.annualGrossRent - annualOpEx - immediateDeductions - estimatedAnnualInterest);
  const shieldPct =
    preDepreciationNet > 0
      ? Math.min(100, (metrics.taxShieldedIncome / preDepreciationNet) * 100)
      : metrics.annualGrossRent > 0 && taxableIncome <= 0
        ? 100
        : 0;

  if (isH1) {
    return (
      <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <FileText className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Schedule E Tax Shield</h2>
          </div>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 text-[var(--pf-pos-ink)] font-semibold shrink-0 whitespace-nowrap tabular-nums">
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
              className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none text-[var(--pf-pos-ink)]')}
            />
            <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/yr</span>
          </div>
          <span className="hidden @card-std:inline text-[11px] text-[var(--pf-ink-muted)] shrink-0 whitespace-nowrap">
            {recoveryYears}-Yr Basis
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', padding)}>
      {/* Header */}
      <div className={clsx('flex items-center justify-between gap-2 shrink-0 min-w-0', isH2 || height === 3 ? 'mb-1' : 'mb-2 sm:mb-3')}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={height}>
            <FileText className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(height)}>
              <span className="@card-wide:hidden">Schedule E Tax Shield</span>
              <span className="hidden @card-wide:inline">Schedule E Tax Shield &amp; Depreciation</span>
            </h2>
            {!isH2 && (
              <p className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] truncate">
                {recoveryYears}-Year {property.propertyType === 'commercial' ? 'Commercial' : 'Residential'} MACRS Asset Depreciation
              </p>
            )}
          </div>
        </div>
      </div>

      <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-pos)]/25 space-y-0.5 shrink-0 min-w-0', isH2 ? 'px-2 py-1.5 mb-1' : height === 3 ? 'p-2 mb-1.5' : 'p-2.5 sm:p-3 mb-2 sm:mb-3')}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-[11px] sm:text-xs text-[var(--pf-ink-sec)] truncate">Annual Depreciation</span>
          <span className="text-xs @card-std:text-sm sm:text-base font-bold text-[var(--pf-pos-ink)] tabular-nums shrink-0">
            -${Math.round(metrics.annualDepreciation).toLocaleString()}/yr
          </span>
        </div>
        {!isH2 && (
          <p className="text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] truncate">
            Calculated on ${Math.max(0, (property.purchasePrice || 0) - (property.landValue || 0)).toLocaleString()} building basis over {recoveryYears} years (+ CapEx upgrades).
          </p>
        )}
      </div>

      <div className={clsx('text-xs flex-1 overflow-hidden min-h-0 min-w-0', isH2 || height === 3 ? 'space-y-1' : 'space-y-1.5')}>
        <div className={clsx('flex items-center justify-between gap-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] min-w-0', isH2 ? 'px-2 py-1' : height === 3 ? 'p-1.5' : 'p-1.5 sm:p-2')}>
          <span className="text-[var(--pf-ink-sec)] text-[11px] sm:text-xs truncate">Annual Gross Rent</span>
          <span className="font-semibold text-[var(--pf-ink)] tabular-nums text-xs sm:text-sm shrink-0">+${Math.round(metrics.annualGrossRent).toLocaleString()}</span>
        </div>
        {!isH2 && estimatedAnnualInterest > 0 && (
          <div className={clsx('flex items-center justify-between gap-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] min-w-0', height === 3 ? 'p-1.5' : 'p-1.5 sm:p-2')}>
            <span className="text-[var(--pf-ink-sec)] text-[11px] sm:text-xs truncate">Mortgage Interest Write-Off</span>
            <span className="font-semibold text-[var(--pf-neg-ink)] tabular-nums text-xs sm:text-sm shrink-0">-${Math.round(estimatedAnnualInterest).toLocaleString()}</span>
          </div>
        )}
        <div className={clsx('flex items-center justify-between gap-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] min-w-0', isH2 ? 'px-2 py-1' : height === 3 ? 'p-1.5' : 'p-1.5 sm:p-2')}>
          <span className="text-[var(--pf-ink-sec)] text-[11px] sm:text-xs truncate">Operating Expenses</span>
          <span className="font-semibold text-[var(--pf-neg-ink)] tabular-nums text-xs sm:text-sm shrink-0">-${Math.round(annualOpEx + immediateDeductions).toLocaleString()}</span>
        </div>
        {!isH2 && (
          <div className={clsx('flex items-center justify-between gap-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] min-w-0', height === 3 ? 'p-1.5' : 'p-1.5 sm:p-2')}>
            <span className="text-[var(--pf-ink-sec)] text-[11px] sm:text-xs truncate">MACRS Depreciation ({recoveryYears}-Yr)</span>
            <span className="font-semibold text-[var(--pf-pos-ink)] tabular-nums text-xs sm:text-sm shrink-0">-${Math.round(metrics.annualDepreciation).toLocaleString()}</span>
          </div>
        )}
      </div>

      <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 flex items-center justify-between gap-2 text-xs shrink-0 min-w-0', isH2 ? 'mt-1 px-2 py-1' : height === 3 ? 'mt-1.5 p-1.5 sm:p-2' : 'mt-2 p-2 sm:p-2.5')}>
        <span className="text-[var(--pf-pos-ink)] font-medium text-[11px] sm:text-xs truncate min-w-0">Est. Taxable Income</span>
        <span className="font-bold text-[var(--pf-pos-ink)] tabular-nums text-xs sm:text-sm shrink-0 truncate">
          {taxableIncome <= 0
            ? preDepreciationNet > 0
              ? '$0 (100% Shielded)'
              : '$0 Taxable'
            : `$${Math.round(taxableIncome).toLocaleString()} (${shieldPct.toFixed(0)}%)`}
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

export function RentalStatCashflowCard({ property, upgrades, maintenanceExpenses, height = 1, layoutDensity }: RentalStatCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isPos = metrics.monthlyNetCashFlow >= 0;
  return (
    <div className={clsx('w-full h-full flex flex-col select-text min-w-0', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={height}>
            <DollarSign className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="@card-std:hidden">Cashflow</span>
            <span className="hidden @card-std:inline">Net Rental Cashflow</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, 'inline-flex items-baseline min-w-0 shrink-0')}>
        <CurrencyDisplay
          value={metrics.monthlyNetCashFlow}
          showSign="always"
          showCents={false}
          animate
          compactLargeOnMobile={false}
          className={clsx(heroSizeClass, 'font-semibold', isPos ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}
        />
        <span className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] font-normal ml-0.5 shrink-0">/mo</span>
      </div>

      <div className={clsx('mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight font-medium tabular-nums truncate shrink-0', metrics.annualNetCashFlow >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
        {fmtSignedUsd(metrics.annualNetCashFlow, '/yr')}
      </div>
    </div>
  );
}

export function RentalStatEquityCard({ property, upgrades, maintenanceExpenses, height = 1, layoutDensity }: RentalStatCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const isCash = isPropertyCash(property);
  return (
    <div className={clsx('w-full h-full flex flex-col select-text min-w-0', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={height}>
            <Home className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="@card-std:hidden">Equity</span>
            <span className="hidden @card-std:inline">Property Equity</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, 'flex items-baseline shrink-0 min-w-0')}>
        <CurrencyDisplay
          value={metrics.equity}
          showCents={false}
          animate
          compactLargeOnMobile={false}
          className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
        />
      </div>

      <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-pos-ink)] font-medium tabular-nums truncate shrink-0">
        {isCash ? '100% Free & Clear' : `${metrics.loanToValue.toFixed(1)}% LTV`}
      </div>
    </div>
  );
}

export function RentalStatOccupancyCard({ property, upgrades, maintenanceExpenses, height = 1, layoutDensity }: RentalStatCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const safeUnits = Array.isArray(property.units) ? property.units : [];
  const occupiedCount = safeUnits.filter((u) => u && u.status !== 'vacant').length;
  return (
    <div className={clsx('w-full h-full flex flex-col select-text min-w-0', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={height}>
            <Users className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="@card-std:hidden">Occupancy</span>
            <span className="hidden @card-std:inline">Occupancy Rate</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, 'flex items-baseline shrink-0 min-w-0')}>
        <span className={clsx('kpi-hero inline-flex items-baseline whitespace-nowrap font-semibold text-[var(--pf-ink)] tabular-nums', heroSizeClass)}>
          {Math.round(metrics.occupancyRate)}%
        </span>
      </div>

      <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-pos-ink)] font-medium tabular-nums truncate shrink-0">
        {occupiedCount}/{safeUnits.length} Units ({occupiedCount === safeUnits.length ? 'Full' : `${safeUnits.length - occupiedCount} Vacant`})
      </div>
    </div>
  );
}

export function RentalStatGrossIncomeCard({ property, upgrades, maintenanceExpenses, height = 1, layoutDensity }: RentalStatCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  return (
    <div className={clsx('w-full h-full flex flex-col select-text min-w-0', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={height}>
            <Building className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="@card-std:hidden">Gross Rent</span>
            <span className="hidden @card-std:inline">Gross Rental Inflow</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, 'inline-flex items-baseline min-w-0 shrink-0')}>
        <CurrencyDisplay
          value={metrics.grossMonthlyRent}
          showCents={false}
          animate
          compactLargeOnMobile={false}
          className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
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
  layoutDensity,
  isEditMode = false,
}: RentalCardProps) {
  const { cssColor: cashflowStroke } = useChartColor('rental_cashflow_trend', 'emerald');
  const padding = getCardPadding(height, layoutDensity);
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const cashflowChartWave = useChartReplayWave(chartType);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const cashflowGradId = useStableGradientId('colorCashflow');
  const isCash = isPropertyCash(property);
  const isH1 = height === 1;
  const isH2 = height === 2;

  const baseGross = metrics.grossMonthlyRent;
  const fixedTax = (property.annualPropertyTax !== undefined ? property.annualPropertyTax / 12 : property.monthlyPropertyTax) || 0;
  const fixedIns = (property.annualInsurance !== undefined ? property.annualInsurance / 12 : property.monthlyInsurance) || 0;
  const fixedHoa = (property.annualHoa !== undefined ? property.annualHoa / 12 : property.monthlyHoa) || 0;
  const fixedMgmt = Number(property.monthlyManagementFee) || 0;
  const fixedMortgage = isCash ? 0 : Number(property.monthlyMortgagePI) || 0;

  const propMaintExpenses = (Array.isArray(maintenanceExpenses) ? maintenanceExpenses : []).filter(
    (exp) => exp && (!exp.propertyId || exp.propertyId === property.id)
  );

  const now = new Date();
  const monthlyMaintReserve = (Number(property.annualMaintenance) || 0) / 12;
  const rawChartData = Array.from({ length: 12 }).map((_, idx) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (11 - idx), 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthLabel = d.toLocaleDateString('en-US', { month: 'short' });

    const loggedMaintForMonth = propMaintExpenses
      .filter((exp) => String(exp.date || '').slice(0, 7) === monthKey)
      .reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);

    // Keep annualized maintenance reserve as baseline floor while reflecting actual repair spikes
    const maintCost = loggedMaintForMonth > 0 ? Math.max(monthlyMaintReserve, loggedMaintForMonth) : monthlyMaintReserve;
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
      <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <TrendingUp className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Cash Flow Trend</h2>
          </div>
          <span className={clsx('text-[11px] font-semibold tabular-nums shrink-0 whitespace-nowrap', totalAnnualNet >= 0 ? 'text-[var(--pf-ink)]' : 'text-[var(--pf-neg-ink)]')}>
            {fmtSignedUsd(totalAnnualNet, ' LTM')}
          </span>
        </div>
        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx('flex items-baseline justify-start flex-wrap mt-auto min-w-0', CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <span className="inline-flex items-baseline min-w-0">
            <CurrencyDisplay
              value={avgMonthlyNet}
              showSign="always"
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none text-[var(--pf-ink)]')}
            />
            <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/mo</span>
          </span>
          <span className={clsx('hidden @card-std:inline text-[11px] shrink-0 whitespace-nowrap leading-none', avgMonthlyNet >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
            {avgMonthlyNet >= 0 ? 'Positive Inflow' : 'Net Outflow'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', padding)}>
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
          className={clsx('flex items-baseline justify-start flex-wrap tabular-nums min-w-0', CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <span className="inline-flex items-baseline min-w-0 shrink-0">
            <CurrencyDisplay
              value={avgMonthlyNet}
              showSign="always"
              showCents={false}
              animate
              compactLargeOnMobile={false}
              className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none text-[var(--pf-ink)]')}
            />
            <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-0.5 leading-none">/mo</span>
          </span>
          <ChartPeriodDelta
            isPositive={totalAnnualNet >= 0}
            amountLabel={fmtSignedUsd(totalAnnualNet)}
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
              valueClassName: avgMonthlyNet >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]',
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
              valueClassName: avgMonthlyNetExact >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]',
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
                formatter={(value, name) => [
                  `$${Number(value ?? 0).toLocaleString()}`,
                  name === 'netCashFlow' || name === 'Net Cash Flow'
                    ? 'Net Cash Flow'
                    : name === 'grossRent' || name === 'Gross Rent'
                      ? 'Gross Rent'
                      : 'Expenses',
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
                tickFormatter={makeCurrencyAxisFormatter(chartData.flatMap((d) => [d.grossRent, d.expenses]))}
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
                formatter={(value) => [`$${Number(value ?? 0).toLocaleString()}`]}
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
        <span className={clsx('hidden @card-wide:inline font-semibold tabular-nums shrink-0 whitespace-nowrap', totalAnnualNet >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
          {fmtSignedUsd(totalAnnualNet, ' Net / Year')}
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
  layoutDensity,
  isEditMode = false,
}: RentalCardProps) {
  const { cssColor: equityStroke } = useChartColor('rental_equity_over_time', 'blue');
  const padding = getCardPadding(height, layoutDensity);
  const [timeframe, setTimeframe] = useState<'5yr' | '10yr' | '30yr'>('10yr');
  const equityChartWave = useChartReplayWave(timeframe);
  const metrics = calculateRentalMetrics(property, upgrades, maintenanceExpenses);
  const equityGradId = useStableGradientId('colorEquity');
  const loanGradId = useStableGradientId('colorLoan');
  const isCash = isPropertyCash(property);
  const isH1 = height === 1;
  const isH2 = height === 2;

  const currentVal = property.estimatedMarketValue;
  const currentLoan = isCash ? 0 : property.mortgageBalance;
  const currentYear = new Date().getFullYear();
  const yearsSpan = timeframe === '5yr' ? 5 : timeframe === '10yr' ? 10 : 30;

  // Project property value with a conservative 3.2% annual appreciation
  // and standard monthly mortgage amortization using property interestRate & monthlyMortgagePI
  const monthlyRate = (Number(property.interestRate) || 0) / 100 / 12;
  const monthlyPI = isCash ? 0 : Number(property.monthlyMortgagePI) || 0;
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
      <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={height}>
              <Building className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(height)}>Equity Trajectory</h2>
          </div>
          <span className={clsx('text-[11px] font-semibold tabular-nums shrink-0 whitespace-nowrap', equityGrowth >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]')}>
            {fmtSignedUsd(equityGrowth)}
          </span>
        </div>
        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx('flex items-baseline justify-start flex-wrap mt-auto min-w-0', CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <CurrencyDisplay
            value={metrics.equity}
            showCents={false}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none text-[var(--pf-ink)]')}
          />
          <span className="hidden @card-std:inline text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate leading-none">
            &rarr; ${projectedEndingEquity.toLocaleString()}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', padding)}>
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
          className={clsx('flex items-baseline justify-start flex-wrap tabular-nums min-w-0', CARD_DESIGN_RULES.areaChart.deltaGapClass)}
        >
          <CurrencyDisplay
            value={projectedEndingEquity}
            showCents={false}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none text-[var(--pf-ink)] shrink-0')}
          />
          <ChartPeriodDelta
            isPositive={equityGrowth >= 0}
            amountLabel={fmtSignedUsd(equityGrowth)}
            detail={
              <span className="hidden @card-std:inline">
                {` (${fmtSignedPct(metrics.equity > 0 ? (equityGrowthExact / metrics.equity) * 100 : 0, 0)} ${timeframe.toUpperCase()})`}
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
              subLabel: isCash ? '100% Owned' : `${Math.max(0, 100 - metrics.loanToValue).toFixed(1)}% Owned`,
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
              subLabel: `${fmtSignedPct(metrics.equity > 0 ? (equityGrowthExact / metrics.equity) * 100 : 0, 0)} Gain`,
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
                  formatter={(value, name) => [
                    `$${Number(value ?? 0).toLocaleString()}`,
                    name === 'equity' || name === 'Net Equity'
                      ? 'Net Equity'
                      : name === 'propertyValue' || name === 'Property Valuation'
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

/**
 * Clean opt-in empty state for the Rentals tab when the user has zero properties.
 * Never silently inflates Net Worth or Cashflow with a fake default property.
 */
export function RentalEmptyStateCard({
  height = 3,
  layoutDensity,
  onLoadSample,
  onAddProperty,
}: {
  height?: CardHeight;
  layoutDensity?: string;
  onLoadSample?: () => void;
  onAddProperty?: () => void;
}) {
  const padding = getCardPadding(height, layoutDensity);

  const handleLoadSample = () => {
    if (onLoadSample) {
      onLoadSample();
      return;
    }
    const bundle = getSampleRentalBundle();
    saveRentalProperties(bundle.properties);
    saveMaintenanceExpenses(bundle.expenses);
    savePropertyUpgrades(bundle.upgrades);
  };

  return (
    <div
      className={clsx(
        'w-full h-full flex flex-col items-center justify-center text-center gap-3 min-h-[200px] rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border)] select-text',
        padding
      )}
    >
      <CardIconBadge height={height}>
        <Building className="w-4 h-4" />
      </CardIconBadge>
      <div className="max-w-md space-y-1">
        <h2 className="text-sm sm:text-base font-semibold text-[var(--pf-ink)]">
          No Rental Properties Yet
        </h2>
        <p className="text-xs text-[var(--pf-ink-muted)] leading-relaxed">
          Your real Net Worth and cashflow stay clean until you add a property or load an editable sample duplex to explore Schedule E depreciation, equity curves, and encrypted receipts.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        {onAddProperty && (
          <button
            type="button"
            onClick={onAddProperty}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-semibold bg-[var(--pf-pos)] text-[var(--pf-on-pos)] hover:brightness-105 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Property</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleLoadSample}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] hover:bg-[var(--pf-active-bg)] transition cursor-pointer"
        >
          <Home className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" />
          <span>Load Sample Property</span>
        </button>
      </div>
    </div>
  );
}


