import React from 'react';
import {
  CreditCard, DollarSign, TrendingUp, PiggyBank, Banknote,
  ArrowUpRight, ShieldCheck, AlertCircle, Layers, PieChart,
  CheckCircle2, Sparkles, Building2, Wallet, Landmark, Home
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardHeaderTitleClass, getCardPadding, getCardRowBudget, getKpiAmountOffsetClass, getKpiHeroSizeClass, normalizeDensity } from '../../layoutConfig';
import { isTrueIncomeTransaction, cleanTransactionName, formatSmartDate } from '../../lib/transactionUtils';
import { getAccountCategory, getEffectiveCreditLimit } from '../../lib/accountClassification';
import { loadRentalProperties, calculateRentalMetrics } from '../../lib/rentalStorage';
import { RentalProperty } from '../../types/rental';
import { CurrencyDisplay, formatCompactBalance } from '../CurrencyDisplay';
import { CardProgressBar } from '../cards/CardPrimitives';

const DEFAULT_DEMO_RENTAL_ADDRESS = '742 Evergreen Terrace, Unit A & B';

export interface GroupedCardProps {
  cardHeight?: CardHeight;
  cardWidth?: CardSize;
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
  accounts?: any[];
  transactions?: any[];
  incomeTransactions?: any[];
  isSimpleFinConnected?: boolean;
  classifications?: any;
  setActiveTab?: (tab: any) => void;
  rentalProperties?: RentalProperty[];
}

// =========================================================================
// 1. GROUPED CREDIT CARDS CARD (ov_group_credit_cards)
// Combines all credit cards, limits, balances, and utilization into one card
// =========================================================================
export const GroupedCreditCardsCard: React.FC<GroupedCardProps> = React.memo(function GroupedCreditCardsCard({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
}) {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;

  // Filter all credit accounts
  const creditCards = accounts.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'credit_card';
  });

  const hasLiveCreditCards = creditCards.length > 0;

  // Compute total balance and limit
  const totalBalance = hasLiveCreditCards
    ? creditCards.reduce((sum: number, c: any) => sum + Math.abs(Number(c.balance) || 0), 0)
    : (isSimpleFinConnected ? 0 : 3450);

  // Approximate or calculate total limit
  const totalLimit = hasLiveCreditCards
    ? creditCards.reduce((sum: number, c: any) => sum + getEffectiveCreditLimit(c, 5000), 0)
    : (isSimpleFinConnected ? 0 : 25000);

  const availableCredit = Math.max(0, totalLimit - totalBalance);
  const utilization = totalLimit > 0 ? (totalBalance / totalLimit) * 100 : 0;
  const utilizationToneClass =
    utilization < 10
      ? 'text-[var(--pf-pos-ink)]'
      : utilization < 30
        ? 'text-[var(--pf-ink-sec)]'
        : 'text-[var(--pf-ochre-ink)]';

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(effectiveHeight);

  return (
    <div className={clsx("w-full h-full flex flex-col select-text", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <CreditCard className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            Credit Cards
          </h2>
        </div>
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <span className={clsx("text-[11px] font-medium tabular-nums whitespace-nowrap", isH1 ? "hidden sm:inline" : "inline", utilizationToneClass)}>
            {utilization.toFixed(1)}% used
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('spending')}
              aria-label="View spending analysis"
              className="group pf-interactive-row pf-pressable p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
              title="View spending analysis"
            >
              <span className="pf-nudge-diag">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        <>
          {/* Band 2: Hero Balance (Fixed Top Offset) */}
          <div className={clsx(amountOffset, "flex items-baseline justify-between gap-1.5 min-w-0 shrink-0")}>
            <CurrencyDisplay
              value={totalBalance}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)] shrink-0")}
            />
            <span className="hidden sm:inline text-[11px] text-[var(--pf-ink-muted)] tabular-nums truncate min-w-0">
              {formatCompactBalance(availableCredit)} avail
            </span>
          </div>

          {/* Band 3: Utilization Bar & Mobile Availability */}
          <div className="mt-auto pt-0.5 shrink-0">
            <div className="sm:hidden flex items-center justify-between gap-1 text-[10px] leading-tight text-[var(--pf-ink-muted)] tabular-nums mb-1">
              <span className={clsx("font-medium whitespace-nowrap shrink-0", utilizationToneClass)}>
                {utilization.toFixed(0)}% used
              </span>
              <span className="truncate whitespace-nowrap">
                {formatCompactBalance(availableCredit)} avail
              </span>
            </div>
            <CardProgressBar
              pct={utilization}
              color={utilization < 10 ? 'var(--pf-pos)' : utilization < 30 ? 'var(--pf-accent)' : 'var(--pf-ochre)'}
              size="micro"
              animated
              ariaLabel="Credit utilization"
            />
          </div>
        </>
      ) : (
        <>
          {/* Band 2: Hero Balance */}
          <div className={clsx(amountOffset, "shrink-0")}>
            <CurrencyDisplay
              value={totalBalance}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            <div className="text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums mt-1 flex items-center gap-2">
              <span>Limit: ${totalLimit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              <span>·</span>
              <span>Avail: ${availableCredit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
            </div>
          </div>

          {/* Utilization Bar */}
          <div className="mt-2 mb-1 shrink-0">
            <CardProgressBar
              pct={utilization}
              color={utilization < 10 ? 'var(--pf-pos)' : utilization < 30 ? 'var(--pf-accent)' : 'var(--pf-ochre)'}
              size="standard"
              animated
              ariaLabel="Credit utilization"
            />
          </div>

          {/* Individual Card Breakdown (for H2, H3, H4) */}
          <div className="mt-1 pt-2 border-t border-[var(--pf-border)] divide-y divide-[var(--pf-border)] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {hasLiveCreditCards ? (
              creditCards.slice(0, Math.max(1, getCardRowBudget(effectiveHeight, normalizeDensity(layoutDensity), { hasHero: true, rowHeightPx: 44 }))).map((card: any) => {
                const cardBal = Math.abs(Number(card.balance) || 0);
                const cardLimit = getEffectiveCreditLimit(card, 5000);
                const cardUtil = cardLimit > 0 ? (cardBal / cardLimit) * 100 : 0;
                return (
                  <div key={card.id} className="flex items-center justify-between text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors py-1">
                    <div className="min-w-0 pr-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate font-medium text-[11px] sm:text-xs text-[var(--pf-ink)]">{card.name}</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] hidden sm:inline">({card.orgName || 'Card'})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums text-[11px] sm:text-xs">
                      <span className="font-semibold text-[var(--pf-ink)]">
                        ${cardBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5">
                        ({cardUtil.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              isSimpleFinConnected ? (
                <div className="text-[11px] text-[var(--pf-ink-muted)] py-1 text-center">
                  No credit cards linked in SimpleFIN. 0% credit card debt.
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)] text-xs py-1">
                    <span>Chase Sapphire Preferred</span>
                    <span className="font-medium tabular-nums text-[var(--pf-ink)]">$2,150.00 (14%)</span>
                  </div>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)] text-xs py-1">
                    <span>Amex Gold Card</span>
                    <span className="font-medium tabular-nums text-[var(--pf-ink)]">$1,300.00 (13%)</span>
                  </div>
                </>
              )
            )}
          </div>
        </>
      )}
    </div>
  );
});

// =========================================================================
// 2. GROUPED INCOME CARD (ov_group_income)
// Combines verified salary, dividends & passive earnings; FILTERS OUT ZELLE/TRANSFERS
// =========================================================================
export const GroupedIncomeCard: React.FC<GroupedCardProps> = React.memo(function GroupedIncomeCard({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  incomeTransactions,
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
  rentalProperties,
}) {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;

  // Rental gross income (suppress untouched demo template duplex so real income isn't inflated)
  const rentalPropsList = (
    rentalProperties !== undefined
      ? rentalProperties
      : loadRentalProperties()
  ).filter((p) => p && p.address !== DEFAULT_DEMO_RENTAL_ADDRESS);
  const configuredRentalGrossIncome = rentalPropsList.reduce(
    (sum, p) => sum + calculateRentalMetrics(p).grossMonthlyRent,
    0
  );

  // Filter true income transactions (reusing precomputed rollups when provided)
  const trueIncomeTxs = React.useMemo(
    () =>
      incomeTransactions ??
      transactions.filter((tx) => isTrueIncomeTransaction(tx, accounts, classifications, transactions)),
    [incomeTransactions, transactions, accounts, classifications]
  );
  const incomeMonthsCount = Math.max(1, new Set(trueIncomeTxs.map(tx => String(tx.date || '').slice(0, 7)).filter(Boolean)).size);

  const isBankRentalTx = (tx: any): boolean => {
    const d = String(tx?.description || tx?.name || '').toLowerCase();
    const c = String(tx?.category || '').toLowerCase();
    return d.includes('rental income') || d.includes('tenant rent') || c === 'rental income';
  };

  let bankNonRentalTotal = 0;
  let bankRentalTotal = 0;
  for (const tx of trueIncomeTxs) {
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;
    if (isBankRentalTx(tx)) bankRentalTotal += amt;
    else bankNonRentalTotal += amt;
  }

  const baseEarnedIncome = trueIncomeTxs.length > 0
    ? bankNonRentalTotal / incomeMonthsCount
    : (isSimpleFinConnected ? 0 : 6200);
  const bankRentalMonthly = trueIncomeTxs.length > 0 ? bankRentalTotal / incomeMonthsCount : 0;

  // Deduplicate bank tenant rent deposits against configured Rental Properties module
  const rentalGrossIncome = Math.max(configuredRentalGrossIncome, bankRentalMonthly);
  const usesConfiguredRental = configuredRentalGrossIncome >= bankRentalMonthly && configuredRentalGrossIncome > 0;
  const verifiedMonthlyIncome = baseEarnedIncome + rentalGrossIncome;

  // Group by source / description
  const sourceBreakdown = React.useMemo(() => {
    const list: { name: string; amount: number; isRental?: boolean }[] = [];

    // Add configured rental income streams when Rental module wins dedup
    if (usesConfiguredRental) {
      rentalPropsList.forEach(p => {
        const gross = calculateRentalMetrics(p).grossMonthlyRent;
        if (gross > 0) {
          list.push({
            name: `${p.name} (Rental Income)`,
            amount: gross,
            isRental: true,
          });
        }
      });
    }

    if (trueIncomeTxs.length > 0) {
      const grouped: Record<string, { amount: number; isRental: boolean }> = {};
      trueIncomeTxs.forEach((tx) => {
        const isRent = isBankRentalTx(tx);
        if (usesConfiguredRental && isRent) return;
        const cleanName = cleanTransactionName(tx.description || tx.category || 'Income Stream');
        const prev = grouped[cleanName] || { amount: 0, isRental: isRent };
        prev.amount += (Number(tx.amount) || 0) / incomeMonthsCount;
        prev.isRental = prev.isRental || isRent;
        grouped[cleanName] = prev;
      });
      Object.entries(grouped).forEach(([name, entry]) => {
        if (entry.amount > 0) {
          list.push({ name, amount: entry.amount, isRental: entry.isRental });
        }
      });
    } else if (!isSimpleFinConnected) {
      list.push({ name: 'Tech Corp Direct Deposit (Salary)', amount: 5800.00 });
      list.push({ name: 'Vanguard & HYSA Dividends / Yield', amount: 400.00 });
    }

    return list.sort((a, b) => b.amount - a.amount);
  }, [trueIncomeTxs, incomeMonthsCount, rentalPropsList, usesConfiguredRental, isSimpleFinConnected]);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(effectiveHeight);

  return (
    <div className={clsx("w-full h-full flex flex-col select-text", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <DollarSign className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            Monthly Income
          </h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-[var(--pf-ink-muted)] whitespace-nowrap hidden sm:inline">
            {rentalGrossIncome > 0 ? 'Salary + Rentals' : 'Verified Inflows'}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('income')}
              aria-label="View income details"
              className="group pf-interactive-row pf-pressable p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
              title="View income details"
            >
              <span className="pf-nudge-diag">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        <>
          {/* Band 2: Hero Income (Fixed Top Offset) */}
          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={verifiedMonthlyIncome}
              showSign="always"
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>

          {/* Band 3: Concise Rental / Stream Subtitle */}
          <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums truncate shrink-0">
            {rentalGrossIncome > 0 ? (
              <>
                <span className="sm:hidden">Incl. {formatCompactBalance(rentalGrossIncome)}/mo rent</span>
                <span className="hidden sm:inline">Includes ${rentalGrossIncome.toLocaleString()}/mo rental revenue</span>
              </>
            ) : (
              `${sourceBreakdown.length} verified ${sourceBreakdown.length === 1 ? 'stream' : 'streams'}`
            )}
          </div>
        </>
      ) : (
        <>
          {/* Band 2: Hero Income */}
          <div className={clsx(amountOffset, "shrink-0")}>
            <CurrencyDisplay
              value={verifiedMonthlyIncome}
              showSign="always"
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            <div className="text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums mt-1 truncate">
              {rentalGrossIncome > 0
                ? `Includes $${Math.round(rentalGrossIncome).toLocaleString()}/mo gross rental property revenue`
                : `${sourceBreakdown.length} verified income ${sourceBreakdown.length === 1 ? 'stream' : 'streams'}`}
            </div>
          </div>

          {/* Income Streams Breakdown */}
          <div className="mt-2 pt-2 border-t border-[var(--pf-border)] divide-y divide-[var(--pf-border)] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {sourceBreakdown.slice(0, Math.max(1, getCardRowBudget(effectiveHeight, normalizeDensity(layoutDensity), { hasHero: true, rowHeightPx: 44 }))).map((source, i) => (
              <div key={i} className="flex items-center justify-between text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors py-1">
                <div className="min-w-0 pr-2 flex items-center gap-1.5">
                  {source.isRental ? (
                    <Home className="w-3 h-3 text-[var(--pf-ink-muted)] shrink-0" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-pos)] shrink-0" />
                  )}
                  <span className="truncate font-medium text-[11px] sm:text-xs text-[var(--pf-ink)]">
                    {source.name}
                  </span>
                </div>
                <span className="font-semibold text-[var(--pf-pos-ink)] text-[11px] sm:text-xs tabular-nums shrink-0">
                  +${source.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
});

// =========================================================================
// 3. GROUPED INVESTMENTS CARD (ov_group_investments)
// Combines all taxable brokerage and non-retirement investment accounts
// =========================================================================
export const GroupedInvestmentsCard: React.FC<GroupedCardProps> = React.memo(function GroupedInvestmentsCard({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
}) {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;

  // Filter taxable investment & brokerage accounts (excluding cash & retirement)
  const investAccounts = accounts.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'investment_taxable';
  });

  const totalInvestments = investAccounts.length > 0
    ? investAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0)
    : (isSimpleFinConnected ? 0 : 85100);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(effectiveHeight);

  return (
    <div className={clsx("w-full h-full flex flex-col select-text", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            Brokerage
          </h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-[var(--pf-ink-muted)] whitespace-nowrap hidden sm:inline">
            {investAccounts.length > 0
              ? `${investAccounts.length} ${investAccounts.length === 1 ? 'account' : 'accounts'}`
              : (isSimpleFinConnected ? '0 accounts' : '2 holdings')}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('investments')}
              aria-label="View investments breakdown"
              className="group pf-interactive-row pf-pressable p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
              title="View investments breakdown"
            >
              <span className="pf-nudge-diag">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        <>
          {/* Band 2: Hero Balance (Fixed Top Offset) */}
          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={totalInvestments}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>
          {/* Band 3: Subtitle */}
          <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
            {investAccounts.length > 0
              ? `Combined across ${investAccounts.length} taxable accounts`
              : (isSimpleFinConnected ? 'No brokerage accounts synced' : 'Taxable equities & ETF portfolios')}
          </div>
        </>
      ) : (
        <>
          {/* Band 2: Hero Balance */}
          <div className={clsx(amountOffset, "shrink-0")}>
            <CurrencyDisplay
              value={totalInvestments}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            <div className="text-[11px] leading-tight text-[var(--pf-ink-muted)] mt-1 truncate">
              {investAccounts.length > 0
                ? `Combined across ${investAccounts.length} taxable accounts`
                : (isSimpleFinConnected ? 'No brokerage accounts synced' : 'Taxable equities & ETF portfolios')}
            </div>
          </div>

          {/* Breakdown */}
          <div className="mt-2 pt-2 border-t border-[var(--pf-border)] divide-y divide-[var(--pf-border)] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {investAccounts.length > 0 ? (
              investAccounts.slice(0, Math.max(1, getCardRowBudget(effectiveHeight, normalizeDensity(layoutDensity), { hasHero: true, rowHeightPx: 44 }))).map((acc: any) => {
                const bal = Math.max(0, Number(acc.balance) || 0);
                const pct = totalInvestments > 0 ? (bal / totalInvestments) * 100 : 0;
                return (
                  <div key={acc.id} className="flex items-center justify-between text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors py-1">
                    <div className="min-w-0 pr-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate font-medium text-[11px] sm:text-xs text-[var(--pf-ink)]">{acc.name}</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] hidden sm:inline">({acc.orgName || 'Brokerage'})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums text-[11px] sm:text-xs">
                      <span className="font-semibold text-[var(--pf-ink)]">
                        ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">
                        ({pct.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              isSimpleFinConnected ? (
                <div className="text-[11px] text-[var(--pf-ink-muted)] py-1 text-center">
                  No taxable brokerage accounts linked in SimpleFIN.
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate">Vanguard Taxable Brokerage</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[var(--pf-ink)]">$62,500.00</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">(73%)</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate">Fidelity Individual Account</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[var(--pf-ink)]">$22,600.00</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">(27%)</span>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        </>
      )}
    </div>
  );
});

// =========================================================================
// 4. GROUPED RETIREMENT CARD (ov_group_retirement)
// Combines all 401(k), 403(b), Roth IRAs, Traditional IRAs, and HSAs
// =========================================================================
export const GroupedRetirementCard: React.FC<GroupedCardProps> = React.memo(function GroupedRetirementCard({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
}) {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;

  // Filter retirement accounts
  const retAccounts = accounts.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'investment_retirement';
  });

  const totalRetirement = retAccounts.length > 0
    ? retAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0)
    : (isSimpleFinConnected ? 0 : 45000);

  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(effectiveHeight);

  return (
    <div className={clsx("w-full h-full flex flex-col select-text", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <PiggyBank className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            Retirement Plans
          </h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-[var(--pf-ink-muted)] whitespace-nowrap hidden sm:inline">
            {retAccounts.length > 0
              ? `${retAccounts.length} ${retAccounts.length === 1 ? 'plan' : 'plans'}`
              : (isSimpleFinConnected ? '0 plans' : 'Tax-sheltered')}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('retirement')}
              aria-label="View retirement planning"
              className="group pf-interactive-row pf-pressable p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
              title="View retirement planning"
            >
              <span className="pf-nudge-diag">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        <>
          {/* Band 2: Hero Balance (Fixed Top Offset) */}
          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={totalRetirement}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>
          {/* Band 3: Subtitle */}
          <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] truncate shrink-0">
            {retAccounts.length > 0
              ? `Combined across ${retAccounts.length} 401(k) & IRA plans`
              : (isSimpleFinConnected ? 'No 401(k) or IRA accounts linked' : '401(k) + Roth IRA long-term nest egg')}
          </div>
        </>
      ) : (
        <>
          {/* Band 2: Hero Balance */}
          <div className={clsx(amountOffset, "shrink-0")}>
            <CurrencyDisplay
              value={totalRetirement}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            <div className="text-[11px] leading-tight text-[var(--pf-ink-muted)] mt-1 truncate">
              {retAccounts.length > 0
                ? `Combined across ${retAccounts.length} 401(k) and IRA plans`
                : (isSimpleFinConnected ? 'No 401(k) or IRA accounts found in SimpleFIN' : '401(k) + Roth IRA long-term nest egg')}
            </div>
          </div>

          {/* Breakdown */}
          <div className="mt-2 pt-2 border-t border-[var(--pf-border)] divide-y divide-[var(--pf-border)] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {retAccounts.length > 0 ? (
              retAccounts.slice(0, Math.max(1, getCardRowBudget(effectiveHeight, normalizeDensity(layoutDensity), { hasHero: true, rowHeightPx: 44 }))).map((acc: any) => {
                const bal = Math.max(0, Number(acc.balance) || 0);
                const pct = totalRetirement > 0 ? (bal / totalRetirement) * 100 : 0;
                return (
                  <div key={acc.id} className="flex items-center justify-between text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors py-1">
                    <div className="min-w-0 pr-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate font-medium text-[11px] sm:text-xs text-[var(--pf-ink)]">{acc.name}</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] hidden sm:inline">({acc.orgName || 'Retirement'})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums text-[11px] sm:text-xs">
                      <span className="font-semibold text-[var(--pf-ink)]">
                        ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">
                        ({pct.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              isSimpleFinConnected ? (
                <div className="text-[11px] text-[var(--pf-ink-muted)] py-1 text-center">
                  No tax-advantaged retirement accounts connected in SimpleFIN.
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate">Fidelity 401(k) (Employer Match)</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[var(--pf-ink)]">$30,000.00</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">(67%)</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate">Vanguard Roth IRA</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[var(--pf-ink)]">$15,000.00</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">(33%)</span>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        </>
      )}
    </div>
  );
});

// =========================================================================
// 5. GROUPED CASH & LIQUIDITY CARD (ov_group_cash)
// Combines all checking, savings, HYSA, and depository accounts
// =========================================================================
export const GroupedCashCard: React.FC<GroupedCardProps> = React.memo(function GroupedCashCard({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
}) {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;

  // Filter cash accounts
  const cashAccounts = accounts.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'cash';
  });

  const totalCash = cashAccounts.length > 0
    ? cashAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0)
    : (isSimpleFinConnected ? 0 : 12400);

  const checkingTotal = cashAccounts
    .filter(a => (a.type || '').toLowerCase().includes('check') || (a.name || '').toLowerCase().includes('check'))
    .reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);

  const savingsTotal = totalCash - checkingTotal;
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const heroSizeClass = getKpiHeroSizeClass(effectiveHeight);

  return (
    <div className={clsx("w-full h-full flex flex-col select-text", padding)}>
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <Landmark className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <h2 className={getCardHeaderTitleClass(effectiveHeight)}>
            Liquid Cash
          </h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-[var(--pf-ink-muted)] whitespace-nowrap hidden sm:inline">
            {cashAccounts.length > 0
              ? `${cashAccounts.length} ${cashAccounts.length === 1 ? 'account' : 'accounts'}`
              : 'Liquid funds'}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('cash')}
              aria-label="View cash management"
              className="group pf-interactive-row pf-pressable p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] cursor-pointer"
              title="View cash management"
            >
              <span className="pf-nudge-diag">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        <>
          {/* Band 2: Hero Balance (Fixed Top Offset) */}
          <div className={clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")}>
            <CurrencyDisplay
              value={totalCash}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
          </div>
          {/* Band 3: Subtitle */}
          <div className="mt-auto pt-0.5 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums truncate shrink-0">
            Checking: ${checkingTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} · Savings: ${savingsTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
        </>
      ) : (
        <>
          {/* Band 2: Hero Balance */}
          <div className={clsx(amountOffset, "shrink-0")}>
            <CurrencyDisplay
              value={totalCash}
              animate
              className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)]")}
            />
            <div className="text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums mt-1 truncate">
              Checking: ${checkingTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} · Savings: ${savingsTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
          </div>

          {/* Breakdown */}
          <div className="mt-2 pt-2 border-t border-[var(--pf-border)] divide-y divide-[var(--pf-border)] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {cashAccounts.length > 0 ? (
              cashAccounts.slice(0, Math.max(1, getCardRowBudget(effectiveHeight, normalizeDensity(layoutDensity), { hasHero: true, rowHeightPx: 44 }))).map((acc: any) => {
                const bal = Math.max(0, Number(acc.balance) || 0);
                const pct = totalCash > 0 ? (bal / totalCash) * 100 : 0;
                return (
                  <div key={acc.id} className="flex items-center justify-between text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors py-1">
                    <div className="min-w-0 pr-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate font-medium text-[11px] sm:text-xs text-[var(--pf-ink)]">{acc.name}</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] hidden sm:inline">({acc.orgName || acc.type || 'Bank'})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums text-[11px] sm:text-xs">
                      <span className="font-semibold text-[var(--pf-ink)]">
                        ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">
                        ({pct.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              isSimpleFinConnected ? (
                <div className="text-[11px] text-[var(--pf-ink-muted)] py-1 text-center">
                  No liquid depository accounts linked in SimpleFIN.
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate">Chase Premier Plus Checking</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[var(--pf-ink)]">$4,200.00</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">(34%)</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[var(--pf-ink-sec)] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--pf-ink-muted)] shrink-0" />
                      <span className="truncate">Ally Online Savings (HYSA 4.25%)</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[var(--pf-ink)]">$8,200.00</span>
                      <span className="text-[10px] text-[var(--pf-ink-muted)] ml-1.5 font-medium">(66%)</span>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        </>
      )}
    </div>
  );
});

