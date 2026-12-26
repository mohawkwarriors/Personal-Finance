import React, { useMemo } from 'react';
import { Landmark } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getKpiHeroSizeClass } from '../../layoutConfig';
import {
  CARD_DESIGN_RULES,
  UNIFIED_BAR_RADIUS_TUPLE,
  UNIFIED_CHART_GRID_PROPS,
  getDynamicTrendTimeframeOptions,
  type DynamicTrendTimeframe,
} from '../../cardDesignRules';
import {
  buildFullYearProfile,
  type HistoryWindowProfile,
} from '../../lib/historyWindowUtils';
import { makeCurrencyAxisFormatter } from '../../lib/chartPlottingUtils';
import { useChartReplayWave } from '../../lib/motionConfig';
import {
  cleanTransactionName,
  deduplicateAndSanitizeTransactions,
  identifyInternalTransfersAndDuplicates,
  isEligibleSpendTransaction,
  resolveTransactionCategory,
} from '../../lib/transactionUtils';
import {
  CardFooter,
  CardIconBadge,
  CardMetricStrip,
  CardSegmentedBar,
  SegmentedPillControl,
  UnifiedChartTooltip,
} from '../cards/CardPrimitives';
import { CurrencyDisplay } from '../CurrencyDisplay';

export interface ObligationsCardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  title?: string;
  filteredSpendingMonthlyData: any[];
  spendingTimeframe: DynamicTrendTimeframe;
  setSpendingTimeframe: (tf: DynamicTrendTimeframe) => void;
  spendingHistoryProfile?: HistoryWindowProfile;
  transactions?: any[];
  accounts?: any[];
  classifications?: Record<string, string>;
}

const TAXES_COLOR = 'var(--pf-neg)';
const GIVING_COLOR = 'var(--pf-pos)';

function isZakatKeyword(tx: any): boolean {
  const hay = `${tx?.description || ''} ${tx?.name || ''} ${tx?.category || ''}`.toLowerCase();
  return hay.includes('zakat') || hay.includes('sadaqah');
}

export const ObligationsCard: React.FC<ObligationsCardProps> = React.memo(function ObligationsCard({
  cardHeight,
  layoutDensity,
  title,
  filteredSpendingMonthlyData,
  spendingTimeframe,
  setSpendingTimeframe,
  spendingHistoryProfile,
  transactions = [],
  accounts = [],
  classifications = {},
}) {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const obligationsWave = useChartReplayWave(spendingTimeframe);

  const tfOptions = useMemo(
    () => getDynamicTrendTimeframeOptions(spendingHistoryProfile ?? buildFullYearProfile(false)),
    [spendingHistoryProfile]
  );

  // Build monthly obligations strictly from the same series excluded from Monthly Spending Trend
  // so Core Spending + Obligations === Total Eligible Spending with zero drift.
  const {
    monthlyRows,
    totalTaxes,
    totalGiving,
    totalObligations,
    activeMonthCount,
    avgMonthlyObligations,
    taxesPct,
    givingPct,
  } = useMemo(() => {
    const obligationSet = new Set<string>(CARD_DESIGN_RULES.spendingTrendChart.obligationCategories);

    let taxesSum = 0;
    let givingSum = 0;
    const rows = (filteredSpendingMonthlyData || []).map((d: any) => {
      const cats: Record<string, number> = d?.categories || {};
      let monthTaxes = 0;
      let monthGiving = 0;

      for (const [cat, rawAmt] of Object.entries(cats)) {
        const amt = Number(rawAmt) || 0;
        if (amt <= 0.01 || !obligationSet.has(cat)) continue;
        if (cat === 'Taxes') {
          monthTaxes += amt;
        } else {
          monthGiving += amt;
        }
      }

      taxesSum += monthTaxes;
      givingSum += monthGiving;
      return {
        month: String(d?.month || ''),
        Taxes: Number(monthTaxes.toFixed(2)),
        Giving: Number(monthGiving.toFixed(2)),
        total: monthTaxes + monthGiving,
      };
    });

    const total = taxesSum + givingSum;
    const count = Math.max(1, rows.length);
    const tPct = total > 0 ? Math.round((taxesSum / total) * 100) : 0;
    const gPct = total > 0 ? Math.max(0, 100 - tPct) : 0;

    return {
      monthlyRows: rows,
      totalTaxes: taxesSum,
      totalGiving: givingSum,
      totalObligations: total,
      activeMonthCount: count,
      avgMonthlyObligations: total / count,
      taxesPct: tPct,
      givingPct: gPct,
    };
  }, [filteredSpendingMonthlyData]);

  // Extract largest obligation payment and explicit Zakat share within the matching timeframe
  // using the same sanitization, internal-transfer exclusion, and spend-eligibility gates as the chart.
  const { largestPayment, zakatSubtotal } = useMemo(() => {
    const obligationSet = new Set<string>(CARD_DESIGN_RULES.spendingTrendChart.obligationCategories);
    const now = new Date();
    const cutoff =
      spendingTimeframe === 'YTD'
        ? new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0)
        : new Date(
            now.getFullYear(),
            now.getMonth() -
              ((spendingTimeframe === '3M'
                ? 3
                : spendingTimeframe === '6M'
                  ? 6
                  : spendingTimeframe === '9M'
                    ? 9
                    : 12) -
                1),
            1,
            0,
            0,
            0,
            0
          );

    const sanitized = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
    const internalTransferIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);

    let topTx: { name: string; amount: number; monthLabel: string; category: string } | null = null;
    let zakatSum = 0;

    for (const tx of sanitized) {
      const txId = tx?.id || tx?.transaction_id;
      if (tx?._isInternalTransfer || (txId && internalTransferIds.has(String(txId)))) continue;
      const amt = Number(tx?.amount);
      if (!Number.isFinite(amt) || amt >= 0) continue;
      if (!isEligibleSpendTransaction(tx, accounts, classifications, {}, sanitized)) continue;
      const cat = resolveTransactionCategory(tx);
      if (!obligationSet.has(cat)) continue;

      const dateStr = String(tx?.date || '').slice(0, 10);
      if (!dateStr) continue;
      const parsed = new Date(`${dateStr}T12:00:00`);
      if (Number.isNaN(parsed.getTime()) || parsed < cutoff) continue;

      const absAmt = Math.abs(amt);
      if (String(cat) === 'Zakat' || (cat === 'Charity' && isZakatKeyword(tx))) {
        zakatSum += absAmt;
      }

      if (!topTx || absAmt > topTx.amount) {
        topTx = {
          name: cleanTransactionName(tx?.description || tx?.name || cat),
          amount: absAmt,
          monthLabel: parsed.toLocaleString('en-US', { month: 'short' }),
          category: cat,
        };
      }
    }

    return { largestPayment: topTx, zakatSubtotal: zakatSum };
  }, [transactions, accounts, classifications, spendingTimeframe]);

  const yAxisTickFormatter = useMemo(
    () => makeCurrencyAxisFormatter(monthlyRows.map((r) => r.total)),
    [monthlyRows]
  );

  const hasObligations = totalObligations > 0.01;
  const givingLabel = zakatSubtotal > 0.01 ? 'Zakat & Charity' : 'Charity & Zakat';

  return (
    <div className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0', padding)}>
      {/* Band 1: Uniform Icon Badge + Semantic H2 + Top-Right Timeframe Selector */}
      <div className={clsx('flex flex-col gap-1 shrink-0 min-w-0', isH1 ? 'mb-1' : 'mb-1.5')}>
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <Landmark className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              <span className="@card-std:hidden">{title || 'Obligations'}</span>
              <span className="hidden @card-std:inline">{title || 'Taxes, Zakat & Charity'}</span>
            </h2>
          </div>

          <div className={clsx(isH1 && 'hidden @card-std:block', 'shrink-0 max-w-full overflow-x-auto no-scrollbar')}>
            <SegmentedPillControl
              options={tfOptions}
              value={spendingTimeframe}
              onChange={setSpendingTimeframe}
              tone="rose"
              ariaLabel="Obligations timeframe"
            />
          </div>
        </div>

        {/* Band 2: Canonical 26px Hero + Inline Window Summary */}
        <div
          data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
          className={clsx(
            'flex items-baseline justify-start flex-wrap tabular-nums min-w-0',
            CARD_DESIGN_RULES.areaChart.deltaGapClass
          )}
        >
          <CurrencyDisplay
            value={Math.round(totalObligations)}
            showCents={false}
            animate
            className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold text-[var(--pf-ink)] leading-none shrink-0')}
          />
          <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-ink-muted)] truncate leading-none">
            {spendingTimeframe} total
            {hasObligations && (
              <span className="hidden @card-std:inline">
                {' · '}
                {zakatSubtotal > 0.01 ? 'Taxes, Zakat & Charity' : 'Taxes & Charity'}
              </span>
            )}
          </span>
        </div>
      </div>

      {/* H1: Compact Split Bar */}
      {isH1 && (
        <div className="space-y-1 my-auto min-w-0">
          <CardSegmentedBar
            size="micro"
            items={[
              { id: 'taxes', pct: taxesPct, color: TAXES_COLOR },
              { id: 'giving', pct: givingPct, color: GIVING_COLOR },
            ]}
            ariaLabel="Obligations split between Taxes and Zakat/Charity"
          />
          <div className="flex items-center justify-between gap-2 text-[10px] tabular-nums min-w-0">
            <span className="text-[var(--pf-neg-ink)] truncate">
              Taxes ${Math.round(totalTaxes).toLocaleString()}
            </span>
            <span className="text-[var(--pf-pos-ink)] shrink-0">
              Giving ${Math.round(totalGiving).toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* H2: Metric Strip + Proportional Bar */}
      {isH2 && (
        <div className="flex flex-col gap-3 my-auto min-w-0">
          <CardMetricStrip
            columns={3}
            items={[
              {
                label: 'Taxes',
                value: `$${Math.round(totalTaxes).toLocaleString()}`,
                valueClassName: totalTaxes > 0 ? 'text-[var(--pf-neg-ink)]' : 'text-[var(--pf-ink)]',
              },
              {
                label: givingLabel,
                value: `$${Math.round(totalGiving).toLocaleString()}`,
                valueClassName: totalGiving > 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]',
              },
              {
                label: `Avg / Mo (${activeMonthCount}M)`,
                value: `$${Math.round(avgMonthlyObligations).toLocaleString()}`,
                valueClassName: 'text-[var(--pf-ink)]',
              },
            ]}
          />
          <CardSegmentedBar
            size="standard"
            items={[
              { id: 'taxes', pct: taxesPct, color: TAXES_COLOR },
              { id: 'giving', pct: givingPct, color: GIVING_COLOR },
            ]}
            ariaLabel="Taxes vs Zakat and Charity share"
          />
        </div>
      )}

      {/* H3–H4: Metric Strip + Nordic Stacked Monthly Bar Chart */}
      {cardHeight >= 3 && (
        <>
          <CardMetricStrip
            className="mb-2 shrink-0"
            columns={3}
            compact
            items={[
              {
                label: 'Taxes',
                value: `$${Math.round(totalTaxes).toLocaleString()}`,
                valueClassName: totalTaxes > 0 ? 'text-[var(--pf-neg-ink)]' : 'text-[var(--pf-ink)]',
              },
              {
                label: givingLabel,
                value: `$${Math.round(totalGiving).toLocaleString()}`,
                valueClassName: totalGiving > 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]',
              },
              {
                label: 'Avg / Mo',
                value: `$${Math.round(avgMonthlyObligations).toLocaleString()}`,
                valueClassName: 'text-[var(--pf-ink)]',
              },
            ]}
          />

          {hasObligations ? (
            <div data-chart-wave={obligationsWave} className="w-full flex-1 min-h-[120px] @card-std:min-h-[84px] min-w-0">
              <ResponsiveContainer width="100%" height="100%" debounce={60}>
                <BarChart data={monthlyRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
                  <XAxis
                    dataKey="month"
                    stroke="var(--pf-border)"
                    tick={{ fill: 'var(--pf-ink-muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={18}
                  />
                  <YAxis
                    width={46}
                    tickCount={4}
                    stroke="var(--pf-border)"
                    tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }}
                    tickFormatter={yAxisTickFormatter}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={false}
                    content={
                      <UnifiedChartTooltip
                        valueFormatter={(v) => `$${Math.round(v).toLocaleString()}`}
                      />
                    }
                  />
                  <Bar
                    dataKey="Taxes"
                    name="Taxes"
                    stackId="obligations"
                    fill={TAXES_COLOR}
                    radius={UNIFIED_BAR_RADIUS_TUPLE}
                    maxBarSize={44}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="Giving"
                    name={givingLabel}
                    stackId="obligations"
                    fill={GIVING_COLOR}
                    radius={UNIFIED_BAR_RADIUS_TUPLE}
                    maxBarSize={44}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="my-auto text-center text-xs text-[var(--pf-ink-muted)] py-4">
              No tax, Zakat, or charity payments in this {spendingTimeframe} window.
            </div>
          )}
        </>
      )}

      {/* Footer (H2–H4) */}
      {!isH1 && (
        <CardFooter
          density={layoutDensity}
          left={
            largestPayment
              ? `Top: ${largestPayment.name} (${largestPayment.monthLabel})`
              : 'Excluded from Monthly Spending Trend'
          }
          right={
            largestPayment ? (
              <span className="font-medium text-[var(--pf-ink)] tabular-nums">
                ${Math.round(largestPayment.amount).toLocaleString()}
              </span>
            ) : zakatSubtotal > 0.01 ? (
              <span className="font-medium text-[var(--pf-pos-ink)] tabular-nums">
                Zakat ${Math.round(zakatSubtotal).toLocaleString()}
              </span>
            ) : null
          }
        />
      )}
    </div>
  );
});
