import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calculator, Scale, Coins, ShieldCheck, HeartHandshake, CheckCircle2,
  AlertCircle, ChevronDown, ChevronUp, ArrowRight, RefreshCw, Sparkles,
  Calendar, Layers, Percent, DollarSign, PieChart as PieIcon, Check, Copy,
  Info, ExternalLink
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Sector } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, normalizeDensity } from '../../layoutConfig';
import { CardIconBadge, CardMetricStrip, CardProgressBar, CardSegmentedBar, SegmentedPillControl, usePieSliceInteraction } from '../cards/CardPrimitives';
import { getPieSliceCornerRadiusPx } from '../../cardDesignRules';
import { CurrencyDisplay } from '../CurrencyDisplay';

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
  cashTotal?: number;
  investmentsTotal?: number;
  retirementTotal?: number;
  liabilitiesTotal?: number;
  netWorthTotal?: number;
  isMobile?: boolean;
  isSimpleFinConnected?: boolean;
}

import {
  ZAKAT_UPDATED_EVENT,
  DEFAULT_ZAKAT_SETTINGS,
  loadZakatSettings,
  saveZakatSettings,
  syncZakatSettingsFromServer,
  type ZakatSettings,
} from '../../lib/zakatStorage';

export { DEFAULT_ZAKAT_SETTINGS, loadZakatSettings, saveZakatSettings, syncZakatSettingsFromServer };

function useZakatSettings(): [ZakatSettings, React.Dispatch<React.SetStateAction<ZakatSettings>>] {
  const [settings, setSettings] = useState<ZakatSettings>(loadZakatSettings);
  useEffect(() => {
    const handleUpdate = () => setSettings(loadZakatSettings());
    window.addEventListener(ZAKAT_UPDATED_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(ZAKAT_UPDATED_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);
  return [settings, setSettings];
}

// Default zeroed financial baselines and Nisab benchmarks when accounts are not yet synced
const APP_DATA = {
  cash: 0,
  investments: 0,
  retirement: 0,
  liabilities: 0,
  netWorth: 0,
  goldNisabValue: 7140.00, // 85 grams of gold @ ~$84/g
  silverNisabValue: 625.00, // 595 grams of silver @ ~$1.05/g
};

// ========================================================
// 1. Zakat Obligation Stat Card (zakat_stat_obligation)
// ========================================================
export const ZakatStatObligationCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  cashTotal,
  investmentsTotal,
  retirementTotal,
  liabilitiesTotal,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const [settings] = useZakatSettings();

  const defaultCash = cashTotal ?? APP_DATA.cash;
  const defaultInv = investmentsTotal ?? APP_DATA.investments;
  const defaultRet = retirementTotal ?? APP_DATA.retirement;
  const defaultLiab = liabilitiesTotal ?? APP_DATA.liabilities;

  // Cash + Investments - Liabilities
  const baseWealth = (settings.customCash ?? defaultCash) +
    (settings.customInvestments ?? defaultInv) +
    (settings.includeRetirement ? (settings.customRetirement ?? defaultRet) : 0) +
    settings.additionalGold +
    settings.additionalBusiness -
    (settings.customLiabilities ?? defaultLiab);

  const netZakatable = Math.max(0, baseWealth);
  const rate = settings.rateType === 'solar' ? 0.02577 : 0.025; // 2.5% Lunar Hijri, 2.577% Solar Gregorian
  const nisabValue = settings.nisabStandard === 'gold' ? APP_DATA.goldNisabValue : APP_DATA.silverNisabValue;
  const isNisabMet = netZakatable >= nisabValue;
  const annualObligation = isNisabMet ? netZakatable * rate : 0;

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  return (
    <div key="zakat_stat_obligation" className={clsx("w-full h-full flex flex-col select-text", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Scale className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" />
          </div>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            <span className="sm:hidden">Zakat Due</span>
            <span className="hidden sm:inline">Annual Zakat Obligation</span>
          </h2>
        </div>
        <span className={clsx(
          "hidden xl:inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 items-center gap-1",
          isNisabMet
            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
            : "bg-zinc-500/10 text-zinc-400 border-zinc-500/20"
        )}>
          {isNisabMet ? <CheckCircle2 className="w-2.5 h-2.5" /> : null}
          {isNisabMet ? `Nisab Met (${settings.rateType === 'solar' ? '2.577%' : '2.5%'})` : 'Below Nisab'}
        </span>
      </div>

      <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={annualObligation}
          animate
          className={clsx(heroSizeClass, "font-semibold text-emerald-400")}
          centsClassName="opacity-90"
        />
      </div>

      <div className={clsx(
        "text-[10.5px] sm:text-[11px] leading-tight min-w-0 text-[var(--pf-ink-muted)] shrink-0",
        isH1 ? "mt-auto pt-0.5" : "mt-1"
      )}>
        <span className="block sm:hidden truncate">{settings.rateType === 'solar' ? '2.577%' : '2.5%'} · {isNisabMet ? 'Nisab met' : 'Below Nisab'}</span>
        <span className="hidden sm:block truncate">{settings.rateType === 'solar' ? '2.577% (Solar Year)' : '2.50% (Hijri Year)'} on ${netZakatable.toLocaleString()} net wealth</span>
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Net Zakatable Assets</span>
            <span className="font-medium text-[#F4F4F5] tabular-nums">${netZakatable.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Monthly Pacing Plan</span>
            <span className="font-medium text-emerald-400 tabular-nums">${(annualObligation / 12).toFixed(2)}/mo</span>
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 2. Net Zakatable Wealth Stat Card (zakat_stat_net_zakatable)
// ========================================================
export const ZakatStatNetZakatableCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  cashTotal,
  investmentsTotal,
  retirementTotal,
  liabilitiesTotal,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const [settings] = useZakatSettings();

  const defaultCash = cashTotal ?? APP_DATA.cash;
  const defaultInv = investmentsTotal ?? APP_DATA.investments;
  const defaultRet = retirementTotal ?? APP_DATA.retirement;
  const defaultLiab = liabilitiesTotal ?? APP_DATA.liabilities;

  const cash = settings.customCash ?? defaultCash;
  const investments = settings.customInvestments ?? defaultInv;
  const liabilities = settings.customLiabilities ?? defaultLiab;
  const retirement = settings.includeRetirement ? (settings.customRetirement ?? defaultRet) : 0;

  const netZakatable = Math.max(0, cash + investments + retirement + settings.additionalGold + settings.additionalBusiness - liabilities);
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  return (
    <div key="zakat_stat_net_zakatable" className={clsx("w-full h-full flex flex-col select-text", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-cyan-500/10 flex items-center justify-center shrink-0">
            <Coins className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400" />
          </div>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            <span className="sm:hidden">Zakatable</span>
            <span className="hidden sm:inline">Net Zakatable Wealth</span>
          </h2>
        </div>
        <span className="hidden xl:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shrink-0">
          Cash + Inv - Liab
        </span>
      </div>

      <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={netZakatable}
          animate
          className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
        />
      </div>

      <div className={clsx(
        "text-[10.5px] sm:text-[11px] leading-tight min-w-0 text-[var(--pf-ink-muted)] tabular-nums shrink-0",
        isH1 ? "mt-auto pt-0.5" : "mt-1"
      )}>
        <span className="block sm:hidden truncate">Cash + Inv − Debt</span>
        <span className="hidden sm:block truncate">Cash: ${(cash / 1000).toFixed(1)}k · Inv: ${(investments / 1000).toFixed(1)}k · Debt: -${(liabilities / 1000).toFixed(1)}k</span>
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Liquid Cash + Stocks</span>
            <span className="font-medium text-[#F4F4F5] tabular-nums">${(cash + investments).toLocaleString()}</span>
          </div>
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Deductible Liabilities</span>
            <span className="font-medium text-[#F43F5E] tabular-nums">-${liabilities.toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 3. Nisab Benchmark Stat Card (zakat_stat_nisab)
// ========================================================
export const ZakatStatNisabCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  cashTotal,
  investmentsTotal,
  retirementTotal,
  liabilitiesTotal,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const [settings] = useZakatSettings();

  const defaultCash = cashTotal ?? APP_DATA.cash;
  const defaultInv = investmentsTotal ?? APP_DATA.investments;
  const defaultRet = retirementTotal ?? APP_DATA.retirement;
  const defaultLiab = liabilitiesTotal ?? APP_DATA.liabilities;

  const baseWealth = Math.max(
    0,
    (settings.customCash ?? defaultCash) +
    (settings.customInvestments ?? defaultInv) +
    (settings.includeRetirement ? (settings.customRetirement ?? defaultRet) : 0) +
    settings.additionalGold +
    settings.additionalBusiness -
    (settings.customLiabilities ?? defaultLiab)
  );

  const nisabValue = settings.nisabStandard === 'gold' ? APP_DATA.goldNisabValue : APP_DATA.silverNisabValue;
  const multiple = nisabValue > 0 ? (baseWealth / nisabValue).toFixed(1) : '0.0';
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  return (
    <div key="zakat_stat_nisab" className={clsx("w-full h-full flex flex-col select-text", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-amber-500/10 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
          </div>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            <span className="sm:hidden">Nisab</span>
            <span className="hidden sm:inline">Nisab Threshold</span>
          </h2>
        </div>
        <span className="hidden xl:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
          {settings.nisabStandard === 'gold' ? '85g Gold' : '595g Silver'}
        </span>
      </div>

      <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={nisabValue}
          animate
          className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
        />
      </div>

      <div className={clsx(
        "text-[10.5px] sm:text-[11px] leading-tight truncate text-emerald-400 font-medium tabular-nums shrink-0",
        isH1 ? "mt-auto pt-0.5" : "mt-1"
      )}>
        <span className="sm:hidden">{settings.nisabStandard === 'gold' ? '85g Gold' : '595g Silver'} · {multiple}x</span>
        <span className="hidden sm:inline">{multiple}x minimum threshold</span>
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Gold Standard (85g)</span>
            <span className="font-medium text-[#F4F4F5] tabular-nums">${APP_DATA.goldNisabValue.toLocaleString()}</span>
          </div>
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Silver Standard (595g)</span>
            <span className="font-medium text-[#F4F4F5] tabular-nums">${APP_DATA.silverNisabValue.toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 4. Hawl & Pacing Progress Stat Card (zakat_stat_pacing)
// ========================================================
export const ZakatStatPacingCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  cashTotal,
  investmentsTotal,
  retirementTotal,
  liabilitiesTotal,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const [settings] = useZakatSettings();

  const defaultCash = cashTotal ?? APP_DATA.cash;
  const defaultInv = investmentsTotal ?? APP_DATA.investments;
  const defaultRet = retirementTotal ?? APP_DATA.retirement;
  const defaultLiab = liabilitiesTotal ?? APP_DATA.liabilities;

  const baseWealth = Math.max(
    0,
    (settings.customCash ?? defaultCash) +
    (settings.customInvestments ?? defaultInv) +
    (settings.includeRetirement ? (settings.customRetirement ?? defaultRet) : 0) +
    settings.additionalGold +
    settings.additionalBusiness -
    (settings.customLiabilities ?? defaultLiab)
  );

  const nisabValue = settings.nisabStandard === 'gold' ? APP_DATA.goldNisabValue : APP_DATA.silverNisabValue;
  const rate = settings.rateType === 'solar' ? 0.02577 : 0.025;
  const annualObligation = baseWealth >= nisabValue ? baseWealth * rate : 0;
  const paid = settings.paidAmount;
  const remaining = Math.max(0, annualObligation - paid);
  const paidPct = annualObligation > 0 ? Math.min(100, Math.round((paid / annualObligation) * 100)) : 0;
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  return (
    <div key="zakat_stat_pacing" className={clsx("w-full h-full flex flex-col select-text", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-indigo-500/10 flex items-center justify-center shrink-0">
            <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-indigo-400" />
          </div>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            <span className="sm:hidden">Hawl {settings.selectedYear}</span>
            <span className="hidden sm:inline">Hawl Pacing ({settings.selectedYear})</span>
          </h2>
        </div>
        <span className="hidden xl:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shrink-0">
          {paidPct}% Fulfilled
        </span>
      </div>

      <div className={clsx(amountOffset, "inline-flex items-baseline gap-1 min-w-0 shrink-0")}>
        <CurrencyDisplay
          value={paid}
          animate
          className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)] shrink-0")}
        />
        <span className="hidden sm:inline text-[11px] sm:text-xs text-[var(--pf-ink-muted)] font-normal tabular-nums truncate">
          / ${annualObligation.toFixed(0)}
        </span>
      </div>

      <div className={clsx("shrink-0", isH1 ? "mt-auto pt-0.5" : "mt-1.5")}>
        <div className="sm:hidden text-[10px] leading-tight text-[var(--pf-ink-muted)] tabular-nums truncate mb-1">
          {paidPct}% · of ${annualObligation.toFixed(0)}
        </div>
        <CardProgressBar
          pct={paidPct}
          color="#9B82C9"
          size={isH1 ? 'micro' : 'standard'}
          ariaLabel="Zakat paid progress"
        />
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[#27272A]/80 space-y-1 text-xs">
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Remaining Obligation</span>
            <span className="font-medium text-amber-400 tabular-nums">${remaining.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Paced Monthly Rate</span>
            <span className="font-medium text-[#F4F4F5] tabular-nums">${(annualObligation / 12).toFixed(2)}/mo</span>
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 5. Flagship Zakat Calculator Card (zakat_calculator_card)
// ========================================================
export const ZakatCalculatorCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  cashTotal,
  investmentsTotal,
  retirementTotal,
  liabilitiesTotal,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isH3 = cardHeight === 3;
  const isCompact = layoutDensity === 'compact';

  const [settings, setSettings] = useZakatSettings();
  const [copied, setCopied] = useState(false);

  const updateSetting = <K extends keyof ZakatSettings>(key: K, value: ZakatSettings[K]) => {
    const updated = { ...settings, [key]: value };
    setSettings(updated);
    saveZakatSettings(updated);
  };

  const defaultCash = cashTotal ?? APP_DATA.cash;
  const defaultInv = investmentsTotal ?? APP_DATA.investments;
  const defaultRet = retirementTotal ?? APP_DATA.retirement;
  const defaultLiab = liabilitiesTotal ?? APP_DATA.liabilities;

  // Values
  const cashVal = settings.customCash ?? defaultCash;
  const invVal = settings.customInvestments ?? defaultInv;
  const retVal = settings.customRetirement ?? defaultRet;
  const liabVal = settings.customLiabilities ?? defaultLiab;

  // Formula: Cash + Investments - Liabilities (+ Optional Retirement / Gold)
  const zakatableCashAndInv = cashVal + invVal;
  const additionalAssets = (settings.includeRetirement ? retVal : 0) + settings.additionalGold + settings.additionalBusiness;
  const totalGrossZakatable = zakatableCashAndInv + additionalAssets;
  const netZakatableWealth = Math.max(0, totalGrossZakatable - liabVal);

  const nisabThreshold = settings.nisabStandard === 'gold' ? APP_DATA.goldNisabValue : APP_DATA.silverNisabValue;
  const meetsNisab = netZakatableWealth >= nisabThreshold;
  const zakatRate = settings.rateType === 'solar' ? 0.02577 : 0.025; // 2.50% Lunar, 2.577% Solar
  const annualZakatDue = meetsNisab ? netZakatableWealth * zakatRate : 0;
  const monthlyPacing = annualZakatDue / 12;

  const handleCopySummary = () => {
    const text = `Zakat Calculation (${settings.selectedYear}):\n` +
      `Cash: $${cashVal.toLocaleString()}\n` +
      `Investments (Brokerage): $${invVal.toLocaleString()}\n` +
      (settings.includeRetirement ? `Retirement: $${retVal.toLocaleString()}\n` : '') +
      `Liabilities: -$${liabVal.toLocaleString()}\n` +
      `Net Zakatable Wealth: $${netZakatableWealth.toLocaleString()}\n` +
      `Rate: ${settings.rateType === 'solar' ? '2.577% (Solar)' : '2.50% (Hijri)'}\n` +
      `Annual Zakat Due: $${annualZakatDue.toFixed(2)}\n` +
      `Monthly Pacing: $${monthlyPacing.toFixed(2)}/mo`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleResetToSynced = () => {
    const reset = {
      ...settings,
      customCash: null,
      customInvestments: null,
      customRetirement: null,
      customLiabilities: null,
      additionalGold: 0,
      additionalBusiness: 0,
    };
    setSettings(reset);
    saveZakatSettings(reset);
  };

  return (
    <div key="zakat_calculator_card" className={clsx("w-full h-full flex flex-col justify-between select-text min-w-0", padding)}>
      {/* Top Header */}
      <div className={clsx(
        "flex items-center justify-between gap-2 shrink-0 min-w-0",
        isH1 ? "pb-0.5" : clsx("border-b border-[#27272A]/80", (isH2 || (isH3 && isCompact)) ? "pb-1.5" : isH3 ? "pb-2" : "pb-2.5")
      )}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className={clsx(
            "rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0",
            (isH1 || (isH3 && isCompact)) ? "w-6 h-6" : "w-8 h-8"
          )}>
            <Calculator className={clsx("text-emerald-400", isH1 ? "w-3.5 h-3.5" : "w-4 h-4")} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className={getCardHeaderTitleClass(cardHeight)}>Zakat Obligation Calculator</h2>
              <span className="hidden @card-std:inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                {settings.rateType === 'solar' ? '2.577%' : '2.5%'}
              </span>
            </div>
            {!isH1 && !(isH3 && isCompact) && !isH2 && (
              <p className={clsx("hidden @card-wide:block text-xs mt-0.5 truncate", THEME.textSecondary)}>
                Calculated automatically from tracked Net Worth: Cash (${(cashVal / 1000).toFixed(1)}k) + Investments (${(invVal / 1000).toFixed(1)}k){settings.includeRetirement ? ` + Retirement ($${(retVal / 1000).toFixed(1)}k)` : ''} - Liabilities (${(liabVal / 1000).toFixed(1)}k)
              </p>
            )}
          </div>
        </div>

        {/* Quick controls (hidden at H1 to prevent overflow on narrow cards) */}
        {!isH1 && (
          <div className="flex items-center gap-1 shrink-0 max-w-full overflow-x-auto no-scrollbar">
            {/* Rate toggle: Lunar vs Solar */}
            <SegmentedPillControl
              options={[
                {
                  id: 'lunar' as const,
                  label: 'Hijri (2.50%)',
                  shortLabel: 'Hijri',
                  title: 'Hijri/Lunar calendar rate (2.50%)',
                },
                {
                  id: 'solar' as const,
                  label: 'Solar (2.577%)',
                  shortLabel: 'Solar',
                  title: 'Gregorian/Solar calendar rate (2.577% adjusted)',
                },
              ]}
              value={settings.rateType}
              onChange={(val) => updateSetting('rateType', val)}
              tone="emerald"
              ariaLabel="Zakat calendar rate"
            />

            {/* Reset button */}
            <button
              type="button"
              onClick={handleResetToSynced}
              className="hidden @card-std:inline-flex p-1.5 rounded-lg border border-[#27272A] text-[#A1A1AA] hover:text-white hover:bg-[#27272A] transition-colors cursor-pointer shrink-0"
              title="Reset to tracked portfolio values"
              aria-label="Reset to tracked portfolio values"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            {/* Copy summary */}
            <button
              type="button"
              onClick={handleCopySummary}
              className="hidden @card-std:flex items-center gap-1 px-2 py-1 rounded-lg border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#27272A] transition-colors cursor-pointer shrink-0"
              title="Copy Zakat summary to clipboard"
              aria-label="Copy Zakat summary to clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden @card-wide:inline">{copied ? 'Copied' : 'Export'}</span>
            </button>
          </div>
        )}
      </div>

      {isH1 ? (
        /* Height 1 compact mode */
        <CardMetricStrip
          className="my-auto"
          divided
          compact
          items={[
            { id: 'base', label: 'Zakatable', value: `$${(netZakatableWealth / 1000).toFixed(1)}k`, valueClassName: 'text-[var(--pf-ink)]' },
            { id: 'due', label: 'Zakat Due', value: `$${annualZakatDue.toFixed(0)}`, valueClassName: 'text-emerald-400' },
            { id: 'mo', label: 'Monthly', value: `$${monthlyPacing.toFixed(0)}/mo`, valueClassName: 'text-[var(--pf-ink)]' },
          ]}
        />
      ) : isH2 ? (
        /* Compact H2 Height Layout */
        <div className="grid grid-cols-1 @card-wide:grid-cols-12 gap-2.5 py-1.5 flex-1 min-h-0 items-center min-w-0">
          <div className="hidden @card-wide:grid @card-wide:col-span-7 grid-cols-2 gap-2 min-w-0">
            <div className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A] min-w-0 gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                <span className="text-xs font-medium text-[#F4F4F5] truncate">Cash Balances</span>
              </div>
              <span className="text-xs font-semibold text-white shrink-0 tabular-nums">${(cashVal / 1000).toFixed(1)}k</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A] min-w-0 gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-xs font-medium text-[#F4F4F5] truncate">Investments</span>
              </div>
              <span className="text-xs font-semibold text-white shrink-0 tabular-nums">${(invVal / 1000).toFixed(1)}k</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A] min-w-0 gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={clsx("w-2 h-2 rounded-full shrink-0", settings.includeRetirement ? "bg-purple-400" : "bg-zinc-600")} />
                <span className="text-xs font-medium text-[#F4F4F5] truncate">Retirement</span>
              </div>
              <button
                type="button"
                onClick={() => updateSetting('includeRetirement', !settings.includeRetirement)}
                className={clsx(
                  "text-[10px] px-1.5 py-0.5 rounded font-medium border transition-colors shrink-0 cursor-pointer",
                  settings.includeRetirement
                    ? "bg-purple-500/20 text-purple-300 border-purple-500/30"
                    : "bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white"
                )}
              >
                {settings.includeRetirement ? `$${(retVal / 1000).toFixed(0)}k` : 'Exempt'}
              </button>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-rose-500/5 border border-rose-500/20 min-w-0 gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                <span className="text-xs font-medium text-rose-300 truncate">Liabilities</span>
              </div>
              <span className="text-xs font-semibold text-rose-400 shrink-0 tabular-nums">-${(liabVal / 1000).toFixed(1)}k</span>
            </div>
          </div>
          <div className="col-span-1 @card-wide:col-span-5 bg-[#18181B] rounded-xl border border-[#27272A] p-2.5 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <span className="text-[10px] text-[#A1A1AA] block uppercase font-medium truncate">Annual Zakat Due</span>
              <div className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-emerald-400")}>
                <CurrencyDisplay value={annualZakatDue} animate compactLargeOnMobile={false} centsClassName="opacity-90" />
              </div>
              <span className="text-[10px] text-[#A1A1AA] block mt-0.5 truncate tabular-nums">
                Base: ${(netZakatableWealth / 1000).toFixed(1)}k
              </span>
            </div>
            <div className="text-right shrink-0 min-w-0">
              <span className="text-[10px] text-[#A1A1AA] block truncate">Monthly</span>
              <span className="text-xs @card-std:text-sm font-bold text-white tabular-nums whitespace-nowrap">${monthlyPacing.toFixed(0)}/mo</span>
            </div>
          </div>
        </div>
      ) : (
        /* Standard Height (H3, H4) */
        <div className={clsx(
          "grid grid-cols-1 @card-wide:grid-cols-12 flex-1 min-h-0 overflow-hidden min-w-0",
          isH3 && isCompact ? "gap-2 py-1" : isH3 ? "gap-2.5 py-1" : "gap-3 py-1.5"
        )}>
          {/* Left Column: Interactive Asset & Liability Line Items (shown at @card-wide; narrow uses unified Right Panel) */}
          <div className={clsx("hidden @card-wide:flex @card-wide:col-span-7 flex-col justify-between min-h-0 min-w-0", isH3 ? "space-y-1" : "space-y-2.5")}>
            <div className="min-w-0">
              <div className={clsx("flex items-center justify-between gap-2 min-w-0", isH3 ? "mb-1" : "mb-1.5")}>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] truncate">
                  Tracked Assets &amp; Deductible Liabilities
                </span>
                <span className="text-[11px] text-emerald-400 shrink-0 whitespace-nowrap">
                  Live Synced
                </span>
              </div>

              {/* Line items table / stack */}
              <div className={clsx(isH3 && isCompact ? "space-y-1" : isH3 ? "space-y-1.5" : "space-y-2")}>
                {/* 1. Cash & Checking/Savings */}
                <div className={clsx("flex items-center justify-between gap-2 rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", isH3 ? "px-2 py-1.5" : "p-2")}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F4F4F5] truncate">Cash &amp; Bank Balances</div>
                      {!isH3 && <div className="text-[10px] text-[#A1A1AA] truncate">Liquid depository &amp; cash balances</div>}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-white shrink-0 tabular-nums">
                    ${cashVal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {/* 2. Taxable Brokerage Investments */}
                <div className={clsx("flex items-center justify-between gap-2 rounded-xl bg-[#18181B] border border-[#27272A] min-w-0", isH3 ? "px-2 py-1.5" : "p-2")}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F4F4F5] truncate">Taxable Investments (Brokerage)</div>
                      {!isH3 && <div className="text-[10px] text-[#A1A1AA] truncate">Connected taxable brokerage &amp; equity portfolios</div>}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-white shrink-0 tabular-nums">
                    ${invVal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {/* 3. Retirement Accounts (Optional Toggle) */}
                <div className={clsx(
                  "flex items-center justify-between gap-2 rounded-xl border transition-all min-w-0",
                  isH3 ? "px-2 py-1.5" : "p-2",
                  settings.includeRetirement
                    ? "bg-[#18181B] border-purple-500/40"
                    : "bg-[#18181B]/60 border-[#27272A]"
                )}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className={clsx("w-2 h-2 rounded-full shrink-0", settings.includeRetirement ? "bg-purple-400" : "bg-zinc-600")} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={clsx("text-xs font-medium truncate", settings.includeRetirement ? "text-[#F4F4F5]" : "text-[#A1A1AA]")}>
                          Retirement Accounts (401k / IRA)
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 shrink-0">
                          {settings.includeRetirement ? 'Included' : 'Exempt'}
                        </span>
                      </div>
                      {!isH3 && (
                        <div className="text-[10px] text-[#71717A] truncate">
                          Traditional 401(k) + Roth IRAs (${retVal.toLocaleString()})
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={clsx("text-xs font-semibold tabular-nums", settings.includeRetirement ? "text-purple-300" : "text-zinc-500 line-through")}>
                      ${retVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateSetting('includeRetirement', !settings.includeRetirement)}
                      className={clsx(
                        "text-[10px] px-2 py-0.5 rounded font-medium border transition-colors cursor-pointer",
                        settings.includeRetirement
                          ? "bg-purple-500/20 text-purple-300 border-purple-500/30"
                          : "bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white"
                      )}
                    >
                      {settings.includeRetirement ? 'Exclude' : 'Include'}
                    </button>
                  </div>
                </div>

                {/* 4. Deductible Current Liabilities */}
                <div className={clsx("flex items-center justify-between gap-2 rounded-xl bg-rose-500/5 border border-rose-500/20 min-w-0", isH3 ? "px-2 py-1.5" : "p-2")}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-rose-300 truncate">Deductible Liabilities</div>
                      {!isH3 && <div className="text-[10px] text-[#A1A1AA] truncate">Credit Card Balances (Immediate Due Debts)</div>}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-rose-400 shrink-0 tabular-nums">
                    -${liabVal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Fiqh Exemption Guideline Note */}
            <div className="text-[10.5px] text-[#A1A1AA] flex items-center gap-1.5 leading-snug min-w-0">
              <Info className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">Jurisprudence Standard: Primary residence, rental real estate &amp; vehicles are exempt.</span>
            </div>
          </div>

          {/* Right Column: Calculation Summary & Obligation Breakdown */}
          <div className={clsx(
            "col-span-1 @card-wide:col-span-5 bg-[#18181B] rounded-2xl border border-[#27272A] flex flex-col justify-between min-h-0 min-w-0",
            isH3 && isCompact ? "p-2" : isH3 ? "p-2.5" : "p-3"
          )}>
            <div className="min-w-0">
              <div className={clsx("flex items-center justify-between gap-2 border-b border-[#27272A] min-w-0", isH3 && isCompact ? "pb-1" : isH3 ? "pb-1.5" : "pb-2.5")}>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#A1A1AA] block uppercase font-medium truncate">Annual Zakat Due</span>
                  <div className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-emerald-400", !isH3 && "mt-0.5")}>
                    <CurrencyDisplay value={annualZakatDue} animate compactLargeOnMobile={false} centsClassName="opacity-90" />
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 block whitespace-nowrap">
                    {meetsNisab ? 'Due' : 'Exempt'}
                  </span>
                  <span className="text-[10px] text-[#A1A1AA] mt-0.5 block tabular-nums">
                    {(zakatRate * 100).toFixed(2)}%
                  </span>
                </div>
              </div>

              {/* Formula Step-by-Step Breakdown */}
              <div className={clsx(
                "text-xs border-b border-[#27272A] min-w-0",
                isH3 && isCompact ? "py-1 space-y-0.5 text-[11px]" : isH3 ? "py-1.5 space-y-1" : "py-2 space-y-1.5"
              )}>
                <div className="flex justify-between items-center gap-2 text-[#A1A1AA] min-w-0">
                  <span className="truncate">Liquid Cash:</span>
                  <span className="font-medium text-white shrink-0 tabular-nums">${cashVal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center gap-2 text-[#A1A1AA] min-w-0">
                  <span className="truncate">Investments:</span>
                  <span className="font-medium text-white shrink-0 tabular-nums">+${invVal.toLocaleString()}</span>
                </div>
                {settings.includeRetirement && (
                  <div className="flex justify-between items-center gap-2 text-[#A1A1AA] min-w-0">
                    <span className="truncate">Retirement:</span>
                    <span className="font-medium text-purple-400 shrink-0 tabular-nums">+${retVal.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between items-center gap-2 text-[#A1A1AA] min-w-0">
                  <span className="truncate">Liabilities:</span>
                  <span className="font-medium text-rose-400 shrink-0 tabular-nums">-${liabVal.toLocaleString()}</span>
                </div>
                <div className={clsx("border-t border-[#27272A] flex justify-between items-center gap-2 font-semibold text-white min-w-0", isH3 ? "pt-0.5" : "pt-1")}>
                  <span className="truncate">Net Base:</span>
                  <span className="text-emerald-400 shrink-0 tabular-nums">${netZakatableWealth.toLocaleString()}</span>
                </div>
              </div>

              {/* Nisab Comparison */}
              <div className={clsx("min-w-0", isH3 && isCompact ? "py-1" : isH3 ? "py-1.5 space-y-1" : "py-2 space-y-1.5")}>
                <div className="flex items-center justify-between text-xs gap-1.5 min-w-0">
                  <span className="text-[#A1A1AA] truncate">Nisab:</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateSetting('nisabStandard', 'gold')}
                      className={clsx(
                        "text-[10px] px-1.5 py-0.5 rounded border transition-colors cursor-pointer whitespace-nowrap",
                        settings.nisabStandard === 'gold'
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                          : "text-[#A1A1AA] border-[#27272A]"
                      )}
                    >
                      Gold<span className="hidden @card-std:inline"> ($7.1k)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSetting('nisabStandard', 'silver')}
                      className={clsx(
                        "text-[10px] px-1.5 py-0.5 rounded border transition-colors cursor-pointer whitespace-nowrap",
                        settings.nisabStandard === 'silver'
                          ? "bg-slate-400/20 text-slate-300 border-slate-400/40"
                          : "text-[#A1A1AA] border-[#27272A]"
                      )}
                    >
                      Silver<span className="hidden @card-std:inline"> ($625)</span>
                    </button>
                  </div>
                </div>

                {!isH3 && (
                  <div className="bg-[#0A0A0A] p-2 rounded-xl border border-[#27272A] text-xs space-y-1">
                    <div className="flex justify-between gap-2 text-[11px] min-w-0">
                      <span className="text-[#A1A1AA] truncate">vs. Nisab:</span>
                      <span className="font-semibold text-emerald-400 shrink-0 tabular-nums">
                        {nisabThreshold > 0 ? (netZakatableWealth / nisabThreshold).toFixed(1) : '0.0'}x
                      </span>
                    </div>
                    <CardProgressBar
                      pct={Math.min(100, nisabThreshold > 0 ? (netZakatableWealth / nisabThreshold) * 100 : 0)}
                      color="var(--pf-pos)"
                      size="micro"
                      ariaLabel="Net zakatable wealth versus Nisab threshold"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Pacing recommendation */}
            <div className={clsx("border-t border-[#27272A] flex items-center justify-between gap-2 text-xs min-w-0", isH3 && isCompact ? "pt-1" : "pt-1.5")}>
              <span className="text-[#A1A1AA] truncate">Monthly Pacing:</span>
              <span className="font-bold text-white text-xs @card-std:text-sm shrink-0 tabular-nums whitespace-nowrap">
                ${monthlyPacing.toFixed(0)}<span className="text-[11px] text-[#A1A1AA] font-normal">/mo</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Footer information (hidden at H1) */}
      {!isH1 && (
        <div className={clsx(
          "border-t border-[#27272A]/80 flex items-center justify-between text-[11px] text-[#A1A1AA] gap-2 shrink-0 min-w-0",
          (isH2 || (isH3 && isCompact)) ? "pt-1" : "pt-2"
        )}>
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="shrink-0 hidden @card-std:inline">Formula:</span>
            <strong className="truncate min-w-0 text-zinc-300 font-medium tabular-nums">
              {settings.rateType === 'solar' ? '2.577%' : '2.5%'} × ${(netZakatableWealth / 1000).toFixed(1)}k = ${annualZakatDue.toFixed(0)}
            </strong>
          </div>
          <div className="text-[#71717A] hidden @card-wide:block shrink-0 whitespace-nowrap">
            Auto-updated
          </div>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 6. Distribution & Allocation Planner Card (zakat_distribution_planner)
// ========================================================
export const ZakatDistributionPlannerCard: React.FC<CardProps> = ({
  cardHeight,
  cardWidth,
  layoutDensity,
  THEME,
  cashTotal,
  investmentsTotal,
  retirementTotal,
  liabilitiesTotal,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isWide = cardWidth === 'large';
  const isCompact = normalizeDensity(layoutDensity) === 'compact';

  const [settings, setSettings] = useZakatSettings();
  const [paymentInput, setPaymentInput] = useState<string>('');

  const defaultCash = cashTotal ?? APP_DATA.cash;
  const defaultInv = investmentsTotal ?? APP_DATA.investments;
  const defaultRet = retirementTotal ?? APP_DATA.retirement;
  const defaultLiab = liabilitiesTotal ?? APP_DATA.liabilities;

  const baseWealth = Math.max(
    0,
    (settings.customCash ?? defaultCash) +
    (settings.customInvestments ?? defaultInv) +
    (settings.includeRetirement ? (settings.customRetirement ?? defaultRet) : 0) +
    settings.additionalGold +
    settings.additionalBusiness -
    (settings.customLiabilities ?? defaultLiab)
  );

  const nisabValue = settings.nisabStandard === 'gold' ? APP_DATA.goldNisabValue : APP_DATA.silverNisabValue;
  const rate = settings.rateType === 'solar' ? 0.02577 : 0.025;
  const annualObligation = baseWealth >= nisabValue ? baseWealth * rate : 0;
  const paid = settings.paidAmount;
  const remaining = Math.max(0, annualObligation - paid);

  // Recommended Islamic distribution categories (8 Eligible Asnaf categories grouped)
  const categories = [
    { id: 'poor', name: 'The Poor & Destitute (Fuqara & Masakin)', pct: 40, color: '#10B981', amount: annualObligation * 0.40 },
    { id: 'relief', name: 'Disaster & Humanitarian Emergency Relief', pct: 25, color: '#06B6D4', amount: annualObligation * 0.25 },
    { id: 'education', name: 'Student Education & Scholarships', pct: 20, color: '#8B5CF6', amount: annualObligation * 0.20 },
    { id: 'orphans', name: 'Orphans & Vulnerable Families Care', pct: 15, color: '#F59E0B', amount: annualObligation * 0.15 },
  ];

  const handleRecordPayment = () => {
    const val = parseFloat(paymentInput);
    if (!isNaN(val) && val > 0) {
      const updatedPaid = settings.paidAmount + val;
      const updated = { ...settings, paidAmount: updatedPaid };
      setSettings(updated);
      saveZakatSettings(updated);
      setPaymentInput('');
    }
  };

  const handleResetPaid = () => {
    const updated = { ...settings, paidAmount: 0 };
    setSettings(updated);
    saveZakatSettings(updated);
  };

  const hideSubtitle = isH1 || isH2 || (isCompact && !isWide);

  return (
    <div key="zakat_distribution_planner" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header */}
      <div className={clsx(
        "flex items-center justify-between gap-2 shrink-0 min-w-0",
        isH1 ? "pb-0.5" : clsx("border-b border-[var(--pf-border)]", isH2 || isCompact ? "pb-1.5" : "pb-2")
      )}>
        <div className="flex items-center gap-2 min-w-0">
          <div className={clsx(
            "rounded-full bg-[var(--pf-pos-bg)] flex items-center justify-center shrink-0",
            isH1 || isH2 || isCompact ? "w-6 h-6" : "w-7 h-7"
          )}>
            <HeartHandshake className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
          </div>
          <div className="min-w-0">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>
              Distribution &amp; Fiqh Allocation
            </h2>
            {!hideSubtitle && (
              <p className={clsx("text-xs truncate", THEME.textSecondary)}>
                Suggested allocation across eligible beneficiary categories
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden @card-narrow:inline-flex text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full bg-[var(--pf-tone-emerald-bg)] text-[var(--pf-tone-emerald-ink)] font-medium border border-[var(--pf-tone-emerald-border)] shrink-0 whitespace-nowrap tabular-nums">
            ${paid.toLocaleString()}<span className="hidden @card-std:inline"> Paid</span> / ${annualObligation.toFixed(0)}
          </span>
        </div>
      </div>

      {isH1 ? (
        <CardMetricStrip
          className="my-auto"
          divided
          compact
          items={[
            { id: 'rem', label: 'Remaining', value: `$${remaining.toFixed(0)}`, valueClassName: 'text-[var(--pf-ochre-ink)]' },
            { id: 'mo', label: 'Monthly Goal', value: `$${(annualObligation / 12).toFixed(0)}/mo`, valueClassName: 'text-[var(--pf-pos-ink)]' },
          ]}
        />
      ) : isH2 ? (
        /* Compact H2 layout: 2x2 category pills + single-line inline payment logger */
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 py-1.5 overflow-hidden">
          <div className="grid grid-cols-2 gap-1.5 min-w-0">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="rounded-lg bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] px-2 py-1 flex items-center justify-between text-[11px] min-w-0"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="text-[var(--pf-ink-sec)] font-medium truncate">{cat.name}</span>
                </div>
                <span className="font-semibold text-[var(--pf-ink)] shrink-0 ml-1.5 tabular-nums">${cat.amount.toFixed(0)}</span>
              </div>
            ))}
          </div>

          <div className="bg-[var(--pf-surface-alt)]/55 px-2 py-1.5 rounded-lg border border-[var(--pf-border)] flex items-center gap-1.5 min-w-0 shrink-0">
            <div className="relative flex-1 min-w-0">
              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-[var(--pf-ink-muted)]">$</span>
              <input
                type="number"
                aria-label="Zakat amount paid"
                value={paymentInput}
                onChange={(e) => setPaymentInput(e.target.value)}
                placeholder="Log Zakat paid"
                className="w-full pl-5 pr-2 py-1 text-xs bg-[var(--pf-canvas)] border border-[var(--pf-border-strong)] rounded-md text-[var(--pf-ink)] placeholder-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-pos)]"
              />
            </div>
            <button
              type="button"
              onClick={handleRecordPayment}
              className="px-2.5 py-1 bg-[var(--pf-tone-emerald-bg)] border border-[var(--pf-tone-emerald-border)] text-[var(--pf-tone-emerald-ink)] text-xs font-semibold rounded-md hover:brightness-110 transition-all shrink-0 cursor-pointer"
            >
              Log
            </button>
            <span className="text-[10.5px] font-semibold text-[var(--pf-ochre-ink)] tabular-nums shrink-0 whitespace-nowrap">
              ${remaining.toFixed(0)} left
            </span>
          </div>
        </div>
      ) : (
        <div className="grid gap-2 @card-wide:gap-3 py-1.5 flex-1 min-h-0 overflow-hidden grid-cols-1 @card-wide:grid-cols-2">
          {/* Category List: 2x2 when stacked below @card-wide so Payment Logger always fits */}
          <div className="grid grid-cols-2 @card-wide:grid-cols-1 gap-1.5 @card-wide:gap-2 content-center min-w-0">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="rounded-lg bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] px-2.5 py-1.5 xl:p-2 flex items-center justify-between text-xs min-w-0"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="text-[var(--pf-ink)] font-medium truncate">{cat.name}</span>
                </div>
                <div className="text-right shrink-0 ml-1.5 tabular-nums">
                  <span className="font-semibold text-[var(--pf-ink)]">${cat.amount.toFixed(0)}</span>
                  <span className={clsx("text-[10px] text-[var(--pf-ink-muted)] ml-1", isWide ? "hidden md:inline" : "hidden xl:inline")}>({cat.pct}%)</span>
                </div>
              </div>
            ))}
          </div>

          {/* Payment logger & pacing */}
          <div className="bg-[var(--pf-surface-alt)]/55 p-2.5 xl:p-3 rounded-lg border border-[var(--pf-border)] flex flex-col justify-between gap-2 min-w-0">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--pf-ink)] truncate">Log Zakat Distribution</span>
                <span className={clsx(
                  "text-[11px] font-semibold text-[var(--pf-ochre-ink)] tabular-nums shrink-0",
                  isWide ? "md:hidden" : "xl:hidden"
                )}>
                  ${remaining.toFixed(2)} left
                </span>
              </div>
              <p className={clsx(
                "text-[11px] text-[var(--pf-ink-muted)] mt-0.5",
                isWide ? "hidden md:block" : "hidden xl:block"
              )}>
                Track donations made towards your {settings.selectedYear} annual obligation.
              </p>

              <div className={clsx("flex items-center gap-2 mt-1.5", isWide ? "md:mt-3" : "xl:mt-3")}>
                <div className="relative flex-1 min-w-0">
                  <span className="absolute left-2.5 top-1.5 text-xs text-[var(--pf-ink-muted)]">$</span>
                  <input
                    type="number"
                    aria-label="Zakat amount paid"
                    value={paymentInput}
                    onChange={(e) => setPaymentInput(e.target.value)}
                    placeholder="Amount paid"
                    className="w-full pl-6 pr-3 py-1.5 text-xs bg-[var(--pf-canvas)] border border-[var(--pf-border-strong)] rounded-lg text-[var(--pf-ink)] placeholder-[var(--pf-ink-muted)] focus:outline-none focus:border-[var(--pf-pos)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleRecordPayment}
                  className="px-3 py-1.5 bg-[var(--pf-tone-emerald-bg)] border border-[var(--pf-tone-emerald-border)] text-[var(--pf-tone-emerald-ink)] text-xs font-semibold rounded-lg hover:brightness-110 transition-all shrink-0 cursor-pointer"
                >
                  Log
                </button>
              </div>
            </div>

            <div className={clsx(
              "pt-2 border-t border-[var(--pf-border)] items-center justify-between text-xs",
              isWide ? "hidden md:flex" : "hidden xl:flex"
            )}>
              <span className="text-[var(--pf-ink-muted)]">Remaining to Disburse:</span>
              <span className="font-semibold text-[var(--pf-ochre-ink)] tabular-nums">${remaining.toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Footer (hidden at H1) */}
      {!isH1 && (
        <div className={clsx(
          "border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[11px] text-[var(--pf-ink-muted)] shrink-0 min-w-0",
          isH2 || isCompact ? "pt-1.5" : "pt-2"
        )}>
          <span className="truncate">8 Beneficiary categories defined in Surah At-Tawbah 9:60</span>
          <button
            type="button"
            onClick={handleResetPaid}
            className="text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] text-[10px] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            Reset log
          </button>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 7. Zakatable vs. Exempt Assets Chart Card (zakat_asset_breakdown_chart)
// ========================================================
export const ZakatAssetBreakdownChartCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  THEME,
  cashTotal,
  investmentsTotal,
  retirementTotal,
  liabilitiesTotal,
  isMobile,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;
  const isH2 = cardHeight === 2;
  const isMobileEffective = Boolean(isMobile ?? (typeof window !== 'undefined' ? window.innerWidth < 768 : false));

  const [settings] = useZakatSettings();
  const zakatPieContainerRef = useRef<HTMLDivElement | null>(null);
  const {
    activeId: hoveredAsset,
    markTouch,
    handleEnter,
    handleLeave,
    handleClick,
  } = usePieSliceInteraction(zakatPieContainerRef);

  const defaultCash = cashTotal ?? APP_DATA.cash;
  const defaultInv = investmentsTotal ?? APP_DATA.investments;
  const defaultRet = retirementTotal ?? APP_DATA.retirement;
  const defaultLiab = liabilitiesTotal ?? APP_DATA.liabilities;

  const cashVal = settings.customCash ?? defaultCash;
  const invVal = settings.customInvestments ?? defaultInv;
  const retVal = settings.customRetirement ?? defaultRet;
  const liabVal = settings.customLiabilities ?? defaultLiab;

  // Asset composition breakdown (liabilities shown separately as a deduction, not as a positive asset slice)
  const pieData = [
    { name: 'Liquid Cash', value: cashVal, color: '#3B82F6', status: 'Zakatable' },
    { name: 'Investments', value: invVal, color: '#10B981', status: 'Zakatable' },
    ...(settings.includeRetirement
      ? [{ name: 'Retirement (Included)', value: retVal, color: '#8B5CF6', status: 'Zakatable' }]
      : [{ name: 'Retirement (Exempt)', value: retVal, color: '#6B7280', status: 'Exempt' }]),
  ];
  const activePieData = pieData.filter((d) => d.value > 0);
  const safePieData = activePieData.length > 0
    ? activePieData
    : [{ name: 'No Zakatable Assets', value: 1, color: '#27272A', status: 'Exempt' }];

  const totalZakatable = Math.max(0, cashVal + invVal + (settings.includeRetirement ? retVal : 0) + settings.additionalGold + settings.additionalBusiness - liabVal);
  const nisabValue = settings.nisabStandard === 'gold' ? APP_DATA.goldNisabValue : APP_DATA.silverNisabValue;
  const zakatRate = settings.rateType === 'solar' ? 0.02577 : 0.025;
  const annualObligation = totalZakatable >= nisabValue ? totalZakatable * zakatRate : 0;

  return (
    <div
      ref={zakatPieContainerRef}
      onTouchStartCapture={markTouch}
      key="zakat_asset_breakdown_chart"
      className={clsx("w-full h-full flex flex-col justify-between min-h-0 overflow-hidden select-text", padding)}
    >
      {/* Header */}
      <div className={clsx("flex items-center justify-between gap-2 shrink-0 min-w-0", !isH1 && "pb-1.5 border-b border-[var(--pf-border)]")}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CardIconBadge height={cardHeight}>
            <PieIcon className="w-3.5 h-3.5" />
          </CardIconBadge>
          <div className="min-w-0 flex-1">
            <h2 className={getCardHeaderTitleClass(cardHeight)}>Zakatable Asset Composition</h2>
            {!isH1 && !isH2 && (
              <p className={clsx("text-xs truncate", THEME.textSecondary)}>
                Proportion of liquid wealth subject to {settings.rateType === 'solar' ? '2.577%' : '2.5%'} Zakat
              </p>
            )}
          </div>
        </div>
        <span className="hidden @card-narrow:inline-flex text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-[var(--pf-tone-emerald-bg)] text-[var(--pf-tone-emerald-ink)] font-medium border border-[var(--pf-tone-emerald-border)] shrink-0 tabular-nums whitespace-nowrap">
          ${(totalZakatable / 1000).toFixed(1)}k<span className="hidden @card-std:inline"> Base</span>
        </span>
      </div>

      {isH1 ? (
        <div className="w-full flex flex-col justify-between my-auto gap-1 min-w-0">
          <CardMetricStrip
            divided
            compact
            items={[
              { id: 'cash', label: 'Cash', value: `$${(cashVal / 1000).toFixed(1)}k`, valueClassName: 'text-[var(--pf-ink)]' },
              { id: 'inv', label: 'Brokerage', value: `$${(invVal / 1000).toFixed(1)}k`, valueClassName: 'text-[var(--pf-ink)]' },
              { id: 'liab', label: 'Liab', value: `-$${(liabVal / 1000).toFixed(1)}k`, valueClassName: 'text-[var(--pf-neg-ink)]' },
            ]}
          />
          {/* Horizontal segmented bar */}
          <CardSegmentedBar
            size="micro"
            items={(() => {
              const total = pieData.reduce((acc, curr) => acc + curr.value, 0);
              return pieData.map((entry) => {
                const pct = total > 0 ? (entry.value / total) * 100 : 0;
                return {
                  id: entry.name,
                  pct,
                  color: entry.color,
                  title: `${entry.name}: $${entry.value.toLocaleString()} (${pct.toFixed(0)}%)`,
                };
              });
            })()}
            ariaLabel="Zakatable asset composition"
          />
        </div>
      ) : isMobileEffective ? (
        /* MOBILE VIEW: Unified Interactive Donut + Hairline Legend (including restored Liabilities Offset) */
        (() => {
          const totalPieVal = safePieData.reduce((acc, d) => acc + d.value, 0);
          const hoveredSlice = hoveredAsset ? safePieData.find((d) => d.name === hoveredAsset) : null;
          return (
            <div className="flex flex-col w-full gap-2 pt-1 min-w-0">
              <div className={clsx('w-full relative flex items-center justify-center shrink-0', isH2 ? 'h-[126px]' : 'h-[144px]')}>
                <div className="absolute inset-0">
                  <ResponsiveContainer width="100%" height="100%" debounce={60}>
                    <PieChart accessibilityLayer={false} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
                      <Pie
                        isAnimationActive={false}
                        rootTabIndex={-1}
                        data={safePieData}
                        cx="50%"
                        cy="50%"
                        innerRadius="62%"
                        outerRadius="84%"
                        paddingAngle={safePieData.length > 1 ? 2.5 : 0}
                        dataKey="value"
                        nameKey="name"
                        stroke="none"
                        shape={(sectorProps: any) => {
                          const isSliceActive = Boolean(hoveredAsset && sectorProps?.name === hoveredAsset);
                          const isDimmed = Boolean(hoveredAsset && !isSliceActive);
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
                              stroke={isSliceActive ? 'rgba(255,255,255,0.72)' : 'none'}
                              strokeWidth={isSliceActive ? 1.5 : 0}
                              className="pf-donut-slice"
                              style={{
                                transformOrigin: `${cx}px ${cy}px`,
                                transform: isSliceActive ? 'scale(1.05)' : 'scale(1)',
                                cursor: 'pointer',
                              }}
                            />
                          );
                        }}
                        onMouseEnter={(data: any) => {
                          if (data && data.name != null) handleEnter(String(data.name));
                        }}
                        onMouseLeave={handleLeave}
                        onClick={(data: any) => {
                          const name = data?.name;
                          if (name) handleClick(String(name));
                        }}
                      >
                        {safePieData.map((entry, index) => (
                          <Cell key={`mob-zakat-cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="pointer-events-none flex flex-col items-center justify-center text-center px-2 max-w-[96px]">
                  <span
                    className="pf-donut-center-label font-semibold uppercase truncate max-w-full"
                    style={{ color: hoveredSlice ? hoveredSlice.color : 'var(--pf-ink-muted)' }}
                  >
                    {hoveredSlice ? hoveredSlice.name : `${(zakatRate * 100).toFixed(zakatRate === 0.025 ? 1 : 3)}% Zakat`}
                  </span>
                  <span className={clsx('pf-donut-center-value font-bold tabular-nums mt-0.5 truncate max-w-full', hoveredSlice ? 'text-[var(--pf-ink)]' : 'text-[var(--pf-pos-ink)]')}>
                    ${Math.round(hoveredSlice ? hoveredSlice.value : annualObligation).toLocaleString()}
                  </span>
                  <span className="pf-donut-center-sub text-[var(--pf-ink-sec)] tabular-nums mt-0.5 truncate max-w-full">
                    {hoveredSlice && totalPieVal > 0
                      ? `${Math.round((hoveredSlice.value / totalPieVal) * 100)}% gross`
                      : 'Annual due'}
                  </span>
                </div>
              </div>

              {/* Theme-Aware Hairline Legend + Restored Liabilities Offset */}
              <div className="w-full border-t border-[var(--pf-border)] pt-1.5 divide-y divide-[var(--pf-border)]">
                {pieData.map((entry) => {
                  const pct = totalPieVal > 0 ? Math.round((entry.value / totalPieVal) * 100) : 0;
                  const isActive = hoveredAsset === entry.name;
                  const isDimmed = hoveredAsset !== null && !isActive;
                  return (
                    <button
                      key={entry.name}
                      type="button"
                      aria-pressed={isActive}
                      onMouseEnter={() => handleEnter(entry.name)}
                      onMouseLeave={handleLeave}
                      onClick={() => handleClick(entry.name)}
                      className={clsx(
                        'w-full flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-md text-left transition-colors cursor-pointer min-w-0',
                        isActive ? 'bg-[var(--pf-active-bg)]' : 'hover:bg-[var(--pf-surface-alt)]/50',
                        isDimmed && 'opacity-45'
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                        <span className="text-xs font-medium text-[var(--pf-ink)] truncate">{entry.name}</span>
                      </span>
                      <span className="flex items-center gap-1.5 text-xs tabular-nums shrink-0">
                        <span className="font-semibold text-[var(--pf-ink)]">${entry.value.toLocaleString()}</span>
                        <span className="text-[11px] text-[var(--pf-ink-muted)] w-8 text-right">{pct}%</span>
                      </span>
                    </button>
                  );
                })}
                <div className="flex items-center justify-between gap-2 px-1.5 py-1.5 text-xs min-w-0">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0 bg-[var(--pf-neg)]" />
                    <span className="font-medium text-[var(--pf-neg-ink)] truncate">Liabilities Offset</span>
                  </span>
                  <span className="font-semibold text-[var(--pf-neg-ink)] tabular-nums shrink-0">
                    -${liabVal.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        /* NON-MOBILE VIEW: Categories on LEFT (Single Column) + Classic Recharts Donut Pie Chart on RIGHT */
        (() => {
          const totalPieVal = safePieData.reduce((acc, d) => acc + d.value, 0);
          const hoveredSlice = hoveredAsset ? safePieData.find((d) => d.name === hoveredAsset) : null;
          return (
            <div className="flex flex-row items-center justify-between gap-4 py-2 flex-1 min-h-0 overflow-hidden w-full">
              {/* Categories on Left: Single column arrangement with values */}
              <div className="w-1/2 flex flex-col gap-2 text-xs shrink-0">
                {pieData.map((entry) => {
                  const isHovered = hoveredAsset === entry.name;
                  return (
                    <div
                      key={entry.name}
                      onMouseEnter={() => handleEnter(entry.name)}
                      onMouseLeave={handleLeave}
                      onClick={() => handleClick(entry.name)}
                      style={isHovered ? { borderColor: entry.color } : undefined}
                      className={clsx(
                        "flex items-center justify-between p-2 rounded-xl bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0 gap-2 transition-all cursor-pointer",
                        isHovered ? "shadow-sm" : "hover:border-[var(--pf-border-strong)]"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                        <span className="text-[var(--pf-ink)] font-medium truncate">{entry.name}</span>
                      </div>
                      <div className="shrink-0 tabular-nums">
                        <span className="font-semibold text-[var(--pf-ink)] text-xs">${entry.value.toLocaleString()}</span>
                      </div>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between p-2 rounded-xl bg-[var(--pf-surface-alt)]/55 border border-[var(--pf-border)] min-w-0 gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-[var(--pf-neg)]" />
                    <span className="text-[var(--pf-neg-ink)] font-medium truncate">Liabilities Offset</span>
                  </div>
                  <div className="shrink-0 tabular-nums">
                    <span className="font-semibold text-[var(--pf-neg-ink)] text-xs">-${liabVal.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Pie graph on Right (Center-readout only + active slice pop, no overlapping tooltip) */}
              <div className="w-1/2 h-full min-h-[120px] sm:min-h-[160px] overflow-hidden relative flex items-center justify-center shrink-0">
                <ResponsiveContainer width="100%" height="100%" debounce={60}>
                  <PieChart accessibilityLayer={false} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                    <Pie
                      isAnimationActive={false}
                      rootTabIndex={-1}
                      data={safePieData}
                      cx="50%"
                      cy="50%"
                      innerRadius="56%"
                      outerRadius="78%"
                      paddingAngle={safePieData.length > 1 ? 3 : 0}
                      dataKey="value"
                      nameKey="name"
                      stroke="none"
                      shape={(sectorProps: any) => {
                        const isSliceActive = Boolean(hoveredAsset && sectorProps?.name === hoveredAsset);
                        const isDimmed = Boolean(hoveredAsset && !isSliceActive);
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
                            stroke={isSliceActive ? 'rgba(255,255,255,0.72)' : 'none'}
                            strokeWidth={isSliceActive ? 1.5 : 0}
                            className="pf-donut-slice"
                            style={{
                              transformOrigin: `${cx}px ${cy}px`,
                              transform: isSliceActive ? 'scale(1.05)' : 'scale(1)',
                              cursor: 'pointer',
                            }}
                          />
                        );
                      }}
                      onMouseEnter={(data: any) => {
                        if (data && data.name != null) handleEnter(String(data.name));
                      }}
                      onMouseLeave={handleLeave}
                      onClick={(data: any) => {
                        if (data && data.name != null) handleClick(String(data.name));
                      }}
                    >
                      {safePieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
                  {hoveredSlice ? (
                    <>
                      <span
                        className="pf-donut-center-label font-semibold uppercase truncate max-w-[92px]"
                        style={{ color: hoveredSlice.color }}
                      >
                        {hoveredSlice.name.replace(/\s*\([^)]*\)/g, '')}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#F4F4F5] tabular-nums leading-tight my-0.5">
                        ${hoveredSlice.value.toLocaleString()}
                      </span>
                      <span className="pf-donut-center-sub text-[#A1A1AA] tabular-nums">
                        {totalPieVal > 0 ? ((hoveredSlice.value / totalPieVal) * 100).toFixed(1) : '0'}%
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="pf-donut-center-label text-[#A1A1AA] uppercase font-medium">
                        {(zakatRate * 100).toFixed(zakatRate === 0.025 ? 1 : 3)}% Due
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-emerald-400 tabular-nums mt-0.5">
                        ${annualObligation.toFixed(0)}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* Footer (hidden at H1) */}
      {!isH1 && (
        <div className="pt-1.5 border-t border-[#27272A]/80 flex items-center justify-between gap-2 text-[11px] text-[#A1A1AA] shrink-0 min-w-0">
          <span className="truncate min-w-0">Home equity &amp; vehicles are 100% exempt</span>
          <span className="text-emerald-400 font-medium shrink-0 whitespace-nowrap">Zakatable Portfolio</span>
        </div>
      )}
    </div>
  );
};

// ========================================================
// 8. Overview Stat Card for Zakat (ov_stat_zakat)
// Directly fulfills request 3: Zakat calculator component in Overview tab!
// ========================================================
export const OverviewStatZakatCard: React.FC<CardProps> = ({
  cardHeight,
  layoutDensity,
  setActiveTab,
  cashTotal,
  investmentsTotal,
  retirementTotal,
  liabilitiesTotal,
}) => {
  const padding = getCardPadding(cardHeight, layoutDensity);
  const isH1 = cardHeight === 1;

  const [settings] = useZakatSettings();

  const defaultCash = cashTotal ?? APP_DATA.cash;
  const defaultInv = investmentsTotal ?? APP_DATA.investments;
  const defaultRet = retirementTotal ?? APP_DATA.retirement;
  const defaultLiab = liabilitiesTotal ?? APP_DATA.liabilities;

  const cash = settings.customCash ?? defaultCash;
  const investments = settings.customInvestments ?? defaultInv;
  const retirement = settings.includeRetirement ? (settings.customRetirement ?? defaultRet) : 0;
  const liabilities = settings.customLiabilities ?? defaultLiab;

  const netZakatable = Math.max(0, cash + investments + retirement + settings.additionalGold + settings.additionalBusiness - liabilities);
  const nisabValue = settings.nisabStandard === 'gold' ? APP_DATA.goldNisabValue : APP_DATA.silverNisabValue;
  const rate = settings.rateType === 'solar' ? 0.02577 : 0.025;
  const annualZakat = netZakatable >= nisabValue ? netZakatable * rate : 0;
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(cardHeight);

  return (
    <div key="ov_stat_zakat" className={clsx("w-full h-full flex flex-col select-text", padding)}>
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Scale className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" />
          </div>
          <h2 className={getCardHeaderTitleClass(cardHeight)}>
            <span className="sm:hidden">Zakat</span>
            <span className="hidden sm:inline">Annual Zakat ({settings.rateType === 'solar' ? '2.577%' : '2.5%'})</span>
          </h2>
        </div>
        <span className="text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
          {netZakatable >= nisabValue ? 'Due' : 'Exempt'}
        </span>
      </div>

      <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
        <CurrencyDisplay
          value={annualZakat}
          animate
          className={clsx(heroSizeClass, "font-semibold text-emerald-400")}
          centsClassName="opacity-90"
        />
      </div>

      <div className={clsx(
        "text-[10.5px] sm:text-[11px] leading-tight flex items-center justify-between gap-1.5 text-[var(--pf-ink-muted)] tabular-nums shrink-0",
        isH1 ? "mt-auto pt-0.5" : "mt-1"
      )}>
        <span className="truncate">
          <span className="sm:hidden">{settings.rateType === 'solar' ? '2.577%' : '2.5%'} · ${(netZakatable / 1000).toFixed(0)}k</span>
          <span className="hidden sm:inline">{settings.rateType === 'solar' ? '2.577%' : '2.5%'} on ${(netZakatable / 1000).toFixed(1)}k net wealth</span>
        </span>
        {isH1 && setActiveTab && (
          <button
            type="button"
            onClick={() => setActiveTab('zakat')}
            className="text-[10px] text-emerald-400 hover:underline flex items-center gap-0.5 shrink-0 cursor-pointer"
          >
            <span className="sm:hidden">View</span>
            <span className="hidden sm:inline">View Zakat Tab</span>
            <ArrowRight className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {!isH1 && (
        <div className="mt-auto pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs">
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Net Zakatable Wealth</span>
            <span className="font-medium text-[#F4F4F5] tabular-nums">${netZakatable.toLocaleString()}</span>
          </div>
          <div className="flex justify-between items-center text-[#A1A1AA]">
            <span>Monthly Pacing</span>
            <span className="font-medium text-emerald-400 tabular-nums">${(annualZakat / 12).toFixed(2)}/mo</span>
          </div>
          {setActiveTab && (
            <button
              onClick={() => setActiveTab('zakat')}
              className="w-full mt-1 py-1 px-2 rounded-lg bg-[#27272A] hover:bg-[#3F3F46] text-white text-[11px] font-medium transition-colors flex items-center justify-center gap-1"
            >
              <span>Open Zakat Calculator</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
