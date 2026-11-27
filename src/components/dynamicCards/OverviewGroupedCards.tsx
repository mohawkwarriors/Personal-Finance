import React from 'react';
import {
  CreditCard, DollarSign, TrendingUp, PiggyBank, Banknote,
  ArrowUpRight, ShieldCheck, AlertCircle, Layers, PieChart,
  CheckCircle2, Sparkles, Building2, Wallet, Landmark, Home
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { isTrueIncomeTransaction, cleanTransactionName, formatSmartDate } from '../../lib/transactionUtils';
import { getAccountCategory, getEffectiveCreditLimit } from '../../lib/accountClassification';
import { loadRentalProperties, calculateRentalMetrics } from '../../lib/rentalStorage';
import { RentalProperty } from '../../types/rental';
import { CurrencyDisplay, formatCompactBalance } from '../CurrencyDisplay';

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
  const isH2 = effectiveHeight === 2;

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

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header — KPI Parity */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <CreditCard className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] truncate whitespace-nowrap">
            Credit Cards
          </span>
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
              className="p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer"
              title="View spending analysis"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: KPI-parity hero figure + compact availability & slim utilization bar */
        <div className="flex-1 flex flex-col justify-end min-h-0 pt-1">
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <CurrencyDisplay
              value={totalBalance}
              animate
              className="text-[16px] sm:text-xl md:text-2xl font-semibold text-[var(--pf-ink)] leading-none"
            />
            <span className="hidden sm:inline text-[11px] text-[var(--pf-ink-muted)] tabular-nums whitespace-nowrap shrink-0">
              {formatCompactBalance(availableCredit)} avail
            </span>
          </div>

          <div className="sm:hidden flex items-center justify-between gap-1 text-[10px] text-[var(--pf-ink-muted)] tabular-nums mt-1">
            <span className={clsx("font-medium whitespace-nowrap", utilizationToneClass)}>
              {utilization.toFixed(0)}% used
            </span>
            <span className="whitespace-nowrap truncate">
              {formatCompactBalance(availableCredit)} avail
            </span>
          </div>

          <div className="w-full h-1 rounded-full bg-[var(--pf-surface-alt)] overflow-hidden mt-1.5 sm:mt-2">
            <div className="pf-meter-bar w-full h-full">
              <div
                className={clsx(
                  "w-full h-full rounded-full origin-left transition-transform duration-500 ease-[var(--pf-ease-spring-meter)]",
                  utilization < 10 ? "bg-[var(--pf-pos)]" : utilization < 30 ? "bg-[var(--pf-accent)]" : "bg-[var(--pf-ochre)]"
                )}
                style={{ transform: `scaleX(${Math.min(1, Math.max(0.02, utilization / 100))})` }}
              />
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Main Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <CurrencyDisplay
                value={totalBalance}
                animate
                className={clsx(
                  isH2 ? "text-xl sm:text-2xl md:text-3xl" : "text-2xl sm:text-3xl",
                  "font-semibold text-[var(--pf-ink)]"
                )}
              />
              <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums mt-0.5 flex items-center gap-2">
                <span>Limit: ${totalLimit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                <span>·</span>
                <span>Avail: ${availableCredit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              </div>
            </div>
          </div>

          {/* Utilization Bar */}
          <div className="space-y-1 mb-1 shrink-0">
            <div className="w-full h-1.5 rounded-full bg-[var(--pf-surface-alt)] overflow-hidden">
              <div className="pf-meter-bar w-full h-full">
                <div
                  className={clsx(
                    "w-full h-full rounded-full origin-left transition-transform duration-500 ease-[var(--pf-ease-spring-meter)]",
                    utilization < 10 ? "bg-[var(--pf-pos)]" : utilization < 30 ? "bg-[var(--pf-accent)]" : "bg-[var(--pf-ochre)]"
                  )}
                  style={{ transform: `scaleX(${Math.min(1, Math.max(0.02, utilization / 100))})` }}
                />
              </div>
            </div>
          </div>

          {/* Individual Card Breakdown (for H2, H3, H4) */}
          <div className="pt-2 border-t border-[var(--pf-border)] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {hasLiveCreditCards ? (
              creditCards.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((card: any) => {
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
  const isH2 = effectiveHeight === 2;

  // Rental gross income
  const rentalPropsList = (rentalProperties && rentalProperties.length > 0)
    ? rentalProperties
    : loadRentalProperties();
  const rentalGrossIncome = rentalPropsList.reduce((sum, p) => sum + calculateRentalMetrics(p).grossMonthlyRent, 0);

  // Filter true income transactions (reusing precomputed rollups when provided)
  const trueIncomeTxs = React.useMemo(
    () =>
      incomeTransactions ??
      transactions.filter((tx) => isTrueIncomeTransaction(tx, accounts, classifications, transactions)),
    [incomeTransactions, transactions, accounts, classifications]
  );
  const incomeMonthsCount = Math.max(1, new Set(trueIncomeTxs.map(tx => String(tx.date || '').slice(0, 7)).filter(Boolean)).size);

  const baseEarnedIncome = trueIncomeTxs.length > 0
    ? trueIncomeTxs.reduce((sum, tx) => sum + Number(tx.amount), 0) / incomeMonthsCount
    : (isSimpleFinConnected ? 0 : 6200);

  const verifiedMonthlyIncome = baseEarnedIncome + rentalGrossIncome;

  // Group by source / description
  const sourceBreakdown = React.useMemo(() => {
    const list: { name: string; amount: number; isRental?: boolean }[] = [];

    // Add rental income streams first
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

    if (trueIncomeTxs.length > 0) {
      const grouped: Record<string, number> = {};
      trueIncomeTxs.forEach((tx) => {
        const cleanName = cleanTransactionName(tx.description || tx.category || 'Income Stream');
        grouped[cleanName] = (grouped[cleanName] || 0) + Number(tx.amount) / incomeMonthsCount;
      });
      Object.entries(grouped).forEach(([name, amount]) => {
        list.push({ name, amount });
      });
    } else if (!isSimpleFinConnected) {
      list.push({ name: 'Tech Corp Direct Deposit (Salary)', amount: 5800.00 });
      list.push({ name: 'Vanguard & HYSA Dividends / Yield', amount: 400.00 });
    }

    return list.sort((a, b) => b.amount - a.amount);
  }, [trueIncomeTxs, incomeMonthsCount, rentalPropsList, isSimpleFinConnected]);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header — KPI Parity */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <DollarSign className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] truncate whitespace-nowrap">
            Monthly Income
          </span>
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
              className="p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer"
              title="View income details"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: KPI-parity hero figure + concise rental subtitle */
        <div className="flex-1 flex flex-col justify-end min-h-0 pt-1">
          <CurrencyDisplay
            value={verifiedMonthlyIncome}
            showSign="always"
            animate
            className="text-[16px] sm:text-xl md:text-2xl font-semibold text-[var(--pf-ink)] leading-none"
          />
          <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums mt-1.5 truncate">
            {rentalGrossIncome > 0 ? (
              <>
                <span className="sm:hidden">Incl. {formatCompactBalance(rentalGrossIncome)}/mo rent</span>
                <span className="hidden sm:inline">Includes ${rentalGrossIncome.toLocaleString()}/mo rental revenue</span>
              </>
            ) : (
              `${sourceBreakdown.length} verified ${sourceBreakdown.length === 1 ? 'stream' : 'streams'}`
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Main Total Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <CurrencyDisplay
                value={verifiedMonthlyIncome}
                showSign="always"
                animate
                className={clsx(
                  isH2 ? "text-xl sm:text-2xl md:text-3xl" : "text-2xl sm:text-3xl",
                  "font-semibold text-[var(--pf-ink)]"
                )}
              />
              <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums mt-0.5">
                Includes ${rentalGrossIncome.toLocaleString()}/mo gross rental property revenue
              </div>
            </div>
          </div>

          {/* Income Streams Breakdown */}
          <div className="pt-2 border-t border-[var(--pf-border)] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {sourceBreakdown.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((source, i) => (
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
  const isH2 = effectiveHeight === 2;

  // Filter taxable investment & brokerage accounts (excluding cash & retirement)
  const investAccounts = accounts.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'investment_taxable';
  });

  const totalInvestments = investAccounts.length > 0
    ? investAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0)
    : (isSimpleFinConnected ? 0 : 85100);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header — KPI Parity */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] truncate whitespace-nowrap">
            Brokerage
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-[var(--pf-ink-muted)] whitespace-nowrap">
            {investAccounts.length > 0
              ? `${investAccounts.length} ${investAccounts.length === 1 ? 'account' : 'accounts'}`
              : (isSimpleFinConnected ? '0 accounts' : '2 holdings')}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('investments')}
              aria-label="View investments breakdown"
              className="pf-pressable p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer"
              title="View investments breakdown"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: KPI-parity hero figure */
        <div className="flex-1 flex flex-col justify-end min-h-0 pt-1">
          <CurrencyDisplay
            value={totalInvestments}
            animate
            className="text-[16px] sm:text-xl md:text-2xl font-semibold text-[var(--pf-ink)] leading-none"
          />
          <div className="text-[11px] text-[var(--pf-ink-muted)] mt-1.5 truncate">
            {investAccounts.length > 0
              ? `Combined across ${investAccounts.length} taxable accounts`
              : (isSimpleFinConnected ? 'No brokerage accounts synced' : 'Taxable equities & ETF portfolios')}
          </div>
        </div>
      ) : (
        <>
          {/* Main Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <CurrencyDisplay
                value={totalInvestments}
                animate
                className={clsx(
                  isH2 ? "text-xl sm:text-2xl md:text-3xl" : "text-2xl sm:text-3xl",
                  "font-semibold text-[var(--pf-ink)]"
                )}
              />
              <div className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                {investAccounts.length > 0
                  ? `Combined across ${investAccounts.length} taxable accounts`
                  : (isSimpleFinConnected ? 'No brokerage accounts synced' : 'Taxable equities & ETF portfolios')}
              </div>
            </div>
          </div>

          {/* Breakdown */}
          <div className="pt-2 border-t border-[var(--pf-border)] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {investAccounts.length > 0 ? (
              investAccounts.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((acc: any) => {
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
  const isH2 = effectiveHeight === 2;

  // Filter retirement accounts
  const retAccounts = accounts.filter((a: any) => {
    return getAccountCategory(a, classifications) === 'investment_retirement';
  });

  const totalRetirement = retAccounts.length > 0
    ? retAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0)
    : (isSimpleFinConnected ? 0 : 45000);

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header — KPI Parity */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <PiggyBank className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] truncate whitespace-nowrap">
            Retirement Plans
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-[var(--pf-ink-muted)] whitespace-nowrap">
            {retAccounts.length > 0
              ? `${retAccounts.length} ${retAccounts.length === 1 ? 'plan' : 'plans'}`
              : (isSimpleFinConnected ? '0 plans' : 'Tax-sheltered')}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('retirement')}
              aria-label="View retirement planning"
              className="p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer"
              title="View retirement planning"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: KPI-parity hero figure */
        <div className="flex-1 flex flex-col justify-end min-h-0 pt-1">
          <CurrencyDisplay
            value={totalRetirement}
            animate
            className="text-[16px] sm:text-xl md:text-2xl font-semibold text-[var(--pf-ink)] leading-none"
          />
          <div className="text-[11px] text-[var(--pf-ink-muted)] mt-1.5 truncate">
            {retAccounts.length > 0
              ? `Combined across ${retAccounts.length} 401(k) & IRA plans`
              : (isSimpleFinConnected ? 'No 401(k) or IRA accounts linked' : '401(k) + Roth IRA long-term nest egg')}
          </div>
        </div>
      ) : (
        <>
          {/* Main Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <CurrencyDisplay
                value={totalRetirement}
                animate
                className={clsx(
                  isH2 ? "text-xl sm:text-2xl md:text-3xl" : "text-2xl sm:text-3xl",
                  "font-semibold text-[var(--pf-ink)]"
                )}
              />
              <div className="text-[11px] text-[var(--pf-ink-muted)] mt-0.5">
                {retAccounts.length > 0
                  ? `Combined across ${retAccounts.length} 401(k) and IRA plans`
                  : (isSimpleFinConnected ? 'No 401(k) or IRA accounts found in SimpleFIN' : '401(k) + Roth IRA long-term nest egg')}
              </div>
            </div>
          </div>

          {/* Breakdown */}
          <div className="pt-2 border-t border-[var(--pf-border)] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {retAccounts.length > 0 ? (
              retAccounts.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((acc: any) => {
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
  const isH2 = effectiveHeight === 2;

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

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header — KPI Parity */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <Landmark className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]" />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] truncate whitespace-nowrap">
            Liquid Cash
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-[var(--pf-ink-muted)] whitespace-nowrap">
            {cashAccounts.length > 0
              ? `${cashAccounts.length} ${cashAccounts.length === 1 ? 'account' : 'accounts'}`
              : 'Liquid funds'}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('cash')}
              aria-label="View cash management"
              className="pf-pressable p-0.5 text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] transition-colors cursor-pointer"
              title="View cash management"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: KPI-parity hero figure */
        <div className="flex-1 flex flex-col justify-end min-h-0 pt-1">
          <CurrencyDisplay
            value={totalCash}
            animate
            className="text-[16px] sm:text-xl md:text-2xl font-semibold text-[var(--pf-ink)] leading-none"
          />
          <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums mt-1.5 truncate">
            Checking: ${checkingTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} · Savings: ${savingsTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
        </div>
      ) : (
        <>
          {/* Main Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <CurrencyDisplay
                value={totalCash}
                animate
                className={clsx(
                  isH2 ? "text-xl sm:text-2xl md:text-3xl" : "text-2xl sm:text-3xl",
                  "font-semibold text-[var(--pf-ink)]"
                )}
              />
              <div className="text-[11px] text-[var(--pf-ink-muted)] tabular-nums mt-0.5">
                Checking: ${checkingTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} · Savings: ${savingsTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
          </div>

          {/* Breakdown */}
          <div className="pt-2 border-t border-[var(--pf-border)] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {cashAccounts.length > 0 ? (
              cashAccounts.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((acc: any) => {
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

