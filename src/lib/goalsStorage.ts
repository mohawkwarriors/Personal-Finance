import {
  DedicatedAccountTaxMode,
  DedicatedGoalAccount,
  FinancialGoal,
  FundingBucket,
  GoalCostComponent,
  GoalKind,
  GoalPurchaseMode,
  GoalTargetMode,
  GoalTemplateId,
  GoalsPlanState,
  IncomeOwnerTag,
  IncomeSourceKind,
  IncomeStream,
  LifeEvent,
  LifeEventType,
  LiveBaselineSnapshot,
  LongTermTarget,
  PlanAssumptions,
  SavedGoalScenario,
  WhatIfOverrides,
} from '../types/goals';

export const GOALS_PLAN_STORAGE_KEY = 'personal_finance_goals_plan_v1';
export const GOALS_PLAN_UPDATED_EVENT = 'goals-plan-updated';

const VALID_YM = /^\d{4}-(0[1-9]|1[0-2])$/;

export const DEFAULT_WHAT_IF_OVERRIDES: WhatIfOverrides = {
  preset: 'baseline',
  extraMonthlySavings: 0,
  spendReductionPct: 0,
  returnRateDeltaPct: 0,
  inflationDeltaPct: 0,
};

export const DEFAULT_PLAN_ASSUMPTIONS: PlanAssumptions = {
  cashYieldPct: 4.0,
  taxableReturnPct: 7.5,
  retirementReturnPct: 7.5,
  inflationRatePct: 2.5,
  emergencyReserveMonths: 6,
  surplusToTaxablePct: 80,
  taxableLiquidationTaxPct: 0,
  liquidCashOverride: null,
  taxableInvestmentsOverride: null,
  retirementBalanceOverride: null,
  monthlySpendingOverride: null,
  monthlyRetirementContributionOverride: null,
  rentalNetCashflowOverride: null,
};

export const DEFAULT_LONG_TERM_TARGET: LongTermTarget = {
  mode: 'passive_income',
  horizonMode: 'by_age',
  currentAge: 32,
  targetAge: 50,
  targetYear: new Date().getFullYear() + 18,
  targetMonthlyPassiveIncome: 10000,
  targetCorpusAmount: 3000000,
  safeWithdrawalRatePct: 4.0,
  expressInTodaysDollars: true,
  includeRetirement: true,
  creditRentalCashflow: false,
  otherMonthlyPassiveIncome: 0,
  otherPassiveStartAge: null,
  isDraft: true,
};

export const DEFAULT_GOALS_PLAN: GoalsPlanState = {
  version: 1,
  incomeStreams: [],
  assumptions: DEFAULT_PLAN_ASSUMPTIONS,
  goals: [],
  lifeEvents: [],
  longTermTarget: DEFAULT_LONG_TERM_TARGET,
  updatedAt: 0,
};

function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function nullableFinite(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function sanitizeGoalKind(v: unknown): GoalKind {
  if (v === 'major_purchase' || v === 'upcoming_expense' || v === 'savings_milestone') return v;
  return 'savings_milestone';
}

function sanitizeTemplateId(v: unknown): GoalTemplateId | undefined {
  const valid: GoalTemplateId[] = [
    'home_purchase',
    'vehicle',
    'wedding_event',
    'education',
    'sabbatical',
    'business_launch',
    'renovation',
    'debt_payoff',
    'custom',
  ];
  return typeof v === 'string' && valid.includes(v as GoalTemplateId) ? (v as GoalTemplateId) : undefined;
}

function sanitizeFundingBucket(v: unknown): FundingBucket {
  if (v === 'cash' || v === 'taxable' || v === 'blended') return v;
  return 'cash';
}

function sanitizePurchaseMode(v: unknown): GoalPurchaseMode | undefined {
  if (v === 'all_cash') return 'all_cash';
  if (v === 'financed' || v === 'mortgage') return 'financed';
  return undefined;
}

function sanitizeDedicatedAccounts(raw: unknown): DedicatedGoalAccount[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const cleaned: DedicatedGoalAccount[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rawTaxMode = (item as any).taxMode;
    const taxMode: DedicatedAccountTaxMode =
      rawTaxMode === 'ordinary_income' ? 'ordinary_income' : 'capital_gains';
    const rawAccId = (item as any).accountId;
    const accountId =
      typeof rawAccId === 'string' && rawAccId.trim() ? rawAccId.trim() : null;
    const label = String((item as any).label || '').trim().slice(0, 60) || `Investment ${i + 1}`;
    const manualBalance =
      (item as any).manualBalance != null && (item as any).manualBalance !== ''
        ? clampFinite((item as any).manualBalance, 0, 500_000_000, 0)
        : undefined;
    const rawBasisSource = (item as any).costBasisSource;
    const costBasisSource =
      rawBasisSource === 'manual'
        ? 'manual'
        : rawBasisSource === 'auto_holdings'
          ? 'auto_holdings'
          : undefined;
    cleaned.push({
      id: String((item as any).id || `ded_${i}_${Date.now()}`),
      accountId,
      label,
      allocationPct: clampFinite((item as any).allocationPct, 1, 100, 100),
      manualBalance,
      expectedReturnPct: nullableFinite((item as any).expectedReturnPct, -20, 40),
      taxMode,
      costBasisPct: clampFinite((item as any).costBasisPct, 0, 100, 75),
      ...(costBasisSource ? { costBasisSource } : {}),
      taxRatePct: clampFinite(
        (item as any).taxRatePct,
        0,
        60,
        taxMode === 'ordinary_income' ? 35 : 20
      ),
      annualContribution: clampFinite((item as any).annualContribution, 0, 10_000_000, 0),
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeTargetMode(v: unknown): GoalTargetMode {
  return v === 'fixed_date' ? 'fixed_date' : 'projected';
}

function sanitizeOwnerTag(v: unknown): IncomeOwnerTag {
  if (v === 'primary' || v === 'partner' || v === 'joint' || v === 'custom') return v;
  return 'custom';
}

function sanitizeSourceKind(v: unknown): IncomeSourceKind {
  if (v === 'salary' || v === 'business' || v === 'rental' || v === 'other') return v;
  return 'salary';
}

function sanitizeEventType(v: unknown): LifeEventType {
  if (v === 'income_change' || v === 'one_time_inflow' || v === 'recurring_expense_shift') return v;
  return 'income_change';
}

function sanitizeCostComponents(raw: unknown): GoalCostComponent[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const cleaned: GoalCostComponent[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const amount = clampFinite((item as any).amount, 0, 100_000_000, 0);
    const label = String((item as any).label || '').trim().slice(0, 60) || `Item ${i + 1}`;
    const kind = (item as any).kind === 'reserve' ? 'reserve' : 'upfront';
    cleaned.push({
      id: String((item as any).id || `comp_${i}_${Date.now()}`),
      label,
      amount,
      kind,
      color: typeof (item as any).color === 'string' ? (item as any).color : undefined,
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeGoal(raw: any, index: number): FinancialGoal | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim().slice(0, 80);
  if (!title) return null;
  const targetMode = sanitizeTargetMode(raw.targetMode);
  const rawDate = typeof raw.targetDate === 'string' && VALID_YM.test(raw.targetDate) ? raw.targetDate : undefined;
  const costComponents = sanitizeCostComponents(raw.costComponents);
  const upfrontSum = costComponents
    ? costComponents.filter((c) => c.kind === 'upfront').reduce((s, c) => s + c.amount, 0)
    : 0;
  const targetAmount =
    costComponents && upfrontSum > 0
      ? upfrontSum
      : clampFinite(raw.targetAmount, 0, 100_000_000, 0);

  let templateMeta: Record<string, number> | undefined;
  if (raw.templateMeta && typeof raw.templateMeta === 'object' && !Array.isArray(raw.templateMeta)) {
    const meta: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw.templateMeta)) {
      const n = Number(v);
      if (Number.isFinite(n)) meta[k] = n;
    }
    if (Object.keys(meta).length > 0) templateMeta = meta;
  }

  return {
    id: String(raw.id || `goal_${index}_${Date.now()}`),
    title,
    kind: sanitizeGoalKind(raw.kind),
    templateId: sanitizeTemplateId(raw.templateId),
    category: String(raw.category || 'General').trim().slice(0, 40) || 'General',
    priority: Math.round(clampFinite(raw.priority, 1, 999, index + 1)),
    targetMode: targetMode === 'fixed_date' && !rawDate ? 'projected' : targetMode,
    targetDate: rawDate,
    targetAmount,
    costComponents,
    purchaseMode: sanitizePurchaseMode(raw.purchaseMode),
    dedicatedAccounts: sanitizeDedicatedAccounts(raw.dedicatedAccounts),
    postPurchaseReserveMonths:
      raw.postPurchaseReserveMonths != null
        ? clampFinite(raw.postPurchaseReserveMonths, 0, 36, 0)
        : undefined,
    postCompletionMonthlyDelta:
      raw.postCompletionMonthlyDelta != null
        ? clampFinite(raw.postCompletionMonthlyDelta, -100_000, 100_000, 0)
        : 0,
    postCompletionDeltaMonths:
      raw.postCompletionDeltaMonths != null && raw.postCompletionDeltaMonths !== ''
        ? Math.round(clampFinite(raw.postCompletionDeltaMonths, 1, 480, 60))
        : null,
    fundingBucket: sanitizeFundingBucket(raw.fundingBucket),
    dedicatedSaved: clampFinite(raw.dedicatedSaved, 0, 100_000_000, 0),
    inflationAdjusted: typeof raw.inflationAdjusted === 'boolean' ? raw.inflationAdjusted : false,
    completed: Boolean(raw.completed),
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 300) : undefined,
    templateMeta,
  };
}

function sanitizeIncomeStream(raw: any, index: number): IncomeStream | null {
  if (!raw || typeof raw !== 'object') return null;
  const label = String(raw.label || '').trim().slice(0, 60);
  if (!label) return null;
  return {
    id: String(raw.id || `stream_${index}_${Date.now()}`),
    label,
    ownerTag: sanitizeOwnerTag(raw.ownerTag),
    sourceKind: sanitizeSourceKind(raw.sourceKind),
    monthlyNetOverride: nullableFinite(raw.monthlyNetOverride, 0, 5_000_000),
    annualGrowthPct: clampFinite(raw.annualGrowthPct, -20, 50, 3.5),
    annualBonus: clampFinite(raw.annualBonus, 0, 10_000_000, 0),
    bonusMonth: Math.round(clampFinite(raw.bonusMonth, 1, 12, 12)),
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
  };
}

function sanitizeLifeEvent(raw: any, index: number): LifeEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim().slice(0, 80);
  const effectiveMonth = typeof raw.effectiveMonth === 'string' && VALID_YM.test(raw.effectiveMonth) ? raw.effectiveMonth : '';
  if (!title || !effectiveMonth) return null;
  const endMonth =
    typeof raw.endMonth === 'string' && VALID_YM.test(raw.endMonth) && raw.endMonth >= effectiveMonth
      ? raw.endMonth
      : null;
  return {
    id: String(raw.id || `evt_${index}_${Date.now()}`),
    title,
    type: sanitizeEventType(raw.type),
    effectiveMonth,
    endMonth,
    streamId: typeof raw.streamId === 'string' && raw.streamId.trim() ? raw.streamId : null,
    monthlyDelta: raw.monthlyDelta != null ? clampFinite(raw.monthlyDelta, -500_000, 500_000, 0) : 0,
    oneTimeAmount: raw.oneTimeAmount != null ? clampFinite(raw.oneTimeAmount, 0, 100_000_000, 0) : 0,
    bucket: raw.bucket === 'taxable' ? 'taxable' : 'cash',
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 240) : undefined,
  };
}

export function sanitizeGoalsPlan(raw: any): GoalsPlanState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return DEFAULT_GOALS_PLAN;
  }

  const a = raw.assumptions && typeof raw.assumptions === 'object' ? raw.assumptions : {};
  const assumptions: PlanAssumptions = {
    cashYieldPct: clampFinite(a.cashYieldPct, 0, 15, DEFAULT_PLAN_ASSUMPTIONS.cashYieldPct),
    taxableReturnPct: clampFinite(a.taxableReturnPct, -5, 20, DEFAULT_PLAN_ASSUMPTIONS.taxableReturnPct),
    retirementReturnPct: clampFinite(a.retirementReturnPct, -5, 20, DEFAULT_PLAN_ASSUMPTIONS.retirementReturnPct),
    inflationRatePct: clampFinite(a.inflationRatePct, 0, 12, DEFAULT_PLAN_ASSUMPTIONS.inflationRatePct),
    emergencyReserveMonths: clampFinite(a.emergencyReserveMonths, 0, 36, DEFAULT_PLAN_ASSUMPTIONS.emergencyReserveMonths),
    surplusToTaxablePct: clampFinite(a.surplusToTaxablePct, 0, 100, DEFAULT_PLAN_ASSUMPTIONS.surplusToTaxablePct),
    taxableLiquidationTaxPct: clampFinite(a.taxableLiquidationTaxPct, 0, 40, DEFAULT_PLAN_ASSUMPTIONS.taxableLiquidationTaxPct),
    liquidCashOverride: nullableFinite(a.liquidCashOverride, 0, 500_000_000),
    taxableInvestmentsOverride: nullableFinite(a.taxableInvestmentsOverride, 0, 500_000_000),
    retirementBalanceOverride: nullableFinite(a.retirementBalanceOverride, 0, 500_000_000),
    monthlySpendingOverride: nullableFinite(a.monthlySpendingOverride, 0, 5_000_000),
    monthlyRetirementContributionOverride: nullableFinite(a.monthlyRetirementContributionOverride, 0, 500_000),
    rentalNetCashflowOverride: nullableFinite(a.rentalNetCashflowOverride, -500_000, 500_000),
  };

  const lt = raw.longTermTarget && typeof raw.longTermTarget === 'object' ? raw.longTermTarget : {};
  const currentYear = new Date().getFullYear();
  const currentAge = Math.round(clampFinite(lt.currentAge, 16, 95, DEFAULT_LONG_TERM_TARGET.currentAge));
  const targetAge = Math.round(clampFinite(lt.targetAge, currentAge, 100, Math.max(currentAge, DEFAULT_LONG_TERM_TARGET.targetAge)));
  const targetYear = Math.round(clampFinite(lt.targetYear, currentYear, currentYear + 50, currentYear + Math.max(1, targetAge - currentAge)));

  const longTermTarget: LongTermTarget = {
    mode: lt.mode === 'target_corpus' ? 'target_corpus' : 'passive_income',
    horizonMode: lt.horizonMode === 'by_year' ? 'by_year' : 'by_age',
    currentAge,
    targetAge,
    targetYear,
    targetMonthlyPassiveIncome: clampFinite(lt.targetMonthlyPassiveIncome, 100, 1_000_000, DEFAULT_LONG_TERM_TARGET.targetMonthlyPassiveIncome),
    targetCorpusAmount: clampFinite(lt.targetCorpusAmount, 10_000, 500_000_000, DEFAULT_LONG_TERM_TARGET.targetCorpusAmount),
    safeWithdrawalRatePct: clampFinite(lt.safeWithdrawalRatePct, 1.5, 10, DEFAULT_LONG_TERM_TARGET.safeWithdrawalRatePct),
    expressInTodaysDollars: typeof lt.expressInTodaysDollars === 'boolean' ? lt.expressInTodaysDollars : true,
    includeRetirement: typeof lt.includeRetirement === 'boolean' ? lt.includeRetirement : true,
    creditRentalCashflow: typeof lt.creditRentalCashflow === 'boolean' ? lt.creditRentalCashflow : false,
    otherMonthlyPassiveIncome: clampFinite(lt.otherMonthlyPassiveIncome, 0, 1_000_000, 0),
    otherPassiveStartAge:
      lt.otherPassiveStartAge != null && lt.otherPassiveStartAge !== ''
        ? Math.round(clampFinite(lt.otherPassiveStartAge, 16, 100, targetAge))
        : null,
    isDraft: typeof lt.isDraft === 'boolean' ? lt.isDraft : false,
  };

  const goals: FinancialGoal[] = Array.isArray(raw.goals)
    ? raw.goals
        .map((g: any, idx: number) => sanitizeGoal(g, idx))
        .filter((g: FinancialGoal | null): g is FinancialGoal => g !== null)
        .sort((x: FinancialGoal, y: FinancialGoal) => x.priority - y.priority)
        .map((g: FinancialGoal, idx: number) => ({ ...g, priority: idx + 1 }))
    : [];

  const incomeStreams: IncomeStream[] = Array.isArray(raw.incomeStreams)
    ? raw.incomeStreams
        .map((s: any, idx: number) => sanitizeIncomeStream(s, idx))
        .filter((s: IncomeStream | null): s is IncomeStream => s !== null)
    : [];

  const lifeEvents: LifeEvent[] = Array.isArray(raw.lifeEvents)
    ? raw.lifeEvents
        .map((e: any, idx: number) => sanitizeLifeEvent(e, idx))
        .filter((e: LifeEvent | null): e is LifeEvent => e !== null)
        .sort((x: LifeEvent, y: LifeEvent) => x.effectiveMonth.localeCompare(y.effectiveMonth))
    : [];

function sanitizeSavedScenarios(raw: unknown): SavedGoalScenario[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const validPresets = new Set(['conservative', 'baseline', 'stretch']);
  const out: SavedGoalScenario[] = [];
  for (let i = 0; i < raw.length && out.length < 3; i++) {
    const s = raw[i];
    if (!s || typeof s !== 'object') continue;
    const name = String((s as any).name || '').trim().slice(0, 40);
    if (!name) continue;
    const sa = (s as any).assumptions && typeof (s as any).assumptions === 'object' ? (s as any).assumptions : {};
    const sw = (s as any).whatIf && typeof (s as any).whatIf === 'object' ? (s as any).whatIf : {};
    const sm = (s as any).summary && typeof (s as any).summary === 'object' ? (s as any).summary : {};
    const preset = validPresets.has(sw.preset) ? sw.preset : 'baseline';
    out.push({
      id: String((s as any).id || `scen_${i}_${Date.now()}`),
      name,
      savedAt: Number.isFinite(Number((s as any).savedAt)) ? Number((s as any).savedAt) : Date.now(),
      assumptions: {
        cashYieldPct: clampFinite(sa.cashYieldPct, 0, 15, DEFAULT_PLAN_ASSUMPTIONS.cashYieldPct),
        taxableReturnPct: clampFinite(sa.taxableReturnPct, -5, 20, DEFAULT_PLAN_ASSUMPTIONS.taxableReturnPct),
        retirementReturnPct: clampFinite(sa.retirementReturnPct, -5, 20, DEFAULT_PLAN_ASSUMPTIONS.retirementReturnPct),
        inflationRatePct: clampFinite(sa.inflationRatePct, 0, 12, DEFAULT_PLAN_ASSUMPTIONS.inflationRatePct),
        emergencyReserveMonths: clampFinite(sa.emergencyReserveMonths, 0, 36, DEFAULT_PLAN_ASSUMPTIONS.emergencyReserveMonths),
        surplusToTaxablePct: clampFinite(sa.surplusToTaxablePct, 0, 100, DEFAULT_PLAN_ASSUMPTIONS.surplusToTaxablePct),
        taxableLiquidationTaxPct: clampFinite(sa.taxableLiquidationTaxPct, 0, 40, DEFAULT_PLAN_ASSUMPTIONS.taxableLiquidationTaxPct),
        liquidCashOverride: nullableFinite(sa.liquidCashOverride, 0, 500_000_000),
        taxableInvestmentsOverride: nullableFinite(sa.taxableInvestmentsOverride, 0, 500_000_000),
        retirementBalanceOverride: nullableFinite(sa.retirementBalanceOverride, 0, 500_000_000),
        monthlySpendingOverride: nullableFinite(sa.monthlySpendingOverride, 0, 5_000_000),
        monthlyRetirementContributionOverride: nullableFinite(sa.monthlyRetirementContributionOverride, 0, 500_000),
        rentalNetCashflowOverride: nullableFinite(sa.rentalNetCashflowOverride, -500_000, 500_000),
      },
      whatIf: {
        preset,
        extraMonthlySavings: clampFinite(sw.extraMonthlySavings, 0, 250_000, 0),
        spendReductionPct: clampFinite(sw.spendReductionPct, 0, 60, 0),
        returnRateDeltaPct: clampFinite(sw.returnRateDeltaPct, -10, 10, 0),
        inflationDeltaPct: clampFinite(sw.inflationDeltaPct, -5, 10, 0),
      },
      summary: {
        projectedCorpusDisplay: clampFinite(sm.projectedCorpusDisplay, 0, 500_000_000, 0),
        fundedPct: clampFinite(sm.fundedPct, 0, 10_000, 0),
        earliestAchievableAge: nullableFinite(sm.earliestAchievableAge, 16, 120),
        targetAge: Math.round(clampFinite(sm.targetAge, 16, 100, DEFAULT_LONG_TERM_TARGET.targetAge)),
        expressInTodaysDollars: typeof sm.expressInTodaysDollars === 'boolean' ? sm.expressInTodaysDollars : true,
      },
    });
  }
  return out.length > 0 ? out : undefined;
}

  const savedScenarios = sanitizeSavedScenarios(raw.savedScenarios);

  return {
    version: 1,
    incomeStreams,
    assumptions,
    goals,
    lifeEvents,
    longTermTarget,
    ...(savedScenarios ? { savedScenarios } : {}),
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0,
  };
}

export function loadGoalsPlan(): GoalsPlanState {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_GOALS_PLAN;
  try {
    const raw = localStorage.getItem(GOALS_PLAN_STORAGE_KEY);
    if (!raw) return DEFAULT_GOALS_PLAN;
    return sanitizeGoalsPlan(JSON.parse(raw));
  } catch {
    try {
      localStorage.removeItem(GOALS_PLAN_STORAGE_KEY);
    } catch {}
    return DEFAULT_GOALS_PLAN;
  }
}

export function saveGoalsPlan(plan: GoalsPlanState): GoalsPlanState {
  const stamped: GoalsPlanState = {
    ...sanitizeGoalsPlan(plan),
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(GOALS_PLAN_STORAGE_KEY, JSON.stringify(stamped));
      window.dispatchEvent(new Event(GOALS_PLAN_UPDATED_EVENT));
    } catch (e) {
      console.warn('Failed to save goals plan', e);
    }
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goalsPlan: stamped }),
    }).catch(() => {});
  }
  return stamped;
}

/**
 * Timestamp-safe server sync: only adopts serverPlan when it is strictly newer
 * than the local persisted copy (preventing boot-time races from clobbering fresh edits).
 * Returns the winning GoalsPlanState and whether the caller should push local back to server.
 */
export function syncGoalsPlanFromServer(
  serverPlan: unknown
): { plan: GoalsPlanState; shouldPushLocal: boolean } {
  const localPlan = loadGoalsPlan();
  if (!serverPlan || typeof serverPlan !== 'object') {
    return { plan: localPlan, shouldPushLocal: localPlan.updatedAt > 0 };
  }
  const sanitizedServer = sanitizeGoalsPlan(serverPlan);
  if (localPlan.updatedAt > 0 && localPlan.updatedAt >= sanitizedServer.updatedAt) {
    return {
      plan: localPlan,
      shouldPushLocal: localPlan.updatedAt > sanitizedServer.updatedAt,
    };
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(GOALS_PLAN_STORAGE_KEY, JSON.stringify(sanitizedServer));
      window.dispatchEvent(new Event(GOALS_PLAN_UPDATED_EVENT));
    } catch (e) {
      console.warn('Failed to sync goals plan from server', e);
    }
  }
  return { plan: sanitizedServer, shouldPushLocal: false };
}

function addMonthsYM(monthsAhead: number): string {
  const d = new Date();
  const total = d.getFullYear() * 12 + d.getMonth() + monthsAhead;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * Builds an optional, editable example plan tailored gracefully to the user's live baseline
 * (invoked ONLY when the user explicitly clicks "Load Example Plan").
 */
export function createSampleGoalsPlan(
  currentPlan: GoalsPlanState,
  baseline?: LiveBaselineSnapshot
): GoalsPlanState {
  const monthlySpend = baseline && baseline.monthlySpending > 500 ? baseline.monthlySpending : 5500;
  const reserve6m = Math.round((monthlySpend + 1200) * 6 / 500) * 500;

  const sampleGoals: FinancialGoal[] = [
    {
      id: `goal_sample_expense_${Date.now()}`,
      title: 'Upcoming Major Expense',
      kind: 'upcoming_expense',
      templateId: 'wedding_event',
      category: 'Planned Expense',
      priority: 1,
      targetMode: 'fixed_date',
      targetDate: addMonthsYM(14),
      targetAmount: 15000,
      costComponents: [
        { id: 'c_main', label: 'Primary Outlay', amount: 12000, kind: 'upfront' },
        { id: 'c_buf', label: 'Contingency Buffer', amount: 3000, kind: 'upfront' },
      ],
      fundingBucket: 'cash',
      dedicatedSaved: 0,
      inflationAdjusted: false,
      postCompletionMonthlyDelta: 0,
      postCompletionDeltaMonths: null,
      notes: 'Example near-term milestone — edit or replace with your own anticipated expense.',
    },
    {
      id: `goal_sample_home_${Date.now() + 1}`,
      title: 'Home Purchase Down Payment',
      kind: 'major_purchase',
      templateId: 'home_purchase',
      category: 'Housing',
      priority: 2,
      targetMode: 'projected',
      targetAmount: 145000,
      costComponents: [
        { id: 'h_dp', label: 'Down Payment (20%)', amount: 120000, kind: 'upfront' },
        { id: 'h_close', label: 'Closing Costs (3%)', amount: 18000, kind: 'upfront' },
        { id: 'h_move', label: 'Furnishing & Move', amount: 7000, kind: 'upfront' },
        { id: 'h_res', label: 'Post-Purchase Reserve (6m)', amount: reserve6m, kind: 'reserve' },
      ],
      postPurchaseReserveMonths: 6,
      postCompletionMonthlyDelta: 1200,
      postCompletionDeltaMonths: null,
      fundingBucket: 'blended',
      dedicatedSaved: 0,
      inflationAdjusted: true,
      templateMeta: {
        homePrice: 600000,
        downPaymentPct: 20,
        closingCostsPct: 3,
        furnishingBudget: 7000,
        mortgageRatePct: 6.5,
      },
      notes: 'Projected ETA automatically adjusts around earlier planned expenses and career raises.',
    },
  ];

  const sampleEvents: LifeEvent[] = [
    {
      id: `evt_sample_promo_${Date.now()}`,
      title: 'Expected Promotion / Role Step-Up',
      type: 'income_change',
      effectiveMonth: addMonthsYM(18),
      endMonth: null,
      streamId: currentPlan.incomeStreams[0]?.id || null,
      monthlyDelta: 1200,
      notes: 'Example career milestone — customize or remove anytime.',
    },
  ];

  return {
    ...currentPlan,
    goals: sampleGoals,
    lifeEvents: currentPlan.lifeEvents.length > 0 ? currentPlan.lifeEvents : sampleEvents,
    longTermTarget: {
      ...currentPlan.longTermTarget,
      mode: 'passive_income',
      targetMonthlyPassiveIncome: 10000,
      isDraft: false,
    },
    updatedAt: Date.now(),
  };
}
