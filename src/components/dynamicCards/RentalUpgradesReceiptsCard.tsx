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
import { CardIconBadge, CardMetricStrip } from '../cards/CardPrimitives';
import { PropertyUpgrade, RentalProperty, UpgradeCategory, TaxTreatmentType } from '../../types/rental';
import { calculateTaxUpgradeSummary, isSafeReceiptDataUrl } from '../../lib/rentalStorage';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { getLocalIsoDate, parseLocalDate } from '../../lib/transactionUtils';
import { CurrencyDisplay } from '../CurrencyDisplay';

const MAX_RECEIPT_FILE_BYTES = 2.5 * 1024 * 1024; // ~3.3MB base64, safely under server 5MB JSON & localStorage limits

async function copyTextReliable(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

async function compressImageIfNeeded(file: File): Promise<{ dataUrl: string; size: number; type: string }> {
  const readAsDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(blob);
    });

  const rawDataUrl = await readAsDataUrl(file);
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size <= 1.2 * 1024 * 1024) {
    return { dataUrl: rawDataUrl, size: file.size, type: file.type };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawDataUrl, size: file.size, type: file.type });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        const approxBytes = Math.round((compressed.length * 3) / 4);
        resolve({ dataUrl: compressed, size: approxBytes, type: 'image/jpeg' });
      } catch {
        resolve({ dataUrl: rawDataUrl, size: file.size, type: file.type });
      }
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, size: file.size, type: file.type });
    img.src = rawDataUrl;
  });
}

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
}: RentalUpgradesReceiptsCardProps) {
  const padding = getCardPadding(height, layoutDensity);
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isViewAllOpen, setIsViewAllOpen] = useState(false);
  const [editingUpgrade, setEditingUpgrade] = useState<PropertyUpgrade | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<PropertyUpgrade | null>(null);
  const [isTaxSummaryOpen, setIsTaxSummaryOpen] = useState(false);
  const closeTaxSummary = React.useCallback(() => setIsTaxSummaryOpen(false), []);
  const closeViewAll = React.useCallback(() => setIsViewAllOpen(false), []);
  const taxSummaryModalRef = useModalBehavior(isTaxSummaryOpen, closeTaxSummary);
  const viewAllModalRef = useModalBehavior(isViewAllOpen, closeViewAll);
  const [copiedTaxSummary, setCopiedTaxSummary] = useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

  // Filter upgrades belonging to this property and selected year
  const propertyUpgrades = upgrades.filter((u) => !u.propertyId || u.propertyId === property.id);
  const filteredUpgrades = propertyUpgrades.filter((upg) => {
    const upgYear = upg.taxYear || parseLocalDate(upg.completionDate).getFullYear();
    return (
      selectedYear === 'all' ||
      String(upg.taxYear) === selectedYear ||
      String(upgYear) === selectedYear
    );
  });

  // Summary, CSV, and Tax Packet strictly respect the active year filter
  const summary = calculateTaxUpgradeSummary(filteredUpgrades);
  const currentYear = new Date().getFullYear();
  const activeTaxYearLabel = selectedYear === 'all' ? `${currentYear} (All Years)` : selectedYear;
  const availableYears = Array.from(
    new Set(
      propertyUpgrades
        .map((u) => String(u.taxYear || parseLocalDate(u.completionDate).getFullYear()))
        .filter((y) => /^\d{4}$/.test(y))
    )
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
      'Payment Method',
      'Total Cost',
      'Tax Treatment',
      'Tax Year',
      'Cost Basis Impact',
      'Receipt Attached',
      'Description',
      'Notes for CPA',
    ];

    const rows = filteredUpgrades.map((u) => [
      csvCell(property.address),
      csvCell(u.completionDate),
      csvCell(u.title),
      csvCell(u.category.toUpperCase()),
      csvCell(u.contractorOrVendor || ''),
      csvCell(u.invoiceOrReceiptNumber || ''),
      csvCell(u.paymentMethod || ''),
      u.totalCost.toFixed(2),
      csvCell(getTaxTreatmentLabel(u.taxTreatment)),
      String(u.taxYear),
      csvCell(u.adjustedBasisImpact ? 'Increases Cost Basis' : 'Current Year Write-Off'),
      csvCell(u.receiptAttachment ? `Yes (${u.receiptAttachment.fileName})` : 'No'),
      csvCell(u.description || ''),
      csvCell(u.notes || ''),
    ]);

    const csvText = [headers.map(csvCell).join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const yearSuffix = selectedYear === 'all' ? String(currentYear) : selectedYear;
    link.download = `Schedule_E_Rental_Upgrades_Tax_Filing_${property.name.replace(/[^a-z0-9_-]/gi, '_')}_${yearSuffix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyTaxSummary = async () => {
    const text = `
=== SCHEDULE E & REAL ESTATE TAX FILING SUMMARY ===
Property: ${property.name} (${property.address})
Tax Filing Scope: ${activeTaxYearLabel}

1. TOTAL CAPITAL UPGRADES & REPAIRS: $${summary.totalSpent.toLocaleString()}
2. BASIS-INCREASING CAPITAL IMPROVEMENTS (MACRS): $${summary.basisAdditions.toLocaleString()}
   -> Increases Property Adjusted Cost Basis from $${property.purchasePrice.toLocaleString()} to $${(property.purchasePrice + summary.basisAdditions).toLocaleString()}
3. DE MINIMIS SAFE HARBOR ELECTIONS (Treas. Reg. § 1.263(a)-1(f)): $${summary.deMinimisDeduction.toLocaleString()}
   -> 100% Tax Deduction on current tax return (Line 19 Other Expenses)
4. ROUTINE REPAIRS & MAINTENANCE (Schedule E Line 14): $${summary.routineRepairs.toLocaleString()}
5. TOTAL RECEIPTS DOCUMENTED: ${summary.receiptsCount} of ${summary.upgradesCount} items (${Math.round((summary.receiptsCount / (summary.upgradesCount || 1)) * 100)}%)

ITEMIZED UPGRADE SCHEDULE:
${filteredUpgrades
  .map(
    (u) =>
      `- [${u.completionDate}] ${u.title}: $${u.totalCost.toLocaleString()} | Vendor: ${u.contractorOrVendor || 'N/A'} | Inv #: ${u.invoiceOrReceiptNumber || 'N/A'} | Tax: ${getTaxTreatmentLabel(u.taxTreatment)}`
  )
  .join('\n')}
===================================================
    `.trim();

    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedTaxSummary(true);
      setTimeout(() => setCopiedTaxSummary(false), 3000);
    }
  };

  const isH1 = height === 1;
  const isH2 = height === 2;
  const visibleLimit = isH2 ? 1 : height === 3 ? 2 : 3;
  const visibleUpgrades = filteredUpgrades.slice(0, visibleLimit);
  const hiddenCount = Math.max(0, filteredUpgrades.length - visibleUpgrades.length);

  const renderUpgradeRow = (upgrade: PropertyUpgrade) => {
    const hasReceipt = Boolean(upgrade.receiptAttachment || upgrade.receiptAttachmentId);
    const isCapex = upgrade.adjustedBasisImpact;

    return (
      <div
        key={upgrade.id}
        className="rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] transition group min-w-0 p-1.5 sm:p-2"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          {/* Left: Category icon & Details */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div
              className={clsx(
                'w-7 h-7 rounded-[var(--pf-radius-sm)] flex items-center justify-center shrink-0 border',
                getCategoryIconStyle(upgrade.category)
              )}
            >
              {getCategoryIcon(upgrade.category)}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="font-semibold text-xs sm:text-sm text-[var(--pf-ink)] truncate">{upgrade.title}</h3>
                {isCapex ? (
                  <span className="hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] font-medium shrink-0">
                    +Basis
                  </span>
                ) : (
                  <span className="hidden @card-std:inline text-[9px] px-1.5 py-0.5 rounded-[var(--pf-radius-sm)] bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] font-medium shrink-0">
                    Deductible
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-[var(--pf-ink-muted)] truncate mt-0.5 min-w-0">
                <span className="shrink-0">{upgrade.completionDate}</span>
                {upgrade.contractorOrVendor && (
                  <>
                    <span className="shrink-0">•</span>
                    <span className="text-[var(--pf-ink-sec)] truncate min-w-0">{upgrade.contractorOrVendor}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Cost & Receipt / Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="text-right">
              <span className="tabular-nums font-bold text-xs sm:text-sm text-[var(--pf-ink)] block">
                ${upgrade.totalCost.toLocaleString()}
              </span>
              <span className="text-[9px] text-[var(--pf-ink-muted)] block">{upgrade.taxYear}</span>
            </div>

            {/* Receipt Preview or Attach Button */}
            {hasReceipt ? (
              <button
                type="button"
                aria-label={`View stored receipt for ${upgrade.title || 'upgrade'}`}
                onClick={() => setViewingReceipt(upgrade)}
                className="px-1.5 @card-std:px-2 py-1 rounded-[var(--pf-radius-btn)] text-xs font-medium bg-[var(--pf-accent-bg)] hover:brightness-110 text-[var(--pf-accent-ink)] border border-[var(--pf-border-strong)] transition flex items-center gap-1 cursor-pointer"
                title="View Stored Receipt"
              >
                <Paperclip className="w-3 h-3" />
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
                className="px-1.5 @card-std:px-2 py-1 rounded-[var(--pf-radius-btn)] text-xs font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] border border-[var(--pf-border)] transition flex items-center gap-1 cursor-pointer"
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
                className="p-1 rounded-[var(--pf-radius-sm)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-active-bg)] transition cursor-pointer"
                title="Edit Upgrade"
              >
                <Edit2 className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (confirmingDeleteId === upgrade.id) {
                    const remoteId = upgrade.receiptAttachment?.receiptId || upgrade.receiptAttachmentId;
                    if (remoteId) {
                      fetch(`/api/receipts/${encodeURIComponent(remoteId)}`, { method: 'DELETE' }).catch(() => {});
                    }
                    onDeleteUpgrade(upgrade.id);
                    setConfirmingDeleteId(null);
                  } else {
                    setConfirmingDeleteId(upgrade.id);
                  }
                }}
                className={clsx(
                  'p-1 rounded-[var(--pf-radius-sm)] transition cursor-pointer',
                  confirmingDeleteId === upgrade.id
                    ? 'text-[var(--pf-on-neg,white)] bg-[var(--pf-neg)] hover:brightness-110 px-2 text-[10px] font-semibold'
                    : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] hover:bg-[var(--pf-neg-bg)]'
                )}
                title={confirmingDeleteId === upgrade.id ? 'Click again to confirm deletion' : 'Delete Upgrade'}
                aria-label={confirmingDeleteId === upgrade.id ? `Confirm delete ${upgrade.title}` : `Delete ${upgrade.title}`}
              >
                {confirmingDeleteId === upgrade.id ? 'Confirm' : <Trash2 className="w-3 h-3" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {isH1 ? (
        <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
          <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CardIconBadge height={height}>
                <Hammer className="w-3.5 h-3.5" />
              </CardIconBadge>
              <h2 className={getCardHeaderTitleClass(height)}>CapEx &amp; Upgrades</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingUpgrade(null);
                setIsAddModalOpen(true);
              }}
              aria-label="Add upgrade"
              className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pf-pos)] hover:brightness-105 text-[var(--pf-on-pos)] transition flex items-center gap-1 shadow-sm shrink-0 cursor-pointer"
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
              className={clsx(getKpiHeroSizeClass(height), 'font-semibold leading-none text-[var(--pf-pos-ink)]')}
            />
            <span className="hidden @card-std:inline text-[11px] text-[var(--pf-ink-muted)] tabular-nums shrink-0 whitespace-nowrap">
              {summary.receiptsCount}/{summary.upgradesCount} receipts
            </span>
          </div>
        </div>
      ) : (
        <div className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}>
          {/* Streamlined Header */}
          <div className={clsx('flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0 border-b border-[var(--pf-border)]', isH2 ? 'mb-1.5 pb-1.5' : 'mb-2 pb-2')}>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CardIconBadge height={height}>
                <Hammer className="w-3.5 h-3.5" />
              </CardIconBadge>
              <div className="min-w-0 flex-1">
                <h2 className={getCardHeaderTitleClass(height)}>CapEx &amp; Upgrades</h2>
                {!isH2 && (
                  <p className="text-[11px] text-[var(--pf-ink-muted)] truncate">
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
                className="px-1.5 py-1 @card-std:px-2 rounded-full text-xs font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] border border-[var(--pf-border)] transition flex items-center gap-1 cursor-pointer shrink-0"
                title="View Schedule E Tax Packet"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--pf-ochre-ink)] shrink-0" />
                <span className="hidden @card-wide:inline text-[11px]">Tax Packet</span>
              </button>

              <button
                type="button"
                onClick={handleExportCSV}
                aria-label="Export CSV for Tax Filing"
                className="px-1.5 py-1 @card-std:px-2 rounded-full text-xs font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] border border-[var(--pf-border)] transition flex items-center gap-1 cursor-pointer shrink-0"
                title="Export CSV for Tax Filing"
              >
                <Download className="w-3.5 h-3.5 text-[var(--pf-pos-ink)] shrink-0" />
                <span className="hidden @card-wide:inline text-[11px]">CSV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingUpgrade(null);
                  setIsAddModalOpen(true);
                }}
                className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--pf-pos)] hover:brightness-105 text-[var(--pf-on-pos)] transition flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] hidden @card-narrow:inline">Add</span>
                <span className="hidden @card-wide:inline text-[11px]">Upgrade</span>
              </button>
            </div>
          </div>

          {/* Unified 3-Metric Summary Strip via CardMetricStrip (zero baseline drift) */}
          <div className={clsx('rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/75 border border-[var(--pf-border)] shrink-0', isH2 ? 'py-1 px-1 mb-1.5' : 'py-1.5 px-1.5 mb-2')}>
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
                  valueClassName: 'text-[var(--pf-pos-ink)]',
                },
                {
                  id: 'receipts',
                  label: 'Receipts',
                  value: `${summary.receiptsCount}/${summary.upgradesCount}`,
                  valueClassName: 'text-[var(--pf-accent-ink)]',
                },
              ]}
            />
          </div>

          {/* Year Filter (shown at H3-H4 when multiple years exist) */}
          {availableYears.length > 1 && !isH2 && (
            <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0 text-xs min-w-0">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0">
                <span className="text-[10px] text-[var(--pf-ink-muted)] uppercase font-medium shrink-0">Year:</span>
                <button
                  type="button"
                  onClick={() => setSelectedYear('all')}
                  className={clsx(
                    'px-2 py-0.5 rounded-full text-[11px] font-medium transition shrink-0 cursor-pointer',
                    selectedYear === 'all'
                      ? 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border border-[var(--pf-border-strong)]'
                      : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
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
                      'px-2 py-0.5 rounded-full text-[11px] font-medium transition shrink-0 cursor-pointer',
                      selectedYear === yr
                        ? 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border border-[var(--pf-border-strong)]'
                        : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                    )}
                  >
                    {yr}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-[var(--pf-ink-muted)] shrink-0 tabular-nums">{filteredUpgrades.length} items</span>
            </div>
          )}

          {/* Upgrades & Receipts Feed List */}
          <div className="space-y-1.5 flex-1 min-h-0 overflow-hidden pr-0.5 flex flex-col justify-between">
            <div className="space-y-1.5 min-h-0 overflow-hidden">
              {filteredUpgrades.length === 0 ? (
                <div className="p-3 text-center rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)]">
                  <Hammer className="w-5 h-5 text-[var(--pf-ink-muted)] mx-auto mb-1 opacity-50" />
                  <p className="text-xs font-semibold text-[var(--pf-ink-sec)]">No upgrades recorded</p>
                </div>
              ) : (
                visibleUpgrades.map(renderUpgradeRow)
              )}
            </div>

            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setIsViewAllOpen(true)}
                className="w-full pt-1 border-t border-[var(--pf-border)] text-center text-[11px] font-medium text-[var(--pf-pos-ink)] hover:underline cursor-pointer shrink-0"
              >
                +{hiddenCount} more · View &amp; manage all ({filteredUpgrades.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW ALL UPGRADES & RECEIPTS MODAL */}
      {/* ========================================================================= */}
      {isViewAllOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={viewAllModalRef}
          className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsViewAllOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="All Property Upgrades and Receipts"
        >
          <div
            className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-2xl p-5 sm:p-6 shadow-2xl relative max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsViewAllOpen(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-1.5 rounded-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center justify-between gap-3 mb-4 pr-8">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-semibold text-[var(--pf-ink)] truncate">
                  All CapEx Upgrades &amp; Receipts ({filteredUpgrades.length})
                </h2>
                <p className="text-xs text-[var(--pf-ink-muted)] truncate">
                  {property.name} · ${summary.totalSpent.toLocaleString()} total · {summary.receiptsCount}/{summary.upgradesCount} receipts
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingUpgrade(null);
                  setIsAddModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--pf-pos)] text-[var(--pf-on-pos)] hover:brightness-105 transition flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Upgrade</span>
              </button>
            </div>

            <div className="space-y-2 flex-1 overflow-y-auto pr-1 card-scroll-container">
              {filteredUpgrades.map(renderUpgradeRow)}
            </div>
          </div>
        </div>,
        document.body
      )}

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
          className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsTaxSummaryOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Schedule E Real Estate Tax Filing Packet"
        >
          <div
            className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-2xl p-5 sm:p-6 shadow-2xl relative max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsTaxSummaryOpen(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-1.5 rounded-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4 pr-8">
              <div className="w-10 h-10 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-ochre-ink)] shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[var(--pf-ink)] truncate">
                  Schedule E Real Estate Tax Filing Packet
                </h2>
                <p className="text-xs text-[var(--pf-ink-muted)] truncate">
                  {property.name}{property.address ? ` • ${property.address}` : ''} • {activeTaxYearLabel}
                </p>
              </div>
            </div>

            <div className="space-y-4 flex-1 overflow-y-auto pr-1 text-xs card-scroll-container">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
                  <span className="text-[var(--pf-ink-muted)] block font-medium">Original Purchase Price</span>
                  <span className="text-base font-bold text-[var(--pf-ink)] tabular-nums">
                    ${property.purchasePrice.toLocaleString()}
                  </span>
                </div>
                <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/30">
                  <span className="text-[var(--pf-pos-ink)] block font-medium">Adjusted Depreciable Cost Basis</span>
                  <span className="text-base font-bold text-[var(--pf-pos-ink)] tabular-nums">
                    ${Math.max(0, (Number(property.purchasePrice) || 0) - (Number(property.landValue) || 0) + summary.basisAdditions).toLocaleString()}
                  </span>
                  <span className="text-[10px] text-[var(--pf-ink-muted)] block">
                    (+${summary.basisAdditions.toLocaleString()} Capital Improvements, excl. Land)
                  </span>
                </div>
              </div>

              {/* IRS Schedule E Classification Box */}
              <div className="p-3.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/60 border border-[var(--pf-border)] space-y-2">
                <h3 className="font-semibold text-sm text-[var(--pf-ink)]">IRS Tax Treatment Breakdown</h3>
                <div className="space-y-1.5">
                  <div className="flex justify-between gap-2 py-1 border-b border-[var(--pf-border)]">
                    <span className="text-[var(--pf-ink-muted)]">Form 4562 (MACRS Capital Improvements Basis):</span>
                    <span className="font-semibold text-[var(--pf-pos-ink)] tabular-nums shrink-0">
                      +${summary.basisAdditions.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 py-1 border-b border-[var(--pf-border)]">
                    <span className="text-[var(--pf-ink-muted)]">
                      Schedule E Line 19 (De Minimis Safe Harbor Write-Off):
                    </span>
                    <span className="font-semibold text-[var(--pf-accent-ink)] tabular-nums shrink-0">
                      -${summary.deMinimisDeduction.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 py-1 border-b border-[var(--pf-border)]">
                    <span className="text-[var(--pf-ink-muted)]">
                      Schedule E Line 14 (Routine Repairs &amp; Maintenance):
                    </span>
                    <span className="font-semibold text-[var(--pf-ochre-ink)] tabular-nums shrink-0">
                      -${summary.routineRepairs.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 py-1">
                    <span className="text-[var(--pf-ink-muted)]">Total Receipts Documented for IRS Audit Defense:</span>
                    <span className="font-semibold text-[var(--pf-ink)] tabular-nums shrink-0">
                      {summary.receiptsCount} of {summary.upgradesCount} items
                    </span>
                  </div>
                </div>
              </div>

              {/* Itemized Table */}
              <div>
                <h3 className="font-semibold text-xs text-[var(--pf-ink-muted)] uppercase tracking-wider mb-2">
                  Itemized Upgrade Schedule ({filteredUpgrades.length})
                </h3>
                <div className="border border-[var(--pf-border)] rounded-[var(--pf-radius-btn)] overflow-hidden divide-y divide-[var(--pf-border)]">
                  {filteredUpgrades.map((u) => (
                    <div key={u.id} className="p-2.5 flex items-center justify-between gap-2 bg-[var(--pf-surface)]">
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--pf-ink)] truncate">{u.title}</div>
                        <div className="text-[11px] text-[var(--pf-ink-muted)] truncate">
                          {u.completionDate} • {u.contractorOrVendor || 'N/A'} • Inv #{u.invoiceOrReceiptNumber || 'N/A'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="tabular-nums font-bold text-[var(--pf-ink)]">${u.totalCost.toLocaleString()}</div>
                        <div className="text-[10px] text-[var(--pf-pos-ink)]">
                          {getTaxTreatmentShortPill(u.taxTreatment)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-[var(--pf-border)]">
              <button
                type="button"
                onClick={handleCopyTaxSummary}
                className="px-3 py-2 rounded-[var(--pf-radius-btn)] text-xs font-semibold bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border)] transition flex items-center gap-1.5 cursor-pointer"
              >
                {copiedTaxSummary ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[var(--pf-pos-ink)]" />
                    <span>Copied to Clipboard!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[var(--pf-ink-muted)]" />
                    <span>Copy Summary for CPA</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="px-3.5 py-2 rounded-[var(--pf-radius-btn)] text-xs font-semibold bg-[var(--pf-pos)] hover:brightness-105 text-[var(--pf-on-pos)] transition flex items-center gap-1.5 shadow cursor-pointer"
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
    </>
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
  const [isDragging, setIsDragging] = useState(false);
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
  const [receiptAttachmentId, setReceiptAttachmentId] = useState<string | undefined>(
    upgrade?.receiptAttachmentId || upgrade?.receiptAttachment?.receiptId
  );
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const ALLOWED_RECEIPT_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
  ]);

  const processReceiptFile = async (file: File) => {
    const mime = (file.type || '').toLowerCase();
    if (!ALLOWED_RECEIPT_MIME_TYPES.has(mime)) {
      setFormError('Unsupported file type. Please upload a JPEG, PNG, WebP, GIF image or PDF receipt.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFormError('File exceeds 10 MB limit. Please upload a smaller image or compressed PDF.');
      return;
    }
    setFormError(null);
    setIsUploadingReceipt(true);

    try {
      const processed = await compressImageIfNeeded(file);
      if (!isSafeReceiptDataUrl(processed.dataUrl)) {
        setFormError('Receipt file could not be validated. Please upload a standard image or PDF.');
        return;
      }

      const dataBase64 = processed.dataUrl.includes(',')
        ? processed.dataUrl.split(',')[1]
        : processed.dataUrl;

      // Upload encrypted binary receipt to server so localStorage / app_settings stay lightweight
      const res = await fetch('/api/receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          dataBase64,
          mimeType: processed.type || file.type,
          propertyId,
          upgradeId: upgrade?.id,
        }),
      });

      if (res.ok) {
        const meta = await res.json();
        const uploadedId = typeof meta?.id === 'string' ? meta.id : undefined;
        if (uploadedId) {
          // Delete previously attached remote receipt if replacing it
          const prevRemoteId = receiptAttachment?.receiptId || receiptAttachmentId;
          if (prevRemoteId && prevRemoteId !== uploadedId) {
            fetch(`/api/receipts/${encodeURIComponent(prevRemoteId)}`, { method: 'DELETE' }).catch(() => {});
          }
          setReceiptAttachmentId(uploadedId);
          setReceiptAttachment({
            receiptId: uploadedId,
            fileName: meta.filename || file.name,
            fileType: meta.mimeType || processed.type || file.type,
            fileSize: meta.sizeBytes ?? processed.size,
            uploadDate: getLocalIsoDate(),
          });
          return;
        }
      }

      // Graceful offline / unencrypted fallback for small files only
      if (processed.size <= MAX_RECEIPT_FILE_BYTES) {
        setReceiptAttachmentId(undefined);
        setReceiptAttachment({
          fileName: file.name,
          fileType: processed.type || file.type,
          fileSize: processed.size,
          dataUrl: processed.dataUrl,
          uploadDate: getLocalIsoDate(),
        });
      } else {
        let serverMsg = 'Encrypted receipt upload failed and file is too large for local fallback.';
        try {
          const errJson = await res.json();
          if (errJson?.error) serverMsg = String(errJson.error);
        } catch {}
        setFormError(serverMsg);
      }
    } catch {
      setFormError('Failed to upload receipt file. Please try again.');
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  const handleRemoveReceipt = () => {
    const remoteId = receiptAttachment?.receiptId || receiptAttachmentId;
    if (remoteId) {
      fetch(`/api/receipts/${encodeURIComponent(remoteId)}`, { method: 'DELETE' }).catch(() => {});
    }
    setReceiptAttachment(undefined);
    setReceiptAttachmentId(undefined);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processReceiptFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processReceiptFile(file);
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
      receiptAttachmentId,
      receiptAttachment,
    };

    onSave(saved);
  };

  if (typeof document === 'undefined') return null;

  const inputClass =
    'w-full px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-pos)]';

  return createPortal(
    <div
      ref={modalRef}
      className="fixed inset-0 z-[95] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={upgrade ? 'Edit Upgrade and Receipt' : 'Log New Property Upgrade and Receipt'}
    >
      <div
        className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-xl p-5 sm:p-6 shadow-2xl relative max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-1.5 rounded-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4 pr-8">
          <div className="w-10 h-10 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-pos-ink)] shrink-0">
            <Hammer className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--pf-ink)] truncate">
              {upgrade ? 'Edit Upgrade & Receipt' : 'Log New Property Upgrade & Receipt'}
            </h2>
            <p className="text-xs text-[var(--pf-ink-muted)]">
              Store contract, receipts, and IRS tax classification for Schedule E filing
            </p>
          </div>
        </div>

        {formError && (
          <div className="mb-3 px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/30 text-xs text-[var(--pf-neg-ink)] font-medium">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 flex-1 overflow-y-auto max-h-[calc(85vh-140px)] pr-1 text-xs card-scroll-container">
          {/* Title & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">
                Upgrade Title / Improvement Name *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Quartz Countertops & Undermount Sink"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as UpgradeCategory)}
                className={inputClass}
              >
                <option value="kitchen">Kitchen Remodel</option>
                <option value="bathroom">Bathroom Remodel</option>
                <option value="hvac">HVAC / Heating &amp; AC</option>
                <option value="flooring">Flooring / LVP / Tile</option>
                <option value="appliances">Appliances</option>
                <option value="roofing">Roofing &amp; Gutters</option>
                <option value="windows_doors">Windows &amp; Doors</option>
                <option value="electrical_plumbing">Electrical &amp; Plumbing</option>
                <option value="exterior_landscaping">Exterior &amp; Landscaping</option>
                <option value="security_smart">Smart Home / Security</option>
                <option value="other">Other Improvement</option>
              </select>
            </div>
          </div>

          {/* Cost, Date, Tax Year */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">Total Cost ($) *</label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-[var(--pf-ink-muted)]">$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={totalCost || ''}
                  onChange={(e) => setTotalCost(parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className={clsx(inputClass, 'pl-7 font-mono')}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">Completion Date</label>
              <input
                type="date"
                required
                value={completionDate}
                onChange={(e) => {
                  setCompletionDate(e.target.value);
                  const yr = parseLocalDate(e.target.value).getFullYear();
                  if (yr) setTaxYear(yr);
                }}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">Tax Filing Year</label>
              <input
                type="number"
                value={taxYear}
                onChange={(e) => setTaxYear(parseInt(e.target.value, 10) || new Date().getFullYear())}
                className={clsx(inputClass, 'font-mono')}
              />
            </div>
          </div>

          {/* Contractor, Invoice # & Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">Contractor / Vendor</label>
              <input
                type="text"
                value={contractorOrVendor}
                onChange={(e) => setContractorOrVendor(e.target.value)}
                placeholder="e.g. Apex Climate / Home Depot"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">
                Invoice / Receipt #
              </label>
              <input
                type="text"
                value={invoiceOrReceiptNumber}
                onChange={(e) => setInvoiceOrReceiptNumber(e.target.value)}
                placeholder="e.g. INV-2026-8819"
                className={clsx(inputClass, 'font-mono')}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">Payment Method</label>
              <input
                type="text"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                placeholder="e.g. Credit Card, ACH, Check"
                className={inputClass}
              />
            </div>
          </div>

          {/* IRS Tax Treatment Selector */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--pf-pos-ink)] mb-1">
              IRS Tax Treatment (Crucial for Tax Filing)
            </label>
            <select
              value={taxTreatment}
              onChange={(e) => setTaxTreatment(e.target.value as TaxTreatmentType)}
              className={clsx(inputClass, 'border-[var(--pf-pos)]/40 font-medium')}
            >
              <option value="capital_improvement_27_5">
                Capital Improvement - 27.5 Yr Residential (Increases Cost Basis &amp; Depreciation)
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
                Routine Repair &amp; Maintenance (100% Deductible Schedule E Line 14)
              </option>
            </select>
            <p className="text-[11px] text-[var(--pf-ink-muted)] mt-1">
              {taxTreatment === 'capital_improvement_27_5' &&
                'Permanent upgrade that increases property capital value. Added to basis and depreciated over 27.5 years.'}
              {taxTreatment === 'de_minimis_safe_harbor' &&
                'Under IRS Treas. Reg. § 1.263(a)-1(f), tangible property under $2,500 per invoice can be written off in full in the year purchased.'}
              {taxTreatment === 'capital_improvement_15' &&
                'Land improvements like fences and driveways depreciated over 15 years.'}
              {taxTreatment === 'capital_improvement_5' &&
                'Shorter lifespan personal property like standalone appliances and carpeting depreciated over 5 years.'}
              {taxTreatment === 'routine_repair_schedule_e' &&
                'Ordinary maintenance that keeps the property in standard operating condition. Deducted immediately.'}
            </p>
          </div>

          {/* Receipt Attachment Section */}
          <div className="p-3.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)]">
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-semibold text-[var(--pf-ink)] flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />
                Receipt or Contractor Invoice Attachment
              </label>
              {receiptAttachment && (
                <button
                  type="button"
                  onClick={handleRemoveReceipt}
                  className="text-[11px] text-[var(--pf-neg-ink)] hover:underline cursor-pointer"
                >
                  Remove File
                </button>
              )}
            </div>

            {receiptAttachment ? (
              <div className="p-2.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {(() => {
                    const thumbSrc = receiptAttachment.receiptId
                      ? `/api/receipts/${encodeURIComponent(receiptAttachment.receiptId)}`
                      : isSafeReceiptDataUrl(receiptAttachment.dataUrl)
                        ? receiptAttachment.dataUrl
                        : null;
                    const thumbIsImage =
                      Boolean(thumbSrc) &&
                      (String(receiptAttachment.fileType || '').toLowerCase().startsWith('image/') ||
                        String(thumbSrc).toLowerCase().startsWith('data:image/'));
                    return thumbIsImage && thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt="Receipt thumbnail preview"
                        width={40}
                        height={40}
                        className="w-10 h-10 rounded-[var(--pf-radius-sm)] object-cover border border-[var(--pf-border)] shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-[var(--pf-radius-sm)] bg-[var(--pf-accent-bg)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
                        <FileCheck className="w-5 h-5 text-[var(--pf-accent-ink)]" />
                      </div>
                    );
                  })()}
                  <div className="min-w-0">
                    <span className="font-medium text-[var(--pf-ink)] truncate block text-xs">
                      {receiptAttachment.fileName}
                    </span>
                    <span className="text-[10px] text-[var(--pf-ink-muted)]">
                      {receiptAttachment.receiptId ? 'Encrypted Vault · ' : ''}Uploaded {receiptAttachment.uploadDate} • {receiptAttachment.fileType.split('/')[1]?.toUpperCase() || 'FILE'}
                      {receiptAttachment.fileSize ? ` • ${(receiptAttachment.fileSize / 1024).toFixed(0)} KB` : ''}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-semibold text-[var(--pf-pos-ink)] bg-[var(--pf-pos-bg)] px-2 py-0.5 rounded-full shrink-0">
                  {receiptAttachment.receiptId ? 'Encrypted' : 'Attached'}
                </span>
              </div>
            ) : (
              <div
                onClick={() => !isUploadingReceipt && fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                }}
                onDrop={handleDrop}
                className={clsx(
                  'border-2 border-dashed rounded-[var(--pf-radius-btn)] p-4 text-center cursor-pointer transition bg-[var(--pf-surface)]',
                  isDragging
                    ? 'border-[var(--pf-pos)] bg-[var(--pf-pos-bg)]/30'
                    : 'border-[var(--pf-border-strong)] hover:border-[var(--pf-pos)]/60'
                )}
              >
                {isUploadingReceipt ? (
                  <Loader2 className="w-5 h-5 text-[var(--pf-pos-ink)] mx-auto mb-1 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5 text-[var(--pf-ink-muted)] mx-auto mb-1" />
                )}
                <span className="text-xs font-medium text-[var(--pf-ink)] block">
                  {isUploadingReceipt ? 'Encrypting & uploading receipt…' : 'Click or Drag & Drop receipt photo / PDF'}
                </span>
                <span className="text-[10px] text-[var(--pf-ink-muted)] block mt-0.5">
                  AES-256-GCM encrypted on server · JPG, PNG, WEBP &amp; PDF up to 10 MB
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

          {/* Work Description & CPA Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">
                Work Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Installed new 3-ton heat pump & thermostat in Unit B."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--pf-ink-sec)] mb-1">
                Notes for CPA
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Energy Star certified. Permit #2026-441."
                className={inputClass}
              />
            </div>
          </div>

          {/* Submit / Cancel Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--pf-border)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-[var(--pf-radius-btn)] text-xs font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] border border-[var(--pf-border)] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-[var(--pf-radius-btn)] text-xs font-semibold bg-[var(--pf-pos)] hover:brightness-105 text-[var(--pf-on-pos)] transition shadow-sm cursor-pointer"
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
  const remoteId = receipt?.receiptId || upgrade.receiptAttachmentId;
  const remoteUrl = remoteId ? `/api/receipts/${encodeURIComponent(remoteId)}` : null;
  const safeDataUrl = isSafeReceiptDataUrl(receipt?.dataUrl) ? receipt.dataUrl : null;
  const previewUrl = remoteUrl || safeDataUrl;
  const declaredMime = String(receipt?.fileType || '').toLowerCase();
  const isImage = Boolean(
    previewUrl &&
      (declaredMime.startsWith('image/') ||
        (safeDataUrl && safeDataUrl.toLowerCase().startsWith('data:image/')))
  );
  const isPdf = Boolean(
    previewUrl &&
      (declaredMime === 'application/pdf' ||
        (safeDataUrl && safeDataUrl.toLowerCase().startsWith('data:application/pdf')))
  );
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);

  const handleDownload = () => {
    if (remoteUrl) {
      const link = document.createElement('a');
      link.href = remoteUrl;
      link.download = (receipt?.fileName || `receipt-${upgrade.title}`).replace(/[^a-z0-9._-]/gi, '_');
      link.rel = 'noopener noreferrer';
      link.click();
      return;
    }

    if (!safeDataUrl) {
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

    const match = safeDataUrl.match(/^data:([^;]+);base64,(.+)$/i);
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
      className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Official Receipt and Invoice Documentation"
    >
      <div
        className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-xl p-5 sm:p-6 shadow-2xl relative max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-1.5 rounded-full text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4 pr-8">
          <div className="w-10 h-10 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-accent-ink)] shrink-0">
            <FileCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--pf-ink)] truncate">
              Official Receipt / Invoice Documentation
            </h2>
            <p className="text-xs text-[var(--pf-ink-muted)] truncate">
              {upgrade.title} • {upgrade.completionDate}
              {remoteUrl ? ' • AES-256 Encrypted' : ''}
            </p>
          </div>
        </div>

        {/* Receipt Content Area */}
        <div className="flex-1 overflow-y-auto max-h-[calc(85vh-140px)] space-y-4 pr-1 text-xs card-scroll-container">
          {/* Metadata Card */}
          <div className="p-3.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--pf-ink-muted)]">Contractor / Vendor:</span>
              <span className="font-semibold text-[var(--pf-ink)]">{upgrade.contractorOrVendor || 'N/A'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--pf-ink-muted)]">Invoice / Receipt #:</span>
              <span className="tabular-nums font-semibold text-[var(--pf-pos-ink)]">
                {upgrade.invoiceOrReceiptNumber || 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--pf-ink-muted)]">Total Amount Paid:</span>
              <span className="tabular-nums font-bold text-base text-[var(--pf-ink)]">
                ${upgrade.totalCost.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--pf-ink-muted)]">Tax Classification:</span>
              <span className="text-[var(--pf-accent-ink)] font-medium text-right">{getTaxTreatmentLabel(upgrade.taxTreatment)}</span>
            </div>
          </div>

          {/* Receipt Preview Display */}
          <div className="rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] overflow-hidden bg-[var(--pf-canvas)] p-4 flex flex-col items-center justify-center min-h-[220px]">
            {isImage && previewUrl && !imageError ? (
              <div className="relative w-full flex items-center justify-center min-h-[220px]">
                {imageLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-[var(--pf-ink-muted)] gap-2">
                    <Loader2 className="w-7 h-7 text-[var(--pf-accent-ink)] animate-spin" />
                    <span className="text-[11px]">Loading receipt preview...</span>
                  </div>
                )}
                <img
                  src={previewUrl}
                  alt={receipt?.fileName ? `Receipt for ${upgrade.title} - ${receipt.fileName}` : `Receipt image for ${upgrade.title}`}
                  loading="lazy"
                  decoding="async"
                  onLoad={() => setImageLoading(false)}
                  onError={() => {
                    setImageLoading(false);
                    setImageError(true);
                  }}
                  className={clsx(
                    'max-h-[380px] max-w-full object-contain rounded-[var(--pf-radius-btn)] shadow-md border border-[var(--pf-border)] transition-opacity duration-200',
                    imageLoading ? 'opacity-0' : 'opacity-100'
                  )}
                />
              </div>
            ) : isPdf && previewUrl ? (
              <div className="w-full space-y-3 text-center">
                <object
                  data={previewUrl}
                  type="application/pdf"
                  className="w-full h-[320px] rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-white"
                  aria-label={receipt?.fileName || 'PDF Receipt'}
                >
                  <div className="p-6 text-center space-y-2">
                    <FileText className="w-8 h-8 text-[var(--pf-accent-ink)] mx-auto" />
                    <p className="text-xs font-semibold text-[var(--pf-ink)]">
                      PDF Attachment: {receipt?.fileName || 'receipt.pdf'}
                    </p>
                    <p className="text-[11px] text-[var(--pf-ink-muted)]">
                      Inline PDF preview is unavailable in this browser. Download to open.
                    </p>
                  </div>
                </object>
              </div>
            ) : isImage && imageError ? (
              <div className="p-6 text-center space-y-3 max-w-sm">
                <div className="w-12 h-12 rounded-full bg-[var(--pf-ochre-bg)] border border-[var(--pf-border)] text-[var(--pf-ochre-ink)] flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--pf-ink)]">Unable to preview receipt image</h3>
                  <p className="text-[11px] text-[var(--pf-ink-muted)] mt-1">
                    The image data could not be rendered in the browser. You can still download the attachment directly.
                  </p>
                </div>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="px-3.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border)] text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download File Directly</span>
                  </button>
                )}
              </div>
            ) : (
              // Digital Verified Receipt Slip Representation
              <div className="w-full max-w-sm p-5 rounded-[var(--pf-radius-btn)] bg-white text-zinc-900 shadow-xl font-mono text-xs space-y-3 border border-zinc-200">
                <div className="text-center border-b border-zinc-200 pb-2">
                  <div className="font-bold text-sm tracking-tight uppercase">{upgrade.contractorOrVendor || 'Vendor'}</div>
                  <div className="text-[10px] text-zinc-500">INVOICE &amp; ITEMIZED PAYMENT RECEIPT</div>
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
        <div className="flex items-center justify-between gap-3 mt-4 pt-3 border-t border-[var(--pf-border)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] text-[var(--pf-ink-muted)] truncate">
              File: {receipt?.fileName || 'digital_receipt_slip.txt'}
            </span>
            {receipt?.fileSize && (
              <span className="text-[10px] text-[var(--pf-ink-muted)] tabular-nums shrink-0">
                ({(receipt.fileSize / 1024).toFixed(0)} KB)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 rounded-[var(--pf-radius-btn)] text-xs font-semibold bg-[var(--pf-accent-bg)] hover:brightness-110 text-[var(--pf-accent-ink)] border border-[var(--pf-border-strong)] transition flex items-center gap-1.5 cursor-pointer"
              title="Download Receipt Attachment"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-[var(--pf-radius-btn)] text-xs font-semibold bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border)] transition cursor-pointer"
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

