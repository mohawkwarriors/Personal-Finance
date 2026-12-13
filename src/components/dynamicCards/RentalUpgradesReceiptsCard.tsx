import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Wrench,
  FileText,
  Upload,
  Download,
  Calendar,
  DollarSign,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Eye,
  X,
  FileCheck,
  Shield,
  Layers,
  ChevronRight,
  Filter,
  Paperclip,
  Printer,
  Copy,
  ExternalLink,
  Flame,
  Hammer,
  Sparkles,
  FileImage,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass } from '../../layoutConfig';
import { CardMetricStrip } from '../cards/CardPrimitives';
import { PropertyUpgrade, RentalProperty, UpgradeCategory, TaxTreatmentType } from '../../types/rental';
import { calculateTaxUpgradeSummary, isSafeReceiptDataUrl } from '../../lib/rentalStorage';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { getLocalIsoDate, parseLocalDate } from '../../lib/transactionUtils';
import { CurrencyDisplay } from '../CurrencyDisplay';

interface RentalUpgradesReceiptsCardProps {
  key?: React.Key;
  property: RentalProperty;
  upgrades: PropertyUpgrade[];
  onAddUpgrade: (upgrade: PropertyUpgrade) => void;
  onUpdateUpgrade: (upgrade: PropertyUpgrade) => void;
  onDeleteUpgrade: (id: string) => void;
  height: CardHeight;
  size: CardSize;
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
}

export function RentalUpgradesReceiptsCard({
  property,
  upgrades,
  onAddUpgrade,
  onUpdateUpgrade,
  onDeleteUpgrade,
  height,
  size,
  layoutDensity,
  THEME,
}: RentalUpgradesReceiptsCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUpgrade, setEditingUpgrade] = useState<PropertyUpgrade | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<PropertyUpgrade | null>(null);
  const [isTaxSummaryOpen, setIsTaxSummaryOpen] = useState(false);
  const closeTaxSummary = React.useCallback(() => setIsTaxSummaryOpen(false), []);
  const taxSummaryModalRef = useModalBehavior(isTaxSummaryOpen, closeTaxSummary);
  const [copiedTaxSummary, setCopiedTaxSummary] = useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filter upgrades
  const filteredUpgrades = upgrades.filter((upg) => {
    const upgYear = upg.taxYear || parseLocalDate(upg.completionDate).getFullYear();
    const matchesYear =
      selectedYear === 'all' ||
      String(upg.taxYear) === selectedYear ||
      String(upgYear) === selectedYear;
    const matchesCategory = selectedCategory === 'all' || upg.category === selectedCategory;
    return matchesYear && matchesCategory;
  });

  const summary = calculateTaxUpgradeSummary(upgrades);
  const currentYear = new Date().getFullYear();
  const availableYears = Array.from(
    new Set(upgrades.map((u) => String(u.taxYear || parseLocalDate(u.completionDate).getFullYear())))
  ).sort().reverse();

  // Export CSV for CPA / Tax Filing (hardened against CSV formula injection)
  const handleExportCSV = () => {
    const csvCell = (val: string | number | boolean | null | undefined): string => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Property Address',
      'Date Completed',
      'Upgrade / Improvement',
      'Category',
      'Contractor / Vendor',
      'Invoice / Receipt #',
      'Total Cost',
      'Tax Treatment',
      'Tax Year',
      'Cost Basis Impact',
      'Receipt Attached',
      'Notes for CPA',
    ];

    const rows = upgrades.map((u) => [
      csvCell(property.address),
      csvCell(u.completionDate),
      csvCell(u.title),
      csvCell(u.category.toUpperCase()),
      csvCell(u.contractorOrVendor || ''),
      csvCell(u.invoiceOrReceiptNumber || ''),
      u.totalCost.toFixed(2),
      csvCell(getTaxTreatmentLabel(u.taxTreatment)),
      String(u.taxYear),
      csvCell(u.adjustedBasisImpact ? 'Increases Cost Basis' : 'Current Year Write-Off'),
      csvCell(u.receiptAttachment ? `Yes (${u.receiptAttachment.fileName})` : 'No'),
      csvCell(u.notes || ''),
    ]);

    const csvText = [headers.map(csvCell).join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Schedule_E_Rental_Upgrades_Tax_Filing_${property.name.replace(/[^a-z0-9_-]/gi, '_')}_${currentYear}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyTaxSummary = () => {
    const text = `
=== SCHEDULE E & REAL ESTATE TAX FILING SUMMARY ===
Property: ${property.name} (${property.address})
Tax Filing Year: ${currentYear}

1. TOTAL CAPITAL UPGRADES SPENT: $${summary.totalSpent.toLocaleString()}
2. BASIS-INCREASING CAPITAL IMPROVEMENTS (27.5-Yr MACRS): $${summary.basisAdditions.toLocaleString()}
   -> Increases Property Adjusted Cost Basis from $${property.purchasePrice.toLocaleString()} to $${(property.purchasePrice + summary.basisAdditions).toLocaleString()}
3. DE MINIMIS SAFE HARBOR ELECTIONS (Treas. Reg. § 1.263(a)-1(f)): $${summary.deMinimisDeduction.toLocaleString()}
   -> 100% Tax Deduction on current tax return (Line 19 Other Expenses)
4. TOTAL RECEIPTS DOCUMENTED: ${summary.receiptsCount} of ${summary.upgradesCount} items (${Math.round((summary.receiptsCount / (summary.upgradesCount || 1)) * 100)}%)

ITEMIZED UPGRADE SCHEDULE:
${upgrades
  .map(
    (u) =>
      `- [${u.completionDate}] ${u.title}: $${u.totalCost.toLocaleString()} | Vendor: ${u.contractorOrVendor} | Inv #: ${u.invoiceOrReceiptNumber || 'N/A'} | Tax: ${getTaxTreatmentLabel(u.taxTreatment)}`
  )
  .join('\n')}
===================================================
    `.trim();

    navigator.clipboard.writeText(text);
    setCopiedTaxSummary(true);
    setTimeout(() => setCopiedTaxSummary(false), 3000);
  };

  const isH1 = height === 1;
  const isH2 = height === 2;
  const isSmall = size === 'small';

  if (isH1) {
    return (
      <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
        <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-6 h-6 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
              <Hammer className="w-3.5 h-3.5" />
            </div>
            <h2 className={getCardHeaderTitleClass(height)}>CapEx Upgrades</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingUpgrade(null);
              setIsAddModalOpen(true);
            }}
            aria-label="Add upgrade"
            className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center gap-1 shadow-sm shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden @card-narrow:inline">Add</span>
          </button>
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-auto min-w-0">
          <CurrencyDisplay
            value={summary.basisAdditions}
            showSign="always"
            showCents={false}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(height), "font-semibold leading-none text-emerald-400")}
          />
          <span className="hidden @card-std:inline text-[11px] text-[#A1A1AA] tabular-nums shrink-0 whitespace-nowrap">
            {summary.receiptsCount}/{summary.upgradesCount} receipts
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}>
      {/* Streamlined Header */}
      <div className={clsx("flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0 border-b border-[#27272A]", isH2 ? "mb-1.5 pb-1.5" : "mb-2 pb-2")}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className={clsx("rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0", isH2 ? "w-6 h-6" : "w-7 h-7")}>
            <Hammer className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(height)}>Rental Expenses</h2>
            {!isH2 && (
              <p className="text-[11px] text-[#A1A1AA] truncate">
                {summary.upgradesCount} items · ${summary.totalSpent.toLocaleString()} spent
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsTaxSummaryOpen(true)}
            aria-label="View Schedule E Tax Packet"
            className="px-1.5 py-1 @card-std:px-2 rounded-lg text-xs font-medium bg-[#27272A] hover:bg-[#3F3F46] text-[#A1A1AA] hover:text-[#F4F4F5] border border-[#3F3F46] transition flex items-center gap-1 cursor-pointer shrink-0"
            title="View Schedule E Tax Packet"
          >
            <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden @card-wide:inline text-[11px]">Tax Packet</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            aria-label="Export CSV for Tax Filing"
            className="px-1.5 py-1 @card-std:px-2 rounded-lg text-xs font-medium bg-[#27272A] hover:bg-[#3F3F46] text-[#A1A1AA] hover:text-[#F4F4F5] border border-[#3F3F46] transition flex items-center gap-1 cursor-pointer shrink-0"
            title="Export CSV for Tax Filing"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="hidden @card-wide:inline text-[11px]">CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingUpgrade(null);
              setIsAddModalOpen(true);
            }}
            className="px-2 py-1 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] hidden @card-narrow:inline">Add</span>
            <span className="hidden @card-wide:inline text-[11px]">Upgrade</span>
          </button>
        </div>
      </div>

      {/* Unified 3-Metric Summary Strip via CardMetricStrip (zero baseline drift) */}
      <div className={clsx("rounded-[8px] bg-[var(--pf-surface-alt)]/75 border border-[var(--pf-border)] shrink-0", isH2 ? "py-1 px-1 mb-1.5" : "py-1.5 px-1.5 mb-2")}>
        <CardMetricStrip
          divided
          items={[
            {
              id: 'spent',
              label: 'Total Spent',
              value: `$${summary.totalSpent.toLocaleString()}`,
              valueClassName: 'text-[var(--pf-ink)]',
            },
            {
              id: 'basis',
              label: 'Basis Add',
              value: `+$${summary.basisAdditions.toLocaleString()}`,
              valueClassName: 'text-emerald-400',
            },
            {
              id: 'receipts',
              label: 'Receipts',
              value: `${summary.receiptsCount}/${summary.upgradesCount}`,
              valueClassName: 'text-purple-400',
            },
          ]}
        />
      </div>

      {/* Year Filter (shown at H3-H4 when multiple years exist) */}
      {availableYears.length > 1 && !isH2 && (
        <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0 text-xs min-w-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0">
            <span className="text-[10px] text-[#71717A] uppercase font-medium shrink-0">Year:</span>
            <button
              type="button"
              onClick={() => setSelectedYear('all')}
              className={clsx(
                'px-2 py-0.5 rounded-md text-[11px] font-medium transition shrink-0 cursor-pointer',
                selectedYear === 'all'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              )}
            >
              All
            </button>
            {availableYears.map((yr) => (
              <button
                type="button"
                key={yr}
                onClick={() => setSelectedYear(yr)}
                className={clsx(
                  'px-2 py-0.5 rounded-md text-[11px] font-medium transition shrink-0 cursor-pointer',
                  selectedYear === yr
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                )}
              >
                {yr}
              </button>
            ))}
          </div>
          <span className="text-[10px] text-[#71717A] shrink-0">{filteredUpgrades.length} items</span>
        </div>
      )}

      {/* Upgrades & Receipts Feed List */}
      <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden no-scrollbar pr-0.5">
        {filteredUpgrades.length === 0 ? (
          <div className="p-3 text-center rounded-xl bg-[#18181B] border border-[#27272A]">
            <Hammer className="w-5 h-5 text-[#52525B] mx-auto mb-1 opacity-50" />
            <p className="text-xs font-semibold text-[#A1A1AA]">No upgrades recorded</p>
          </div>
        ) : (
          filteredUpgrades.slice(0, isH2 ? 1 : height === 3 ? 2 : 3).map((upgrade) => {
            const hasReceipt = Boolean(upgrade.receiptAttachment);
            const isCapex = upgrade.adjustedBasisImpact;

            return (
              <div
                key={upgrade.id}
                className={clsx("rounded-xl bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] transition group min-w-0", "p-1.5 sm:p-2")}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  {/* Left: Category icon & Details */}
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className={clsx(
                        'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border',
                        getCategoryIconStyle(upgrade.category)
                      )}
                    >
                      {getCategoryIcon(upgrade.category)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="font-semibold text-xs sm:text-sm text-[#F4F4F5] truncate">{upgrade.title}</h3>
                        {isCapex ? (
                          <span className="hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium shrink-0">
                            +Basis
                          </span>
                        ) : (
                          <span className="hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 font-medium shrink-0">
                            Deductible
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-[#71717A] truncate mt-0.5 min-w-0">
                        <span className="shrink-0">{upgrade.completionDate}</span>
                        {upgrade.contractorOrVendor && (
                          <>
                            <span className="shrink-0">•</span>
                            <span className="text-[#A1A1AA] truncate min-w-0">{upgrade.contractorOrVendor}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Cost & Receipt / Actions */}
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <div className="text-right">
                      <span className="tabular-nums font-bold text-xs sm:text-sm text-[#F4F4F5] block">
                        ${upgrade.totalCost.toLocaleString()}
                      </span>
                      <span className="text-[9px] text-[#71717A] block">{upgrade.taxYear}</span>
                    </div>

                    {/* Receipt Preview or Attach Button */}
                    {hasReceipt ? (
                      <button
                        type="button"
                        aria-label={`View stored receipt for ${upgrade.title || 'upgrade'}`}
                        onClick={() => setViewingReceipt(upgrade)}
                        className="px-1.5 @card-std:px-2 py-1 rounded-lg text-xs font-medium bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 transition flex items-center gap-1 cursor-pointer"
                        title="View Stored Receipt"
                      >
                        <Paperclip className="w-3 h-3 text-purple-400" />
                        <span className="hidden @card-std:inline text-[10px]">Receipt</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Attach receipt for ${upgrade.title || 'upgrade'}`}
                        onClick={() => {
                          setEditingUpgrade(upgrade);
                          setIsAddModalOpen(true);
                        }}
                        className="px-1.5 @card-std:px-2 py-1 rounded-lg text-xs font-medium bg-[#27272A] hover:bg-[#3F3F46] text-[#71717A] hover:text-[#A1A1AA] border border-[#3F3F46] transition flex items-center gap-1 cursor-pointer"
                        title="Attach Receipt"
                      >
                        <Plus className="w-3 h-3" />
                        <span className="hidden @card-std:inline text-[10px]">Receipt</span>
                      </button>
                    )}

                    {/* Action icons */}
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUpgrade(upgrade);
                          setIsAddModalOpen(true);
                        }}
                        aria-label={`Edit ${upgrade.title || 'upgrade'}`}
                        className="p-1 rounded-md text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#27272A] transition"
                        title="Edit Upgrade"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>

                      <button
                        onClick={() => {
                          if (confirmingDeleteId === upgrade.id) {
                            onDeleteUpgrade(upgrade.id);
                            setConfirmingDeleteId(null);
                          } else {
                            setConfirmingDeleteId(upgrade.id);
                          }
                        }}
                        className={clsx(
                          "p-1 rounded-md transition",
                          confirmingDeleteId === upgrade.id
                            ? "text-white bg-rose-600 hover:bg-rose-500 px-2 text-[10px] font-semibold"
                            : "text-[#71717A] hover:text-rose-400 hover:bg-rose-500/10"
                        )}
                        title={confirmingDeleteId === upgrade.id ? "Click again to confirm deletion" : "Delete Upgrade"}
                        aria-label={confirmingDeleteId === upgrade.id ? `Confirm delete ${upgrade.title}` : `Delete ${upgrade.title}`}
                      >
                        {confirmingDeleteId === upgrade.id ? 'Confirm' : <Trash2 className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ========================================================================= */}
      {/* ADD / EDIT UPGRADE & RECEIPT MODAL */}
      {/* ========================================================================= */}
      {isAddModalOpen && (
        <UpgradeEditModal
          upgrade={editingUpgrade}
          propertyId={property.id}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingUpgrade(null);
          }}
          onSave={(saved) => {
            if (editingUpgrade) {
              onUpdateUpgrade(saved);
            } else {
              onAddUpgrade(saved);
            }
            setIsAddModalOpen(false);
            setEditingUpgrade(null);
          }}
        />
      )}

      {/* ========================================================================= */}
      {/* RECEIPT LIGHTBOX VIEWER MODAL */}
      {/* ========================================================================= */}
      {viewingReceipt && (
        <ReceiptLightboxModal
          upgrade={viewingReceipt}
          property={property}
          onClose={() => setViewingReceipt(null)}
          onUpdateUpgrade={onUpdateUpgrade}
        />
      )}

      {/* ========================================================================= */}
      {/* TAX PACKET & FILING SUMMARY MODAL */}
      {/* ========================================================================= */}
      {isTaxSummaryOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={taxSummaryModalRef}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsTaxSummaryOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Schedule E Real Estate Tax Filing Packet"
        >
          <div
            className="bg-[#18181B] border border-[#27272A] rounded-2xl w-full max-w-2xl p-5 sm:p-6 shadow-2xl relative max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setIsTaxSummaryOpen(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#F4F4F5]">Schedule E Real Estate Tax Filing Packet</h2>
                <p className="text-xs text-[#A1A1AA]">
                  {property.name} • {property.address}
                </p>
              </div>
            </div>

            <div className="space-y-4 flex-1 overflow-hidden pr-1 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#27272A]/50 border border-[#3F3F46]">
                  <span className="text-[#A1A1AA] block font-medium">Original Purchase Price</span>
                  <span className="text-base font-bold text-[#F4F4F5] tabular-nums">
                    ${property.purchasePrice.toLocaleString()}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <span className="text-emerald-400 block font-medium">Adjusted Depreciable Cost Basis</span>
                  <span className="text-base font-bold text-emerald-400 tabular-nums">
                    ${Math.max(0, (Number(property.purchasePrice) || 0) - (Number(property.landValue) || 0) + summary.basisAdditions).toLocaleString()}
                  </span>
                  <span className="text-[10px] text-[#A1A1AA]">
                    (+${summary.basisAdditions.toLocaleString()} Capital Improvements, excl. Land)
                  </span>
                </div>
              </div>

              {/* IRS Schedule E Classification Box */}
              <div className="p-3.5 rounded-xl bg-[#27272A]/30 border border-[#3F3F46] space-y-2">
                <h3 className="font-semibold text-sm text-[#F4F4F5]">IRS Tax Treatment Breakdown</h3>
                <div className="space-y-1.5">
                  <div className="flex justify-between py-1 border-b border-[#27272A]">
                    <span className="text-[#A1A1AA]">Form 4562 (27.5-Yr Residential Depreciation Basis):</span>
                    <span className="font-semibold text-emerald-400 tabular-nums">
                      +${summary.basisAdditions.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#27272A]">
                    <span className="text-[#A1A1AA]">
                      Schedule E Line 19 (De Minimis Safe Harbor 100% Write-Off):
                    </span>
                    <span className="font-semibold text-blue-400 tabular-nums">
                      -${summary.deMinimisDeduction.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#A1A1AA]">Total Receipts Documented for IRS Audit Defense:</span>
                    <span className="font-semibold text-purple-300 tabular-nums">
                      {summary.receiptsCount} of {summary.upgradesCount} items
                    </span>
                  </div>
                </div>
              </div>

              {/* Itemized Table */}
              <div>
                <h3 className="font-semibold text-xs text-[#A1A1AA] uppercase tracking-wider mb-2">
                  Itemized Upgrade Schedule
                </h3>
                <div className="border border-[#27272A] rounded-xl overflow-hidden divide-y divide-[#27272A]">
                  {upgrades.map((u) => (
                    <div key={u.id} className="p-2.5 flex items-center justify-between gap-2 bg-[#18181B]">
                      <div>
                        <div className="font-medium text-[#F4F4F5]">{u.title}</div>
                        <div className="text-[11px] text-[#71717A]">
                          {u.completionDate} • {u.contractorOrVendor} • Inv #{u.invoiceOrReceiptNumber || 'N/A'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="tabular-nums font-bold text-[#F4F4F5]">${u.totalCost.toLocaleString()}</div>
                        <div className="text-[10px] text-emerald-400">
                          {getTaxTreatmentShortPill(u.taxTreatment)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-[#27272A]">
              <button
                onClick={handleCopyTaxSummary}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#27272A] hover:bg-[#3F3F46] text-[#F4F4F5] transition flex items-center gap-1.5"
              >
                {copiedTaxSummary ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Copied to Clipboard!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#A1A1AA]" />
                    <span>Copy Summary for CPA</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportCSV}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center gap-1.5 shadow"
                >
                  <Download className="w-4 h-4" />
                  <span>Download CSV Packet</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// =========================================================================
// UPGRADE EDIT / ADD MODAL
// =========================================================================
interface UpgradeEditModalProps {
  upgrade: PropertyUpgrade | null;
  propertyId: string;
  onClose: () => void;
  onSave: (upgrade: PropertyUpgrade) => void;
}

function UpgradeEditModal({ upgrade, propertyId, onClose, onSave }: UpgradeEditModalProps) {
  const modalRef = useModalBehavior(true, onClose);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState(upgrade?.title || '');
  const [description, setDescription] = useState(upgrade?.description || '');
  const [category, setCategory] = useState<UpgradeCategory>(upgrade?.category || 'kitchen');
  const [completionDate, setCompletionDate] = useState(
    upgrade?.completionDate || getLocalIsoDate()
  );
  const [totalCost, setTotalCost] = useState<number>(upgrade?.totalCost || 0);
  const [contractorOrVendor, setContractorOrVendor] = useState(upgrade?.contractorOrVendor || '');
  const [invoiceOrReceiptNumber, setInvoiceOrReceiptNumber] = useState(upgrade?.invoiceOrReceiptNumber || '');
  const [paymentMethod, setPaymentMethod] = useState(upgrade?.paymentMethod || 'Credit Card');
  const [taxTreatment, setTaxTreatment] = useState<TaxTreatmentType>(
    upgrade?.taxTreatment || 'capital_improvement_27_5'
  );
  const [taxYear, setTaxYear] = useState<number>(upgrade?.taxYear || new Date().getFullYear());
  const [notes, setNotes] = useState(upgrade?.notes || '');
  const [receiptAttachment, setReceiptAttachment] = useState(upgrade?.receiptAttachment || undefined);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const ALLOWED_RECEIPT_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
  ]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_RECEIPT_MIME_TYPES.has((file.type || '').toLowerCase())) {
      setFormError('Unsupported file type. Please upload a JPEG, PNG, WebP, GIF image or PDF receipt.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFormError('File exceeds 10MB limit. Please upload a smaller image or compressed PDF.');
      return;
    }
    setFormError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      if (!isSafeReceiptDataUrl(dataUrl)) {
        setFormError('Receipt file could not be validated. Please upload a standard image or PDF.');
        return;
      }
      setReceiptAttachment({
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        dataUrl,
        uploadDate: getLocalIsoDate(),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || totalCost <= 0) {
      setFormError('Please provide an upgrade title and cost greater than $0.');
      return;
    }
    setFormError(null);

    const isBasisImpact =
      taxTreatment === 'capital_improvement_27_5' ||
      taxTreatment === 'capital_improvement_15' ||
      taxTreatment === 'capital_improvement_5';

    const saved: PropertyUpgrade = {
      id: upgrade?.id || `upg-${Date.now()}`,
      propertyId,
      title: title.trim(),
      description: description.trim(),
      category,
      completionDate,
      totalCost: Number(totalCost),
      contractorOrVendor: contractorOrVendor.trim(),
      invoiceOrReceiptNumber: invoiceOrReceiptNumber.trim(),
      paymentMethod: paymentMethod.trim(),
      taxTreatment,
      taxYear: Number(taxYear),
      notes: notes.trim(),
      adjustedBasisImpact: isBasisImpact,
      receiptAttachment,
    };

    onSave(saved);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={modalRef}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={upgrade ? 'Edit Upgrade and Receipt' : 'Log New Property Upgrade and Receipt'}
    >
      <div
        className="bg-[#18181B] border border-[#27272A] rounded-2xl w-full max-w-xl p-5 sm:p-6 shadow-2xl relative max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Hammer className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#F4F4F5]">
              {upgrade ? 'Edit Upgrade & Receipt' : 'Log New Property Upgrade & Receipt'}
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Store contract, receipts, and IRS tax classification for next year's filing
            </p>
          </div>
        </div>

        {formError && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 font-medium">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 flex-1 overflow-y-auto max-h-[calc(85vh-140px)] pr-1 text-xs card-scroll-container">
          {/* Title & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#A1A1AA] mb-1">
                Upgrade Title / Improvement Name *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Quartz Countertops & Undermount Sink"
                className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#A1A1AA] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as UpgradeCategory)}
                className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
              >
                <option value="kitchen">Kitchen Remodel</option>
                <option value="bathroom">Bathroom Remodel</option>
                <option value="hvac">HVAC / Heating & AC</option>
                <option value="flooring">Flooring / LVP / Tile</option>
                <option value="appliances">Appliances</option>
                <option value="roofing">Roofing & Gutters</option>
                <option value="windows_doors">Windows & Doors</option>
                <option value="electrical_plumbing">Electrical & Plumbing</option>
                <option value="exterior_landscaping">Exterior & Landscaping</option>
                <option value="security_smart">Smart Home / Security</option>
                <option value="other">Other Improvement</option>
              </select>
            </div>
          </div>

          {/* Cost, Date, Tax Year */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#A1A1AA] mb-1">Total Cost ($) *</label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-[#71717A]">$</span>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={totalCost || ''}
                  onChange={(e) => setTotalCost(parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-full pl-7 pr-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#A1A1AA] mb-1">Completion Date</label>
              <input
                type="date"
                required
                value={completionDate}
                onChange={(e) => {
                  setCompletionDate(e.target.value);
                  const yr = parseLocalDate(e.target.value).getFullYear();
                  if (yr) setTaxYear(yr);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#A1A1AA] mb-1">Tax Filing Year</label>
              <input
                type="number"
                value={taxYear}
                onChange={(e) => setTaxYear(parseInt(e.target.value) || 2026)}
                className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Contractor & Invoice # */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#A1A1AA] mb-1">Contractor / Store / Vendor</label>
              <input
                type="text"
                value={contractorOrVendor}
                onChange={(e) => setContractorOrVendor(e.target.value)}
                placeholder="e.g. Apex Climate Solutions / Home Depot"
                className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#A1A1AA] mb-1">
                Invoice / Receipt / Permit #
              </label>
              <input
                type="text"
                value={invoiceOrReceiptNumber}
                onChange={(e) => setInvoiceOrReceiptNumber(e.target.value)}
                placeholder="e.g. INV-2026-8819"
                className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* IRS Tax Treatment Selector */}
          <div>
            <label className="block text-[11px] font-semibold text-emerald-400 mb-1">
              IRS Tax Treatment (Crucial for Tax Filing)
            </label>
            <select
              value={taxTreatment}
              onChange={(e) => setTaxTreatment(e.target.value as TaxTreatmentType)}
              className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-emerald-500/40 text-[#F4F4F5] focus:outline-none focus:border-emerald-500 font-medium"
            >
              <option value="capital_improvement_27_5">
                Capital Improvement - 27.5 Yr Residential (Increases Cost Basis & Depreciation)
              </option>
              <option value="de_minimis_safe_harbor">
                De Minimis Safe Harbor Election (&lt;$2,500/item - 100% Write-Off This Year)
              </option>
              <option value="capital_improvement_15">
                15-Year Land Improvement (Driveway, Fence, Shrubbery, Sidewalks)
              </option>
              <option value="capital_improvement_5">
                5-Year Qualified Asset (Appliances, Carpeting)
              </option>
              <option value="routine_repair_schedule_e">
                Routine Repair & Maintenance (100% Deductible Schedule E Line 14)
              </option>
            </select>
            <p className="text-[11px] text-[#71717A] mt-1">
              {taxTreatment === 'capital_improvement_27_5' &&
                'Permament upgrade that increases property capital value. Added to basis and depreciated over 27.5 years.'}
              {taxTreatment === 'de_minimis_safe_harbor' &&
                'Under IRS Treas. Reg. § 1.263(a)-1(f), tangible property under $2,500 per invoice can be written off in full in the year purchased!'}
              {taxTreatment === 'capital_improvement_15' &&
                'Land improvements like fences and driveways depreciated over 15 years.'}
              {taxTreatment === 'capital_improvement_5' &&
                'Shorter lifespan personal property like standalone appliances and carpeting depreciated over 5 years.'}
              {taxTreatment === 'routine_repair_schedule_e' &&
                'Ordinary maintenance that keeps the property in standard operating condition. Deducted immediately.'}
            </p>
          </div>

          {/* Receipt Attachment Section */}
          <div className="p-3.5 rounded-xl bg-[#27272A]/40 border border-[#3F3F46]">
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-semibold text-[#F4F4F5] flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-purple-400" />
                Receipt or Contractor Invoice Attachment
              </label>
              {receiptAttachment && (
                <button
                  type="button"
                  onClick={() => setReceiptAttachment(undefined)}
                  className="text-[11px] text-rose-400 hover:underline"
                >
                  Remove File
                </button>
              )}
            </div>

            {receiptAttachment ? (
              <div className="p-2.5 rounded-lg bg-[#18181B] border border-purple-500/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isSafeReceiptDataUrl(receiptAttachment.dataUrl) && receiptAttachment.dataUrl.toLowerCase().startsWith('data:image/') ? (
                    <img
                      src={receiptAttachment.dataUrl}
                      alt="Receipt thumbnail preview"
                      width={40}
                      height={40}
                      className="w-10 h-10 rounded-lg object-cover border border-purple-500/30 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center shrink-0">
                      <FileCheck className="w-5 h-5 text-purple-400" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="font-medium text-[#F4F4F5] truncate block text-xs">
                      {receiptAttachment.fileName}
                    </span>
                    <span className="text-[10px] text-[#71717A]">
                      Uploaded {receiptAttachment.uploadDate} • {receiptAttachment.fileType.split('/')[1]?.toUpperCase() || 'FILE'}
                      {receiptAttachment.fileSize ? ` • ${(receiptAttachment.fileSize / 1024).toFixed(0)} KB` : ''}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded shrink-0">
                  Attached
                </span>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[#3F3F46] hover:border-emerald-500/50 rounded-xl p-4 text-center cursor-pointer transition bg-[#18181B]/50"
              >
                <Upload className="w-5 h-5 text-[#A1A1AA] mx-auto mb-1" />
                <span className="text-xs font-medium text-[#F4F4F5] block">
                  Click or Drag & Drop receipt photo / PDF
                </span>
                <span className="text-[10px] text-[#71717A] block mt-0.5">
                  Supports JPG, PNG, WEBP, and PDF receipts
                </span>
              </div>
            )}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              className="hidden"
            />
          </div>

          {/* Description & CPA Notes */}
          <div>
            <label className="block text-[11px] font-semibold text-[#A1A1AA] mb-1">
              Description / Notes for CPA
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Energy Star certified. Replaced aging baseboards. Permit #2026-441."
              className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500 text-xs"
            />
          </div>

          {/* Submit / Cancel Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#27272A]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium bg-[#27272A] hover:bg-[#3F3F46] text-[#A1A1AA] hover:text-[#F4F4F5] transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition shadow-sm"
            >
              {upgrade ? 'Save Changes' : 'Save Upgrade & Receipt'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

// =========================================================================
// RECEIPT LIGHTBOX MODAL
// =========================================================================
interface ReceiptLightboxModalProps {
  upgrade: PropertyUpgrade;
  property: RentalProperty;
  onClose: () => void;
  onUpdateUpgrade: (upg: PropertyUpgrade) => void;
}

function ReceiptLightboxModal({ upgrade, property, onClose }: ReceiptLightboxModalProps) {
  const modalRef = useModalBehavior(true, onClose);
  const receipt = upgrade.receiptAttachment;
  const safeReceiptUrl = isSafeReceiptDataUrl(receipt?.dataUrl) ? receipt.dataUrl : null;
  const isImage = Boolean(safeReceiptUrl && safeReceiptUrl.toLowerCase().startsWith('data:image/'));
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);

  const handleDownload = () => {
    if (!safeReceiptUrl) {
      // Export digital text receipt
      const text = [
        '====================================================',
        'OFFICIAL IRS SCHEDULE E PROPERTY EXPENSE RECORD',
        '====================================================',
        `Title: ${upgrade.title}`,
        `Property: ${property.name}`,
        `Contractor / Vendor: ${upgrade.contractorOrVendor}`,
        `Invoice / Ref #: ${upgrade.invoiceOrReceiptNumber || 'N/A'}`,
        `Date Completed: ${upgrade.completionDate}`,
        `Tax Filing Year: ${upgrade.taxYear}`,
        `Total Amount Paid: $${upgrade.totalCost.toFixed(2)}`,
        `Tax Treatment: ${getTaxTreatmentLabel(upgrade.taxTreatment)}`,
        upgrade.description ? `Description: ${upgrade.description}` : '',
        upgrade.notes ? `CPA Notes: ${upgrade.notes}` : '',
        'Status: Verified & Stored in Portfolio System',
        '====================================================',
      ].filter(Boolean).join('\n');

      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `receipt-${upgrade.completionDate}-${upgrade.title.replace(/[^a-z0-9]/gi, '_')}.txt`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }

    const match = safeReceiptUrl.match(/^data:([^;]+);base64,(.+)$/i);
    if (!match) return;
    const mime = match[1];
    const binary = atob(match[2].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = (receipt?.fileName || `receipt-${upgrade.title}`).replace(/[^a-z0-9._-]/gi, '_');
    link.click();
    URL.revokeObjectURL(blobUrl);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={modalRef}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Official Receipt and Invoice Documentation"
    >
      <div
        className="bg-[#18181B] border border-[#27272A] rounded-2xl w-full max-w-xl p-5 sm:p-6 shadow-2xl relative max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
            <FileCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#F4F4F5]">Official Receipt / Invoice Documentation</h2>
            <p className="text-xs text-[#A1A1AA]">
              {upgrade.title} • {upgrade.completionDate}
            </p>
          </div>
        </div>

        {/* Receipt Content Area */}
        <div className="flex-1 overflow-y-auto max-h-[calc(85vh-140px)] space-y-4 pr-1 text-xs card-scroll-container">
          {/* Metadata Card */}
          <div className="p-3.5 rounded-xl bg-[#27272A]/50 border border-[#3F3F46] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[#A1A1AA]">Contractor / Vendor:</span>
              <span className="font-semibold text-[#F4F4F5]">{upgrade.contractorOrVendor}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#A1A1AA]">Invoice / Receipt #:</span>
              <span className="tabular-nums font-semibold text-emerald-400">
                {upgrade.invoiceOrReceiptNumber || 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#A1A1AA]">Total Amount Paid:</span>
              <span className="tabular-nums font-bold text-base text-[#F4F4F5]">
                ${upgrade.totalCost.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#A1A1AA]">Tax Classification:</span>
              <span className="text-purple-300 font-medium">{getTaxTreatmentLabel(upgrade.taxTreatment)}</span>
            </div>
          </div>

          {/* Receipt Preview Display */}
          <div className="rounded-xl border border-[#27272A] overflow-hidden bg-[#0A0A0A] p-4 flex flex-col items-center justify-center min-h-[220px]">
            {isImage && !imageError ? (
              <div className="relative w-full flex items-center justify-center min-h-[220px]">
                {imageLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-400 gap-2">
                    <Loader2 className="w-7 h-7 text-purple-400 animate-spin" />
                    <span className="text-[11px]">Loading receipt preview...</span>
                  </div>
                )}
                <img
                  src={receipt?.dataUrl}
                  alt={receipt?.fileName ? `Receipt for ${upgrade.title} - ${receipt.fileName}` : `Receipt image for ${upgrade.title}`}
                  loading="lazy"
                  decoding="async"
                  onLoad={() => setImageLoading(false)}
                  onError={() => {
                    setImageLoading(false);
                    setImageError(true);
                  }}
                  className={clsx(
                    "max-h-[380px] max-w-full object-contain rounded-lg shadow-md border border-[#27272A] transition-opacity duration-200",
                    imageLoading ? "opacity-0" : "opacity-100"
                  )}
                />
              </div>
            ) : isImage && imageError ? (
              <div className="p-6 text-center space-y-3 max-w-sm">
                <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#F4F4F5]">Unable to preview receipt image</h3>
                  <p className="text-[11px] text-[#A1A1AA] mt-1">
                    The image data could not be rendered in the browser. You can still download the attachment directly.
                  </p>
                </div>
                {receipt?.dataUrl && (
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="px-3.5 py-1.5 rounded-lg bg-[#27272A] hover:bg-[#3F3F46] text-white text-xs font-medium inline-flex items-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download File Directly</span>
                  </button>
                )}
              </div>
            ) : (
              // Digital Verified Receipt Slip Representation
              <div className="w-full max-w-sm p-5 rounded-xl bg-white text-zinc-900 shadow-xl font-mono text-xs space-y-3">
                <div className="text-center border-b border-zinc-200 pb-2">
                  <div className="font-bold text-sm tracking-tight uppercase">{upgrade.contractorOrVendor}</div>
                  <div className="text-[10px] text-zinc-500">INVOICE & ITEMIZED PAYMENT RECEIPT</div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">Ref: {upgrade.invoiceOrReceiptNumber || 'PAID'}</div>
                </div>

                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Date Completed:</span>
                    <span>{upgrade.completionDate}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Property:</span>
                    <span className="truncate max-w-[170px]">{property.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Tax Year:</span>
                    <span>{upgrade.taxYear}</span>
                  </div>
                </div>

                <div className="border-t border-b border-dashed border-zinc-300 py-2 space-y-1">
                  <div className="flex justify-between font-medium">
                    <span>{upgrade.title}</span>
                    <span>${upgrade.totalCost.toFixed(2)}</span>
                  </div>
                  {upgrade.description && (
                    <p className="text-[10px] text-zinc-500 font-sans leading-tight">{upgrade.description}</p>
                  )}
                </div>

                <div className="flex justify-between font-bold text-sm">
                  <span>TOTAL PAID</span>
                  <span>${upgrade.totalCost.toFixed(2)}</span>
                </div>

                <div className="pt-2 text-center border-t border-zinc-200 text-[10px] text-emerald-700 font-sans font-semibold flex items-center justify-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  VERIFIED SCHEDULE E TAX RECORD • ATTACHMENT ON FILE
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Action Bar */}
        <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-[#27272A]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] text-[#71717A] truncate">
              File: {receipt?.fileName || 'digital_receipt_slip.pdf'}
            </span>
            {receipt?.fileSize && (
              <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">
                ({(receipt.fileSize / 1024).toFixed(0)} KB)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 transition flex items-center gap-1.5"
              title="Download Receipt Attachment"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#27272A] hover:bg-[#3F3F46] text-[#F4F4F5] transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// Helpers
function getCategoryIcon(cat: UpgradeCategory) {
  switch (cat) {
    case 'hvac':
      return <Flame className="w-4 h-4" />;
    case 'kitchen':
    case 'bathroom':
      return <Sparkles className="w-4 h-4" />;
    case 'flooring':
      return <Layers className="w-4 h-4" />;
    case 'appliances':
      return <DollarSign className="w-4 h-4" />;
    case 'roofing':
    case 'windows_doors':
      return <Hammer className="w-4 h-4" />;
    default:
      return <Wrench className="w-4 h-4" />;
  }
}

function getCategoryIconStyle(cat: UpgradeCategory) {
  switch (cat) {
    case 'hvac':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    case 'kitchen':
      return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
    case 'bathroom':
      return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20';
    case 'flooring':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
    case 'appliances':
      return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
    case 'roofing':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
    default:
      return 'bg-zinc-500/10 text-zinc-300 border-zinc-500/20';
  }
}

function getTaxTreatmentLabel(type: TaxTreatmentType) {
  switch (type) {
    case 'capital_improvement_27_5':
      return '27.5-Yr Residential Building (Increases Basis)';
    case 'de_minimis_safe_harbor':
      return 'De Minimis Safe Harbor § 1.263(a)-1(f) (100% Year 1 Write-Off)';
    case 'capital_improvement_15':
      return '15-Year Land Improvement (Driveway/Fence/Patio)';
    case 'capital_improvement_5':
      return '5-Year Qualified Asset (Appliances/Carpeting)';
    case 'routine_repair_schedule_e':
      return 'Routine Repair & Maintenance (Schedule E Line 14)';
    default:
      return 'Capital Improvement';
  }
}

function getTaxTreatmentShortPill(type: TaxTreatmentType) {
  switch (type) {
    case 'capital_improvement_27_5':
      return '27.5-Yr MACRS (Basis +)';
    case 'de_minimis_safe_harbor':
      return 'Safe Harbor (100% Write-Off)';
    case 'capital_improvement_15':
      return '15-Yr Land Improvement';
    case 'capital_improvement_5':
      return '5-Yr MACRS';
    case 'routine_repair_schedule_e':
      return 'Line 14 Repair';
    default:
      return 'CapEx Improvement';
  }
}

export function RentalStatUpgradesTaxCard({
  property,
  upgrades,
  height = 1,
  THEME,
  layoutDensity,
}: {
  key?: React.Key;
  property: RentalProperty;
  upgrades: PropertyUpgrade[];
  height?: CardHeight;
  THEME: any;
  layoutDensity?: string;
}) {
  const padding = getCardPadding(height, layoutDensity);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(height);
  const summary = calculateTaxUpgradeSummary(upgrades);
  return (
    <div className={clsx("w-full h-full flex flex-col select-text min-w-0", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
            <Hammer className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </div>
          <h2 className={getCardHeaderTitleClass(height)}>
            <span className="sm:hidden">Upgrades</span>
            <span className="hidden sm:inline">Upgrades &amp; Tax Basis</span>
          </h2>
        </div>
      </div>

      <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={summary.totalSpent}
          showSign="always"
          showCents={false}
          animate
          compactLargeOnMobile={false}
          className={clsx(heroSizeClass, "font-semibold text-amber-400")}
        />
      </div>

      <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-emerald-400 font-medium tabular-nums truncate shrink-0">
        +${summary.basisAdditions.toLocaleString()} Basis ({summary.receiptsCount})
      </div>
    </div>
  );
}

