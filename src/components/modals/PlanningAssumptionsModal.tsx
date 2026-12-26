import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, RefreshCw } from 'lucide-react';
import {
  GoalsPlanState,
  IncomeOwnerTag,
  IncomeSourceKind,
  IncomeStream,
  LifeEvent,
  LifeEventType,
  LiveBaselineSnapshot,
  LongTermHorizonMode,
  LongTermTargetMode,
} from '../../types/goals';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { SegmentedPillControl } from '../SegmentedPillControl';

export type AssumptionsModalTab = 'cashflow' | 'income' | 'target';

export interface PlanningAssumptionsModalProps {
  isOpen: boolean;
  initialTab?: AssumptionsModalTab;
  plan: GoalsPlanState;
  baseline: LiveBaselineSnapshot;
  onSave: (updatedPlan: GoalsPlanState) => void;
  onClose: () => void;
}

function defaultEventMonth(monthsAhead = 12): string {
  const d = new Date();
  const total = d.getFullYear() * 12 + d.getMonth() + monthsAhead;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export const PlanningAssumptionsModal: React.FC<PlanningAssumptionsModalProps> = ({
  isOpen,
  initialTab = 'cashflow',
  plan,
  baseline,
  onSave,
  onClose,
}) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const [activeTab, setActiveTab] = useState<AssumptionsModalTab>(initialTab);
  const [draft, setDraft] = useState<GoalsPlanState>(plan);
  const [signedDrafts, setSignedDrafts] = useState<Record<string, string>>({});
  const wasOpenRef = React.useRef<boolean>(false);

  const clearSignedDraft = (key: string) => {
    setSignedDrafts((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!justOpened) return;

    setActiveTab(initialTab);
    setSignedDrafts({});
    // Hydrate dynamic incomeStreams from live baseline if user hasn't saved custom streams yet
    const seededStreams: IncomeStream[] =
      plan.incomeStreams.length > 0
        ? plan.incomeStreams.map((s) => ({ ...s }))
        : baseline.effectiveStreams.map((es) => ({
            id: es.id,
            label: es.label,
            ownerTag: es.ownerTag,
            sourceKind: es.sourceKind,
            monthlyNetOverride: es.isOverridden ? es.effectiveMonthlyNet : null,
            annualGrowthPct: es.annualGrowthPct,
            annualBonus: es.annualBonus,
            bonusMonth: es.bonusMonth,
            enabled: es.enabled,
          }));
    setDraft({
      ...plan,
      assumptions: { ...plan.assumptions },
      longTermTarget: { ...plan.longTermTarget },
      incomeStreams: seededStreams,
      lifeEvents: plan.lifeEvents.map((e) => ({ ...e })),
    });
  }, [isOpen, initialTab, plan, baseline]);

  if (!isOpen || typeof document === 'undefined') return null;

  const updateAssumption = <K extends keyof GoalsPlanState['assumptions']>(
    key: K,
    value: GoalsPlanState['assumptions'][K]
  ) => {
    setDraft((prev) => ({
      ...prev,
      assumptions: { ...prev.assumptions, [key]: value },
    }));
  };

  const updateLongTerm = <K extends keyof GoalsPlanState['longTermTarget']>(
    key: K,
    value: GoalsPlanState['longTermTarget'][K]
  ) => {
    setDraft((prev) => ({
      ...prev,
      longTermTarget: { ...prev.longTermTarget, [key]: value, isDraft: false },
    }));
  };

  const parseOptionalNumber = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  const isPartialSignedToken = (raw: string): boolean => {
    const t = raw.trim();
    return t === '' || t === '-' || t === '.' || t === '-.' || t === '+';
  };

  const handleResetAllLiveOverrides = () => {
    setDraft((prev) => ({
      ...prev,
      assumptions: {
        ...prev.assumptions,
        liquidCashOverride: null,
        taxableInvestmentsOverride: null,
        retirementBalanceOverride: null,
        monthlySpendingOverride: null,
        monthlyRetirementContributionOverride: null,
        rentalNetCashflowOverride: null,
      },
      incomeStreams: prev.incomeStreams.map((s) => ({
        ...s,
        monthlyNetOverride: null,
      })),
    }));
  };

  const handleAddStream = () => {
    const nextIdx = draft.incomeStreams.length + 1;
    setDraft((prev) => ({
      ...prev,
      incomeStreams: [
        ...prev.incomeStreams,
        {
          id: `stream_${Date.now()}_${nextIdx}`,
          label: `Income Stream ${nextIdx}`,
          ownerTag: 'custom',
          sourceKind: 'salary',
          monthlyNetOverride: 4000,
          annualGrowthPct: 3.5,
          annualBonus: 0,
          bonusMonth: 12,
          enabled: true,
        },
      ],
    }));
  };

  const handleAddLifeEvent = () => {
    setDraft((prev) => ({
      ...prev,
      lifeEvents: [
        ...prev.lifeEvents,
        {
          id: `evt_${Date.now()}`,
          title: 'Career Promotion / Income Step-Up',
          type: 'income_change',
          effectiveMonth: defaultEventMonth(12),
          endMonth: null,
          streamId: prev.incomeStreams[0]?.id || null,
          monthlyDelta: 1000,
          oneTimeAmount: 0,
          bucket: 'cash',
        },
      ],
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      longTermTarget: { ...draft.longTermTarget, isDraft: false },
    });
    onClose();
  };

  const a = draft.assumptions;
  const lt = draft.longTermTarget;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Planning Assumptions, Income Streams and Long-Term Target"
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl overflow-hidden text-[var(--pf-ink)]"
      >
        {/* Header: Close button pinned cleanly on Row 1 at all viewport widths */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--pf-border)] flex items-start justify-between gap-2.5 shrink-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm sm:text-base font-semibold text-[var(--pf-ink)] leading-snug">
              Plan Assumptions, Income Streams &amp; Long-Term Target
            </h3>
            <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5 leading-snug">
              Leave baseline fields blank to stay auto-synced with live accounts and trailing 12-month cashflow.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 sm:w-8 sm:h-8 shrink-0 rounded-[var(--pf-radius-btn)] hover:bg-[var(--pf-surface-alt)] flex items-center justify-center text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Switcher: Concise labels on <640px fit cleanly on 390px with zero overflow */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/30 shrink-0 overflow-x-auto no-scrollbar max-w-full min-w-0">
          <SegmentedPillControl<AssumptionsModalTab>
            value={activeTab}
            onChange={setActiveTab}
            tone="blue"
            className="w-full min-w-0"
            buttonClassName="flex-1 min-w-0"
            ariaLabel="Assumptions modal sections"
            options={[
              {
                id: 'cashflow',
                ariaLabel: 'Cashflow & Balances',
                label: (
                  <>
                    <span className="sm:hidden">Cashflow</span>
                    <span className="hidden sm:inline">Cashflow &amp; Balances</span>
                  </>
                ),
              },
              {
                id: 'income',
                ariaLabel: 'Income Streams & Events',
                label: (
                  <>
                    <span className="sm:hidden">Income</span>
                    <span className="hidden sm:inline">Income Streams &amp; Events</span>
                  </>
                ),
              },
              {
                id: 'target',
                ariaLabel: 'Long-Term Target & Returns',
                label: (
                  <>
                    <span className="sm:hidden">Target</span>
                    <span className="hidden sm:inline">Long-Term Target &amp; Returns</span>
                  </>
                ),
              },
            ]}
          />
        </div>

        {/* Body */}
        <form id="assumptions-editor-form" onSubmit={handleSave} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {activeTab === 'cashflow' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--pf-ink)]">
                  Baseline Balances &amp; Monthly Flows (Blank = Live Synced)
                </span>
                <button
                  type="button"
                  onClick={handleResetAllLiveOverrides}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--pf-accent-ink)] hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Sync All from Live Accounts
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    label: 'Liquid Cash / HYSA ($)',
                    live: baseline.liveLiquidCash,
                    value: a.liquidCashOverride,
                    key: 'liquidCashOverride' as const,
                  },
                  {
                    label: 'Taxable Investments ($)',
                    live: baseline.liveTaxableInvestments,
                    value: a.taxableInvestmentsOverride,
                    key: 'taxableInvestmentsOverride' as const,
                  },
                  {
                    label: 'Retirement Accounts ($)',
                    live: baseline.liveRetirementBalance,
                    value: a.retirementBalanceOverride,
                    key: 'retirementBalanceOverride' as const,
                  },
                  {
                    label: 'Monthly Living Spend ($/mo)',
                    live: baseline.liveMonthlySpending,
                    value: a.monthlySpendingOverride,
                    key: 'monthlySpendingOverride' as const,
                  },
                  {
                    label: 'Monthly Retirement Contrib. ($/mo)',
                    live: baseline.liveMonthlyRetirementContribution,
                    value: a.monthlyRetirementContributionOverride,
                    key: 'monthlyRetirementContributionOverride' as const,
                  },
                  {
                    label: 'Rental Net Cashflow ($/mo)',
                    live: baseline.liveRentalNetCashflow,
                    value: a.rentalNetCashflowOverride,
                    key: 'rentalNetCashflowOverride' as const,
                  },
                ].map((field) => (
                  <div key={field.key} className="p-2.5 rounded-[8px] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)]">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-medium text-[var(--pf-ink-sec)]">{field.label}</label>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] tabular-nums">
                        Live: ${Math.round(field.live).toLocaleString()}
                      </span>
                    </div>
                    <input
                      type="number"
                      step={field.key.includes('Monthly') || field.key.includes('Rental') ? 50 : 500}
                      value={field.value === null ? '' : String(field.value)}
                      onChange={(e) => updateAssumption(field.key, parseOptionalNumber(e.target.value))}
                      placeholder={`Auto ($${Math.round(field.live).toLocaleString()})`}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums focus:outline-none focus:border-[var(--pf-accent)]"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--pf-border)]">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                    Emergency Reserve Floor (mos)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={36}
                    step={1}
                    value={a.emergencyReserveMonths}
                    onChange={(e) => updateAssumption('emergencyReserveMonths', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                  <span className="text-[10px] text-[var(--pf-ink-muted)]">Protected before funding goals</span>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                    Surplus → Taxable Split (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={a.surplusToTaxablePct}
                    onChange={(e) => updateAssumption('surplusToTaxablePct', Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                    className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                  <span className="text-[10px] text-[var(--pf-ink-muted)]">Residual split after active goals</span>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                    Taxable Liquidation Tax Drag (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    step={1}
                    value={a.taxableLiquidationTaxPct}
                    onChange={(e) => updateAssumption('taxableLiquidationTaxPct', Math.min(40, Math.max(0, Number(e.target.value) || 0)))}
                    className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                  <span className="text-[10px] text-[var(--pf-ink-muted)]">Optional capital gains friction</span>
                </div>
              </div>
            </>
          )}

          {activeTab === 'income' && (
            <>
              {/* Dynamic Income Streams */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-[var(--pf-ink)]">
                      Household Income Streams ({draft.incomeStreams.length})
                    </span>
                    <p className="text-[10px] text-[var(--pf-ink-muted)]">
                      Add 1, 2, or more income sources with independent annual growth rates. Leave bonus $0 if already reflected in live monthly averages.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddStream}
                    className="px-2.5 py-1 rounded-[6px] text-[11px] font-medium bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/30 hover:opacity-90 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" /> Add Stream
                  </button>
                </div>

                {draft.incomeStreams.length === 0 ? (
                  <div className="p-4 rounded-[8px] border border-dashed border-[var(--pf-border-strong)] text-center text-xs text-[var(--pf-ink-muted)]">
                    No income streams configured yet. Click <strong>Add Stream</strong> to enter your monthly net income and annual raise schedule.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {draft.incomeStreams.map((stream, idx) => {
                      const matchedLive = baseline.liveDetectedStreams.find(
                        (ds) => ds.id === stream.id || (stream.ownerTag && stream.ownerTag !== 'custom' && ds.ownerTag === stream.ownerTag)
                      );
                      return (
                        <div
                          key={stream.id}
                          className="p-3 rounded-[8px] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] space-y-2"
                        >
                          <div className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              aria-label="Income stream name"
                              value={stream.label}
                              onChange={(e) => {
                                const next = [...draft.incomeStreams];
                                next[idx] = { ...stream, label: e.target.value };
                                setDraft((p) => ({ ...p, incomeStreams: next }));
                              }}
                              placeholder="Stream name"
                              className="col-span-9 sm:col-span-4 px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium min-w-0"
                            />
                            <div className="col-span-3 sm:col-span-2 sm:order-last flex items-center justify-end gap-1.5">
                              <input
                                type="checkbox"
                                aria-label={`Include ${stream.label || 'income stream'} in simulation`}
                                checked={stream.enabled}
                                title="Include in simulation"
                                onChange={(e) => {
                                  const next = [...draft.incomeStreams];
                                  next[idx] = { ...stream, enabled: e.target.checked };
                                  setDraft((p) => ({ ...p, incomeStreams: next }));
                                }}
                                className="accent-[var(--pf-accent)] w-4 h-4 cursor-pointer shrink-0"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    incomeStreams: p.incomeStreams.filter((_, i) => i !== idx),
                                  }))
                                }
                                aria-label="Remove income stream"
                                className="w-8 h-8 sm:w-7 sm:h-7 rounded-[6px] hover:bg-[var(--pf-neg-bg)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] flex items-center justify-center cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <select
                              aria-label="Income stream source kind"
                              value={stream.sourceKind}
                              onChange={(e) => {
                                const next = [...draft.incomeStreams];
                                next[idx] = { ...stream, sourceKind: e.target.value as IncomeSourceKind };
                                setDraft((p) => ({ ...p, incomeStreams: next }));
                              }}
                              className="col-span-6 sm:col-span-3 px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] min-w-0"
                            >
                              <option value="salary">Salary / W-2</option>
                              <option value="business">Business / 1099</option>
                              <option value="other">Other Income</option>
                            </select>
                            <select
                              aria-label="Income stream owner"
                              value={stream.ownerTag || 'custom'}
                              onChange={(e) => {
                                const next = [...draft.incomeStreams];
                                next[idx] = { ...stream, ownerTag: e.target.value as IncomeOwnerTag };
                                setDraft((p) => ({ ...p, incomeStreams: next }));
                              }}
                              className="col-span-6 sm:col-span-3 px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] min-w-0"
                            >
                              <option value="joint">Household</option>
                              <option value="primary">Earner A</option>
                              <option value="partner">Earner B</option>
                              <option value="custom">Custom</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div>
                              <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                Monthly Net ($){matchedLive ? ` · Live $${Math.round(matchedLive.monthlyNet).toLocaleString()}` : ''}
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={100}
                                value={stream.monthlyNetOverride === null ? '' : String(stream.monthlyNetOverride)}
                                placeholder={matchedLive ? `Auto ($${Math.round(matchedLive.monthlyNet).toLocaleString()})` : '0'}
                                onChange={(e) => {
                                  const next = [...draft.incomeStreams];
                                  next[idx] = { ...stream, monthlyNetOverride: parseOptionalNumber(e.target.value) };
                                  setDraft((p) => ({ ...p, incomeStreams: next }));
                                }}
                                className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                Annual Raise / Growth %
                              </label>
                              {(() => {
                                const growthKey = `stream_growth_${stream.id}`;
                                return (
                                  <input
                                    type="number"
                                    step={0.5}
                                    min={-20}
                                    max={50}
                                    value={signedDrafts[growthKey] ?? String(stream.annualGrowthPct)}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      setSignedDrafts((prev) => ({ ...prev, [growthKey]: raw }));
                                      if (!isPartialSignedToken(raw)) {
                                        const n = Number(raw);
                                        if (Number.isFinite(n)) {
                                          const next = [...draft.incomeStreams];
                                          next[idx] = { ...stream, annualGrowthPct: n };
                                          setDraft((p) => ({ ...p, incomeStreams: next }));
                                        }
                                      }
                                    }}
                                    onBlur={() => {
                                      const raw = signedDrafts[growthKey];
                                      if (raw !== undefined) {
                                        const n = Number(raw);
                                        const next = [...draft.incomeStreams];
                                        next[idx] = { ...stream, annualGrowthPct: Number.isFinite(n) ? n : 0 };
                                        setDraft((p) => ({ ...p, incomeStreams: next }));
                                        clearSignedDraft(growthKey);
                                      }
                                    }}
                                    className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                                  />
                                );
                              })()}
                            </div>
                            <div>
                              <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                Extra Annual Bonus ($)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={500}
                                value={stream.annualBonus}
                                onChange={(e) => {
                                  const next = [...draft.incomeStreams];
                                  next[idx] = { ...stream, annualBonus: Math.max(0, Number(e.target.value) || 0) };
                                  setDraft((p) => ({ ...p, incomeStreams: next }));
                                }}
                                className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                Bonus Month (1–12)
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={12}
                                value={stream.bonusMonth}
                                onChange={(e) => {
                                  const next = [...draft.incomeStreams];
                                  next[idx] = {
                                    ...stream,
                                    bonusMonth: Math.min(12, Math.max(1, Math.round(Number(e.target.value) || 12))),
                                  };
                                  setDraft((p) => ({ ...p, incomeStreams: next }));
                                }}
                                className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Dated Career & Life Events */}
              <div className="space-y-2.5 pt-3 border-t border-[var(--pf-border)]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-[var(--pf-ink)]">
                      Dated Career &amp; Life Events ({draft.lifeEvents.length})
                    </span>
                    <p className="text-[10px] text-[var(--pf-ink-muted)]">
                      Model promotions, bonuses/RSU vests, childcare, loan payoffs, or temporary sabbaticals with optional end months.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddLifeEvent}
                    className="px-2.5 py-1 rounded-[6px] text-[11px] font-medium bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border border-[var(--pf-pos)]/30 hover:opacity-90 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" /> Add Event
                  </button>
                </div>

                {draft.lifeEvents.length === 0 ? (
                  <div className="p-3 rounded-[8px] border border-dashed border-[var(--pf-border-strong)] text-center text-xs text-[var(--pf-ink-muted)]">
                    No dated events yet. Add anticipated promotions, bonuses, or future monthly expense shifts.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {draft.lifeEvents.map((ev, idx) => (
                      <div
                        key={ev.id}
                        className="p-3 rounded-[8px] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] space-y-2"
                      >
                        <div className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            aria-label="Life event name"
                            value={ev.title}
                            onChange={(e) => {
                              const next = [...draft.lifeEvents];
                              next[idx] = { ...ev, title: e.target.value };
                              setDraft((p) => ({ ...p, lifeEvents: next }));
                            }}
                            placeholder="Event name"
                            className="col-span-10 sm:col-span-5 px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs font-medium min-w-0"
                          />
                          <div className="col-span-2 sm:col-span-1 sm:order-last flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  lifeEvents: p.lifeEvents.filter((_, i) => i !== idx),
                                }))
                              }
                              aria-label="Remove event"
                              className="w-8 h-8 sm:w-7 sm:h-7 rounded-[6px] hover:bg-[var(--pf-neg-bg)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <select
                            aria-label="Life event type"
                            value={ev.type}
                            onChange={(e) => {
                              const next = [...draft.lifeEvents];
                              next[idx] = { ...ev, type: e.target.value as LifeEventType };
                              setDraft((p) => ({ ...p, lifeEvents: next }));
                            }}
                            className="col-span-12 sm:col-span-6 px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px] min-w-0"
                          >
                            <option value="income_change">Promotion / Monthly Income Shift</option>
                            <option value="one_time_inflow">One-Time Inflow (Bonus / Vest / Sale)</option>
                            <option value="recurring_expense_shift">Recurring Monthly Expense Shift</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                              Start Month (YYYY-MM)
                            </label>
                            <input
                              type="month"
                              value={ev.effectiveMonth}
                              onChange={(e) => {
                                const next = [...draft.lifeEvents];
                                next[idx] = { ...ev, effectiveMonth: e.target.value };
                                setDraft((p) => ({ ...p, lifeEvents: next }));
                              }}
                              className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs"
                            />
                          </div>
                          {ev.type !== 'one_time_inflow' ? (
                            <>
                              <div>
                                <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                  End Month (optional)
                                </label>
                                <input
                                  type="month"
                                  value={ev.endMonth || ''}
                                  onChange={(e) => {
                                    const next = [...draft.lifeEvents];
                                    next[idx] = { ...ev, endMonth: e.target.value || null };
                                    setDraft((p) => ({ ...p, lifeEvents: next }));
                                  }}
                                  className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                  {ev.type === 'income_change' ? 'Monthly Net Delta ($/mo)' : 'Monthly Spend Delta ($/mo)'}
                                </label>
                                {(() => {
                                  const deltaKey = `evt_delta_${ev.id}`;
                                  return (
                                    <input
                                      type="number"
                                      step={50}
                                      value={signedDrafts[deltaKey] ?? String(ev.monthlyDelta ?? 0)}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        setSignedDrafts((prev) => ({ ...prev, [deltaKey]: raw }));
                                        if (!isPartialSignedToken(raw)) {
                                          const n = Number(raw);
                                          if (Number.isFinite(n)) {
                                            const next = [...draft.lifeEvents];
                                            next[idx] = { ...ev, monthlyDelta: n };
                                            setDraft((p) => ({ ...p, lifeEvents: next }));
                                          }
                                        }
                                      }}
                                      onBlur={() => {
                                        const raw = signedDrafts[deltaKey];
                                        if (raw !== undefined) {
                                          const n = Number(raw);
                                          const next = [...draft.lifeEvents];
                                          next[idx] = { ...ev, monthlyDelta: Number.isFinite(n) ? n : 0 };
                                          setDraft((p) => ({ ...p, lifeEvents: next }));
                                          clearSignedDraft(deltaKey);
                                        }
                                      }}
                                      className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                                    />
                                  );
                                })()}
                              </div>
                            </>
                          ) : (
                            <>
                              <div>
                                <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                  Lump-Sum Amount ($)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step={500}
                                  value={ev.oneTimeAmount ?? 0}
                                  onChange={(e) => {
                                    const next = [...draft.lifeEvents];
                                    next[idx] = { ...ev, oneTimeAmount: Math.max(0, Number(e.target.value) || 0) };
                                    setDraft((p) => ({ ...p, lifeEvents: next }));
                                  }}
                                  className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                  Destination Bucket
                                </label>
                                <select
                                  value={ev.bucket || 'cash'}
                                  onChange={(e) => {
                                    const next = [...draft.lifeEvents];
                                    next[idx] = { ...ev, bucket: e.target.value === 'taxable' ? 'taxable' : 'cash' };
                                    setDraft((p) => ({ ...p, lifeEvents: next }));
                                  }}
                                  className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs"
                                >
                                  <option value="cash">Cash / HYSA</option>
                                  <option value="taxable">Taxable Investments</option>
                                </select>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'target' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1.5">
                    Long-Term Goal Mode
                  </label>
                  <SegmentedPillControl<LongTermTargetMode>
                    value={lt.mode}
                    onChange={(v) => updateLongTerm('mode', v)}
                    tone="emerald"
                    className="w-full min-w-0"
                    buttonClassName="flex-1 min-w-0"
                    ariaLabel="Long-term target mode"
                    options={[
                      {
                        id: 'passive_income',
                        ariaLabel: 'Passive Income ($/mo)',
                        label: (
                          <>
                            <span className="sm:hidden">Passive Income</span>
                            <span className="hidden sm:inline">Passive Income ($/mo)</span>
                          </>
                        ),
                      },
                      {
                        id: 'target_corpus',
                        ariaLabel: 'Target Portfolio ($)',
                        label: (
                          <>
                            <span className="sm:hidden">Target Portfolio</span>
                            <span className="hidden sm:inline">Target Portfolio ($)</span>
                          </>
                        ),
                      },
                    ]}
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1.5">
                    Horizon Anchor
                  </label>
                  <SegmentedPillControl<LongTermHorizonMode>
                    value={lt.horizonMode}
                    onChange={(v) => updateLongTerm('horizonMode', v)}
                    tone="blue"
                    className="w-full min-w-0"
                    buttonClassName="flex-1 min-w-0"
                    ariaLabel="Long-term horizon mode"
                    options={[
                      { id: 'by_age', label: 'Target Age' },
                      { id: 'by_year', label: 'Calendar Year' },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">Current Age</label>
                  <input
                    type="number"
                    min={16}
                    max={95}
                    value={lt.currentAge}
                    onChange={(e) => {
                      const nextAge = Math.max(16, Math.min(95, Number(e.target.value) || 32));
                      setDraft((prev) => ({
                        ...prev,
                        longTermTarget: {
                          ...prev.longTermTarget,
                          currentAge: nextAge,
                          targetAge: Math.max(nextAge, prev.longTermTarget.targetAge),
                          isDraft: false,
                        },
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                </div>
                {lt.horizonMode === 'by_age' ? (
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">Target Age</label>
                    <input
                      type="number"
                      min={lt.currentAge}
                      max={100}
                      value={lt.targetAge}
                      onChange={(e) => updateLongTerm('targetAge', Math.max(lt.currentAge, Math.min(100, Number(e.target.value) || 50)))}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">Target Year</label>
                    <input
                      type="number"
                      min={new Date().getFullYear()}
                      max={new Date().getFullYear() + 45}
                      value={lt.targetYear}
                      onChange={(e) => updateLongTerm('targetYear', Math.max(new Date().getFullYear(), Number(e.target.value) || new Date().getFullYear() + 15))}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                )}

                {lt.mode === 'passive_income' ? (
                  <>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                        Monthly Passive Target ($)
                      </label>
                      <input
                        type="number"
                        min={100}
                        step={250}
                        value={lt.targetMonthlyPassiveIncome}
                        onChange={(e) => updateLongTerm('targetMonthlyPassiveIncome', Math.max(100, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                        Safe Withdrawal Rate (%)
                      </label>
                      <input
                        type="number"
                        min={1.5}
                        max={10}
                        step={0.25}
                        value={lt.safeWithdrawalRatePct}
                        onChange={(e) => updateLongTerm('safeWithdrawalRatePct', Math.max(1.5, Math.min(10, Number(e.target.value) || 4)))}
                        className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                      />
                    </div>
                  </>
                ) : (
                  <div className="col-span-2">
                    <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                      Target Investable Portfolio ($)
                    </label>
                    <input
                      type="number"
                      min={10000}
                      step={50000}
                      value={lt.targetCorpusAmount}
                      onChange={(e) => updateLongTerm('targetCorpusAmount', Math.max(10000, Number(e.target.value) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={lt.expressInTodaysDollars}
                      onChange={(e) => updateLongTerm('expressInTodaysDollars', e.target.checked)}
                      className="accent-[var(--pf-accent)]"
                    />
                    Express target in today&apos;s purchasing power (inflation-adjusted)
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={lt.includeRetirement}
                      onChange={(e) => updateLongTerm('includeRetirement', e.target.checked)}
                      className="accent-[var(--pf-accent)]"
                    />
                    Include Retirement accounts (401k / IRA) in target corpus
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={lt.creditRentalCashflow}
                      onChange={(e) => updateLongTerm('creditRentalCashflow', e.target.checked)}
                      className="accent-[var(--pf-accent)]"
                    />
                    Credit live rental net cashflow toward passive income target
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                      Other Passive Income ($/mo)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={lt.otherMonthlyPassiveIncome}
                      onChange={(e) => updateLongTerm('otherMonthlyPassiveIncome', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                      Starts at Age (optional)
                    </label>
                    <input
                      type="number"
                      min={16}
                      max={100}
                      value={lt.otherPassiveStartAge ?? ''}
                      placeholder="Always"
                      onChange={(e) => updateLongTerm('otherPassiveStartAge', parseOptionalNumber(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Growth & Inflation Rates */}
              <div className="pt-3 border-t border-[var(--pf-border)]">
                <span className="block text-xs font-semibold text-[var(--pf-ink)] mb-2">
                  Expected Annual Growth &amp; Inflation (Nominal)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--pf-ink-sec)] mb-1">Cash / HYSA Yield (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={15}
                      step={0.25}
                      value={a.cashYieldPct}
                      onChange={(e) => updateAssumption('cashYieldPct', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--pf-ink-sec)] mb-1">Taxable Return (%)</label>
                    <input
                      type="number"
                      min={-5}
                      max={20}
                      step={0.25}
                      value={signedDrafts.taxableReturnPct ?? String(a.taxableReturnPct)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setSignedDrafts((prev) => ({ ...prev, taxableReturnPct: raw }));
                        if (!isPartialSignedToken(raw)) {
                          const n = Number(raw);
                          if (Number.isFinite(n)) updateAssumption('taxableReturnPct', n);
                        }
                      }}
                      onBlur={() => {
                        const raw = signedDrafts.taxableReturnPct;
                        if (raw !== undefined) {
                          const n = Number(raw);
                          updateAssumption('taxableReturnPct', Number.isFinite(n) ? n : 0);
                          clearSignedDraft('taxableReturnPct');
                        }
                      }}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--pf-ink-sec)] mb-1">Retirement Return (%)</label>
                    <input
                      type="number"
                      min={-5}
                      max={20}
                      step={0.25}
                      value={signedDrafts.retirementReturnPct ?? String(a.retirementReturnPct)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setSignedDrafts((prev) => ({ ...prev, retirementReturnPct: raw }));
                        if (!isPartialSignedToken(raw)) {
                          const n = Number(raw);
                          if (Number.isFinite(n)) updateAssumption('retirementReturnPct', n);
                        }
                      }}
                      onBlur={() => {
                        const raw = signedDrafts.retirementReturnPct;
                        if (raw !== undefined) {
                          const n = Number(raw);
                          updateAssumption('retirementReturnPct', Number.isFinite(n) ? n : 0);
                          clearSignedDraft('retirementReturnPct');
                        }
                      }}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--pf-ink-sec)] mb-1">Inflation Rate (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={12}
                      step={0.25}
                      value={a.inflationRatePct}
                      onChange={(e) => updateAssumption('inflationRatePct', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </form>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-[7px] text-xs font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border-strong)] hover:text-[var(--pf-ink)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="assumptions-editor-form"
            className="px-4 py-1.5 rounded-[7px] text-xs font-semibold bg-[var(--pf-accent)] text-[var(--pf-on-accent)] hover:opacity-90 cursor-pointer"
          >
            Save Plan Assumptions
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
