import React from 'react';
import { Target, Plus, SlidersHorizontal, RotateCcw, RefreshCw } from 'lucide-react';
import clsx from 'clsx';
import {
  GoalsPlanState,
  GoalsSimulationOutput,
  ScenarioPreset,
  WhatIfOverrides,
} from '../types/goals';
import { SegmentedPillControl, GraphToggleChip } from './SegmentedPillControl';
import { InlineChipReveal } from './MotionPrimitives';

export interface GoalsPlanToolbarProps {
  plan: GoalsPlanState;
  simulation: GoalsSimulationOutput;
  whatIf: WhatIfOverrides;
  onChangePreset: (preset: ScenarioPreset) => void;
  onResetWhatIf: () => void;
  onOpenAddGoal: () => void;
  onOpenAssumptions: (initialTab?: 'cashflow' | 'income' | 'target') => void;
}

function formatCompactMoney(val: number, showSign = false): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : showSign && val > 0 ? '+' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${(abs / 1000).toFixed(1)}k`;
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

export const GoalsPlanToolbar: React.FC<GoalsPlanToolbarProps> = ({
  plan,
  simulation,
  whatIf,
  onChangePreset,
  onResetWhatIf,
  onOpenAddGoal,
  onOpenAssumptions,
}) => {
  const { baseline, effectiveMonthlySurplus, longTermResult } = simulation;
  const activeGoalCount = plan.goals.filter((g) => !g.completed).length;

  const hasActiveWhatIf =
    whatIf.preset !== 'baseline' ||
    whatIf.extraMonthlySavings !== 0 ||
    whatIf.spendReductionPct !== 0 ||
    whatIf.returnRateDeltaPct !== 0 ||
    whatIf.inflationDeltaPct !== 0;

  const syncLabel = !baseline.hasLiveData
    ? 'Manual Baseline'
    : baseline.hasOverrides
      ? 'Live + Custom Overrides'
      : 'Synced with Live Accounts';

  const syncBadgeClass = !baseline.hasLiveData
    ? 'bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border-[var(--pf-ochre)]/30'
    : baseline.hasOverrides
      ? 'bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] border-[var(--pf-accent)]/30'
      : 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/25';

  const targetSummary =
    longTermResult.mode === 'passive_income'
      ? `${formatCompactMoney(longTermResult.targetMonthlyPassiveDisplay)}/mo by ${
          longTermResult.horizonMode === 'by_age' ? `Age ${longTermResult.targetAge}` : longTermResult.targetYear
        }`
      : `${formatCompactMoney(longTermResult.requiredCorpusDisplay)} by ${
          longTermResult.horizonMode === 'by_age' ? `Age ${longTermResult.targetAge}` : longTermResult.targetYear
        }`;

  return (
    <div className="mb-5 p-3.5 sm:p-4 rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 shadow-sm">
      {/* Left: Plan Identity & Live Sync Summary */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-accent-ink)] shrink-0">
          <Target className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs sm:text-sm font-semibold text-[var(--pf-ink)] truncate">
              Goals & Financial Plan
            </span>
            <span
              className={clsx(
                'inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium border whitespace-nowrap shrink-0',
                syncBadgeClass
              )}
            >
              <RefreshCw className="w-2.5 h-2.5" />
              {syncLabel}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-[var(--pf-ink-sec)] mt-0.5 flex-wrap tabular-nums">
            <span>
              Surplus:{' '}
              <strong
                className={clsx(
                  'font-semibold',
                  effectiveMonthlySurplus >= 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'
                )}
              >
                {formatCompactMoney(effectiveMonthlySurplus, true)}/mo
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-40">
              •
            </span>
            <span>
              <strong className="text-[var(--pf-ink)] font-semibold">{activeGoalCount}</strong>{' '}
              {activeGoalCount === 1 ? 'Active Goal' : 'Active Goals'}
            </span>
            <span aria-hidden="true" className="opacity-40 hidden sm:inline">
              •
            </span>
            <span className="hidden sm:inline">
              Target: <strong className="text-[var(--pf-ink)] font-semibold">{targetSummary}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Right: Scenario Presets + Primary Actions */}
      <div className="flex items-center gap-2 flex-wrap shrink-0">
        <SegmentedPillControl<ScenarioPreset>
          value={whatIf.preset}
          onChange={onChangePreset}
          tone="blue"
          ariaLabel="Planning scenario preset"
          options={[
            { id: 'conservative', label: 'Conservative' },
            { id: 'baseline', label: 'Baseline' },
            { id: 'stretch', label: 'Stretch' },
          ]}
        />

        <InlineChipReveal show={hasActiveWhatIf}>
          <GraphToggleChip
            pressed={true}
            tone="amber"
            onClick={onResetWhatIf}
            icon={<RotateCcw className="w-3 h-3" />}
            title="Reset What-If scenario levers to saved baseline"
          >
            Reset
          </GraphToggleChip>
        </InlineChipReveal>

        <button
          type="button"
          onClick={() => onOpenAssumptions('cashflow')}
          className="pf-pressable px-3 h-[32px] md:h-[28px] rounded-full text-xs font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pf-ink-sec)]" />
          <span>Assumptions</span>
        </button>

        <button
          type="button"
          onClick={onOpenAddGoal}
          className="pf-pressable px-3 h-[32px] md:h-[28px] rounded-full text-xs font-semibold bg-[var(--pf-accent)] hover:opacity-90 text-[var(--pf-on-accent)] transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Goal</span>
        </button>
      </div>
    </div>
  );
};
