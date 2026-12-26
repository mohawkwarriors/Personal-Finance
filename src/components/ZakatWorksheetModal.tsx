import React, { useState } from 'react';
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
} from 'lucide-react';
import { useModalBehavior } from '../hooks/useModalBehavior';
import {
  ZAKAT_EXTRA_FLOAT_OPTIONS,
  DEFAULT_ZAKAT_TAX_RATES,
  createHistoricalZakatYear,
  createId,
  createNewZakatYear,
  getActiveYearRecord,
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
  spotPrices: ZakatSpotPrices & { isLoading: boolean; refresh: () => void };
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
  const abs = Math.abs(v);
  const str = abs.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return v < 0 ? `-$${str}` : `$${str}`;
}

export const ZakatWorksheetModal: React.FC<ZakatWorksheetModalProps> = ({
  isOpen,
  initialTab = 'accounts',
  onClose,
  store,
  onSaveStore,
  calc,
  spotPrices,
}) => {
  const [activeTab, setActiveTab] = useState<ZakatWorksheetTab>(initialTab);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmingDeleteYearId, setConfirmingDeleteYearId] = useState<string | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);
  const [newYearOpen, setNewYearOpen] = useState(false);
  const [newYearLabel, setNewYearLabel] = useState('');
  const [newYearDate, setNewYearDate] = useState('');
  const [pastYearOpen, setPastYearOpen] = useState(false);
  const [pastYearLabel, setPastYearLabel] = useState('');
  const [pastYearDate, setPastYearDate] = useState('');
  const [pastYearNetWealth, setPastYearNetWealth] = useState('');
  const [pastYearPaid, setPastYearPaid] = useState('');
  const [pastYearNote, setPastYearNote] = useState('');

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

  const modalRef = useModalBehavior(isOpen, onClose);
  if (!isOpen || typeof document === 'undefined') return null;

  const year = getActiveYearRecord(store);
  const isLocked = calc.isLocked;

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
      const snapshot = createLockedSnapshot(calc, spotPrices);
      updateYear((yr) => ({ ...yr, status: 'locked', lockedSnapshot: snapshot }));
    }
  };

  const handleOpenNewYear = () => {
    const suggestedDate = suggestNextHijriZakatDate(year.zakatDate, store.lunarZakatDay);
    const suggestedYear = suggestedDate.slice(0, 4);
    const uniqueLabel = store.years[suggestedYear] ? `${suggestedYear} (${suggestedDate.slice(5)})` : suggestedYear;
    setNewYearLabel(uniqueLabel);
    setNewYearDate(suggestedDate);
    setPastYearOpen(false);
    setNewYearOpen(true);
  };

  const handleOpenPastYear = () => {
    const existingNums = Object.keys(store.years)
      .map((k) => Number(k.slice(0, 4)))
      .filter((n) => Number.isFinite(n));
    const prevYr = (existingNums.length > 0 ? Math.min(...existingNums) : new Date().getFullYear()) - 1;
    const lunar = store.lunarZakatDay || { month: 9, day: 20 };
    const resolvedDate = resolveLunarDayForGregorianYear(lunar, prevYr)?.gregorianDate || `${prevYr}-03-20`;
    setPastYearLabel(String(prevYr));
    setPastYearDate(resolvedDate);
    setPastYearNetWealth('');
    setPastYearPaid('');
    setPastYearNote('');
    setNewYearOpen(false);
    setPastYearOpen(true);
  };

  const handleSavePastYear = () => {
    if (!pastYearLabel.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(pastYearDate)) return;
    const netWealth = Math.max(0, Number(pastYearNetWealth) || 0);
    const paid = Math.max(0, Number(pastYearPaid) || 0);
    if (netWealth === 0 && paid === 0) return;
    const nextStore = createHistoricalZakatYear(store, {
      yearId: pastYearLabel.trim(),
      zakatDate: pastYearDate,
      netZakatableWealth: netWealth,
      zakatPaid: paid,
      recipientSummary: pastYearNote.trim() || `${pastYearLabel.trim()} Zakat Distributed`,
    });
    onSaveStore(nextStore);
    setPastYearOpen(false);
  };

  const handleCreateNewYear = () => {
    if (!newYearLabel.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(newYearDate)) return;
    const nextStore = createNewZakatYear(store, newYearLabel.trim(), newYearDate);
    onSaveStore(nextStore);
    setNewYearOpen(false);
  };

  const handleDeleteYear = (targetYearId: string) => {
    const keys = Object.keys(store.years);
    if (keys.length <= 1) return;
    const nextYears = { ...store.years };
    delete nextYears[targetYearId];
    const nextActive = Object.keys(nextYears).sort().reverse()[0];
    setConfirmingDeleteYearId(null);
    onSaveStore({
      ...store,
      activeYearId: nextActive,
      years: nextYears,
    });
  };

  const handleCopyMarkdownSummary = () => {
    const lines = [
      `# Zakat Calculation — ${year.label} (${calc.zakatDate}${calc.hijriDate ? ` / ${calc.hijriDate}` : ''})`,
      `Status: ${isLocked ? 'Locked Snapshot' : 'Live'}`,
      ``,
      `## Zakatable Wealth`,
      `- Savings (Net): ${fmtUsd(calc.savingsNet)}`,
      `- Retirement (After-Tax/Penalty): ${fmtUsd(calc.retirementNet)} (Gross ${fmtUsd(calc.retirementGross)}, Deductions -${fmtUsd(calc.retirementTaxDeduction)})`,
      `- Stocks & Investments (After Cap-Gains Tax): ${fmtUsd(calc.stocksNet)} (Gross ${fmtUsd(calc.stocksGross)}, Cap Gains ${fmtUsd(calc.totalCapitalGains)}, Tax -${fmtUsd(calc.capGainsTaxDeduction)})`,
      `- Gold & Silver: ${fmtUsd(calc.goldSilverTotal)} (Gold ${calc.goldPureGrams.toFixed(2)}g pure @ ${fmtUsd(calc.effectiveGoldPerGram)}/g; Silver ${calc.silverPureGrams.toFixed(2)}g pure @ ${fmtUsd(calc.effectiveSilverPerGram)}/g)`,
      `- **Net Zakatable Wealth**: ${fmtUsd(calc.netZakatableWealth)}`,
      ``,
      `## Zakat Due`,
      `- Nisab (${store.nisabStandard === 'gold' ? `${calc.goldNisabGrams}g Gold` : `${calc.silverNisabGrams}g Silver`}): ${fmtUsd(calc.nisabThreshold)} (${calc.isNisabMet ? 'Met' : 'Below Nisab'})`,
      `- Exact Zakat Owed (2.5%): ${fmtUsd(calc.zakatOwed)}`,
      `- Rounded Base (CEILING $50): ${fmtUsd(calc.roundedZakatBase, 0)}`,
      `- Extra Float: +${fmtUsd(calc.extraFloat, 0)}`,
      `- **Total Target to Distribute**: ${fmtUsd(calc.totalTargetToDistribute, 0)}`,
      ``,
      `## Distributions`,
      ...year.distributions.map(
        (d) => `- [${d.distributed ? 'x' : ' '}] ${d.recipient || 'Recipient'}: ${fmtUsd(d.amount, 0)}`
      ),
      `- Planned Total: ${fmtUsd(calc.plannedTotal, 0)} | Remaining Unallocated: ${fmtUsd(calc.remainingUnallocated, 0)}`,
      `- Distributed (Checked): ${fmtUsd(calc.distributedTotal, 0)} | Remaining to Send: ${fmtUsd(calc.remainingToDistribute, 0)}`,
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

  const yearKeys = Object.keys(store.years).sort().reverse();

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
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                    Synced Bank Accounts ({bankAccounts.length})
                  </h3>
                  <span className="text-xs font-semibold text-[var(--pf-ink)] tabular-nums">
                    Total: {fmtUsd(calc.bankTotal)}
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
                              <div className="text-xs font-medium text-[var(--pf-ink)] truncate">{acc.name}</div>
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

              {/* Synced Investments & Capital Gains */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                    Synced Investments &amp; Capital Gains ({investmentAccounts.length})
                  </h3>
                  <span className="text-xs text-[var(--pf-ink-sec)] tabular-nums">
                    Gross {fmtUsd(calc.stocksGross)} − Tax {fmtUsd(calc.capGainsTaxDeduction + calc.investmentOtherDeduction)} ={' '}
                    <strong className="text-[var(--pf-pos-ink)]">{fmtUsd(calc.stocksNet)}</strong>
                  </span>
                </div>
                {investmentAccounts.length === 0 ? (
                  <p className="text-xs text-[var(--pf-ink-muted)] italic">No synced taxable brokerage / HSA accounts.</p>
                ) : (
                  <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[var(--pf-radius-btn)] overflow-hidden">
                    {investmentAccounts.map((acc) => (
                      <div key={acc.id} className="px-3 py-2.5 bg-[var(--pf-surface-alt)]/35 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{acc.name}</span>
                              {acc.needsReview && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] shrink-0">
                                  Review
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-[var(--pf-ink-muted)]">
                              Balance: {fmtUsd(acc.rawBalance)}
                              {acc.rule === 'taxable_investment' && (
                                <>
                                  {' · '}
                                  {acc.hasHoldingsCostBasis && !acc.isCapitalGainOverridden
                                    ? `Auto gain from holdings: ${fmtUsd(acc.autoCapitalGain)}`
                                    : acc.isCapitalGainOverridden
                                      ? `Manual gain override`
                                      : 'No cost basis reported'}
                                </>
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

                        {acc.rule === 'taxable_investment' && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--pf-border)]/60">
                            <span className="text-[11px] text-[var(--pf-ink-muted)]">
                              Unrealized Capital Gain (signed; clear to use holdings auto):
                            </span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="any"
                                disabled={isLocked}
                                placeholder={acc.hasHoldingsCostBasis ? acc.autoCapitalGain.toFixed(2) : '0.00'}
                                value={
                                  year.capitalGainOverrides[acc.id] !== undefined && year.capitalGainOverrides[acc.id] !== null
                                    ? String(year.capitalGainOverrides[acc.id])
                                    : ''
                                }
                                onChange={(e) => {
                                  const val = e.target.value.trim();
                                  const num = val === '' ? null : Number(val);
                                  const nextGain = num !== null && Number.isFinite(num) ? num : null;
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
                                        capitalGainOverrides: {
                                          ...year.capitalGainOverrides,
                                          [acc.id]: nextGain,
                                        },
                                      },
                                    },
                                  });
                                }}
                                className={clsx(inputCls, 'w-32 text-right')}
                              />
                              {year.capitalGainOverrides[acc.id] != null && !isLocked && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateYear((yr) => ({
                                      ...yr,
                                      capitalGainOverrides: { ...yr.capitalGainOverrides, [acc.id]: null },
                                    }))
                                  }
                                  className="text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
                                >
                                  Auto
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Synced Retirement Accounts (Per-Account Include/Exclude + Tax/Penalty) */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                    Synced Retirement Accounts ({retirementAccounts.length})
                  </h3>
                  <span className="text-xs text-[var(--pf-ink-sec)] tabular-nums">
                    Included {fmtUsd(calc.retirementGross)} − Tax/Penalty {fmtUsd(calc.retirementTaxDeduction)} ={' '}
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
                              <input
                                type="number"
                                min="0"
                                step="any"
                                disabled={isLocked}
                                placeholder="Full accessible"
                                value={year.rothBasisOverrides[acc.id] != null ? String(year.rothBasisOverrides[acc.id]) : ''}
                                onChange={(e) => {
                                  const val = e.target.value.trim();
                                  const num = val === '' ? null : Number(val);
                                  updateYear((yr) => ({
                                    ...yr,
                                    rothBasisOverrides: {
                                      ...yr.rothBasisOverrides,
                                      [acc.id]: num !== null && Number.isFinite(num) && num >= 0 ? num : null,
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

              {/* Synced Credit Cards / Immediate Debt */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--pf-ink-muted)]">
                    Synced Credit Cards &amp; Debt ({debtAccounts.length})
                  </h3>
                  <span className="text-xs font-semibold text-[var(--pf-neg-ink)] tabular-nums">
                    Deducted: -{fmtUsd(calc.creditCardsTotal)}
                  </span>
                </div>
                {debtAccounts.length === 0 ? (
                  <p className="text-xs text-[var(--pf-ink-muted)] italic">No synced credit card balances.</p>
                ) : (
                  <div className="divide-y divide-[var(--pf-border)] border border-[var(--pf-border)] rounded-[var(--pf-radius-btn)] overflow-hidden">
                    {debtAccounts.map((acc) => {
                      const included = acc.rule === 'debt_deductible';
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
                          <span className={clsx('text-xs font-semibold tabular-nums shrink-0', included ? 'text-[var(--pf-neg-ink)]' : 'text-[var(--pf-ink-muted)] line-through')}>
                            -{fmtUsd(Math.abs(acc.rawBalance))}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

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
                        <input
                          type="number"
                          min="0"
                          step="any"
                          disabled={isLocked}
                          value={item.amount || ''}
                          placeholder="0.00"
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              liquidItems: yr.liquidItems.map((x) =>
                                x.id === item.id ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-3 text-right')}
                        />
                        <select
                          aria-label="Currency"
                          disabled={isLocked}
                          value={item.currency}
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
                          {CURRENCY_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <span className="col-span-2 text-right text-xs font-medium tabular-nums text-[var(--pf-ink-sec)]">
                          {fmtUsd(computed?.usdValue ?? item.amount)}
                        </span>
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
                        <input
                          type="number"
                          min="0"
                          step="any"
                          disabled={isLocked}
                          placeholder="Qty"
                          value={coin.quantity || ''}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              cryptoItems: yr.cryptoItems.map((x) =>
                                x.id === coin.id ? { ...x, quantity: Math.max(0, Number(e.target.value) || 0) } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-2 text-right')}
                        />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          disabled={isLocked}
                          placeholder={computed?.isLivePrice ? `${computed.unitPriceUsd.toFixed(4)} live` : 'Price $'}
                          value={coin.useLivePrice && computed?.isLivePrice ? '' : coin.manualPriceUsd || ''}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            updateYear((yr) => ({
                              ...yr,
                              cryptoItems: yr.cryptoItems.map((x) =>
                                x.id === coin.id
                                  ? {
                                      ...x,
                                      manualPriceUsd: Math.max(0, Number(val) || 0),
                                      useLivePrice: val === '',
                                    }
                                  : x
                              ),
                            }));
                          }}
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
                        <input
                          type="number"
                          min="0"
                          step="any"
                          disabled={isLocked}
                          value={item.amount || ''}
                          placeholder="0.00"
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              receivableItems: yr.receivableItems.map((x) =>
                                x.id === item.id ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) } : x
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
                        <span className="text-xs font-semibold tabular-nums text-[var(--pf-neg-ink)]">-{fmtUsd(calc.otherDebtTotal)}</span>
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
                        <input
                          type="number"
                          step="any"
                          disabled={isLocked}
                          value={item.amount === 0 ? '' : item.amount}
                          placeholder="0.00"
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              otherDebtItems: yr.otherDebtItems.map((x) =>
                                x.id === item.id ? { ...x, amount: Number(e.target.value) || 0 } : x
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
                      <input
                        type="number"
                        min="0"
                        step="any"
                        disabled={isLocked}
                        value={item.amount || ''}
                        placeholder="0.00"
                        onChange={(e) =>
                          updateYear((yr) => ({
                            ...yr,
                            businessItems: yr.businessItems.map((x) =>
                              x.id === item.id ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) } : x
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
                                owner: 'joint',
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
                  {year.manualAccounts.map((acc) => (
                    <div key={acc.id} className="grid grid-cols-12 gap-2 items-center">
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
                        className={clsx(inputCls, 'col-span-4')}
                      >
                        {ZAKAT_ACCOUNT_RULE_OPTIONS.map((o) => (
                          <option key={o.rule} value={o.rule}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        disabled={isLocked}
                        placeholder="Balance $"
                        value={acc.balance || ''}
                        onChange={(e) =>
                          updateYear((yr) => ({
                            ...yr,
                            manualAccounts: yr.manualAccounts.map((x) =>
                              x.id === acc.id ? { ...x, balance: Math.max(0, Number(e.target.value) || 0) } : x
                            ),
                          }))
                        }
                        className={clsx(inputCls, 'col-span-2 text-right')}
                      />
                      {acc.rule === 'taxable_investment' ? (
                        <input
                          type="number"
                          step="any"
                          disabled={isLocked}
                          placeholder="Cap Gain $"
                          value={acc.capitalGain || ''}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              manualAccounts: yr.manualAccounts.map((x) =>
                                x.id === acc.id ? { ...x, capitalGain: Number(e.target.value) || 0 } : x
                              ),
                            }))
                          }
                          className={clsx(inputCls, 'col-span-2 text-right')}
                        />
                      ) : (
                        <span className="col-span-2 text-right text-[11px] text-[var(--pf-ink-muted)]">—</span>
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
                  ))}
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
                  const patchCfg = (patch: Partial<typeof cfg>) =>
                    updateYear((yr) => ({
                      ...yr,
                      payOwed: {
                        ...yr.payOwed,
                        [key]: { ...yr.payOwed[key], ...patch },
                      },
                    }));
                  return (
                    <div
                      key={key}
                      className="p-4 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isLocked}
                            checked={cfg.enabled}
                            onChange={(e) => patchCfg({ enabled: e.target.checked })}
                            className="rounded accent-[var(--pf-pos)] cursor-pointer"
                          />
                          <span className="text-sm font-semibold text-[var(--pf-ink)]">{line.earnerName} Pay Owed</span>
                        </label>
                        <span className="text-sm font-semibold text-[var(--pf-pos-ink)] tabular-nums">
                          {fmtUsd(line.amountOwed)}
                        </span>
                      </div>

                      {line.detected ? (
                        <div className="px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos-bg)]/60 text-[11px] text-[var(--pf-pos-ink)] flex items-center justify-between gap-2">
                          <span className="truncate">
                            Auto-detected: {line.detected.lastPaycheckDate} ({fmtUsd(line.detected.paycheckAmount)})
                          </span>
                          <label className="inline-flex items-center gap-1 shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={isLocked}
                              checked={cfg.useAutoDetect}
                              onChange={(e) =>
                                patchCfg({
                                  useAutoDetect: e.target.checked,
                                  lastPaycheckDate: cfg.lastPaycheckDate || line.detected!.lastPaycheckDate,
                                  paycheckAmount: cfg.paycheckAmount || line.detected!.paycheckAmount,
                                })
                              }
                              className="rounded accent-[var(--pf-pos)]"
                            />
                            Use Auto
                          </label>
                        </div>
                      ) : (
                        <div className="text-[11px] text-[var(--pf-ink-muted)]">
                          No payroll transaction detected before {year.zakatDate} — enter paycheck details manually below.
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                          <span>Last Paycheck Date</span>
                          <input
                            type="date"
                            disabled={isLocked || (cfg.useAutoDetect && Boolean(line.detected))}
                            value={line.effectiveLastPaycheckDate}
                            onChange={(e) => patchCfg({ useAutoDetect: false, lastPaycheckDate: e.target.value })}
                            className={clsx(inputCls, 'w-full')}
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                          <span>Net Paycheck Amount ($)</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            disabled={isLocked || (cfg.useAutoDetect && Boolean(line.detected))}
                            value={line.effectivePaycheckAmount || ''}
                            placeholder="0.00"
                            onChange={(e) =>
                              patchCfg({ useAutoDetect: false, paycheckAmount: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className={clsx(inputCls, 'w-full text-right')}
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                          <span>Pay Period Lag Days</span>
                          <input
                            type="number"
                            min="0"
                            max="31"
                            disabled={isLocked}
                            value={cfg.payLagDays}
                            onChange={(e) => patchCfg({ payLagDays: Math.max(0, Math.min(31, Number(e.target.value) || 0)) })}
                            className={clsx(inputCls, 'w-full text-right')}
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                          <span>Workdays / Paycheck</span>
                          <select
                            disabled={isLocked}
                            value={String(cfg.workdaysPerPaycheck)}
                            onChange={(e) => patchCfg({ workdaysPerPaycheck: Number(e.target.value) || 10 })}
                            className={clsx(inputCls, 'w-full')}
                          >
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
                      {calc.isGoldPriceOverridden || calc.isSilverPriceOverridden ? 'Manual Override' : spotPrices.source}
                      {spotPrices.stale && !calc.isGoldPriceOverridden ? ' (cached)' : ''}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={spotPrices.refresh}
                  disabled={spotPrices.isLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={clsx('w-3.5 h-3.5', spotPrices.isLoading && 'animate-spin')} />
                  Refresh Live Spot
                </button>
              </div>

              {/* Optional Spot Price Overrides */}
              {!isLocked && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/25">
                    <span className="text-[var(--pf-ink-muted)]">Override Gold ($/g):</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder={spotPrices.goldPerGram.toFixed(2)}
                        value={year.spotPriceOverrides.goldPerGram ?? ''}
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          const n = v === '' ? null : Number(v);
                          updateYear((yr) => ({
                            ...yr,
                            spotPriceOverrides: {
                              ...yr.spotPriceOverrides,
                              goldPerGram: n !== null && Number.isFinite(n) && n > 0 ? n : null,
                            },
                          }));
                        }}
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
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder={spotPrices.silverPerGram.toFixed(2)}
                        value={year.spotPriceOverrides.silverPerGram ?? ''}
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          const n = v === '' ? null : Number(v);
                          updateYear((yr) => ({
                            ...yr,
                            spotPriceOverrides: {
                              ...yr.spotPriceOverrides,
                              silverPerGram: n !== null && Number.isFinite(n) && n > 0 ? n : null,
                            },
                          }));
                        }}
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
                    <h3 className="text-xs font-semibold text-[var(--pf-ink)]">Gold Inventory (Carried Across Years)</h3>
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

                {store.goldItems.length === 0 ? (
                  <p className="text-xs text-[var(--pf-ink-muted)] italic">No gold items tracked yet.</p>
                ) : (
                  <div className="space-y-2">
                    {store.goldItems.map((item, idx) => {
                      const computed = calc.goldLines[idx];
                      return (
                        <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            disabled={isLocked}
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
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={isLocked}
                            placeholder="Grams"
                            value={item.weightGrams || ''}
                            onChange={(e) =>
                              onSaveStore({
                                ...store,
                                goldItems: store.goldItems.map((x) =>
                                  x.id === item.id ? { ...x, weightGrams: Math.max(0, Number(e.target.value) || 0) } : x
                                ),
                              })
                            }
                            className={clsx(inputCls, 'col-span-2 text-right')}
                          />
                          <select
                            aria-label="Gold karat"
                            disabled={isLocked}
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
                            {!isLocked && (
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
                            )}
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
                    <h3 className="text-xs font-semibold text-[var(--pf-ink)]">Silver Inventory (Carried Across Years)</h3>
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

                {store.silverItems.length === 0 ? (
                  <p className="text-xs text-[var(--pf-ink-muted)] italic">No silver items tracked yet.</p>
                ) : (
                  <div className="space-y-2">
                    {store.silverItems.map((item, idx) => {
                      const computed = calc.silverLines[idx];
                      return (
                        <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            disabled={isLocked}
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
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={isLocked}
                            placeholder="Grams"
                            value={item.weightGrams || ''}
                            onChange={(e) =>
                              onSaveStore({
                                ...store,
                                silverItems: store.silverItems.map((x) =>
                                  x.id === item.id ? { ...x, weightGrams: Math.max(0, Number(e.target.value) || 0) } : x
                                ),
                              })
                            }
                            className={clsx(inputCls, 'col-span-2 text-right')}
                          />
                          <select
                            aria-label="Silver fineness"
                            disabled={isLocked}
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
                            {!isLocked && (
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
                            )}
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
                      ({fmtUsd(calc.roundedZakatBase, 0)} base + ${calc.extraFloat} float · exact {fmtUsd(calc.zakatOwed)})
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[var(--pf-ink-muted)]">Extra Float:</span>
                  <SegmentedPillControl
                    options={ZAKAT_EXTRA_FLOAT_OPTIONS.map((v) => ({ id: String(v), label: `$${v}` }))}
                    value={String(year.extraFloat)}
                    onChange={(val) => updateYear((yr) => ({ ...yr, extraFloat: Number(val) as ZakatExtraFloat }))}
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
                                      distributedDate: e.target.checked ? new Date().toISOString().slice(0, 10) : undefined,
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
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Amount $"
                          value={dist.amount || ''}
                          onChange={(e) =>
                            updateYear((yr) => ({
                              ...yr,
                              distributions: yr.distributions.map((x) =>
                                x.id === dist.id ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) } : x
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
                        calc.remainingUnallocated === 0
                          ? 'text-[var(--pf-pos-ink)]'
                          : calc.remainingUnallocated > 0
                            ? 'text-[var(--pf-ochre-ink)]'
                            : 'text-[var(--pf-neg-ink)]'
                      )}
                    >
                      {fmtUsd(calc.remainingUnallocated, 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:border-l sm:border-[var(--pf-border)] sm:pl-3">
                    <span className="text-[var(--pf-ink-sec)] font-medium">
                      Remaining to Send (Target − Checked)
                    </span>
                    <span
                      className={clsx(
                        'font-semibold text-sm',
                        calc.remainingToDistribute === 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]'
                      )}
                    >
                      {fmtUsd(calc.remainingToDistribute, 0)}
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
                      Lock completed years so future balance changes never overwrite past calculations. Gold/Silver, tax rates, and recipient names carry forward automatically.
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
                  <div className="p-3 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] flex flex-wrap items-end gap-2.5">
                    <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                      <span>Year Label</span>
                      <input
                        type="text"
                        value={newYearLabel}
                        onChange={(e) => setNewYearLabel(e.target.value)}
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
                        onClick={() => setNewYearOpen(false)}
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
                          onChange={(e) => setPastYearLabel(e.target.value)}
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
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Optional"
                          value={pastYearNetWealth}
                          onChange={(e) => setPastYearNetWealth(e.target.value)}
                          className={clsx(inputCls, 'w-full text-right')}
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-[var(--pf-ink-muted)]">
                        <span>Total Zakat Paid ($)</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="e.g. 11100"
                          value={pastYearPaid}
                          onChange={(e) => setPastYearPaid(e.target.value)}
                          className={clsx(inputCls, 'w-full text-right')}
                        />
                      </label>
                    </div>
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
                          onClick={() => setPastYearOpen(false)}
                          className="px-2.5 py-1.5 rounded-full text-xs text-[var(--pf-ink-muted)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSavePastYear}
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
                          const yrNum = Number(year.yearId.slice(0, 4));
                          const resolved = !isLocked && Number.isFinite(yrNum)
                            ? resolveLunarDayForGregorianYear(nextLunar, yrNum)?.gregorianDate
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
                          const yrNum = Number(year.yearId.slice(0, 4));
                          const resolved = !isLocked && Number.isFinite(yrNum)
                            ? resolveLunarDayForGregorianYear(nextLunar, yrNum)?.gregorianDate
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
                      onChange={(e) => updateYear((yr) => ({ ...yr, zakatDate: e.target.value }))}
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
                        { id: 'gold' as const, label: `Gold (${fmtUsd(calc.goldNisabValue, 0)})` },
                        { id: 'silver' as const, label: `Silver (${fmtUsd(calc.silverNisabValue, 0)})` },
                      ]}
                      value={store.nisabStandard}
                      onChange={(val) => onSaveStore({ ...store, nisabStandard: val })}
                      ariaLabel="Nisab metal standard"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">Nisab Grams</span>
                    <SegmentedPillControl
                      options={[
                        { id: 'standard' as const, label: 'Standard (85g / 595g)' },
                        { id: 'hanafi' as const, label: 'Hanafi (87.48g / 612.36g)' },
                      ]}
                      value={store.nisabWeightStandard}
                      onChange={(val) => onSaveStore({ ...store, nisabWeightStandard: val })}
                      ariaLabel="Nisab weight standard"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">Account Scope</span>
                    <SegmentedPillControl
                      options={[
                        { id: 'all' as const, label: 'Household' },
                        { id: 'primary' as const, label: calc.payOwedLines[0].earnerName },
                        { id: 'partner' as const, label: calc.payOwedLines[1].earnerName },
                      ]}
                      value={year.ownerScope}
                      onChange={(val) => updateYear((yr) => ({ ...yr, ownerScope: val }))}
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
                    onClick={() => onSaveStore({ ...store, taxRates: { ...DEFAULT_ZAKAT_TAX_RATES } })}
                    className="text-[11px] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] underline cursor-pointer"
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
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        disabled={isLocked}
                        value={Number((store.taxRates[field] * 100).toFixed(2))}
                        onChange={(e) => {
                          const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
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
            <strong className={calc.remainingUnallocated === 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ochre-ink)]'}>
              {fmtUsd(calc.remainingUnallocated, 0)}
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
