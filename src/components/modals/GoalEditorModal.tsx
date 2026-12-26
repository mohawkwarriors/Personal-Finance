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
  TrendingUp,
  Check,
  ChevronDown,
} from 'lucide-react';
import clsx from 'clsx';
import {
  DedicatedAccountTaxMode,
  DedicatedGoalAccount,
  FinancialGoal,
  FundingBucket,
  GoalCostComponent,
  GoalKind,
  GoalPurchaseMode,
  GoalSimulationResult,
  GoalTargetMode,
  GoalTemplateId,
  LiveTaxableAccountSnapshot,
} from '../../types/goals';
import {
  computeMonthlyMortgagePI,
  computeMostAppreciatedCostBasis,
  DedicatedCostBasisResolution,
  projectDedicatedAccount,
} from '../../lib/goalsEngine';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { SegmentedPillControl } from '../SegmentedPillControl';
import { CollapsibleTray } from '../MotionPrimitives';

export interface GoalEditorModalProps {
  isOpen: boolean;
  initialGoal: FinancialGoal | null;
  initialTemplate?: GoalTemplateId;
  defaultPriority: number;
  effectiveMonthlyExpenses: number;
  availableInvestmentAccounts?: LiveTaxableAccountSnapshot[];
  existingGoals?: FinancialGoal[];
  existingGoalResults?: GoalSimulationResult[];
  defaultCashYieldPct?: number;
  defaultTaxableReturnPct?: number;
  defaultRetirementReturnPct?: number;
  defaultTaxRatePct?: number;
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
  availableInvestmentAccounts = [],
  existingGoals = [],
  existingGoalResults = [],
  defaultCashYieldPct = 4.0,
  defaultTaxableReturnPct = 7.5,
  defaultRetirementReturnPct = 7.5,
  defaultTaxRatePct = 20,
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

  // Purchase financing mode & Home / Vehicle quick-estimator state
  const [purchaseMode, setPurchaseMode] = useState<GoalPurchaseMode>('financed');
  const [homePrice, setHomePrice] = useState<string>('600000');
  const [downPaymentPct, setDownPaymentPct] = useState<string>('20');
  const [closingCostsPct, setClosingCostsPct] = useState<string>('3');
  const [furnishingBudget, setFurnishingBudget] = useState<string>('8000');
  const [mortgageRatePct, setMortgageRatePct] = useState<string>('6.5');
  const [savedMortgageDownPct, setSavedMortgageDownPct] = useState<string>('20');
  const [savedMortgageClosingPct, setSavedMortgageClosingPct] = useState<string>('3');
  const [savedMortgageDelta, setSavedMortgageDelta] = useState<string>('1200');

  const [vehiclePrice, setVehiclePrice] = useState<string>('32000');
  const [vehicleTaxFeesPct, setVehicleTaxFeesPct] = useState<string>('8');
  const [vehicleDownPct, setVehicleDownPct] = useState<string>('20');
  const [vehicleLoanRatePct, setVehicleLoanRatePct] = useState<string>('6.5');

  // Dedicated funding accounts (Cash/HYSA, Brokerage/RSU/Crypto, Retirement, or manual/unvested)
  const [dedicatedAccounts, setDedicatedAccounts] = useState<DedicatedGoalAccount[]>([]);
  const [dedDrafts, setDedDrafts] = useState<Record<string, string>>({});

  // Option A Progressive Disclosure trays (keep default screen compact & clutter-free)
  const [showCostDetails, setShowCostDetails] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showRetirementAccounts, setShowRetirementAccounts] = useState(false);
  const [expandedDedicatedIds, setExpandedDedicatedIds] = useState<Record<string, boolean>>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const wasOpenRef = React.useRef<boolean>(false);
  const lastGoalIdRef = React.useRef<string | null>(null);

  const clearDedDraft = (key: string) => {
    setDedDrafts((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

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
      setPurchaseMode('financed');
      setHomePrice(String(hp));
      setDownPaymentPct(String(dpPct));
      setClosingCostsPct(String(clPct));
      setFurnishingBudget(String(furn));
      setMortgageRatePct('6.5');
      setSavedMortgageDownPct(String(dpPct));
      setSavedMortgageClosingPct(String(clPct));
      setSavedMortgageDelta('1200');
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
      const vp = 32000;
      const taxPct = 8;
      const taxAmt = Math.round((vp * taxPct) / 100);
      setPurchaseMode('all_cash');
      setVehiclePrice(String(vp));
      setVehicleTaxFeesPct(String(taxPct));
      setVehicleDownPct('20');
      setVehicleLoanRatePct('6.5');
      setUseItemized(true);
      setPostPurchaseReserveMonths('0');
      setPostCompletionMonthlyDelta('0');
      setComponents([
        { id: 'v_cash', label: 'Vehicle Price (100% Cash)', amount: vp, kind: 'upfront' },
        { id: 'v_tax', label: `Tax, Title & Fees (${taxPct}%)`, amount: taxAmt, kind: 'upfront' },
      ]);
      setTargetAmount(String(vp + taxAmt));
    } else if (tplId === 'sabbatical') {
      setPurchaseMode('all_cash');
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
      setPurchaseMode('all_cash');
      setUseItemized(false);
      setComponents([]);
      setTargetAmount('20000');
      setPostPurchaseReserveMonths('0');
      setPostCompletionMonthlyDelta('-450');
    } else if (tplId === 'business_launch') {
      setPurchaseMode('all_cash');
      setUseItemized(true);
      setPostPurchaseReserveMonths('6');
      setPostCompletionMonthlyDelta('0');
      setComponents([
        { id: 'b_cap', label: 'Startup Capital & Setup', amount: 25000, kind: 'upfront' },
        { id: 'b_run', label: 'Operating Runway Buffer', amount: 15000, kind: 'reserve' },
      ]);
      setTargetAmount('25000');
    } else {
      setPurchaseMode('all_cash');
      setUseItemized(false);
      setComponents([]);
      setTargetAmount('20000');
      setPostPurchaseReserveMonths('0');
      setPostCompletionMonthlyDelta('0');
    }
  };

  useEffect(() => {
    const nextGoalId = initialGoal?.id ?? null;
    const justOpened = isOpen && !wasOpenRef.current;
    const switchedGoal = isOpen && lastGoalIdRef.current !== nextGoalId;
    wasOpenRef.current = isOpen;
    lastGoalIdRef.current = nextGoalId;
    if (!justOpened && !switchedGoal) return;
    setConfirmingDelete(false);
    if (initialGoal) {
      const tpl = initialGoal.templateId || 'custom';
      const resolvedMode: GoalPurchaseMode =
        initialGoal.purchaseMode ||
        (tpl === 'home_purchase' && initialGoal.templateMeta?.downPaymentPct === 100
          ? 'all_cash'
          : tpl === 'vehicle'
            ? 'all_cash'
            : 'financed');
      setTemplateId(tpl);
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
      setPurchaseMode(resolvedMode);
      setDedicatedAccounts(
        Array.isArray(initialGoal.dedicatedAccounts)
          ? initialGoal.dedicatedAccounts.map((d) => ({ ...d }))
          : []
      );
      setDedDrafts({});
      setShowCostDetails(false);
      setShowAdvanced(false);
      setExpandedDedicatedIds({});
      const hasLinkedRetirement = Boolean(
        Array.isArray(initialGoal.dedicatedAccounts) &&
          initialGoal.dedicatedAccounts.some((d) => {
            const acc = availableInvestmentAccounts.find((a) => a.id === d.accountId);
            return acc?.accountBucket === 'retirement';
          })
      );
      setShowRetirementAccounts(hasLinkedRetirement);
      const hasComps = Array.isArray(initialGoal.costComponents) && initialGoal.costComponents.length > 0;
      setUseItemized(hasComps);
      setComponents(hasComps ? initialGoal.costComponents!.map((c) => ({ ...c })) : []);
      if (initialGoal.templateMeta) {
        const meta = initialGoal.templateMeta;
        if (meta.homePrice != null) setHomePrice(String(meta.homePrice));
        if (resolvedMode === 'financed' && meta.downPaymentPct != null && meta.downPaymentPct < 100) {
          setDownPaymentPct(String(meta.downPaymentPct));
          setSavedMortgageDownPct(String(meta.downPaymentPct));
        } else {
          setDownPaymentPct('20');
          setSavedMortgageDownPct('20');
        }
        if (meta.closingCostsPct != null) {
          setClosingCostsPct(String(meta.closingCostsPct));
          setSavedMortgageClosingPct(resolvedMode === 'financed' ? String(meta.closingCostsPct) : '3');
        }
        if (meta.furnishingBudget != null) setFurnishingBudget(String(meta.furnishingBudget));
        setMortgageRatePct(meta.mortgageRatePct != null && meta.mortgageRatePct > 0 ? String(meta.mortgageRatePct) : '6.5');
        if (meta.vehiclePrice != null) setVehiclePrice(String(meta.vehiclePrice));
        if (meta.taxFeesPct != null) setVehicleTaxFeesPct(String(meta.taxFeesPct));
        if (resolvedMode === 'financed' && meta.vehicleDownPct != null && meta.vehicleDownPct < 100) {
          setVehicleDownPct(String(meta.vehicleDownPct));
        } else {
          setVehicleDownPct('20');
        }
        setVehicleLoanRatePct(meta.loanRatePct != null && meta.loanRatePct > 0 ? String(meta.loanRatePct) : '6.5');
      } else {
        setDownPaymentPct('20');
        setSavedMortgageDownPct('20');
        setSavedMortgageClosingPct('3');
        setMortgageRatePct('6.5');
        setVehicleDownPct('20');
        setVehicleLoanRatePct('6.5');
      }
      setSavedMortgageDelta(
        resolvedMode === 'financed' ? String(initialGoal.postCompletionMonthlyDelta || 1200) : '1200'
      );
    } else {
      applyTemplateDefaults(initialTemplate || 'custom');
      setDedicatedSaved('0');
      setDedicatedAccounts([]);
      setDedDrafts({});
      setShowCostDetails(false);
      setShowAdvanced(false);
      setShowRetirementAccounts(false);
      setExpandedDedicatedIds({});
      setNotes('');
    }
  }, [isOpen, initialGoal, initialTemplate]);

  const recalcHomeComponents = (
    hpStr: string,
    dpStr: string,
    clStr: string,
    furnStr: string,
    resMoStr: string,
    modeOverride?: GoalPurchaseMode,
    deltaOverride?: string
  ) => {
    const effMode = modeOverride ?? purchaseMode;
    const hp = Math.max(0, Number(hpStr) || 0);
    const dp = Math.min(100, Math.max(0, Number(dpStr) || 0));
    const cl = Math.min(20, Math.max(0, Number(clStr) || 0));
    const furn = Math.max(0, Number(furnStr) || 0);
    const resMo = Math.max(0, Number(resMoStr) || 0);
    const delta = Math.max(0, Number(deltaOverride ?? postCompletionMonthlyDelta) || 0);
    const resAmt = resMo > 0 ? Math.round(((Math.max(1000, effectiveMonthlyExpenses) + delta) * resMo) / 100) * 100 : 0;

    const next: GoalCostComponent[] =
      effMode === 'all_cash'
        ? [
            { id: 'c_home_cash', label: 'Home Purchase (100% Cash)', amount: Math.round(hp), kind: 'upfront' },
            { id: 'c_close', label: `Closing Costs (${cl}%)`, amount: Math.round((hp * cl) / 100), kind: 'upfront' },
          ]
        : [
            { id: 'c_dp', label: `Down Payment (${dp}%)`, amount: Math.round((hp * dp) / 100), kind: 'upfront' },
            { id: 'c_close', label: `Closing Costs (${cl}%)`, amount: Math.round((hp * cl) / 100), kind: 'upfront' },
          ];
    if (furn > 0) next.push({ id: 'c_furn', label: 'Furnishing & Moving', amount: Math.round(furn), kind: 'upfront' });
    if (resAmt > 0) next.push({ id: 'c_res', label: `Post-Purchase Reserve (${resMo}m)`, amount: resAmt, kind: 'reserve' });
    setUseItemized(true);
    setComponents(next);
    setTargetAmount(String(next.filter((c) => c.kind === 'upfront').reduce((s, c) => s + c.amount, 0)));
  };

  const handleHomePurchaseModeChange = (nextMode: GoalPurchaseMode) => {
    if (nextMode === purchaseMode) return;
    setPurchaseMode(nextMode);
    if (nextMode === 'all_cash') {
      setSavedMortgageDownPct(downPaymentPct || '20');
      setSavedMortgageClosingPct(closingCostsPct || '3');
      setSavedMortgageDelta(postCompletionMonthlyDelta || '1200');
      const nextClosing = closingCostsPct === '3' ? '1.5' : closingCostsPct;
      const nextDelta =
        postCompletionMonthlyDelta === '1200' || postCompletionMonthlyDelta === savedMortgageDelta
          ? '0'
          : postCompletionMonthlyDelta;
      setClosingCostsPct(nextClosing);
      setPostCompletionMonthlyDelta(nextDelta);
      if (title.trim() === 'Home Purchase Down Payment' || title.trim() === 'Home Purchase') {
        setTitle('Home Purchase (All Cash)');
      }
      recalcHomeComponents(homePrice, downPaymentPct, nextClosing, furnishingBudget, postPurchaseReserveMonths, 'all_cash', nextDelta);
    } else {
      const nextDown = savedMortgageDownPct || '20';
      const nextClosing = closingCostsPct === '1.5' ? savedMortgageClosingPct || '3' : closingCostsPct;
      const nextDelta = postCompletionMonthlyDelta === '0' ? savedMortgageDelta || '1200' : postCompletionMonthlyDelta;
      setDownPaymentPct(nextDown);
      setClosingCostsPct(nextClosing);
      setPostCompletionMonthlyDelta(nextDelta);
      if (title.trim() === 'Home Purchase (All Cash)') {
        setTitle('Home Purchase');
      }
      recalcHomeComponents(homePrice, nextDown, nextClosing, furnishingBudget, postPurchaseReserveMonths, 'financed', nextDelta);
    }
  };

  const recalcVehicleComponents = (
    vpStr: string,
    taxStr: string,
    downStr: string,
    rateStr: string,
    modeOverride?: GoalPurchaseMode
  ) => {
    const effMode = modeOverride ?? purchaseMode;
    const vp = Math.max(0, Number(vpStr) || 0);
    const taxPct = Math.min(25, Math.max(0, Number(taxStr) || 0));
    const downPct = Math.min(100, Math.max(0, Number(downStr) || 0));
    const rate = Math.max(0, Number(rateStr) || 0);
    const taxAmt = Math.round((vp * taxPct) / 100);

    if (effMode === 'all_cash') {
      const next: GoalCostComponent[] = [
        { id: 'v_cash', label: 'Vehicle Price (100% Cash)', amount: Math.round(vp), kind: 'upfront' },
        { id: 'v_tax', label: `Tax, Title & Fees (${taxPct}%)`, amount: taxAmt, kind: 'upfront' },
      ];
      setUseItemized(true);
      setComponents(next);
      setTargetAmount(String(Math.round(vp) + taxAmt));
      setPostCompletionMonthlyDelta('0');
      setPostCompletionDeltaMonths('');
    } else {
      const downAmt = Math.round((vp * downPct) / 100);
      const loanPrincipal = Math.max(0, vp - downAmt);
      const estMo = Math.round(computeMonthlyMortgagePI(loanPrincipal, rate, 5));
      const next: GoalCostComponent[] = [
        { id: 'v_down', label: `Down Payment (${downPct}%)`, amount: downAmt, kind: 'upfront' },
        { id: 'v_tax', label: `Tax, Title & Fees (${taxPct}%)`, amount: taxAmt, kind: 'upfront' },
      ];
      setUseItemized(true);
      setComponents(next);
      setTargetAmount(String(downAmt + taxAmt));
      setPostCompletionMonthlyDelta(String(estMo));
      setPostCompletionDeltaMonths('60');
    }
  };

  const usedPctByAccountId = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of existingGoals) {
      if (g.id === initialGoal?.id || g.completed) continue;
      if (!Array.isArray(g.dedicatedAccounts)) continue;
      for (const d of g.dedicatedAccounts) {
        if (d.accountId) {
          map.set(d.accountId, (map.get(d.accountId) || 0) + (Number(d.allocationPct) || 0));
        }
      }
    }
    return map;
  }, [existingGoals, initialGoal]);

  const previewHorizonInfo = useMemo(() => {
    if (targetMode === 'fixed_date') {
      const [y, m] = targetDate.split('-').map(Number);
      if (y && m) {
        const now = new Date();
        const diff = Math.max(0, y * 12 + (m - 1) - (now.getFullYear() * 12 + now.getMonth()));
        return { months: diff, label: `at target (${(diff / 12).toFixed(1)}y)` };
      }
    }
    const existingRes = initialGoal
      ? existingGoalResults.find((r) => r.goalId === initialGoal.id)
      : undefined;
    if (existingRes && existingRes.monthsToCompletion != null && existingRes.monthsToCompletion > 0) {
      const m = existingRes.monthsToCompletion;
      return { months: m, label: `at ETA (${(m / 12).toFixed(1)}y)` };
    }
    return { months: 36, label: 'est. 3.0y preview' };
  }, [targetMode, targetDate, initialGoal, existingGoalResults]);

  const liveAccountById = useMemo(() => {
    const m = new Map<string, LiveTaxableAccountSnapshot>();
    for (const acc of availableInvestmentAccounts) m.set(acc.id, acc);
    return m;
  }, [availableInvestmentAccounts]);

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
    if (templateId === 'home_purchase' && purchaseMode === 'financed') {
      const hp = Math.max(0, Number(homePrice) || 0);
      const dp = Math.min(100, Math.max(0, Number(downPaymentPct) || 0));
      const principal = hp * (1 - dp / 100);
      estMonthlyPI = computeMonthlyMortgagePI(principal, Number(mortgageRatePct) || 6.5, 30);
    }

    let estVehiclePayment = 0;
    if (templateId === 'vehicle' && purchaseMode === 'financed') {
      const vp = Math.max(0, Number(vehiclePrice) || 0);
      const vdp = Math.min(100, Math.max(0, Number(vehicleDownPct) || 0));
      const principal = vp * (1 - vdp / 100);
      estVehiclePayment = computeMonthlyMortgagePI(principal, Number(vehicleLoanRatePct) || 6.5, 5);
    }

    let dedicatedStarting = 0;
    let dedicatedProjectedGross = 0;
    let dedicatedProjectedGrowth = 0;
    let dedicatedEstimatedTax = 0;
    let dedicatedProjectedNet = 0;

    const dedicatedBasisResolutions: (DedicatedCostBasisResolution | null)[] = [];
    const dedicatedProjections = dedicatedAccounts.map((d) => {
      const linked = d.accountId ? liveAccountById.get(d.accountId) : undefined;
      const startGross = d.accountId
        ? linked
          ? linked.balance * (Math.min(100, Math.max(0, d.allocationPct)) / 100)
          : Math.max(0, Number(d.manualBalance) || 0)
        : Math.max(0, Number(d.manualBalance) || 0);
      const bucketDefaultReturn =
        linked?.accountBucket === 'cash'
          ? defaultCashYieldPct
          : linked?.accountBucket === 'retirement'
            ? defaultRetirementReturnPct
            : defaultTaxableReturnPct;
      const effReturn =
        d.expectedReturnPct !== null && d.expectedReturnPct !== undefined
          ? d.expectedReturnPct
          : bucketDefaultReturn;

      const basisRes =
        linked && linked.accountBucket !== 'cash' && d.taxMode === 'capital_gains'
          ? computeMostAppreciatedCostBasis({
              earmarkedDollars: startGross,
              accountBalance: linked.balance,
              holdings: linked.holdings,
              fallbackCostBasisPct: d.costBasisPct,
            })
          : null;
      dedicatedBasisResolutions.push(basisRes);

      const useSyncedBasis = Boolean(
        basisRes && basisRes.hasSyncedBasis && d.costBasisSource !== 'manual'
      );

      const proj = projectDedicatedAccount({
        startingGross: startGross,
        annualReturnPct: effReturn,
        taxMode: d.taxMode,
        costBasisPct: d.costBasisPct,
        startingCostBasisDollars: useSyncedBasis ? basisRes!.effectiveCostBasisDollars : undefined,
        taxRatePct: d.taxRatePct,
        annualContribution: d.annualContribution || 0,
        months: previewHorizonInfo.months,
      });
      dedicatedStarting += proj.startingGross;
      dedicatedProjectedGross += proj.projectedGross;
      dedicatedProjectedGrowth += proj.projectedGrowth;
      dedicatedEstimatedTax += proj.estimatedTax;
      dedicatedProjectedNet += proj.projectedNet;
      return proj;
    });

    // Short horizon equity warning check (only warn if funding bucket or a dedicated account uses equities)
    const hasEquityDedicated = dedicatedAccounts.some((d) => {
      const linked = d.accountId ? liveAccountById.get(d.accountId) : undefined;
      return !linked || linked.accountBucket !== 'cash';
    });
    let shortHorizonTaxable = false;
    if (
      targetMode === 'fixed_date' &&
      (fundingBucket === 'taxable' || fundingBucket === 'blended' || hasEquityDedicated)
    ) {
      const [y, m] = targetDate.split('-').map(Number);
      if (y && m) {
        const now = new Date();
        const months = y * 12 + (m - 1) - (now.getFullYear() * 12 + now.getMonth());
        if (months >= 0 && months < 36) shortHorizonTaxable = true;
      }
    }

    return {
      upfront,
      reserve,
      total: upfront + reserve,
      estMonthlyPI,
      estVehiclePayment,
      shortHorizonTaxable,
      dedicatedBasisResolutions,
      dedicatedProjections,
      dedicatedSummary: {
        starting: dedicatedStarting,
        projectedGross: dedicatedProjectedGross,
        projectedGrowth: dedicatedProjectedGrowth,
        estimatedTax: dedicatedEstimatedTax,
        projectedNet: dedicatedProjectedNet,
      },
    };
  }, [
    useItemized,
    components,
    targetAmount,
    postPurchaseReserveMonths,
    effectiveMonthlyExpenses,
    postCompletionMonthlyDelta,
    templateId,
    purchaseMode,
    homePrice,
    downPaymentPct,
    mortgageRatePct,
    vehiclePrice,
    vehicleDownPct,
    vehicleLoanRatePct,
    dedicatedAccounts,
    liveAccountById,
    defaultCashYieldPct,
    defaultTaxableReturnPct,
    defaultRetirementReturnPct,
    previewHorizonInfo.months,
    targetMode,
    fundingBucket,
    targetDate,
  ]);

  if (!isOpen || typeof document === 'undefined') return null;

  const getBucketDefaultReturnPct = (acc?: LiveTaxableAccountSnapshot) => {
    if (acc?.accountBucket === 'cash') return defaultCashYieldPct;
    if (acc?.accountBucket === 'retirement') return defaultRetirementReturnPct;
    return defaultTaxableReturnPct;
  };

  const toggleLiveInvestmentAccount = (acc: LiveTaxableAccountSnapshot) => {
    const existingIdx = dedicatedAccounts.findIndex((d) => d.accountId === acc.id);
    if (existingIdx >= 0) {
      setDedicatedAccounts(dedicatedAccounts.filter((_, i) => i !== existingIdx));
      return;
    }
    const usedElsewhere = usedPctByAccountId.get(acc.id) || 0;
    const availPct = Math.max(1, Math.min(100, Math.round(100 - usedElsewhere)));
    const isCash = acc.accountBucket === 'cash';
    const isRetirement = acc.accountBucket === 'retirement';
    const isTaxFree = Boolean(acc.isTaxFreeAccount || isCash || acc.isRoth || acc.subtypeTag === 'HSA' || acc.subtypeTag === '529');

    if (isCash || isTaxFree) {
      setDedicatedAccounts([
        ...dedicatedAccounts,
        {
          id: `ded_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          accountId: acc.id,
          label: acc.name,
          allocationPct: availPct,
          manualBalance: acc.balance,
          expectedReturnPct: null,
          taxMode: 'capital_gains',
          costBasisPct: 100,
          costBasisSource: 'manual',
          taxRatePct: 0,
          annualContribution: 0,
        },
      ]);
      return;
    }

    if (isRetirement) {
      // Traditional 401(k) / Traditional IRA: taxed as ordinary income (+ optional early withdrawal penalty)
      setDedicatedAccounts([
        ...dedicatedAccounts,
        {
          id: `ded_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          accountId: acc.id,
          label: acc.name,
          allocationPct: availPct,
          manualBalance: acc.balance,
          expectedReturnPct: null,
          taxMode: 'ordinary_income',
          costBasisPct: 0,
          costBasisSource: 'manual',
          taxRatePct: 35,
          annualContribution: 0,
        },
      ]);
      return;
    }

    // Taxable brokerage / RSU / Crypto
    const fallbackBasis = acc.isLikelyRsu ? 85 : 75;
    const initialBasisRes = computeMostAppreciatedCostBasis({
      earmarkedDollars: acc.balance * (availPct / 100),
      accountBalance: acc.balance,
      holdings: acc.holdings,
      fallbackCostBasisPct: fallbackBasis,
    });
    setDedicatedAccounts([
      ...dedicatedAccounts,
      {
        id: `ded_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        accountId: acc.id,
        label: acc.name,
        allocationPct: availPct,
        manualBalance: acc.balance,
        expectedReturnPct: null,
        taxMode: 'capital_gains',
        costBasisPct: initialBasisRes.hasSyncedBasis
          ? Math.round(Math.min(100, Math.max(0, initialBasisRes.effectiveCostBasisPct)) * 10) / 10
          : fallbackBasis,
        costBasisSource: 'auto_holdings',
        taxRatePct: defaultTaxRatePct > 0 ? defaultTaxRatePct : 20,
        annualContribution: 0,
      },
    ]);
  };

  const addUnlinkedDedicatedAccount = (preset: 'unvested_rsu' | 'cash_gift' | 'external' = 'unvested_rsu') => {
    const newId = `ded_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const entry: DedicatedGoalAccount =
      preset === 'cash_gift'
        ? {
            id: newId,
            accountId: null,
            label: 'Cash Gift / External Savings',
            allocationPct: 100,
            manualBalance: 25000,
            expectedReturnPct: defaultCashYieldPct,
            taxMode: 'capital_gains',
            costBasisPct: 100,
            costBasisSource: 'manual',
            taxRatePct: 0,
            annualContribution: 0,
          }
        : preset === 'external'
          ? {
              id: newId,
              accountId: null,
              label: 'External Brokerage / Crypto',
              allocationPct: 100,
              manualBalance: 50000,
              expectedReturnPct: null,
              taxMode: 'capital_gains',
              costBasisPct: 75,
              costBasisSource: 'manual',
              taxRatePct: defaultTaxRatePct > 0 ? defaultTaxRatePct : 20,
              annualContribution: 0,
            }
          : {
              id: newId,
              accountId: null,
              label: 'Unvested RSUs / Equity Award',
              allocationPct: 100,
              manualBalance: 50000,
              expectedReturnPct: null,
              taxMode: 'ordinary_income',
              costBasisPct: 0,
              costBasisSource: 'manual',
              taxRatePct: 35,
              annualContribution: 0,
            };
    setDedicatedAccounts([...dedicatedAccounts, entry]);
    setExpandedDedicatedIds((prev) => ({ ...prev, [newId]: true }));
  };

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
      purchaseMode:
        templateId === 'home_purchase' || templateId === 'vehicle'
          ? purchaseMode
          : initialGoal?.purchaseMode,
      dedicatedAccounts: dedicatedAccounts.length > 0 ? dedicatedAccounts : undefined,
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
              downPaymentPct: purchaseMode === 'all_cash' ? 100 : Number(downPaymentPct) || 0,
              closingCostsPct: Number(closingCostsPct) || 0,
              furnishingBudget: Number(furnishingBudget) || 0,
              mortgageRatePct: purchaseMode === 'all_cash' ? 0 : Number(mortgageRatePct) || 6.5,
            }
          : templateId === 'vehicle'
            ? {
                vehiclePrice: Number(vehiclePrice) || 0,
                taxFeesPct: Number(vehicleTaxFeesPct) || 0,
                vehicleDownPct: purchaseMode === 'all_cash' ? 100 : Number(vehicleDownPct) || 0,
                loanRatePct: purchaseMode === 'all_cash' ? 0 : Number(vehicleLoanRatePct) || 6.5,
              }
            : undefined,
    };

    onSave(savedGoal);
    onClose();
  };

  const primaryFundingAccounts = availableInvestmentAccounts.filter((a) => a.accountBucket !== 'retirement');
  const retirementFundingAccounts = availableInvestmentAccounts.filter((a) => a.accountBucket === 'retirement');

  const bucketLabel =
    fundingBucket === 'cash' ? 'Cash / HYSA' : fundingBucket === 'taxable' ? 'Taxable' : 'Blended';

  const costAccordionTitle =
    templateId === 'home_purchase'
      ? 'Home Financing & Cost Breakdown'
      : templateId === 'vehicle'
        ? 'Vehicle Financing & Tax Breakdown'
        : 'Itemized Cost Breakdown';

  const costAccordionSummary = (() => {
    if (templateId === 'home_purchase') {
      const hp = Math.round(Number(homePrice) || 0);
      const cl = Number(closingCostsPct) || 0;
      const furn = Math.round(Number(furnishingBudget) || 0);
      if (purchaseMode === 'all_cash') {
        return `$${hp.toLocaleString()} home + ${cl}% closing${furn > 0 ? ` + $${furn.toLocaleString()} furnishing` : ''} · $${Math.round(summary.upfront).toLocaleString()} upfront`;
      }
      const dp = Number(downPaymentPct) || 0;
      return `${dp}% down + ${cl}% closing${furn > 0 ? ` + $${furn.toLocaleString()} furnishing` : ''} · $${Math.round(summary.upfront).toLocaleString()} upfront${summary.estMonthlyPI > 0 ? ` · Est. $${Math.round(summary.estMonthlyPI).toLocaleString()}/mo P&I` : ''}`;
    }
    if (templateId === 'vehicle') {
      const vp = Math.round(Number(vehiclePrice) || 0);
      const tx = Number(vehicleTaxFeesPct) || 0;
      if (purchaseMode === 'all_cash') {
        return `$${vp.toLocaleString()} vehicle + ${tx}% tax/fees · $${Math.round(summary.upfront).toLocaleString()} upfront`;
      }
      return `${Number(vehicleDownPct) || 0}% down + ${tx}% tax/fees · $${Math.round(summary.upfront).toLocaleString()} upfront${summary.estVehiclePayment > 0 ? ` · Est. $${Math.round(summary.estVehiclePayment).toLocaleString()}/mo` : ''}`;
    }
    if (useItemized && components.length > 0) {
      return `${components.length} line ${components.length === 1 ? 'item' : 'items'} · $${Math.round(summary.upfront).toLocaleString()} upfront${summary.reserve > 0 ? ` + $${Math.round(summary.reserve).toLocaleString()} reserve` : ''}`;
    }
    return `Single target ($${Math.round(summary.upfront).toLocaleString()}) · Optional line items`;
  })();

  const advancedAccordionSummary = (() => {
    const parts: string[] = [bucketLabel];
    const resMo = Number(postPurchaseReserveMonths) || 0;
    if (resMo > 0) parts.push(`${resMo}m reserve`);
    const delta = Number(postCompletionMonthlyDelta) || 0;
    if (delta !== 0) {
      parts.push(`${delta > 0 ? '+' : '−'}$${Math.abs(Math.round(delta)).toLocaleString()}/mo post-goal`);
    }
    const savedNum = Number(dedicatedSaved) || 0;
    if (savedNum > 0) parts.push(`$${Math.round(savedNum).toLocaleString()} earmarked`);
    if (inflationAdjusted) parts.push('Inflation on');
    return parts.join(' · ');
  })();

  const handleDirectTargetAmountChange = (raw: string) => {
    setTargetAmount(raw);
    if (useItemized && templateId !== 'home_purchase' && templateId !== 'vehicle') {
      const parsed = Math.max(0, Number(raw) || 0);
      const upfrontIdxs = components
        .map((c, i) => (c.kind === 'upfront' ? i : -1))
        .filter((i) => i >= 0);
      if (upfrontIdxs.length === 1) {
        const next = [...components];
        next[upfrontIdxs[0]] = { ...next[upfrontIdxs[0]], amount: parsed };
        setComponents(next);
      } else if (upfrontIdxs.length > 1) {
        const otherUpfront = upfrontIdxs.slice(1).reduce((s, i) => s + (Number(components[i].amount) || 0), 0);
        const next = [...components];
        next[upfrontIdxs[0]] = { ...next[upfrontIdxs[0]], amount: Math.max(0, parsed - otherUpfront) };
        setComponents(next);
      } else {
        setUseItemized(false);
      }
    }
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
              {isEditing ? `Edit Goal: ${initialGoal?.title}` : 'Add Financial Goal'}
            </h3>
            <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
              Set the essentials below — smart defaults handle closing costs, reserves, and taxes unless you expand them.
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

        {/* Scrollable Body — Option A: Compact 4-Field Core + Collapsible Details */}
        <form id="goal-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          {/* Compact Template Strip */}
          {!isEditing && (
            <div className="flex flex-wrap gap-1.5">
              {GOAL_TEMPLATES.map((tpl) => {
                const active = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplateDefaults(tpl.id)}
                    className={clsx(
                      'px-2.5 py-1 rounded-full text-[11px] font-medium border inline-flex items-center gap-1.5 transition cursor-pointer',
                      active
                        ? 'bg-[var(--pf-accent-bg)] border-[var(--pf-accent)]/40 text-[var(--pf-accent-ink)]'
                        : 'bg-[var(--pf-surface-alt)]/60 border-[var(--pf-border)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)]'
                    )}
                  >
                    {tpl.icon}
                    <span>{tpl.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Core Row 1: Goal Name + Smart Target Cost */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <div>
              <div
                className={clsx(
                  'flex items-center mb-1',
                  (templateId === 'home_purchase' || templateId === 'vehicle') && 'sm:min-h-[28px]'
                )}
              >
                <label className="text-[11px] font-medium text-[var(--pf-ink-sec)]">
                  Goal Name *
                </label>
              </div>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Home Purchase, Car, Trip, Tuition"
                className="w-full px-3 py-2 rounded-[8px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
              />
            </div>

            {templateId === 'home_purchase' ? (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-medium text-[var(--pf-ink-sec)]">
                    Home Price ($) *
                  </label>
                  <SegmentedPillControl<GoalPurchaseMode>
                    value={purchaseMode}
                    onChange={handleHomePurchaseModeChange}
                    tone="blue"
                    ariaLabel="Home purchase financing mode"
                    options={[
                      { id: 'financed', label: 'Mortgage' },
                      { id: 'all_cash', label: 'All Cash' },
                    ]}
                  />
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  required
                  value={homePrice}
                  onChange={(e) => {
                    setHomePrice(e.target.value);
                    recalcHomeComponents(e.target.value, downPaymentPct, closingCostsPct, furnishingBudget, postPurchaseReserveMonths);
                  }}
                  className="w-full px-3 py-2 rounded-[8px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm text-[var(--pf-ink)] tabular-nums focus:outline-none focus:border-[var(--pf-accent)]"
                />
                <span className="block text-[10px] text-[var(--pf-ink-muted)] mt-0.5 tabular-nums">
                  {purchaseMode === 'all_cash'
                    ? `All-Cash · $0/mo mortgage · $${Math.round(summary.upfront).toLocaleString()} w/ closing`
                    : `${Number(downPaymentPct) || 0}% down · $${Math.round(summary.upfront).toLocaleString()} upfront${summary.estMonthlyPI > 0 ? ` · ~$${Math.round(summary.estMonthlyPI).toLocaleString()}/mo P&I` : ''}`}
                </span>
              </div>
            ) : templateId === 'vehicle' ? (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-medium text-[var(--pf-ink-sec)]">
                    Vehicle Price ($) *
                  </label>
                  <SegmentedPillControl<GoalPurchaseMode>
                    value={purchaseMode}
                    onChange={(nextMode) => {
                      setPurchaseMode(nextMode);
                      recalcVehicleComponents(vehiclePrice, vehicleTaxFeesPct, vehicleDownPct, vehicleLoanRatePct, nextMode);
                    }}
                    tone="blue"
                    ariaLabel="Vehicle financing mode"
                    options={[
                      { id: 'all_cash', label: 'All Cash' },
                      { id: 'financed', label: 'Financed' },
                    ]}
                  />
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  required
                  value={vehiclePrice}
                  onChange={(e) => {
                    setVehiclePrice(e.target.value);
                    recalcVehicleComponents(e.target.value, vehicleTaxFeesPct, vehicleDownPct, vehicleLoanRatePct);
                  }}
                  className="w-full px-3 py-2 rounded-[8px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm text-[var(--pf-ink)] tabular-nums focus:outline-none focus:border-[var(--pf-accent)]"
                />
                <span className="block text-[10px] text-[var(--pf-ink-muted)] mt-0.5 tabular-nums">
                  {purchaseMode === 'all_cash'
                    ? `All-Cash · $${Math.round(summary.upfront).toLocaleString()} w/ ${Number(vehicleTaxFeesPct) || 0}% tax & fees`
                    : `${Number(vehicleDownPct) || 0}% down · $${Math.round(summary.upfront).toLocaleString()} upfront${summary.estVehiclePayment > 0 ? ` · ~$${Math.round(summary.estVehiclePayment).toLocaleString()}/mo` : ''}`}
                </span>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                  Target Amount ($) *
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  required
                  value={useItemized ? String(Math.round(summary.upfront)) : targetAmount}
                  onChange={(e) => handleDirectTargetAmountChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-[8px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm text-[var(--pf-ink)] tabular-nums focus:outline-none focus:border-[var(--pf-accent)]"
                />
                {useItemized && components.length > 0 && (
                  <span className="block text-[10px] text-[var(--pf-ink-muted)] mt-0.5 tabular-nums">
                    Sum of {components.filter((c) => c.kind === 'upfront').length} upfront line items (editable below)
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Core Row 2: Timing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <div>
              <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                Target Timeline
              </label>
              <SegmentedPillControl<GoalTargetMode>
                value={targetMode}
                onChange={setTargetMode}
                tone="blue"
                className="w-full"
                buttonClassName="flex-1"
                ariaLabel="Goal timing mode"
                options={[
                  { id: 'projected', label: 'Auto ETA' },
                  { id: 'fixed_date', label: 'Target Date' },
                ]}
              />
            </div>

            {targetMode === 'fixed_date' ? (
              <div>
                <label className="block text-[11px] font-medium text-[var(--pf-ink-sec)] mb-1">
                  Target Month (YYYY-MM)
                </label>
                <input
                  type="month"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-[8px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs sm:text-sm text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)]"
                />
              </div>
            ) : (
              <div className="sm:pt-5">
                <p className="text-[11px] text-[var(--pf-ink-muted)] leading-snug">
                  Predicts the earliest month you can fund this goal using your savings surplus and dedicated accounts below.
                </p>
              </div>
            )}
          </div>

          {/* Core Row 3: Dedicated Funding Accounts (Cash/HYSA, Brokerage/RSU/Crypto, Retirement, Custom) */}
          <div className="p-3 rounded-[10px] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[var(--pf-accent-ink)] shrink-0" />
                  <span className="text-[11px] font-semibold text-[var(--pf-ink)]">
                    Dedicate Specific Accounts (Optional)
                  </span>
                </div>
                <p className="text-[10px] text-[var(--pf-ink-muted)] mt-0.5">
                  Tap any cash, brokerage, RSU, or retirement account to ring-fence toward this goal ({previewHorizonInfo.label}).
                </p>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                {retirementFundingAccounts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowRetirementAccounts((prev) => !prev)}
                    className={clsx(
                      'px-2.5 py-1 rounded-full text-[10.5px] font-medium border inline-flex items-center gap-1 cursor-pointer transition',
                      showRetirementAccounts
                        ? 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border-[var(--pf-accent)]/35'
                        : 'bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] border-[var(--pf-border-strong)] hover:text-[var(--pf-ink)]'
                    )}
                  >
                    <span>Retirement ({retirementFundingAccounts.length})</span>
                    <ChevronDown className={clsx('w-3 h-3 transition-transform', showRetirementAccounts && 'rotate-180')} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => addUnlinkedDedicatedAccount('unvested_rsu')}
                  className="px-2.5 py-1 rounded-full text-[10.5px] font-medium bg-[var(--pf-surface)] hover:bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-border-strong)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Custom / Unvested
                </button>
              </div>
            </div>

            {primaryFundingAccounts.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {primaryFundingAccounts.map((acc) => {
                  const selected = dedicatedAccounts.some((d) => d.accountId === acc.id);
                  const usedElsewhere = usedPctByAccountId.get(acc.id) || 0;
                  const availPct = Math.max(0, Math.round(100 - usedElsewhere));
                  const badgeText =
                    acc.subtypeTag || (acc.isLikelyRsu ? 'RSU' : acc.accountBucket === 'cash' ? 'Cash' : 'Taxable');
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={!selected && availPct <= 0}
                      onClick={() => toggleLiveInvestmentAccount(acc)}
                      className={clsx(
                        'px-2.5 py-1.5 rounded-full text-[11px] font-medium border flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                        selected
                          ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/40'
                          : 'bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] border-[var(--pf-border-strong)] hover:text-[var(--pf-ink)]'
                      )}
                    >
                      {selected && <Check className="w-3 h-3 shrink-0" />}
                      <span className="truncate max-w-[165px] py-0.5 -my-0.5 leading-snug">{acc.name}</span>
                      <span
                        className={clsx(
                          'text-[9px] font-semibold px-1.5 py-0.5 leading-none rounded-full shrink-0',
                          acc.accountBucket === 'cash'
                            ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                            : 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]'
                        )}
                      >
                        {badgeText}
                      </span>
                      <span className="tabular-nums opacity-80">${Math.round(acc.balance).toLocaleString()}</span>
                      {usedElsewhere > 0 && (
                        <span className="text-[9px] text-[var(--pf-ink-muted)] tabular-nums">
                          ({availPct}% free)
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <CollapsibleTray isOpen={showRetirementAccounts && retirementFundingAccounts.length > 0}>
              <div className="pt-1.5 border-t border-[var(--pf-border)]/70 space-y-1.5">
                <span className="block text-[10px] text-[var(--pf-ink-muted)]">
                  Retirement &amp; Tax-Advantaged (Roth/HSA/529 default to 0% tax; Traditional 401k/IRA models income tax + penalty)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {retirementFundingAccounts.map((acc) => {
                    const selected = dedicatedAccounts.some((d) => d.accountId === acc.id);
                    const usedElsewhere = usedPctByAccountId.get(acc.id) || 0;
                    const availPct = Math.max(0, Math.round(100 - usedElsewhere));
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        disabled={!selected && availPct <= 0}
                        onClick={() => toggleLiveInvestmentAccount(acc)}
                        className={clsx(
                          'px-2.5 py-1.5 rounded-full text-[11px] font-medium border flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                          selected
                            ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/40'
                            : 'bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] border-[var(--pf-border-strong)] hover:text-[var(--pf-ink)]'
                        )}
                      >
                        {selected && <Check className="w-3 h-3 shrink-0" />}
                        <span className="truncate max-w-[165px] py-0.5 -my-0.5 leading-snug">{acc.name}</span>
                        <span className="text-[9px] font-semibold px-1.5 py-0.5 leading-none rounded-full bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] shrink-0">
                          {acc.subtypeTag || 'Retirement'}
                        </span>
                        <span className="tabular-nums opacity-80">${Math.round(acc.balance).toLocaleString()}</span>
                        {usedElsewhere > 0 && (
                          <span className="text-[9px] text-[var(--pf-ink-muted)] tabular-nums">
                            ({availPct}% free)
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CollapsibleTray>

            {/* Compact Dedicated Account Cards with Collapsible "Tune" Tray */}
            {dedicatedAccounts.length > 0 && (
              <div className="space-y-2">
                {dedicatedAccounts.map((ded, idx) => {
                  const linkedAcc = ded.accountId ? liveAccountById.get(ded.accountId) : undefined;
                  const proj = summary.dedicatedProjections[idx];
                  const basisRes = summary.dedicatedBasisResolutions[idx];
                  const usedElsewhere = ded.accountId ? usedPctByAccountId.get(ded.accountId) || 0 : 0;
                  const maxAllocPct = Math.max(1, Math.round(100 - usedElsewhere));
                  const useSyncedBasis = Boolean(
                    basisRes && basisRes.hasSyncedBasis && ded.costBasisSource !== 'manual'
                  );
                  const allocPresets = Array.from(
                    new Set([25, 50, 75, 100].filter((p) => p <= maxAllocPct).concat(maxAllocPct < 100 ? [maxAllocPct] : []))
                  ).sort((a, b) => a - b);
                  const isExpanded = Boolean(expandedDedicatedIds[ded.id]);
                  const bucketDefaultReturn = getBucketDefaultReturnPct(linkedAcc);

                  const allocKey = `${ded.id}:alloc`;
                  const manualBalKey = `${ded.id}:manualBal`;
                  const returnKey = `${ded.id}:ret`;
                  const basisKey = `${ded.id}:basis`;
                  const taxRateKey = `${ded.id}:tax`;
                  const contribKey = `${ded.id}:contrib`;

                  const displayBasisVal = useSyncedBasis && basisRes
                    ? Math.round(basisRes.effectiveCostBasisPct * 10) / 10
                    : ded.costBasisPct;

                  const syncedSlicesTooltip =
                    basisRes && basisRes.selectedSlices.length > 0
                      ? `Most-appreciated-first liquidation order:\n` +
                        basisRes.selectedSlices
                          .map(
                            (s) =>
                              `${s.symbol}: $${Math.round(s.allocatedValue).toLocaleString()} sold · $${Math.round(s.allocatedCostBasis).toLocaleString()} basis (${s.basisPct.toFixed(1)}% basis, ${s.gainPct >= 0 ? '+' : ''}${s.gainPct.toFixed(0)}% gain)`
                          )
                          .join('\n')
                      : undefined;

                  return (
                    <div
                      key={ded.id}
                      data-dedicated-account-card={ded.accountId || ded.id}
                      className="p-2.5 rounded-[9px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] space-y-2"
                    >
                      {/* Compact Always-Visible Header Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          {linkedAcc ? (
                            <>
                              <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">
                                {linkedAcc.name}
                              </span>
                              <span
                                className={clsx(
                                  'text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0',
                                  linkedAcc.accountBucket === 'cash'
                                    ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                                    : linkedAcc.accountBucket === 'retirement'
                                      ? 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)]'
                                      : 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)]'
                                )}
                              >
                                {linkedAcc.subtypeTag || (linkedAcc.isLikelyRsu ? 'RSU' : 'Taxable')}
                              </span>
                              {useSyncedBasis && basisRes && (
                                <span
                                  title={syncedSlicesTooltip}
                                  className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] shrink-0 tabular-nums"
                                >
                                  Synced {Math.round(basisRes.effectiveCostBasisPct)}% basis
                                </span>
                              )}
                              {ded.taxRatePct === 0 && !useSyncedBasis && (
                                <span className="text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] shrink-0">
                                  0% tax
                                </span>
                              )}
                            </>
                          ) : (
                            <input
                              type="text"
                              value={ded.label}
                              onChange={(e) => {
                                const next = [...dedicatedAccounts];
                                next[idx] = { ...ded, label: e.target.value };
                                setDedicatedAccounts(next);
                              }}
                              placeholder="Account, grant, or gift label"
                              className="w-full max-w-[205px] px-2 py-1 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs font-medium"
                            />
                          )}
                        </div>

                        {/* Inline Share % (Linked) OR Current Value (Custom) + Tune + Remove */}
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0 max-w-full sm:shrink-0">
                          {linkedAcc ? (
                            <div className="flex items-center gap-1">
                              <div className="flex items-center gap-0.5 bg-[var(--pf-surface-alt)] rounded-full p-0.5 border border-[var(--pf-border)]">
                                {allocPresets.map((pct) => (
                                  <button
                                    key={pct}
                                    type="button"
                                    onClick={() => {
                                      clearDedDraft(allocKey);
                                      const next = [...dedicatedAccounts];
                                      next[idx] = { ...ded, allocationPct: pct };
                                      setDedicatedAccounts(next);
                                    }}
                                    className={clsx(
                                      'text-[9.5px] px-1.5 py-0.5 rounded-full cursor-pointer tabular-nums transition',
                                      Math.round(ded.allocationPct) === pct
                                        ? 'bg-[var(--pf-surface)] text-[var(--pf-ink)] font-semibold shadow-xs'
                                        : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                                    )}
                                  >
                                    {pct}%
                                  </button>
                                ))}
                              </div>
                              <div className="relative w-[62px]">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  aria-label={`Share percentage for ${linkedAcc.name}`}
                                  min={1}
                                  max={maxAllocPct}
                                  step="any"
                                  value={allocKey in dedDrafts ? dedDrafts[allocKey] : String(ded.allocationPct)}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setDedDrafts((prev) => ({ ...prev, [allocKey]: raw }));
                                    if (raw.trim() === '') return;
                                    const parsed = Number(raw);
                                    if (Number.isFinite(parsed) && parsed >= 1) {
                                      const clamped = Math.min(maxAllocPct, parsed);
                                      const next = [...dedicatedAccounts];
                                      next[idx] = { ...ded, allocationPct: clamped };
                                      setDedicatedAccounts(next);
                                    }
                                  }}
                                  onBlur={() => {
                                    const raw = dedDrafts[allocKey];
                                    if (raw !== undefined) {
                                      const parsed = Number(raw);
                                      const clamped = Number.isFinite(parsed)
                                        ? Math.min(maxAllocPct, Math.max(1, parsed))
                                        : ded.allocationPct;
                                      const next = [...dedicatedAccounts];
                                      next[idx] = { ...ded, allocationPct: clamped };
                                      setDedicatedAccounts(next);
                                      clearDedDraft(allocKey);
                                    }
                                  }}
                                  className="w-full pl-1.5 pr-4 py-0.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[11px] tabular-nums text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-[var(--pf-ink-muted)]">
                                  %
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="relative w-[104px]">
                              <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-[var(--pf-ink-muted)]">
                                $
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                aria-label="Custom account value"
                                min={0}
                                step="any"
                                value={manualBalKey in dedDrafts ? dedDrafts[manualBalKey] : String(ded.manualBalance ?? 0)}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setDedDrafts((prev) => ({ ...prev, [manualBalKey]: raw }));
                                  if (raw.trim() === '') return;
                                  const parsed = Number(raw);
                                  if (Number.isFinite(parsed) && parsed >= 0) {
                                    const next = [...dedicatedAccounts];
                                    next[idx] = { ...ded, manualBalance: parsed };
                                    setDedicatedAccounts(next);
                                  }
                                }}
                                onBlur={() => {
                                  const raw = dedDrafts[manualBalKey];
                                  if (raw !== undefined) {
                                    const parsed = Number(raw);
                                    const next = [...dedicatedAccounts];
                                    next[idx] = { ...ded, manualBalance: Number.isFinite(parsed) ? Math.max(0, parsed) : 0 };
                                    setDedicatedAccounts(next);
                                    clearDedDraft(manualBalKey);
                                  }
                                }}
                                className="w-full pl-4 pr-2 py-0.5 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[11px] tabular-nums"
                              />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDedicatedIds((prev) => ({ ...prev, [ded.id]: !prev[ded.id] }))
                            }
                            aria-expanded={isExpanded}
                            className={clsx(
                              'px-2 py-0.5 rounded-full text-[10px] font-medium border inline-flex items-center gap-0.5 cursor-pointer transition',
                              isExpanded
                                ? 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border-[var(--pf-accent)]/35'
                                : 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border-[var(--pf-border)] hover:text-[var(--pf-ink)]'
                            )}
                          >
                            <span>Tune</span>
                            <ChevronDown className={clsx('w-3 h-3 transition-transform', isExpanded && 'rotate-180')} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDedicatedAccounts(dedicatedAccounts.filter((_, i) => i !== idx))}
                            aria-label="Remove dedicated account"
                            className="w-6 h-6 rounded-[5px] hover:bg-[var(--pf-neg-bg)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Compact 1-Line Live Impact Readout */}
                      {proj && (
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10.5px] text-[var(--pf-ink-muted)] tabular-nums">
                          <span>
                            ${Math.round(proj.startingGross).toLocaleString()} earmarked →{' '}
                            <strong className="text-[var(--pf-pos-ink)]">
                              ${Math.round(proj.projectedNet).toLocaleString()} net
                            </strong>
                            <span className="opacity-85">
                              {' '}(
                              {proj.projectedGrowth >= 0 ? '+' : ''}
                              ${Math.round(proj.projectedGrowth).toLocaleString()} growth
                              {proj.estimatedTax > 0
                                ? ` · −$${Math.round(proj.estimatedTax).toLocaleString()} tax`
                                : ' · $0 tax'}
                              )
                            </span>
                          </span>
                          {useSyncedBasis && basisRes && basisRes.selectedSlices.length > 0 && (
                            <span title={syncedSlicesTooltip} className="text-[9.5px] text-[var(--pf-ink-muted)] truncate">
                              Top gain:{' '}
                              {basisRes.selectedSlices
                                .slice(0, 2)
                                .map((s) => `${s.symbol} ${Math.round(s.basisPct)}%`)
                                .join(', ')}
                              {basisRes.selectedSlices.length > 2 ? ` +${basisRes.selectedSlices.length - 2}` : ''}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Collapsible Fine-Tuning Controls */}
                      <CollapsibleTray isOpen={isExpanded}>
                        <div className="pt-2 border-t border-[var(--pf-border)] space-y-2">
                          {!linkedAcc && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] text-[var(--pf-ink-muted)]">Quick preset:</span>
                              {[
                                { id: 'rsu', label: 'Unvested RSU (35% ord)', apply: { label: 'Unvested RSUs / Equity Award', taxMode: 'ordinary_income' as DedicatedAccountTaxMode, costBasisPct: 0, taxRatePct: 35, expectedReturnPct: null } },
                                { id: 'gift', label: 'Cash Gift (0% tax)', apply: { label: 'Cash Gift / External Savings', taxMode: 'capital_gains' as DedicatedAccountTaxMode, costBasisPct: 100, taxRatePct: 0, expectedReturnPct: defaultCashYieldPct } },
                                { id: 'ext', label: 'External Brokerage (20% CG)', apply: { label: 'External Brokerage / Crypto', taxMode: 'capital_gains' as DedicatedAccountTaxMode, costBasisPct: 75, taxRatePct: 20, expectedReturnPct: null } },
                              ].map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    clearDedDraft(basisKey);
                                    clearDedDraft(taxRateKey);
                                    clearDedDraft(returnKey);
                                    const next = [...dedicatedAccounts];
                                    next[idx] = { ...ded, ...p.apply, costBasisSource: 'manual' };
                                    setDedicatedAccounts(next);
                                  }}
                                  className="px-2 py-0.5 rounded-full text-[9.5px] bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-accent-bg)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-accent-ink)] border border-[var(--pf-border)] cursor-pointer"
                                >
                                  {p.label}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                Est. Growth (%/yr)
                              </label>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={-20}
                                max={40}
                                step="any"
                                value={
                                  returnKey in dedDrafts
                                    ? dedDrafts[returnKey]
                                    : ded.expectedReturnPct === null
                                      ? ''
                                      : String(ded.expectedReturnPct)
                                }
                                placeholder={`Plan (${bucketDefaultReturn}%)`}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setDedDrafts((prev) => ({ ...prev, [returnKey]: raw }));
                                  const trimmed = raw.trim();
                                  if (trimmed === '') {
                                    const next = [...dedicatedAccounts];
                                    next[idx] = { ...ded, expectedReturnPct: null };
                                    setDedicatedAccounts(next);
                                    return;
                                  }
                                  const parsed = Number(trimmed);
                                  if (Number.isFinite(parsed)) {
                                    const next = [...dedicatedAccounts];
                                    next[idx] = { ...ded, expectedReturnPct: Math.min(40, Math.max(-20, parsed)) };
                                    setDedicatedAccounts(next);
                                  }
                                }}
                                onBlur={() => clearDedDraft(returnKey)}
                                className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                              />
                              <span className="text-[9px] text-[var(--pf-ink-muted)]">Blank = plan return rate</span>
                            </div>

                            <div>
                              <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                Tax Treatment
                              </label>
                              <SegmentedPillControl<DedicatedAccountTaxMode>
                                value={ded.taxMode}
                                onChange={(nextMode) => {
                                  clearDedDraft(basisKey);
                                  clearDedDraft(taxRateKey);
                                  const next = [...dedicatedAccounts];
                                  const nextRate =
                                    nextMode === 'ordinary_income' && ded.taxRatePct <= 22
                                      ? 35
                                      : nextMode === 'capital_gains' && ded.taxRatePct >= 30
                                        ? defaultTaxRatePct > 0
                                          ? defaultTaxRatePct
                                          : 20
                                        : ded.taxRatePct;
                                  next[idx] = {
                                    ...ded,
                                    taxMode: nextMode,
                                    costBasisPct: nextMode === 'ordinary_income' ? 0 : ded.costBasisPct || 75,
                                    taxRatePct: nextRate,
                                  };
                                  setDedicatedAccounts(next);
                                }}
                                tone="amber"
                                className="w-full"
                                buttonClassName="flex-1"
                                ariaLabel="Dedicated account tax mode"
                                options={[
                                  { id: 'capital_gains', label: 'Cap Gains' },
                                  { id: 'ordinary_income', label: 'Ordinary' },
                                ]}
                              />
                            </div>

                            {ded.taxMode === 'capital_gains' && (
                              <div title={syncedSlicesTooltip}>
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                  <label className="text-[10px] text-[var(--pf-ink-muted)] truncate">
                                    Cost Basis (%)
                                  </label>
                                  {useSyncedBasis && basisRes ? (
                                    <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] shrink-0">
                                      Synced
                                    </span>
                                  ) : basisRes && basisRes.hasSyncedBasis ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        clearDedDraft(basisKey);
                                        const next = [...dedicatedAccounts];
                                        next[idx] = {
                                          ...ded,
                                          costBasisSource: 'auto_holdings',
                                          costBasisPct: Math.round(Math.min(100, Math.max(0, basisRes.effectiveCostBasisPct)) * 10) / 10,
                                        };
                                        setDedicatedAccounts(next);
                                      }}
                                      className="text-[9px] px-1 rounded bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] font-medium cursor-pointer shrink-0 tabular-nums"
                                    >
                                      Auto ({Math.round(basisRes.effectiveCostBasisPct)}%)
                                    </button>
                                  ) : null}
                                </div>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  max={useSyncedBasis ? undefined : 100}
                                  step="any"
                                  value={basisKey in dedDrafts ? dedDrafts[basisKey] : String(displayBasisVal)}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setDedDrafts((prev) => ({ ...prev, [basisKey]: raw }));
                                    if (raw.trim() === '') return;
                                    const parsed = Number(raw);
                                    if (Number.isFinite(parsed)) {
                                      const val = Math.min(100, Math.max(0, parsed));
                                      const next = [...dedicatedAccounts];
                                      next[idx] = { ...ded, costBasisPct: val, costBasisSource: 'manual' };
                                      setDedicatedAccounts(next);
                                    }
                                  }}
                                  onBlur={() => {
                                    const raw = dedDrafts[basisKey];
                                    if (raw !== undefined) {
                                      const parsed = Number(raw);
                                      const val = Number.isFinite(parsed)
                                        ? Math.min(100, Math.max(0, parsed))
                                        : ded.costBasisPct;
                                      const next = [...dedicatedAccounts];
                                      next[idx] = { ...ded, costBasisPct: val, costBasisSource: 'manual' };
                                      setDedicatedAccounts(next);
                                      clearDedDraft(basisKey);
                                    }
                                  }}
                                  className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                                />
                                <span className="block text-[9px] text-[var(--pf-ink-muted)] truncate">
                                  {linkedAcc?.accountBucket === 'cash'
                                    ? 'Cash principal (no cap gains)'
                                    : useSyncedBasis && basisRes && basisRes.selectedSlices.length > 0
                                      ? `Top gain: ${basisRes.selectedSlices.slice(0, 2).map((s) => `${s.symbol} ${Math.round(s.basisPct)}%`).join(', ')}`
                                      : basisRes?.hasHoldingsWithoutBasis
                                        ? 'Broker omitted cost basis · enter %'
                                        : '100% = just vested / no gain'}
                                </span>
                              </div>
                            )}

                            <div>
                              <div className="flex items-center justify-between gap-1 mb-0.5">
                                <label className="text-[10px] text-[var(--pf-ink-muted)] whitespace-nowrap">Tax Rate (%)</label>
                                <div className="flex items-center gap-0.5">
                                  {[0, 15, 20, 35].map((pct) => (
                                    <button
                                      key={pct}
                                      type="button"
                                      onClick={() => {
                                        clearDedDraft(taxRateKey);
                                        const next = [...dedicatedAccounts];
                                        next[idx] = { ...ded, taxRatePct: pct };
                                        setDedicatedAccounts(next);
                                      }}
                                      className={clsx(
                                        'text-[9px] px-1 rounded cursor-pointer tabular-nums',
                                        Math.round(ded.taxRatePct) === pct
                                          ? 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] font-semibold'
                                          : 'text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
                                      )}
                                    >
                                      {pct}%
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                max={60}
                                step="any"
                                value={taxRateKey in dedDrafts ? dedDrafts[taxRateKey] : String(ded.taxRatePct)}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setDedDrafts((prev) => ({ ...prev, [taxRateKey]: raw }));
                                  if (raw.trim() === '') return;
                                  const parsed = Number(raw);
                                  if (Number.isFinite(parsed)) {
                                    const val = Math.min(60, Math.max(0, parsed));
                                    const next = [...dedicatedAccounts];
                                    next[idx] = { ...ded, taxRatePct: val };
                                    setDedicatedAccounts(next);
                                  }
                                }}
                                onBlur={() => {
                                  const raw = dedDrafts[taxRateKey];
                                  if (raw !== undefined) {
                                    const parsed = Number(raw);
                                    const val = Number.isFinite(parsed)
                                      ? Math.min(60, Math.max(0, parsed))
                                      : ded.taxRatePct;
                                    const next = [...dedicatedAccounts];
                                    next[idx] = { ...ded, taxRatePct: val };
                                    setDedicatedAccounts(next);
                                    clearDedDraft(taxRateKey);
                                  }
                                }}
                                className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">
                                Future Vests / Add ($/yr)
                              </label>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                value={contribKey in dedDrafts ? dedDrafts[contribKey] : String(ded.annualContribution || 0)}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setDedDrafts((prev) => ({ ...prev, [contribKey]: raw }));
                                  if (raw.trim() === '') return;
                                  const parsed = Number(raw);
                                  if (Number.isFinite(parsed) && parsed >= 0) {
                                    const next = [...dedicatedAccounts];
                                    next[idx] = { ...ded, annualContribution: parsed };
                                    setDedicatedAccounts(next);
                                  }
                                }}
                                onBlur={() => {
                                  const raw = dedDrafts[contribKey];
                                  if (raw !== undefined) {
                                    const parsed = Number(raw);
                                    const next = [...dedicatedAccounts];
                                    next[idx] = {
                                      ...ded,
                                      annualContribution: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                                    };
                                    setDedicatedAccounts(next);
                                    clearDedDraft(contribKey);
                                  }
                                }}
                                className="w-full px-2 py-1 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                              />
                              <span className="text-[9px] text-[var(--pf-ink-muted)]">Outside monthly salary surplus</span>
                            </div>
                          </div>
                        </div>
                      </CollapsibleTray>
                    </div>
                  );
                })}

                {dedicatedAccounts.length > 1 && (
                  <div className="px-2.5 py-1.5 rounded-[7px] bg-[var(--pf-surface)] border border-[var(--pf-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-[var(--pf-ink-muted)]">
                        Start: <strong className="text-[var(--pf-ink)]">${Math.round(summary.dedicatedSummary.starting).toLocaleString()}</strong>
                      </span>
                      <span className="text-[var(--pf-ink-muted)]">
                        Growth:{' '}
                        <strong className={summary.dedicatedSummary.projectedGrowth >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'}>
                          {summary.dedicatedSummary.projectedGrowth >= 0 ? '+' : ''}${Math.round(summary.dedicatedSummary.projectedGrowth).toLocaleString()}
                        </strong>
                      </span>
                      <span className="text-[var(--pf-ink-muted)]">
                        Taxes: <strong className="text-[var(--pf-ochre-ink)]">−${Math.round(summary.dedicatedSummary.estimatedTax).toLocaleString()}</strong>
                      </span>
                      <span className="text-[var(--pf-ink-muted)]">
                        Est. Net: <strong className="text-[var(--pf-pos-ink)]">${Math.round(summary.dedicatedSummary.projectedNet).toLocaleString()}</strong>
                      </span>
                    </div>
                    <span className="text-[9px] text-[var(--pf-ink-muted)]">Zero double-counting</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Accordion 1: Cost Breakdown & Financing Details */}
          <div className="rounded-[10px] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCostDetails((prev) => !prev)}
              aria-expanded={showCostDetails}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--pf-surface-alt)]/80 transition cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[var(--pf-ink)]">{costAccordionTitle}</div>
                <div className="text-[10.5px] text-[var(--pf-ink-muted)] truncate tabular-nums mt-0.5">
                  {costAccordionSummary}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] inline-flex items-center gap-1 shrink-0">
                <span>{showCostDetails ? 'Hide' : 'Edit'}</span>
                <ChevronDown className={clsx('w-3 h-3 transition-transform', showCostDetails && 'rotate-180')} />
              </span>
            </button>

            <CollapsibleTray isOpen={showCostDetails}>
              <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--pf-border)] space-y-3">
                {/* Home Purchase Estimator Controls */}
                {templateId === 'home_purchase' && (
                  <div
                    className={clsx(
                      'grid grid-cols-2 gap-2',
                      purchaseMode === 'all_cash' ? 'sm:grid-cols-2' : 'sm:grid-cols-4'
                    )}
                  >
                    {purchaseMode === 'financed' && (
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
                            setSavedMortgageDownPct(e.target.value);
                            recalcHomeComponents(homePrice, e.target.value, closingCostsPct, furnishingBudget, postPurchaseReserveMonths);
                          }}
                          className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                        />
                      </div>
                    )}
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
                          if (purchaseMode === 'financed') setSavedMortgageClosingPct(e.target.value);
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
                    {purchaseMode === 'financed' && (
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
                    )}
                  </div>
                )}

                {/* Vehicle Estimator Controls */}
                {templateId === 'vehicle' && (
                  <div
                    className={clsx(
                      'grid grid-cols-2 gap-2',
                      purchaseMode === 'all_cash' ? 'sm:grid-cols-1' : 'sm:grid-cols-3'
                    )}
                  >
                    <div>
                      <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Tax &amp; Fees %</label>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        step={0.5}
                        value={vehicleTaxFeesPct}
                        onChange={(e) => {
                          setVehicleTaxFeesPct(e.target.value);
                          recalcVehicleComponents(vehiclePrice, e.target.value, vehicleDownPct, vehicleLoanRatePct);
                        }}
                        className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                      />
                    </div>
                    {purchaseMode === 'financed' && (
                      <>
                        <div>
                          <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Down %</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={vehicleDownPct}
                            onChange={(e) => {
                              setVehicleDownPct(e.target.value);
                              recalcVehicleComponents(vehiclePrice, vehicleTaxFeesPct, e.target.value, vehicleLoanRatePct);
                            }}
                            className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--pf-ink-muted)] mb-0.5">Rate % (60m)</label>
                          <input
                            type="number"
                            min={0}
                            max={25}
                            step={0.25}
                            value={vehicleLoanRatePct}
                            onChange={(e) => {
                              setVehicleLoanRatePct(e.target.value);
                              recalcVehicleComponents(vehiclePrice, vehicleTaxFeesPct, vehicleDownPct, e.target.value);
                            }}
                            className="w-full px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Itemized Cost Rows */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-medium text-[var(--pf-ink-sec)]">
                      {useItemized ? 'Itemized Line Items' : 'Using Single Target Amount'}
                    </span>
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
                      {useItemized ? 'Switch to Single Target' : 'Split into Line Items'}
                    </button>
                  </div>

                  {useItemized && (
                    <div className="space-y-1.5">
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
                            className="col-span-5 px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs"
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
                            className="col-span-3 px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                          />
                          <select
                            value={comp.kind}
                            onChange={(e) => {
                              const next = [...components];
                              next[idx] = { ...comp, kind: e.target.value === 'reserve' ? 'reserve' : 'upfront' };
                              setComponents(next);
                            }}
                            className="col-span-3 px-2 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[11px]"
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
                      <button
                        type="button"
                        onClick={() =>
                          setComponents([
                            ...components,
                            { id: `c_${Date.now()}`, label: 'Additional Cost', amount: 2500, kind: 'upfront' },
                          ])
                        }
                        className="px-2.5 py-1 rounded-[6px] bg-[var(--pf-surface)] hover:bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] font-medium text-[var(--pf-ink-sec)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Add Line Item
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </CollapsibleTray>
          </div>

          {/* Collapsible Accordion 2: Funding & Advanced Settings */}
          <div className="rounded-[10px] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              aria-expanded={showAdvanced}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--pf-surface-alt)]/80 transition cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[var(--pf-ink)]">Funding &amp; Advanced Settings</div>
                <div className="text-[10.5px] text-[var(--pf-ink-muted)] truncate tabular-nums mt-0.5">
                  {advancedAccordionSummary}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-sec)] inline-flex items-center gap-1 shrink-0">
                <span>{showAdvanced ? 'Hide' : 'Customize'}</span>
                <ChevronDown className={clsx('w-3 h-3 transition-transform', showAdvanced && 'rotate-180')} />
              </span>
            </button>

            <CollapsibleTray isOpen={showAdvanced}>
              <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[var(--pf-border)] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] font-medium text-[var(--pf-ink-sec)] mb-1">
                      Primary Savings Bucket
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
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-medium text-[var(--pf-ink-sec)] mb-1">
                        Category
                      </label>
                      <input
                        type="text"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="Housing, Auto..."
                        className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs text-[var(--pf-ink)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-medium text-[var(--pf-ink-sec)] mb-1">
                        Cash Earmark ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={dedicatedSaved}
                        onChange={(e) => setDedicatedSaved(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-medium text-[var(--pf-ink-sec)] mb-1">
                      Post-Goal Monthly Delta ($/mo)
                    </label>
                    <input
                      type="number"
                      step={50}
                      value={postCompletionMonthlyDelta}
                      onChange={(e) => setPostCompletionMonthlyDelta(e.target.value)}
                      placeholder={purchaseMode === 'all_cash' ? '0' : '+1200 or -450'}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                    <span className="text-[9.5px] text-[var(--pf-ink-muted)]">
                      {templateId === 'home_purchase' && purchaseMode === 'all_cash'
                        ? '$0 mortgage · e.g. tax/HOA − rent'
                        : '+ higher cost · − freed cash'}
                    </span>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-[var(--pf-ink-sec)] mb-1">
                      Delta Duration (mos)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={480}
                      value={postCompletionDeltaMonths}
                      onChange={(e) => setPostCompletionDeltaMonths(e.target.value)}
                      placeholder="Blank = ongoing"
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                    <span className="text-[9.5px] text-[var(--pf-ink-muted)]">e.g. 60 for a 5-year loan</span>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-medium text-[var(--pf-ink-sec)] mb-1">
                      Protected Reserve (mos)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={36}
                      step={1}
                      value={postPurchaseReserveMonths}
                      onChange={(e) => setPostPurchaseReserveMonths(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-[6px] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-xs tabular-nums"
                    />
                    <span className="text-[9.5px] text-[var(--pf-ink-muted)]">Kept untouched after goal</span>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={inflationAdjusted}
                    onChange={(e) => setInflationAdjusted(e.target.checked)}
                    className="rounded accent-[var(--pf-accent)]"
                  />
                  Adjust target cost for annual inflation until funded
                </label>
              </div>
            </CollapsibleTray>
          </div>

          {summary.shortHorizonTaxable && (
            <div className="p-2.5 rounded-[8px] bg-[var(--pf-ochre-bg)] border border-[var(--pf-ochre)]/30 text-[11px] text-[var(--pf-ochre-ink)] flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                This goal is under 3 years away and uses equity investments. Factor in short-term market volatility when relying on invested funds.
              </span>
            </div>
          )}
        </form>

        {/* Footer with Instant Preview */}
        <div className="px-5 py-3 border-t border-[var(--pf-border)] bg-[var(--pf-surface-alt)]/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <div>
              <span className="text-[var(--pf-ink-muted)]">Upfront: </span>
              <strong className="text-[var(--pf-ink)]">${Math.round(summary.upfront).toLocaleString()}</strong>
            </div>
            {dedicatedAccounts.length > 0 && (
              <div>
                <span className="text-[var(--pf-ink-muted)]">Dedicated Net: </span>
                <strong className="text-[var(--pf-accent-ink)]">${Math.round(summary.dedicatedSummary.projectedNet).toLocaleString()}</strong>
              </div>
            )}
            {summary.reserve > 0 && (
              <div>
                <span className="text-[var(--pf-ink-muted)]">+ Reserve Floor: </span>
                <strong className="text-[var(--pf-pos-ink)]">${Math.round(summary.reserve).toLocaleString()}</strong>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {isEditing && initialGoal && onDelete && (
              confirmingDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(initialGoal.id);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-[7px] text-xs font-semibold bg-[var(--pf-neg)] text-[var(--pf-on-neg)] hover:opacity-90 cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="px-2.5 py-1.5 rounded-[7px] text-xs font-medium bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] border border-[var(--pf-border)] hover:text-[var(--pf-ink)] cursor-pointer"
                  >
                    Keep
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="px-3 py-1.5 rounded-[7px] text-xs font-medium bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border border-[var(--pf-neg)]/30 hover:opacity-90 cursor-pointer"
                >
                  Delete
                </button>
              )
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
