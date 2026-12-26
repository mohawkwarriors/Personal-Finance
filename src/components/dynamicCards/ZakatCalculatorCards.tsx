import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calculator,
  Scale,
  Coins,
  ShieldCheck,
  HeartHandshake,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Calendar,
  PieChart as PieIcon,
  Check,
  Copy,
  SlidersHorizontal,
  Lock,
  Plus,
  Gem,
  AlertCircle,
  History,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Sector,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import clsx from 'clsx';
import {
  CardHeight,
  CardSize,
  getCardHeaderTitleClass,
  getCardPadding,
  getKpiAmountOffsetClass,
  getKpiHeroSizeClass,
  normalizeDensity,
} from '../../layoutConfig';
import {
  CardFooter,
  CardIconBadge,
  CardMetricStrip,
  CardProgressBar,
  CardSegmentedBar,
  SegmentedPillControl,
  UnifiedChartTooltip,
  usePieSliceInteraction,
} from '../cards/CardPrimitives';
import {
  UNIFIED_BAR_RADIUS_TUPLE,
  UNIFIED_CHART_GRID_PROPS,
  getCardRowBudget,
  getPieSliceCornerRadiusPx,
} from '../../cardDesignRules';
import { makeCurrencyAxisFormatter } from '../../lib/chartPlottingUtils';
import { ChartColorPicker, useChartColor } from '../../lib/chartColorUtils';
import { CurrencyDisplay } from '../CurrencyDisplay';
import {
  getActiveOwnerProfiles,
  isAccountHidden,
  type AccountClassificationMap,
  type AccountOwnershipMap,
  type AccountVisibilityMap,
  type OwnerProfiles,
} from '../../lib/accountClassification';
import {
  ZAKAT_UPDATED_EVENT,
  ZAKAT_EXTRA_FLOAT_OPTIONS,
  DEFAULT_ZAKAT_SETTINGS,
  createId,
  getActiveYearRecord,
  getTodayIsoDate,
  loadZakatSettings,
  saveZakatSettings,
  syncZakatSettingsFromServer,
  type ZakatExtraFloat,
  type ZakatStore,
  type ZakatYearRecord,
} from '../../lib/zakatStorage';
import {
  TROY_OUNCE_GRAMS,
  computeZakatCalculation,
  computeZakatHistorySummary,
  createLockedSnapshot,
  type ZakatCalculationResult,
} from '../../lib/zakatEngine';
import { useZakatSpotPrices } from '../../hooks/useZakatSpotPrices';
import { ZakatWorksheetModal, type ZakatWorksheetTab } from '../ZakatWorksheetModal';

export { DEFAULT_ZAKAT_SETTINGS, loadZakatSettings, saveZakatSettings, syncZakatSettingsFromServer };

interface CardProps {
  cardHeight: CardHeight;
  cardWidth: CardSize;
  layoutDensity?: string;
  THEME: {
    bg: string;
    card: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    alert: string;
  };
  setActiveTab?: (tab: any) => void;
  customTitle?: string;
  cashTotal?: number;
  investmentsTotal?: number;
  retirementTotal?: number;
  liabilitiesTotal?: number;
  netWorthTotal?: number;
  accountsList?: any[];
  allAccounts?: any[];
  visibility?: AccountVisibilityMap;
  transactions?: any[];
  classifications?: AccountClassificationMap;
  ownership?: AccountOwnershipMap;
  ownerProfiles?: OwnerProfiles;
  isMobile?: boolean;
  isSimpleFinConnected?: boolean;
  isEditMode?: boolean;
}

async function copyTextReliable(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for non-HTTPS LAN / Tailscale IP origins
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function fmtUsd(v: number, decimals = 0): string {
  const safe = Number.isFinite(v) ? v : 0;
  const threshold = 0.5 / Math.pow(10, decimals);
  const clean = Math.abs(safe) < threshold ? 0 : safe;
  const abs = Math.abs(clean);
  const str = abs.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return clean < 0 ? `-$${str}` : `$${str}`;
}

function fmtUsdSmart(v: number): string {
  const safe = Number.isFinite(v) ? v : 0;
  const clean = Math.abs(safe) < 0.005 ? 0 : safe;
  const hasCents = Math.abs(clean - Math.round(clean)) >= 0.005;
  return fmtUsd(clean, hasCents ? 2 : 0);
}

function fmtSignedDeduction(v: number, decimals = 0): string {
  const safe = Number.isFinite(v) ? v : 0;
  const threshold = 0.5 / Math.pow(10, decimals);
  if (Math.abs(safe) < threshold) return fmtUsd(0, decimals);
  return safe > 0 ? `-${fmtUsd(safe, decimals)}` : `+${fmtUsd(Math.abs(safe), decimals)}`;
}

function fmtCompact(v: number): string {
  const safe = Number.isFinite(v) ? v : 0;
  const clean = Math.abs(safe) < 0.5 ? 0 : safe;
  const abs = Math.abs(clean);
  const sign = clean < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`;
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

function sortYearKeysChronoDesc(yearsMap: Record<string, ZakatYearRecord>): string[] {
  return Object.keys(yearsMap).sort((a, b) => {
    const da = yearsMap[a]?.zakatDate || '';
    const db = yearsMap[b]?.zakatDate || '';
    return db.localeCompare(da) || b.localeCompare(a);
  });
}

function useZakatStore(): [ZakatStore, (next: ZakatStore) => void] {
  const [store, setStoreState] = useState<ZakatStore>(loadZakatSettings);

  useEffect(() => {
    const handleUpdate = () => setStoreState(loadZakatSettings());
    window.addEventListener(ZAKAT_UPDATED_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(ZAKAT_UPDATED_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const persistStore = (next: ZakatStore) => {
    setStoreState(next);
    saveZakatSettings(next);
  };

  return [store, persistStore];
}

/**
 * Shared computation hook used by EVERY Zakat card & Overview Zakat tile so every
 * figure across the dashboard is 100% deterministic and identical.
 */
function useZakatLiveModel(props: {
  accountsList?: any[];
  allAccounts?: any[];
  visibility?: AccountVisibilityMap;
  transactions?: any[];
  classifications?: AccountClassificationMap;
  ownership?: AccountOwnershipMap;
  ownerProfiles?: OwnerProfiles;
  cashTotal?: number;
  investmentsTotal?: number;
  retirementTotal?: number;
  liabilitiesTotal?: number;
}) {
  const [store, persistStore] = useZakatStore();
  const [eventOwnerProfiles, setEventOwnerProfiles] = useState<OwnerProfiles>(() => getActiveOwnerProfiles());

  useEffect(() => {
    const onProfilesUpdated = (e: Event) => {
      const detail = (e as CustomEvent<OwnerProfiles>).detail;
      setEventOwnerProfiles(detail || getActiveOwnerProfiles());
    };
    window.addEventListener('pf:owner-profiles-updated', onProfilesUpdated);
    return () => window.removeEventListener('pf:owner-profiles-updated', onProfilesUpdated);
  }, []);

  const resolvedOwnerProfiles = props.ownerProfiles ?? eventOwnerProfiles;
  const activeYear = useMemo(() => getActiveYearRecord(store), [store]);

  const cryptoSymbols = useMemo(
    () =>
      activeYear.cryptoItems
        .filter((c) => c.useLivePrice && c.symbol)
        .map((c) => c.symbol),
    [activeYear.cryptoItems]
  );

  const spotPrices = useZakatSpotPrices(cryptoSymbols);

  const hiddenAccountsCount = useMemo(() => {
    if (Array.isArray(props.allAccounts) && props.allAccounts.length > 0) {
      return props.allAccounts.filter((a) => Boolean(a?.isHidden || isAccountHidden(a, props.visibility))).length;
    }
    if (props.visibility) {
      return Object.values(props.visibility).filter(Boolean).length;
    }
    return 0;
  }, [props.allAccounts, props.visibility]);

  // If accountsList wasn't supplied (fallback/demo context), synthesize minimal aggregate rows from scalar totals
  const effectiveAccounts = useMemo(() => {
    if (Array.isArray(props.accountsList) && props.accountsList.length > 0) {
      if (props.visibility) {
        return props.accountsList.filter((a) => !a?.isHidden && !isAccountHidden(a, props.visibility));
      }
      return props.accountsList;
    }
    const synthetic: any[] = [];
    if ((props.cashTotal || 0) > 0) {
      synthetic.push({ id: '__agg_cash', name: 'Cash & Bank Balances', type: 'checking', balance: props.cashTotal });
    }
    if ((props.investmentsTotal || 0) > 0) {
      synthetic.push({ id: '__agg_inv', name: 'Investments', type: 'investment', balance: props.investmentsTotal });
    }
    if ((props.retirementTotal || 0) > 0) {
      synthetic.push({ id: '__agg_ret', name: 'Retirement', type: '401k', balance: props.retirementTotal });
    }
    if ((props.liabilitiesTotal || 0) > 0) {
      synthetic.push({ id: '__agg_cc', name: 'Credit Cards', type: 'credit card', balance: props.liabilitiesTotal });
    }
    return synthetic;
  }, [
    props.accountsList,
    props.visibility,
    props.cashTotal,
    props.investmentsTotal,
    props.retirementTotal,
    props.liabilitiesTotal,
  ]);

  const calc: ZakatCalculationResult = useMemo(
    () =>
      computeZakatCalculation({
        store,
        yearRecord: activeYear,
        accounts: effectiveAccounts,
        transactions: props.transactions || [],
        classifications: props.classifications || {},
        ownership: props.ownership || {},
        ownerProfiles: resolvedOwnerProfiles,
        spotPrices,
      }),
    [
      store,
      activeYear,
      effectiveAccounts,
      props.transactions,
      props.classifications,
      props.ownership,
      resolvedOwnerProfiles,
      spotPrices,
    ]
  );

  const updateActiveYear = (updater: (yr: ZakatYearRecord) => ZakatYearRecord) => {
    const nextYear = updater(activeYear);
    persistStore({
      ...store,
      years: {
        ...store.years,
        [nextYear.yearId]: nextYear,
      },
    });
  };

  return { store, persistStore, activeYear, updateActiveYear, spotPrices, calc, hiddenAccountsCount };
}

// ========================================================
// 1. Zakat Obligation Stat Card (zakat_stat_obligation)
// ========================================================
export const ZakatStatObligationCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const { activeYear, calc } = useZakatLiveModel(props);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);
  const floatApplied = calc.roundedZakatBase > 0 ? calc.extraFloat : 0;

  return (
    <div key="zakat_stat_obligation" className={clsx('w-full h-full flex flex-col select-text min-w-0 overflow-hidden', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Scale className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            {customTitle ? (
              customTitle
            ) : (
              <>
                <span className="sm:hidden">Zakat Target</span>
                <span className="hidden sm:inline">Zakat Target ({activeYear.label})</span>
              </>
            )}
          </h2>
        </div>
        <span
          className={clsx(
            'hidden @card-std:inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 items-center gap-1',
            calc.isNisabMet
              ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
              : 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]'
          )}
        >
          {calc.isNisabMet && <CheckCircle2 className="w-2.5 h-2.5" />}
          {calc.isNisabMet ? 'Nisab Met (2.5%)' : 'Below Nisab'}
        </span>
      </div>

      <div className={clsx(amountOffset, 'flex items-baseline shrink-0 min-w-0')}>
        <CurrencyDisplay
          value={calc.totalTargetToDistribute}
          animate
          className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-pos-ink)]')}
          centsClassName="opacity-85"
        />
      </div>

      <div
        className={clsx(
          'text-[10.5px] sm:text-[11px] leading-tight min-w-0 text-[var(--pf-ink-muted)] tabular-nums shrink-0',
          isH1 ? 'mt-auto pt-0.5' : 'mt-1'
        )}
      >
        <span className="block truncate">
          {calc.roundedZakatBase > 0
            ? `Exact ${fmtUsd(calc.zakatOwed, 2)} · +$${floatApplied} float`
            : `Exact ${fmtUsd(calc.zakatOwed, 2)} · Below Nisab`}
        </span>
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[var(--pf-border)] space-y-1.5 text-xs tabular-nums">
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>Rounded Base (CEILING $50)</span>
            <span className="font-medium text-[var(--pf-ink)]">{fmtUsd(calc.roundedZakatBase)}</span>
          </div>
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>Extra Float Buffer</span>
            <span className={clsx('font-medium', floatApplied > 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink-muted)]')}>
              {calc.roundedZakatBase > 0 ? `+$${floatApplied}` : '$0 (below Nisab)'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 2. Net Zakatable Wealth Stat Card (zakat_stat_net_zakatable)
// ========================================================
export const ZakatStatNetZakatableCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const { calc } = useZakatLiveModel(props);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  const subtitleParts = [
    `Sav ${fmtCompact(calc.savingsNet)}`,
    `Stk ${fmtCompact(calc.stocksNet)}`,
    ...(calc.retirementNet > 0 ? [`Ret ${fmtCompact(calc.retirementNet)}`] : []),
    `Au/Ag ${fmtCompact(calc.goldSilverTotal)}`,
  ];

  return (
    <div key="zakat_stat_net_zakatable" className={clsx('w-full h-full flex flex-col select-text min-w-0 overflow-hidden', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Coins className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            {customTitle ? (
              customTitle
            ) : (
              <>
                <span className="sm:hidden">Zakatable</span>
                <span className="hidden sm:inline">Net Zakatable Wealth</span>
              </>
            )}
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {calc.hasMissingFxRates && (
            <span
              className="hidden @card-std:inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] shrink-0"
              title={`Missing live FX rate for: ${calc.missingFxCurrencies.join(', ')}`}
            >
              <AlertCircle className="w-2.5 h-2.5" />
              FX: {calc.missingFxCurrencies.join(',')}
            </span>
          )}
          {calc.isLocked && (
            <span className="hidden @card-std:inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] shrink-0">
              <Lock className="w-2.5 h-2.5" /> Locked
            </span>
          )}
        </div>
      </div>

      <div className={clsx(amountOffset, 'flex items-baseline shrink-0 min-w-0')}>
        <CurrencyDisplay
          value={calc.netZakatableWealth}
          animate
          className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
        />
      </div>

      <div
        className={clsx(
          'text-[10.5px] sm:text-[11px] leading-tight min-w-0 text-[var(--pf-ink-muted)] tabular-nums shrink-0',
          isH1 ? 'mt-auto pt-0.5' : 'mt-1'
        )}
      >
        <span className="block truncate">{subtitleParts.join(' · ')}</span>
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[var(--pf-border)] space-y-1.5 text-xs tabular-nums">
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>Tax &amp; Penalty Deductions</span>
            <span className="font-medium text-[var(--pf-ochre-ink)]">
              {fmtSignedDeduction(calc.totalTaxAndFeeDeductions)}
            </span>
          </div>
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>{calc.totalDebtDeductions < 0 ? 'Net Receivable Offset' : 'Immediate Debt Offset'}</span>
            <span
              className={clsx(
                'font-medium',
                calc.totalDebtDeductions < 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-neg-ink)]'
              )}
            >
              {fmtSignedDeduction(calc.totalDebtDeductions)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 3. Live Nisab Benchmark Stat Card (zakat_stat_nisab)
// ========================================================
export const ZakatStatNisabCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const { store, activeYear, calc } = useZakatLiveModel(props);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);
  const effectiveNisabStandard =
    calc.isLocked && activeYear.lockedSnapshot?.nisabStandard
      ? activeYear.lockedSnapshot.nisabStandard
      : store.nisabStandard;
  const isHistoricalUnpriced =
    calc.isLocked &&
    calc.nisabThreshold === 0 &&
    calc.effectiveGoldPerGram === 0 &&
    calc.effectiveSilverPerGram === 0;
  const stdLabel = isHistoricalUnpriced
    ? 'Historical'
    : effectiveNisabStandard === 'gold'
      ? `${calc.goldNisabGrams}g Gold`
      : `${calc.silverNisabGrams}g Silver`;

  return (
    <div key="zakat_stat_nisab" className={clsx('w-full h-full flex flex-col select-text min-w-0 overflow-hidden', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <ShieldCheck className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            {customTitle ? (
              customTitle
            ) : (
              <>
                <span className="sm:hidden">Nisab</span>
                <span className="hidden sm:inline">{calc.isLocked ? 'Snapshot Nisab' : 'Live Nisab Threshold'}</span>
              </>
            )}
          </h2>
        </div>
        <span className="hidden @card-std:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] shrink-0">
          {stdLabel}
        </span>
      </div>

      <div className={clsx(amountOffset, 'flex items-baseline shrink-0 min-w-0')}>
        {isHistoricalUnpriced ? (
          <span className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink-muted)]')}>—</span>
        ) : (
          <CurrencyDisplay
            value={calc.nisabThreshold}
            animate
            className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
          />
        )}
      </div>

      <div
        className={clsx(
          'text-[10.5px] sm:text-[11px] leading-tight truncate font-medium tabular-nums shrink-0',
          calc.isNisabMet && !isHistoricalUnpriced ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink-muted)]',
          isH1 ? 'mt-auto pt-0.5' : 'mt-1'
        )}
      >
        {isHistoricalUnpriced
          ? 'Historical entry · Nisab spot not recorded'
          : effectiveNisabStandard === 'silver'
            ? `${calc.nisabMultiple.toFixed(1)}x threshold · Ag $${calc.effectiveSilverPerGram.toFixed(2)}/g`
            : `${calc.nisabMultiple.toFixed(1)}x threshold · Au $${calc.effectiveGoldPerGram.toFixed(2)}/g`}
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[var(--pf-border)] space-y-1.5 text-xs tabular-nums">
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>Gold ({calc.goldNisabGrams}g)</span>
            <span className="font-medium text-[var(--pf-ink)]">
              {isHistoricalUnpriced ? '—' : fmtUsd(calc.goldNisabValue)}
            </span>
          </div>
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>Silver ({calc.silverNisabGrams}g)</span>
            <span className="font-medium text-[var(--pf-ink)]">
              {isHistoricalUnpriced ? '—' : fmtUsd(calc.silverNisabValue)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 4. Distribution Progress Stat Card (zakat_stat_pacing)
// ========================================================
export const ZakatStatPacingCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const { activeYear, calc } = useZakatLiveModel(props);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);
  const showUpcomingHawl = !calc.isLocked && Boolean(calc.lunarAnniversary?.nextOccurrence);

  return (
    <div key="zakat_stat_pacing" className={clsx('w-full h-full flex flex-col select-text min-w-0 overflow-hidden', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Calendar className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            {customTitle ? (
              customTitle
            ) : (
              <>
                <span className="sm:hidden">Sent {activeYear.label}</span>
                <span className="hidden sm:inline">Distributed ({activeYear.label})</span>
              </>
            )}
          </h2>
        </div>
        <span className="hidden @card-narrow:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] shrink-0 tabular-nums whitespace-nowrap">
          {isH1 && showUpcomingHawl && calc.lunarAnniversary?.nextOccurrence
            ? `${calc.lunarAnniversary.nextOccurrence.daysUntil === 0 ? 'Today' : `${calc.lunarAnniversary.nextOccurrence.daysUntil}d`}`
            : `${calc.distributionPct}% Sent`}
        </span>
      </div>

      <div className={clsx(isH1 ? 'mt-1.5' : amountOffset, 'inline-flex items-baseline gap-1.5 min-w-0 shrink-0')}>
        <CurrencyDisplay
          value={calc.distributedTotal}
          animate
          className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)] shrink-0')}
        />
        <span className="text-[11px] sm:text-xs text-[var(--pf-ink-muted)] font-normal tabular-nums truncate">
          / {fmtUsd(calc.totalTargetToDistribute)}
        </span>
      </div>

      <div className={clsx('shrink-0', isH1 ? 'mt-auto pt-1' : 'mt-1.5')}>
        <CardProgressBar
          pct={calc.distributionPct}
          color="var(--pf-pos)"
          size={isH1 ? 'micro' : 'standard'}
          ariaLabel="Zakat distributed progress"
        />
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[var(--pf-border)] space-y-1 text-xs tabular-nums">
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>Remaining to Send</span>
            <span className="font-medium text-[var(--pf-ochre-ink)]">{fmtUsdSmart(calc.remainingToDistribute)}</span>
          </div>
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>
              {showUpcomingHawl && calc.lunarAnniversary
                ? `Hawl (${calc.lunarAnniversary.label})`
                : 'Remaining Unallocated'}
            </span>
            <span className="font-medium text-[var(--pf-ink)]">
              {showUpcomingHawl && calc.lunarAnniversary?.nextOccurrence
                ? `${calc.lunarAnniversary.nextOccurrence.gregorianDate} (${calc.lunarAnniversary.nextOccurrence.daysUntil}d)`
                : fmtUsdSmart(calc.remainingUnallocated)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 5. Flagship Zakat Obligation Calculator (zakat_calculator_card)
// ========================================================
export const ZakatCalculatorCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isCompact = normalizeDensity(layoutDensity) === 'compact';

  const { store, persistStore, activeYear, updateActiveYear, spotPrices, calc, hiddenAccountsCount } =
    useZakatLiveModel(props);
  const [modalTab, setModalTab] = useState<ZakatWorksheetTab | null>(null);
  const [copied, setCopied] = useState(false);

  const yearKeys = sortYearKeysChronoDesc(store.years);
  const includedRetCount = calc.accountLines.filter(
    (a) => a.bucket === 'retirement' && a.rule !== 'exempt'
  ).length;
  const totalInvDeduction = calc.capGainsTaxDeduction + calc.investmentOtherDeduction;
  const isHistoricalUnpricedWealth = calc.isLocked && calc.netZakatableWealth === 0 && calc.totalTargetToDistribute > 0;

  const handleCopySummary = () => {
    const invLabel =
      calc.investmentOtherDeduction > 0
        ? 'Investments (After Tax & Proxy)'
        : 'Investments (After Cap-Gains Tax)';
    const floatLine =
      calc.roundedZakatBase > 0
        ? `Extra Float: +$${calc.extraFloat}`
        : `Extra Float: $0 (not applied below Nisab)`;
    const text =
      `Zakat Summary — ${activeYear.label} (${calc.zakatDate}${calc.hijriDate ? ` / ${calc.hijriDate}` : ''})\n` +
      `Savings & Cash: ${fmtUsd(calc.savingsNet, 2)}\n` +
      `${invLabel}: ${fmtUsd(calc.stocksNet, 2)}\n` +
      `Retirement (After Tax & Penalty): ${fmtUsd(calc.retirementNet, 2)}\n` +
      `Gold & Silver: ${fmtUsd(calc.goldSilverTotal, 2)}\n` +
      `Total Zakatable Wealth: ${fmtUsd(calc.netZakatableWealth, 2)}\n` +
      `2.5% Zakat Owed: ${fmtUsd(calc.zakatOwed, 2)}\n` +
      `Rounded Up ($50): ${fmtUsd(calc.roundedZakatBase)}\n` +
      `${floatLine}\n` +
      `Total to Distribute: ${fmtUsd(calc.totalTargetToDistribute)}\n` +
      `Distributed: ${fmtUsdSmart(calc.distributedTotal)} | Remaining to Send: ${fmtUsdSmart(calc.remainingToDistribute)}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleQuickToggleLock = () => {
    if (calc.isLocked) {
      updateActiveYear((yr) => ({ ...yr, status: 'live', lockedSnapshot: null }));
    } else {
      const snap = createLockedSnapshot(calc, spotPrices, {
        nisabStandard: store.nisabStandard,
        nisabWeightStandard: store.nisabWeightStandard,
      });
      updateActiveYear((yr) => ({ ...yr, status: 'locked', lockedSnapshot: snap }));
    }
  };

  const buckets: Array<{
    id: string;
    label: string;
    shortLabel: string;
    sub: string;
    amount: number;
    dotColor: string;
    tab: ZakatWorksheetTab;
  }> = [
    {
      id: 'savings',
      label: 'Savings & Cash',
      shortLabel: 'Savings',
      sub:
        calc.payOwedTotal > 0
          ? `Banks, cash & ${fmtCompact(calc.payOwedTotal)} pay owed − debt`
          : 'Synced banks & cash minus credit cards',
      amount: calc.savingsNet,
      dotColor: 'var(--pf-chart-blue, #60A5FA)',
      tab: 'accounts',
    },
    {
      id: 'stocks',
      label: 'Investments',
      shortLabel: 'Invest',
      sub:
        totalInvDeduction > 0
          ? `After −${fmtCompact(totalInvDeduction)} ${
              calc.investmentOtherDeduction > 0 && calc.capGainsTaxDeduction > 0
                ? 'tax & proxy'
                : calc.investmentOtherDeduction > 0
                  ? 'proxy / HSA ded.'
                  : 'est. cap-gains tax'
            }`
          : 'Taxable brokerages & HSA',
      amount: calc.stocksNet,
      dotColor: 'var(--pf-pos)',
      tab: 'accounts',
    },
    {
      id: 'retirement',
      label: 'Retirement',
      shortLabel: 'Retire',
      sub:
        includedRetCount > 0
          ? `${includedRetCount} included · after tax & penalty`
          : 'None included (click to choose)',
      amount: calc.retirementNet,
      dotColor: 'var(--pf-chart-purple, #A78BFA)',
      tab: 'accounts',
    },
    {
      id: 'metals',
      label: 'Gold & Silver',
      shortLabel: 'Au / Ag',
      sub:
        calc.goldTotalGrams > 0 || calc.silverTotalGrams > 0
          ? `${calc.goldPureGrams.toFixed(1)}g gold · ${calc.silverPureGrams.toFixed(1)}g silver`
          : calc.isLocked && calc.effectiveGoldPerGram === 0
            ? 'Historical entry'
            : `Live spot: Au $${calc.effectiveGoldPerGram.toFixed(0)}/g`,
      amount: calc.goldSilverTotal,
      dotColor: 'var(--pf-ochre)',
      tab: 'metals',
    },
  ];

  const floatControlOptions = ZAKAT_EXTRA_FLOAT_OPTIONS.map((v) => ({
    id: String(v),
    label: `$${v}`,
    disabled: calc.isLocked,
  }));

  return (
    <>
      <div
        key="zakat_calculator_card"
        className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0 overflow-hidden', padding)}
      >
        {/* Band 1 Header: Clean title + year + lunar day + Edit Inputs */}
        <div
          className={clsx(
            'flex items-center justify-between gap-1.5 @card-std:gap-2 shrink-0 min-w-0',
            isH1
              ? 'pb-0.5'
              : clsx('border-b border-[var(--pf-border)]', isH2 || (isH3 && isCompact) ? 'pb-1.5' : 'pb-2')
          )}
        >
          <div className="flex items-center gap-1.5 @card-std:gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <Calculator className="w-3.5 h-3.5" />
            </CardIconBadge>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className={getCardHeaderTitleClass(cardHeight)}>
                  {customTitle ? (
                    customTitle
                  ) : (
                    <>
                      <span className="@card-wide:hidden">Zakat</span>
                      <span className="hidden @card-wide:inline">Zakat Calculator</span>
                    </>
                  )}
                </h2>
                {yearKeys.length > 1 ? (
                  <select
                    aria-label="Select Zakat year"
                    value={store.activeYearId}
                    onChange={(e) => persistStore({ ...store, activeYearId: e.target.value })}
                    className="h-6 px-2 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[11px] font-semibold text-[var(--pf-ink)] cursor-pointer shrink-0 max-w-[84px]"
                  >
                    {yearKeys.map((yk) => (
                      <option key={yk} value={yk}>
                        {store.years[yk].label}
                        {store.years[yk].status === 'locked' ? ' (Locked)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="hidden @card-std:inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-surface-alt)] text-[var(--pf-ink-sec)] shrink-0">
                    {calc.isLocked && <Lock className="w-2.5 h-2.5 text-[var(--pf-ochre-ink)]" />}
                    {activeYear.label}
                  </span>
                )}
                <span
                  className={clsx(
                    'hidden @card-wide:inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0',
                    calc.isNisabMet
                      ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                      : 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]'
                  )}
                >
                  {calc.isNisabMet && <CheckCircle2 className="w-2.5 h-2.5" />}
                  {calc.isNisabMet ? 'Nisab Met' : 'Below Nisab'}
                </span>
                {calc.hasMissingFxRates && (
                  <button
                    type="button"
                    onClick={() => setModalTab('accounts')}
                    className="hidden @card-wide:inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] shrink-0 cursor-pointer"
                    title={`Missing live FX rate for: ${calc.missingFxCurrencies.join(', ')}`}
                  >
                    <AlertCircle className="w-2.5 h-2.5" />
                    Missing FX: {calc.missingFxCurrencies.join(', ')}
                  </button>
                )}
              </div>
              {!isH1 && !isH2 && !(isH3 && isCompact) && (
                <p className="hidden @card-wide:block text-[11px] text-[var(--pf-ink-muted)] mt-0.5 truncate tabular-nums">
                  {calc.lunarAnniversary ? (
                    <button
                      type="button"
                      onClick={() => setModalTab('settings')}
                      className="font-medium text-[var(--pf-pos-ink)] hover:underline cursor-pointer"
                    >
                      {calc.lunarAnniversary.label}
                    </button>
                  ) : null}
                  {!calc.isLocked && calc.lunarAnniversary?.nextOccurrence
                    ? ` · Next: ${calc.lunarAnniversary.nextOccurrence.gregorianDate} (${calc.lunarAnniversary.nextOccurrence.daysUntil === 0 ? 'today' : `in ${calc.lunarAnniversary.nextOccurrence.daysUntil}d`})`
                    : calc.isLocked
                      ? ` · Locked snapshot (${calc.zakatDate})`
                      : ''}
                </p>
              )}
            </div>
          </div>

          {!isH1 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setModalTab('accounts')}
                className="inline-flex items-center gap-1 @card-wide:gap-1.5 h-7 px-2.5 @card-wide:px-3 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] hover:brightness-105 transition-all cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="w-3 h-3 shrink-0" />
                <span className="@card-wide:hidden">Edit</span>
                <span className="hidden @card-wide:inline">Edit Inputs</span>
                {calc.accountsNeedingReview.length > 0 && (
                  <span className="w-4 h-4 rounded-full bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] text-[10px] font-bold flex items-center justify-center">
                    {calc.accountsNeedingReview.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopySummary}
                aria-label="Copy Zakat summary"
                title="Copy Zakat summary"
                className="hidden @card-wide:inline-flex items-center justify-center w-7 h-7 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        {isH1 ? (
          <CardMetricStrip
            className="my-auto"
            divided
            compact
            items={[
              { id: 'base', label: 'Zakatable', value: fmtCompact(calc.netZakatableWealth), valueClassName: 'text-[var(--pf-ink)]' },
              { id: 'owed', label: '2.5% Owed', value: fmtUsd(calc.zakatOwed), valueClassName: 'text-[var(--pf-ink)]' },
              { id: 'target', label: 'To Distribute', value: fmtUsd(calc.totalTargetToDistribute), valueClassName: 'text-[var(--pf-pos-ink)]' },
            ]}
          />
        ) : isH2 ? (
          <div className="grid grid-cols-1 @card-wide:grid-cols-12 gap-2 py-1 flex-1 min-h-0 items-center min-w-0 overflow-hidden">
            {/* Compact wealth summary visible on mobile & narrow desktop (< @card-wide) */}
            <div className="flex @card-wide:hidden items-center justify-between gap-1.5 min-w-0 text-[11px] tabular-nums">
              <div className="flex items-center gap-2 min-w-0 truncate text-[var(--pf-ink-sec)]">
                {buckets.slice(0, calc.retirementNet > 0 ? 4 : 3).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setModalTab(b.tab)}
                    className="inline-flex items-center gap-1 min-w-0 cursor-pointer hover:text-[var(--pf-ink)]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: b.dotColor }} />
                    <span className="truncate">{b.shortLabel} {fmtCompact(b.amount)}</span>
                  </button>
                ))}
              </div>
              {calc.accountsNeedingReview.length > 0 && (
                <button
                  type="button"
                  onClick={() => setModalTab('accounts')}
                  className="text-[10px] font-semibold text-[var(--pf-ochre-ink)] shrink-0 cursor-pointer hover:underline"
                >
                  Review ({calc.accountsNeedingReview.length})
                </button>
              )}
            </div>

            <div className="hidden @card-wide:grid @card-wide:col-span-7 grid-cols-2 gap-2 min-w-0">
              {buckets.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setModalTab(b.tab)}
                  className="flex items-center justify-between px-2.5 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] transition-colors min-w-0 gap-1.5 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: b.dotColor }} />
                    <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{b.label}</span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--pf-ink)] shrink-0 tabular-nums">
                    {fmtCompact(b.amount)}
                  </span>
                </button>
              ))}
            </div>

            <div className="col-span-1 @card-wide:col-span-5 bg-[var(--pf-surface-alt)]/55 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] p-2 flex flex-wrap items-center justify-between gap-1.5 min-w-0">
              <div className="min-w-0">
                <span className="text-[10.5px] text-[var(--pf-ink-muted)] block font-medium truncate">
                  Total to Distribute
                </span>
                <div className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold text-[var(--pf-pos-ink)]')}>
                  <CurrencyDisplay value={calc.totalTargetToDistribute} animate compactLargeOnMobile={false} />
                </div>
                <span className="text-[10.5px] text-[var(--pf-ink-muted)] block truncate tabular-nums">
                  2.5% owed: {fmtUsd(calc.zakatOwed, 2)}
                </span>
              </div>
              <div className="min-w-0 max-w-full overflow-x-auto no-scrollbar">
                <SegmentedPillControl
                  options={floatControlOptions}
                  value={String(calc.extraFloat)}
                  onChange={(val) => {
                    if (calc.isLocked) return;
                    updateActiveYear((yr) => ({ ...yr, extraFloat: Number(val) as ZakatExtraFloat }));
                  }}
                  ariaLabel="Extra float"
                />
              </div>
            </div>
          </div>
        ) : (
          /* H3 & H4 Clean 2-Column Flow on wide + Compact Stacked Buckets + Receipt on Mobile/Narrow */
          <div
            className={clsx(
              'flex flex-col @card-wide:grid @card-wide:grid-cols-12 flex-1 min-h-0 overflow-hidden min-w-0',
              isH3 && isCompact ? 'gap-2 py-1' : 'gap-2.5 py-1.5'
            )}
          >
            {/* Mobile / Narrow (< @card-wide): Compact 2x2 Wealth Breakdown + Review Banner */}
            <div className="flex @card-wide:hidden flex-col gap-1 shrink-0 min-w-0">
              <div className="grid grid-cols-2 gap-1 min-w-0">
                {buckets.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setModalTab(b.tab)}
                    className="flex items-center justify-between gap-1 px-2 py-1 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] transition-colors text-left cursor-pointer min-w-0"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: b.dotColor }} />
                      <span className="text-[11px] font-medium text-[var(--pf-ink-sec)] truncate">{b.shortLabel}</span>
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--pf-ink)] shrink-0 tabular-nums">
                      {fmtCompact(b.amount)}
                    </span>
                  </button>
                ))}
              </div>
              {calc.accountsNeedingReview.length > 0 && (
                <button
                  type="button"
                  onClick={() => setModalTab('accounts')}
                  className="text-[10.5px] text-[var(--pf-ochre-ink)] flex items-center gap-1 hover:underline text-left min-w-0 cursor-pointer"
                >
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {calc.accountsNeedingReview.length} new {calc.accountsNeedingReview.length === 1 ? 'account' : 'accounts'} to review
                  </span>
                </button>
              )}
            </div>

            {/* Wide Desktop Left Column: Plain-English Zakatable Wealth Rows */}
            <div className="hidden @card-wide:flex @card-wide:col-span-7 flex-col justify-between min-h-0 min-w-0">
              <div className="space-y-1.5 min-w-0">
                {buckets.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setModalTab(b.tab)}
                    className={clsx(
                      'w-full flex items-center justify-between gap-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] hover:border-[var(--pf-border-strong)] transition-colors text-left cursor-pointer min-w-0',
                      isH3 ? 'px-3 py-1.5' : 'px-3 py-2'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: b.dotColor }} />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--pf-ink)] truncate">{b.label}</div>
                        {!(isH3 && isCompact) && (
                          <div className="text-[11px] text-[var(--pf-ink-muted)] truncate tabular-nums">{b.sub}</div>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--pf-ink)] shrink-0 tabular-nums">
                      {fmtUsd(b.amount)}
                    </span>
                  </button>
                ))}
              </div>

              {/* Clean Total Row (or Review Callout if new synced accounts appeared) */}
              <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-xs min-w-0 tabular-nums">
                {calc.accountsNeedingReview.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setModalTab('accounts')}
                    className="text-[11px] text-[var(--pf-ochre-ink)] flex items-center gap-1.5 hover:underline text-left min-w-0 cursor-pointer"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {calc.accountsNeedingReview.length} new {calc.accountsNeedingReview.length === 1 ? 'account' : 'accounts'} to review
                    </span>
                  </button>
                ) : (
                  <span className="font-medium text-[var(--pf-ink-sec)] truncate">Total Zakatable Wealth</span>
                )}
                <span className="font-semibold text-[var(--pf-ink)] shrink-0">
                  {fmtUsd(calc.netZakatableWealth, 2)}
                </span>
              </div>
            </div>

            {/* Right Column: Clean 3-Line Zakat Receipt + Extra Float */}
            <div
              className={clsx(
                'flex-1 @card-wide:col-span-5 bg-[var(--pf-surface-alt)]/55 rounded-[var(--pf-radius-btn)] border border-[var(--pf-border)] flex flex-col justify-between min-h-0 min-w-0 overflow-hidden',
                isH3 && isCompact ? 'p-2' : 'p-2.5'
              )}
            >
              <div className="min-w-0 space-y-1.5">
                <div className="pb-1.5 border-b border-[var(--pf-border)] min-w-0">
                  <span className="text-[11px] text-[var(--pf-ink-muted)] block font-medium truncate">
                    Total to Distribute
                  </span>
                  <div className={clsx(getKpiHeroSizeClass(cardHeight), 'font-semibold text-[var(--pf-pos-ink)] mt-0.5')}>
                    <CurrencyDisplay value={calc.totalTargetToDistribute} animate compactLargeOnMobile={false} />
                  </div>
                </div>

                {/* Simple 3-Step Math */}
                <div className="space-y-1 text-xs tabular-nums min-w-0">
                  <div className="flex justify-between items-center gap-2 text-[var(--pf-ink-muted)] min-w-0">
                    <span className="truncate">2.5% Zakat Owed</span>
                    <span className="font-medium text-[var(--pf-ink)] shrink-0">{fmtUsd(calc.zakatOwed, 2)}</span>
                  </div>
                  <div className="flex justify-between items-center gap-2 text-[var(--pf-ink-muted)] min-w-0">
                    <span className="truncate">Rounded up to $50</span>
                    <span className="font-medium text-[var(--pf-ink)] shrink-0">{fmtUsd(calc.roundedZakatBase)}</span>
                  </div>
                  <div className="pt-1 border-t border-[var(--pf-border)] flex flex-col gap-1 @card-std:flex-row @card-std:items-center @card-std:justify-between min-w-0">
                    <span className="text-[11px] font-medium text-[var(--pf-ink-sec)] shrink-0">
                      Extra Float{calc.isLocked ? " (Locked)" : ""}
                    </span>
                    <div className="min-w-0 max-w-full overflow-x-auto no-scrollbar">
                      <SegmentedPillControl
                        options={floatControlOptions}
                        value={String(calc.extraFloat)}
                        onChange={(val) => {
                          if (calc.isLocked) return;
                          updateActiveYear((yr) => ({ ...yr, extraFloat: Number(val) as ZakatExtraFloat }));
                        }}
                        ariaLabel="Zakat extra float"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-1.5 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] min-w-0">
                <button
                  type="button"
                  onClick={handleQuickToggleLock}
                  className="inline-flex items-center gap-1 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer shrink-0"
                >
                  <Lock className="w-3 h-3" />
                  <span>{calc.isLocked ? 'Unlock Year' : `Lock ${activeYear.label}`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('settings')}
                  className="text-[var(--pf-pos-ink)] font-medium hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Years &amp; Date →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Band 4 Footer */}
        {!isH1 && (
          <CardFooter
            left={
              <span className="block tabular-nums truncate">
                {calc.missingFxCurrencies && calc.missingFxCurrencies.length > 0
                  ? `Missing FX: ${calc.missingFxCurrencies.join(', ')} · `
                  : ''}
                {calc.isNisabMet && calc.roundedZakatBase > 0
                  ? `2.5% of ${fmtUsd(calc.netZakatableWealth)} → ${fmtUsd(calc.roundedZakatBase)} + $${calc.extraFloat} float`
                  : `Below Nisab (${fmtUsd(calc.nisabThreshold)}) · $0 Zakat due`}
              </span>
            }
            right={
              <span className="hidden @card-std:inline truncate">
                {calc.isLocked ? 'Locked Snapshot' : `Live · ${spotPrices.source}`}
              </span>
            }
          />
        )}
      </div>

      <ZakatWorksheetModal
        isOpen={modalTab !== null}
        initialTab={modalTab || 'accounts'}
        onClose={() => setModalTab(null)}
        store={store}
        onSaveStore={persistStore}
        calc={calc}
        spotPrices={spotPrices}
        hiddenAccountsCount={hiddenAccountsCount}
      />
    </>
  );
};

// ========================================================
// 6. Distribution Checklist & Remaining Verification (zakat_distribution_planner)
// ========================================================
export const ZakatDistributionPlannerCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const density = normalizeDensity(layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isCompact = density === 'compact';

  const { store, persistStore, activeYear, updateActiveYear, spotPrices, calc, hiddenAccountsCount } =
    useZakatLiveModel(props);
  const [modalOpen, setModalOpen] = useState(false);
  const [newRecipient, setNewRecipient] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [addingInline, setAddingInline] = useState(false);

  const rowBudget = getCardRowBudget(cardHeight, density, {
    hasHero: false,
    hasSummaryStrip: true,
    hasFooter: true,
    rowHeightPx: isCompact ? 34 : 38,
  });
  const maxVisibleRows = isH2 ? Math.min(2, Math.max(1, rowBudget)) : Math.max(1, rowBudget - (addingInline ? 1 : 0));
  const visibleDistributions = activeYear.distributions.slice(0, maxVisibleRows);
  const hiddenCount = Math.max(0, activeYear.distributions.length - visibleDistributions.length);
  const isUnallocBalanced = Math.abs(calc.remainingUnallocated) < 0.005;

  const handleToggleDistributed = (id: string) => {
    updateActiveYear((yr) => ({
      ...yr,
      distributions: yr.distributions.map((d) =>
        d.id === id
          ? {
              ...d,
              distributed: !d.distributed,
              distributedDate: !d.distributed ? getTodayIsoDate() : undefined,
            }
          : d
      ),
    }));
  };

  const handleAddInline = (e: React.FormEvent) => {
    e.preventDefault();
    const rec = newRecipient.trim();
    const amt = Math.max(0, Number(newAmount) || 0);
    if (!rec) return;
    updateActiveYear((yr) => ({
      ...yr,
      distributions: [...yr.distributions, { id: createId('dist'), recipient: rec, amount: amt, distributed: false }],
    }));
    setNewRecipient('');
    setNewAmount('');
    setAddingInline(false);
  };

  return (
    <>
      <div
        key="zakat_distribution_planner"
        className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0 overflow-hidden', padding)}
      >
        {/* Band 1 Header */}
        <div
          className={clsx(
            'flex items-center justify-between gap-2 shrink-0 min-w-0',
            isH1 ? 'pb-0.5' : clsx('border-b border-[var(--pf-border)]', isH2 || isCompact ? 'pb-1.5' : 'pb-2')
          )}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <HeartHandshake className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>{customTitle || 'Distributions'}</h2>
          </div>

          {!isH1 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="hidden @card-narrow:inline-flex text-[10.5px] px-2 py-0.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] font-semibold tabular-nums whitespace-nowrap">
                {fmtUsdSmart(calc.distributedTotal)} / {fmtUsd(calc.totalTargetToDistribute)}
              </span>
              <button
                type="button"
                onClick={() => (isH2 ? setModalOpen(true) : setAddingInline((v) => !v))}
                aria-label="Add distribution recipient"
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] hover:brightness-110 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {isH1 ? (
          <CardMetricStrip
            className="my-auto"
            divided
            compact
            items={[
              {
                id: 'unalloc',
                label: 'Unallocated',
                value: fmtUsdSmart(calc.remainingUnallocated),
                valueClassName: isUnallocBalanced
                  ? 'text-[var(--pf-pos-ink)]'
                  : calc.remainingUnallocated > 0
                    ? 'text-[var(--pf-ochre-ink)]'
                    : 'text-[var(--pf-neg-ink)]',
              },
              {
                id: 'left',
                label: 'Left to Send',
                value: fmtUsdSmart(calc.remainingToDistribute),
                valueClassName: 'text-[var(--pf-ink)]',
              },
            ]}
          />
        ) : (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 py-1.5 overflow-hidden">
            {/* Checkable Recipients List */}
            <div className="space-y-1 min-h-0 overflow-hidden">
              {addingInline && !isH2 && (
                <form onSubmit={handleAddInline} className="flex items-center gap-1.5 mb-1">
                  <input
                    type="text"
                    placeholder="Recipient"
                    value={newRecipient}
                    onChange={(e) => setNewRecipient(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1 text-xs rounded-[var(--pf-radius-btn)] bg-[var(--pf-canvas)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-pos)]"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="$"
                    value={newAmount}
                    onChange={(e) => {
                      if (e.target.value === '' || /^\d*\.?\d*$/.test(e.target.value)) {
                        setNewAmount(e.target.value);
                      }
                    }}
                    className="w-20 px-2 py-1 text-xs text-right rounded-[var(--pf-radius-btn)] bg-[var(--pf-canvas)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)] tabular-nums focus:outline-none focus:border-[var(--pf-pos)]"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-[var(--pf-radius-btn)] bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Add
                  </button>
                </form>
              )}

              {activeYear.distributions.length === 0 ? (
                <div className="py-3 text-center">
                  <p className="text-xs text-[var(--pf-ink-muted)]">No distributions added for {activeYear.label}.</p>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="mt-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Recipients
                  </button>
                </div>
              ) : (
                visibleDistributions.map((dist) => (
                  <button
                    key={dist.id}
                    type="button"
                    onClick={() => handleToggleDistributed(dist.id)}
                    className={clsx(
                      'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] border text-left transition-colors cursor-pointer min-w-0',
                      dist.distributed
                        ? 'bg-[var(--pf-pos-bg)]/40 border-[var(--pf-pos)]/30'
                        : 'bg-[var(--pf-surface-alt)]/55 border-[var(--pf-border)] hover:border-[var(--pf-border-strong)]'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={clsx(
                          'w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors',
                          dist.distributed
                            ? 'bg-[var(--pf-pos)] border-[var(--pf-pos)] text-white'
                            : 'border-[var(--pf-border-strong)] bg-[var(--pf-canvas)]'
                        )}
                      >
                        {dist.distributed && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span
                        className={clsx(
                          'text-xs font-medium truncate',
                          dist.distributed ? 'text-[var(--pf-ink-muted)] line-through' : 'text-[var(--pf-ink)]'
                        )}
                      >
                        {dist.recipient || 'Unnamed Recipient'}
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-[var(--pf-ink)] tabular-nums shrink-0">
                      {fmtUsdSmart(dist.amount)}
                    </span>
                  </button>
                ))
              )}

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="w-full text-center text-[11px] font-medium text-[var(--pf-pos-ink)] hover:underline pt-0.5 cursor-pointer"
                >
                  +{hiddenCount} more · Manage all ({activeYear.distributions.length})
                </button>
              )}
            </div>

            {/* Verification Strip Directly Underneath */}
            <div className="rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/70 border border-[var(--pf-border)] px-2.5 py-1.5 space-y-1 shrink-0 tabular-nums">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--pf-ink)] truncate">Remaining (Unallocated)</span>
                <span
                  className={clsx(
                    'font-bold shrink-0',
                    isUnallocBalanced
                      ? 'text-[var(--pf-pos-ink)]'
                      : calc.remainingUnallocated > 0
                        ? 'text-[var(--pf-ochre-ink)]'
                        : 'text-[var(--pf-neg-ink)]'
                  )}
                >
                  {fmtUsdSmart(calc.remainingUnallocated)}
                </span>
              </div>
              {!isH2 && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)]">
                  <span className="truncate">
                    Checked Off ({calc.checkedCount}/{calc.totalDistributionsCount}) · Left to Send
                  </span>
                  <span className="font-semibold text-[var(--pf-ink-sec)] shrink-0">
                    {fmtUsdSmart(calc.remainingToDistribute)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {!isH1 && (
          <CardFooter
            left={
              <span className="block tabular-nums truncate">
                Target {fmtUsd(calc.totalTargetToDistribute)} · Planned {fmtUsd(calc.plannedTotal)}
              </span>
            }
            right={
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="text-[var(--pf-pos-ink)] hover:underline font-medium shrink-0 cursor-pointer"
              >
                Edit List
              </button>
            }
          />
        )}
      </div>

      <ZakatWorksheetModal
        isOpen={modalOpen}
        initialTab="distributions"
        onClose={() => setModalOpen(false)}
        store={store}
        onSaveStore={persistStore}
        calc={calc}
        spotPrices={spotPrices}
        hiddenAccountsCount={hiddenAccountsCount}
      />
    </>
  );
};

// ========================================================
// 7. Gold & Silver Live Tracker Card (zakat_gold_silver_card)
// ========================================================
export const ZakatGoldSilverCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const density = normalizeDensity(layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isCompact = density === 'compact';

  const { store, persistStore, spotPrices, calc, hiddenAccountsCount } = useZakatLiveModel(props);
  const [modalOpen, setModalOpen] = useState(false);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  const combinedItems = useMemo(
    () => [
      ...calc.goldLines.map((g) => ({ ...g, metal: 'Gold' as const, dotColor: 'var(--pf-ochre)' })),
      ...calc.silverLines.map((s) => ({ ...s, metal: 'Silver' as const, dotColor: 'var(--pf-ink-muted)' })),
    ],
    [calc.goldLines, calc.silverLines]
  );

  const maxRows = getCardRowBudget(cardHeight, density, {
    hasHero: false,
    hasSummaryStrip: true,
    hasFooter: true,
    rowHeightPx: isCompact ? 30 : 34,
  });
  const visibleItems = combinedItems.slice(0, Math.max(1, isH2 ? Math.min(2, maxRows) : maxRows));

  return (
    <>
      <div
        key="zakat_gold_silver_card"
        className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0 overflow-hidden', padding)}
      >
        {/* Band 1 Header */}
        <div
          className={clsx(
            'flex items-center justify-between gap-2 shrink-0 min-w-0',
            !isH1 && 'pb-1.5 border-b border-[var(--pf-border)]'
          )}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <Gem className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>{customTitle || 'Gold & Silver'}</h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!calc.isLocked && (
              <button
                type="button"
                onClick={spotPrices.refresh}
                disabled={spotPrices.isLoading}
                aria-label="Refresh live gold and silver prices"
                title="Refresh live gold & silver spot prices"
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={clsx('w-3 h-3', spotPrices.isLoading && 'animate-spin')} />
              </button>
            )}
            {!isH1 && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="px-2.5 py-0.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-[11px] font-medium text-[var(--pf-ink)] cursor-pointer"
              >
                {calc.isLocked ? 'View' : 'Edit'}
              </button>
            )}
          </div>
        </div>

        {isH1 ? (
          <>
            <div className={clsx(amountOffset, 'flex items-baseline shrink-0 min-w-0')}>
              <CurrencyDisplay
                value={calc.goldSilverTotal}
                animate
                className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-ink)]')}
              />
            </div>
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] text-[var(--pf-ink-muted)] truncate tabular-nums">
              {calc.isLocked && calc.effectiveGoldPerGram === 0
                ? 'Locked historical entry'
                : `Au $${calc.effectiveGoldPerGram.toFixed(2)}/g · Ag $${calc.effectiveSilverPerGram.toFixed(2)}/g`}
            </div>
          </>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2 py-1.5 overflow-hidden">
            {/* Live Spot Rates & Totals Strip */}
            <CardMetricStrip
              divided
              compact={isH2 || isCompact}
              items={[
                {
                  id: 'gold_spot',
                  label: `Gold (${calc.goldPureGrams.toFixed(1)}g)`,
                  value: fmtUsd(calc.goldTotal, 2),
                  valueClassName: 'text-[var(--pf-ochre-ink)]',
                },
                {
                  id: 'silver_spot',
                  label: `Silver (${calc.silverPureGrams.toFixed(1)}g)`,
                  value: fmtUsd(calc.silverTotal, 2),
                  valueClassName: 'text-[var(--pf-ink)]',
                },
                {
                  id: 'metals_total',
                  label: 'Total Worth',
                  value: fmtUsd(calc.goldSilverTotal, 2),
                  valueClassName: 'text-[var(--pf-pos-ink)]',
                },
              ]}
            />

            {/* Itemized Pieces */}
            <div className="space-y-1 min-h-0 overflow-hidden">
              {combinedItems.length === 0 ? (
                <div className="py-2 text-center">
                  <p className="text-xs text-[var(--pf-ink-muted)]">
                    {calc.isLocked
                      ? 'No gold or silver items in this locked snapshot.'
                      : 'No gold or silver pieces tracked yet.'}
                  </p>
                  {!calc.isLocked && (
                    <button
                      type="button"
                      onClick={() => setModalOpen(true)}
                      className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] text-xs font-medium text-[var(--pf-ink)] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Jewelry / Bullion
                    </button>
                  )}
                </div>
              ) : (
                visibleItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/50 border border-[var(--pf-border)] text-xs min-w-0"
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.dotColor }} />
                      <span className="font-medium text-[var(--pf-ink)] truncate">{item.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--pf-surface)] text-[var(--pf-ink-muted)] shrink-0">
                        {item.weightGrams}g · {item.purityLabel}
                      </span>
                    </span>
                    <span className="font-semibold text-[var(--pf-ink)] tabular-nums shrink-0">
                      {fmtUsd(item.worth, 2)}
                    </span>
                  </div>
                ))
              )}
              {combinedItems.length > visibleItems.length && (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="w-full text-center text-[11px] font-medium text-[var(--pf-pos-ink)] hover:underline cursor-pointer"
                >
                  +{combinedItems.length - visibleItems.length} more items
                </button>
              )}
            </div>
          </div>
        )}

        {!isH1 && (
          <CardFooter
            left={
              <span className="block tabular-nums truncate">
                Au ${calc.effectiveGoldPerGram.toFixed(2)}/g
                <span className="hidden @card-std:inline">
                  {' '}(${Math.round(calc.effectiveGoldPerGram * TROY_OUNCE_GRAMS).toLocaleString()}/oz)
                </span>
                {' · '}Ag ${calc.effectiveSilverPerGram.toFixed(2)}/g
              </span>
            }
            right={
              <span className="hidden @card-std:inline shrink-0">
                {calc.isLocked ? 'Locked Snapshot' : `Live · ${spotPrices.source}`}
              </span>
            }
          />
        )}
      </div>

      <ZakatWorksheetModal
        isOpen={modalOpen}
        initialTab="metals"
        onClose={() => setModalOpen(false)}
        store={store}
        onSaveStore={persistStore}
        calc={calc}
        spotPrices={spotPrices}
        hiddenAccountsCount={hiddenAccountsCount}
      />
    </>
  );
};

// ========================================================
// 8. Zakat History Card (zakat_history_card)
// ========================================================
export const ZakatHistoryCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, isEditMode, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const density = normalizeDensity(layoutDensity);
  const isCompact = density === 'compact';
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH4 = cardHeight === 4;

  const { cssColor: paidBarColor } = useChartColor("zakat_history_card", "emerald");
  const { store, persistStore, calc, spotPrices, hiddenAccountsCount } = useZakatLiveModel(props);
  const [modalOpen, setModalOpen] = useState(false);

  const history = useMemo(() => computeZakatHistorySummary(store, calc), [store, calc]);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  const showChart = !isH1 && !isH2 && history.chartEntries.length >= 2;

  const chartData = useMemo(
    () =>
      history.chartEntries.map((entry) => ({
        yearId: entry.yearId,
        label: entry.label,
        zakatDate: entry.zakatDate,
        hijriDate: entry.hijriDate,
        Target: Math.round(entry.targetTotal),
        Paid: Math.round(entry.distributedTotal),
        NetWealth: Math.round(entry.netZakatableWealth),
      })),
    [history.chartEntries]
  );

  const maxChartVal = useMemo(
    () => chartData.reduce((m, row) => Math.max(m, row.Target, row.Paid), 0),
    [chartData]
  );
  const yAxisFormatter = useMemo(() => makeCurrencyAxisFormatter([0, maxChartVal]), [maxChartVal]);

  const maxRows = isH2
    ? 2
    : showChart
      ? isH4
        ? isCompact
          ? 3
          : 4
        : 2
      : isH4
        ? 5
        : isCompact
          ? 2
          : 3;

  const visibleEntries = history.entries.slice(0, maxRows);
  const latestEntry = history.entries[0] ?? null;

  const handleSelectYear = (yearId: string) => {
    if (yearId === store.activeYearId) return;
    persistStore({ ...store, activeYearId: yearId });
  };

  return (
    <>
      <div
        key="zakat_history_card"
        className={clsx('w-full h-full flex flex-col justify-between select-text min-w-0 overflow-hidden', padding)}
      >
        {/* Band 1 Header */}
        <div
          className={clsx(
            'flex items-center justify-between gap-2 shrink-0 min-w-0',
            !isH1 && 'pb-1.5 border-b border-[var(--pf-border)]'
          )}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CardIconBadge height={cardHeight}>
              <History className="w-3.5 h-3.5" />
            </CardIconBadge>
            <h2 className={getCardHeaderTitleClass(cardHeight)}>{customTitle || "Zakat History"}</h2>
            {isEditMode && (
              <ChartColorPicker
                cardId="zakat_history_card"
                defaultColorId="emerald"
                label="Zakat Paid"
                compact
              />
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              aria-label="Log Zakat year"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] hover:brightness-105 text-[10.5px] sm:text-[11px] font-medium text-[var(--pf-ink)] cursor-pointer transition-all"
            >
              <Plus className="w-3 h-3" />
              <span>{isH1 ? 'Log' : 'Log Year'}</span>
            </button>
          </div>
        </div>

        {isH1 ? (
          <>
            <div className={clsx(amountOffset, 'flex items-baseline gap-1.5 shrink-0 min-w-0')}>
              <CurrencyDisplay
                value={history.lifetimePaid > 0 ? history.lifetimePaid : history.lifetimeTarget}
                animate
                className={clsx(
                  heroSizeClass,
                  'font-semibold',
                  history.lifetimePaid > 0 ? 'text-[var(--pf-pos-ink)]' : 'text-[var(--pf-ink)]'
                )}
              />
              {history.lifetimePaid === 0 && history.lifetimeTarget > 0 && (
                <span className="text-[10.5px] text-[var(--pf-ink-muted)] font-medium shrink-0">target</span>
              )}
            </div>
            <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] text-[var(--pf-ink-muted)] truncate tabular-nums">
              {history.lifetimePaid > 0
                ? `${fmtUsdSmart(history.lifetimePaid)} lifetime paid · ${history.completedYearsCount}/${history.entries.length} completed`
                : `Lifetime target · ${history.entries.length} ${history.entries.length === 1 ? 'year' : 'years'} tracked · Tap + Log for past years`}
            </div>
          </>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2 py-1.5 overflow-hidden">
            {/* Top Summary Strip */}
            <CardMetricStrip
              divided
              compact={isH2 || isCompact}
              items={[
                {
                  id: 'lifetime_paid',
                  label: 'Lifetime Paid',
                  value: fmtUsdSmart(history.lifetimePaid),
                  valueClassName: 'text-[var(--pf-pos-ink)]',
                },
                {
                  id: 'years_tracked',
                  label: 'Years Tracked',
                  value: `${history.entries.length}`,
                  valueClassName: 'text-[var(--pf-ink)]',
                },
                {
                  id: 'latest_target',
                  label: latestEntry ? `${latestEntry.label} Target` : 'Target',
                  value: latestEntry
                    ? latestEntry.isUncomputed
                      ? latestEntry.plannedTotal > 0
                        ? fmtUsdSmart(latestEntry.plannedTotal)
                        : 'Open to calc'
                      : fmtUsd(latestEntry.targetTotal)
                    : fmtUsd(calc.totalTargetToDistribute),
                  valueClassName: latestEntry?.isUncomputed && latestEntry.plannedTotal === 0
                    ? 'text-[var(--pf-ink-muted)]'
                    : 'text-[var(--pf-ink)]',
                },
              ]}
            />

            {/* Multi-Year Bar Chart at H3 / H4 when 2+ years exist */}
            {showChart ? (
              <div className={clsx('w-full min-h-[82px] shrink-0', isH4 ? 'h-[126px]' : 'h-[98px]')}>
                <ResponsiveContainer width="100%" height="100%" debounce={60}>
                  <BarChart data={chartData} margin={{ top: 6, right: 6, left: -12, bottom: 0 }} barGap={3}>
                    <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10.5 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickCount={4}
                      tickFormatter={yAxisFormatter}
                      tick={{ fill: 'var(--pf-ink-muted)', fontSize: 10.5 }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <Tooltip
                      cursor={false}
                      content={
                        <UnifiedChartTooltip
                          labelFormatter={(lbl, pl) => {
                            const row = pl?.[0]?.payload;
                            return row?.zakatDate ? `${lbl} · ${row.zakatDate}` : lbl;
                          }}
                        />
                      }
                    />
                    <Bar
                      dataKey="Target"
                      fill="var(--pf-border-strong)"
                      radius={UNIFIED_BAR_RADIUS_TUPLE}
                      maxBarSize={22}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="Paid"
                      fill={paidBarColor}
                      radius={UNIFIED_BAR_RADIUS_TUPLE}
                      maxBarSize={22}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              !isH2 && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-dashed border-[var(--pf-border-strong)] text-xs min-w-0 shrink-0">
                  <span className="text-[var(--pf-ink-muted)] truncate">
                    Log past Zakat years (e.g. 2022–2025) to compare year-over-year giving.
                  </span>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="text-[11px] font-medium text-[var(--pf-pos-ink)] hover:underline shrink-0 cursor-pointer"
                  >
                    + Log Past Year
                  </button>
                </div>
              )
            )}

            {/* Year-by-Year Ledger Rows */}
            <div className="space-y-1 min-h-0 overflow-hidden">
              {visibleEntries.map((entry) => {
                const isUncomputed = Boolean(entry.isUncomputed);
                const isDone =
                  !isUncomputed && entry.distributedTotal > 0 && entry.remainingToDistribute < 0.005;
                return (
                  <button
                    key={entry.yearId}
                    type="button"
                    onClick={() => handleSelectYear(entry.yearId)}
                    className={clsx(
                      'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] border text-left text-xs min-w-0 cursor-pointer transition-colors pf-interactive-row',
                      entry.isActive
                        ? 'bg-[var(--pf-active-bg)] border-[var(--pf-border-strong)]'
                        : 'bg-[var(--pf-surface-alt)]/45 border-[var(--pf-border)] hover:border-[var(--pf-border-strong)]'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={clsx(
                          'w-2 h-2 rounded-full shrink-0',
                          isDone ? 'bg-[var(--pf-pos)]' : entry.isActive ? 'bg-[var(--pf-accent)]' : 'bg-[var(--pf-ink-muted)]'
                        )}
                      />
                      <span className="font-semibold text-[var(--pf-ink)] shrink-0 tabular-nums">{entry.label}</span>
                      {entry.isLocked && <Lock className="w-3 h-3 text-[var(--pf-ink-muted)] shrink-0" />}
                      <span className="hidden @card-std:inline text-[11px] text-[var(--pf-ink-muted)] truncate">
                        {entry.zakatDate}
                        {entry.netZakatableWealth > 0 ? ` · ${fmtCompact(entry.netZakatableWealth)} wealth` : ''}
                      </span>
                    </span>

                    <span className="flex items-center gap-2 shrink-0 tabular-nums">
                      {isUncomputed && entry.targetTotal === 0 ? (
                        <span className="text-[11px] text-[var(--pf-ink-muted)]">Open to calculate</span>
                      ) : (
                        <span className="font-semibold text-[var(--pf-ink)]">
                          {fmtUsdSmart(entry.distributedTotal)}
                          <span className="text-[10.5px] font-normal text-[var(--pf-ink-muted)]">
                            {' '}/ {fmtUsd(entry.targetTotal)}
                          </span>
                        </span>
                      )}
                      <span
                        className={clsx(
                          'text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0',
                          isDone
                            ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                            : entry.isActive
                              ? 'bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] text-[var(--pf-ink)]'
                              : 'bg-[var(--pf-surface)] text-[var(--pf-ink-muted)]'
                        )}
                      >
                        {isUncomputed ? 'Uncomputed' : isDone ? 'Paid' : `${entry.paidPct}%`}
                      </span>
                    </span>
                  </button>
                );
              })}

              {history.entries.length > visibleEntries.length && (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="w-full text-center text-[11px] font-medium text-[var(--pf-pos-ink)] hover:underline cursor-pointer"
                >
                  View all {history.entries.length} years
                </button>
              )}
            </div>
          </div>
        )}

        {!isH1 && (
          <CardFooter
            left={<span className="block truncate">Click any year to inspect or switch active snapshot</span>}
            right={
              <span className="hidden @card-std:inline shrink-0 tabular-nums">
                {history.completedYearsCount}/{history.entries.length} paid
              </span>
            }
          />
        )}
      </div>

      <ZakatWorksheetModal
        isOpen={modalOpen}
        initialTab="settings"
        onClose={() => setModalOpen(false)}
        store={store}
        onSaveStore={persistStore}
        calc={calc}
        spotPrices={spotPrices}
        hiddenAccountsCount={hiddenAccountsCount}
      />
    </>
  );
};

// ========================================================
// 9. Zakatable Asset Composition Chart (zakat_asset_breakdown_chart)
// ========================================================
export const ZakatAssetBreakdownChartCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, isMobile, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;

  const { calc } = useZakatLiveModel(props);
  const zakatPieContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    const el = zakatPieContainerRef.current;
    if (!el) return;
    const measure = () => setContainerWidth(Math.round(el.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cardHeight]);

  const {
    activeId: hoveredAsset,
    markTouch,
    handleEnter,
    handleLeave,
    handleClick,
  } = usePieSliceInteraction(zakatPieContainerRef);

  const pieData = [
    { name: "Savings (Net)", shortName: "Savings", value: calc.savingsNet, color: "#5E8AC7" },
    { name: "Stocks (Net)", shortName: "Stocks", value: Math.max(0, calc.stocksNet), color: "#47A37B" },
    { name: "Retirement (Net)", shortName: "Retire", value: Math.max(0, calc.retirementNet), color: "#9B82C9" },
    { name: "Gold & Silver", shortName: "Au / Ag", value: Math.max(0, calc.goldSilverTotal), color: "#D4A053" },
  ];

  const activePieData = pieData.filter((d) => d.value > 0);
  const isPlaceholder = activePieData.length === 0;
  const isEmptyPlaceholder = isPlaceholder;
  const safePieData = !isPlaceholder
    ? activePieData
    : [{ name: "No Zakatable Assets", shortName: "None", value: 1, color: "var(--pf-border-strong)" }];

  const totalPieVal = isPlaceholder ? 0 : activePieData.reduce((acc, d) => acc + d.value, 0);
  const totalPositiveVal = totalPieVal;
  const hasNegativeSavings = calc.savingsNet < -0.005;
  const hoveredSlice = !isPlaceholder && hoveredAsset ? activePieData.find((d) => d.name === hoveredAsset) ?? null : null;
  const ratePctLabel = '2.5%';
  const combinedOffset = calc.totalTaxAndFeeDeductions + calc.totalDebtDeductions;

  const h1MetricItems = [
    {
      id: 'sav',
      label: 'Savings',
      value: fmtCompact(calc.savingsNet),
      valueClassName: hasNegativeSavings ? 'text-[var(--pf-neg-ink)]' : 'text-[var(--pf-ink)]',
    },
    { id: 'stk', label: 'Stocks', value: fmtCompact(calc.stocksNet), valueClassName: 'text-[var(--pf-ink)]' },
    ...(calc.retirementNet > 0
      ? [{ id: 'ret', label: 'Retire', value: fmtCompact(calc.retirementNet), valueClassName: 'text-[var(--pf-ink)]' }]
      : []),
    ...(calc.goldSilverTotal > 0 || calc.retirementNet === 0
      ? [{ id: 'au', label: 'Au/Ag', value: fmtCompact(calc.goldSilverTotal), valueClassName: 'text-[var(--pf-ochre-ink)]' }]
      : []),
  ];

  const isNarrowCard = containerWidth > 0 ? containerWidth < 380 : Boolean(isMobile);
  const isVeryNarrow = containerWidth > 0 && containerWidth < 300;
  const useCompactBarH2 = isH2 && isVeryNarrow;
  const useStackedPie = !isH1 && !isH2 && isNarrowCard;

  const renderDonutSvg = (innerR: string, outerR: string, padAngle: number, keyPrefix: string) => (
    <ResponsiveContainer width="100%" height="100%" debounce={60}>
      <PieChart accessibilityLayer={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <Pie
          isAnimationActive={false}
          rootTabIndex={-1}
          data={safePieData}
          cx="50%"
          cy="50%"
          innerRadius={innerR}
          outerRadius={outerR}
          paddingAngle={safePieData.length > 1 ? padAngle : 0}
          dataKey="value"
          nameKey="name"
          stroke="none"
          shape={(sectorProps: any) => {
            const isSliceActive = Boolean(!isPlaceholder && hoveredAsset && sectorProps?.name === hoveredAsset);
            const isDimmed = Boolean(!isPlaceholder && hoveredAsset && !isSliceActive);
            const baseOuter = Number(sectorProps?.outerRadius) || 0;
            const baseInner = Number(sectorProps?.innerRadius) || 0;
            const cx = Number(sectorProps?.cx) || 0;
            const cy = Number(sectorProps?.cy) || 0;
            const sliceRadius = getPieSliceCornerRadiusPx(
              baseInner,
              baseOuter,
              Number(sectorProps?.startAngle) || 0,
              Number(sectorProps?.endAngle) || 0
            );
            return (
              <Sector
                cx={sectorProps.cx}
                cy={sectorProps.cy}
                innerRadius={baseInner}
                outerRadius={baseOuter}
                startAngle={sectorProps.startAngle}
                endAngle={sectorProps.endAngle}
                fill={sectorProps.fill}
                opacity={isDimmed ? 0.35 : 1}
                cornerRadius={sliceRadius}
                stroke={isSliceActive ? 'var(--pf-surface)' : 'none'}
                strokeWidth={isSliceActive ? 2 : 0}
                className="pf-donut-slice"
                style={{
                  transformOrigin: `${cx}px ${cy}px`,
                  transform: isSliceActive ? 'scale(1.05)' : 'scale(1)',
                  cursor: isPlaceholder ? 'default' : 'pointer',
                }}
              />
            );
          }}
          onMouseEnter={
            isPlaceholder
              ? undefined
              : (data: any) => {
                  if (data && data.name != null) handleEnter(String(data.name));
                }
          }
          onMouseLeave={isPlaceholder ? undefined : handleLeave}
          onClick={
            isPlaceholder
              ? undefined
              : (data: any) => {
                  if (data && data.name != null) handleClick(String(data.name));
                }
          }
        >
          {safePieData.map((entry, index) => (
            <Cell key={`${keyPrefix}-${index}`} fill={entry.color} />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );

  return (
    <div
      ref={zakatPieContainerRef}
      onTouchStartCapture={markTouch}
      key="zakat_asset_breakdown_chart"
      className={clsx('w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text', padding)}
    >
      {/* Header */}
      <div className={clsx('flex items-center justify-between gap-2 shrink-0 min-w-0', !isH1 && 'pb-1.5 border-b border-[var(--pf-border)]')}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <PieIcon className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>{customTitle || 'Zakatable Composition'}</h2>
            {!isH1 && !isH2 && (
              <p className="text-[11px] text-[var(--pf-ink-muted)] truncate">
                {hasNegativeSavings
                  ? `Positive buckets (${fmtCompact(totalPositiveVal)}) less ${fmtCompact(Math.abs(calc.savingsNet))} net cash debt`
                  : `Net after-tax & after-debt buckets subject to ${ratePctLabel} Zakat`}
              </p>
            )}
          </div>
        </div>
        <span className="hidden @card-narrow:inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] font-semibold shrink-0 tabular-nums whitespace-nowrap">
          <span>{fmtCompact(calc.netZakatableWealth)}</span>
          <span className="hidden @card-std:inline">Net</span>
        </span>
      </div>

      {isH1 ? (
        <div className="w-full flex flex-col justify-between my-auto gap-1 min-w-0">
          <CardMetricStrip
            divided
            compact
            columns={h1MetricItems.length}
            items={h1MetricItems}
          />
          <CardSegmentedBar
            size="micro"
            items={pieData.map((entry) => {
              const pct = totalPieVal > 0 && entry.value > 0 ? Math.round((entry.value / totalPieVal) * 100) : 0;
              return {
                id: entry.name,
                pct,
                color: entry.color,
                title: `${entry.name}: ${fmtUsd(entry.value)} (${pct.toFixed(0)}%)`,
              };
            })}
            ariaLabel="Zakatable asset composition"
          />
        </div>
      ) : useCompactBarH2 ? (
        /* Ultra-narrow H2 (<300px wide, e.g. squeeze-1024 small): clean segmented bar + compact 4-row legend */
        <div className="flex-1 min-h-0 flex flex-col justify-center gap-1.5 py-1 overflow-hidden min-w-0">
          <CardSegmentedBar
            size="standard"
            density={layoutDensity}
            items={pieData.map((entry) => {
              const pct = totalPieVal > 0 ? (entry.value / totalPieVal) * 100 : 0;
              return {
                id: entry.name,
                pct,
                color: entry.color,
                title: `${entry.name}: ${fmtUsd(entry.value)} (${pct.toFixed(0)}%)`,
              };
            })}
            ariaLabel="Zakatable asset composition"
          />
          <div className="space-y-0.5 min-w-0">
            {pieData.map((entry) => {
              const pct = totalPieVal > 0 ? Math.round((entry.value / totalPieVal) * 100) : 0;
              return (
                <div
                  key={entry.name}
                  className="flex items-center justify-between gap-1.5 text-[11px] min-w-0 tabular-nums"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                    <span className="text-[var(--pf-ink)] font-medium truncate">{entry.shortName}</span>
                  </span>
                  <span className="font-semibold text-[var(--pf-ink)] shrink-0">
                    {fmtCompact(entry.value)} <span className="text-[10px] font-normal text-[var(--pf-ink-muted)]">{pct}%</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : useStackedPie ? (
        /* Narrow H3/H4 (mobile 375px or narrow desktop column): donut top + full legend below */
        <div className="flex-1 min-h-0 flex flex-col justify-between w-full gap-1.5 pt-1 min-w-0 overflow-hidden">
          <div className="w-full h-[132px] relative flex items-center justify-center shrink-0">
            <div className="absolute inset-0">
              {renderDonutSvg('62%', '84%', 2.5, 'mob-zakat-cell')}
            </div>
            <div className="pointer-events-none flex flex-col items-center justify-center text-center px-2 max-w-[92px]">
              <span
                className="pf-donut-center-label font-semibold uppercase truncate max-w-full"
                style={{ color: hoveredSlice ? hoveredSlice.color : 'var(--pf-ink-muted)' }}
              >
                {hoveredSlice ? hoveredSlice.shortName : `${ratePctLabel} Target`}
              </span>
              <span
                className={clsx(
                  'pf-donut-center-value font-bold tabular-nums mt-0.5 truncate max-w-full',
                  hoveredSlice ? 'text-[var(--pf-ink)]' : 'text-[var(--pf-pos-ink)]'
                )}
              >
                {fmtCompact(hoveredSlice ? hoveredSlice.value : calc.totalTargetToDistribute)}
              </span>
              <span className="pf-donut-center-sub text-[var(--pf-ink-sec)] tabular-nums mt-0.5 truncate max-w-full">
                {hoveredSlice && totalPositiveVal > 0
                  ? `${Math.round((hoveredSlice.value / totalPositiveVal) * 100)}% ${hasNegativeSavings ? 'pos.' : 'net'}`
                  : `Owed ${fmtUsd(calc.zakatOwed)}`}
              </span>
            </div>
          </div>

          <div className="w-full border-t border-[var(--pf-border)] pt-1 divide-y divide-[var(--pf-border)] min-w-0 overflow-hidden">
            {pieData.map((entry) => {
              const pct = totalPieVal > 0 ? Math.round((entry.value / totalPieVal) * 100) : 0;
              const isActive = !isPlaceholder && hoveredAsset === entry.name;
              const isDimmed = !isPlaceholder && hoveredAsset !== null && !isActive;
              return (
                <button
                  key={entry.name}
                  type="button"
                  aria-pressed={isActive}
                  onMouseEnter={isPlaceholder ? undefined : () => handleEnter(entry.name)}
                  onMouseLeave={isPlaceholder ? undefined : handleLeave}
                  onClick={isPlaceholder ? undefined : () => handleClick(entry.name)}
                  className={clsx(
                    'w-full flex items-center justify-between gap-2 px-1 py-1 rounded-md text-left transition-colors cursor-pointer min-w-0',
                    isActive ? 'bg-[var(--pf-active-bg)]' : 'hover:bg-[var(--pf-surface-alt)]/50',
                    isDimmed && 'opacity-45'
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                    <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{entry.name}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs tabular-nums shrink-0">
                    <span className="font-semibold text-[var(--pf-ink)]">{fmtCompact(entry.value)}</span>
                    <span className="text-[11px] text-[var(--pf-ink-muted)] w-7 text-right">{pct}%</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Side-by-side H2 (including mobile 375px H2!) and H3/H4 wide */
        <div className={clsx('flex flex-row items-center justify-between flex-1 min-h-0 overflow-hidden w-full min-w-0', isH2 ? 'gap-2.5 py-1' : 'gap-4 py-1.5')}>
          <div className={clsx('flex-1 flex flex-col min-w-0 overflow-hidden', isH2 ? 'gap-0.5 text-[11px]' : 'gap-1.5 text-xs')}>
            {pieData.map((entry) => {
              const isHovered = !isPlaceholder && hoveredAsset === entry.name;
              const pct = totalPieVal > 0 ? Math.round((entry.value / totalPieVal) * 100) : 0;
              return (
                <button
                  key={entry.name}
                  type="button"
                  aria-pressed={isHovered}
                  onMouseEnter={isPlaceholder ? undefined : () => handleEnter(entry.name)}
                  onMouseLeave={isPlaceholder ? undefined : handleLeave}
                  onClick={isPlaceholder ? undefined : () => handleClick(entry.name)}
                  style={isHovered ? { borderColor: entry.color } : undefined}
                  className={clsx(
                    'w-full flex items-center justify-between rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0 gap-1.5 transition-all cursor-pointer text-left',
                    isH2 ? 'px-2 py-0.5' : 'px-2.5 py-1.5',
                    isHovered ? 'shadow-xs' : 'hover:border-[var(--pf-border-strong)]'
                  )}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                    <span className="text-[var(--pf-ink)] font-medium truncate">
                      {isH2 && isNarrowCard ? entry.shortName : entry.name}
                    </span>
                  </div>
                  <span className="font-semibold text-[var(--pf-ink)] shrink-0 tabular-nums">
                    {isH2 ? fmtCompact(entry.value) : fmtUsd(entry.value)}
                    {isH2 && <span className="text-[10px] font-normal text-[var(--pf-ink-muted)] ml-1">{pct}%</span>}
                  </span>
                </button>
              );
            })}
            {!isH2 && (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[var(--pf-radius-btn)] bg-[var(--pf-surface-alt)]/40 border border-[var(--pf-border)] min-w-0 gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-2 h-2 rounded-full shrink-0 bg-[var(--pf-neg)]" />
                  <span className="text-[var(--pf-neg-ink)] font-medium truncate">Tax &amp; Debt Offset</span>
                </div>
                <span className="font-semibold text-[var(--pf-neg-ink)] text-xs shrink-0 tabular-nums">
                  {calc.totalTaxAndFeeDeductions + calc.totalDebtDeductions > 0
                    ? `-${fmtUsd(calc.totalTaxAndFeeDeductions + calc.totalDebtDeductions)}`
                    : '$0'}
                </span>
              </div>
            )}
          </div>

          <div
            className={clsx(
              'overflow-hidden relative flex items-center justify-center shrink-0',
              isH2
                ? 'w-[120px] h-[120px] @card-std:w-[136px] @card-std:h-[136px]'
                : 'w-1/2 h-full min-h-[120px] @card-std:min-h-[160px]'
            )}
          >
            {renderDonutSvg(isH2 ? '60%' : '58%', isH2 ? '84%' : '80%', isH2 ? 2.5 : 3, 'desk-zakat-cell')}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
              {hoveredSlice ? (
                <>
                  <span
                    className="pf-donut-center-label font-semibold uppercase truncate max-w-[78px]"
                    style={{ color: hoveredSlice.color }}
                  >
                    {hoveredSlice.shortName}
                  </span>
                  <span className="pf-donut-center-value font-bold text-[var(--pf-ink)] tabular-nums leading-tight my-0.5 truncate max-w-[82px]">
                    {isH2 ? fmtCompact(hoveredSlice.value) : fmtUsd(hoveredSlice.value)}
                  </span>
                  <span className="pf-donut-center-sub text-[var(--pf-ink-muted)] tabular-nums">
                    {totalPositiveVal > 0 ? ((hoveredSlice.value / totalPositiveVal) * 100).toFixed(1) : '0'}%
                    {hasNegativeSavings ? ' pos.' : ''}
                  </span>
                </>
              ) : (
                <>
                  <span className="pf-donut-center-label text-[var(--pf-ink-muted)] uppercase font-medium truncate max-w-[78px]">
                    {ratePctLabel} Target
                  </span>
                  <span className="pf-donut-center-value font-bold text-[var(--pf-pos-ink)] tabular-nums mt-0.5 truncate max-w-[82px]">
                    {isH2 ? fmtCompact(calc.totalTargetToDistribute) : fmtUsd(calc.totalTargetToDistribute)}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {!isH1 && (
        <CardFooter
          left={<span className="block truncate">Home, rental equity &amp; vehicles are exempt</span>}
          right={<span className="hidden @card-std:inline text-[var(--pf-pos-ink)] font-medium shrink-0">Net Zakatable</span>}
        />
      )}
    </div>
  );
};

// ========================================================
// 10. Overview Stat Card for Zakat (ov_stat_zakat)
// ========================================================
export const OverviewStatZakatCard: React.FC<CardProps> = (props) => {
  const { cardHeight, layoutDensity, setActiveTab, customTitle } = props;
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const { activeYear, calc } = useZakatLiveModel(props);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);
  const ratePctLabel = '2.5%';
  const currentCalYear = String(new Date().getFullYear());
  const isNonCurrentYear = activeYear.yearId !== currentCalYear || calc.isLocked;

  return (
    <div key="ov_stat_zakat" className={clsx('w-full h-full flex flex-col select-text min-w-0 overflow-hidden', padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <CardIconBadge height={cardHeight}>
            <Scale className="w-3.5 h-3.5" />
          </CardIconBadge>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            {customTitle ? (
              customTitle
            ) : (
              <>
                <span className="sm:hidden">Zakat</span>
                <span className="hidden sm:inline">Zakat Target ({ratePctLabel})</span>
              </>
            )}
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isNonCurrentYear && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--pf-ochre-bg)] text-[var(--pf-ochre-ink)] shrink-0 tabular-nums">
              {calc.isLocked && <Lock className="w-2.5 h-2.5" />}
              {activeYear.label}
            </span>
          )}
          <span
            className={clsx(
              'text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0',
              calc.isNisabMet
                ? 'bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)]'
                : 'bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)]'
            )}
          >
            {calc.isNisabMet ? 'Due' : 'Exempt'}
          </span>
        </div>
      </div>

      <div className={clsx(amountOffset, 'flex items-baseline shrink-0 min-w-0')}>
        <CurrencyDisplay
          value={calc.totalTargetToDistribute}
          animate
          className={clsx(heroSizeClass, 'font-semibold text-[var(--pf-pos-ink)]')}
          centsClassName="opacity-85"
        />
      </div>

      <div
        className={clsx(
          'text-[10.5px] sm:text-[11px] leading-tight flex items-center justify-between gap-1.5 text-[var(--pf-ink-muted)] tabular-nums shrink-0',
          isH1 ? 'mt-auto pt-0.5' : 'mt-1'
        )}
      >
        <span className="truncate">
          {fmtUsdSmart(calc.distributedTotal)} sent · {fmtUsdSmart(calc.remainingToDistribute)} left
        </span>
        {isH1 && setActiveTab && (
          <button
            type="button"
            onClick={() => setActiveTab('zakat')}
            className="text-[10.5px] text-[var(--pf-pos-ink)] hover:underline flex items-center gap-0.5 shrink-0 cursor-pointer"
          >
            <span>Open</span>
            <ArrowRight className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[var(--pf-border)] space-y-1.5 text-xs tabular-nums">
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>Net Zakatable Wealth</span>
            <span className="font-medium text-[var(--pf-ink)]">{fmtUsd(calc.netZakatableWealth)}</span>
          </div>
          <div className="flex justify-between items-center text-[var(--pf-ink-muted)]">
            <span>Exact Zakat Owed</span>
            <span className="font-medium text-[var(--pf-pos-ink)]">{fmtUsd(calc.zakatOwed, 2)}</span>
          </div>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('zakat')}
              className="w-full mt-1 py-1.5 px-2.5 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] hover:brightness-105 text-[var(--pf-ink)] text-[11px] font-medium transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Open Zakat Tab</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
