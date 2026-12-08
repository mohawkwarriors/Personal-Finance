import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Area,
  AreaChart,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Target,
  TrendingUp,
  Wallet,
  Calendar,
  Sparkles,
  Plus,
  Pencil,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  RotateCcw,
  Check,
  AlertTriangle,
  PieChart as PieChartIcon,
  Users,
  X,
  CheckCircle2,
} from 'lucide-react';
import clsx from 'clsx';
import {
  FinancialGoal,
  GoalSimulationResult,
  GoalTemplateId,
  GoalsPlanState,
  GoalsSimulationOutput,
  ScenarioComparisonSeries,
  WhatIfOverrides,
} from '../../types/goals';
import {
  CardHeight,
  CardSize,
  getKpiHeroSizeClass,
  normalizeDensity,
} from '../../layoutConfig';
import {
  CARD_DESIGN_RULES,
  getCardRowBudget,
  NORDIC_AREA_CURSOR,
  NORDIC_AREA_CHART_MARGIN,
  NORDIC_AREA_YAXIS_PADDING,
  getNordicActiveDot,
  getEdgeMinMaxLabels,
  computeAreaYDomain,
} from '../../cardDesignRules';
import {
  CardFooter,
  CardFrame,
  CardHeader,
  CardHeroMetric,
  CardMetricStrip,
  CardProgressBar,
  ChartEdgeMinMaxTicks,
  GraphToggleChip,
  SegmentedPillControl,
} from '../cards/CardPrimitives';
import {
  CardCategoryBreakdown,
  CategoryBreakdownItem,
} from '../cards/CardCategoryBreakdown';
import { formatMonthKeyLabel } from '../../lib/goalsEngine';
import { DEFAULT_WHAT_IF_OVERRIDES } from '../../lib/goalsStorage';
import { useStableGradientId } from '../../lib/chartPlottingUtils';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import type { AssumptionsModalTab } from '../modals/PlanningAssumptionsModal';

export interface GoalsCardSharedProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  title?: string;
  plan: GoalsPlanState;
  simulation: GoalsSimulationOutput;
  scenarioComparison?: ScenarioComparisonSeries;
  whatIf: WhatIfOverrides;
  selectedGoalId?: string | null;
  onSelectGoalId?: (goalId: string) => void;
  onUpdatePlan: (updater: (prev: GoalsPlanState) => GoalsPlanState) => void;
  onUpdateWhatIf: (updater: (prev: WhatIfOverrides) => WhatIfOverrides) => void;
  onResetWhatIf: () => void;
  onOpenAddGoal: (template?: GoalTemplateId) => void;
  onOpenEditGoal: (goal: FinancialGoal) => void;
  onOpenAssumptions: (initialTab?: AssumptionsModalTab) => void;
  onLoadSamplePlan?: () => void;
  onJumpToGoalsTab?: () => void;
}

const NORDIC_BREAKDOWN_COLORS = [
  '#5C9CE6', // Nordic blue
  '#64B88E', // Nordic sage/emerald
  '#9B82C9', // Nordic lavender
  '#D9A760', // Nordic ochre
  '#7C85C9', // Nordic indigo
  '#E07A70', // Nordic rose
];

function formatCompactMoney(val: number, showSign = false): string {
  const safe = Number.isFinite(val) ? val : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : showSign && safe > 0 ? '+' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`;
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

function getStatusBadge(status: GoalSimulationResult['status']): { label: string; className: string } {
  switch (status) {
    case 'completed':
      return {
        label: 'Done',
        className: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/30',
      };
    case 'ahead':
      return {
        label: 'Ready',
        className: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/30',
      };
    case 'on_track':
      return {
        label: 'On Track',
        className: 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/30',
      };
    case 'projected':
      return {
        label: 'Projected',
        className: 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border-[var(--pf-accent)]/30',
      };
    case 'behind':
      return {
        label: 'Behind',
        className: 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border-[var(--pf-ochre)]/30',
      };
    case 'past_due':
      return {
        label: 'Past Due',
        className: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border-[var(--pf-neg)]/30',
      };
    case 'unreachable':
    default:
      return {
        label: 'Needs Surplus',
        className: 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border-[var(--pf-neg)]/30',
      };
  }
}

function formatBucketTag(bucket: 'cash' | 'taxable' | 'blended'): string {
  if (bucket === 'cash') return 'Cash';
  if (bucket === 'taxable') return 'Taxable';
  return 'Blended';
}

/* ============================================================================
 * 1. Monthly Plan Surplus KPI Card (`goals_stat_monthly_surplus`)
 * ============================================================================ */
export const GoalsMonthlySurplusStatCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title = 'Monthly Plan Surplus',
  simulation,
}) => {
  const {
    effectiveMonthlyIncome,
    effectiveMonthlyExpenses,
    effectiveMonthlySurplus,
    effectiveSavingsRatePct,
  } = simulation;
  const isPositive = effectiveMonthlySurplus >= 0;

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={title}
        icon={<Wallet className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />}
        right={
          <span
            className={clsx(
              'text-[10px] font-semibold px-1.5 py-0.5 rounded-[5px] border tabular-nums whitespace-nowrap',
              isPositive
                ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/25'
                : 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border-[var(--pf-neg)]/25'
            )}
          >
            {effectiveSavingsRatePct.toFixed(0)}% saved
          </span>
        }
      />

      <CardHeroMetric
        height={cardHeight}
        density={layoutDensity}
        value={effectiveMonthlySurplus}
        showSign="always"
        suffix="/mo"
        valueClassName={isPositive ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'}
        className={cardHeight === 1 ? 'mt-auto' : undefined}
      />

      {cardHeight >= 2 && (
        <>
          <CardMetricStrip
            className="my-auto"
            columns={2}
            compact={cardHeight === 2}
            items={[
              {
                label: 'Monthly Income',
                value: formatCompactMoney(effectiveMonthlyIncome),
                valueClassName: 'text-[var(--pf-ink)]',
              },
              {
                label: 'Monthly Spend',
                value: formatCompactMoney(effectiveMonthlyExpenses),
                valueClassName: 'text-[var(--pf-ink-sec)]',
              },
            ]}
          />
          <CardFooter
            density={layoutDensity}
            left={
              simulation.baseline.hasLiveData
                ? simulation.baseline.hasOverrides
                  ? 'Live accounts + custom overrides'
                  : 'Auto-synced from trailing 12M flow'
                : 'Manual baseline configured'
            }
          />
        </>
      )}
    </CardFrame>
  );
};

/* ============================================================================
 * 2. Next Milestone ETA KPI Card (`goals_stat_next_milestone`)
 * ============================================================================ */
export const GoalsNextMilestoneStatCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title = 'Next Milestone ETA',
  simulation,
  onOpenAddGoal,
  onSelectGoalId,
}) => {
  const nextGoal = simulation.goalResults.find((g) => g.status !== 'completed') || null;
  const badge = nextGoal ? getStatusBadge(nextGoal.status) : null;

  const etaDisplay = !nextGoal
    ? 'No Goals Yet'
    : nextGoal.status === 'past_due'
      ? 'Past Target Date'
      : nextGoal.status === 'unreachable'
        ? 'Needs Surplus'
        : nextGoal.targetMode === 'fixed_date'
          ? formatMonthKeyLabel(nextGoal.targetDate)
          : nextGoal.monthsToCompletion === 0
            ? 'Ready Now'
            : formatMonthKeyLabel(nextGoal.projectedCompletionMonth);

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={title}
        icon={<Calendar className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />}
        right={
          badge ? (
            <span className={clsx('text-[10px] font-semibold px-1.5 py-0.5 rounded-[5px] border whitespace-nowrap', badge.className)}>
              {badge.label}
            </span>
          ) : undefined
        }
      />

      {!nextGoal ? (
        <div className="mt-auto flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-[var(--pf-ink-muted)] truncate">Add a goal to forecast ETA</span>
          <button
            type="button"
            onClick={() => onOpenAddGoal()}
            className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/30 shrink-0 cursor-pointer"
          >
            + Add
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => onSelectGoalId?.(nextGoal.goalId)}
            className={clsx(
              'text-left min-w-0 cursor-pointer group',
              cardHeight === 1 ? 'mt-auto' : 'mt-2'
            )}
          >
            <div className={clsx(getKpiHeroSizeClass(cardHeight), 'leading-tight font-semibold text-[var(--pf-ink)] truncate group-hover:text-[var(--pf-accent-ink)] transition-colors')}>
              {etaDisplay}
            </div>
            <div className="text-[11px] leading-snug text-[var(--pf-ink-muted)] truncate mt-0.5">
              {nextGoal.title}
              {nextGoal.monthsToCompletion != null && nextGoal.monthsToCompletion > 0
                ? ` · ${nextGoal.monthsToCompletion} mos`
                : ''}
            </div>
          </button>

          {cardHeight >= 2 && (
            <>
              <div className="my-auto space-y-1.5">
                <CardProgressBar
                  pct={Math.min(100, Math.max(0, nextGoal.progressPct))}
                  color={
                    nextGoal.status === 'behind' || nextGoal.status === 'past_due'
                      ? 'var(--pf-ochre)'
                      : nextGoal.status === 'unreachable'
                        ? 'var(--pf-neg)'
                        : 'var(--pf-accent)'
                  }
                  size="standard"
                  ariaLabel={`${nextGoal.title} funding progress`}
                />
                <CardMetricStrip
                  columns={2}
                  compact
                  items={[
                    { label: 'Allocated Now', value: formatCompactMoney(nextGoal.allocatedNow) },
                    { label: 'Upfront Target', value: formatCompactMoney(nextGoal.upfrontToday) },
                  ]}
                />
              </div>
              <CardFooter
                density={layoutDensity}
                left={
                  nextGoal.shortfallAtDate > 1
                    ? `Short ${formatCompactMoney(nextGoal.shortfallAtDate)} · Add +${formatCompactMoney(nextGoal.requiredExtraMonthly)}/mo`
                    : nextGoal.dedicatedAccountsCount > 0
                      ? `${Math.round(nextGoal.progressPct)}% funded (${formatBucketTag(nextGoal.fundingBucket)} + ${nextGoal.dedicatedAccountsCount} Inv · est. ${formatCompactMoney(nextGoal.dedicatedProjectedNet)} net)`
                      : `${Math.round(nextGoal.progressPct)}% funded (${formatBucketTag(nextGoal.fundingBucket)})`
                }
              />
            </>
          )}
        </>
      )}
    </CardFrame>
  );
};

/* ============================================================================
 * 3. Long-Term Target Readiness KPI Card (`goals_stat_long_term_target`)
 * ============================================================================ */
export const GoalsLongTermTargetStatCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title,
  simulation,
}) => {
  const lt = simulation.longTermResult;
  const horizonLabel = lt.horizonMode === 'by_age' ? `Age ${lt.targetAge}` : `${lt.targetYear}`;
  const cardTitle =
    title ||
    (lt.mode === 'passive_income' ? `Passive Income (${horizonLabel})` : `Target Wealth (${horizonLabel})`);

  const statusTone =
    lt.status === 'on_track'
      ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/30'
      : lt.status === 'close'
        ? 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border-[var(--pf-ochre)]/30'
        : 'bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border-[var(--pf-neg)]/30';

  const heroVal =
    lt.mode === 'passive_income' ? lt.projectedMonthlyPassiveDisplay : lt.projectedCorpusDisplay;

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={cardTitle}
        icon={<Sparkles className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />}
        right={
          <span className={clsx('text-[10px] font-semibold px-1.5 py-0.5 rounded-[5px] border tabular-nums whitespace-nowrap', statusTone)}>
            {Math.min(999, Math.round(lt.fundedPct))}% funded
          </span>
        }
      />

      <CardHeroMetric
        height={cardHeight}
        density={layoutDensity}
        value={heroVal}
        suffix={lt.mode === 'passive_income' ? '/mo' : undefined}
        valueClassName={
          lt.status === 'on_track'
            ? 'text-[var(--pf-pos-ink)]'
            : lt.status === 'close'
              ? 'text-[var(--pf-ochre-ink)]'
              : 'text-[var(--pf-ink)]'
        }
        className={cardHeight === 1 ? 'mt-auto' : undefined}
      />

      {cardHeight >= 2 && (
        <>
          <CardMetricStrip
            className="my-auto"
            columns={2}
            compact={cardHeight === 2}
            items={[
              {
                label: 'Target',
                value:
                  lt.mode === 'passive_income'
                    ? `${formatCompactMoney(lt.targetMonthlyPassiveDisplay)}/mo`
                    : formatCompactMoney(lt.requiredCorpusDisplay),
              },
              {
                label: lt.additionalMonthlySavingsNeeded > 1 ? 'Monthly Gap' : 'Monthly Cushion',
                value:
                  lt.additionalMonthlySavingsNeeded > 1
                    ? `+${formatCompactMoney(lt.additionalMonthlySavingsNeeded)}/mo`
                    : `+${formatCompactMoney(lt.monthlyCushionWhenAhead)}/mo`,
                valueClassName:
                  lt.additionalMonthlySavingsNeeded > 1 ? 'text-[var(--pf-ochre-ink)]' : 'text-[var(--pf-pos-ink)]',
              },
            ]}
          />
          <CardFooter
            density={layoutDensity}
            left={lt.expressInTodaysDollars ? "Shown in today's dollars" : 'Shown in nominal future dollars'}
          />
        </>
      )}
    </CardFrame>
  );
};

/* ============================================================================
 * 4. Goals & Upcoming Expenses Roadmap (`goals_milestone_roadmap`)
 * ============================================================================ */
export const GoalsMilestoneRoadmapCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title = 'Goals & Upcoming Expenses Roadmap',
  plan,
  simulation,
  selectedGoalId,
  onSelectGoalId,
  onUpdatePlan,
  onOpenAddGoal,
  onOpenEditGoal,
  onLoadSamplePlan,
}) => {
  const [isAllGoalsOpen, setIsAllGoalsOpen] = useState(false);
  const allModalRef = useModalBehavior(isAllGoalsOpen, () => setIsAllGoalsOpen(false));
  const density = normalizeDensity(layoutDensity);

  const rowBudget = getCardRowBudget(cardHeight, density, {
    hasHero: false,
    hasSummaryStrip: false,
    hasFooter: true,
    rowHeightPx: density === 'compact' ? 54 : 62,
  });

  const activeResults = simulation.goalResults;
  const visibleResults = activeResults.slice(0, Math.max(1, rowBudget));
  const overflowCount = Math.max(0, activeResults.length - visibleResults.length);

  const totalUpfrontPlanned = activeResults
    .filter((g) => g.status !== 'completed')
    .reduce((sum, g) => sum + g.upfrontToday, 0);

  const goalMap = useMemo(() => {
    const m = new Map<string, FinancialGoal>();
    for (const g of plan.goals) m.set(g.id, g);
    return m;
  }, [plan.goals]);

  const movePriority = (goalId: string, dir: -1 | 1) => {
    onUpdatePlan((prev) => {
      const sorted = [...prev.goals].sort((a, b) => a.priority - b.priority);
      const idx = sorted.findIndex((g) => g.id === goalId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= sorted.length) return prev;
      [sorted[idx], sorted[nextIdx]] = [sorted[nextIdx], sorted[idx]];
      return {
        ...prev,
        goals: sorted.map((g, i) => ({ ...g, priority: i + 1 })),
      };
    });
  };

  const toggleCompleted = (goalId: string) => {
    onUpdatePlan((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === goalId ? { ...g, completed: !g.completed } : g)),
    }));
  };

  const renderGoalRow = (res: GoalSimulationResult, idx: number, totalCount: number) => {
    const rawGoal = goalMap.get(res.goalId);
    const badge = getStatusBadge(res.status);
    const isSelected = selectedGoalId === res.goalId;
    const etaLabel =
      res.status === 'completed'
        ? 'Completed'
        : res.status === 'past_due'
          ? `Target passed (${formatMonthKeyLabel(res.targetDate)})`
          : res.status === 'unreachable'
            ? `Needs +${formatCompactMoney(res.requiredExtraMonthly)}/mo`
            : res.targetMode === 'fixed_date'
              ? res.shortfallAtDate > 1
                ? `${formatMonthKeyLabel(res.targetDate)} · Short ${formatCompactMoney(res.shortfallAtDate)}`
                : `Target ${formatMonthKeyLabel(res.targetDate)}`
              : res.monthsToCompletion === 0
                ? 'Ready Now'
                : `Est. ${formatMonthKeyLabel(res.projectedCompletionMonth)} (${res.monthsToCompletion}m)`;

    return (
      <div
        key={res.goalId}
        onClick={() => onSelectGoalId?.(res.goalId)}
        className={clsx(
          'px-2.5 py-2 rounded-[8px] border transition cursor-pointer flex items-center justify-between gap-2.5 min-w-0',
          isSelected
            ? 'bg-[var(--pf-accent-bg)]/60 border-[var(--pf-accent)]/40'
            : 'bg-[var(--pf-surface-alt)]/45 border-[var(--pf-border)] hover:border-[var(--pf-border-strong)]'
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="w-5 h-5 rounded-[5px] bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[10px] font-semibold text-[var(--pf-ink-sec)] flex items-center justify-center shrink-0 tabular-nums">
            {res.priority}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={clsx('text-xs font-semibold truncate', res.status === 'completed' ? 'line-through text-[var(--pf-ink-muted)]' : 'text-[var(--pf-ink)]')}>
                {res.title}
              </span>
              <span className="hidden @card-std:inline-block text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--pf-surface)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] shrink-0">
                {formatBucketTag(res.fundingBucket)}
              </span>
              {res.purchaseMode === 'all_cash' && (
                <span className="hidden @card-std:inline-block text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 text-[var(--pf-pos-ink)] shrink-0 font-medium">
                  All Cash
                </span>
              )}
              {res.dedicatedAccountsCount > 0 && (
                <span
                  title={`Dedicated Investments (${res.dedicatedAccountsCount}): Start ${formatCompactMoney(res.dedicatedStartingGross)} · Growth ${formatCompactMoney(res.dedicatedProjectedGrowth, true)} · Tax -${formatCompactMoney(res.dedicatedEstimatedTax)} · Net ${formatCompactMoney(res.dedicatedProjectedNet)}`}
                  className="hidden @card-std:inline-block text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[var(--pf-accent-bg)] border border-[var(--pf-accent)]/25 text-[var(--pf-accent-ink)] shrink-0 font-medium tabular-nums"
                >
                  +{res.dedicatedAccountsCount} Inv
                </span>
              )}
              {res.shortHorizonTaxableWarning && (
                <span
                  title="Under 3 years horizon funded via Taxable investments"
                  className="text-[var(--pf-ochre-ink)] shrink-0"
                >
                  <AlertTriangle className="w-3 h-3" />
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-1 min-w-0">
              <div className="flex-1 max-w-[180px]">
                <CardProgressBar
                  pct={Math.min(100, Math.max(0, res.progressPct))}
                  color={
                    res.status === 'completed' || res.status === 'on_track' || res.status === 'ahead'
                      ? 'var(--pf-pos)'
                      : res.status === 'behind' || res.status === 'past_due'
                        ? 'var(--pf-ochre)'
                        : res.status === 'unreachable'
                          ? 'var(--pf-neg)'
                          : 'var(--pf-accent)'
                  }
                  size="micro"
                  ariaLabel={`${res.title} funding progress`}
                />
              </div>
              <span className="text-[10px] text-[var(--pf-ink-muted)] tabular-nums truncate">
                {formatCompactMoney(res.allocatedNow)} / {formatCompactMoney(res.upfrontToday)} · {etaLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          <span className={clsx('text-[10px] font-medium px-1.5 py-0.5 rounded-[4px] border whitespace-nowrap', badge.className)}>
            {badge.label}
          </span>
          {res.status === 'past_due' && (
            <button
              type="button"
              onClick={() => toggleCompleted(res.goalId)}
              title="Mark goal completed"
              className="w-6 h-6 rounded-[5px] hover:bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] flex items-center justify-center cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => movePriority(res.goalId, -1)}
            aria-label="Increase priority"
            className="hidden @card-std:flex w-6 h-6 rounded-[5px] hover:bg-[var(--pf-surface)] disabled:opacity-25 text-[var(--pf-ink-muted)] items-center justify-center cursor-pointer"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={idx >= totalCount - 1}
            onClick={() => movePriority(res.goalId, 1)}
            aria-label="Decrease priority"
            className="hidden @card-std:flex w-6 h-6 rounded-[5px] hover:bg-[var(--pf-surface)] disabled:opacity-25 text-[var(--pf-ink-muted)] items-center justify-center cursor-pointer"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
          {rawGoal && (
            <button
              type="button"
              onClick={() => onOpenEditGoal(rawGoal)}
              aria-label={`Edit ${res.title}`}
              className="w-6 h-6 rounded-[5px] hover:bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] flex items-center justify-center cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={title}
        subtitle={
          activeResults.length > 0
            ? 'Waterfall priority funding — earlier expenses automatically update downstream ETAs'
            : undefined
        }
        icon={<Target className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />}
        right={
          <GraphToggleChip
            pressed={false}
            tone="blue"
            onClick={() => onOpenAddGoal()}
            icon={<Plus className="w-3 h-3" />}
          >
            Add Goal
          </GraphToggleChip>
        }
      />

      {cardHeight === 1 ? (
        <div className="mt-auto flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className="text-[var(--pf-ink-sec)] truncate">
            {activeResults.length} {activeResults.length === 1 ? 'goal' : 'goals'} · Total {formatCompactMoney(totalUpfrontPlanned)}
          </span>
          {activeResults[0] && (
            <span className="text-[var(--pf-accent-ink)] font-semibold shrink-0">
              Next: {formatMonthKeyLabel(activeResults[0].projectedCompletionMonth || activeResults[0].targetDate)}
            </span>
          )}
        </div>
      ) : activeResults.length === 0 ? (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-2 py-1 gap-2 overflow-hidden">
          <div className="min-w-0 max-w-full">
            <p className="text-xs sm:text-sm font-medium text-[var(--pf-ink)] truncate">
              Build your financial roadmap
            </p>
            {cardHeight >= 3 && (
              <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5 max-w-md line-clamp-2">
                Add upcoming expenses, major purchases, or flexible savings milestones to see exact ETAs and whether you&apos;re on track.
              </p>
            )}
          </div>
          {cardHeight === 2 ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAddGoal()}
                className="px-2.5 py-1 rounded-[6px] text-[11px] font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-accent-bg)] text-[var(--pf-ink)] hover:text-[var(--pf-accent-ink)] border border-[var(--pf-border-strong)] transition cursor-pointer"
              >
                + Add Goal
              </button>
              {onLoadSamplePlan && (
                <button
                  type="button"
                  onClick={onLoadSamplePlan}
                  className="px-2.5 py-1 rounded-[6px] text-[11px] font-medium bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/35 hover:opacity-90 transition cursor-pointer"
                >
                  Load Example
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {(
                [
                  { tpl: 'home_purchase', label: '+ Home Purchase', wideOnly: false },
                  { tpl: 'wedding_event', label: '+ Upcoming Expense', wideOnly: false },
                  { tpl: 'vehicle', label: '+ Vehicle', wideOnly: true },
                  { tpl: 'sabbatical', label: '+ Sabbatical', wideOnly: true },
                  { tpl: 'custom', label: '+ Custom Goal', wideOnly: false },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.tpl}
                  type="button"
                  onClick={() => onOpenAddGoal(chip.tpl)}
                  className={clsx(
                    'px-2.5 py-1 rounded-[6px] text-[11px] font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-accent-bg)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-accent-ink)] border border-[var(--pf-border-strong)] transition cursor-pointer',
                    chip.wideOnly && 'hidden @card-std:inline-flex'
                  )}
                >
                  {chip.label}
                </button>
              ))}
              {onLoadSamplePlan && (
                <button
                  type="button"
                  onClick={onLoadSamplePlan}
                  className="px-2.5 py-1 rounded-[6px] text-[11px] font-medium bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/35 hover:opacity-90 transition cursor-pointer"
                >
                  Load Example Plan
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex-1 min-h-0 mt-2.5 flex flex-col gap-1.5 overflow-hidden">
            {visibleResults.map((res, idx) => renderGoalRow(res, idx, activeResults.length))}
          </div>
          <CardFooter
            density={layoutDensity}
            left={`Total active outlays: ${formatCompactMoney(totalUpfrontPlanned)} · Reserve floor: ${formatCompactMoney(simulation.baseline.baseEmergencyFloor)}`}
            right={
              overflowCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setIsAllGoalsOpen(true)}
                  className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer"
                >
                  +{overflowCount} more · View all
                </button>
              ) : undefined
            }
          />
        </>
      )}

      {/* Portaled Full Goals List Modal (guarantees zero nested scrolling inside card body) */}
      {isAllGoalsOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setIsAllGoalsOpen(false);
            }}
          >
            <div
              ref={allModalRef}
              role="dialog"
              aria-modal="true"
              aria-label="All Financial Goals"
              className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[var(--pf-border)] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--pf-ink)]">
                  All Financial Goals ({activeResults.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAllGoalsOpen(false)}
                  aria-label="Close modal"
                  className="w-8 h-8 rounded-[6px] hover:bg-[var(--pf-surface-alt)] flex items-center justify-center text-[var(--pf-ink-sec)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {activeResults.map((res, idx) => renderGoalRow(res, idx, activeResults.length))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </CardFrame>
  );
};

/* ============================================================================
 * 5. Long-Term Target & Passive Income Bridge (`goals_freedom_target`)
 * ============================================================================ */
export const GoalsFreedomTargetCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title,
  plan,
  simulation,
  onUpdatePlan,
  onOpenAssumptions,
}) => {
  const lt = simulation.longTermResult;
  const bridgeGradId = useStableGradientId('goalsBridgeAreaGrad');
  const horizonLabel = lt.horizonMode === 'by_age' ? `Age ${lt.targetAge}` : `${lt.targetYear}`;
  const dynamicTitle =
    title ||
    (lt.mode === 'passive_income'
      ? `Passive Income Bridge (${formatCompactMoney(lt.targetMonthlyPassiveDisplay)}/mo by ${horizonLabel})`
      : `Long-Term Wealth Target (${formatCompactMoney(lt.requiredCorpusDisplay)} by ${horizonLabel})`);

  const chartData = useMemo(() => {
    const useReal = lt.expressInTodaysDollars;
    const infl = Math.max(0, plan.assumptions.inflationRatePct / 100);
    return simulation.annualTimeline
      .filter((p) => p.monthIndex <= Math.max(lt.monthsToTarget + 24, 120))
      .map((p) => {
        const years = p.monthIndex / 12;
        const targetAtP = useReal
          ? lt.requiredCorpusDisplay
          : lt.requiredCorpusDisplay * Math.pow(1 + infl, Math.max(0, years - lt.monthsToTarget / 12));
        return {
          label: lt.horizonMode === 'by_age' ? `Age ${Math.round(p.age)}` : `${p.year}`,
          year: p.year,
          age: p.age,
          projected: Math.round(useReal ? p.realTotalInvestable : p.totalInvestable),
          targetLine: Math.round(lt.requiredCorpusDisplay),
          passiveMo: Math.round(useReal ? p.realPassiveIncome : p.nominalPassiveIncome),
          targetRef: Math.round(targetAtP),
        };
      });
  }, [simulation.annualTimeline, lt, plan.assumptions.inflationRatePct]);

  const toggleRealNominal = (mode: 'real' | 'nominal') => {
    onUpdatePlan((prev) => ({
      ...prev,
      longTermTarget: {
        ...prev.longTermTarget,
        expressInTodaysDollars: mode === 'real',
        isDraft: false,
      },
    }));
  };

  const actionText =
    lt.additionalMonthlySavingsNeeded > 1
      ? `Need +${formatCompactMoney(lt.additionalMonthlySavingsNeeded)}/mo${
          lt.equivalentSpendTrimPct !== null
            ? ` (or trim spend ${lt.equivalentSpendTrimPct.toFixed(1)}%)`
            : ''
        }${lt.earliestAchievableAge ? ` · Current pace hits at Age ${lt.earliestAchievableAge}` : ''}`
      : `On track (+${formatCompactMoney(lt.monthlyCushionWhenAhead)}/mo cushion)${
          lt.earliestAchievableAge !== null && lt.earliestAchievableAge < lt.targetAge
            ? ` · Earliest: Age ${lt.earliestAchievableAge}`
            : ''
        }`;

  const bridgeTextShort = lt.earlyRetirementBridge.applicable
    ? lt.earlyRetirementBridge.covered
      ? 'Bridge: OK'
      : `Bridge: -${formatCompactMoney(lt.earlyRetirementBridge.gapDisplay)}`
    : `${lt.safeWithdrawalRatePct}% SWR`;

  const bridgeText = lt.earlyRetirementBridge.applicable
    ? lt.earlyRetirementBridge.covered
      ? `Taxable bridge (${lt.targetAge}→59.5): Covered`
      : `Taxable bridge (${lt.targetAge}→59.5): Short ${formatCompactMoney(lt.earlyRetirementBridge.gapDisplay)}`
    : `${lt.safeWithdrawalRatePct}% SWR`;

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={dynamicTitle}
        subtitle={
          plan.longTermTarget.isDraft
            ? 'Draft target — click Edit Target to customize age, monthly income, or corpus'
            : undefined
        }
        icon={<TrendingUp className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" />}
        right={
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="hidden @card-std:inline-flex">
              <SegmentedPillControl<'real' | 'nominal'>
                value={lt.expressInTodaysDollars ? 'real' : 'nominal'}
                onChange={toggleRealNominal}
                tone="emerald"
                ariaLabel="Purchasing power mode"
                options={[
                  { id: 'real', label: "Today's $", shortLabel: 'Real' },
                  { id: 'nominal', label: 'Nominal', shortLabel: 'Nom' },
                ]}
              />
            </div>
            <GraphToggleChip
              pressed={false}
              tone="emerald"
              onClick={() => onOpenAssumptions('target')}
              icon={<SlidersHorizontal className="w-3 h-3" />}
              ariaLabel="Edit Target"
            >
              <span className="hidden @card-wide:inline">Edit Target</span>
            </GraphToggleChip>
          </div>
        }
      />

      {cardHeight === 1 ? (
        <div className="mt-auto flex items-center justify-between gap-2 text-xs tabular-nums min-w-0">
          <span className="font-semibold text-[var(--pf-pos-ink)] shrink-0">
            {lt.mode === 'passive_income'
              ? `${formatCompactMoney(lt.projectedMonthlyPassiveDisplay)}/mo`
              : formatCompactMoney(lt.projectedCorpusDisplay)}
          </span>
          <span className="text-[var(--pf-ink-muted)] truncate">{actionText}</span>
        </div>
      ) : (
        <>
          <CardMetricStrip
            className="mt-2 shrink-0"
            columns={4}
            compact={cardHeight === 2}
            items={[
              {
                label: 'Target Corpus',
                value: formatCompactMoney(lt.requiredCorpusDisplay),
              },
              {
                label: `Projected @ ${horizonLabel}`,
                value: formatCompactMoney(lt.projectedCorpusDisplay),
                valueClassName:
                  lt.status === 'on_track'
                    ? 'text-[var(--pf-pos-ink)]'
                    : lt.status === 'close'
                      ? 'text-[var(--pf-ochre-ink)]'
                      : 'text-[var(--pf-ink)]',
              },
              {
                label: 'Est. Monthly Passive',
                value: `${formatCompactMoney(lt.projectedMonthlyPassiveDisplay)}/mo`,
                valueClassName: 'text-[var(--pf-pos-ink)]',
              },
              {
                label: lt.additionalMonthlySavingsNeeded > 1 ? 'Extra Needed' : 'Monthly Cushion',
                value:
                  lt.additionalMonthlySavingsNeeded > 1
                    ? `+${formatCompactMoney(lt.additionalMonthlySavingsNeeded)}/mo`
                    : `+${formatCompactMoney(lt.monthlyCushionWhenAhead)}/mo`,
                valueClassName:
                  lt.additionalMonthlySavingsNeeded > 1 ? 'text-[var(--pf-ochre-ink)]' : 'text-[var(--pf-pos-ink)]',
              },
            ]}
          />

          {cardHeight >= 3 && (() => {
            const bridgeVals = chartData.map((d) => d.projected);
            const bridgeDomainVals = [...bridgeVals, Math.round(lt.requiredCorpusDisplay)];
            const bridgeEdgeTicks = getEdgeMinMaxLabels(
              bridgeDomainVals,
              (v) => formatCompactMoney(v)
            );
            const bridgeYDomain = computeAreaYDomain(bridgeDomainVals, { floorZero: true });
            return (
              <div className="flex-1 min-h-[110px] w-full mt-2 relative">
                <ChartEdgeMinMaxTicks minLabel={bridgeEdgeTicks.minLabel} maxLabel={bridgeEdgeTicks.maxLabel} />
                <ResponsiveContainer width="100%" height="100%" debounce={60}>
                  <ComposedChart data={chartData} margin={NORDIC_AREA_CHART_MARGIN}>
                    <defs>
                      <linearGradient id={bridgeGradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--pf-pos)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} />
                        <stop offset="100%" stopColor="var(--pf-pos)" stopOpacity={CARD_DESIGN_RULES.areaChart.gradientBottomOpacity} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={24}
                    />
                    <YAxis hide domain={bridgeYDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                    <Tooltip
                      cursor={NORDIC_AREA_CURSOR}
                      contentStyle={{
                        backgroundColor: 'var(--pf-surface)',
                        border: '1px solid var(--pf-border-strong)',
                        borderRadius: '8px',
                        fontSize: '11px',
                        color: 'var(--pf-ink)',
                      }}
                      formatter={(value: any, name: any) => [
                        name === 'passiveMo'
                          ? `${formatCompactMoney(Number(value))}/mo`
                          : formatCompactMoney(Number(value)),
                        name === 'projected'
                          ? 'Projected Investable'
                          : name === 'targetLine'
                            ? 'Target Corpus'
                            : 'Est. Monthly Passive',
                      ]}
                    />
                    <ReferenceLine
                      y={Math.round(lt.requiredCorpusDisplay)}
                      stroke="var(--pf-ochre)"
                      strokeDasharray="5 4"
                      strokeWidth={1.5}
                    />
                    {simulation.milestoneMarkers.slice(0, 4).map((mk) => {
                      const mkLabel = lt.horizonMode === 'by_age' ? `Age ${Math.round(mk.age)}` : `${mk.year}`;
                      return (
                        <ReferenceLine
                          key={`${mk.monthKey}_${mk.label}`}
                          x={mkLabel}
                          stroke="var(--pf-accent)"
                          strokeDasharray="2 3"
                          strokeOpacity={0.65}
                        />
                      );
                    })}
                    <Area
                      type="monotone"
                      dataKey="projected"
                      stroke="var(--pf-pos)"
                      strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx}
                      fill={`url(#${bridgeGradId})`}
                      dot={false}
                      activeDot={getNordicActiveDot('var(--pf-pos)')}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            );
          })()}

          <CardFooter
            density={layoutDensity}
            left={actionText}
            right={
              <span
                className={clsx(
                  'hidden @card-std:inline text-[10px] font-medium whitespace-nowrap',
                  lt.earlyRetirementBridge.applicable && !lt.earlyRetirementBridge.covered
                    ? 'text-[var(--pf-ochre-ink)]'
                    : 'text-[var(--pf-ink-muted)]'
                )}
              >
                <span className="@card-wide:hidden">{bridgeTextShort}</span>
                <span className="hidden @card-wide:inline">{bridgeText}</span>
              </span>
            }
          />
        </>
      )}
    </CardFrame>
  );
};

/* ============================================================================
 * 6. Wealth, Cashflow & Scenario Trajectory (`goals_cashflow_projection_chart`)
 * ============================================================================ */
export const GoalsProjectionTrajectoryCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title = 'Projected Trajectory',
  simulation,
  scenarioComparison,
}) => {
  const [mode, setMode] = useState<'wealth' | 'cashflow' | 'scenarios'>('wealth');
  const [horizon, setHorizon] = useState<'5Y' | '10Y' | 'TARGET'>('TARGET');

  const maxMonths =
    horizon === '5Y' ? 60 : horizon === '10Y' ? 120 : Math.max(120, simulation.longTermResult.monthsToTarget);

  const chartData = useMemo(() => {
    const useReal = simulation.longTermResult.expressInTodaysDollars;
    if (mode === 'scenarios' && scenarioComparison) {
      const byMonth = new Map<number, { label: string; conservative?: number; baseline?: number; active?: number; stretch?: number }>();
      const addPoints = (pts: typeof simulation.annualTimeline, key: 'conservative' | 'baseline' | 'active' | 'stretch') => {
        for (const p of pts) {
          if (p.monthIndex > maxMonths) continue;
          const existing = byMonth.get(p.monthIndex) || { label: `${p.year}` };
          existing[key] = Math.round(useReal ? p.realTotalInvestable : p.totalInvestable);
          byMonth.set(p.monthIndex, existing);
        }
      };
      addPoints(scenarioComparison.conservative, 'conservative');
      addPoints(scenarioComparison.baseline, 'baseline');
      addPoints(scenarioComparison.stretch, 'stretch');
      addPoints(simulation.annualTimeline, 'active');
      return Array.from(byMonth.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, row]) => row);
    }

    return simulation.annualTimeline
      .filter((p) => p.monthIndex <= maxMonths)
      .map((p) => ({
        label: `${p.year}`,
        cash: Math.round(p.cash),
        taxable: Math.round(p.taxable),
        retirement: Math.round(p.retirement),
        income: Math.round(useReal ? p.realMonthlyIncome : p.monthlyIncome),
        expenses: Math.round(useReal ? p.realMonthlyExpenses : p.monthlyExpenses),
      }));
  }, [mode, maxMonths, simulation.annualTimeline, simulation.longTermResult.expressInTodaysDollars, scenarioComparison]);

  const endPoint = simulation.annualTimeline.filter((p) => p.monthIndex <= maxMonths).slice(-1)[0];

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={title}
        icon={<TrendingUp className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" />}
        right={
          <div className="flex items-center gap-1.5 min-w-0">
            <SegmentedPillControl<'wealth' | 'cashflow' | 'scenarios'>
              value={mode}
              onChange={setMode}
              tone="blue"
              ariaLabel="Trajectory chart mode"
              options={[
                { id: 'wealth', label: 'Wealth' },
                { id: 'cashflow', label: 'Flow' },
                { id: 'scenarios', label: 'Scenarios', shortLabel: 'Scen' },
              ]}
            />
            {cardHeight >= 2 && (
              <div className="hidden @card-wide:inline-flex">
                <SegmentedPillControl<'5Y' | '10Y' | 'TARGET'>
                  value={horizon}
                  onChange={setHorizon}
                  tone="neutral"
                  ariaLabel="Trajectory horizon"
                  options={[
                    { id: '5Y', label: '5Y' },
                    { id: '10Y', label: '10Y' },
                    { id: 'TARGET', label: 'Full' },
                  ]}
                />
              </div>
            )}
          </div>
        }
      />

      {cardHeight === 1 ? (
        <div className="mt-auto flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className="text-[var(--pf-ink-muted)]">End of horizon</span>
          <strong className="text-[var(--pf-ink)]">
            {endPoint ? formatCompactMoney(endPoint.totalAllBuckets) : '—'}
          </strong>
        </div>
      ) : (
        <>
          {(() => {
            const trajVals =
              mode === 'wealth'
                ? chartData.map((d) => (Number(d.cash) || 0) + (Number(d.taxable) || 0) + (Number(d.retirement) || 0))
                : mode === 'cashflow'
                  ? chartData.flatMap((d) => [Number(d.income) || 0, Number(d.expenses) || 0])
                  : chartData.flatMap((d) => [
                      Number(d.conservative) || 0,
                      Number(d.baseline) || 0,
                      Number(d.stretch) || 0,
                      Number(d.active) || 0,
                    ]);
            const trajTicks = getEdgeMinMaxLabels(
              mode === 'wealth' ? [0, ...trajVals] : trajVals,
              (v) => (mode === 'cashflow' ? `${formatCompactMoney(v)}/mo` : formatCompactMoney(v))
            );
            const trajYDomain = computeAreaYDomain(trajVals, { floorZero: true });
            return (
              <div className="flex-1 min-h-[110px] w-full mt-2 relative">
                <ChartEdgeMinMaxTicks minLabel={trajTicks.minLabel} maxLabel={trajTicks.maxLabel} />
                <ResponsiveContainer width="100%" height="100%" debounce={60}>
                  {mode === 'wealth' ? (
                    <AreaChart data={chartData} margin={NORDIC_AREA_CHART_MARGIN}>
                      <XAxis dataKey="label" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={24} />
                      <YAxis hide domain={[0, 'auto']} padding={NORDIC_AREA_YAXIS_PADDING} />
                      <Tooltip
                        cursor={NORDIC_AREA_CURSOR}
                        contentStyle={{
                          backgroundColor: 'var(--pf-surface)',
                          border: '1px solid var(--pf-border-strong)',
                          borderRadius: '8px',
                          fontSize: '11px',
                          color: 'var(--pf-ink)',
                        }}
                        formatter={(value: any, name: any) => [
                          formatCompactMoney(Number(value)),
                          name === 'cash' ? 'Cash / HYSA' : name === 'taxable' ? 'Taxable' : 'Retirement',
                        ]}
                      />
                      <Area type="monotone" dataKey="cash" stackId="1" stroke="#64B88E" strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx} fill="#64B88E" fillOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} dot={false} activeDot={getNordicActiveDot('#64B88E')} isAnimationActive={false} />
                      <Area type="monotone" dataKey="taxable" stackId="1" stroke="#5C9CE6" strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx} fill="#5C9CE6" fillOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} dot={false} activeDot={getNordicActiveDot('#5C9CE6')} isAnimationActive={false} />
                      <Area type="monotone" dataKey="retirement" stackId="1" stroke="#9B82C9" strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx} fill="#9B82C9" fillOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} dot={false} activeDot={getNordicActiveDot('#9B82C9')} isAnimationActive={false} />
                    </AreaChart>
                  ) : mode === 'cashflow' ? (
                    <ComposedChart data={chartData} margin={NORDIC_AREA_CHART_MARGIN}>
                      <XAxis dataKey="label" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={24} />
                      <YAxis hide domain={trajYDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                      <Tooltip
                        cursor={NORDIC_AREA_CURSOR}
                        contentStyle={{
                          backgroundColor: 'var(--pf-surface)',
                          border: '1px solid var(--pf-border-strong)',
                          borderRadius: '8px',
                          fontSize: '11px',
                          color: 'var(--pf-ink)',
                        }}
                        formatter={(value: any, name: any) => [
                          `${formatCompactMoney(Number(value))}/mo`,
                          name === 'income' ? 'Projected Income' : 'Projected Spend',
                        ]}
                      />
                      <Area type="monotone" dataKey="income" stroke="var(--pf-pos)" fill="var(--pf-pos)" fillOpacity={CARD_DESIGN_RULES.areaChart.gradientTopOpacity} strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx} dot={false} activeDot={getNordicActiveDot('var(--pf-pos)')} isAnimationActive={false} />
                      <Line type="monotone" dataKey="expenses" stroke="var(--pf-neg)" strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx} dot={false} activeDot={getNordicActiveDot('var(--pf-neg)')} isAnimationActive={false} />
                    </ComposedChart>
                  ) : (
                    <ComposedChart data={chartData} margin={NORDIC_AREA_CHART_MARGIN}>
                      <XAxis dataKey="label" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={24} />
                      <YAxis hide domain={trajYDomain} padding={NORDIC_AREA_YAXIS_PADDING} />
                      <Tooltip
                        cursor={NORDIC_AREA_CURSOR}
                        contentStyle={{
                          backgroundColor: 'var(--pf-surface)',
                          border: '1px solid var(--pf-border-strong)',
                          borderRadius: '8px',
                          fontSize: '11px',
                          color: 'var(--pf-ink)',
                        }}
                        formatter={(value: any, name: any) => [
                          formatCompactMoney(Number(value)),
                          name === 'conservative'
                            ? 'Conservative'
                            : name === 'baseline'
                              ? 'Baseline'
                              : name === 'stretch'
                                ? 'Stretch'
                                : 'Active What-If',
                        ]}
                      />
                      <Line type="monotone" dataKey="conservative" stroke="var(--pf-ochre)" strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx} strokeDasharray="4 3" dot={false} activeDot={getNordicActiveDot('var(--pf-ochre)')} isAnimationActive={false} />
                      <Line type="monotone" dataKey="baseline" stroke="var(--pf-ink-muted)" strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx} dot={false} activeDot={getNordicActiveDot('var(--pf-ink-muted)')} isAnimationActive={false} />
                      <Line type="monotone" dataKey="stretch" stroke="var(--pf-pos)" strokeWidth={CARD_DESIGN_RULES.areaChart.secondaryStrokeWidthPx} strokeDasharray="4 3" dot={false} activeDot={getNordicActiveDot('var(--pf-pos)')} isAnimationActive={false} />
                      <Line type="monotone" dataKey="active" stroke="var(--pf-accent)" strokeWidth={CARD_DESIGN_RULES.areaChart.primaryStrokeWidthPx} dot={false} activeDot={getNordicActiveDot('var(--pf-accent)')} isAnimationActive={false} />
                    </ComposedChart>
                  )}
                </ResponsiveContainer>
              </div>
            );
          })()}
          <CardFooter
            density={layoutDensity}
            left={
              mode === 'wealth'
                ? 'Cash · Taxable · Retirement (nominal balances)'
                : mode === 'cashflow'
                  ? 'Monthly income raises vs. inflation & planned shifts'
                  : 'Conservative · Baseline · Stretch vs. Active'
            }
            right={endPoint ? `End: ${formatCompactMoney(endPoint.totalAllBuckets)}` : undefined}
          />
        </>
      )}
    </CardFrame>
  );
};

/* ============================================================================
 * 7. Interactive What-If Scenario Lab (`goals_whatif_levers`)
 * ============================================================================ */
export const GoalsWhatIfLeversCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title = 'What-If Scenario Lab',
  plan,
  simulation,
  scenarioComparison,
  whatIf,
  onUpdatePlan,
  onUpdateWhatIf,
  onResetWhatIf,
}) => {
  const hasDeltas =
    whatIf.extraMonthlySavings !== 0 ||
    whatIf.spendReductionPct !== 0 ||
    whatIf.returnRateDeltaPct !== 0 ||
    whatIf.inflationDeltaPct !== 0 ||
    whatIf.preset !== 'baseline';

  // Compare active simulation end passive income against baseline scenario
  const baselineEnd = useMemo(() => {
    if (!scenarioComparison || scenarioComparison.baseline.length === 0) return null;
    const targetM = simulation.longTermResult.monthsToTarget;
    const exact = scenarioComparison.baseline.find((p) => p.monthIndex === targetM);
    return exact || scenarioComparison.baseline[scenarioComparison.baseline.length - 1];
  }, [scenarioComparison, simulation.longTermResult.monthsToTarget]);

  const activePassive = simulation.longTermResult.projectedMonthlyPassiveDisplay;
  const baselinePassive = baselineEnd
    ? simulation.longTermResult.expressInTodaysDollars
      ? baselineEnd.realPassiveIncome
      : baselineEnd.nominalPassiveIncome
    : activePassive;
  const passiveDelta = hasDeltas ? activePassive - baselinePassive : 0;

  const activeCorpus = simulation.longTermResult.projectedCorpusDisplay;
  const baselineCorpus = baselineEnd
    ? simulation.longTermResult.expressInTodaysDollars
      ? baselineEnd.realTotalInvestable
      : baselineEnd.totalInvestable
    : activeCorpus;
  const corpusDelta = hasDeltas ? activeCorpus - baselineCorpus : 0;

  const applyToBaseline = () => {
    onUpdatePlan((prev) => ({
      ...prev,
      assumptions: {
        ...prev.assumptions,
        taxableReturnPct: Number((prev.assumptions.taxableReturnPct + whatIf.returnRateDeltaPct).toFixed(2)),
        retirementReturnPct: Number((prev.assumptions.retirementReturnPct + whatIf.returnRateDeltaPct).toFixed(2)),
        inflationRatePct: Math.max(0, Number((prev.assumptions.inflationRatePct + whatIf.inflationDeltaPct).toFixed(2))),
        monthlySpendingOverride:
          whatIf.spendReductionPct > 0
            ? Math.round(simulation.baseline.monthlySpending * (1 - whatIf.spendReductionPct / 100))
            : prev.assumptions.monthlySpendingOverride,
      },
    }));
    onResetWhatIf();
  };

  const effectiveReturn = Number((plan.assumptions.taxableReturnPct + whatIf.returnRateDeltaPct).toFixed(1));
  const effectiveInflation = Math.max(0, Number((plan.assumptions.inflationRatePct + whatIf.inflationDeltaPct).toFixed(1)));

  const sliders = [
    {
      id: 'extra_savings',
      label: 'Extra Monthly Savings',
      display: `+${formatCompactMoney(whatIf.extraMonthlySavings)}/mo`,
      min: 0,
      max: 5000,
      step: 100,
      value: whatIf.extraMonthlySavings,
      onChange: (v: number) => onUpdateWhatIf((p) => ({ ...p, extraMonthlySavings: v })),
    },
    {
      id: 'spend_trim',
      label: 'Trim Monthly Spend',
      display: whatIf.spendReductionPct > 0 ? `-${whatIf.spendReductionPct}%` : '0%',
      min: 0,
      max: 25,
      step: 1,
      value: whatIf.spendReductionPct,
      onChange: (v: number) => onUpdateWhatIf((p) => ({ ...p, spendReductionPct: v })),
    },
    {
      id: 'return_rate',
      label: 'Invest Return Rate',
      display: `${effectiveReturn}%`,
      min: -3,
      max: 3,
      step: 0.5,
      value: whatIf.returnRateDeltaPct,
      onChange: (v: number) => onUpdateWhatIf((p) => ({ ...p, returnRateDeltaPct: v })),
    },
    {
      id: 'inflation',
      label: 'Annual Inflation',
      display: `${effectiveInflation}%`,
      min: -1.5,
      max: 2.5,
      step: 0.25,
      value: whatIf.inflationDeltaPct,
      onChange: (v: number) => onUpdateWhatIf((p) => ({ ...p, inflationDeltaPct: v })),
    },
  ];

  const visibleSliders = cardHeight === 2 ? sliders.slice(0, 2) : sliders;

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={title}
        icon={<SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />}
        right={
          hasDeltas ? (
            <div className="flex items-center gap-1">
              <GraphToggleChip
                pressed={true}
                tone="amber"
                onClick={onResetWhatIf}
                icon={<RotateCcw className="w-3 h-3" />}
              >
                Reset
              </GraphToggleChip>
              <GraphToggleChip
                pressed={false}
                tone="emerald"
                onClick={applyToBaseline}
                icon={<Check className="w-3 h-3" />}
                title="Save current return, inflation, and spend trim to your baseline plan"
              >
                <span className="hidden @card-std:inline">Apply</span>
              </GraphToggleChip>
            </div>
          ) : (
            <span className="text-[10px] text-[var(--pf-ink-muted)] font-medium">Live Sandbox</span>
          )
        }
      />

      {cardHeight === 1 ? (
        <div className="mt-auto flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className="text-[var(--pf-ink-sec)] capitalize">{whatIf.preset} preset</span>
          <strong className={passiveDelta >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'}>
            {formatCompactMoney(passiveDelta, true)}/mo passive
          </strong>
        </div>
      ) : (
        <>
          <div data-no-tab-swipe="true" className="flex-1 min-h-0 mt-2.5 flex flex-col justify-center gap-2.5 overflow-hidden px-0.5">
            {visibleSliders.map((s) => {
              const span = Math.max(1e-6, s.max - s.min);
              const pct = Math.max(0, Math.min(100, ((s.value - s.min) / span) * 100));
              return (
                <div key={s.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-[var(--pf-ink-sec)] font-medium">{s.label}</span>
                    <span className="text-[var(--pf-ink)] font-semibold">{s.display}</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={s.value}
                    aria-label={s.label}
                    onChange={(e) => s.onChange(Number(e.target.value))}
                    style={{ '--pf-range-pct': `${pct.toFixed(2)}%` } as React.CSSProperties}
                    className="pf-range-slider"
                  />
                </div>
              );
            })}
          </div>

          <CardMetricStrip
            className="mt-2 shrink-0 border-t border-[var(--pf-border)] pt-1.5"
            columns={2}
            compact
            items={[
              {
                label: 'Target Passive Delta',
                value: `${formatCompactMoney(passiveDelta, true)}/mo`,
                valueClassName:
                  passiveDelta > 1
                    ? 'text-[var(--pf-pos-ink)]'
                    : passiveDelta < -1
                      ? 'text-[var(--pf-neg-ink)]'
                      : 'text-[var(--pf-ink)]',
              },
              {
                label: 'Target Corpus Delta',
                value: formatCompactMoney(corpusDelta, true),
                valueClassName:
                  corpusDelta > 1
                    ? 'text-[var(--pf-pos-ink)]'
                    : corpusDelta < -1
                      ? 'text-[var(--pf-neg-ink)]'
                      : 'text-[var(--pf-ink)]',
              },
            ]}
          />
        </>
      )}
    </CardFrame>
  );
};

/* ============================================================================
 * 8. Polymorphic Goal Cost & Funding Breakdown (`goals_goal_breakdown`)
 * ============================================================================ */
export const GoalsGoalBreakdownCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  title = 'Goal Cost & Funding Breakdown',
  plan,
  simulation,
  selectedGoalId,
  onSelectGoalId,
  onOpenAddGoal,
  onOpenEditGoal,
}) => {
  const [breakdownView, setBreakdownView] = useState<'costs' | 'funding'>('costs');

  const activeGoal = useMemo(() => {
    if (plan.goals.length === 0) return null;
    return plan.goals.find((g) => g.id === selectedGoalId) || plan.goals[0];
  }, [plan.goals, selectedGoalId]);

  const activeResult = useMemo(() => {
    if (!activeGoal) return null;
    return simulation.goalResults.find((r) => r.goalId === activeGoal.id) || null;
  }, [activeGoal, simulation.goalResults]);

  const hasDedicated = Boolean(activeResult && activeResult.dedicatedAccountsCount > 0);
  const effectiveBreakdownView: 'costs' | 'funding' =
    breakdownView === 'funding' && hasDedicated ? 'funding' : 'costs';

  const breakdownItems: CategoryBreakdownItem[] = useMemo(() => {
    if (!activeGoal || !activeResult) return [];
    if (Array.isArray(activeGoal.costComponents) && activeGoal.costComponents.length > 0) {
      return activeGoal.costComponents
        .filter((c) => c.amount > 0)
        .map((c, idx) => ({
          id: c.id,
          label: c.label,
          value: c.amount,
          color: c.color || NORDIC_BREAKDOWN_COLORS[idx % NORDIC_BREAKDOWN_COLORS.length],
          subLabel: c.kind === 'reserve' ? 'Reserve' : 'Upfront',
        }));
    }
    const items: CategoryBreakdownItem[] = [];
    const funded = Math.min(activeResult.upfrontToday, activeResult.allocatedNow);
    const remaining = Math.max(0, activeResult.upfrontToday - funded);
    if (funded > 0) {
      items.push({ id: 'funded', label: 'Allocated Now', value: funded, color: '#64B88E' });
    }
    if (remaining > 0) {
      items.push({ id: 'remaining', label: 'Remaining', value: remaining, color: '#5C9CE6' });
    }
    if (activeResult.reserveRequired > 0) {
      items.push({ id: 'reserve', label: 'Reserve Floor', value: activeResult.reserveRequired, color: '#9B82C9' });
    }
    return items;
  }, [activeGoal, activeResult]);

  const fundingBreakdownItems: CategoryBreakdownItem[] = useMemo(() => {
    if (!activeGoal || !activeResult || activeResult.dedicatedAccountsCount === 0) return [];
    const items: CategoryBreakdownItem[] = [];
    const dedicatedUsed = Math.min(activeResult.upfrontAtEvent, activeResult.dedicatedProjectedNet);
    const fromSavings = Math.max(0, activeResult.upfrontAtEvent - activeResult.dedicatedProjectedNet);
    if (dedicatedUsed > 0) {
      items.push({
        id: 'ded_net',
        label: 'Dedicated (After Tax)',
        value: dedicatedUsed,
        color: '#64B88E',
        subLabel: 'After Tax',
      });
    }
    if (fromSavings > 0) {
      items.push({
        id: 'bucket_gap',
        label: `From ${formatBucketTag(activeGoal.fundingBucket)}`,
        value: fromSavings,
        color: '#5C9CE6',
        subLabel: 'Savings',
      });
    }
    if (activeResult.dedicatedEstimatedTax > 0) {
      items.push({
        id: 'ded_tax',
        label: 'Est. Taxes Paid',
        value: activeResult.dedicatedEstimatedTax,
        color: '#D9A760',
        subLabel: 'Tax Drag',
      });
    }
    if (activeResult.dedicatedLeftoverGross > 1) {
      items.push({
        id: 'ded_leftover',
        label: 'Kept Invested',
        value: activeResult.dedicatedLeftoverGross,
        color: '#9B82C9',
        subLabel: 'Surplus',
      });
    }
    return items;
  }, [activeGoal, activeResult]);

  const costCenterSublabel = useMemo(() => {
    if (!activeGoal || !activeResult) return '';
    const parts: string[] = [
      activeResult.purchaseMode === 'all_cash' ? 'All Cash' : formatBucketTag(activeGoal.fundingBucket),
    ];
    if (activeResult.dedicatedAccountsCount > 0) {
      parts.push(`+${activeResult.dedicatedAccountsCount} Inv`);
    }
    return parts.join(' · ');
  }, [activeGoal, activeResult]);

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={title}
        icon={<PieChartIcon className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />}
        right={
          plan.goals.length > 0 && activeGoal ? (
            <div className="flex items-center gap-1.5 min-w-0">
              {plan.goals.length > 1 && (
                <select
                  aria-label="Select goal to inspect"
                  value={activeGoal.id}
                  onChange={(e) => onSelectGoalId?.(e.target.value)}
                  className="max-w-[92px] @card-std:max-w-[112px] @card-wide:max-w-[165px] h-[28px] px-2.5 @card-wide:px-3 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[11px] font-medium text-[var(--pf-ink)] truncate cursor-pointer focus:outline-none focus:border-[var(--pf-accent)]"
                >
                  {plan.goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              )}
              {cardHeight > 1 && hasDedicated && (
                <GraphToggleChip
                  pressed={effectiveBreakdownView === 'funding'}
                  tone="emerald"
                  onClick={() => setBreakdownView((v) => (v === 'funding' ? 'costs' : 'funding'))}
                  icon={<TrendingUp className="w-3 h-3" />}
                  title="Toggle Cost Breakdown vs Dedicated Funding & Tax"
                >
                  <span className="hidden @card-wide:inline">Funding</span>
                </GraphToggleChip>
              )}
              <GraphToggleChip
                pressed={false}
                tone="blue"
                onClick={() => onOpenEditGoal(activeGoal)}
                icon={<Pencil className="w-3 h-3" />}
                ariaLabel={`Edit ${activeGoal.title}`}
              >
                <span className={plan.goals.length > 1 ? 'hidden @card-wide:inline' : 'hidden @card-std:inline'}>
                  Edit
                </span>
              </GraphToggleChip>
            </div>
          ) : undefined
        }
      />

      {!activeGoal || !activeResult ? (
        cardHeight === 1 ? (
          <div className="mt-auto flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-[var(--pf-ink-muted)] truncate">Add a goal to inspect</span>
            <button
              type="button"
              onClick={() => onOpenAddGoal()}
              className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/35 shrink-0 cursor-pointer"
            >
              + Add
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-2 px-3 overflow-hidden">
            <p className="text-xs text-[var(--pf-ink-muted)] line-clamp-3">
              Add any goal (Home, Vehicle, Sabbatical, Tuition, Debt Payoff, or Custom) to inspect its cost breakdown &amp; cashflow impact.
            </p>
            <button
              type="button"
              onClick={() => onOpenAddGoal()}
              className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border border-[var(--pf-accent)]/35 cursor-pointer shrink-0"
            >
              + Add Goal
            </button>
          </div>
        )
      ) : cardHeight === 1 ? (
        <div className="mt-auto flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className="truncate font-medium text-[var(--pf-ink)]">{activeGoal.title}</span>
          <strong className="text-[var(--pf-accent-ink)] shrink-0">
            {formatCompactMoney(activeResult.upfrontToday)}
          </strong>
        </div>
      ) : (
        <>
          <div className="flex-1 min-h-0 mt-2 flex flex-col justify-center">
            <CardCategoryBreakdown
              items={effectiveBreakdownView === 'funding' ? fundingBreakdownItems : breakdownItems}
              height={cardHeight}
              width={cardWidth}
              density={layoutDensity}
              centerLabel={effectiveBreakdownView === 'funding' ? 'Funding & Tax' : activeGoal.title}
              centerSublabel={
                effectiveBreakdownView === 'funding'
                  ? `${activeResult.dedicatedAccountsCount} Dedicated`
                  : costCenterSublabel
              }
            />
          </div>

          <CardMetricStrip
            className="mt-2 shrink-0 border-t border-[var(--pf-border)] pt-1.5"
            columns={3}
            compact
            items={
              effectiveBreakdownView === 'funding'
                ? [
                    {
                      label: 'Est. Growth',
                      value: formatCompactMoney(activeResult.dedicatedProjectedGrowth, true),
                      valueClassName:
                        activeResult.dedicatedProjectedGrowth >= 0
                          ? 'text-[var(--pf-pos-ink)]'
                          : 'text-[var(--pf-neg-ink)]',
                    },
                    {
                      label: 'Est. Taxes',
                      value:
                        activeResult.dedicatedEstimatedTax > 0
                          ? `-${formatCompactMoney(activeResult.dedicatedEstimatedTax)}`
                          : '$0',
                      valueClassName: 'text-[var(--pf-ochre-ink)]',
                    },
                    {
                      label: 'Net Proceeds',
                      value: formatCompactMoney(activeResult.dedicatedProjectedNet),
                      valueClassName: 'text-[var(--pf-ink)]',
                    },
                  ]
                : [
                    {
                      label: activeResult.targetMode === 'fixed_date' ? 'Target Date' : 'Projected ETA',
                      value:
                        activeResult.status === 'unreachable'
                          ? 'Needs Surplus'
                          : formatMonthKeyLabel(activeResult.projectedCompletionMonth || activeResult.targetDate),
                    },
                    {
                      label: 'Post-Goal Flow',
                      value:
                        activeResult.postCompletionMonthlyDelta !== 0
                          ? `${formatCompactMoney(activeResult.postCompletionMonthlyDelta, true)}/mo`
                          : 'No Change',
                      valueClassName:
                        activeResult.postCompletionMonthlyDelta > 0
                          ? 'text-[var(--pf-ochre-ink)]'
                          : activeResult.postCompletionMonthlyDelta < 0
                            ? 'text-[var(--pf-pos-ink)]'
                            : 'text-[var(--pf-ink-sec)]',
                    },
                    {
                      label: 'Post-Goal Save %',
                      value:
                        activeResult.postCompletionSavingsRatePct !== null
                          ? `${activeResult.postCompletionSavingsRatePct.toFixed(0)}%`
                          : `${simulation.effectiveSavingsRatePct.toFixed(0)}%`,
                    },
                  ]
            }
          />
        </>
      )}
    </CardFrame>
  );
};

/* ============================================================================
 * 9. Dynamic Income Streams & Life Events (`goals_income_events_timeline`)
 * ============================================================================ */
export const GoalsIncomeEventsCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title = 'Income Streams & Life Events',
  plan,
  simulation,
  onOpenAssumptions,
}) => {
  const density = normalizeDensity(layoutDensity);
  const streams = simulation.baseline.effectiveStreams.filter((s) => s.enabled);
  const events = plan.lifeEvents;

  const eventRowBudget = getCardRowBudget(cardHeight, density, {
    hasHero: false,
    hasSummaryStrip: streams.length > 0,
    hasFooter: true,
    rowHeightPx: density === 'compact' ? 38 : 44,
  });

  const visibleEvents = events.slice(0, Math.max(1, eventRowBudget));
  const overflowEvents = Math.max(0, events.length - visibleEvents.length);

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={title}
        icon={<Users className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />}
        right={
          <GraphToggleChip
            pressed={false}
            tone="emerald"
            onClick={() => onOpenAssumptions('income')}
            icon={<Plus className="w-3 h-3" />}
          >
            Edit / Add
          </GraphToggleChip>
        }
      />

      {cardHeight === 1 ? (
        <div className="mt-auto flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className="text-[var(--pf-ink-sec)] truncate">
            {streams.length} {streams.length === 1 ? 'stream' : 'streams'} · {events.length}{' '}
            {events.length === 1 ? 'event' : 'events'}
          </span>
          <strong className="text-[var(--pf-pos-ink)] shrink-0">
            {formatCompactMoney(simulation.effectiveMonthlyIncome)}/mo
          </strong>
        </div>
      ) : (
        <>
          {/* Dynamic Income Streams Strip (works for 1, 2, or N streams) */}
          {streams.length > 0 ? (
            <CardMetricStrip
              className="mt-2 shrink-0 pb-2 border-b border-[var(--pf-border)]"
              columns={Math.min(3, streams.length)}
              compact={cardHeight === 2}
              items={streams.slice(0, 3).map((s) => {
                const fiveYrMonthly = s.effectiveMonthlyNet * Math.pow(1 + s.annualGrowthPct / 100, 5);
                return {
                  id: s.id,
                  label: s.label,
                  sublabel: `+${s.annualGrowthPct}%/yr`,
                  value: `${formatCompactMoney(s.effectiveMonthlyNet)}/mo`,
                  subLabel: `5Y: ${formatCompactMoney(fiveYrMonthly)}/mo`,
                };
              })}
            />
          ) : (
            <div className="mt-2 p-2.5 rounded-[7px] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--pf-ink-muted)] truncate">
                No income streams detected yet.
              </span>
              <button
                type="button"
                onClick={() => onOpenAssumptions('income')}
                className="text-[11px] font-medium text-[var(--pf-accent-ink)] hover:underline shrink-0 cursor-pointer"
              >
                Configure
              </button>
            </div>
          )}

          {/* Dated Career & Life Events List */}
          <div className="flex-1 min-h-0 mt-2 flex flex-col gap-1.5 overflow-hidden">
            {visibleEvents.length === 0 ? (
              <div className="my-auto text-center px-2">
                <p className="text-[11px] text-[var(--pf-ink-muted)]">
                  Add expected promotions, bonuses, or future expense shifts (e.g. childcare, loan payoff) for tighter granularity.
                </p>
              </div>
            ) : (
              visibleEvents.map((ev) => {
                const isInflow =
                  ev.type === 'one_time_inflow' ||
                  (ev.type === 'income_change' && (ev.monthlyDelta || 0) >= 0) ||
                  (ev.type === 'recurring_expense_shift' && (ev.monthlyDelta || 0) < 0);
                const amountStr =
                  ev.type === 'one_time_inflow'
                    ? `+${formatCompactMoney(ev.oneTimeAmount || 0)}`
                    : `${formatCompactMoney(ev.monthlyDelta || 0, true)}/mo`;
                return (
                  <div
                    key={ev.id}
                    className="px-2.5 py-1.5 rounded-[7px] bg-[var(--pf-surface-alt)]/45 border border-[var(--pf-border)] flex items-center justify-between gap-2 min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--pf-ink)] truncate">{ev.title}</div>
                      <div className="text-[10px] text-[var(--pf-ink-muted)] truncate">
                        {formatMonthKeyLabel(ev.effectiveMonth)}
                        {ev.endMonth ? ` → ${formatMonthKeyLabel(ev.endMonth)}` : ''}
                        {' · '}
                        {ev.type === 'income_change'
                          ? 'Income shift'
                          : ev.type === 'one_time_inflow'
                            ? 'Lump-sum inflow'
                            : 'Expense shift'}
                      </div>
                    </div>
                    <span
                      className={clsx(
                        'text-xs font-semibold tabular-nums shrink-0',
                        isInflow ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ochre-ink)]'
                      )}
                    >
                      {amountStr}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <CardFooter
            density={layoutDensity}
            left={
              streams.length > 3
                ? `+${streams.length - 3} more streams · Total ${formatCompactMoney(simulation.effectiveMonthlyIncome)}/mo`
                : `Total modeled income: ${formatCompactMoney(simulation.effectiveMonthlyIncome)}/mo`
            }
            right={
              overflowEvents > 0 ? (
                <button
                  type="button"
                  onClick={() => onOpenAssumptions('income')}
                  className="text-[var(--pf-accent-ink)] font-medium hover:underline cursor-pointer"
                >
                  +{overflowEvents} more
                </button>
              ) : undefined
            }
          />
        </>
      )}
    </CardFrame>
  );
};

/* ============================================================================
 * 10. Optional Overview Quick Stat Card (`ov_stat_goals_next`)
 * ============================================================================ */
export const GoalsOverviewStatCard: React.FC<GoalsCardSharedProps> = ({
  cardHeight,
  layoutDensity,
  title = 'Financial Goals',
  simulation,
  onJumpToGoalsTab,
}) => {
  const nextGoal = simulation.goalResults.find((g) => g.status !== 'completed') || null;
  const lt = simulation.longTermResult;

  return (
    <CardFrame height={cardHeight} density={layoutDensity}>
      <CardHeader
        height={cardHeight}
        title={title}
        icon={<Target className="w-3.5 h-3.5 text-[var(--pf-accent-ink)]" />}
        right={
          <span className="text-[10px] font-semibold text-[var(--pf-pos-ink)] tabular-nums">
            {Math.min(999, Math.round(lt.fundedPct))}% FI
          </span>
        }
      />
      <button
        type="button"
        onClick={onJumpToGoalsTab}
        className="mt-auto text-left min-w-0 cursor-pointer group"
      >
        <div className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold text-[var(--pf-ink)] truncate group-hover:text-[var(--pf-accent-ink)] transition-colors')}>
          {nextGoal
            ? formatMonthKeyLabel(nextGoal.projectedCompletionMonth || nextGoal.targetDate)
            : `${formatCompactMoney(lt.projectedMonthlyPassiveDisplay)}/mo`}
        </div>
        <div className="text-[11px] text-[var(--pf-ink-muted)] truncate mt-0.5">
          {nextGoal ? nextGoal.title : `Projected @ ${lt.horizonMode === 'by_age' ? `Age ${lt.targetAge}` : lt.targetYear}`}
        </div>
      </button>
    </CardFrame>
  );
};
