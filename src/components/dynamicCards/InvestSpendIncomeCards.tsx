import React from 'react';
import {
  Target, Calendar, Scale, Receipt, Compass, ShoppingBag,
  Briefcase, Award, GitFork, CheckCircle2, ArrowUpRight
} from 'lucide-react';
import { XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass } from '../../layoutConfig';
import { CARD_DESIGN_RULES, UNIFIED_BAR_RADIUS_TUPLE } from '../../cardDesignRules';
import { CardIconBadge, CardMetricStrip, CardProgressBar, CardSegmentedBar, UNIFIED_CHART_GRID_PROPS } from '../cards/CardPrimitives';
import { CardCategoryBreakdown, CategoryBreakdownItem } from '../cards/CardCategoryBreakdown';
import {
  cleanTransactionName,
  computeNetSpendOutflow,
  deduplicateAndSanitizeTransactions,
  identifyInternalTransfersAndDuplicates,
  isTrueIncomeTransaction,
  isEligibleSpendTransaction,
  resolveTransactionCategory,
  calculateTrailingYearMonthlyBurn,
} from '../../lib/transactionUtils';
import { getAccountCategory, getRealBankAssets, type AccountClassificationMap } from '../../lib/accountClassification';
import { calculateRentalMetrics, loadRentalProperties } from '../../lib/rentalStorage';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';
import { CurrencyDisplay } from '../CurrencyDisplay';

const DEFAULT_DEMO_RENTAL_ADDRESS = '742 Evergreen Terrace, Unit A & B';

function roundPercentagesTo100(values: number[]): number[] {
  const sum = values.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (sum <= 0) return values.map(() => 0);
  const raw = values.map((v) => (Math.max(0, v) / sum) * 100);
  const floors = raw.map((r) => Math.floor(r));
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, idx) => ({ idx, frac: r - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < order.length && remainder > 0; i++) {
    floors[order[i].idx] += 1;
    remainder -= 1;
  }
  return floors;
}

interface CardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  isEditMode?: boolean;
  THEME: {
    bg: string;
    card: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    alert: string;
  };
  accounts?: any[];
  transactions?: any[];
  classifications?: AccountClassificationMap;
  rentalProperties?: any[];
  isSimpleFinConnected?: boolean;
  totalSpending?: number;
}

const CustomTooltip = ({ active, payload, label, suffix = '', prefix = '' }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="custom-chart-tooltip bg-[#18181B] border border-[#27272A] px-2.5 py-1.5 rounded-lg shadow-xl text-xs space-y-0.5">
        <span className="text-[#A1A1AA] block">{label}</span>
        {payload.map((entry: any) => (
          <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-3">
            <span className="text-[#A1A1AA] capitalize">{entry.name || entry.dataKey}:</span>
            <span className="text-[#F4F4F5] font-semibold tabular-nums">
              {prefix}{Number(entry.value).toLocaleString()}{suffix}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

// 1. Asset Allocation vs Target Model
export const AssetAllocationTargetsCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const totalAssets = getRealBankAssets(accounts, classifications);
  const cashAccounts = accounts.filter((a) => getAccountCategory(a, classifications) === 'cash');
  const cashTotal = cashAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const investAccounts = accounts.filter((a) => {
    const cat = getAccountCategory(a, classifications);
    return cat === 'investment_taxable' || cat === 'investment_retirement';
  });
  const investTotal = investAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const [usEqPct, intlPct, cashPct] = isSimpleFinConnected
    ? totalAssets > 0
      ? roundPercentagesTo100([investTotal * 0.8, investTotal * 0.2, cashTotal])
      : [0, 0, 0]
    : [72, 18, 10];

  const compareData = [
    { cat: 'US Equities', actual: usEqPct, target: 70 },
    { cat: 'Intl Equities', actual: intlPct, target: 20 },
    { cat: 'Bonds/Cash', actual: cashPct, target: 10 },
  ];

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Target className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Target Asset Allocation</h2>
        </div>
        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-pos-ink)] border border-[var(--pf-border)] shrink-0">
          {isSimpleFinConnected ? `${investAccounts.length + cashAccounts.length} Accts · Est.` : '80/20 Balanced'}
        </span>
      </div>

      {isH1 && (
        <div className="space-y-1 my-auto">
          <CardSegmentedBar
            size="micro"
            items={[
              { id: 'us', pct: usEqPct, color: '#64B88E' },
              { id: 'intl', pct: intlPct, color: '#5C9CE6' },
              { id: 'cash', pct: cashPct, color: '#9B82C9' },
            ]}
            ariaLabel="Asset allocation"
          />
          <div className="flex justify-between text-[10px] text-[var(--pf-ink-muted)]">
            <span className="text-[var(--pf-pos-ink)]">US {usEqPct}%</span>
            <span className="text-[var(--pf-accent-ink)]">Intl {intlPct}%</span>
            <span className="text-[var(--pf-ink-sec)]">Cash {cashPct}%</span>
            <span className="text-[var(--pf-pos-ink)] font-medium">80/20 Est.</span>
          </div>
        </div>
      )}

      {isH2 && (
        <div className="space-y-2 my-auto">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--pf-ink-sec)]">US Equities (Est.)</span>
              <span className="text-[var(--pf-pos-ink)] font-medium tabular-nums">{usEqPct}% <span className="text-[var(--pf-ink-muted)]">(Tgt: 70%)</span></span>
            </div>
            <div className="relative">
              <CardProgressBar pct={usEqPct} color="var(--pf-pos)" size="micro" ariaLabel="US Equities allocation" />
              <span aria-hidden="true" className="pointer-events-none absolute top-[-2px] bottom-[-2px] w-[1.5px] rounded-full bg-[var(--pf-ink-sec)]/70" style={{ left: '70%', transform: 'translateX(-50%)' }} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--pf-ink-sec)]">International Equities (Est.)</span>
              <span className="text-[var(--pf-accent-ink)] font-medium tabular-nums">{intlPct}% <span className="text-[var(--pf-ink-muted)]">(Tgt: 20%)</span></span>
            </div>
            <div className="relative">
              <CardProgressBar pct={intlPct} color="var(--pf-accent)" size="micro" ariaLabel="International Equities allocation" />
              <span aria-hidden="true" className="pointer-events-none absolute top-[-2px] bottom-[-2px] w-[1.5px] rounded-full bg-[var(--pf-ink-sec)]/70" style={{ left: '20%', transform: 'translateX(-50%)' }} />
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[var(--pf-ink-sec)]">Cash &amp; Liquidity</span>
              <span className="text-[var(--pf-ink-sec)] font-medium tabular-nums">{cashPct}% <span className="text-[var(--pf-ink-muted)]">(Tgt: 10%)</span></span>
            </div>
            <div className="relative">
              <CardProgressBar pct={cashPct} color="#9B82C9" size="micro" ariaLabel="Cash and Liquidity allocation" />
              <span aria-hidden="true" className="pointer-events-none absolute top-[-2px] bottom-[-2px] w-[1.5px] rounded-full bg-[var(--pf-ink-sec)]/70" style={{ left: '10%', transform: 'translateX(-50%)' }} />
            </div>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 min-h-0">
          <div className="flex items-baseline justify-start flex-wrap gap-x-2.5 gap-y-1 text-xs text-[var(--pf-ink-sec)] mb-1 shrink-0 min-w-0">
            <span className="truncate">Modeled Allocation vs Target</span>
            <span className="text-[11px] sm:text-xs font-medium text-[var(--pf-pos-ink)] shrink-0 leading-none">{isSimpleFinConnected ? '80/20 Eq. Est.' : 'Tight Drift'}</span>
          </div>
          <div className="w-full flex-1 min-h-[100px] relative">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart data={compareData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
                <XAxis dataKey="cat" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis width={38} tickCount={4} tick={{ fill: 'var(--pf-ink-muted)', fontSize: 9 }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                <Tooltip cursor={false} content={<CustomTooltip suffix="%" />} />
                <Bar dataKey="actual" name="Actual (Est.)" fill="var(--pf-pos)" radius={UNIFIED_BAR_RADIUS_TUPLE} activeBar isAnimationActive={false} />
                <Bar dataKey="target" name="Target" fill="var(--pf-chart-benchmark)" radius={UNIFIED_BAR_RADIUS_TUPLE} activeBar isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[var(--pf-border)] text-xs text-[var(--pf-ink-muted)] flex items-center justify-between">
          <span>Allocation Status:</span>
          <span className="text-[var(--pf-pos-ink)] font-medium">{isSimpleFinConnected ? `$${Math.round(totalAssets).toLocaleString()} tracked` : 'Aligned within ±2% drift'}</span>
        </div>
      )}
    </div>
  );
};

// 2. Dividend Income Schedule
export const DividendCalendarCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  isEditMode = false,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const { cssColor: divColor } = useChartColor('inv_dividend_calendar', 'ochre');
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const accountById = new Map<string, any>();
  accounts.forEach((a) => {
    if (a?.id != null) accountById.set(String(a.id), a);
  });

  // Strict dividend/interest/yield filter excluding retirement-only DRIP & generic Investment refunds/sales
  const now = new Date();
  const trailing12Start = new Date(now.getFullYear(), now.getMonth() - 11, 1, 0, 0, 0, 0);

  const divTxs = transactions.filter((t) => {
    const amt = Number(t?.amount) || 0;
    if (amt <= 0) return false;
    if (t?.accountId != null) {
      const acc = accountById.get(String(t.accountId));
      if (acc && getAccountCategory(acc, classifications) === 'investment_retirement') return false;
    }
    const d = String(t?.description || t?.name || '').toLowerCase();
    const c = String(t?.category || '').toLowerCase();
    const isDividendOrInterest =
      /\b(dividend|dividends|interest|yield|drip|distribution)\b/.test(d) ||
      c === 'dividend' ||
      c === 'dividends' ||
      c === 'interest';
    if (!isDividendOrInterest) return false;
    if (!t.date) return false;
    const parsed = new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`);
    return !Number.isNaN(parsed.getTime()) && parsed >= trailing12Start && parsed <= now;
  });

  const totalDiv = divTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const distinctMonths = Math.max(
    1,
    new Set(divTxs.map((t) => (t.date ? String(t.date).slice(0, 7) : '')).filter(Boolean)).size
  );
  const monthlyAvgDiv = totalDiv / distinctMonths;
  // When a full trailing year of quarters is present, totalDiv === sum(Q1..Q4); otherwise annualize run-rate
  const annualized = distinctMonths >= 10 ? totalDiv : monthlyAvgDiv * 12;
  const displayAnnual = isSimpleFinConnected ? annualized : 1680;

  const quarterTotals: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', number> = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
  divTxs.forEach((t) => {
    if (!t.date) return;
    const d = new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`);
    if (Number.isNaN(d.getTime())) return;
    const q = Math.floor(d.getMonth() / 3) + 1;
    const key = `Q${q}` as 'Q1' | 'Q2' | 'Q3' | 'Q4';
    quarterTotals[key] += Number(t.amount) || 0;
  });

  const divData = [
    { q: 'Q1', amount: isSimpleFinConnected ? Math.round(quarterTotals.Q1) : 385 },
    { q: 'Q2', amount: isSimpleFinConnected ? Math.round(quarterTotals.Q2) : 410 },
    { q: 'Q3', amount: isSimpleFinConnected ? Math.round(quarterTotals.Q3) : 425 },
    { q: 'Q4', amount: isSimpleFinConnected ? Math.round(quarterTotals.Q4) : 460 },
  ];

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Calendar className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>Dividend Calendar</h2>
            {isEditMode && (isH3 || isH4) && (
              <ChartColorPicker
                cardId="inv_dividend_calendar"
                defaultColorId="ochre"
                label="Dividend Calendar"
                compact
              />
            )}
          </div>
        </div>
        <span className={clsx("text-[11px] font-medium shrink-0 whitespace-nowrap", isH1 ? "text-[var(--pf-pos-ink)]" : "text-[var(--pf-ink-muted)]")}>
          {isH1
            ? (isSimpleFinConnected ? '12M Live' : 'DRIP Active')
            : (isSimpleFinConnected ? 'trailing 12m' : '1.97% yield')}
        </span>
      </div>

      <div
        data-chart-delta-placement={CARD_DESIGN_RULES.areaChart.deltaPlacement}
        className={clsx(
          "flex items-baseline justify-start flex-wrap shrink-0 min-w-0",
          CARD_DESIGN_RULES.areaChart.deltaGapClass,
          isH1 ? "mt-auto" : "mt-1"
        )}
      >
        <span className="inline-flex items-baseline min-w-0">
          <CurrencyDisplay
            value={displayAnnual}
            showCents={isSimpleFinConnected}
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-[var(--pf-ink)]")}
          />
          <span className="text-xs font-medium text-[var(--pf-ink-muted)] ml-0.5 shrink-0">/yr</span>
        </span>
        <span className="hidden @card-std:inline text-[11px] sm:text-xs font-medium text-[var(--pf-ochre-ink)] truncate shrink-0 leading-none">
          {isSimpleFinConnected ? `${divTxs.length} payouts` : 'Next: Oct 15'}
        </span>
      </div>

      {isH2 && (
        <div className="grid grid-cols-4 gap-1.5 text-center my-auto">
          {divData.map((d) => (
            <div key={d.q} className="p-1.5 rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)]">
              <span className="text-[10px] text-[var(--pf-ink-muted)] block font-medium">{d.q}</span>
              <span className="text-xs font-semibold text-[var(--pf-ink)]">${d.amount}</span>
            </div>
          ))}
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 min-h-0">
          <div className={clsx("flex items-baseline justify-start flex-wrap text-xs text-[var(--pf-ink-sec)] mb-1 shrink-0 min-w-0", CARD_DESIGN_RULES.areaChart.deltaGapClass)}>
            <span className="truncate">Trailing 12M Quarterly Distributions</span>
            <span className="text-[11px] sm:text-xs text-[var(--pf-ochre-ink)] font-medium shrink-0 leading-none">{isSimpleFinConnected ? 'Taxable' : '100% DRIP'}</span>
          </div>
          <div className="w-full flex-1 min-h-[100px] relative">
            <ResponsiveContainer width="100%" height="100%" debounce={60}>
              <BarChart data={divData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
                <XAxis dataKey="q" tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis width={42} tickCount={4} tick={{ fill: 'var(--pf-ink-muted)', fontSize: 9 }} tickFormatter={(v) => `$${v}`} axisLine={false} tickLine={false} />
                <Tooltip cursor={false} content={<CustomTooltip prefix="$" />} />
                <Bar dataKey="amount" name="Dividends" fill={divColor} radius={UNIFIED_BAR_RADIUS_TUPLE} activeBar isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[var(--pf-border)] text-xs text-[var(--pf-ink-muted)] flex items-center justify-between">
          <span>Reinvestment Status:</span>
          <span className="text-[var(--pf-pos-ink)] font-medium">{isSimpleFinConnected ? (divTxs.length > 0 ? `${divTxs.length} trailing payouts` : 'No payments found') : 'Enabled on all holdings'}</span>
        </div>
      )}
    </div>
  );
};

// 3. Capital Gains & Tax-Loss Harvesting
export const CapitalGainsTaxLossCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const investAccounts = accounts.filter((a) => getAccountCategory(a, classifications) === 'investment_taxable');
  const totalInvest = investAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
  const estGains = isSimpleFinConnected ? Math.round(totalInvest * 0.18) : 18420;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Scale className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>Capital Gains Estimate</h2>
            {!isH1 && (
              <span className="text-[10px] text-[var(--pf-ink-muted)] font-medium truncate block">
                {isSimpleFinConnected ? `${investAccounts.length} Taxable · 18% Basis Est.` : 'Est. Model (18% Gain)'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Band 2: Canonical Hero Amount */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0 overflow-hidden")}>
        <CurrencyDisplay
          value={estGains}
          showSign="always"
          showCents={false}
          animate
          className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-[var(--pf-pos-ink)] shrink-0")}
        />
        <span className="hidden @card-std:inline text-[10px] text-[var(--pf-ink-muted)] min-w-0 truncate">est. unrealized</span>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between gap-2 text-[11px] @card-std:text-xs mt-auto min-w-0">
          <span className="text-[var(--pf-ink-muted)] truncate">Base: <strong className="text-[var(--pf-ink)]">${Math.round(totalInvest).toLocaleString()}</strong></span>
          <span className="text-[var(--pf-ink-sec)] font-medium shrink-0">Model Est.</span>
        </div>
      )}

      {isH2 && (
        <CardMetricStrip
          className="my-auto"
          columns={2}
          items={[
            {
              label: 'Taxable Base',
              value: `$${Math.round(totalInvest).toLocaleString()}`,
              valueClassName: 'text-[var(--pf-pos-ink)]',
              subLabel: `${investAccounts.length} Accounts`,
            },
            {
              label: 'Est. Gain (18%)',
              value: `+$${estGains.toLocaleString()}`,
              valueClassName: 'text-[var(--pf-ink)]',
              subLabel: 'Modeled',
            },
          ]}
        />
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs min-w-0">
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-2 min-w-0">
            <span className="text-[#A1A1AA] truncate">Active Brokerage Balance:</span>
            <span className="text-emerald-400 font-semibold shrink-0 tabular-nums">${totalInvest.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded-lg bg-[#18181B] border border-[#27272A] flex justify-between items-center gap-2 min-w-0">
            <span className="text-[#A1A1AA] truncate">Unrealized Appreciation:</span>
            <span className="text-[#F4F4F5] font-semibold shrink-0 tabular-nums">+${estGains.toLocaleString()}</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[#27272A]/80 text-[11px] text-[#A1A1AA] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">Tax Drag Exposure:</span>
          <span className="text-emerald-400 font-medium shrink-0 truncate">Low · Index Focused</span>
        </div>
      )}
    </div>
  );
};

// 4. Subscriptions & Recurring Auditor
export const SubscriptionsOptimizerCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  transactions = [],
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const subKeywords = ['netflix', 'spotify', 'apple', 'icloud', 'hulu', 'disney', 'prime', 'youtube', 'gym', 'fitness', 'comcast', 'internet', 'max', 'chatgpt', 'openai'];
  const detectedSubs = transactions.filter(t => {
    const d = (t.description || '').toLowerCase();
    return Number(t.amount) < 0 && subKeywords.some(k => d.includes(k));
  });

  const subMonths = Math.max(1, new Set(detectedSubs.map(t => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const subTotal = detectedSubs.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0) / subMonths;
  const displayTotal = isSimpleFinConnected ? subTotal : 109.94;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className={clsx("rounded-full bg-purple-500/10 flex items-center justify-center shrink-0", isH1 ? "w-6 h-6" : "w-7 h-7")}>
            <Receipt className={clsx(isH1 ? "w-3.5 h-3.5" : "w-4 h-4", "text-purple-400")} />
          </div>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Subscription Audit</h2>
        </div>
        <span className={clsx("text-[11px] font-medium shrink-0 whitespace-nowrap", isH1 ? "text-emerald-400" : "text-[#A1A1AA]")}>
          {isH1
            ? (isSimpleFinConnected ? 'Synced' : 'Audit clean')
            : (isSimpleFinConnected ? `${detectedSubs.length} recurring` : '6 active')}
        </span>
      </div>

      <div className={clsx("flex items-baseline justify-between gap-2 shrink-0 min-w-0", isH1 ? "mt-auto" : "mt-1")}>
        <span className="inline-flex items-baseline min-w-0">
          <CurrencyDisplay
            value={displayTotal}
            showCents
            animate
            compactLargeOnMobile={false}
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-purple-400")}
          />
          <span className="text-xs font-medium text-[#71717A] ml-0.5 shrink-0">/mo</span>
        </span>
        <span className="hidden @card-std:inline text-[11px] text-[#A1A1AA] tabular-nums shrink-0">
          ${(displayTotal * 12).toFixed(0)}/yr
        </span>
      </div>

      {isH2 && (
        <div className="space-y-1 my-auto text-xs min-w-0">
          {isSimpleFinConnected && detectedSubs.length === 0 ? (
            <div className="text-[#A1A1AA] italic py-1">No recurring subscriptions detected in current transactions.</div>
          ) : (
            (isSimpleFinConnected ? detectedSubs.slice(0, layoutDensity === 'compact' ? 2 : 3) : [
              { description: 'Netflix Streaming', amount: -15.49 },
              { description: 'Spotify Family', amount: -19.99 },
              { description: 'Apple One', amount: -19.95 }
            ].slice(0, layoutDensity === 'compact' ? 2 : 3)).map((s, idx) => (
              <div key={idx} className="flex justify-between items-center gap-2 text-[#A1A1AA] min-w-0">
                <span className="truncate">{cleanTransactionName(s.description)}</span>
                <span className="text-[#F4F4F5] font-medium tabular-nums shrink-0">${Math.abs(Number(s.amount)).toFixed(2)}/mo</span>
              </div>
            ))
          )}
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-1.5 py-1 text-xs overflow-hidden flex-1 min-h-0">
          {isSimpleFinConnected && detectedSubs.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] text-zinc-400 text-xs">
              No active subscription recurring charges found among your synchronized transactions.
            </div>
          ) : (
            (isSimpleFinConnected ? detectedSubs.slice(0, isH4 ? 6 : 4) : [
              { description: 'Netflix Standard', amount: -15.49 },
              { description: 'Spotify Family', amount: -19.99 },
              { description: 'Apple One Individual', amount: -19.95 },
              { description: 'iCloud+ Storage', amount: -9.99 },
              { description: 'Gym Membership', amount: -49.00 },
              { description: 'ChatGPT Plus', amount: -20.00 },
            ].slice(0, isH4 ? 6 : 4)).map((s, idx) => (
              <div key={idx} className="flex justify-between p-1.5 rounded bg-[#18181B] border border-[#27272A]">
                <span className="text-[#A1A1AA] truncate">{cleanTransactionName(s.description)}</span>
                <span className="text-[#F4F4F5] font-semibold">${Math.abs(Number(s.amount)).toFixed(2)}/mo</span>
              </div>
            ))
          )}
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 text-xs text-[#A1A1AA] flex items-center justify-between">
          <span>Annualized Subscriptions:</span>
          <span className="text-purple-400 font-semibold">${(displayTotal * 12).toFixed(2)}/yr</span>
        </div>
      )}
    </div>
  );
};

// 5. Daily Discretionary Safe-to-Spend
export const DiscretionaryAllowanceCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate());

  const cashAccounts = accounts.filter((a) => getAccountCategory(a, classifications) === 'cash');
  const totalCash = cashAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const sanitized = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
  const internalIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);
  const currentMonthTxs = sanitized.filter((t) => {
    const txId = t?.id || t?.transaction_id;
    if (t?._isInternalTransfer || (txId && internalIds.has(String(txId)))) return false;
    if (!t?.date) return false;
    const d = new Date(String(t.date).includes('T') ? t.date : `${t.date}T12:00:00`);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const currentMonthBurn = Math.max(0, computeNetSpendOutflow(currentMonthTxs, accounts, classifications));
  const trailingMonthlyBurn = calculateTrailingYearMonthlyBurn(
    transactions,
    accounts,
    classifications,
    isSimpleFinConnected
  ).avgMonthlyBurn;

  // Base monthly budget on trailing average burn (never dividing total savings/emergency cash across days left!)
  const monthlyBudget = trailingMonthlyBurn > 0 ? trailingMonthlyBurn : Math.max(2500, currentMonthBurn);
  const remainingMonthlyBudget = Math.max(0, monthlyBudget - currentMonthBurn);
  const freeCash = Math.min(totalCash, remainingMonthlyBudget);
  const dailySafe = freeCash / daysLeft;

  const displayDaily = isSimpleFinConnected ? (dailySafe > 0 ? dailySafe : 0) : 58.50;
  const displayPool = isSimpleFinConnected ? freeCash : 409.50;

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Compass className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Daily Safe-to-Spend</h2>
        </div>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-pos-ink)] border border-[var(--pf-border)] shrink-0">
          {daysLeft} Days Left
        </span>
      </div>

      {isH1 && (
        <div className="my-auto flex items-baseline justify-between gap-2 min-w-0">
          <CurrencyDisplay
            value={displayDaily}
            animate
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-[var(--pf-pos-ink)] shrink-0")}
          />
          <span className="text-xs text-[var(--pf-ink-muted)] truncate">per day ({daysLeft} days left)</span>
        </div>
      )}

      {isH2 && (
        <div className="my-auto">
          <div className="flex items-baseline gap-2 min-w-0">
            <CurrencyDisplay
              value={displayDaily}
              animate
              className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-[var(--pf-pos-ink)] shrink-0")}
            />
            <span className="text-xs text-[var(--pf-ink-muted)] truncate">per day remaining</span>
          </div>
          <p className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">{daysLeft} days left vs ${Math.round(monthlyBudget).toLocaleString()} mo. pace</p>
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto space-y-2 py-1 text-xs">
          <div className="p-2 rounded bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex justify-between items-center">
            <span className="text-[var(--pf-ink-sec)]">Monthly Burn Budget:</span>
            <span className="text-[var(--pf-ink)] font-bold tabular-nums">${monthlyBudget.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex justify-between items-center">
            <span className="text-[var(--pf-ink-sec)]">Month-to-Date Spend:</span>
            <span className="text-[var(--pf-neg-ink)] font-semibold tabular-nums">-${currentMonthBurn.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="p-2 rounded bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex justify-between items-center">
            <span className="text-[var(--pf-ink-sec)]">Daily Safe Spend:</span>
            <span className="text-[var(--pf-pos-ink)] font-semibold tabular-nums">${displayDaily.toFixed(2)}/day</span>
          </div>
        </div>
      )}

      {!isH1 && (
        <div className="pt-2 border-t border-[var(--pf-border)] text-xs text-[var(--pf-ink-muted)] flex items-center justify-between">
          <span>Remaining Budget Pool:</span>
          <span className="text-[var(--pf-ink)] font-semibold tabular-nums">${displayPool.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
      )}
    </div>
  );
};

// 6. Top Merchants Spend Breakdown
export const MerchantLeaderboardCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const sanitized = deduplicateAndSanitizeTransactions(transactions, accounts, classifications);
  const internalIds = identifyInternalTransfersAndDuplicates(sanitized, accounts, classifications);
  const expenseTxs = sanitized.filter((t) => {
    const txId = t?.id || t?.transaction_id;
    if (t?._isInternalTransfer || (txId && internalIds.has(String(txId)))) return false;
    return Number(t.amount) < 0 && isEligibleSpendTransaction(t, accounts, classifications, {}, sanitized);
  });
  const merchantMap: Record<string, { name: string; amount: number; count: number }> = {};

  expenseTxs.forEach((t) => {
    const rawName = cleanTransactionName(t.description || 'Unknown');
    const key = rawName.toLowerCase();
    if (!merchantMap[key]) {
      merchantMap[key] = { name: rawName, amount: 0, count: 0 };
    }
    merchantMap[key].amount += Math.abs(Number(t.amount) || 0);
    merchantMap[key].count += 1;
  });

  const sortedMerchants = Object.values(merchantMap).sort((a, b) => b.amount - a.amount);
  const topMerchants = sortedMerchants.length > 0
    ? sortedMerchants.slice(0, 7)
    : (isSimpleFinConnected ? [] : [
        { name: 'Amazon', amount: 412, count: 6 },
        { name: 'Whole Foods', amount: 328, count: 4 },
        { name: 'Trader Joes', amount: 245, count: 3 },
        { name: 'Uber & Lyft', amount: 164, count: 5 },
        { name: 'Apple', amount: 109, count: 2 },
        { name: 'Target', amount: 89, count: 2 },
        { name: 'Starbucks', amount: 64, count: 9 },
      ]);

  const topTotal = topMerchants.reduce((sum, m) => sum + m.amount, 0);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <ShoppingBag className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>Top Merchants</h2>
            {!isH1 && (
              <span className="text-[10px] text-[var(--pf-ink-muted)] truncate block">
                {topMerchants.length} {topMerchants.length === 1 ? 'Merchant' : 'Merchants'} tracked
              </span>
            )}
          </div>
        </div>
        <span className="text-[10px] font-semibold px-1.5 @card-std:px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ochre-ink)] border border-[var(--pf-border)] shrink-0 whitespace-nowrap tabular-nums">
          Top: ${topTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
        </span>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between gap-1.5 text-[11px] @card-std:text-xs my-auto min-w-0">
          {topMerchants[0] ? (
            <>
              <div className="flex items-center gap-1 min-w-0 flex-1 text-[var(--pf-ink-muted)] overflow-hidden">
                <span className="truncate min-w-0">#1 {topMerchants[0].name}</span>
                <strong className="text-[var(--pf-ink)] shrink-0 tabular-nums">${topMerchants[0].amount.toFixed(0)}</strong>
              </div>
              <span className="text-[var(--pf-ochre-ink)] font-semibold shrink-0 whitespace-nowrap">{topMerchants[0].count}x</span>
            </>
          ) : (
            <span className="text-[var(--pf-ink-muted)] italic truncate">No merchant transactions</span>
          )}
        </div>
      )}

      {isH2 && (
        <div className="space-y-1.5 my-auto text-xs overflow-hidden min-w-0">
          {topMerchants.length === 0 ? (
            <div className="text-[var(--pf-ink-muted)] italic py-1">No merchant transactions recorded.</div>
          ) : (
            topMerchants.slice(0, 3).map((m, idx) => (
              <div key={idx} className="flex justify-between items-center gap-2 text-[var(--pf-ink-sec)] min-w-0">
                <span className="truncate min-w-0">{idx + 1}. {m.name}</span>
                <span className="text-[var(--pf-ink)] font-semibold shrink-0 tabular-nums whitespace-nowrap">${m.amount.toFixed(2)} ({m.count}x)</span>
              </div>
            ))
          )}
        </div>
      )}

      {(isH3 || isH4) && (
        <div className="my-auto flex flex-col justify-center flex-1 py-1 overflow-hidden min-h-0 min-w-0">
          {topMerchants.length === 0 ? (
            <div className="p-3 rounded-xl bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] text-xs">
              No merchant transactions recorded yet in synchronized accounts.
            </div>
          ) : (
            <div className="space-y-1.5 overflow-hidden flex-1 min-h-0 flex flex-col justify-center">
              {topMerchants.slice(0, isH4 ? 7 : 4).map((m, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-xs min-w-0">
                  <span className="text-[var(--pf-ink)] font-medium truncate min-w-0">{idx + 1}. {m.name}</span>
                  <span className="text-[var(--pf-ochre-ink)] font-semibold shrink-0 tabular-nums whitespace-nowrap">${m.amount.toFixed(2)} ({m.count}x)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-muted)] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">Active Merchants:</span>
          <span className="text-[var(--pf-ochre-ink)] font-semibold shrink-0">{topMerchants.length} recorded</span>
        </div>
      )}
    </div>
  );
};

// 7. Tax Deductions & Withholding Tracker
export const TaxWithholdingTrackerCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isH4 = cardHeight === 4;

  const salaryTxs = transactions.filter((t) => {
    const d = (t.description || '').toLowerCase();
    const c = (t.category || '').toLowerCase();
    return (
      isTrueIncomeTransaction(t, accounts, classifications, transactions) &&
      (c.includes('income') || d.includes('payroll') || d.includes('salary') || d.includes('direct dep') || d.includes('employer'))
    );
  });

  const salaryMonths = Math.max(1, new Set(salaryTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const netPay = salaryTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0) / salaryMonths;
  const displayNet = salaryTxs.length > 0 ? netPay : (isSimpleFinConnected ? 0 : 5800);
  const grossEst = displayNet > 0 ? displayNet / 0.773 : 0;
  const withheldEst = Math.max(0, grossEst - displayNet);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Briefcase className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>Tax Withholding Estimate</h2>
            {!isH1 && (
              <span className="text-[10px] text-[var(--pf-ink-muted)] font-medium truncate block">Modeled ~22.7% Effective Rate</span>
            )}
          </div>
        </div>
      </div>

      {/* Band 2: Canonical Top-Left Hero Amount */}
      <div className={clsx(getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between gap-2 shrink-0 min-w-0")}>
        <div className="inline-flex items-baseline min-w-0">
          <CurrencyDisplay
            value={withheldEst}
            showCents={false}
            animate
            className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold leading-none text-[var(--pf-ink)]")}
          />
          <span className="text-[11px] text-[var(--pf-ink-muted)] ml-1 shrink-0">/mo</span>
        </div>
        <span className="text-[10px] text-[var(--pf-ink-muted)] shrink-0">est. withheld</span>
      </div>

      {isH1 && (
        <div className="flex items-center justify-between gap-2 text-[11px] @card-std:text-xs mt-auto min-w-0">
          <span className="text-[var(--pf-ink-muted)] truncate">Net: <strong className="text-[var(--pf-pos-ink)]">${displayNet.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></span>
          <span className="text-[var(--pf-ochre-ink)] font-semibold shrink-0">~22.7% Est.</span>
        </div>
      )}

      {isH2 && (
        <div className="space-y-1.5 my-auto text-xs min-w-0">
          <div className="flex justify-between items-center gap-2 text-[var(--pf-ink-sec)] min-w-0">
            <span className="truncate">Est. Federal Income Tax</span>
            <span className="text-[var(--pf-ink)] font-medium shrink-0 tabular-nums">${(withheldEst * 0.56).toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center gap-2 text-[var(--pf-ink-sec)] min-w-0">
            <span className="truncate">Est. State &amp; Local Tax</span>
            <span className="text-[var(--pf-ink)] font-medium shrink-0 tabular-nums">${(withheldEst * 0.22).toFixed(2)}</span>
          </div>
          <div className="flex justify-between items-center gap-2 text-[var(--pf-ink-sec)] min-w-0">
            <span className="truncate">Est. FICA (SS/Medicare)</span>
            <span className="text-[var(--pf-ink)] font-medium shrink-0 tabular-nums">${(withheldEst * 0.22).toFixed(2)}</span>
          </div>
        </div>
      )}

      {(isH3 || isH4) && (() => {
        const takeHomePct = displayNet > 0 ? 77.3 : 0;
        return (
          <div className="my-auto space-y-2 py-1 text-xs min-w-0">
            <div className="space-y-1">
              <div className="flex justify-between gap-2 text-xs min-w-0">
                <span className="text-[var(--pf-ink-sec)] truncate">Net Deposited (${displayNet.toLocaleString(undefined, { maximumFractionDigits: 0 })})</span>
                <span className="text-[var(--pf-pos-ink)] font-semibold shrink-0 tabular-nums">{takeHomePct}% Take-Home</span>
              </div>
              <CardProgressBar
                pct={takeHomePct}
                color="var(--pf-pos)"
                size="standard"
                ariaLabel="Net paycheck take-home share"
              />
            </div>
          </div>
        );
      })()}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-muted)] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">Gross Est. Monthly:</span>
          <span className="text-[var(--pf-ink)] font-semibold shrink-0 tabular-nums">${grossEst.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
      )}
    </div>
  );
};

// 8. Income Streams Diversification Index
export const IncomeDiversificationCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
  rentalProperties,
  isSimpleFinConnected = false,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const isPassiveIncome = (t: any): boolean => {
    const d = String(t?.description || t?.name || '').toLowerCase();
    const c = String(t?.category || '').toLowerCase();
    return (
      d.includes('dividend') ||
      d.includes('interest') ||
      d.includes('yield') ||
      c === 'dividend' ||
      c === 'dividends' ||
      c === 'interest'
    );
  };

  const isBankRentalIncome = (t: any): boolean => {
    const d = String(t?.description || t?.name || '').toLowerCase();
    const c = String(t?.category || '').toLowerCase();
    return d.includes('rental income') || d.includes('tenant rent') || c === 'rental income';
  };

  const inflows = transactions.filter((t) =>
    isTrueIncomeTransaction(t, accounts, classifications, transactions)
  );

  let bankSalaryTotal = 0;
  let bankRentalTotal = 0;
  let passiveTotal = 0;

  for (const t of inflows) {
    const amt = Number(t.amount) || 0;
    if (amt <= 0) continue;
    if (isPassiveIncome(t)) {
      passiveTotal += amt;
    } else if (isBankRentalIncome(t)) {
      bankRentalTotal += amt;
    } else {
      bankSalaryTotal += amt;
    }
  }

  const distinctInflowMonths = Math.max(
    1,
    new Set(inflows.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size
  );

  const rentalPropsList = (
    rentalProperties !== undefined ? rentalProperties : loadRentalProperties()
  ).filter((prop: any) => prop && prop.address !== DEFAULT_DEMO_RENTAL_ADDRESS);

  const configuredRentalMonthlyIncome = rentalPropsList.reduce(
    (sum: number, prop: any) => sum + calculateRentalMetrics(prop).grossMonthlyRent,
    0
  );

  // Deduplicate bank rental deposits against Rental Properties module over the same month window
  const configuredRentalWindowTotal = configuredRentalMonthlyIncome * distinctInflowMonths;
  const effectiveRentalTotal = Math.max(configuredRentalWindowTotal, bankRentalTotal);
  const usesConfiguredRental = configuredRentalWindowTotal > bankRentalTotal;

  const activeSalary = Math.max(0, bankSalaryTotal);
  const rawTotalInflow = activeSalary + effectiveRentalTotal + passiveTotal;
  const useDemoFallback = !isSimpleFinConnected && rawTotalInflow <= 0;

  const displaySalary = useDemoFallback ? 5800 : activeSalary;
  const displayRental = useDemoFallback ? 0 : effectiveRentalTotal;
  const displayPassive = useDemoFallback ? 400 : passiveTotal;
  const totalInflow = displaySalary + displayRental + displayPassive;
  const annualizedInflow = useDemoFallback ? totalInflow * 12 : (totalInflow / distinctInflowMonths) * 12;

  const [salaryPct, rentalPct, passivePct] =
    totalInflow > 0 ? roundPercentagesTo100([displaySalary, displayRental, displayPassive]) : [0, 0, 0];

  const incomeItems: CategoryBreakdownItem[] = [
    {
      id: 'salary',
      label: 'Salary',
      value: displaySalary,
      color: '#64B88E',
      formattedValue: `$${Math.round(displaySalary).toLocaleString()}`,
    },
    {
      id: 'rental',
      label: 'Rental',
      value: displayRental,
      color: 'var(--pf-ochre)',
      formattedValue: `$${Math.round(displayRental).toLocaleString()}`,
    },
    {
      id: 'passive',
      label: 'Passive',
      value: displayPassive,
      color: '#5C9CE6',
      formattedValue: `$${Math.round(displayPassive).toLocaleString()}`,
    },
  ].filter((c) => c.value > 0);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <Award className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>Income Diversification</h2>
        </div>
        <span className="text-[10px] font-semibold px-1.5 @card-std:px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-pos-ink)] border border-[var(--pf-border)] shrink-0 whitespace-nowrap">
          {isSimpleFinConnected ? (
            <>
              {inflows.length} Inflows
              {usesConfiguredRental && <span className="hidden @card-std:inline"> + Rent</span>}
            </>
          ) : (
            `${incomeItems.length || 2} Streams`
          )}
        </span>
      </div>

      {isH1 && (
        <div className="space-y-1 my-auto min-w-0">
          <CardSegmentedBar
            size="micro"
            items={[
              { id: 'salary', pct: salaryPct, color: '#64B88E' },
              { id: 'rental', pct: rentalPct, color: 'var(--pf-ochre)' },
              { id: 'passive', pct: passivePct, color: '#5C9CE6' },
            ]}
            ariaLabel="Income diversification"
          />
          <div className="flex justify-between gap-2 text-[10px] text-[var(--pf-ink-muted)] min-w-0">
            <span className="text-[var(--pf-pos-ink)] truncate">Salary ({salaryPct}%)</span>
            {rentalPct > 0 && (
              <span className="text-[var(--pf-ochre)] shrink-0">Rental ({rentalPct}%)</span>
            )}
            <span className="text-[var(--pf-accent-ink)] shrink-0">Passive ({passivePct}%)</span>
          </div>
        </div>
      )}

      {!isH1 && (
        incomeItems.length === 0 ? (
          <div className="my-auto text-center text-xs text-[var(--pf-ink-muted)] py-2">
            No income streams recorded yet
          </div>
        ) : (
          <CardCategoryBreakdown
            items={incomeItems}
            height={cardHeight}
            width={cardWidth}
            density={layoutDensity}
            centerLabel="Income Mix"
            centerSublabel={`${incomeItems.length} ${incomeItems.length === 1 ? 'Stream' : 'Streams'}`}
            className={cardHeight >= 3 && incomeItems.length > 1 ? "mt-1" : "my-auto"}
          />
        )
      )}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[var(--pf-border)] text-[11px] text-[var(--pf-ink-muted)] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">Annualized Inflow:</span>
          <span className="text-[var(--pf-pos-ink)] font-semibold shrink-0 tabular-nums">${annualizedInflow.toLocaleString(undefined, { maximumFractionDigits: 0 })}/yr</span>
        </div>
      )}
    </div>
  );
};

// 9. 50/30/20 Paycheck Flow Allocator
const PAYCHECK_NEEDS_CATEGORIES = new Set([
  'Rent', 'Rental Property Expenses', 'Mortgage', 'Housing', 'Utilities', 'Groceries',
  'Transportation', 'Car', 'Healthcare', 'Health / Beauty', 'Health/Beauty', 'Insurance',
  'Taxes', 'Debt', 'Loans',
]);

export const PaycheckSplitterCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  classifications = {},
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const incomeTxs = transactions.filter((t) => isTrueIncomeTransaction(t, accounts, classifications, transactions));
  const incomeMonths = Math.max(1, new Set(incomeTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalInflow = incomeTxs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0) / incomeMonths;

  const spendTxs = transactions.filter((t) => Number(t.amount) < 0 && isEligibleSpendTransaction(t, accounts, classifications));
  const spendMonths = Math.max(1, new Set(spendTxs.map((t) => String(t.date || '').slice(0, 7)).filter(Boolean)).size);
  const totalSpend = Math.max(0, computeNetSpendOutflow(transactions, accounts, classifications)) / spendMonths;
  const income = incomeTxs.length > 0 ? totalInflow : 0;

  let grossNeeds = 0;
  let grossWants = 0;
  if (spendTxs.length > 0) {
    for (const tx of spendTxs) {
      const cat = resolveTransactionCategory(tx);
      const amt = Math.abs(Number(tx.amount) || 0) / spendMonths;
      if (PAYCHECK_NEEDS_CATEGORIES.has(cat)) {
        grossNeeds += amt;
      } else {
        grossWants += amt;
      }
    }
  }
  const grossSpendSum = grossNeeds + grossWants;
  const refundScale = grossSpendSum > 0 ? totalSpend / grossSpendSum : 1;
  const needsAmt = grossNeeds * refundScale;
  const wantsAmt = grossWants * refundScale;

  const saveAmt = Math.max(0, income - totalSpend);
  const denom = Math.max(income, totalSpend);

  const [needsPct, wantsPct, savePct] =
    denom > 0 ? roundPercentagesTo100([needsAmt, wantsAmt, saveAmt]) : [0, 0, 0];

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <GitFork className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>50/30/20 Paycheck Flow</h2>
            {!isH1 && (
              <span className="text-[10px] text-[var(--pf-ink-muted)] font-medium truncate block">Actual: {needsPct}/{wantsPct}/{savePct}</span>
            )}
          </div>
        </div>
        <span
          className={clsx(
            "text-[10px] font-semibold px-1.5 @card-std:px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap",
            savePct >= 20
              ? "bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] border-[var(--pf-pos)]/25"
              : savePct >= 10
                ? "bg-[var(--pf-surface-alt)] text-[var(--pf-accent-ink)] border-[var(--pf-border)]"
                : savePct > 0
                  ? "bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] border-[var(--pf-ochre)]/25"
                  : "bg-[var(--pf-neg-bg)] text-[var(--pf-neg-ink)] border-[var(--pf-neg)]/25"
          )}
        >
          {savePct >= 20 ? 'Grade: A+' : savePct >= 10 ? 'Balanced' : savePct > 0 ? 'Tight' : 'Overspent'}
        </span>
      </div>

      {isH1 && (
        <div className="space-y-1 my-auto min-w-0">
          <CardSegmentedBar
            size="micro"
            items={[
              { id: 'needs', pct: needsPct, color: '#5C9CE6' },
              { id: 'wants', pct: wantsPct, color: '#9B82C9' },
              { id: 'save', pct: savePct, color: '#64B88E' },
            ]}
            ariaLabel="Paycheck split"
          />
          <div className="flex justify-between gap-1 text-[10px] text-[var(--pf-ink-muted)] min-w-0 tabular-nums">
            <span className="text-[var(--pf-accent-ink)] truncate">Needs {needsPct}%</span>
            <span className="text-[var(--pf-ink-sec)] truncate">Wants {wantsPct}%</span>
            <span className="text-[var(--pf-pos-ink)] truncate">Save {savePct}%</span>
          </div>
        </div>
      )}

      {!isH1 && (() => {
        const paycheckItems: CategoryBreakdownItem[] = [
          { id: 'needs', label: 'Needs', value: needsAmt, color: '#5C9CE6', formattedValue: `$${Math.round(needsAmt).toLocaleString()}` },
          { id: 'wants', label: 'Wants', value: wantsAmt, color: '#9B82C9', formattedValue: `$${Math.round(wantsAmt).toLocaleString()}` },
          { id: 'save', label: 'Save', value: saveAmt, color: '#64B88E', formattedValue: `$${Math.round(saveAmt).toLocaleString()}` },
        ].filter((c) => c.value > 0);

        if (paycheckItems.length === 0) {
          return (
            <CardMetricStrip
              className="my-auto"
              columns={3}
              compact
              items={[
                { label: 'Needs', value: '$0', valueClassName: 'text-blue-400', subLabel: '0%' },
                { label: 'Wants', value: '$0', valueClassName: 'text-purple-400', subLabel: '0%' },
                { label: 'Save', value: '$0', valueClassName: 'text-emerald-400', subLabel: '0%' },
              ]}
            />
          );
        }

        return (
          <CardCategoryBreakdown
            items={paycheckItems}
            height={cardHeight}
            width={cardWidth}
            density={layoutDensity}
            centerLabel="Paycheck"
            centerSublabel="Monthly Split"
            className={cardHeight >= 3 && paycheckItems.length > 1 ? "mt-1" : "my-auto"}
          />
        );
      })()}

      {!isH1 && (
        <div className="pt-1.5 border-t border-[#27272A]/80 text-[11px] text-[#A1A1AA] flex items-center justify-between gap-2 shrink-0 min-w-0">
          <span className="truncate">Income Analyzed:</span>
          <span className="text-emerald-400 font-medium shrink-0 tabular-nums">${income.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
      )}
    </div>
  );
};
