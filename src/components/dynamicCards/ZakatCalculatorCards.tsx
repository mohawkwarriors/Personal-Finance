import React, { useState, useEffect, useMemo } from 'react';
import {
  Calculator, Scale, Coins, ShieldCheck, HeartHandshake, CheckCircle2,
  AlertCircle, ChevronDown, ChevronUp, ArrowRight, RefreshCw, Sparkles,
  Calendar, Layers, Percent, DollarSign, PieChart as PieIcon, Check, Copy,
  Info, ExternalLink
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Sector } from 'recharts';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass, normalizeDensity } from '../../layoutConfig';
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

// Current live financial benchmarks tracked in app (used as demo fallback when no accounts synced)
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
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Scale className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium truncate whitespace-nowrap text-[var(--pf-ink-sec)]">
            <span className="sm:hidden">Zakat Due</span>
            <span className="hidden sm:inline">Annual Zakat Obligation</span>
          </span>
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
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-cyan-500/10 flex items-center justify-center shrink-0">
            <Coins className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium truncate whitespace-nowrap text-[var(--pf-ink-sec)]">
            <span className="sm:hidden">Zakatable</span>
            <span className="hidden sm:inline">Net Zakatable Wealth</span>
          </span>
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
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-amber-500/10 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium truncate whitespace-nowrap text-[var(--pf-ink-sec)]">
            <span className="sm:hidden">Nisab</span>
            <span className="hidden sm:inline">Nisab Threshold</span>
          </span>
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
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-indigo-500/10 flex items-center justify-center shrink-0">
            <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-indigo-400" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium truncate whitespace-nowrap text-[var(--pf-ink-sec)]">
            <span className="sm:hidden">Hawl {settings.selectedYear}</span>
            <span className="hidden sm:inline">Hawl Pacing ({settings.selectedYear})</span>
          </span>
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
        <div className="w-full h-1.5 bg-[#27272A] rounded-full overflow-hidden">
          <div className="pf-meter-bar h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${paidPct}%` }} />
        </div>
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
    <div key="zakat_calculator_card" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Top Header */}
      <div className={clsx(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#27272A]/80 shrink-0",
        isH3 && isCompact ? "pb-1.5" : isH3 ? "pb-2" : "pb-2.5"
      )}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={clsx(
            "rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0",
            isH3 && isCompact ? "w-7 h-7" : "w-8 h-8"
          )}>
            <Calculator className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-sm sm:text-base text-[#F4F4F5] truncate">Zakat Obligation Calculator</h2>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                {settings.rateType === 'solar' ? '2.577% Annual' : '2.5% Annual'}
              </span>
            </div>
            {!(isH3 && isCompact) && (
              <p className={clsx("text-xs mt-0.5 truncate", THEME.textSecondary)}>
                Calculated automatically from tracked Net Worth: Cash (${(cashVal / 1000).toFixed(1)}k) + Investments (${(invVal / 1000).toFixed(1)}k){settings.includeRetirement ? ` + Retirement ($${(retVal / 1000).toFixed(1)}k)` : ''} - Liabilities (${(liabVal / 1000).toFixed(1)}k)
              </p>
            )}
          </div>
        </div>

        {/* Quick controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Rate toggle: Lunar vs Solar */}
          <div className="flex items-center bg-[#18181B] rounded-lg border border-[#27272A] p-0.5 text-xs">
            <button
              onClick={() => updateSetting('rateType', 'lunar')}
              className={clsx(
                "px-2.5 py-1 rounded-md font-medium transition-colors",
                settings.rateType === 'lunar'
                  ? "bg-emerald-500/20 text-emerald-300 font-semibold"
                  : "text-[#A1A1AA] hover:text-white"
              )}
              title="Hijri/Lunar calendar rate (2.50%)"
            >
              Hijri (2.50%)
            </button>
            <button
              onClick={() => updateSetting('rateType', 'solar')}
              className={clsx(
                "px-2.5 py-1 rounded-md font-medium transition-colors",
                settings.rateType === 'solar'
                  ? "bg-emerald-500/20 text-emerald-300 font-semibold"
                  : "text-[#A1A1AA] hover:text-white"
              )}
              title="Gregorian/Solar calendar rate (2.577% adjusted)"
            >
              Solar (2.577%)
            </button>
          </div>

          {/* Reset button */}
          <button
            type="button"
            onClick={handleResetToSynced}
            className="p-1.5 rounded-lg border border-[#27272A] text-[#A1A1AA] hover:text-white hover:bg-[#27272A] transition-colors cursor-pointer"
            title="Reset to tracked portfolio values"
            aria-label="Reset to tracked portfolio values"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {/* Copy summary */}
          <button
            type="button"
            onClick={handleCopySummary}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#27272A] transition-colors cursor-pointer"
            title="Copy Zakat summary to clipboard"
            aria-label="Copy Zakat summary to clipboard"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Export'}</span>
          </button>
        </div>
      </div>

      {isH1 ? (
        /* Height 1 compact mode */
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-auto">
          <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Net Zakatable</span>
            <span className="text-base font-semibold text-white">${netZakatableWealth.toLocaleString()}</span>
          </div>
          <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Annual Obligation ({settings.rateType === 'solar' ? '2.577%' : '2.5%'})</span>
            <span className="text-base font-semibold text-emerald-400">${annualZakatDue.toFixed(2)}</span>
          </div>
          <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Monthly Pacing</span>
            <span className="text-base font-semibold text-white">${monthlyPacing.toFixed(2)}/mo</span>
          </div>
          <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Status</span>
            <span className="text-base font-semibold text-emerald-400">{meetsNisab ? 'Nisab Exceeded' : 'Below Nisab'}</span>
          </div>
        </div>
      ) : isH2 ? (
        /* Compact H2 Height Layout */
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 py-2 flex-1 min-h-0 items-center">
          <div className="md:col-span-7 grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                <span className="text-xs font-medium text-[#F4F4F5] truncate">Cash Balances</span>
              </div>
              <span className="text-xs font-semibold text-white shrink-0">${(cashVal / 1000).toFixed(1)}k</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-xs font-medium text-[#F4F4F5] truncate">Investments</span>
              </div>
              <span className="text-xs font-semibold text-white shrink-0">${(invVal / 1000).toFixed(1)}k</span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={clsx("w-2 h-2 rounded-full shrink-0", settings.includeRetirement ? "bg-purple-400" : "bg-zinc-600")} />
                <span className="text-xs font-medium text-[#F4F4F5] truncate">Retirement</span>
              </div>
              <button
                onClick={() => updateSetting('includeRetirement', !settings.includeRetirement)}
                className={clsx(
                  "text-[10px] px-1.5 py-0.5 rounded font-medium border transition-colors shrink-0",
                  settings.includeRetirement
                    ? "bg-purple-500/20 text-purple-300 border-purple-500/30"
                    : "bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white"
                )}
              >
                {settings.includeRetirement ? `$${(retVal / 1000).toFixed(0)}k` : 'Exempt'}
              </button>
            </div>
            <div className="flex items-center justify-between p-2 rounded-xl bg-rose-500/5 border border-rose-500/20">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                <span className="text-xs font-medium text-rose-300 truncate">Liabilities</span>
              </div>
              <span className="text-xs font-semibold text-rose-400 shrink-0">-${(liabVal / 1000).toFixed(1)}k</span>
            </div>
          </div>
          <div className="md:col-span-5 bg-[#18181B] rounded-xl border border-[#27272A] p-3 flex items-center justify-between">
            <div>
              <span className="text-[10px] text-[#A1A1AA] block uppercase font-medium">Annual Zakat Due</span>
              <div className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-emerald-400")}>
                <CurrencyDisplay value={annualZakatDue} animate compactLargeOnMobile={false} centsClassName="opacity-90" />
              </div>
              <span className="text-[10px] text-[#A1A1AA] block mt-0.5">
                Net Base: ${netZakatableWealth.toLocaleString()}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-[#A1A1AA] block">Monthly Pacing</span>
              <span className="text-sm font-bold text-white">${monthlyPacing.toFixed(2)}/mo</span>
            </div>
          </div>
        </div>
      ) : (
        /* Standard Height (H3, H4) */
        <div className={clsx(
          "grid grid-cols-1 md:grid-cols-12 flex-1 min-h-0 overflow-hidden",
          isH3 && isCompact ? "gap-2 py-1" : isH3 ? "gap-2.5 py-1" : "gap-4 py-2"
        )}>
          {/* Left Column: Interactive Asset & Liability Line Items */}
          <div className={clsx("md:col-span-7 flex flex-col justify-between min-h-0", isH3 ? "space-y-1" : "space-y-3")}>
            <div>
              <div className={clsx("flex items-center justify-between", isH3 ? "mb-1" : "mb-2")}>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Tracked Assets & Deductible Liabilities
                </span>
                <span className="text-[11px] text-emerald-400">
                  Live Synced with Financial Accounts
                </span>
              </div>

              {/* Line items table / stack */}
              <div className={clsx(isH3 && isCompact ? "space-y-1" : isH3 ? "space-y-1.5" : "space-y-2")}>
                {/* 1. Cash & Checking/Savings */}
                <div className={clsx("flex items-center justify-between rounded-xl bg-[#18181B] border border-[#27272A]", isH3 ? "px-2 py-1.5" : "p-2.5")}>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-blue-400" />
                    <div>
                      <div className="text-xs font-medium text-[#F4F4F5]">Cash & Bank Balances</div>
                      {!isH3 && <div className="text-[10px] text-[#A1A1AA]">Liquid depository & cash balances</div>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white">
                      ${cashVal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* 2. Taxable Brokerage Investments */}
                <div className={clsx("flex items-center justify-between rounded-xl bg-[#18181B] border border-[#27272A]", isH3 ? "px-2 py-1.5" : "p-2.5")}>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <div>
                      <div className="text-xs font-medium text-[#F4F4F5]">Taxable Investments (Brokerage)</div>
                      {!isH3 && <div className="text-[10px] text-[#A1A1AA]">Connected taxable brokerage & equity portfolios</div>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white">
                      ${invVal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* 3. Retirement Accounts (Optional Toggle) */}
                <div className={clsx(
                  "flex items-center justify-between rounded-xl border transition-all",
                  isH3 ? "px-2 py-1.5" : "p-2.5",
                  settings.includeRetirement
                    ? "bg-[#18181B] border-purple-500/40"
                    : "bg-[#18181B]/60 border-[#27272A]"
                )}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={clsx("w-2 h-2 rounded-full shrink-0", settings.includeRetirement ? "bg-purple-400" : "bg-zinc-600")} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={clsx("text-xs font-medium truncate", settings.includeRetirement ? "text-[#F4F4F5]" : "text-[#A1A1AA]")}>
                          Retirement Accounts (401k / Roth IRA)
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                          {settings.includeRetirement ? 'Included' : 'Exempt / Vested Only'}
                        </span>
                      </div>
                      {!isH3 && (
                        <div className="text-[10px] text-[#71717A]">
                          Traditional 401(k) + Roth IRAs (${retVal.toLocaleString()})
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={clsx("text-xs font-semibold", settings.includeRetirement ? "text-purple-300" : "text-zinc-500 line-through")}>
                      ${retVal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                    <button
                      onClick={() => updateSetting('includeRetirement', !settings.includeRetirement)}
                      className={clsx(
                        "text-[10px] px-2 py-0.5 rounded font-medium border transition-colors",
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
                <div className={clsx("flex items-center justify-between rounded-xl bg-rose-500/5 border border-rose-500/20", isH3 ? "px-2 py-1.5" : "p-2.5")}>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-rose-400" />
                    <div>
                      <div className="text-xs font-medium text-rose-300">Deductible Liabilities & Immediate Debts</div>
                      {!isH3 && <div className="text-[10px] text-[#A1A1AA]">Credit Card Balances (Immediate Due Debts)</div>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-rose-400">
                      -${liabVal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Fiqh Exemption Guideline Note (Full detail at H4, clean single-line at H3) */}
            {isH3 ? (
              <div className="text-[10.5px] text-[#A1A1AA] flex items-center gap-1.5 leading-snug min-w-0">
                <Info className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="truncate"><strong className="text-white">Jurisprudence Standard:</strong> Primary residence, rental real estate &amp; personal vehicles are exempt.</span>
              </div>
            ) : (
              <div className="bg-[#18181B] p-2.5 rounded-xl border border-[#27272A] text-[11px] text-[#A1A1AA] flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">Jurisprudence Standard: </span>
                  Primary residential equity ($0), rental real estate property value, and personal vehicles are exempt from Zakat. Zakat is solely assessed on qualifying liquid assets (cash + non-retirement investments) minus due liabilities.
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Calculation Summary & Obligation Breakdown */}
          <div className={clsx(
            "md:col-span-5 bg-[#18181B] rounded-2xl border border-[#27272A] flex flex-col justify-between min-h-0",
            isH3 && isCompact ? "p-2" : isH3 ? "p-2.5" : "p-4"
          )}>
            <div>
              <div className={clsx("flex items-center justify-between border-b border-[#27272A]", isH3 && isCompact ? "pb-1" : isH3 ? "pb-1.5" : "pb-3")}>
                <div>
                  <span className="text-[10px] text-[#A1A1AA] block uppercase font-medium">Estimated Annual Zakat</span>
                  <div className={clsx(getKpiHeroSizeClass(cardHeight), "font-semibold text-emerald-400", !isH3 && "mt-0.5")}>
                    <CurrencyDisplay value={annualZakatDue} animate compactLargeOnMobile={false} centsClassName="opacity-90" />
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 block">
                    {meetsNisab ? 'Obligation Due' : 'Below Nisab'}
                  </span>
                  <span className="text-[10px] text-[#A1A1AA] mt-0.5 block">
                    Rate: {(zakatRate * 100).toFixed(3)}%
                  </span>
                </div>
              </div>

              {/* Formula Step-by-Step Breakdown */}
              <div className={clsx(
                "text-xs border-b border-[#27272A]",
                isH3 && isCompact ? "py-1 space-y-0.5 text-[11px]" : isH3 ? "py-1.5 space-y-1" : "py-3 space-y-2"
              )}>
                <div className="flex justify-between items-center text-[#A1A1AA]">
                  <span>Total Liquid Cash:</span>
                  <span className="font-medium text-white">${cashVal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center text-[#A1A1AA]">
                  <span>Taxable Investments:</span>
                  <span className="font-medium text-white">+${invVal.toLocaleString()}</span>
                </div>
                {settings.includeRetirement && (
                  <div className="flex justify-between items-center text-[#A1A1AA]">
                    <span>Retirement Portfolio:</span>
                    <span className="font-medium text-purple-400">+${retVal.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-[#A1A1AA]">
                  <span>Deductible Liabilities:</span>
                  <span className="font-medium text-rose-400">-${liabVal.toLocaleString()}</span>
                </div>
                <div className={clsx("border-t border-[#27272A] flex justify-between items-center font-semibold text-white", isH3 ? "pt-0.5" : "pt-1.5")}>
                  <span>Net Zakatable Base:</span>
                  <span className="text-emerald-400">${netZakatableWealth.toLocaleString()}</span>
                </div>
              </div>

              {/* Nisab Comparison */}
              <div className={clsx(isH3 && isCompact ? "py-1" : isH3 ? "py-1.5 space-y-1.5" : "py-3 space-y-2")}>
                <div className="flex items-center justify-between text-xs gap-1.5 whitespace-nowrap">
                  <span className="text-[#A1A1AA] truncate">Nisab Benchmark:</span>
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
                      Gold ($7,140)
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
                      Silver ($625)
                    </button>
                  </div>
                </div>

                {!isH3 && (
                  <div className="bg-[#0A0A0A] p-2.5 rounded-xl border border-[#27272A] text-xs space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#A1A1AA]">Coverage vs. Nisab:</span>
                      <span className="font-semibold text-emerald-400">
                        {nisabThreshold > 0 ? (netZakatableWealth / nisabThreshold).toFixed(1) : '0.0'}x threshold
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#27272A] rounded-full overflow-hidden">
                      <div
                        className="pf-meter-bar h-full bg-emerald-500 rounded-full"
                        style={{ width: `${Math.min(100, nisabThreshold > 0 ? (netZakatableWealth / nisabThreshold) * 100 : 0)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Pacing recommendation */}
            <div className={clsx("border-t border-[#27272A] flex items-center justify-between text-xs", isH3 && isCompact ? "pt-1" : isH3 ? "pt-1.5" : "pt-2")}>
              <span className="text-[#A1A1AA]">Monthly Recurring Pacing:</span>
              <span className="font-bold text-white text-sm">
                ${monthlyPacing.toFixed(2)}<span className="text-xs text-[#A1A1AA] font-normal"> / mo</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Footer information */}
      <div className={clsx(
        "border-t border-[#27272A]/80 flex flex-col sm:flex-row items-start sm:items-center justify-between text-[11px] text-[#A1A1AA] gap-2 shrink-0",
        isH3 && isCompact ? "pt-1" : isH3 ? "pt-1.5" : "pt-2.5"
      )}>
        <div className="flex items-start sm:items-center gap-1.5 min-w-0 w-full">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
          <span className="whitespace-normal break-words leading-relaxed sm:truncate">
            Formula: <strong>{settings.rateType === 'solar' ? '2.577%' : '2.5%'} × (Cash ${(cashVal / 1000).toFixed(1)}k + Inv ${(invVal / 1000).toFixed(1)}k{settings.includeRetirement ? ` + Ret $${(retVal / 1000).toFixed(1)}k` : ''} − Debt ${(liabVal / 1000).toFixed(1)}k) = ${annualZakatDue.toFixed(2)}</strong>
          </span>
        </div>
        <div className="text-[#71717A] hidden xl:block shrink-0">
          Updated automatically as your portfolio grows
        </div>
      </div>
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
        "flex items-center justify-between gap-2 border-b border-[#27272A]/80 shrink-0 min-w-0",
        isH2 || isCompact ? "pb-1.5" : "pb-2"
      )}>
        <div className="flex items-center gap-2 min-w-0">
          <div className={clsx(
            "rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0",
            isH2 || isCompact ? "w-6 h-6" : "w-7 h-7"
          )}>
            <HeartHandshake className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h2 className="font-medium text-xs sm:text-sm md:text-base text-[#F4F4F5] truncate leading-tight">
              Distribution &amp; Fiqh Allocation
            </h2>
            {!hideSubtitle && (
              <p className={clsx("text-xs truncate", THEME.textSecondary)}>
                Suggested allocation across eligible beneficiary categories
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10.5px] sm:text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-medium border border-emerald-500/20 shrink-0 whitespace-nowrap tabular-nums">
            ${paid.toLocaleString()} Paid / ${annualObligation.toFixed(0)} Total
          </span>
        </div>
      </div>

      {isH1 ? (
        <div className="grid grid-cols-2 gap-2 my-auto">
          <div className="bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Remaining Obligation</span>
            <span className="text-sm font-semibold text-amber-400 tabular-nums">${remaining.toFixed(2)}</span>
          </div>
          <div className="bg-[#18181B] p-2 rounded-xl border border-[#27272A]">
            <span className="text-[10px] text-[#A1A1AA] block">Monthly Goal</span>
            <span className="text-sm font-semibold text-emerald-400 tabular-nums">${(annualObligation / 12).toFixed(2)}/mo</span>
          </div>
        </div>
      ) : isH2 ? (
        /* Compact H2 layout: 2x2 category pills + single-line inline payment logger */
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 py-1.5 overflow-hidden">
          <div className="grid grid-cols-2 gap-1.5 min-w-0">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="rounded-lg bg-[#18181B] border border-[#27272A] px-2 py-1 flex items-center justify-between text-[11px] min-w-0"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="text-zinc-300 font-medium truncate">{cat.name}</span>
                </div>
                <span className="font-semibold text-white shrink-0 ml-1.5 tabular-nums">${cat.amount.toFixed(0)}</span>
              </div>
            ))}
          </div>

          <div className="bg-[#18181B] px-2 py-1.5 rounded-lg border border-[#27272A] flex items-center gap-1.5 min-w-0 shrink-0">
            <div className="relative flex-1 min-w-0">
              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-[#A1A1AA]">$</span>
              <input
                type="number"
                aria-label="Zakat amount paid"
                value={paymentInput}
                onChange={(e) => setPaymentInput(e.target.value)}
                placeholder="Log Zakat paid"
                className="w-full pl-5 pr-2 py-1 text-xs bg-[#0A0A0A] border border-[#27272A] rounded-md text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="button"
              onClick={handleRecordPayment}
              className="px-2.5 py-1 bg-emerald-500 text-black text-xs font-semibold rounded-md hover:bg-emerald-400 transition-colors shrink-0 cursor-pointer"
            >
              Log
            </button>
            <span className="text-[10.5px] font-semibold text-amber-400 tabular-nums shrink-0 whitespace-nowrap">
              ${remaining.toFixed(0)} left
            </span>
          </div>
        </div>
      ) : (
        <div className={clsx(
          "grid gap-2 xl:gap-3 py-1.5 flex-1 min-h-0 overflow-hidden",
          isWide ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 xl:grid-cols-2"
        )}>
          {/* Category List: 2x2 when stacked below breakpoint so Payment Logger always fits */}
          <div className={clsx(
            isWide
              ? "grid grid-cols-2 md:grid-cols-1 gap-1.5 md:gap-2 content-center min-w-0"
              : "grid grid-cols-2 xl:grid-cols-1 gap-1.5 xl:gap-2 content-center min-w-0"
          )}>
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="rounded-xl bg-[#18181B] border border-[#27272A] px-2 py-1.5 xl:p-2 flex items-center justify-between text-xs min-w-0"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="text-zinc-300 font-medium truncate">{cat.name}</span>
                </div>
                <div className="text-right shrink-0 ml-1.5 tabular-nums">
                  <span className="font-semibold text-white">${cat.amount.toFixed(0)}</span>
                  <span className={clsx("text-[10px] text-[#A1A1AA] ml-1", isWide ? "hidden md:inline" : "hidden xl:inline")}>({cat.pct}%)</span>
                </div>
              </div>
            ))}
          </div>

          {/* Payment logger & pacing */}
          <div className="bg-[#18181B] p-2.5 xl:p-3 rounded-xl border border-[#27272A] flex flex-col justify-between gap-2 min-w-0">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white truncate">Log Zakat Distribution</span>
                <span className={clsx(
                  "text-[11px] font-semibold text-amber-400 tabular-nums shrink-0",
                  isWide ? "md:hidden" : "xl:hidden"
                )}>
                  ${remaining.toFixed(2)} left
                </span>
              </div>
              <p className={clsx(
                "text-[11px] text-[#A1A1AA] mt-0.5",
                isWide ? "hidden md:block" : "hidden xl:block"
              )}>
                Track donations made towards your {settings.selectedYear} annual obligation.
              </p>

              <div className={clsx("flex items-center gap-2 mt-1.5", isWide ? "md:mt-3" : "xl:mt-3")}>
                <div className="relative flex-1 min-w-0">
                  <span className="absolute left-2.5 top-1.5 text-xs text-[#A1A1AA]">$</span>
                  <input
                    type="number"
                    aria-label="Zakat amount paid"
                    value={paymentInput}
                    onChange={(e) => setPaymentInput(e.target.value)}
                    placeholder="Amount paid"
                    className="w-full pl-6 pr-3 py-1.5 text-xs bg-[#0A0A0A] border border-[#27272A] rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleRecordPayment}
                  className="px-3 py-1.5 bg-emerald-500 text-black text-xs font-semibold rounded-lg hover:bg-emerald-400 transition-colors shrink-0 cursor-pointer"
                >
                  Log
                </button>
              </div>
            </div>

            <div className={clsx(
              "pt-2 border-t border-[#27272A] items-center justify-between text-xs",
              isWide ? "hidden md:flex" : "hidden xl:flex"
            )}>
              <span className="text-[#A1A1AA]">Remaining to Disburse:</span>
              <span className="font-semibold text-amber-400 tabular-nums">${remaining.toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <div className={clsx(
        "border-t border-[#27272A]/80 flex items-center justify-between gap-2 text-[11px] text-[#A1A1AA] shrink-0 min-w-0",
        isH2 || isCompact ? "pt-1.5" : "pt-2"
      )}>
        <span className="truncate">8 Beneficiary categories defined in Surah At-Tawbah 9:60</span>
        <button
          type="button"
          onClick={handleResetPaid}
          className="text-[#71717A] hover:text-[#A1A1AA] text-[10px] transition-colors shrink-0 whitespace-nowrap cursor-pointer"
        >
          Reset log
        </button>
      </div>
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
  const [hoveredAsset, setHoveredAsset] = useState<string | null>(null);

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
    <div key="zakat_asset_breakdown_chart" className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#27272A]/80 shrink-0">
        <div>
            <h2 className="font-medium text-sm sm:text-base text-[#F4F4F5]">Zakatable Asset Composition</h2>
          <p className={clsx("text-xs", THEME.textSecondary)}>
            Proportion of liquid wealth subject to annual {settings.rateType === 'solar' ? '2.577%' : '2.5%'} obligation
          </p>
        </div>
        <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-medium border border-emerald-500/20 shrink-0">
          ${totalZakatable.toLocaleString()} Net Base
        </span>
      </div>

      {isH1 ? (
        <div className="w-full flex flex-col justify-between my-auto gap-2">
          <div className="w-full grid grid-cols-2 gap-1.5 text-xs">
            <div className="flex items-center justify-between bg-[#18181B] px-2 py-1 rounded-md border border-[#27272A]">
              <span className="text-[#A1A1AA]">Cash</span>
              <span className="font-semibold text-white">${(cashVal/1000).toFixed(1)}k</span>
            </div>
            <div className="flex items-center justify-between bg-[#18181B] px-2 py-1 rounded-md border border-[#27272A]">
              <span className="text-[#A1A1AA]">Brokerage</span>
              <span className="font-semibold text-white">${(invVal/1000).toFixed(1)}k</span>
            </div>
            <div className="flex items-center justify-between bg-[#18181B] px-2 py-1 rounded-md border border-[#27272A]">
              <span className="text-[#A1A1AA]">Retire</span>
              <span className="font-semibold text-white">${(retVal/1000).toFixed(1)}k</span>
            </div>
            <div className="flex items-center justify-between bg-[#18181B] px-2 py-1 rounded-md border border-[#27272A]">
              <span className="text-rose-400">Liab</span>
              <span className="font-semibold text-rose-400">-${(liabVal/1000).toFixed(1)}k</span>
            </div>
          </div>
          {/* Horizontal segmented bar */}
          <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-[#27272A] gap-0.5">
            {pieData.map((entry) => {
              const total = pieData.reduce((acc, curr) => acc + curr.value, 0);
              const pct = total > 0 ? (entry.value / total) * 100 : 0;
              return (
                <div
                  key={entry.name}
                  style={{ width: `${pct}%`, backgroundColor: entry.color }}
                  className="h-full"
                  title={`${entry.name}: $${entry.value.toLocaleString()} (${pct.toFixed(0)}%)`}
                />
              );
            })}
          </div>
        </div>
      ) : isMobileEffective ? (
        /* MOBILE VIEW: Categories at Top + Horizontal composition bar at Bottom */
        <div className="flex flex-col items-center justify-between gap-3 py-2 flex-1 min-h-0 w-full">
          {/* Categories: 2-column side by side arrangement with individual horizontal progress bars */}
          <div className="w-full grid grid-cols-2 gap-2 text-xs flex-1 min-h-0 overflow-hidden pr-0.5">
            {pieData.map((entry) => {
              const total = pieData.reduce((acc, curr) => acc + curr.value, 0);
              const pct = total > 0 ? (entry.value / total) * 100 : 0;
              return (
                <div key={entry.name} className="flex flex-col justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A] gap-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0 w-full">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                    <span className="text-zinc-300 font-medium truncate">{entry.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 pl-4.5">
                    <span className="font-semibold text-white text-xs whitespace-nowrap">${entry.value.toLocaleString()}</span>
                    <span className="text-[10px] text-[#A1A1AA] tabular-nums">({pct.toFixed(0)}%)</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#27272A] overflow-hidden mt-1">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(3, pct))}%`, backgroundColor: entry.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Horizontal Segmented Composition Bar & Obligation Callout at Bottom */}
          <div className="w-full flex flex-col gap-1.5 shrink-0">
            <div className="w-full h-8 sm:h-9 rounded-xl overflow-hidden flex bg-[#27272A] gap-0.5 p-0.5 border border-[#3F3F46]/50">
              {pieData.map((entry) => {
                const total = pieData.reduce((acc, curr) => acc + curr.value, 0);
                const pct = total > 0 ? (entry.value / total) * 100 : 0;
                return (
                  <div
                    key={entry.name}
                    style={{ width: `${pct}%`, backgroundColor: entry.color }}
                    className="h-full transition-all relative flex items-center justify-center overflow-hidden rounded-sm hover:brightness-110"
                    title={`${entry.name}: $${entry.value.toLocaleString()} (${pct.toFixed(1)}%)`}
                  >
                    {pct > 18 && (
                      <span className="text-[9px] font-bold text-white bg-black/60 px-1 py-0.5 rounded leading-none truncate max-w-full">
                        {pct.toFixed(0)}%
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {/* Obligation Callout Banner */}
            <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg text-xs">
              <span className="text-[#A1A1AA] flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>Annual {(zakatRate * 100).toFixed(zakatRate === 0.025 ? 1 : 3)}% Obligation:</span>
              </span>
              <span className="font-bold tabular-nums text-emerald-400">
                ${annualObligation.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* NON-MOBILE VIEW: Categories on LEFT (Single Column) + Classic Recharts Donut Pie Chart on RIGHT */
        (() => {
          const totalPieVal = safePieData.reduce((acc, d) => acc + d.value, 0);
          const hoveredSlice = hoveredAsset ? safePieData.find((d) => d.name === hoveredAsset) : null;
          return (
            <div className="flex flex-row items-center justify-between gap-4 py-2 flex-1 min-h-0 w-full">
              {/* Categories on Left: Single column arrangement with values */}
              <div className="w-1/2 flex flex-col gap-2 text-xs shrink-0">
                {pieData.map((entry) => {
                  const isHovered = hoveredAsset === entry.name;
                  return (
                    <div
                      key={entry.name}
                      onMouseEnter={() => setHoveredAsset(entry.name)}
                      onMouseLeave={() => setHoveredAsset(null)}
                      style={isHovered ? { borderColor: entry.color } : undefined}
                      className={clsx(
                        "flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A] min-w-0 gap-2 transition-all cursor-pointer",
                        isHovered ? "shadow-sm" : "hover:border-zinc-500/50"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                        <span className="text-zinc-300 font-medium truncate">{entry.name}</span>
                      </div>
                      <div className="shrink-0 tabular-nums">
                        <span className="font-semibold text-white text-xs">${entry.value.toLocaleString()}</span>
                      </div>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between p-2 rounded-xl bg-[#18181B] border border-[#27272A] min-w-0 gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-[#F43F5E]" />
                    <span className="text-rose-300 font-medium truncate">Liabilities Offset</span>
                  </div>
                  <div className="shrink-0 tabular-nums">
                    <span className="font-semibold text-rose-400 text-xs">-${liabVal.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Pie graph on Right (Center-readout only + active slice pop, no overlapping tooltip) */}
              <div className="w-1/2 h-full min-h-[120px] sm:min-h-[160px] relative flex items-center justify-center shrink-0">
                <ResponsiveContainer width="100%" height="100%" debounce={60}>
                  <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                    <Pie
                      isAnimationActive={false}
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
                        return (
                          <Sector
                            cx={sectorProps.cx}
                            cy={sectorProps.cy}
                            innerRadius={baseInner}
                            outerRadius={isSliceActive ? baseOuter + 5 : baseOuter}
                            startAngle={sectorProps.startAngle}
                            endAngle={sectorProps.endAngle}
                            fill={sectorProps.fill}
                            opacity={isDimmed ? 0.35 : 1}
                            cornerRadius={isSliceActive ? 3 : 0}
                            stroke={isSliceActive ? 'rgba(255,255,255,0.72)' : 'none'}
                            strokeWidth={isSliceActive ? 1.5 : 0}
                            style={{ transition: 'opacity 160ms ease', cursor: 'pointer' }}
                          />
                        );
                      }}
                      onMouseEnter={(data: any) => {
                        if (data && data.name != null) setHoveredAsset(String(data.name));
                      }}
                      onMouseLeave={() => setHoveredAsset(null)}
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
                        className="text-[10px] font-semibold uppercase tracking-wider leading-tight truncate max-w-[92px]"
                        style={{ color: hoveredSlice.color }}
                      >
                        {hoveredSlice.name.replace(/\s*\([^)]*\)/g, '')}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#F4F4F5] tabular-nums leading-tight my-0.5">
                        ${hoveredSlice.value.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-[#A1A1AA] tabular-nums leading-none">
                        {totalPieVal > 0 ? ((hoveredSlice.value / totalPieVal) * 100).toFixed(1) : '0'}%
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px] text-[#A1A1AA]">{(zakatRate * 100).toFixed(zakatRate === 0.025 ? 1 : 3)}% Due</span>
                      <span className="text-xs sm:text-sm font-bold text-emerald-400 tabular-nums">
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

      {/* Footer */}
      <div className="pt-2 border-t border-[#27272A]/80 flex items-center justify-between gap-3 text-[11px] text-[#A1A1AA] shrink-0">
        <span className="min-w-0">Home equity &amp; vehicles are 100% exempt</span>
        <span className="text-emerald-400 font-medium shrink-0 whitespace-nowrap">Zakatable Portfolio</span>
      </div>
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
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Scale className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium truncate whitespace-nowrap text-[var(--pf-ink-sec)]">
            <span className="sm:hidden">Zakat</span>
            <span className="hidden sm:inline">Annual Zakat ({settings.rateType === 'solar' ? '2.577%' : '2.5%'})</span>
          </span>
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
