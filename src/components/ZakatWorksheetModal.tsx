import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
  X,
  Plus,
  Trash2,
  RefreshCw,
  Lock,
  Unlock,
  Check,
  Copy,
  Download,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Calendar,
  Coins,
  Wallet,
  Briefcase,
  HeartHandshake,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useModalBehavior } from '../hooks/useModalBehavior';
import {
  ZAKAT_EXTRA_FLOAT_OPTIONS,
  DEFAULT_ZAKAT_TAX_RATES,
  createHistoricalZakatYear,
  createId,
  createNewZakatYear,
  getActiveYearRecord,
  getTodayIsoDate,
  hasZakatYear,
  type GoldKarat,
  type SilverFineness,
  type ZakatAccountRule,
  type ZakatExtraFloat,
  type ZakatStore,
  type ZakatYearRecord,
} from '../lib/zakatStorage';
import {
  HIJRI_MONTHS,
  TROY_OUNCE_GRAMS,
  ZAKAT_ACCOUNT_RULE_OPTIONS,
  createLockedSnapshot,
  formatHijriDate,
  getZakatRuleMeta,
  resolveLunarDayForGregorianYear,
  suggestNextHijriZakatDate,
  type ZakatCalculationResult,
  type ZakatSpotPrices,
} from '../lib/zakatEngine';
import { SegmentedPillControl } from './SegmentedPillControl';

export type ZakatWorksheetTab = 'accounts' | 'payowed' | 'metals' | 'distributions' | 'settings';

interface ZakatWorksheetModalProps {
  isOpen: boolean;
  initialTab?: ZakatWorksheetTab;
  onClose: () => void;
  store: ZakatStore;
  onSaveStore: (next: ZakatStore) => void;
  calc: ZakatCalculationResult;
  spotPrices: ZakatSpotPrices & { isLoading: boolean; refresh: () => void; fxStale?: boolean };
  hiddenAccountsCount?: number;
}

const CURRENCY_OPTIONS = ['USD', 'GBP', 'EUR', 'CAD', 'TRY', 'CNY', 'SAR', 'AED', 'PKR', 'INR', 'JPY', 'CHF', 'AUD'];
const GOLD_KARATS: GoldKarat[] = [24, 22, 21, 18, 14];
const PAY_CADENCE_PRESETS = [
  { label: 'Weekly (5d)', days: 5 },
  { label: 'Bi-weekly (10d)', days: 10 },
  { label: 'Semi-mo (10.83d)', days: 10.8333 },
  { label: 'Monthly (21.67d)', days: 21.6667 },
];

function fmtUsd(v: number, decimals = 2): string {
  const safe = Number.isFinite(v) ? v : 0;
  const threshold = 0.5 / Math.pow(10, decimals);
  const clean = Math.abs(safe) < threshold ? 0 : safe;
  const abs = Math.abs(clean);
  const str = abs.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return clean < 0 ? `-$${str}` : `$${str}`;
}

/** Shows 2 decimal places when fractional cents exist, else 0 decimals */
function fmtUsdSmart(v: number): string {
  const safe = Number.isFinite(v) ? v : 0;
  const clean = Math.abs(safe) < 0.005 ? 0 : safe;
  const hasCents = Math.abs(clean - Math.round(clean)) >= 0.005;
  return fmtUsd(clean, hasCents ? 2 : 0);
}

/** Formats a signed deduction (positive = subtracted, negative = credited/owed back) without double negatives */
function fmtSignedDeduction(v: number, decimals = 2): string {
  const safe = Number.isFinite(v) ? v : 0;
  const threshold = 0.5 / Math.pow(10, decimals);
  if (Math.abs(safe) < threshold) return fmtUsd(0, decimals);
  return safe > 0 ? `-${fmtUsd(safe, decimals)}` : `+${fmtUsd(Math.abs(safe), decimals)}`;
}

/**
 * Draft-buffered numeric input so users can smoothly type `-`, `0.`, `.5`, or decimals
 * like `0.25` and `9.3` without controlled value snapping or dropping negative signs.
 */
interface DraftNumberInputProps {
  value: number | null;
  onCommit: (next: number | null) => void;
  nullable?: boolean;
  allowNegative?: boolean;
  positiveOnly?: boolean;
  showZero?: boolean;
  min?: number;
  max?: number;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

const DraftNumberInput: React.FC<DraftNumberInputProps> = ({
  value,
  onCommit,
  nullable = false,
  allowNegative = false,
  positiveOnly = false,
  showZero = false,
  min,
  max,
  disabled = false,
  placeholder,
  ariaLabel,
  className,
}) => {
  const formatProp = (v: number | null): string => {
    if (v === null || !Number.isFinite(v)) return '';
    if (!nullable && !showZero && v === 0) return '';
    return String(v);
  };

  const [draft, setDraft] = useState<string>(() => formatProp(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(formatProp(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, nullable, showZero]);

  const clampNum = (n: number): number => {
    let out = n;
    if (min !== undefined && out < min) out = min;
    if (max !== undefined && out > max) out = max;
    if (!allowNegative && out < 0) out = 0;
    return out;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const trimmed = raw.trim();
    const pattern = allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;
    if (trimmed !== '' && !pattern.test(trimmed)) return;

    setDraft(raw);

    if (trimmed === '') {
      onCommit(nullable ? null : 0);
      return;
    }

    // Intermediate typing states: `-`, `.`, `-.`
    if (trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;

    if (positiveOnly) {
      // Let the user finish typing `0.` / `0.85` without immediately resetting to null
      if (parsed > 0) {
        onCommit(clampNum(parsed));
      }
      return;
    }

    onCommit(clampNum(parsed));
  };

  const handleBlur = () => {
    focusedRef.current = false;
    const trimmed = draft.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      const next = nullable ? null : 0;
      onCommit(next);
      setDraft(formatProp(next));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || (positiveOnly && parsed <= 0)) {
      const next = nullable ? null : 0;
      onCommit(next);
      setDraft(formatProp(next));
      return;
    }
    const finalNum = clampNum(parsed);
    onCommit(finalNum);
    setDraft(formatProp(finalNum));
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
};

export const ZakatWorksheetModal: React.FC<ZakatWorksheetModalProps> = ({
  isOpen,
  initialTab = 'accounts',
  onClose,
  store,
  onSaveStore,
  calc,
  spotPrices,
  hiddenAccountsCount = 0,
}) => {
  const [activeTab, setActiveTab] = useState<ZakatWorksheetTab>(initialTab);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmingDeleteYearId, setConfirmingDeleteYearId] = useState<string | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);
  const [newYearOpen, setNewYearOpen] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState('');
  const [newYearDate, setNewYearDate] = useState('');
  const [newYearError, setNewYearError] = useState<string | null>(null);
  const [pastYearOpen, setPastYearOpen] = useState(false);
  const [pastYearLabel, setPastYearLabel] = useState('');
  const [pastYearDate, setPastYearDate] = useState('');
  const [pastYearNetWealth, setPastYearNetWealth] = useState('');
  const [pastYearPaid, setPastYearPaid] = useState('');
  const [pastYearNote, setPastYearNote] = useState('');
  const [pastYearConflictId, setPastYearConflictId] = useState<string | null>(null);
  const [expandedHoldings, setExpandedHoldings] = useState<Record<string, boolean>>({});
  const [capGainModeByAcc, setCapGainModeByAcc] = useState<Record<string, 'cost_basis' | 'gain'>>({});

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setConfirmingDeleteYearId(null);
    }
  }, [isOpen, initialTab]);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Reset per-account Cap Gain mode tab selection whenever active year switches
  React.useEffect(() => {
    setCapGainModeByAcc({});
  }, [store.activeYearId]);

  const modalRef = useModalBehavior(isOpen, onClose);
  if (!isOpen || typeof document === 'undefined') return null;

  const year = getActiveYearRecord(store);
  const isLocked = calc.isLocked;
  const effectiveNisabStandard =
    isLocked && year.lockedSnapshot?.nisabStandard ? year.lockedSnapshot.nisabStandard : store.nisabStandard;
  const effectiveNisabWeightStandard =
    isLocked && year.lockedSnapshot?.nisabWeightStandard
      ? year.lockedSnapshot.nisabWeightStandard
      : store.nisabWeightStandard;

  const updateYear = (updater: (yr: ZakatYearRecord) => ZakatYearRecord) => {
    const updatedYear = updater(year);
    onSaveStore({
      ...store,
      years: {
        ...store.years,
        [updatedYear.yearId]: updatedYear,
      },
    });
  };

  const setAccountRule = (accountId: string, rule: ZakatAccountRule) => {
    if (isLocked) return;
    const reviewed = Array.from(new Set([...store.reviewedAccountIds, accountId]));
    onSaveStore({
      ...store,
      accountRuleOverrides: {
        ...store.accountRuleOverrides,
        [accountId]: rule,
      },
      reviewedAccountIds: reviewed,
    });
  };

  const markAllReviewed = () => {
    const allIds = calc.accountLines.filter((a) => !a.isManual).map((a) => a.id);
    onSaveStore({
      ...store,
      reviewedAccountIds: Array.from(new Set([...store.reviewedAccountIds, ...allIds])),
    });
  };

  const handleToggleLock = () => {
    if (isLocked) {
      updateYear((yr) => ({ ...yr, status: 'live', lockedSnapshot: null }));
    } else {
      const snapshot = createLockedSnapshot(calc, spotPrices, {
        nisabStandard: store.nisabStandard,
        nisabWeightStandard: store.nisabWeightStandard,
      });
      updateYear((yr) => ({ ...yr, status: 'locked', lockedSnapshot: snapshot }));
    }
  };

  const handleOpenNewYear = () => {
    const suggestedDate = suggestNextHijriZakatDate(year.zakatDate, store.lunarZakatDay);
    const suggestedYear = suggestedDate.slice(0, 4);
    const uniqueLabel = store.years[suggestedYear] ? `${suggestedYear} (${suggestedDate.slice(5)})` : suggestedYear;
    setNewYearLabel(uniqueLabel);
    setNewYearDate(suggestedDate);
    setNewYearError(null);
    setPastYearOpen(false);
    setPastYearConflictId(null);
    setNewYearOpen(true);
  };

  const handleOpenPastYear = () => {
    const existingNums = Object.values(store.years)
      .map((yr) => Number((yr.zakatDate || yr.yearId).slice(0, 4)))
      .filter((n) => Number.isFinite(n) && n >= 1900);
    const prevYr = (existingNums.length > 0 ? Math.min(...existingNums) : new Date().getFullYear()) - 1;
    const lunar = store.lunarZakatDay || { month: 9, day: 20 };
    const resolvedDate = resolveLunarDayForGregorianYear(lunar, prevYr)?.gregorianDate || `${prevYr}-03-20`;
    setPastYearLabel(String(prevYr));
    setPastYearDate(resolvedDate);
    setPastYearNetWealth('');
    setPastYearPaid('');
    setPastYearNote('');
    setPastYearConflictId(null);
    setNewYearOpen(false);
    setNewYearError(null);
    setPastYearOpen(true);
  };

  const handleSavePastYear = (confirmOverwrite = false) => {
    const cleanId = pastYearLabel.trim().slice(0, 32);
    if (!cleanId || !/^\d{4}-\d{2}-\d{2}$/.test(pastYearDate)) return;
    const netWealth = Math.max(0, Number(pastYearNetWealth) || 0);
    const paid = Math.max(0, Number(pastYearPaid) || 0);
    if (netWealth === 0 && paid === 0) return;

    if (hasZakatYear(store, cleanId) && !confirmOverwrite) {
      setPastYearConflictId(cleanId);
      return;
    }

    const nextStore = createHistoricalZakatYear(store, {
      yearId: cleanId,
      zakatDate: pastYearDate,
      netZakatableWealth: netWealth,
      zakatPaid: paid,
      recipientSummary: pastYearNote.trim() || `${cleanId} Zakat Distributed`,
      overwrite: confirmOverwrite,
    });
    onSaveStore(nextStore);
    setPastYearConflictId(null);
    setPastYearOpen(false);
  };

  const handleCreateNewYear = () => {
    const cleanId = newYearLabel.trim().slice(0, 32);
    if (!cleanId || !/^\d{4}-\d{2}-\d{2}$/.test(newYearDate)) return;
    if (hasZakatYear(store, cleanId)) {
      setNewYearError(`Year "${cleanId}" already exists. Choose a unique label.`);
      return;
    }
    const nextStore = createNewZakatYear(store, cleanId, newYearDate);
    onSaveStore(nextStore);
    setNewYearError(null);
    setNewYearOpen(false);
  };

  const sortYearKeysChronoDesc = (yearsMap: Record<string, ZakatYearRecord>): string[] =>
    Object.keys(yearsMap).sort((a, b) => {
      const da = yearsMap[a]?.zakatDate || '';
      const db = yearsMap[b]?.zakatDate || '';
      return db.localeCompare(da) || b.localeCompare(a);
    });

  const handleDeleteYear = (targetYearId: string) => {
    const keys = Object.keys(store.years);
    if (keys.length <= 1) return;
    const nextYears = { ...store.years };
    delete nextYears[targetYearId];
    const nextActive = sortYearKeysChronoDesc(nextYears)[0];
    setConfirmingDeleteYearId(null);
    onSaveStore({
      ...store,
      activeYearId: nextActive,
      years: nextYears,
    });
  };

  const handleCopyMarkdownSummary = () => {
    const totalInvDeductions = calc.capGainsTaxDeduction + calc.investmentOtherDeduction;
    const invBreakdownNote =
      calc.investmentOtherDeduction > 0
        ? `Gross ${fmtUsd(calc.stocksGross)}, Cap Gains ${fmtUsd(calc.totalCapitalGains)}, Cap-Gains Tax -${fmtUsd(calc.capGainsTaxDeduction)}, Other Deductions/Proxy -${fmtUsd(calc.investmentOtherDeduction)}`
        : `Gross ${fmtUsd(calc.stocksGross)}, Cap Gains ${fmtUsd(calc.totalCapitalGains)}, Tax -${fmtUsd(totalInvDeductions)}`;
    const extraFloatLine =
      calc.roundedZakatBase > 0
        ? `- Extra Float: +${fmtUsd(calc.extraFloat, 0)}`
        : `- Extra Float: $0 (not applied below Nisab)`;
    const lines = [
      `# Zakat Calculation — ${year.label} (${calc.zakatDate}${calc.hijriDate ? ` / ${calc.hijriDate}` : ''})`,
      `Status: ${isLocked ? 'Locked Snapshot' : 'Live'}${year.ownerScope !== 'all' ? ` · Scope: ${year.ownerScope === 'primary' ? calc.payOwedLines[0].earnerName : calc.payOwedLines[1].earnerName} (+50% Joint)` : ''}`,
      ``,
      `## Zakatable Wealth`,
      `- Savings (Net): ${fmtUsd(calc.savingsNet)}`,
      `- Retirement (After-Tax/Penalty): ${fmtUsd(calc.retirementNet)} (Gross ${fmtUsd(calc.retirementGross)}, Deductions -${fmtUsd(calc.retirementTaxDeduction)})`,
      `- Stocks & Investments (Net): ${fmtUsd(calc.stocksNet)} (${invBreakdownNote})`,
      `- Gold & Silver: ${fmtUsd(calc.goldSilverTotal)} (Gold ${calc.goldPureGrams.toFixed(2)}g pure @ ${fmtUsd(calc.effectiveGoldPerGram)}/g; Silver ${calc.silverPureGrams.toFixed(2)}g pure @ ${fmtUsd(calc.effectiveSilverPerGram)}/g)`,
      `- **Net Zakatable Wealth**: ${fmtUsd(calc.netZakatableWealth)}`,
      ``,
      `## Zakat Due`,
      `- Nisab (${effectiveNisabStandard === 'gold' ? `${calc.goldNisabGrams}g Gold` : `${calc.silverNisabGrams}g Silver`}): ${fmtUsd(calc.nisabThreshold)} (${calc.isNisabMet ? 'Met' : 'Below Nisab'})`,
      `- Exact Zakat Owed (2.5%): ${fmtUsd(calc.zakatOwed)}`,
      `- Rounded Base (CEILING $50): ${fmtUsd(calc.roundedZakatBase, 0)}`,
      extraFloatLine,
      `- **Total Target to Distribute**: ${fmtUsd(calc.totalTargetToDistribute, 0)}`,
      ``,
      `## Distributions`,
      ...year.distributions.map(
        (d) => `- [${d.distributed ? 'x' : ' '}] ${d.recipient || 'Recipient'}: ${fmtUsdSmart(d.amount)}`
      ),
      `- Planned Total: ${fmtUsdSmart(calc.plannedTotal)} | Remaining Unallocated: ${fmtUsdSmart(calc.remainingUnallocated)}`,
      `- Distributed (Checked): ${fmtUsdSmart(calc.distributedTotal)} | Remaining to Send: ${fmtUsdSmart(calc.remainingToDistribute)}`,
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedSummary(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedSummary(false);
    }, 2000);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      year: year.label,
      zakatDate: calc.zakatDate,
      hijriDate: calc.hijriDate,
      store,
      computed: calc,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zakat-${year.yearId}-${calc.zakatDate}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const bankAccounts = calc.accountLines.filter((a) => a.bucket === 'bank' && !a.isManual);
  const investmentAccounts = calc.accountLines.filter((a) => a.bucket === 'investment' && !a.isManual);
  const retirementAccounts = calc.accountLines.filter((a) => a.bucket === 'retirement' && !a.isManual);
  const debtAccounts = calc.accountLines.filter((a) => a.bucket === 'debt' && !a.isManual);

  const tabs: Array<{ id: ZakatWorksheetTab; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: 'accounts',
      label: 'Net Worth',
      icon: <Wallet className="w-3.5 h-3.5" />,
      badge: calc.accountsNeedingReview.length > 0 ? calc.accountsNeedingReview.length : undefined,
    },
    { id: 'payowed', label: 'Pay Owed', icon: <Briefcase className="w-3.5 h-3.5" /> },
    { id: 'metals', label: 'Gold & Silver', icon: <Coins className="w-3.5 h-3.5" /> },
    { id: 'distributions', label: 'Distributions', icon: <HeartHandshake className="w-3.5 h-3.5" /> },
    { id: 'settings', label: 'Taxes & Years', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
  ];

  const inputCls =
    'bg-[var(--pf-canvas)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-btn)] px-2.5 py-1.5 text-xs text-[var(--pf-ink)] placeholder-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-pos)] disabled:opacity-50 tabular-nums';

  const yearKeys = sortYearKeysChronoDesc(store.years);

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-2 sm:p-4 bg-black/65 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Zakat Worksheet Editor"
        className="w-full max-w-4xl max-h-[90dvh] flex flex-col bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] shadow-2xl overflow-hidden text-[var(--pf-ink)]"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--pf-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-[var(--pf-ink)] truncate">
                Zakat Worksheet ({year.label})
              </h2>
              <span
                className={clsx(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold',
                  isLocked
                    ? 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]'
                    : 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                )}
              >
                {isLocked ? <Lock className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
                {isLocked ? 'Locked Snapshot' : 'Live Synced'}
              </span>
            </div>
            <p className="text-xs text-[var(--pf-ink-muted)] mt-0.5 tabular-nums truncate">
              Target: <strong className="text-[var(--pf-pos-ink)]">{fmtUsd(calc.totalTargetToDistribute, 0)}</strong>
              {' · '}Owed (2.5%): {fmtUsd(calc.zakatOwed)}
              {' · '}Net Wealth: {fmtUsd(calc.netZakatableWealth, 0)}
              {calc.hijriDate ? ` · ${calc.hijriDate}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyMarkdownSummary}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-xs font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer"
              title="Copy full Zakat breakdown"
            >
              {copiedSummary ? <Check className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedSummary ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close worksheet"
              className="p-2 sm:p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-5 py-2 border-b border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={clsx(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 cursor-pointer whitespace-nowrap',
                  active
                    ? 'bg-[var(--pf-surface)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] shadow-xs'
                    : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] border border-transparent'
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge ? (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]">
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Locked Notice */}
        {isLocked && activeTab !== 'distributions' && activeTab !== 'settings' && (
          <div className="mx-4 sm:mx-5 mt-3 px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] text-xs flex items-center justify-between gap-2 shrink-0">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              This year is locked as a historical snapshot. You can still check off distributions or unlock it to edit inputs.
            </span>
            <button
              type="button"
              onClick={handleToggleLock}
              className="px-2.5 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] font-semibold text-[11px] shrink-0 cursor-pointer"
            >
              Unlock
            </button>
          </div>
        )}

        {/* Scrollable Dialog Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {/* ================= TAB 1: NET WORTH & ACCOUNTS ================= */}
          {activeTab === 'accounts' && (
            <>
              {calc.hasMissingFxRates && (
                <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-ochre-bg)] border border-[var(--pf-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2 text-xs text-[var(--pf-ochre-ink)]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-semibold">
                        Missing live FX rate for {calc.missingFxCurrencies.join(', ')}
                      </strong>
                      <p className="opacity-90 mt-0.5">
                        Non-USD entries without an exchange rate are valued at $0.00 (never 1:1 USD) until live rates load.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={spotPrices.refresh}
                    disabled={spotPrices.isLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] shrink-0 cursor-pointer self-start sm:self-center disabled:opacity-50"
                  >
                    <RefreshCw className={clsx('w-3 h-3', spotPrices.isLoading && 'animate-spin')} />
                    Refresh FX
                  </button>
                </div>
              )}

              {hiddenAccountsCount > 0 && !isLocked && (
                <div className="px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/60 border border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-sec)]">
                  <span>
                    <strong className="font-semibold text-[var(--pf-ink)]">
                      {hiddenAccountsCount} hidden {hiddenAccountsCount === 1 ? 'account' : 'accounts'}
                    </strong>{' '}
                    excluded from Zakat (hidden accounts &amp; their payroll transactions follow your Accounts visibility settings).
                  </span>
                </div>
              )}

              {calc.accountsNeedingReview.length > 0 && !isLocked && (
                <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-ochre-bg)] border border-[var(--pf-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2 text-xs text-[var(--pf-ochre-ink)]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-semibold">
                        {calc.accountsNeedingReview.length} synced {calc.accountsNeedingReview.length === 1 ? 'account needs' : 'accounts need'} review
                      </strong>
                      <p className="opacity-90 mt-0.5">
                        Confirm Include/Exclude on newly synced retirement accounts or add unrealized capital gains where brokers omit cost basis.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={markAllReviewed}
                    className="px-3 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    Mark Reviewed
                  </button>
                </div>
              )}

              {/* Synced Bank Accounts */}
              {(() => {
                const syncedBankTotal = bankAccounts.reduce(
                  (sum, a) => sum + (a.rule === 'liquid_full' ? a.netContribution : 0),
                  0
                );
                const hasOtherBank = Math.abs(calc.bankTotal - syncedBankTotal) > 0.005;
                return (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                        Synced Bank Accounts ({bankAccounts.length})
                      </h3>
                      <span className="text-xs font-semibold text-[var(--pf-ink)] tabular-nums">
                        {hasOtherBank
                          ? `Synced: ${fmtUsd(syncedBankTotal)} · All Liquid: ${fmtUsd(calc.bankTotal)}`
                          : `Total: ${fmtUsd(syncedBankTotal)}`}
                      </span>
                    </div>
                    {bankAccounts.length === 0 ? (
                      <p className="text-xs text-[var(--pf-ink-muted)] italic">
                        No synced checking/savings accounts yet. Add non-synced accounts below or connect SimpleFIN.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[var(--pf-radius-btn)] overflow-hidden">
                        {bankAccounts.map((acc) => {
                          const included = acc.rule !== 'exempt';
                          return (
                            <div key={acc.id} className="px-3 py-2 bg-[var(--pf-surface-alt)]/35 flex items-center justify-between gap-3">
                              <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                                <input
                                  type="checkbox"
                                  disabled={isLocked}
                                  checked={included}
                                  onChange={(e) => setAccountRule(acc.id, e.target.checked ? 'liquid_full' : 'exempt')}
                                  className="rounded accent-[var(--pf-pos)] cursor-pointer"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{acc.name}</span>
                                    {year.ownerScope !== 'all' && acc.owner === 'joint' && (
                                      <span className="text-[9.5px] px-1.5 py-0.2 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] shrink-0">
                                        50% Joint
                                      </span>
                                    )}
                                  </div>
                                  {acc.orgName && <div className="text-[10.5px] text-[var(--pf-ink-muted)] truncate">{acc.orgName}</div>}
                                </div>
                              </label>
                              <span className={clsx('text-xs font-semibold tabular-nums shrink-0', included ? 'text-[var(--pf-ink)]' : 'text-[var(--pf-ink-muted)] line-through')}>
                                {fmtUsd(acc.rawBalance)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Synced Investments & Capital Gains */}
              {(() => {
                const cgRatePct = (store.taxRates.capGainsFederal + store.taxRates.capGainsState) * 100;
                const unaddressedBasisAccounts = investmentAccounts.filter(
                  (a) =>
                    a.rule === 'taxable_investment' &&
                    !a.isCapitalGainOverridden &&
                    a.basisStatus !== 'full' &&
                    a.unknownBasisMarketValue > 100
                );
                const missingBasisTotal = unaddressedBasisAccounts.reduce(
                  (sum, a) => sum + a.unknownBasisMarketValue,
                  0
                );
                const totalInvDeduction = calc.capGainsTaxDeduction + calc.investmentOtherDeduction;
                const invDeductionLabel = calc.investmentOtherDeduction > 0 ? 'Deductions' : 'Tax';
                const syncedInvGross = investmentAccounts.reduce(
                  (s, a) =>
                    s +
                    (a.rule === 'taxable_investment' ||
                    a.rule === 'investment_30pct_proxy' ||
                    a.rule === 'hsa_full' ||
                    a.rule === 'hsa_net_accessible'
                      ? Math.max(0, a.rawBalance)
                      : 0),
                  0
                );
                const hasManualInv = Math.abs(calc.stocksGross - syncedInvGross) > 0.005;
                const sumPositiveCapGains = calc.accountLines
                  .filter((a) => a.rule === 'taxable_investment' && a.capitalGain > 0)
                  .reduce((s, a) => s + a.capitalGain, 0);
                const hasLossNetting =
                  sumPositiveCapGains > 0 && calc.totalCapitalGains < sumPositiveCapGains - 0.01;

                return (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                          Synced Investments &amp; Capital Gains ({investmentAccounts.length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab('settings')}
                          className="text-[10.5px] px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] tabular-nums cursor-pointer"
                          title="Edit capital gains tax rates in Taxes & Years"
                        >
                          {cgRatePct.toFixed(1)}% CG tax
                        </button>
                      </div>
                      <span className="text-xs text-[var(--pf-ink-sec)] tabular-nums">
                        Gross {fmtUsd(calc.stocksGross)}
                        {hasManualInv ? ' (incl. manual)' : ''} − {invDeductionLabel}{' '}
                        {fmtUsd(totalInvDeduction)} ={' '}
                        <strong className="text-[var(--pf-pos-ink)]">{fmtUsd(calc.stocksNet)}</strong>
                      </span>
                    </div>

                    {unaddressedBasisAccounts.length > 0 && !isLocked && (
                      <div className="px-3 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-ochre-bg)]/80 border border-[var(--pf-border)] text-[11px] text-[var(--pf-ochre-ink)] flex items-start gap-2">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>{fmtUsd(missingBasisTotal, 0)}</strong> across{' '}
                          <strong>
                            {unaddressedBasisAccounts.length}{' '}
                            {unaddressedBasisAccounts.length === 1 ? 'account' : 'accounts'}
                          </strong>{' '}
                          has missing cost basis from SimpleFIN (treated as $0 gain until set). Enter{' '}
                          <strong>Cost Basis</strong> below so gains &amp; tax auto-update live as your balances move, or enter{' '}
                          <strong>Unrealized Gain</strong> directly.
                        </span>
                      </div>
                    )}

                    {investmentAccounts.length === 0 ? (
                      <p className="text-xs text-[var(--pf-ink-muted)] italic">No synced taxable brokerage / HSA accounts.</p>
                    ) : (
                      <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[var(--pf-radius-btn)] overflow-hidden">
                        {investmentAccounts.map((acc) => {
                          const hasCostBasisAnchor =
                            year.costBasisOverrides?.[acc.id] !== undefined &&
                            year.costBasisOverrides?.[acc.id] !== null;
                          const hasManualGain =
                            !hasCostBasisAnchor &&
                            year.capitalGainOverrides[acc.id] !== undefined &&
                            year.capitalGainOverrides[acc.id] !== null;
                          const activeMode: 'cost_basis' | 'gain' =
                            capGainModeByAcc[acc.id] ??
                            (hasManualGain ? 'gain' : 'cost_basis');
                          const isExpanded = Boolean(expandedHoldings[acc.id]);

                          const basisBadge =
                            acc.rule !== 'taxable_investment'
                              ? null
                              : acc.capitalGainSource === 'cost_basis_anchor'
                                ? { label: 'Live Cost Basis', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
                                : acc.capitalGainSource === 'manual_gain'
                                  ? { label: 'Manual Gain', cls: 'bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)]' }
                                  : acc.basisStatus === 'full'
                                    ? { label: 'Full Broker Basis', cls: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]' }
                                    : acc.basisStatus === 'partial'
                                      ? { label: `Partial Basis (${acc.basisCoveragePct}%)`, cls: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]' }
                                      : { label: 'No Broker Basis', cls: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]' };

                          const saveInvestmentOverride = (nextCostBasis: number | null, nextManualGain: number | null) => {
                            if (isLocked) return;
                            const nextReviewed = store.reviewedAccountIds.includes(acc.id)
                              ? store.reviewedAccountIds
                              : [...store.reviewedAccountIds, acc.id];
                            onSaveStore({
                              ...store,
                              reviewedAccountIds: nextReviewed,
                              years: {
                                ...store.years,
                                [year.yearId]: {
                                  ...year,
                                  costBasisOverrides: {
                                    ...(year.costBasisOverrides || {}),
                                    [acc.id]: nextCostBasis,
                                  },
                                  capitalGainOverrides: {
                                    ...year.capitalGainOverrides,
                                    [acc.id]: nextManualGain,
                                  },
                                },
                              },
                            });
                          };

                          return (
                            <div key={acc.id} className="px-3 py-2.5 bg-[var(--pf-surface-alt)]/35 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                    <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{acc.name}</span>
                                    {year.ownerScope !== 'all' && acc.owner === 'joint' && (
                                      <span className="text-[9.5px] px-1.5 py-0.2 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] shrink-0">
                                        50% Joint
                                      </span>
                                    )}
                                    {basisBadge && (
                                      <span className={clsx('px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0', basisBadge.cls)}>
                                        {basisBadge.label}
                                      </span>
                                    )}
                                    {acc.rule === 'liquid_full' && (
                                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] shrink-0">
                                        Counted in Savings &amp; Cash
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span>Balance: {fmtUsd(acc.rawBalance)}</span>
                                    {acc.rule === 'taxable_investment' && (
                                      <>
                                        <span>
                                          Gain:{' '}
                                          <strong className={acc.capitalGain > 0 ? 'text-[var(--pf-ink)]' : 'text-[var(--pf-ink-muted)]'}>
                                            {fmtUsd(acc.capitalGain)}
                                          </strong>
                                        </span>
                                        <span>
                                          Est. Tax{hasLossNetting && acc.taxDeduction > 0 ? ' (netted)' : ''}:{' '}
                                          <strong className={acc.taxDeduction > 0 ? 'text-[var(--pf-neg-ink)]' : 'text-[var(--pf-ink-muted)]'}>
                                            {acc.taxDeduction > 0 ? `−${fmtUsd(acc.taxDeduction)}` : '$0.00'}
                                          </strong>
                                        </span>
                                        {acc.capitalGainSource === 'auto_holdings' && acc.basisStatus === 'partial' && (
                                          <span className="text-[var(--pf-ochre-ink)]">
                                            ({fmtUsd(acc.unknownBasisMarketValue, 0)} missing basis)
                                          </span>
                                        )}
                                      </>
                                    )}
                                    {(acc.rule === 'investment_30pct_proxy' || acc.rule === 'hsa_net_accessible') && (
                                      <>
                                        <span>
                                          {acc.rule === 'investment_30pct_proxy' ? '70% Proxy Excl.:' : 'Est. Tax/Pen:'}{' '}
                                          <strong className="text-[var(--pf-neg-ink)]">−{fmtUsd(acc.taxDeduction)}</strong>
                                        </span>
                                        <span>
                                          Net:{' '}
                                          <strong className="text-[var(--pf-pos-ink)]">{fmtUsd(acc.netContribution)}</strong>
                                        </span>
                                      </>
                                    )}
                                    {acc.rule === 'exempt' && <span>· Excluded ($0)</span>}
                                    {acc.holdingDetails.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedHoldings((prev) => ({ ...prev, [acc.id]: !prev[acc.id] }))
                                        }
                                        className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] underline cursor-pointer"
                                      >
                                        <span>Holdings ({acc.holdingDetails.length})</span>
                                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <select
                                  aria-label={`Zakat rule for ${acc.name}`}
                                  disabled={isLocked}
                                  value={acc.rule}
                                  onChange={(e) => setAccountRule(acc.id, e.target.value as ZakatAccountRule)}
                                  className={clsx(inputCls, 'max-w-[210px]')}
                                >
                                  {(['taxable_investment', 'hsa_full', 'hsa_net_accessible', 'investment_30pct_proxy', 'liquid_full', 'exempt'] as ZakatAccountRule[]).map((r) => (
                                    <option key={r} value={r}>
                                      {getZakatRuleMeta(r).label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {/* Expandable Per-Holding Cost Basis Inspector */}
                              {isExpanded && acc.holdingDetails.length > 0 && (
                                <div className="rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface)]/80 overflow-hidden text-[11px]">
                                  <div className="grid grid-cols-12 gap-2 px-2.5 py-1 bg-[var(--pf-surface-alt)]/60 text-[10px] font-semibold uppercase tracking-wide text-[var(--pf-ink-muted)]">
                                    <span className="col-span-5">Position</span>
                                    <span className="col-span-2 text-right">Value</span>
                                    <span className="col-span-2 text-right">Basis</span>
                                    <span className="col-span-3 text-right">Unrealized Gain</span>
                                  </div>
                                  <div className="divide-y divide-[var(--pf-border)]/70">
                                    {acc.holdingDetails.map((h) => (
                                      <div key={h.id} className="grid grid-cols-12 gap-2 px-2.5 py-1 items-center tabular-nums">
                                        <span className="col-span-5 truncate text-[var(--pf-ink)]">
                                          <strong className="font-medium">{h.symbol || h.description}</strong>
                                          {h.symbol && h.description !== h.symbol && (
                                            <span className="text-[var(--pf-ink-muted)] ml-1 text-[10px]">{h.description}</span>
                                          )}
                                        </span>
                                        <span className="col-span-2 text-right text-[var(--pf-ink)]">
                                          {fmtUsd(h.marketValue, 0)}
                                        </span>
                                        <span className="col-span-2 text-right">
                                          {h.hasBasis && h.costBasis !== null ? (
                                            <span className="text-[var(--pf-ink-sec)]">{fmtUsd(h.costBasis, 0)}</span>
                                          ) : (
                                            <span className="text-[var(--pf-ochre-ink)] font-medium">Missing</span>
                                          )}
                                        </span>
                                        <span className="col-span-3 text-right font-medium">
                                          {h.hasBasis && h.gain !== null ? (
                                            <span className={h.gain >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'}>
                                              {h.gain >= 0 ? `+${fmtUsd(h.gain, 0)}` : fmtUsd(h.gain, 0)}
                                            </span>
                                          ) : (
                                            <span className="text-[var(--pf-ink-muted)]">— ($0 used)</span>
                                          )}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {acc.rule === 'taxable_investment' && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--pf-border)]/60">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <div className="inline-flex items-center rounded-full p-0.5 bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[10.5px]">
                                      <button
                                        type="button"
                                        disabled={isLocked}
                                        onClick={() =>
                                          setCapGainModeByAcc((prev) => ({ ...prev, [acc.id]: 'cost_basis' }))
                                        }
                                        className={clsx(
                                          'px-2 py-0.5 rounded-full font-medium transition-colors cursor-pointer disabled:opacity-50',
                                          activeMode === 'cost_basis'
                                            ? 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] shadow-xs'
                                            : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                                        )}
                                      >
                                        Cost Basis
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isLocked}
                                        onClick={() =>
                                          setCapGainModeByAcc((prev) => ({ ...prev, [acc.id]: 'gain' }))
                                        }
                                        className={clsx(
                                          'px-2 py-0.5 rounded-full font-medium transition-colors cursor-pointer disabled:opacity-50',
                                          activeMode === 'gain'
                                            ? 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink)] shadow-xs'
                                            : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                                        )}
                                      >
                                        Unrealized Gain
                                      </button>
                                    </div>
                                    <span className="text-[10.5px] text-[var(--pf-ink-muted)]">
                                      {activeMode === 'cost_basis'
                                        ? hasManualGain
                                          ? `Manual Gain active (${fmtUsd(year.capitalGainOverrides[acc.id] ?? 0, 0)}) — enter basis to replace`
                                          : 'Gain auto-updates as Balance − Cost Basis'
                                        : hasCostBasisAnchor
                                          ? `Cost Basis active (${fmtUsd(year.costBasisOverrides?.[acc.id] ?? 0, 0)}) — enter gain to replace`
                                          : 'Signed gain/loss override (clear for Auto)'}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    {activeMode === 'cost_basis' ? (
                                      <DraftNumberInput
                                        nullable
                                        min={0}
                                        disabled={isLocked}
                                        ariaLabel={`Total cost basis for ${acc.name}`}
                                        placeholder={
                                          acc.autoCostBasis !== null && acc.basisStatus === 'full'
                                            ? acc.autoCostBasis.toFixed(2)
                                            : 'Total basis $'
                                        }
                                        value={
                                          year.costBasisOverrides?.[acc.id] !== undefined &&
                                          year.costBasisOverrides?.[acc.id] !== null
                                            ? Number(year.costBasisOverrides[acc.id])
                                            : null
                                        }
                                        onCommit={(next) => saveInvestmentOverride(next, null)}
                                        className={clsx(inputCls, 'w-32 text-right')}
                                      />
                                    ) : (
                                      <DraftNumberInput
                                        nullable
                                        allowNegative
                                        disabled={isLocked}
                                        ariaLabel={`Unrealized capital gain for ${acc.name}`}
                                        placeholder={acc.hasHoldingsCostBasis ? acc.autoCapitalGain.toFixed(2) : 'Gain / Loss $'}
                                        value={
                                          year.capitalGainOverrides[acc.id] !== undefined &&
                                          year.capitalGainOverrides[acc.id] !== null
                                            ? Number(year.capitalGainOverrides[acc.id])
                                            : null
                                        }
                                        onCommit={(next) => saveInvestmentOverride(null, next)}
                                        className={clsx(inputCls, 'w-32 text-right')}
                                      />
                                    )}
                                    {(hasCostBasisAnchor || hasManualGain) && !isLocked && (
                                      <button
                                        type="button"
                                        onClick={() => saveInvestmentOverride(null, null)}
                                        className="text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] underline cursor-pointer"
                                      >
                                        Auto
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Synced Retirement Accounts (Per-Account Include/Exclude + Tax/Penalty) */}
              {(() => {
                const syncedRetGross = retirementAccounts.reduce(
                  (s, a) => s + (a.rule !== 'exempt' ? Math.max(0, a.rawBalance) : 0),
                  0
                );
                const hasManualRet = Math.abs(calc.retirementGross - syncedRetGross) > 0.005;
                return (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                        Synced Retirement Accounts ({retirementAccounts.length})
                      </h3>
                      <span className="text-xs text-[var(--pf-ink-sec)] tabular-nums">
                        Included {fmtUsd(calc.retirementGross)}
                        {hasManualRet ? ' (incl. manual)' : ''} − Tax/Penalty {fmtUsd(calc.retirementTaxDeduction)} ={' '}
                        <strong className="text-[var(--pf-pos-ink)]">{fmtUsd(calc.retirementNet)}</strong>
                      </span>
                    </div>
                    {retirementAccounts.length === 0 ? (
                      <p className="text-xs text-[var(--pf-ink-muted)] italic">No synced retirement accounts.</p>
                    ) : (
                      <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[var(--pf-radius-btn)] overflow-hidden">
                        {retirementAccounts.map((acc) => {
                          const included = acc.rule !== 'exempt';
                          return (
                            <div key={acc.id} className="px-3 py-2.5 bg-[var(--pf-surface-alt)]/35 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={isLocked}
                                    checked={included}
                                    onChange={(e) =>
                                      setAccountRule(
                                        acc.id,
                                        e.target.checked ? acc.suggestedRuleWhenIncluded : 'exempt'
                                      )
                                    }
                                    className="rounded accent-[var(--pf-pos)] cursor-pointer"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{acc.name}</span>
                                      {year.ownerScope !== 'all' && acc.owner === 'joint' && (
                                        <span className="text-[9.5px] px-1.5 py-0.2 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] shrink-0">
                                          50% Joint
                                        </span>
                                      )}
                                      {acc.needsReview && (
                                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]">
                                          Review
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums">
                                      Gross: {fmtUsd(acc.rawBalance)}
                                      {included
                                        ? ` → Net Zakatable: ${fmtUsd(acc.netContribution)} (−${fmtUsd(acc.taxDeduction)})`
                                        : ' · Excluded'}
                                    </div>
                                  </div>
                                </label>
                                {included && (
                                  <select
                                    aria-label={`Retirement tax rule for ${acc.name}`}
                                    disabled={isLocked}
                                    value={acc.rule}
                                    onChange={(e) => setAccountRule(acc.id, e.target.value as ZakatAccountRule)}
                                    className={clsx(inputCls, 'max-w-[230px]')}
                                  >
                                    {(['retirement_pretax_penalized', 'retirement_pretax_no_penalty', 'retirement_roth'] as ZakatAccountRule[]).map((r) => (
                                      <option key={r} value={r}>
                                        {getZakatRuleMeta(r).label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                              {acc.rule === 'retirement_roth' && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--pf-border)]/60">
                                  <span className="text-[11px] text-[var(--pf-ink-muted)]">
                                    Optional Roth Contribution Basis (tax+penalty applies only above basis):
                                  </span>
                                  <DraftNumberInput
                                    nullable
                                    min={0}
                                    disabled={isLocked}
                                    placeholder="Full accessible"
                                    ariaLabel={`Roth contribution basis for ${acc.name}`}
                                    value={year.rothBasisOverrides[acc.id] != null ? Number(year.rothBasisOverrides[acc.id]) : null}
                                    onCommit={(next) => {
                                      if (isLocked) return;
                                      updateYear((yr) => ({
                                        ...yr,
                                        rothBasisOverrides: {
                                          ...yr.rothBasisOverrides,
                                          [acc.id]: next,
                                        },
                                      }));
                                    }}
                                    className={clsx(inputCls, 'w-32 text-right')}
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Synced Credit Cards / Immediate Debt */}
              {(() => {
                const syncedDebtNet = debtAccounts.reduce(
                  (s, a) => s + (a.rule === 'debt_deductible' ? -a.netContribution : 0),
                  0
                );
                const hasManualDebt = Math.abs(calc.creditCardsTotal - syncedDebtNet) > 0.005;
                return (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                        Synced Credit Cards &amp; Debt ({debtAccounts.length})
                      </h3>
                      <span
                        className={clsx(
                          'text-xs font-semibold tabular-nums',
                          calc.creditCardsTotal < 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'
                        )}
                      >
                        {calc.creditCardsTotal < 0 ? 'Net Credit: ' : 'Deducted: '}
                        {fmtSignedDeduction(calc.creditCardsTotal)}
                        {hasManualDebt ? ' (incl. manual)' : ''}
                      </span>
                    </div>
                    {debtAccounts.length === 0 ? (
                      <p className="text-xs text-[var(--pf-ink-muted)] italic">No synced credit card balances.</p>
                    ) : (
                      <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[var(--pf-radius-btn)] overflow-hidden">
                        {debtAccounts.map((acc) => {
                          const included = acc.rule === 'debt_deductible';
                          const isCreditBalance = acc.rawBalance > 0;
                          return (
                            <div key={acc.id} className="px-3 py-2 bg-[var(--pf-surface-alt)]/35 flex items-center justify-between gap-3">
                              <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={isLocked}
                                  checked={included}
                                  onChange={(e) => setAccountRule(acc.id, e.target.checked ? 'debt_deductible' : 'exempt')}
                                  className="rounded accent-[var(--pf-pos)] cursor-pointer"
                                />
                                <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{acc.name}</span>
                              </label>
                              <span
                                className={clsx(
                                  'text-xs font-semibold tabular-nums shrink-0',
                                  !included
                                    ? 'text-[var(--pf-ink-muted)] line-through'
                                    : isCreditBalance
                                      ? 'text-[var(--pf-pos-ink)]'
                                      : 'text-[var(--pf-neg-ink)]'
                                )}
                              >
                                {isCreditBalance
                                  ? `+${fmtUsd(acc.rawBalance)} (credit)`
                                  : `-${fmtUsd(Math.abs(acc.rawBalance))}`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Additional Non-Synced Buckets */}
              <div className="pt-2 border-t border-[var(--pf-border)] space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                    Additional (Non-Synced) Assets &amp; Immediate Debts
                  </h3>
                  <span className="text-[11px] text-[var(--pf-ink-muted)]">Only enter items not synced above</span>
                </div>

                {/* Liquid Cash & Live FX */}
                <div className="p-3 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--pf-ink)]">Liquid Cash &amp; Foreign Currency</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold tabular-nums text-[var(--pf-pos-ink)]">{fmtUsd(calc.liquidTotal)}</span>
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() =>
                            updateYear((yr) => ({
                              ...yr,
                              liquidItems: [...yr.liquidItems, { id: createId('liq'), name: '', amount: 0, currency: 'USD' }],
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] font-medium cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add
                        </button>
                      )}
                    </div>
                  </div>
                  {year.liquidItems.map((item, idx) => {
                    const computed = calc.liquidLines[idx];
                    const itemCur = (item.currency || 'USD').toUpperCase();
                    const currencyChoices = CURRENCY_OPTIONS.includes(itemCur)
                      ? CURRENCY_OPTIONS
                      : [itemCur, ...CURRENCY_OPTIONS];
                    return (
                      <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          disabled={isLocked}
                          placeholder="Cash / GBP / TRY / CNY..."
                          value={item.name}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              liquidItems: yr.liquidItems.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x)),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-4')}
                        />
                        <DraftNumberInput
                          min={0}
                          disabled={isLocked}
                          value={item.amount}
                          placeholder="0.00"
                          ariaLabel={`Liquid cash amount for ${item.name || itemCur}`}
                          onCommit={(next) =>
                            updateYear((yr) => ({
                              ...yr,
                              liquidItems: yr.liquidItems.map((x) =>
                                x.id === item.id ? { ...x, amount: Math.max(0, next ?? 0) } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-3 text-right')}
                        />
                        <select
                          aria-label="Currency"
                          disabled={isLocked}
                          value={itemCur}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              liquidItems: yr.liquidItems.map((x) =>
                                x.id === item.id ? { ...x, currency: e.target.value } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-2')}
                        >
                          {currencyChoices.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <div className="col-span-2 text-right">
                          {computed?.fxMissing ? (
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]"
                              title={`Missing live FX rate for ${itemCur}; valued at $0.00 until FX loads`}
                            >
                              No FX ($0)
                            </span>
                          ) : (
                            <span className="text-xs font-medium tabular-nums text-[var(--pf-ink-sec)]">
                              {fmtUsd(computed?.usdValue ?? 0)}
                            </span>
                          )}
                        </div>
                        <div className="col-span-1 flex justify-end">
                          {!isLocked && (
                            <button
                              type="button"
                              aria-label="Remove liquid item"
                              onClick={() =>
                                updateYear((yr) => ({
                                  ...yr,
                                  liquidItems: yr.liquidItems.filter((x) => x.id !== item.id),
                                }))
                              }
                              className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Crypto */}
                <div className="p-3 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--pf-ink)]">Crypto Holdings (Live or Manual Spot)</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold tabular-nums text-[var(--pf-pos-ink)]">{fmtUsd(calc.cryptoTotal)}</span>
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() =>
                            updateYear((yr) => ({
                              ...yr,
                              cryptoItems: [
                                ...yr.cryptoItems,
                                { id: createId('cry'), name: '', symbol: '', quantity: 0, manualPriceUsd: 0, useLivePrice: true },
                              ],
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] font-medium cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add Coin
                        </button>
                      )}
                    </div>
                  </div>
                  {year.cryptoItems.map((coin, idx) => {
                    const computed = calc.cryptoLines[idx];
                    return (
                      <div key={coin.id} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          disabled={isLocked}
                          placeholder="Cardano"
                          value={coin.name}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              cryptoItems: yr.cryptoItems.map((x) => (x.id === coin.id ? { ...x, name: e.target.value } : x)),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-3')}
                        />
                        <input
                          type="text"
                          disabled={isLocked}
                          placeholder="ADA"
                          value={coin.symbol}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              cryptoItems: yr.cryptoItems.map((x) =>
                                x.id === coin.id ? { ...x, symbol: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-2 uppercase')}
                        />
                        <DraftNumberInput
                          min={0}
                          disabled={isLocked}
                          placeholder="Qty"
                          ariaLabel={`Quantity for ${coin.name || coin.symbol || 'crypto'}`}
                          value={coin.quantity}
                          onCommit={(next) =>
                            updateYear((yr) => ({
                              ...yr,
                              cryptoItems: yr.cryptoItems.map((x) =>
                                x.id === coin.id ? { ...x, quantity: Math.max(0, next ?? 0) } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-2 text-right')}
                        />
                        <DraftNumberInput
                          nullable
                          min={0}
                          disabled={isLocked}
                          placeholder={computed?.isLivePrice ? `${computed.unitPriceUsd.toFixed(4)} live` : 'Price $'}
                          ariaLabel={`Manual USD price for ${coin.name || coin.symbol || 'crypto'}`}
                          value={coin.useLivePrice && computed?.isLivePrice ? null : coin.manualPriceUsd || null}
                          onCommit={(next) =>
                            updateYear((yr) => ({
                              ...yr,
                              cryptoItems: yr.cryptoItems.map((x) =>
                                x.id === coin.id
                                  ? {
                                      ...x,
                                      manualPriceUsd: Math.max(0, next ?? 0),
                                      useLivePrice: next === null,
                                    }
                                  : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-2 text-right')}
                        />
                        <span className="col-span-2 text-right text-xs font-medium tabular-nums text-[var(--pf-ink-sec)]">
                          {fmtUsd(computed?.usdValue ?? 0)}
                        </span>
                        <div className="col-span-1 flex justify-end">
                          {!isLocked && (
                            <button
                              type="button"
                              aria-label="Remove crypto"
                              onClick={() =>
                                updateYear((yr) => ({
                                  ...yr,
                                  cryptoItems: yr.cryptoItems.filter((x) => x.id !== coin.id),
                                }))
                              }
                              className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Owed to Me, Business Inventory & Other Immediate Debts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Receivables */}
                  <div className="p-3 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--pf-ink)]">Owed to Me (Receivables)</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums text-[var(--pf-pos-ink)]">{fmtUsd(calc.receivablesTotal)}</span>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() =>
                              updateYear((yr) => ({
                                ...yr,
                                receivableItems: [...yr.receivableItems, { id: createId('rec'), name: '', amount: 0 }],
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Add
                          </button>
                        )}
                      </div>
                    </div>
                    {year.receivableItems.map((item) => (
                      <div key={item.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          disabled={isLocked}
                          placeholder="Expected bonus, loan owed to you..."
                          value={item.name}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              receivableItems: yr.receivableItems.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x)),
                            }))
                          }
                          className={clsx(inputCls, 'flex-1 min-w-0')}
                        />
                        <DraftNumberInput
                          min={0}
                          disabled={isLocked}
                          value={item.amount}
                          placeholder="0.00"
                          ariaLabel={`Receivable amount for ${item.name || 'item'}`}
                          onCommit={(next) =>
                            updateYear((yr) => ({
                              ...yr,
                              receivableItems: yr.receivableItems.map((x) =>
                                x.id === item.id ? { ...x, amount: Math.max(0, next ?? 0) } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'w-28 text-right')}
                        />
                        {!isLocked && (
                          <button
                            type="button"
                            aria-label="Remove receivable"
                            onClick={() =>
                              updateYear((yr) => ({
                                ...yr,
                                receivableItems: yr.receivableItems.filter((x) => x.id !== item.id),
                              }))
                            }
                            className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Other Immediate Debts (signed) */}
                  <div className="p-3 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--pf-ink)]">Other Immediate Debts (Signed)</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={clsx(
                            'text-xs font-semibold tabular-nums',
                            calc.otherDebtTotal < 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'
                          )}
                        >
                          {fmtSignedDeduction(calc.otherDebtTotal)}
                        </span>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() =>
                              updateYear((yr) => ({
                                ...yr,
                                otherDebtItems: [...yr.otherDebtItems, { id: createId('dbt'), name: '', amount: 0 }],
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Add
                          </button>
                        )}
                      </div>
                    </div>
                    {year.otherDebtItems.map((item) => (
                      <div key={item.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          disabled={isLocked}
                          placeholder="Payable / prior Zakat / negative if owed to you"
                          value={item.name}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              otherDebtItems: yr.otherDebtItems.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x)),
                            }))
                          }
                          className={clsx(inputCls, 'flex-1 min-w-0')}
                        />
                        <DraftNumberInput
                          allowNegative
                          disabled={isLocked}
                          value={item.amount}
                          placeholder="0.00"
                          ariaLabel={`Signed debt amount for ${item.name || 'item'}`}
                          onCommit={(next) =>
                            updateYear((yr) => ({
                              ...yr,
                              otherDebtItems: yr.otherDebtItems.map((x) =>
                                x.id === item.id ? { ...x, amount: next ?? 0 } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'w-28 text-right')}
                        />
                        {!isLocked && (
                          <button
                            type="button"
                            aria-label="Remove debt"
                            onClick={() =>
                              updateYear((yr) => ({
                                ...yr,
                                otherDebtItems: yr.otherDebtItems.filter((x) => x.id !== item.id),
                              }))
                            }
                            className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Business Inventory & Trade Goods (Future-proof bucket) */}
                <div className="p-3 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-[var(--pf-ink)]">Business Inventory &amp; Trade Goods</span>
                      <span className="text-[11px] text-[var(--pf-ink-muted)] ml-2">(Optional — goods held for sale / LLC cash)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold tabular-nums text-[var(--pf-pos-ink)]">{fmtUsd(calc.businessTotal)}</span>
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() =>
                            updateYear((yr) => ({
                              ...yr,
                              businessItems: [...yr.businessItems, { id: createId('biz'), name: '', amount: 0 }],
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add
                        </button>
                      )}
                    </div>
                  </div>
                  {year.businessItems.map((item) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={isLocked}
                        placeholder="Inventory / Business Receivables"
                        value={item.name}
                        onChange={(e) =>
                          updateYear((yr) => ({
                            ...yr,
                            businessItems: yr.businessItems.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x)),
                          }))
                        }
                        className={clsx(inputCls, 'flex-1 min-w-0')}
                      />
                      <DraftNumberInput
                        min={0}
                        disabled={isLocked}
                        value={item.amount}
                        placeholder="0.00"
                        ariaLabel={`Business item amount for ${item.name || 'item'}`}
                        onCommit={(next) =>
                          updateYear((yr) => ({
                            ...yr,
                            businessItems: yr.businessItems.map((x) =>
                              x.id === item.id ? { ...x, amount: Math.max(0, next ?? 0) } : x
                            ),
                          }))
                        }
                        className={clsx(inputCls, 'w-32 text-right')}
                      />
                      {!isLocked && (
                        <button
                          type="button"
                          aria-label="Remove business item"
                          onClick={() =>
                            updateYear((yr) => ({
                              ...yr,
                              businessItems: yr.businessItems.filter((x) => x.id !== item.id),
                            }))
                          }
                          className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Manual Non-Synced Accounts (Bank / Investment / Retirement / Debt) */}
                <div className="p-3 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-[var(--pf-ink)]">Manual Accounts (Not Connected via SimpleFIN)</span>
                      <span className="text-[11px] text-[var(--pf-ink-muted)] ml-2">(e.g. RSU portal, external 457/401k, foreign bank)</span>
                    </div>
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() =>
                          updateYear((yr) => ({
                            ...yr,
                            manualAccounts: [
                              ...yr.manualAccounts,
                              {
                                id: createId('macc'),
                                name: '',
                                bucket: 'investment',
                                balance: 0,
                                rule: 'taxable_investment',
                                capitalGain: 0,
                                owner: year.ownerScope === 'all' ? 'joint' : year.ownerScope,
                              },
                            ],
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Add Account
                      </button>
                    )}
                  </div>
                  {year.manualAccounts.map((acc) => {
                    const accOwner = acc.owner || 'joint';
                    const isExcludedByScope =
                      year.ownerScope !== 'all' && accOwner !== year.ownerScope && accOwner !== 'joint';
                    return (
                      <div
                        key={acc.id}
                        className={clsx(
                          'space-y-1.5 p-2 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)]/70 bg-[var(--pf-surface)]/45',
                          isExcludedByScope && 'opacity-55'
                        )}
                      >
                        <div className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            disabled={isLocked}
                            placeholder="Account name (e.g. Vested RSUs)"
                            value={acc.name}
                            onChange={(e) =>
                              updateYear((yr) => ({
                                ...yr,
                                manualAccounts: yr.manualAccounts.map((x) => (x.id === acc.id ? { ...x, name: e.target.value } : x)),
                              }))
                            }
                            className={clsx(inputCls, 'col-span-3')}
                          />
                          <select
                            aria-label="Manual account rule"
                            disabled={isLocked}
                            value={acc.rule}
                            onChange={(e) => {
                              const rule = e.target.value as ZakatAccountRule;
                              const bucket =
                                rule === 'liquid_full'
                                  ? 'bank'
                                  : rule === 'debt_deductible'
                                    ? 'debt'
                                    : rule.startsWith('retirement_')
                                      ? 'retirement'
                                      : 'investment';
                              updateYear((yr) => ({
                                ...yr,
                                manualAccounts: yr.manualAccounts.map((x) =>
                                  x.id === acc.id ? { ...x, rule, bucket } : x
                                ),
                              }));
                            }}
                            className={clsx(inputCls, 'col-span-3')}
                          >
                            {ZAKAT_ACCOUNT_RULE_OPTIONS.map((o) => (
                              <option key={o.rule} value={o.rule}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Manual account owner"
                            disabled={isLocked}
                            value={accOwner}
                            onChange={(e) =>
                              updateYear((yr) => ({
                                ...yr,
                                manualAccounts: yr.manualAccounts.map((x) =>
                                  x.id === acc.id
                                    ? { ...x, owner: e.target.value as 'primary' | 'partner' | 'joint' }
                                    : x
                                ),
                              }))
                            }
                            className={clsx(inputCls, 'col-span-2')}
                          >
                            <option value="joint">Joint</option>
                            <option value="primary">{calc.payOwedLines[0].earnerName}</option>
                            <option value="partner">{calc.payOwedLines[1].earnerName}</option>
                          </select>
                          <DraftNumberInput
                            min={0}
                            disabled={isLocked}
                            placeholder="Balance $"
                            ariaLabel={`Balance for manual account ${acc.name || 'account'}`}
                            value={acc.balance}
                            onCommit={(next) =>
                              updateYear((yr) => ({
                                ...yr,
                                manualAccounts: yr.manualAccounts.map((x) =>
                                  x.id === acc.id ? { ...x, balance: Math.max(0, next ?? 0) } : x
                                ),
                              }))
                            }
                            className={clsx(inputCls, 'col-span-2 text-right')}
                          />
                          {acc.rule === 'taxable_investment' ? (
                            <DraftNumberInput
                              allowNegative
                              disabled={isLocked}
                              placeholder="Cap Gain $"
                              ariaLabel={`Unrealized capital gain for manual account ${acc.name || 'account'}`}
                              value={acc.capitalGain ?? 0}
                              onCommit={(next) =>
                                updateYear((yr) => ({
                                  ...yr,
                                  manualAccounts: yr.manualAccounts.map((x) =>
                                    x.id === acc.id ? { ...x, capitalGain: next ?? 0 } : x
                                  ),
                                }))
                              }
                              className={clsx(inputCls, 'col-span-1 text-right')}
                            />
                          ) : acc.rule === 'retirement_roth' ? (
                            <DraftNumberInput
                              nullable
                              min={0}
                              disabled={isLocked}
                              placeholder="Basis $"
                              ariaLabel={`Roth contribution basis for manual account ${acc.name || 'account'}`}
                              value={acc.rothBasis != null ? Number(acc.rothBasis) : null}
                              onCommit={(next) =>
                                updateYear((yr) => ({
                                  ...yr,
                                  manualAccounts: yr.manualAccounts.map((x) =>
                                    x.id === acc.id ? { ...x, rothBasis: next } : x
                                  ),
                                }))
                              }
                              className={clsx(inputCls, 'col-span-1 text-right')}
                            />
                          ) : (
                            <span className="col-span-1 text-right text-[11px] text-[var(--pf-ink-muted)]">—</span>
                          )}
                          <div className="col-span-1 flex justify-end">
                            {!isLocked && (
                              <button
                                type="button"
                                aria-label="Remove manual account"
                                onClick={() =>
                                  updateYear((yr) => ({
                                    ...yr,
                                    manualAccounts: yr.manualAccounts.filter((x) => x.id !== acc.id),
                                  }))
                                }
                                className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        {(isExcludedByScope || (year.ownerScope !== 'all' && accOwner === 'joint')) && (
                          <div className="text-[10.5px] text-[var(--pf-ink-muted)]">
                            {isExcludedByScope
                              ? `Excluded by Account Scope (${year.ownerScope === 'primary' ? calc.payOwedLines[0].earnerName : calc.payOwedLines[1].earnerName})`
                              : 'Counted at 50% Joint share under individual Account Scope'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ================= TAB 2: ACCRUED PAY OWED ================= */}
          {activeTab === 'payowed' && (
            <div className="space-y-4">
              <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-[var(--pf-ink)]">Accrued Unpaid Wages Formula:</span>{' '}
                  <code className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--pf-canvas)] border border-[var(--pf-border)]">
                    max(0, NETWORKDAYS(lastPaycheck − lagDays, zakatDate)) / workdays × paycheck
                  </code>
                </div>
                <span className="font-semibold text-[var(--pf-pos-ink)] tabular-nums">
                  Total Pay Owed: {fmtUsd(calc.payOwedTotal)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {calc.payOwedLines.map((line) => {
                  const key = line.earnerKey;
                  const cfg = year.payOwed[key];
                  const isExcludedByScope = year.ownerScope !== 'all' && year.ownerScope !== key;
                  const scopeOwnerLabel =
                    year.ownerScope === 'primary'
                      ? calc.payOwedLines[0].earnerName
                      : calc.payOwedLines[1].earnerName;
                  const hasMatchingPreset = PAY_CADENCE_PRESETS.some(
                    (p) => Math.abs(p.days - cfg.workdaysPerPaycheck) < 0.01
                  );
                  const matchedPreset = PAY_CADENCE_PRESETS.find(
                    (p) => Math.abs(p.days - cfg.workdaysPerPaycheck) < 0.01
                  );
                  const selectedCadenceVal = matchedPreset
                    ? String(matchedPreset.days)
                    : String(cfg.workdaysPerPaycheck);

                  const patchCfg = (patch: Partial<typeof cfg>) => {
                    if (isLocked) return;
                    updateYear((yr) => ({
                      ...yr,
                      payOwed: {
                        ...yr.payOwed,
                        [key]: { ...yr.payOwed[key], ...patch },
                      },
                    }));
                  };
                  return (
                    <div
                      key={key}
                      className={clsx(
                        'p-4 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-3',
                        isExcludedByScope && 'opacity-60'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            disabled={isLocked || isExcludedByScope}
                            checked={!isExcludedByScope && cfg.enabled}
                            onChange={(e) => patchCfg({ enabled: e.target.checked })}
                            className="rounded accent-[var(--pf-pos)] cursor-pointer"
                          />
                          <span className="text-sm font-semibold text-[var(--pf-ink)] truncate">
                            {line.earnerName} Pay Owed
                          </span>
                        </label>
                        <span className="text-sm font-semibold text-[var(--pf-pos-ink)] tabular-nums shrink-0">
                          {fmtUsd(line.amountOwed)}
                        </span>
                      </div>

                      {isExcludedByScope && (
                        <div className="px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-muted)]">
                          Excluded because Account Scope is set to <strong className="text-[var(--pf-ink)]">{scopeOwnerLabel}</strong> (change in Taxes &amp; Years).
                        </div>
                      )}

                      {!isExcludedByScope && line.isStalePaycheck && (
                        <div className="px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-ochre-bg)] text-[11px] text-[var(--pf-ochre-ink)] flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Paycheck date ({line.effectiveLastPaycheckDate}) is outside the valid accrual window for {year.zakatDate} — $0 accrued.
                          </span>
                        </div>
                      )}

                      {line.detected ? (
                        <div className="px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos-bg)]/60 text-[11px] text-[var(--pf-pos-ink)] flex items-center justify-between gap-2">
                          <span className="truncate">
                            Auto-detected: {line.detected.lastPaycheckDate} ({fmtUsd(line.detected.paycheckAmount)})
                          </span>
                          <label className="inline-flex items-center gap-1 shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={isLocked || isExcludedByScope}
                              checked={cfg.useAutoDetect}
                              onChange={(e) =>
                                patchCfg(
                                  e.target.checked
                                    ? { useAutoDetect: true }
                                    : {
                                        useAutoDetect: false,
                                        lastPaycheckDate: line.detected!.lastPaycheckDate,
                                        paycheckAmount: line.detected!.paycheckAmount,
                                      }
                                )
                              }
                              className="rounded accent-[var(--pf-pos)]"
                            />
                            Use Auto
                          </label>
                        </div>
                      ) : (
                        <div className="text-[11px] text-[var(--pf-ink-muted)]">
                          No payroll transaction detected within 45 days before {year.zakatDate} — enter paycheck details manually below.
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                          <span>Last Paycheck Date</span>
                          <input
                            type="date"
                            disabled={isLocked || isExcludedByScope || (cfg.useAutoDetect && Boolean(line.detected))}
                            value={line.effectiveLastPaycheckDate}
                            onChange={(e) => patchCfg({ useAutoDetect: false, lastPaycheckDate: e.target.value })}
                            className={clsx(inputCls, 'w-full')}
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                          <span>Net Paycheck Amount ($)</span>
                          <DraftNumberInput
                            min={0}
                            disabled={isLocked || isExcludedByScope || (cfg.useAutoDetect && Boolean(line.detected))}
                            value={line.effectivePaycheckAmount}
                            placeholder="0.00"
                            ariaLabel={`${line.earnerName} net paycheck amount`}
                            onCommit={(next) =>
                              patchCfg({ useAutoDetect: false, paycheckAmount: Math.max(0, next ?? 0) })
                            }
                            className={clsx(inputCls, 'w-full text-right')}
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                          <span>Pay Period Lag Days</span>
                          <DraftNumberInput
                            showZero
                            min={0}
                            max={31}
                            disabled={isLocked || isExcludedByScope}
                            value={cfg.payLagDays}
                            ariaLabel={`${line.earnerName} pay period lag days`}
                            onCommit={(next) =>
                              patchCfg({ payLagDays: Math.max(0, Math.min(31, Math.round(next ?? 0))) })
                            }
                            className={clsx(inputCls, 'w-full text-right')}
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                          <span>Workdays / Paycheck</span>
                          <select
                            disabled={isLocked || isExcludedByScope}
                            value={selectedCadenceVal}
                            onChange={(e) => patchCfg({ workdaysPerPaycheck: Number(e.target.value) || 10 })}
                            className={clsx(inputCls, 'w-full')}
                          >
                            {!hasMatchingPreset && (
                              <option value={String(cfg.workdaysPerPaycheck)}>
                                Custom ({cfg.workdaysPerPaycheck}d)
                              </option>
                            )}
                            {PAY_CADENCE_PRESETS.map((p) => (
                              <option key={p.label} value={String(p.days)}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="pt-2 border-t border-[var(--pf-border)] flex items-center justify-between text-[11px] text-[var(--pf-ink-sec)] tabular-nums">
                        <span>
                          Days Owed ({line.accrualStartDate || '—'} → {year.zakatDate}):
                        </span>
                        <strong className="text-[var(--pf-ink)]">{line.daysOwed} workdays</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= TAB 3: GOLD & SILVER ================= */}
          {activeTab === 'metals' && (
            <div className="space-y-4">
              {/* Live Spot Price Bar */}
              <div className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <span className="text-[11px] text-[var(--pf-ink-muted)] block">Gold Spot (24K)</span>
                    <strong className="text-sm text-[var(--pf-ochre-ink)] tabular-nums">
                      {fmtUsd(calc.effectiveGoldPerGram)}/g
                    </strong>
                    <span className="text-[10.5px] text-[var(--pf-ink-muted)] ml-1.5 tabular-nums">
                      ({fmtUsd(calc.effectiveGoldPerGram * TROY_OUNCE_GRAMS, 0)}/oz)
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--pf-ink-muted)] block">Silver Spot (999)</span>
                    <strong className="text-sm text-[var(--pf-ink)] tabular-nums">
                      {fmtUsd(calc.effectiveSilverPerGram)}/g
                    </strong>
                    <span className="text-[10.5px] text-[var(--pf-ink-muted)] ml-1.5 tabular-nums">
                      ({fmtUsd(calc.effectiveSilverPerGram * TROY_OUNCE_GRAMS, 2)}/oz)
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--pf-ink-muted)] block">Source</span>
                    <span className="text-[11px] text-[var(--pf-ink-sec)]">
                      {isLocked
                        ? `Locked (${calc.spotSource})`
                        : calc.isGoldPriceOverridden || calc.isSilverPriceOverridden
                          ? 'Manual Override'
                          : spotPrices.source}
                      {!isLocked &&
                      spotPrices.stale &&
                      !(calc.isGoldPriceOverridden && calc.isSilverPriceOverridden)
                        ? ' (cached)'
                        : ''}
                    </span>
                  </div>
                </div>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={spotPrices.refresh}
                    disabled={spotPrices.isLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={clsx('w-3.5 h-3.5', spotPrices.isLoading && 'animate-spin')} />
                    Refresh Live Spot
                  </button>
                )}
              </div>

              {/* Optional Spot Price Overrides */}
              {!isLocked && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/25">
                    <span className="text-[var(--pf-ink-muted)]">Override Gold ($/g):</span>
                    <div className="flex items-center gap-1.5">
                      <DraftNumberInput
                        nullable
                        positiveOnly
                        min={0}
                        ariaLabel="Override Gold price per gram"
                        placeholder={spotPrices.goldPerGram.toFixed(2)}
                        value={year.spotPriceOverrides.goldPerGram}
                        onCommit={(next) =>
                          updateYear((yr) => ({
                            ...yr,
                            spotPriceOverrides: {
                              ...yr.spotPriceOverrides,
                              goldPerGram: next !== null && next > 0 ? next : null,
                            },
                          }))
                        }
                        className={clsx(inputCls, 'w-28 text-right')}
                      />
                      {year.spotPriceOverrides.goldPerGram !== null && (
                        <button
                          type="button"
                          onClick={() =>
                            updateYear((yr) => ({
                              ...yr,
                              spotPriceOverrides: { ...yr.spotPriceOverrides, goldPerGram: null },
                            }))
                          }
                          className="text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                        >
                          Live
                        </button>
                      )}
                    </div>
                  </label>
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/25">
                    <span className="text-[var(--pf-ink-muted)]">Override Silver ($/g):</span>
                    <div className="flex items-center gap-1.5">
                      <DraftNumberInput
                        nullable
                        positiveOnly
                        min={0}
                        ariaLabel="Override Silver price per gram"
                        placeholder={spotPrices.silverPerGram.toFixed(2)}
                        value={year.spotPriceOverrides.silverPerGram}
                        onCommit={(next) =>
                          updateYear((yr) => ({
                            ...yr,
                            spotPriceOverrides: {
                              ...yr.spotPriceOverrides,
                              silverPerGram: next !== null && next > 0 ? next : null,
                            },
                          }))
                        }
                        className={clsx(inputCls, 'w-28 text-right')}
                      />
                      {year.spotPriceOverrides.silverPerGram !== null && (
                        <button
                          type="button"
                          onClick={() =>
                            updateYear((yr) => ({
                              ...yr,
                              spotPriceOverrides: { ...yr.spotPriceOverrides, silverPerGram: null },
                            }))
                          }
                          className="text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                        >
                          Live
                        </button>
                      )}
                    </div>
                  </label>
                </div>
              )}

              {/* Gold Items */}
              <section className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--pf-ink)]">
                      {isLocked ? 'Gold Snapshot (Frozen at Lock)' : 'Gold Inventory (Carried Across Years)'}
                    </h3>
                    <p className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                      {calc.goldTotalGrams.toFixed(2)}g gross · {calc.goldPureGrams.toFixed(2)}g pure 24K ={' '}
                      <strong className="text-[var(--pf-ochre-ink)]">{fmtUsd(calc.goldTotal)}</strong>
                    </p>
                  </div>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveStore({
                          ...store,
                          goldItems: [...store.goldItems, { id: createId('au'), name: '', weightGrams: 0, karat: 24 }],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Gold
                    </button>
                  )}
                </div>

                {isLocked ? (
                  calc.goldLines.length === 0 ? (
                    <p className="text-xs text-[var(--pf-ink-muted)] italic">No gold items captured in this locked snapshot.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {calc.goldLines.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)]/50 border border-[var(--pf-border)] text-xs tabular-nums"
                        >
                          <span className="truncate text-[var(--pf-ink)] font-medium">
                            {item.name} <span className="text-[var(--pf-ink-muted)] font-normal">({item.weightGrams}g · {item.purityLabel})</span>
                          </span>
                          <span className="font-semibold text-[var(--pf-ink)] shrink-0">{fmtUsd(item.worth)}</span>
                        </div>
                      ))}
                    </div>
                  )
                ) : store.goldItems.length === 0 ? (
                  <p className="text-xs text-[var(--pf-ink-muted)] italic">No gold items tracked yet.</p>
                ) : (
                  <div className="space-y-2">
                    {store.goldItems.map((item, idx) => {
                      const computed = calc.goldLines[idx];
                      return (
                        <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            placeholder="Jewelry / Coin / Bar"
                            value={item.name}
                            onChange={(e) =>
                              onSaveStore({
                                ...store,
                                goldItems: store.goldItems.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x)),
                              })
                            }
                            className={clsx(inputCls, 'col-span-4')}
                          />
                          <DraftNumberInput
                            min={0}
                            placeholder="Grams"
                            ariaLabel={`Gold weight in grams for ${item.name || 'item'}`}
                            value={item.weightGrams}
                            onCommit={(next) =>
                              onSaveStore({
                                ...store,
                                goldItems: store.goldItems.map((x) =>
                                  x.id === item.id ? { ...x, weightGrams: Math.max(0, next ?? 0) } : x
                                ),
                              })
                            }
                            className={clsx(inputCls, 'col-span-2 text-right')}
                          />
                          <select
                            aria-label="Gold karat"
                            value={item.karat}
                            onChange={(e) =>
                              onSaveStore({
                                ...store,
                                goldItems: store.goldItems.map((x) =>
                                  x.id === item.id ? { ...x, karat: Number(e.target.value) as GoldKarat } : x
                                ),
                              })
                            }
                            className={clsx(inputCls, 'col-span-2')}
                          >
                            {GOLD_KARATS.map((k) => (
                              <option key={k} value={k}>
                                {k}K
                              </option>
                            ))}
                          </select>
                          <span className="col-span-3 text-right text-xs font-semibold tabular-nums text-[var(--pf-ink)]">
                            {fmtUsd(computed?.worth ?? 0)}
                          </span>
                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              aria-label="Remove gold item"
                              onClick={() =>
                                onSaveStore({
                                  ...store,
                                  goldItems: store.goldItems.filter((x) => x.id !== item.id),
                                })
                              }
                              className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Silver Items */}
              <section className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--pf-ink)]">
                      {isLocked ? 'Silver Snapshot (Frozen at Lock)' : 'Silver Inventory (Carried Across Years)'}
                    </h3>
                    <p className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums">
                      {calc.silverTotalGrams.toFixed(2)}g gross · {calc.silverPureGrams.toFixed(2)}g pure ={' '}
                      <strong className="text-[var(--pf-ink)]">{fmtUsd(calc.silverTotal)}</strong>
                    </p>
                  </div>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveStore({
                          ...store,
                          silverItems: [...store.silverItems, { id: createId('ag'), name: '', weightGrams: 0, fineness: 999 }],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Silver
                    </button>
                  )}
                </div>

                {isLocked ? (
                  calc.silverLines.length === 0 ? (
                    <p className="text-xs text-[var(--pf-ink-muted)] italic">No silver items captured in this locked snapshot.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {calc.silverLines.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)]/50 border border-[var(--pf-border)] text-xs tabular-nums"
                        >
                          <span className="truncate text-[var(--pf-ink)] font-medium">
                            {item.name} <span className="text-[var(--pf-ink-muted)] font-normal">({item.weightGrams}g · {item.purityLabel})</span>
                          </span>
                          <span className="font-semibold text-[var(--pf-ink)] shrink-0">{fmtUsd(item.worth)}</span>
                        </div>
                      ))}
                    </div>
                  )
                ) : store.silverItems.length === 0 ? (
                  <p className="text-xs text-[var(--pf-ink-muted)] italic">No silver items tracked yet.</p>
                ) : (
                  <div className="space-y-2">
                    {store.silverItems.map((item, idx) => {
                      const computed = calc.silverLines[idx];
                      return (
                        <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            placeholder="Ring / Coin / Bar"
                            value={item.name}
                            onChange={(e) =>
                              onSaveStore({
                                ...store,
                                silverItems: store.silverItems.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x)),
                              })
                            }
                            className={clsx(inputCls, 'col-span-4')}
                          />
                          <DraftNumberInput
                            min={0}
                            placeholder="Grams"
                            ariaLabel={`Silver weight in grams for ${item.name || 'item'}`}
                            value={item.weightGrams}
                            onCommit={(next) =>
                              onSaveStore({
                                ...store,
                                silverItems: store.silverItems.map((x) =>
                                  x.id === item.id ? { ...x, weightGrams: Math.max(0, next ?? 0) } : x
                                ),
                              })
                            }
                            className={clsx(inputCls, 'col-span-2 text-right')}
                          />
                          <select
                            aria-label="Silver fineness"
                            value={item.fineness}
                            onChange={(e) =>
                              onSaveStore({
                                ...store,
                                silverItems: store.silverItems.map((x) =>
                                  x.id === item.id ? { ...x, fineness: Number(e.target.value) as SilverFineness } : x
                                ),
                              })
                            }
                            className={clsx(inputCls, 'col-span-2')}
                          >
                            <option value={999}>999 Fine</option>
                            <option value={925}>925 Sterling</option>
                          </select>
                          <span className="col-span-3 text-right text-xs font-semibold tabular-nums text-[var(--pf-ink)]">
                            {fmtUsd(computed?.worth ?? 0)}
                          </span>
                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              aria-label="Remove silver item"
                              onClick={() =>
                                onSaveStore({
                                  ...store,
                                  silverItems: store.silverItems.filter((x) => x.id !== item.id),
                                })
                              }
                              className="p-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ================= TAB 4: DISTRIBUTIONS & VERIFICATION ================= */}
          {activeTab === 'distributions' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-[11px] text-[var(--pf-ink-muted)] block uppercase font-medium">
                    Target to Distribute (CEILING $50 + Extra Float)
                  </span>
                  <div className="text-lg font-semibold text-[var(--pf-pos-ink)] tabular-nums">
                    {fmtUsd(calc.totalTargetToDistribute, 0)}
                    <span className="text-xs font-normal text-[var(--pf-ink-muted)] ml-2">
                      {calc.roundedZakatBase > 0
                        ? `(${fmtUsd(calc.roundedZakatBase, 0)} base + $${calc.extraFloat} float · exact ${fmtUsd(calc.zakatOwed)})`
                        : `($0 base · below Nisab · exact ${fmtUsd(calc.zakatOwed)})`}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[var(--pf-ink-muted)]">Extra Float:</span>
                  <SegmentedPillControl
                    options={ZAKAT_EXTRA_FLOAT_OPTIONS.map((v) => ({
                      id: String(v),
                      label: `$${v}`,
                      disabled: isLocked,
                    }))}
                    value={String(calc.extraFloat)}
                    onChange={(val) => {
                      if (isLocked) return;
                      updateYear((yr) => ({ ...yr, extraFloat: Number(val) as ZakatExtraFloat }));
                    }}
                    ariaLabel="Extra float amount"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                    Recipients &amp; Distribution Check-Off ({calc.checkedCount}/{calc.totalDistributionsCount} Sent)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateYear((yr) => ({
                        ...yr,
                        distributions: [
                          ...yr.distributions,
                          { id: createId('dist'), recipient: '', amount: 0, distributed: false },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Recipient
                  </button>
                </div>

                {year.distributions.length === 0 ? (
                  <div className="p-4 rounded-[var(--pf-radius-btn)] border border-dashed border-[var(--pf-border)] text-center text-xs text-[var(--pf-ink-muted)]">
                    No distribution recipients yet. Add recipients above and check them off as you distribute your Zakat.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {year.distributions.map((dist) => (
                      <div
                        key={dist.id}
                        className={clsx(
                          'p-2.5 rounded-[var(--pf-radius-btn)] border flex flex-wrap sm:flex-nowrap items-center gap-2 transition-colors',
                          dist.distributed
                            ? 'bg-[var(--pf-pos-bg)]/35 border-[var(--pf-pos)]/35'
                            : 'bg-[var(--pf-surface-alt)]/30 border-[var(--pf-border)]'
                        )}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Mark ${dist.recipient || 'recipient'} distributed`}
                          checked={dist.distributed}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              distributions: yr.distributions.map((x) =>
                                x.id === dist.id
                                  ? {
                                      ...x,
                                      distributed: e.target.checked,
                                      distributedDate: e.target.checked ? getTodayIsoDate() : undefined,
                                    }
                                  : x
                              ),
                            }))
                          }
                          className="w-4 h-4 rounded accent-[var(--pf-pos)] cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          placeholder="Recipient / Charity / Family"
                          value={dist.recipient}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              distributions: yr.distributions.map((x) =>
                                x.id === dist.id ? { ...x, recipient: e.target.value } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'flex-1 min-w-[140px]', dist.distributed && 'line-through opacity-75')}
                        />
                        <DraftNumberInput
                          min={0}
                          placeholder="Amount $"
                          ariaLabel={`Distribution amount for ${dist.recipient || 'recipient'}`}
                          value={dist.amount}
                          onCommit={(next) =>
                            updateYear((yr) => ({
                              ...yr,
                              distributions: yr.distributions.map((x) =>
                                x.id === dist.id ? { ...x, amount: Math.max(0, next ?? 0) } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'w-28 text-right')}
                        />
                        <button
                          type="button"
                          aria-label="Delete recipient"
                          onClick={() =>
                            updateYear((yr) => ({
                              ...yr,
                              distributions: yr.distributions.filter((x) => x.id !== dist.id),
                            }))
                          }
                          className="p-1.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Verification Footer Directly Underneath */}
                <div className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border-strong)] bg-[var(--pf-surface-alt)]/50 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--pf-ink-sec)] font-medium">
                      Remaining Unallocated (Target − Planned)
                    </span>
                    <span
                      className={clsx(
                        'font-semibold text-sm',
                        Math.abs(calc.remainingUnallocated) < 0.005
                          ? 'text-[var(--pf-pos-ink)]'
                          : calc.remainingUnallocated > 0
                            ? 'text-[var(--pf-ochre-ink)]'
                            : 'text-[var(--pf-neg-ink)]'
                      )}
                    >
                      {fmtUsdSmart(calc.remainingUnallocated)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:border-l sm:border-[var(--pf-border)] sm:pl-3">
                    <span className="text-[var(--pf-ink-sec)] font-medium">
                      Remaining to Send (Target − Checked)
                    </span>
                    <span
                      className={clsx(
                        'font-semibold text-sm',
                        calc.remainingToDistribute < 0.005 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]'
                      )}
                    >
                      {fmtUsdSmart(calc.remainingToDistribute)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 5: TAXES, FIQH & YEARS ================= */}
          {activeTab === 'settings' && (
            <div className="space-y-5">
              {/* Multi-Year Snapshots */}
              <section className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                      Zakat Years &amp; Historical Snapshots
                    </h3>
                    <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                      Lock completed years so future balance changes never overwrite past calculations. Gold/Silver, tax rates, manual accounts, and recipient names carry forward automatically.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleToggleLock}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] cursor-pointer"
                    >
                      {isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {isLocked ? 'Unlock Snapshot' : 'Lock Year Snapshot'}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenPastYear}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Log Past Year
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenNewYear}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> New Year
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {yearKeys.map((yk) => {
                    const yRec = store.years[yk];
                    const active = yk === store.activeYearId;
                    return (
                      <div
                        key={yk}
                        className={clsx(
                          'inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full text-xs border',
                          active
                            ? 'bg-[var(--pf-surface)] border-[var(--pf-border-strong)] text-[var(--pf-ink)] font-semibold'
                            : 'bg-[var(--pf-surface-alt)] border-[var(--pf-border)] text-[var(--pf-ink-muted)]'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSaveStore({ ...store, activeYearId: yk })}
                          className="inline-flex items-center gap-1 cursor-pointer"
                        >
                          {yRec.status === 'locked' && <Lock className="w-3 h-3 text-[var(--pf-ochre-ink)]" />}
                          <span>{yRec.label}</span>
                        </button>
                        {yearKeys.length > 1 && (
                          confirmingDeleteYearId === yk ? (
                            <span className="inline-flex items-center gap-1 ml-0.5">
                              <button
                                type="button"
                                aria-label={`Confirm delete year ${yRec.label}`}
                                onClick={() => handleDeleteYear(yk)}
                                className="px-1.5 py-0.5 rounded-full bg-[var(--pf-neg)] text-[var(--pf-on-neg)] text-[10px] font-semibold cursor-pointer"
                              >
                                Delete?
                              </button>
                              <button
                                type="button"
                                aria-label={`Cancel deleting year ${yRec.label}`}
                                onClick={() => setConfirmingDeleteYearId(null)}
                                className="p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Delete year ${yRec.label}`}
                              onClick={() => setConfirmingDeleteYearId(yk)}
                              className="p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>

                {newYearOpen && (
                  <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] space-y-2">
                    <div className="flex flex-wrap items-end gap-2.5">
                      <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                        <span>Year Label</span>
                        <input
                          type="text"
                          value={newYearLabel}
                          onChange={(e) => {
                            setNewYearLabel(e.target.value);
                            setNewYearError(null);
                          }}
                          className={clsx(inputCls, 'w-32')}
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                        <span>Zakat Date (Next Lunar Anniversary)</span>
                        <input
                          type="date"
                          value={newYearDate}
                          onChange={(e) => setNewYearDate(e.target.value)}
                          className={clsx(inputCls, 'w-44')}
                        />
                      </label>
                      <span className="text-[11px] text-[var(--pf-pos-ink)] pb-2">
                        {formatHijriDate(newYearDate)}
                      </span>
                      <div className="flex items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setNewYearOpen(false);
                            setNewYearError(null);
                          }}
                          className="px-2.5 py-1.5 rounded-full text-xs text-[var(--pf-ink-muted)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleCreateNewYear}
                          className="px-3 py-1.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-xs font-semibold cursor-pointer"
                        >
                          Create Year
                        </button>
                      </div>
                    </div>
                    {newYearError && (
                      <div className="text-[11px] text-[var(--pf-neg-ink)] flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{newYearError}</span>
                      </div>
                    )}
                  </div>
                )}

                {pastYearOpen && (
                  <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] space-y-2.5">
                    <div className="text-xs font-semibold text-[var(--pf-ink)]">
                      Log Completed Past Year (Saves Locked to Zakat History)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                        <span>Year Label</span>
                        <input
                          type="text"
                          placeholder="2025"
                          value={pastYearLabel}
                          onChange={(e) => {
                            setPastYearLabel(e.target.value);
                            setPastYearConflictId(null);
                          }}
                          className={clsx(inputCls, 'w-full')}
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                        <span>Zakat Date</span>
                        <input
                          type="date"
                          value={pastYearDate}
                          onChange={(e) => setPastYearDate(e.target.value)}
                          className={clsx(inputCls, 'w-full')}
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                        <span>Net Zakatable Wealth ($)</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="Optional"
                          value={pastYearNetWealth}
                          onChange={(e) => {
                            if (e.target.value === '' || /^\d*\.?\d*$/.test(e.target.value)) {
                              setPastYearNetWealth(e.target.value);
                            }
                          }}
                          className={clsx(inputCls, 'w-full text-right')}
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                        <span>Total Zakat Paid ($)</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="e.g. 11100"
                          value={pastYearPaid}
                          onChange={(e) => {
                            if (e.target.value === '' || /^\d*\.?\d*$/.test(e.target.value)) {
                              setPastYearPaid(e.target.value);
                            }
                          }}
                          className={clsx(inputCls, 'w-full text-right')}
                        />
                      </label>
                    </div>
                    {pastYearConflictId && (
                      <div className="px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-ochre-bg)] text-[11px] text-[var(--pf-ochre-ink)] flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Year <strong>&ldquo;{pastYearConflictId}&rdquo;</strong> already exists. Change the label or confirm to replace it.
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSavePastYear(true)}
                          className="px-2.5 py-1 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-neg-ink)] font-semibold text-[11px] cursor-pointer shrink-0"
                        >
                          Overwrite &ldquo;{pastYearConflictId}&rdquo;
                        </button>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Optional note / recipients summary"
                        value={pastYearNote}
                        onChange={(e) => setPastYearNote(e.target.value)}
                        className={clsx(inputCls, 'flex-1 min-w-[180px]')}
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setPastYearOpen(false);
                            setPastYearConflictId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-full text-xs text-[var(--pf-ink-muted)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSavePastYear(false)}
                          className="px-3 py-1.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-xs font-semibold cursor-pointer"
                        >
                          Save to History
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Date, Lunar Anniversary, Nisab & Scope */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pf-ink)]">
                      <Calendar className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
                      Lunar Zakat Day &amp; Calculation Date
                    </div>
                    {calc.lunarAnniversary?.nextOccurrence && (
                      <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] tabular-nums shrink-0">
                        {calc.lunarAnniversary.nextOccurrence.daysUntil === 0
                          ? 'Due today'
                          : `In ${calc.lunarAnniversary.nextOccurrence.daysUntil}d`}
                      </span>
                    )}
                  </div>

                  {/* Configurable Recurring Lunar Zakat Day (e.g. 20th of Ramadan) */}
                  <div className="p-2.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border)] space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-[var(--pf-ink-sec)]">Annual Lunar Pay Day (Hijri Hawl)</span>
                      {calc.lunarAnniversary && (
                        <span className="font-semibold text-[var(--pf-pos-ink)]">
                          {calc.lunarAnniversary.label}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <select
                        aria-label="Lunar Zakat Hijri day"
                        value={store.lunarZakatDay?.day ?? 20}
                        onChange={(e) => {
                          const day = Math.max(1, Math.min(30, Number(e.target.value) || 20));
                          const month = store.lunarZakatDay?.month ?? 9;
                          const nextLunar = { month, day };
                          const parsedYr = Number((year.zakatDate || year.yearId).slice(0, 4));
                          const resolved =
                            !isLocked && Number.isFinite(parsedYr) && parsedYr >= 1900
                              ? resolveLunarDayForGregorianYear(nextLunar, parsedYr)?.gregorianDate
                              : null;
                          onSaveStore({
                            ...store,
                            lunarZakatDay: nextLunar,
                            years: resolved
                              ? { ...store.years, [year.yearId]: { ...year, zakatDate: resolved } }
                              : store.years,
                          });
                        }}
                        className={clsx(inputCls, 'col-span-4')}
                      >
                        {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>
                            Day {d}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Lunar Zakat Hijri month"
                        value={store.lunarZakatDay?.month ?? 9}
                        onChange={(e) => {
                          const month = Math.max(1, Math.min(12, Number(e.target.value) || 9));
                          const day = store.lunarZakatDay?.day ?? 20;
                          const nextLunar = { month, day };
                          const parsedYr = Number((year.zakatDate || year.yearId).slice(0, 4));
                          const resolved =
                            !isLocked && Number.isFinite(parsedYr) && parsedYr >= 1900
                              ? resolveLunarDayForGregorianYear(nextLunar, parsedYr)?.gregorianDate
                              : null;
                          onSaveStore({
                            ...store,
                            lunarZakatDay: nextLunar,
                            years: resolved
                              ? { ...store.years, [year.yearId]: { ...year, zakatDate: resolved } }
                              : store.years,
                          });
                        }}
                        className={clsx(inputCls, 'col-span-8')}
                      >
                        {HIJRI_MONTHS.map((m) => (
                          <option key={m.month} value={m.month}>
                            {m.month}. {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {calc.lunarAnniversary && calc.lunarAnniversary.upcomingOccurrences.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums">
                        <span>Upcoming:</span>
                        {calc.lunarAnniversary.upcomingOccurrences.map((occ) => (
                          <span
                            key={occ.gregorianDate}
                            className="px-1.5 py-0.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)]"
                            title={occ.hijriLabel}
                          >
                            {occ.gregorianDate} ({occ.hijriYear} AH)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <label className="block space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                    <div className="flex items-center justify-between gap-2">
                      <span>Active Year Date (drives NETWORKDAYS pay accrual)</span>
                      {!isLocked &&
                        calc.lunarAnniversary?.activeYearResolvedDate &&
                        !calc.lunarAnniversary.activeDateMatchesLunarDay && (
                          <button
                            type="button"
                            onClick={() =>
                              updateYear((yr) => ({
                                ...yr,
                                zakatDate: calc.lunarAnniversary!.activeYearResolvedDate!,
                              }))
                            }
                            className="text-[10.5px] font-semibold text-[var(--pf-pos-ink)] hover:underline cursor-pointer shrink-0"
                          >
                            Snap to {calc.lunarAnniversary.activeYearResolvedDate}
                          </button>
                        )}
                    </div>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={year.zakatDate}
                      onChange={(e) => {
                        if (isLocked) return;
                        updateYear((yr) => ({ ...yr, zakatDate: e.target.value }));
                      }}
                      className={clsx(inputCls, 'w-full')}
                    />
                  </label>
                  {calc.hijriDate && (
                    <div className="text-[11px] text-[var(--pf-pos-ink)] flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Active Hijri Date: <strong>{calc.hijriDate}</strong>
                      </span>
                      <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)]">
                        2.5% Lunar
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--pf-ink)]">Nisab &amp; Household Scope</div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">Nisab Metal</span>
                    <SegmentedPillControl
                      options={[
                        { id: 'gold' as const, label: `Gold (${fmtUsd(calc.goldNisabValue, 0)})`, disabled: isLocked },
                        { id: 'silver' as const, label: `Silver (${fmtUsd(calc.silverNisabValue, 0)})`, disabled: isLocked },
                      ]}
                      value={effectiveNisabStandard}
                      onChange={(val) => {
                        if (isLocked) return;
                        onSaveStore({ ...store, nisabStandard: val });
                      }}
                      ariaLabel="Nisab metal standard"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">Nisab Grams</span>
                    <SegmentedPillControl
                      options={[
                        { id: 'standard' as const, label: 'Standard (85g / 595g)', disabled: isLocked },
                        { id: 'hanafi' as const, label: 'Hanafi (87.48g / 612.36g)', disabled: isLocked },
                      ]}
                      value={effectiveNisabWeightStandard}
                      onChange={(val) => {
                        if (isLocked) return;
                        onSaveStore({ ...store, nisabWeightStandard: val });
                      }}
                      ariaLabel="Nisab weight standard"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">Account Scope</span>
                    <SegmentedPillControl
                      options={[
                        { id: 'all' as const, label: 'Household', disabled: isLocked },
                        { id: 'primary' as const, label: calc.payOwedLines[0].earnerName, disabled: isLocked },
                        { id: 'partner' as const, label: calc.payOwedLines[1].earnerName, disabled: isLocked },
                      ]}
                      value={year.ownerScope}
                      onChange={(val) => {
                        if (isLocked) return;
                        updateYear((yr) => ({ ...yr, ownerScope: val }));
                      }}
                      ariaLabel="Household scope"
                    />
                  </div>
                </div>
              </section>

              {/* Tax & Penalty Rates */}
              <section className="p-3.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                      Tax &amp; Early Withdrawal Rates (%)
                    </h3>
                    <p className="text-[11px] text-[var(--pf-ink-muted)]">
                      Applied additively per IRS/State rules to included retirement accounts &amp; positive taxable capital gains.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      if (isLocked) return;
                      onSaveStore({ ...store, taxRates: { ...DEFAULT_ZAKAT_TAX_RATES } });
                    }}
                    className="text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Reset defaults
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(
                    [
                      ['earlyWithdrawal', 'Early Withdrawal Penalty (%)'],
                      ['incomeFederal', 'Income Tax — Federal (%)'],
                      ['incomeState', 'Income Tax — State (%)'],
                      ['capGainsFederal', 'Cap Gains — Federal (%)'],
                      ['capGainsState', 'Cap Gains — State (%)'],
                      ['hsaEarlyPenalty', 'HSA Non-Medical Penalty (%)'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                      <span>{label}</span>
                      <DraftNumberInput
                        showZero
                        min={0}
                        max={100}
                        disabled={isLocked}
                        ariaLabel={label}
                        value={Number((store.taxRates[field] * 100).toFixed(2))}
                        onCommit={(next) => {
                          if (isLocked) return;
                          const pct = Math.max(0, Math.min(100, next ?? 0));
                          onSaveStore({
                            ...store,
                            taxRates: { ...store.taxRates, [field]: pct / 100 },
                          });
                        }}
                        className={clsx(inputCls, 'w-full text-right')}
                      />
                    </label>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--pf-border)]/70 text-[11px] text-[var(--pf-ink-muted)]">
                  <span>
                    Combined Cap Gains rate:{' '}
                    <strong className="text-[var(--pf-ink)] tabular-nums">
                      {((store.taxRates.capGainsFederal + store.taxRates.capGainsState) * 100).toFixed(1)}%
                    </strong>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>Federal LTCG presets:</span>
                    {(
                      [
                        { label: '15%', rate: 0.15 },
                        { label: '18.8% (+NIIT)', rate: 0.188 },
                        { label: '23.8% (20%+NIIT)', rate: 0.238 },
                      ] as const
                    ).map((preset) => {
                      const isActive = Math.abs(store.taxRates.capGainsFederal - preset.rate) < 0.0005;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          disabled={isLocked}
                          onClick={() => {
                            if (isLocked) return;
                            onSaveStore({
                              ...store,
                              taxRates: { ...store.taxRates, capGainsFederal: preset.rate },
                            });
                          }}
                          className={clsx(
                            'px-2 py-0.5 rounded-full border text-[10.5px] font-medium cursor-pointer transition-colors tabular-nums disabled:opacity-40 disabled:cursor-not-allowed',
                            isActive
                              ? 'bg-[var(--pf-active-bg)] border-[var(--pf-border-strong)] text-[var(--pf-ink)]'
                              : 'bg-[var(--pf-surface)] border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                          )}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Export */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--pf-border)]">
                <span className="text-[11px] text-[var(--pf-ink-muted)]">
                  All Zakat data is stored strictly locally in your SQLite database.
                </span>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Year JSON
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[var(--pf-ink-sec)] tabular-nums truncate">
            Target: <strong className="text-[var(--pf-pos-ink)]">{fmtUsd(calc.totalTargetToDistribute, 0)}</strong>
            {' · '}Unallocated:{' '}
            <strong
              className={
                Math.abs(calc.remainingUnallocated) < 0.005
                  ? 'text-[var(--pf-pos-ink)]'
                  : calc.remainingUnallocated > 0
                    ? 'text-[var(--pf-ochre-ink)]'
                    : 'text-[var(--pf-neg-ink)]'
              }
            >
              {fmtUsdSmart(calc.remainingUnallocated)}
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-full bg-[var(--pf-ink)] text-[var(--pf-canvas)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
