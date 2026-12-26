import { describe, expect, it } from 'vitest';
import { runGoalsSimulation, runMonteCarloConfidenceBands, runScenarioComparison } from '../goalsEngine';
import { DEFAULT_GOALS_PLAN, DEFAULT_WHAT_IF_OVERRIDES, sanitizeGoalsPlan } from '../goalsStorage';
import { GoalsPlanState, LiveBaselineSnapshot } from '../../types/goals';

function makeBaseline(overrides: Partial<LiveBaselineSnapshot> = {}): LiveBaselineSnapshot {
  return {
    hasLiveData: true,
    hasOverrides: false,
    liveLiquidCash: 50_000,
    liveTaxableInvestments: 100_000,
    liveRetirementBalance: 150_000,
    liveMonthlySpending: 4_000,
    liveMonthlyRetirementContribution: 1_500,
    liveRentalNetCashflow: 0,
    liveDetectedStreams: [],
    liveTaxableAccounts: [],
    liveFundingAccounts: [],
    liquidCash: 50_000,
    taxableInvestments: 100_000,
    retirementBalance: 150_000,
    monthlySpending: 4_000,
    monthlyRetirementContribution: 1_500,
    rentalNetCashflow: 0,
    effectiveStreams: [
      {
        id: 's_primary',
        label: 'Primary Salary',
        ownerTag: 'primary',
        sourceKind: 'salary',
        liveMonthlyNet: 9_000,
        effectiveMonthlyNet: 9_000,
        isOverridden: false,
        annualGrowthPct: 3,
        annualBonus: 0,
        bonusMonth: 12,
        enabled: true,
      },
    ],
    totalMonthlyIncome: 9_000,
    monthlySurplus: 5_000,
    savingsRatePct: 55.6,
    baseEmergencyFloor: 24_000,
    ...overrides,
  };
}

describe('goalsEngine', () => {
  const fixedNow = new Date(2026, 5, 1); // 2026-06-01

  it('evaluates fixed_date goal even when higher-priority projected goal is unfunded', () => {
    const plan: GoalsPlanState = structuredClone(DEFAULT_GOALS_PLAN);
    plan.goals = [
      {
        id: 'g_huge',
        title: 'Stretch Villa',
        kind: 'major_purchase',
        templateId: 'custom',
        category: 'other',
        priority: 1,
        targetMode: 'projected',
        targetAmount: 8_000_000,
        fundingBucket: 'cash',
        dedicatedSaved: 0,
        inflationAdjusted: false,
        completed: false,
      },
      {
        id: 'g_car',
        title: 'Fixed Date Car',
        kind: 'major_purchase',
        templateId: 'vehicle',
        category: 'vehicle',
        priority: 2,
        targetMode: 'fixed_date',
        targetDate: '2027-06',
        targetAmount: 20_000,
        fundingBucket: 'cash',
        dedicatedSaved: 0,
        inflationAdjusted: false,
        completed: false,
      },
    ];

    const sim = runGoalsSimulation(plan, makeBaseline(), DEFAULT_WHAT_IF_OVERRIDES, fixedNow);
    const carResult = sim.goalResults.find((r) => r.goalId === 'g_car');
    expect(carResult).toBeDefined();
    expect(['on_track', 'ahead']).toContain(carResult?.status);
  });

  it('applies ev.streamId income_change raise to the targeted stream and compounds wealth upward', () => {
    const basePlan: GoalsPlanState = structuredClone(DEFAULT_GOALS_PLAN);
    basePlan.longTermTarget = { ...basePlan.longTermTarget, currentAge: 32, targetAge: 42 };
    const raisePlan: GoalsPlanState = structuredClone(basePlan);
    raisePlan.lifeEvents = [
      {
        id: 'ev_raise',
        title: 'Promotion',
        type: 'income_change',
        effectiveMonth: '2027-01',
        streamId: 's_primary',
        monthlyDelta: 2_000,
      },
    ];

    const baseline = makeBaseline();
    const simBase = runGoalsSimulation(basePlan, baseline, DEFAULT_WHAT_IF_OVERRIDES, fixedNow);
    const simRaise = runGoalsSimulation(raisePlan, baseline, DEFAULT_WHAT_IF_OVERRIDES, fixedNow);
    expect(simRaise.longTermResult.projectedCorpusNominal).toBeGreaterThan(
      simBase.longTermResult.projectedCorpusNominal
    );
  });

  it('handles zero/sparse baseline without NaN or Infinity', () => {
    const plan: GoalsPlanState = structuredClone(DEFAULT_GOALS_PLAN);
    const zeroBaseline = makeBaseline({
      liquidCash: 0,
      taxableInvestments: 0,
      retirementBalance: 0,
      monthlySpending: 0,
      monthlyRetirementContribution: 0,
      effectiveStreams: [],
      totalMonthlyIncome: 0,
      monthlySurplus: 0,
      savingsRatePct: 0,
      baseEmergencyFloor: 0,
    });
    const sim = runGoalsSimulation(plan, zeroBaseline, DEFAULT_WHAT_IF_OVERRIDES, fixedNow);
    expect(Number.isFinite(sim.longTermResult.projectedCorpusDisplay)).toBe(true);
    expect(Number.isFinite(sim.longTermResult.fundedPct)).toBe(true);
  });

  it('produces deterministic seeded Monte Carlo bands with p10 <= p50 <= p90', () => {
    const plan: GoalsPlanState = structuredClone(DEFAULT_GOALS_PLAN);
    plan.longTermTarget = { ...plan.longTermTarget, currentAge: 32, targetAge: 50 };
    const sim = runGoalsSimulation(plan, makeBaseline(), DEFAULT_WHAT_IF_OVERRIDES, fixedNow);

    const runA = runMonteCarloConfidenceBands(plan, sim, DEFAULT_WHAT_IF_OVERRIDES, {
      trials: 120,
      annualVolatilityPct: 14,
      seed: 12345,
    });
    const runB = runMonteCarloConfidenceBands(plan, sim, DEFAULT_WHAT_IF_OVERRIDES, {
      trials: 120,
      annualVolatilityPct: 14,
      seed: 12345,
    });

    expect(runA).toEqual(runB);
    expect(runA.points.length).toBe(sim.annualTimeline.length);
    for (const pt of runA.points) {
      expect(pt.p10Nominal).toBeLessThanOrEqual(pt.p50Nominal);
      expect(pt.p50Nominal).toBeLessThanOrEqual(pt.p90Nominal);
      expect(pt.p10Real).toBeLessThanOrEqual(pt.p50Real);
      expect(pt.p50Real).toBeLessThanOrEqual(pt.p90Real);
    }
    const last = runA.points[runA.points.length - 1];
    expect(last.p90Nominal).toBeGreaterThan(last.p10Nominal);
  });

  it('runs conservative <= baseline <= stretch scenario comparison and caps savedScenarios at 3', () => {
    const plan: GoalsPlanState = structuredClone(DEFAULT_GOALS_PLAN);
    const comp = runScenarioComparison(plan, makeBaseline(), fixedNow);
    const cEnd = comp.conservative[comp.conservative.length - 1].totalInvestable;
    const bEnd = comp.baseline[comp.baseline.length - 1].totalInvestable;
    const sEnd = comp.stretch[comp.stretch.length - 1].totalInvestable;
    expect(cEnd).toBeLessThanOrEqual(bEnd);
    expect(bEnd).toBeLessThanOrEqual(sEnd);

    const sanitized = sanitizeGoalsPlan({
      ...plan,
      savedScenarios: [
        { id: '1', name: 'S1' },
        { id: '2', name: 'S2' },
        { id: '3', name: 'S3' },
        { id: '4', name: 'S4' },
      ],
    });
    expect(sanitized.savedScenarios?.length).toBe(3);
  });
});
