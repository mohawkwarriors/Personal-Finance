import React from 'react';
import { Briefcase } from 'lucide-react';
import { BarChart, Bar, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import clsx from 'clsx';
import { CurrencyDisplay } from '../CurrencyDisplay';
import { CARD_DESIGN_RULES, UNIFIED_BAR_RADIUS_TUPLE, getCardHeaderTitleClass } from '../../cardDesignRules';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';
import { getOwnerDisplayName } from '../../lib/accountClassification';
import { CardHeight, DisplayDensity, getCardPadding } from '../../layoutConfig';
import { CardIconBadge, CardMetricStrip, UNIFIED_CHART_GRID_PROPS } from '../cards/CardPrimitives';

export interface PayrollEarnerChartDatum {
  month: string;
  fullLabel: string;
  amount: number;
}

export const PayrollEarnerInflowsCard: React.FC<{
  cardId: string;
  cardTitle: string;
  orgName: string;
  earnerName: string;
  isPrimary: boolean;
  themeColor: string;
  badgeClass: string;
  textAccent: string;
  padding?: string;
  layoutDensity?: DisplayDensity;
  amountOffset: string;
  heroSizeClass: string;
  isH1: boolean;
  isH2: boolean;
  monthlyAvg: number;
  ytdAmount: number;
  chartData: PayrollEarnerChartDatum[];
  salaryYAxisFormatter: (value: number) => string;
  recentTxDate: string | null;
  isEditMode?: boolean;
}> = ({
  cardId,
  cardTitle,
  orgName,
  earnerName,
  isPrimary,
  badgeClass,
  textAccent,
  padding,
  layoutDensity,
  amountOffset,
  heroSizeClass,
  isH1,
  isH2,
  monthlyAvg,
  ytdAmount,
  chartData,
  salaryYAxisFormatter,
  recentTxDate,
  isEditMode = false,
}) => {
  const effectivePadding = padding ?? getCardPadding((isH1 ? 1 : isH2 ? 2 : 3) as CardHeight, layoutDensity);
  const defaultColorId = isPrimary ? 'emerald' : 'purple';
  const { cssColor: resolvedThemeColor } = useChartColor(cardId, defaultColorId);
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = React.useState<number | null>(null);
  const [, setProfileTick] = React.useState(0);

  React.useEffect(() => {
    const onProfiles = () => setProfileTick((n) => n + 1);
    window.addEventListener('pf:owner-profiles-updated', onProfiles);
    return () => window.removeEventListener('pf:owner-profiles-updated', onProfiles);
  }, []);

  const liveOwnerName = getOwnerDisplayName(isPrimary ? 'primary' : 'partner');
  const displayCardTitle =
    cardTitle === `${earnerName} Payroll Inflows`
      ? `${liveOwnerName} Payroll Inflows`
      : cardTitle;

  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;
  const activeDatum =
    activeIdx !== null && activeIdx >= 0 && activeIdx < chartData.length
      ? chartData[activeIdx]
      : null;

  const pillBg = isPrimary ? 'var(--pf-owner-primary-bg)' : 'var(--pf-owner-partner-bg)';
  const pillInk = isPrimary ? 'var(--pf-owner-primary-ink)' : 'var(--pf-owner-partner-ink)';

  const handleChartMouseMove = React.useCallback((state: any) => {
    const idx = state?.activeTooltipIndex;
    if (typeof idx === 'number' && Number.isFinite(idx) && idx >= 0 && idx < chartData.length) {
      setHoveredIdx(idx);
    }
  }, [chartData.length]);

  const handleChartMouseLeave = React.useCallback(() => {
    setHoveredIdx(null);
  }, []);

  const handleBarClick = React.useCallback((_data: any, idx: number) => {
    if (typeof idx !== 'number') return;
    setPinnedIdx((prev) => (prev === idx ? null : idx));
  }, []);

  const chartAriaLabel = `${displayCardTitle}. Average $${Math.round(monthlyAvg).toLocaleString()} per month, $${Math.round(ytdAmount).toLocaleString()} year to date.`;

  return (
    <div key={cardId} className={clsx('w-full h-full flex flex-col select-text min-w-0', effectivePadding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <CardIconBadge height={isH1 ? 1 : 2}>
            <Briefcase className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(isH1 ? 1 : 2)}>
            {displayCardTitle}
          </h2>
          {isEditMode && !isH1 && (
            <ChartColorPicker
              cardId={cardId}
              defaultColorId={defaultColorId}
              label={displayCardTitle}
              compact
            />
          )}
        </div>
        <span className={clsx('hidden @card-std:inline-block text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap', badgeClass)}>
          {orgName}
        </span>
      </div>

      <div
        data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
        className={clsx(amountOffset, 'flex items-baseline justify-start flex-wrap min-w-0 shrink-0', CARD_DESIGN_RULES.areaChart.deltaGapClass)}
      >
        <div className="inline-flex items-baseline min-w-0">
          {activeDatum ? (
            <CurrencyDisplay
              value={activeDatum.amount}
              showSign="always"
              showCents={false}
              animate={false}
              compactLargeOnMobile={false}
              className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
            />
          ) : (
            <>
              <CurrencyDisplay
                value={monthlyAvg}
                showSign="always"
                animate
                compactLargeOnMobile={false}
                className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
              />
              <span className="text-[11px] sm:text-xs font-normal text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/mo</span>
            </>
          )}
        </div>

        {activeDatum ? (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold tabular-nums shrink-0 whitespace-nowrap transition-opacity duration-150 self-center"
            style={{ backgroundColor: pillBg, color: pillInk }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: resolvedThemeColor }}
            />
            {activeDatum.fullLabel}
          </span>
        ) : (
          <span className={clsx('hidden @card-std:inline text-[11px] sm:text-xs font-medium tabular-nums truncate shrink-0 leading-none', textAccent)}>
            +${ytdAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} YTD
          </span>
        )}
      </div>

      {!isH1 && (
        <>
          <div
            role="img"
            aria-label={chartAriaLabel}
            className={clsx('w-full flex-1 relative min-w-0', isH2 ? 'min-h-[56px] my-1' : 'min-h-[84px] my-2')}
            onMouseLeave={handleChartMouseLeave}
          >
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart
                data={chartData}
                margin={{ top: 6, right: 6, left: 0, bottom: 0 }}
                onMouseMove={handleChartMouseMove}
                onMouseLeave={handleChartMouseLeave}
              >
                <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
                <XAxis
                  dataKey="month"
                  stroke="var(--pf-border)"
                  axisLine={false}
                  tickLine={false}
                  tick={(tickProps: any) => {
                    const { x, y, payload, index } = tickProps;
                    const isTickActive = activeIdx === index;
                    return (
                      <text
                        x={x}
                        y={y + 11}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={isTickActive ? 600 : 400}
                        fill={isTickActive ? 'var(--pf-ink)' : 'var(--pf-ink-muted)'}
                      >
                        {payload?.value}
                      </text>
                    );
                  }}
                />
                <YAxis
                  width={42}
                  tickCount={4}
                  stroke="var(--pf-border)"
                  tick={{ fill: 'var(--pf-ink-muted)', fontSize: 9 }}
                  tickFormatter={salaryYAxisFormatter}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={false}
                  content={() => null}
                  wrapperStyle={{ display: 'none', pointerEvents: 'none' }}
                />
                <Bar
                  dataKey="amount"
                  name={`${earnerName} Inflow`}
                  fill={resolvedThemeColor}
                  radius={UNIFIED_BAR_RADIUS_TUPLE}
                  isAnimationActive={false}
                  onClick={handleBarClick}
                >
                  {chartData.map((entry, idx) => {
                    const isBarActive = activeIdx === idx;
                    const isDimmed = activeIdx !== null && !isBarActive;
                    return (
                      <Cell
                        key={`${cardId}_bar_${entry.month}_${idx}`}
                        fill={resolvedThemeColor}
                        fillOpacity={isDimmed ? 0.34 : 1}
                        stroke={isBarActive ? 'var(--pf-bar-active-stroke)' : 'none'}
                        strokeWidth={isBarActive ? 1 : 0}
                        style={{
                          cursor: 'pointer',
                          transition: 'fill-opacity 140ms var(--pf-ease-expressive)',
                        }}
                        onMouseEnter={() => setHoveredIdx(idx)}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="sr-only"><table>
            <caption>{displayCardTitle} monthly breakdown</caption>
            <thead>
              <tr>
                <th>Month</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {chartData.map((d) => (
                <tr key={d.fullLabel}>
                  <td>{d.fullLabel}</td>
                  <td>${Math.round(d.amount).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </>
      )}

      {isH1 ? (
        <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">{orgName} Direct Deposit</span>
          <span className="hidden @card-std:inline font-medium text-[var(--pf-ink-sec)] shrink-0 whitespace-nowrap">Bi-weekly</span>
        </div>
      ) : (
        <CardMetricStrip
          className="mt-auto shrink-0"
          columns={3}
          compact
          items={[
            {
              label: 'Schedule',
              value: 'Bi-weekly',
              valueClassName: 'text-[var(--pf-ink-sec)]',
            },
            {
              label: 'Annual',
              value: `+$${Math.round(monthlyAvg * 12).toLocaleString()}`,
              valueClassName: textAccent,
            },
            {
              label: 'Last',
              value: recentTxDate ? recentTxDate.slice(5) : '24x/yr',
              valueClassName: 'text-[var(--pf-ink-sec)]',
            },
          ]}
        />
      )}
    </div>
  );
};
