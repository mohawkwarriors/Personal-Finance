import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plus,
  Trash2,
  Home,
  Car,
  Sparkles,
  GraduationCap,
  Plane,
  Briefcase,
  Wrench,
  CreditCard,
  Target,
  AlertTriangle,
} from 'lucide-react';
import clsx from 'clsx';
import {
  FinancialGoal,
  FundingBucket,
  GoalCostComponent,
  GoalKind,
  GoalTargetMode,
  GoalTemplateId,
} from '../../types/goals';
import { computeMonthlyMortgagePI } from '../../lib/goalsEngine';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { SegmentedPillControl } from '../SegmentedPillControl';

export interface GoalEditorModalProps {
  isOpen: boolean;
  initialGoal: FinancialGoal | null;
  initialTemplate?: GoalTemplateId;
  defaultPriority: number;
  effectiveMonthlyExpenses: number;
  onSave: (goal: FinancialGoal) => void;
  onDelete?: (goalId: string) => void;
  onClose: () => void;
}

interface TemplatePreset {
  id: GoalTemplateId;
  label: string;
  kind: GoalKind;
  category: string;
  defaultTitle: string;
  defaultBucket: FundingBucket;
  defaultTargetMode: GoalTargetMode;
  defaultInflationAdjusted: boolean;
  icon: React.ReactNode;
}

const GOAL_TEMPLATES: TemplatePreset[] = [
  {
    id: 'home_purchase',
    label: 'Home Purchase',
    kind: 'major_purchase',
    category: 'Housing',
    defaultTitle: 'Home Purchase',
    defaultBucket: 'blended',
    defaultTargetMode: 'projected',
    defaultInflationAdjusted: true,
    icon: <Home className="w-3.5 h-3.5" />,
  },
  {
    id: 'vehicle',
    label: 'Vehicle',
    kind: 'major_purchase',
    category: 'Auto',
    defaultTitle: 'Vehicle Purchase',
    defaultBucket: 'cash',
    defaultTargetMode: 'fixed_date',
    defaultInflationAdjusted: false,
    icon: <Car className="w-3.5 h-3.5" />,
  },
  {
    id: 'wedding_event',
    label: 'Major Event',
    kind: 'upcoming_expense',
    category: 'Life Event',
    defaultTitle: 'Upcoming Major Event',
    defaultBucket: 'cash',
    defaultTargetMode: 'fixed_date',
    defaultInflationAdjusted: false,
    icon: <Sparkles className="w-3.5 h-3.5" />,
  },
  {
    id: 'education',
    label: 'Education',
    kind: 'upcoming_expense',
    category: 'Education',
    defaultTitle: 'Education / Tuition Fund',
    defaultBucket: 'blended',
    defaultTargetMode: 'fixed_date',
    defaultInflationAdjusted: true,
    icon: <GraduationCap className="w-3.5 h-3.5" />,
  },
  {
    id: 'sabbatical',
    label: 'Sabbatical',
    kind: 'major_purchase',
    category: 'Career Break',
    defaultTitle: 'Sabbatical / Travel Runway',
    defaultBucket: 'cash',
    defaultTargetMode: 'projected',
    defaultInflationAdjusted: true,
    icon: <Plane className="w-3.5 h-3.5" />,
  },
  {
    id: 'business_launch',
    label: 'Business',
    kind: 'major_purchase',
    category: 'Venture',
    defaultTitle: 'Business Launch Capital',
    defaultBucket: 'blended',
    defaultTargetMode: 'projected',
    defaultInflationAdjusted: false,
    icon: <Briefcase className="w-3.5 h-3.5" />,
  },
  {
    id: 'renovation',
    label: 'Renovation',
    kind: 'upcoming_expense',
    category: 'Home Upgrade',
    defaultTitle: 'Home Renovation',
    defaultBucket: 'cash',
    defaultTargetMode: 'fixed_date',
    defaultInflationAdjusted: false,
    icon: <Wrench className="w-3.5 h-3.5" />,
  },
  {
    id: 'debt_payoff',
    label: 'Debt Payoff',
    kind: 'savings_milestone',
    category: 'Debt Freedom',
    defaultTitle: 'Loan Payoff Milestone',
    defaultBucket: 'cash',
    defaultTargetMode: 'projected',
    defaultInflationAdjusted: false,
    icon: <CreditCard className="w-3.5 h-3.5" />,
  },
  {
    id: 'custom',
    label: 'Custom',
    kind: 'savings_milestone',
    category: 'Milestone',
    defaultTitle: 'Custom Savings Goal',
    defaultBucket: 'cash',
    defaultTargetMode: 'projected',
    defaultInflationAdjusted: false,
    icon: <Target className="w-3.5 h-3.5" />,
  },
];

function defaultFutureYM(monthsAhead = 18): string {
  const d = new Date();
  const total = d.getFullYear() * 12 + d.getMonth() + monthsAhead;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export const GoalEditorModal: React.FC<GoalEditorModalProps> = ({
  isOpen,
  initialGoal,
  initialTemplate,
  defaultPriority,
  effectiveMonthlyExpenses,
  onSave,
  onDelete,
  onClose,
}) => {
  const modalRef = useModalBehavior(isOpen, onClose);
  const isEditing = Boolean(initialGoal);

  const [templateId, setTemplateId] = useState<GoalTemplateId>('custom');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<GoalKind>('savings_milestone');
  const [category, setCategory] = useState('Milestone');
  const [targetMode, setTargetMode] = useState<GoalTargetMode>('projected');
  const [targetDate, setTargetDate] = useState(defaultFutureYM(18));
  const [targetAmount, setTargetAmount] = useState<string>('25000');
  const [fundingBucket, setFundingBucket] = useState<FundingBucket>('cash');
  const [dedicatedSaved, setDedicatedSaved] = useState<string>('0');
  const [inflationAdjusted, setInflationAdjusted] = useState<boolean>(false);
  const [postPurchaseReserveMonths, setPostPurchaseReserveMonths] = useState<string>('0');
  const [postCompletionMonthlyDelta, setPostCompletionMonthlyDelta] = useState<string>('0');
  const [postCompletionDeltaMonths, setPostCompletionDeltaMonths] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [useItemized, setUseItemized] = useState(false);
  const [components, setComponents] = useState<GoalCostComponent[]>([]);

  // Optional Home Purchase quick-helper controls (writes directly into components cleanly)
  const [homePrice, setHomePrice] = useState<string>('600000');
  const [downPaymentPct, setDownPaymentPct] = useState<string>('20');
  const [closingCostsPct, setClosingCostsPct] = useState<string>('3');
  const [furnishingBudget, setFurnishingBudget] = useState<string>('8000');
  const [mortgageRatePct, setMortgageRatePct] = useState<string>('6.5');

  const applyTemplateDefaults = (tplId: GoalTemplateId) => {
    const preset = GOAL_TEMPLATES.find((t) => t.id === tplId) || GOAL_TEMPLATES[GOAL_TEMPLATES.length - 1];
    setTemplateId(tplId);
    setTitle(preset.defaultTitle);
    setKind(preset.kind);
    setCategory(preset.category);
    setFundingBucket(preset.defaultBucket);
    setTargetMode(preset.defaultTargetMode);
    setInflationAdjusted(preset.defaultInflationAdjusted);
    setTargetDate(defaultFutureYM(tplId === 'home_purchase' ? 36 : 18));
    setPostCompletionDeltaMonths('');

    if (tplId === 'home_purchase') {
      const hp = 600000;
      const dpPct = 20;
      const clPct = 3;
      const furn = 8000;
      const resMonths = 6;
      const resAmt = Math.round((Math.max(3000, effectiveMonthlyExpenses) + 1200) * resMonths / 500) * 500;
      setHomePrice(String(hp));
      setDownPaymentPct(String(dpPct));
      setClosingCostsPct(String(clPct));
      setFurnishingBudget(String(furn));
      setMortgageRatePct('6.5');
      setPostPurchaseReserveMonths(String(resMonths));
      setPostCompletionMonthlyDelta('1200');
      setUseItemized(true);
      setComponents([
        { id: 'c_dp', label: `Down Payment (${dpPct}%)`, amount: (hp * dpPct) / 100, kind: 'upfront' },
        { id: 'c_close', label: `Closing Costs (${clPct}%)`, amount: (hp * clPct) / 100, kind: 'upfront' },
        { id: 'c_furn', label: 'Furnishing & Moving', amount: furn, kind: 'upfront' },
        { id: 'c_res', label: `Post-Purchase Reserve (${resMonths}m)`, amount: resAmt, kind: 'reserve' },
      ]);
      setTargetAmount(String((hp * dpPct) / 100 + (hp * clPct) / 100 + furn));
    } else if (tplId === 'vehicle') {
      setUseItemized(true);
      setPostPurchaseReserveMonths('0');
      setPostCompletionMonthlyDelta('0');
      setComponents([
        { id: 'v_down', label: 'Purchase / Down Payment', amount: 25000, kind: 'upfront' },
        { id: 'v_tax', label: 'Tax, Title & Registration', amount: 3000, kind: 'upfront' },
      ]);
      setTargetAmount('28000');
    } else if (tplId === 'sabbatical') {
      const sixMo = Math.round(Math.max(3000, effectiveMonthlyExpenses) * 6 / 500) * 500;
      setUseItemized(true);
      setPostPurchaseReserveMonths('3');
      setPostCompletionMonthlyDelta('0');
      setComponents([
        { id: 's_runway', label: 'Living Runway (6m)', amount: sixMo, kind: 'upfront' },
        { id: 's_health', label: 'Healthcare & Travel', amount: 6000, kind: 'upfront' },
        { id: 's_buf', label: 'Re-entry Reserve', amount: Math.round(sixMo * 0.5), kind: 'reserve' },
      ]);
      setTargetAmount(String(sixMo + 6000));
    } else if (tplId === 'debt_payoff') {
      setUseItemized(false);
      setComponents([]);
      setTargetAmount('20000');
      setPostPurchaseReserveMonths('0');
      setPostCompletionMonthlyDelta('-450');
    } else if (tplId === 'business_launch') {
      setUseItemized(true);
      setPostPurchaseReserveMonths('6');
      setPostCompletionMonthlyDelta('0');
      setComponents([
        { id: 'b_cap', label: 'Startup Capital & Setup', amount: 25000, kind: 'upfront' },
        { id: 'b_run', label: 'Operating Runway Buffer', amount: 15000, kind: 'reserve' },
      ]);
      setTargetAmount('25000');
    } else {
      setUseItemized(false);
      setComponents([]);
      setTargetAmount('20000');
      setPostPurchaseReserveMonths('0');
      setPostCompletionMonthlyDelta('0');
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (initialGoal) {
      setTemplateId(initialGoal.templateId || 'custom');
      setTitle(initialGoal.title);
      setKind(initialGoal.kind);
      setCategory(initialGoal.category);
      setTargetMode(initialGoal.targetMode);
      setTargetDate(initialGoal.targetDate || defaultFutureYM(18));
      setTargetAmount(String(initialGoal.targetAmount));
      setFundingBucket(initialGoal.fundingBucket);
      setDedicatedSaved(String(initialGoal.dedicatedSaved || 0));
      setInflationAdjusted(Boolean(initialGoal.inflationAdjusted));
      setPostPurchaseReserveMonths(String(initialGoal.postPurchaseReserveMonths || 0));
      setPostCompletionMonthlyDelta(String(initialGoal.postCompletionMonthlyDelta || 0));
      setPostCompletionDeltaMonths(
        initialGoal.postCompletionDeltaMonths ? String(initialGoal.postCompletionDeltaMonths) : ''
      );
      setNotes(initialGoal.notes || '');
      const hasComps = Array.isArray(initialGoal.costComponents) && initialGoal.costComponents.length > 0;
      setUseItemized(hasComps);
      setComponents(hasComps ? initialGoal.costComponents!.map((c) => ({ ...c })) : []);
      if (initialGoal.templateMeta) {
        if (initialGoal.templateMeta.homePrice) setHomePrice(String(initialGoal.templateMeta.homePrice));
        if (initialGoal.templateMeta.downPaymentPct) setDownPaymentPct(String(initialGoal.templateMeta.downPaymentPct));
        if (initialGoal.templateMeta.closingCostsPct) setClosingCostsPct(String(initialGoal.templateMeta.closingCostsPct));
        if (initialGoal.templateMeta.furnishingBudget !== undefined)
          setFurnishingBudget(String(initialGoal.templateMeta.furnishingBudget));
        if (initialGoal.templateMeta.mortgageRatePct) setMortgageRatePct(String(initialGoal.templateMeta.mortgageRatePct));
      }
    } else {
      applyTemplateDefaults(initialTemplate || 'custom');
      setDedicatedSaved('0');
      setNotes('');
    }
  }, [isOpen, initialGoal, initialTemplate]);

  const recalcHomeComponents = (hpStr: string, dpStr: string, clStr: string, furnStr: string, resMoStr: string) => {
    const hp = Math.max(0, Number(hpStr) || 0);
    const dp = Math.min(100, Math.max(0, Number(dpStr) || 0));
    const cl = Math.min(20, Math.max(0, Number(clStr) || 0));
    const furn = Math.max(0, Number(furnStr) || 0);
    const resMo = Math.max(0, Number(resMoStr) || 0);
    const delta = Math.max(0, Number(postCompletionMonthlyDelta) || 0);
    const resAmt = resMo > 0 ? Math.round(((Math.max(1000, effectiveMonthlyExpenses) + delta) * resMo) / 100) * 100 : 0;

    const next: GoalCostComponent[] = [
      { id: 'c_dp', label: `Down Payment (${dp}%)`, amount: Math.round((hp * dp) / 100), kind: 'upfront' },
      { id: 'c_close', label: `Closing Costs (${cl}%)`, amount: Math.round((hp * cl) / 100), kind: 'upfront' },
    ];
    if (furn > 0) next.push({ id: 'c_furn', label: 'Furnishing & Moving', amount: Math.round(furn), kind: 'upfront' });
    if (resAmt > 0) next.push({ id: 'c_res', label: `Post-Purchase Reserve (${resMo}m)`, amount: resAmt, kind: 'reserve' });
    setUseItemized(true);
    setComponents(next);
    setTargetAmount(String(next.filter((c) => c.kind === 'upfront').reduce((s, c) => s + c.amount, 0)));
  };

  const summary = useMemo(() => {
    const upfront = useItemized
      ? components.filter((c) => c.kind === 'upfront').reduce((s, c) => s + (Number(c.amount) || 0), 0)
      : Math.max(0, Number(targetAmount) || 0);
    const reserveFromComps = useItemized
      ? components.filter((c) => c.kind === 'reserve').reduce((s, c) => s + (Number(c.amount) || 0), 0)
      : 0;
    const resMo = Math.max(0, Number(postPurchaseReserveMonths) || 0);
    const dynamicRes =
      resMo > 0 ? (Math.max(0, effectiveMonthlyExpenses) + Math.max(0, Number(postCompletionMonthlyDelta) || 0)) * resMo : 0;
    const reserve = Math.max(reserveFromComps, dynamicRes);

    let estMonthlyPI = 0;
    if (templateId === 'home_purchase') {
      const hp = Math.max(0, Number(homePrice) || 0);
      const dp = Math.min(100, Math.max(0, Number(downPaymentPct) || 0));
      const principal = hp * (1 - dp / 100);
      estMonthlyPI = computeMonthlyMortgagePI(principal, Number(mortgageRatePct) || 6.5, 30);
    }

    // Short horizon equity warning check
    let shortHorizonTaxable = false;
    if (targetMode === 'fixed_date' && (fundingBucket === 'taxable' || fundingBucket === 'blended')) {
      const [y, m] = targetDate.split('-').map(Number);
      if (y && m) {
        const now = new Date();
        const months = y * 12 + (m - 1) - (now.getFullYear() * 12 + now.getMonth());
        if (months >= 0 && months < 36) shortHorizonTaxable = true;
      }
    }

    return { upfront, reserve, total: upfront + reserve, estMonthlyPI, shortHorizonTaxable };
  }, [
    useItemized,
    components,
    targetAmount,
    postPurchaseReserveMonths,
    effectiveMonthlyExpenses,
    postCompletionMonthlyDelta,
    templateId,
    homePrice,
    downPaymentPct,
    mortgageRatePct,
    targetMode,
    fundingBucket,
    targetDate,
  ]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const cleanComponents = useItemized
      ? components.filter((c) => c.label.trim() && Number(c.amount) >= 0)
      : undefined;
    const finalUpfront =
      cleanComponents && cleanComponents.some((c) => c.kind === 'upfront')
        ? cleanComponents.filter((c) => c.kind === 'upfront').reduce((s, c) => s + (Number(c.amount) || 0), 0)
        : Math.max(0, Number(targetAmount) || 0);

    const savedGoal: FinancialGoal = {
      id: initialGoal?.id || `goal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      kind,
      templateId,
      category: category.trim() || 'Milestone',
      priority: initialGoal?.priority ?? defaultPriority,
      targetMode,
      targetDate: targetMode === 'fixed_date' ? targetDate : undefined,
      targetAmount: finalUpfront,
      costComponents: cleanComponents && cleanComponents.length > 0 ? cleanComponents : undefined,
      postPurchaseReserveMonths: Math.max(0, Number(postPurchaseReserveMonths) || 0) || undefined,
      postCompletionMonthlyDelta: Number(postCompletionMonthlyDelta) || 0,
      postCompletionDeltaMonths: postCompletionDeltaMonths.trim()
        ? Math.max(1, Math.round(Number(postCompletionDeltaMonths) || 0))
        : null,
      fundingBucket,
      dedicatedSaved: Math.max(0, Number(dedicatedSaved) || 0),
      inflationAdjusted,
      completed: initialGoal?.completed || false,
      notes: notes.trim() || undefined,
      templateMeta:
        templateId === 'home_purchase'
          ? {
              homePrice: Number(homePrice) || 0,
              downPaymentPct: Number(downPaymentPct) || 0,
              closingCostsPct: Number(closingCostsPct) || 0,
              furnishingBudget: Number(furnishingBudget) || 0,
              mortgageRatePct: Number(mortgageRatePct) || 6.5,
            }
          : undefined,
    };

    onSave(savedGoal);
    onClose();
  };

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
        aria-label={isEditing ? 'Edit Financial Goal' : 'Add Financial Goal'}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl overflow-hidden text-[var(--pf-ink)]"
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-[var(--pf-border)] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-[var(--pf-ink)]">
              {isEditing ? `Edit Goal: ${initialGoal?.title}` : 'Add Financial Goal or Upcoming Expense'}
            </h3>
            <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
              Start from any template or customize line items, funding bucket, and ongoing cashflow impact.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-[6px] hover:bg-[var(--pf-surface-alt)] flex items-center justify-center text-[var(--pf-ink-sec)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form id="goal-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Quick Template Selector (available on new goals or to re-seed) */}
          {!isEditing && (
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1.5">
                Quick Template (optional)
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {GOAL_TEMPLATES.map((tpl) => {
                  const active = templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplateDefaults(tpl.id)}
                      className={clsx(
                        'px-2 py-1.5 rounded-[7px] text-[11px] font-medium border flex items-center justify-center gap-1.5 transition cursor-pointer',
                        active
                          ? 'bg-[var(--pf-accent-bg)] border-[var(--pf-accent)]/40 text-[var(--pf-accent-ink)]'
                          : 'bg-[var(--pf-surface-alt)]/60 border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
                      )}
                    >
                      {tpl.icon}
                      <span className="truncate">{tpl.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Core Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                Goal / Expense Name *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Home Down Payment, Car, Wedding, Sabbatical"
                className="w-full px-3 py-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                Category Label
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Housing, Auto, Travel, Education..."
                className="w-full px-3 py-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
              />
            </div>
          </div>

          {/* Target Timing & Funding Bucket */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1.5">
                Timing Mode
              </label>
              <SegmentedPillControl<GoalTargetMode>
                value={targetMode}
                onChange={setTargetMode}
                tone="blue"
                className="w-full"
                buttonClassName="flex-1"
                ariaLabel="Goal timing mode"
                options={[
                  { id: 'projected', label: 'Predict ETA Automatically' },
                  { id: 'fixed_date', label: 'Fixed Target Date' },
                ]}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1.5">
                Funding Bucket
              </label>
              <SegmentedPillControl<FundingBucket>
                value={fundingBucket}
                onChange={setFundingBucket}
                tone="emerald"
                className="w-full"
                buttonClassName="flex-1"
                ariaLabel="Goal funding bucket"
                options={[
                  { id: 'cash', label: 'Cash / HYSA' },
                  { id: 'taxable', label: 'Taxable' },
                  { id: 'blended', label: 'Blended' },
                ]}
              />
            </div>
          </div>

          {targetMode === 'fixed_date' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                  Target Month (YYYY-MM)
                </label>
                <input
                  type="month"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={inflationAdjusted}
                    onChange={(e) => setInflationAdjusted(e.target.checked)}
                    className="rounded accent-[var(--pf-accent)]"
                  />
                  Adjust target cost for future inflation
                </label>
              </div>
            </div>
          )}

          {/* Optional Home Purchase Quick Calculator Helper */}
          {templateId === 'home_purchase' && (
            <div className="p-3 rounded-[8px] bg-[var(--pf-surface-alt)]/60 border border-[var(--pf-border)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--pf-ink)]">
                  Home Purchase Quick Estimator
                </span>
                {summary.estMonthlyPI > 0 && (
                  <span className="text-[11px] text-[var(--pf-ink-sec)] tabular-nums">
                    Est. 30Y P&amp;I: <strong className="text-[var(--pf-ink)]">${Math.round(summary.estMonthlyPI).toLocaleString()}/mo</strong>
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Home Price ($)</label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={homePrice}
                    onChange={(e) => {
                      setHomePrice(e.target.value);
                      recalcHomeComponents(e.target.value, downPaymentPct, closingCostsPct, furnishingBudget, postPurchaseReserveMonths);
                    }}
                    className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Down %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={downPaymentPct}
                    onChange={(e) => {
                      setDownPaymentPct(e.target.value);
                      recalcHomeComponents(homePrice, e.target.value, closingCostsPct, furnishingBudget, postPurchaseReserveMonths);
                    }}
                    className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Closing %</label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    step={0.5}
                    value={closingCostsPct}
                    onChange={(e) => {
                      setClosingCostsPct(e.target.value);
                      recalcHomeComponents(homePrice, downPaymentPct, e.target.value, furnishingBudget, postPurchaseReserveMonths);
                    }}
                    className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Furnishing ($)</label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={furnishingBudget}
                    onChange={(e) => {
                      setFurnishingBudget(e.target.value);
                      recalcHomeComponents(homePrice, downPaymentPct, closingCostsPct, e.target.value, postPurchaseReserveMonths);
                    }}
                    className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Rate % (30Y)</label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    step={0.125}
                    value={mortgageRatePct}
                    onChange={(e) => setMortgageRatePct(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Amount vs Itemized Cost Breakdown */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-[var(--pf-ink-sec)]">
                Cost Structure
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!useItemized && components.length === 0) {
                    setComponents([
                      { id: `c_${Date.now()}`, label: 'Primary Cost', amount: Number(targetAmount) || 0, kind: 'upfront' },
                    ]);
                  }
                  setUseItemized(!useItemized);
                }}
                className="text-[11px] font-medium text-[var(--pf-accent-ink)] hover:underline cursor-pointer"
              >
                {useItemized ? 'Switch to Single Target Amount' : 'Break Down into Itemized Costs'}
              </button>
            </div>

            {!useItemized ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                    Target Amount ($) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    required
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                    Dedicated Saved Earmark ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={dedicatedSaved}
                    onChange={(e) => setDedicatedSaved(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm tabular-nums"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {components.map((comp, idx) => (
                  <div key={comp.id} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={comp.label}
                      onChange={(e) => {
                        const next = [...components];
                        next[idx] = { ...comp, label: e.target.value };
                        setComponents(next);
                      }}
                      placeholder="Line item"
                      className="col-span-5 px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={comp.amount}
                      onChange={(e) => {
                        const next = [...components];
                        next[idx] = { ...comp, amount: Math.max(0, Number(e.target.value) || 0) };
                        setComponents(next);
                      }}
                      className="col-span-3 px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                    <select
                      value={comp.kind}
                      onChange={(e) => {
                        const next = [...components];
                        next[idx] = { ...comp, kind: e.target.value === 'reserve' ? 'reserve' : 'upfront' };
                        setComponents(next);
                      }}
                      className="col-span-3 px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[11px]"
                    >
                      <option value="upfront">Upfront Spend</option>
                      <option value="reserve">Keep as Reserve</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setComponents(components.filter((_, i) => i !== idx))}
                      aria-label="Remove line item"
                      className="col-span-1 h-7 rounded-[6px] hover:bg-[var(--pf-neg-bg)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setComponents([
                        ...components,
                        { id: `c_${Date.now()}`, label: 'Additional Cost', amount: 1000, kind: 'upfront' },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--pf-accent-ink)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Line Item
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[var(--pf-ink-muted)]">Earmarked Saved ($):</span>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={dedicatedSaved}
                      onChange={(e) => setDedicatedSaved(e.target.value)}
                      className="w-24 px-2 py-1 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Post-Completion Cashflow & Reserve Floor */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-[var(--pf-border)]">
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                Post-Goal Monthly Delta ($/mo)
              </label>
              <input
                type="number"
                step={50}
                value={postCompletionMonthlyDelta}
                onChange={(e) => setPostCompletionMonthlyDelta(e.target.value)}
                placeholder="+1200 or -450"
                className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
              />
              <span className="text-[10px] text-[var(--pf-ink-muted)]">
                + higher cost (mortgage) · − freed cash (payoff)
              </span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                Delta Duration (months)
              </label>
              <input
                type="number"
                min={1}
                max={480}
                value={postCompletionDeltaMonths}
                onChange={(e) => setPostCompletionDeltaMonths(e.target.value)}
                placeholder="Blank = ongoing"
                className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
              />
              <span className="text-[10px] text-[var(--pf-ink-muted)]">e.g. 60 for a 5-year loan</span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                Protected Reserve Floor (mos)
              </label>
              <input
                type="number"
                min={0}
                max={36}
                step={1}
                value={postPurchaseReserveMonths}
                onChange={(e) => setPostPurchaseReserveMonths(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
              />
              <span className="text-[10px] text-[var(--pf-ink-muted)]">Kept untouched after goal</span>
            </div>
          </div>

          {targetMode === 'projected' && (
            <label className="inline-flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inflationAdjusted}
                onChange={(e) => setInflationAdjusted(e.target.checked)}
                className="rounded accent-[var(--pf-accent)]"
              />
              Grow target cost with annual inflation until funded
            </label>
          )}

          {summary.shortHorizonTaxable && (
            <div className="p-2.5 rounded-[7px] bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-[11px] text-[var(--pf-ochre-ink)] flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                This goal is under 3 years away and draws from Taxable Investments. Consider Cash / HYSA to avoid short-term market drawdown risk.
              </span>
            </div>
          )}
        </form>

        {/* Footer with Instant Preview */}
        <div className="px-5 py-3 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 text-xs tabular-nums">
            <div>
              <span className="text-[var(--pf-ink-muted)]">Upfront: </span>
              <strong className="text-[var(--pf-ink)]">${Math.round(summary.upfront).toLocaleString()}</strong>
            </div>
            {summary.reserve > 0 && (
              <div>
                <span className="text-[var(--pf-ink-muted)]">+ Reserve Floor: </span>
                <strong className="text-[var(--pf-pos-ink)]">${Math.round(summary.reserve).toLocaleString()}</strong>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isEditing && initialGoal && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(initialGoal.id);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-[7px] text-xs font-medium bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border border-[var(--pf-neg)]/30 hover:opacity-90 cursor-pointer"
              >
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-[7px] text-xs font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border-strong)] hover:text-[var(--pf-ink)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="goal-editor-form"
              className="px-4 py-1.5 rounded-[7px] text-xs font-semibold bg-[var(--pf-accent)] text-[var(--pf-on-accent)] hover:opacity-90 cursor-pointer"
            >
              {isEditing ? 'Save Changes' : 'Add Goal'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
