import React from 'react';
import {
  CreditCard, DollarSign, TrendingUp, PiggyBank, Banknote,
  ArrowUpRight, ShieldCheck, AlertCircle, Layers, PieChart,
  CheckCircle2, Sparkles, Building2, Wallet, Landmark, Home
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { isTrueIncomeTransaction, cleanTransactionName, formatSmartDate } from '../../lib/transactionUtils';
import { getAccountCategory } from '../../lib/accountClassification';
import { loadRentalProperties, calculateRentalMetrics } from '../../lib/rentalStorage';
import { RentalProperty } from '../../types/rental';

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
  isSimpleFinConnected?: boolean;
  classifications?: any;
  setActiveTab?: (tab: any) => void;
  rentalProperties?: RentalProperty[];
}

// =========================================================================
// 1. GROUPED CREDIT CARDS CARD (ov_group_credit_cards)
// Combines all credit cards, limits, balances, and utilization into one card
// =========================================================================
export const GroupedCreditCardsCard: React.FC<GroupedCardProps> = ({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
}) => {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;
  const isH2 = effectiveHeight === 2;
  const isH3 = effectiveHeight === 3;
  const isH4 = effectiveHeight === 4;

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
    ? creditCards.reduce((sum: number, c: any) => {
        const avail = Number(c.availableBalance);
        const bal = Math.abs(Number(c.balance) || 0);
        if (!isNaN(avail) && avail > 0) return sum + (avail + bal);
        return sum + Math.max(5000, bal * 3);
      }, 0)
    : (isSimpleFinConnected ? 0 : 25000);

  const utilization = totalLimit > 0 ? (totalBalance / totalLimit) * 100 : 0;
  const utilizationTier = utilization < 10 ? 'Optimal' : utilization < 30 ? 'Good' : 'Elevated';

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-zinc-800/60 border border-white/[0.05] flex items-center justify-center shrink-0">
            <CreditCard className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-medium text-[#F4F4F5] truncate">
              Credit Cards Combined
            </h4>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border border-white/[0.06] bg-zinc-800/70 text-zinc-300 tabular-nums">
            {utilization.toFixed(1)}% Utilized ({utilizationTier})
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('spending')}
              className="p-1 text-zinc-400 hover:text-zinc-200 transition-colors"
              title="View spending analysis"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: Cohesive centered block with balanced vertical space and no bottom hugging */
        <div className="flex-1 flex flex-col justify-center min-h-0 py-0.5">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-[#F4F4F5] leading-none">
              ${totalBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#71717A] tabular-nums flex items-center gap-1.5 shrink-0">
              <span>Limit: ${totalLimit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              <span>·</span>
              <span>Avail: ${(totalLimit - totalBalance).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
            </div>
          </div>

          {/* Utilization Bar */}
          <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden mt-2 mb-0.5">
            <div
              className={clsx(
                "h-full rounded-full transition-all duration-500",
                utilization < 10 ? "bg-emerald-500" : utilization < 30 ? "bg-zinc-400" : "bg-amber-500"
              )}
              style={{ width: `${Math.min(100, Math.max(2, utilization))}%` }}
            />
          </div>
        </div>
      ) : (
        <>
          {/* Main Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <div className={clsx(isH2 ? "text-2xl sm:text-3xl" : "text-3xl", "font-semibold tracking-tight tabular-nums text-[#F4F4F5]")}>
                ${totalBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#71717A] tabular-nums mt-0.5 flex items-center gap-2">
                <span>Limit: ${totalLimit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                <span>·</span>
                <span>Avail: ${(totalLimit - totalBalance).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              </div>
            </div>
          </div>

          {/* Utilization Bar */}
          <div className="space-y-1 mb-1 shrink-0">
            <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className={clsx(
                  "h-full rounded-full transition-all duration-500",
                  utilization < 10 ? "bg-emerald-500" : utilization < 30 ? "bg-zinc-400" : "bg-amber-500"
                )}
                style={{ width: `${Math.min(100, Math.max(2, utilization))}%` }}
              />
            </div>
          </div>

          {/* Individual Card Breakdown (for H2, H3, H4) */}
          <div className="pt-2 border-t border-white/[0.06] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {hasLiveCreditCards ? (
              creditCards.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((card: any) => {
                const cardBal = Math.abs(Number(card.balance) || 0);
                const cardLimit = Number(card.availableBalance) > 0 ? (Number(card.availableBalance) + cardBal) : 5000;
                const cardUtil = cardLimit > 0 ? (cardBal / cardLimit) * 100 : 0;
                return (
                  <div key={card.id} className="flex items-center justify-between text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors py-1">
                    <div className="min-w-0 pr-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 shrink-0" />
                      <span className="truncate font-medium text-[11px] sm:text-xs text-zinc-300">{card.name}</span>
                      <span className="text-[10px] text-zinc-500 hidden sm:inline">({card.orgName || 'Card'})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums text-[11px] sm:text-xs">
                      <span className="font-semibold text-[#F4F4F5]">
                        ${cardBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-zinc-500 ml-1.5">
                        ({cardUtil.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              isSimpleFinConnected ? (
                <div className="text-[11px] text-zinc-400 py-1 text-center">
                  No credit cards linked in SimpleFIN. 0% credit card debt.
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[#A1A1AA] text-xs py-1">
                    <span>Chase Sapphire Preferred</span>
                    <span className="font-medium tabular-nums text-[#F4F4F5]">$2,150.00 (14%)</span>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA] text-xs py-1">
                    <span>Amex Gold Card</span>
                    <span className="font-medium tabular-nums text-[#F4F4F5]">$1,300.00 (13%)</span>
                  </div>
                </>
              )
            )}
          </div>
        </>
      )}
    </div>
  );
};

// =========================================================================
// 2. GROUPED INCOME CARD (ov_group_income)
// Combines verified salary, dividends & passive earnings; FILTERS OUT ZELLE/TRANSFERS
// =========================================================================
export const GroupedIncomeCard: React.FC<GroupedCardProps> = ({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  setActiveTab,
  rentalProperties,
}) => {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;
  const isH2 = effectiveHeight === 2;
  const isH3 = effectiveHeight === 3;
  const isH4 = effectiveHeight === 4;

  // Rental gross income
  const rentalPropsList = (rentalProperties && rentalProperties.length > 0)
    ? rentalProperties
    : loadRentalProperties();
  const rentalGrossIncome = rentalPropsList.reduce((sum, p) => sum + calculateRentalMetrics(p).grossMonthlyRent, 0);

  // Filter true income transactions (Salary, Direct Deposit, Dividends, Interest)
  // Strictly filter out Zelle, Venmo, CashApp, and internal transfers
  const trueIncomeTxs = transactions.filter(tx => isTrueIncomeTransaction(tx));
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
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-zinc-800/60 border border-white/[0.05] flex items-center justify-center shrink-0">
            <DollarSign className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-medium text-[#F4F4F5] truncate">
              Verified Earned & Rental Income
            </h4>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-800/70 text-zinc-300 border border-white/[0.06]">
            Salary + Rental Real Estate
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('income')}
              className="p-1 text-zinc-400 hover:text-zinc-200 transition-colors"
              title="View income details"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: Cohesive vertically centered metric */
        <div className="flex-1 flex flex-col justify-center min-h-0 py-0.5">
          <div className="text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-[#F4F4F5] leading-none">
            +${verifiedMonthlyIncome.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#71717A] tabular-nums mt-1 truncate">
            Includes ${rentalGrossIncome.toLocaleString()}/mo gross rental property revenue
          </div>
        </div>
      ) : (
        <>
          {/* Main Total Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <div className={clsx(isH2 ? "text-2xl sm:text-3xl" : "text-3xl", "font-semibold tracking-tight tabular-nums text-[#F4F4F5]")}>
                +${verifiedMonthlyIncome.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#71717A] tabular-nums mt-0.5">
                Includes ${rentalGrossIncome.toLocaleString()}/mo gross rental property revenue
              </div>
            </div>
          </div>

          {/* Income Streams Breakdown */}
          <div className="pt-2 border-t border-white/[0.06] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {sourceBreakdown.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((source, i) => (
              <div key={i} className="flex items-center justify-between text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors py-1">
                <div className="min-w-0 pr-2 flex items-center gap-1.5">
                  {source.isRental ? (
                    <Home className="w-3 h-3 text-zinc-400 shrink-0" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  )}
                  <span className="truncate font-medium text-[11px] sm:text-xs text-zinc-300">
                    {source.name}
                  </span>
                </div>
                <span className="font-semibold text-emerald-400 text-[11px] sm:text-xs tabular-nums shrink-0">
                  +${source.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

// =========================================================================
// 3. GROUPED INVESTMENTS CARD (ov_group_investments)
// Combines all taxable brokerage and non-retirement investment accounts
// =========================================================================
export const GroupedInvestmentsCard: React.FC<GroupedCardProps> = ({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
}) => {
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
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-zinc-800/60 border border-white/[0.05] flex items-center justify-center shrink-0">
            <TrendingUp className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-medium text-[#F4F4F5] truncate">
              Taxable Brokerage Investments
            </h4>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-800/70 text-zinc-300 border border-white/[0.06]">
            {investAccounts.length > 0 ? `${investAccounts.length} Portfolios` : (isSimpleFinConnected ? 'No Portfolios' : '2 Holdings')}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('investments')}
              className="p-1 text-zinc-400 hover:text-zinc-200 transition-colors"
              title="View investments breakdown"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: Cohesive vertically centered metric */
        <div className="flex-1 flex flex-col justify-center min-h-0 py-0.5">
          <div className="text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-[#F4F4F5] leading-none">
            ${totalInvestments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#71717A] mt-1 truncate">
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
              <div className={clsx(isH2 ? "text-2xl sm:text-3xl" : "text-3xl", "font-semibold tracking-tight tabular-nums text-[#F4F4F5]")}>
                ${totalInvestments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#71717A] mt-0.5">
                {investAccounts.length > 0
                  ? `Combined across ${investAccounts.length} taxable accounts`
                  : (isSimpleFinConnected ? 'No brokerage accounts synced' : 'Taxable equities & ETF portfolios')}
              </div>
            </div>
          </div>

          {/* Breakdown */}
          <div className="pt-2 border-t border-white/[0.06] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {investAccounts.length > 0 ? (
              investAccounts.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((acc: any) => {
                const bal = Math.max(0, Number(acc.balance) || 0);
                const pct = totalInvestments > 0 ? (bal / totalInvestments) * 100 : 0;
                return (
                  <div key={acc.id} className="flex items-center justify-between text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors py-1">
                    <div className="min-w-0 pr-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate font-medium text-[11px] sm:text-xs text-zinc-300">{acc.name}</span>
                      <span className="text-[10px] text-zinc-500 hidden sm:inline">({acc.orgName || 'Brokerage'})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums text-[11px] sm:text-xs">
                      <span className="font-semibold text-[#F4F4F5]">
                        ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">
                        ({pct.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              isSimpleFinConnected ? (
                <div className="text-[11px] text-zinc-400 py-1 text-center">
                  No taxable brokerage accounts linked in SimpleFIN.
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[#A1A1AA] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate">Vanguard Taxable Brokerage</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[#F4F4F5]">$62,500.00</span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">(73%)</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate">Fidelity Individual Account</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[#F4F4F5]">$22,600.00</span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">(27%)</span>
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
};

// =========================================================================
// 4. GROUPED RETIREMENT CARD (ov_group_retirement)
// Combines all 401(k), 403(b), Roth IRAs, Traditional IRAs, and HSAs
// =========================================================================
export const GroupedRetirementCard: React.FC<GroupedCardProps> = ({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
}) => {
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
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-zinc-800/60 border border-white/[0.05] flex items-center justify-center shrink-0">
            <PiggyBank className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-medium text-[#F4F4F5] truncate">
              Tax-Advantaged Retirement Nest Egg
            </h4>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-800/70 text-zinc-300 border border-white/[0.06]">
            {retAccounts.length > 0 ? `${retAccounts.length} Plans` : (isSimpleFinConnected ? 'No Plans' : 'Tax-Sheltered')}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('investments')}
              className="p-1 text-zinc-400 hover:text-zinc-200 transition-colors"
              title="View retirement planning"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: Cohesive vertically centered metric */
        <div className="flex-1 flex flex-col justify-center min-h-0 py-0.5">
          <div className="text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-[#F4F4F5] leading-none">
            ${totalRetirement.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#71717A] mt-1 truncate">
            {retAccounts.length > 0
              ? `Combined across ${retAccounts.length} 401(k) and IRA plans`
              : (isSimpleFinConnected ? 'No 401(k) or IRA accounts found in SimpleFIN' : '401(k) + Roth IRA long-term nest egg')}
          </div>
        </div>
      ) : (
        <>
          {/* Main Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <div className={clsx(isH2 ? "text-2xl sm:text-3xl" : "text-3xl", "font-semibold tracking-tight tabular-nums text-[#F4F4F5]")}>
                ${totalRetirement.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#71717A] mt-0.5">
                {retAccounts.length > 0
                  ? `Combined across ${retAccounts.length} 401(k) and IRA plans`
                  : (isSimpleFinConnected ? 'No 401(k) or IRA accounts found in SimpleFIN' : '401(k) + Roth IRA long-term nest egg')}
              </div>
            </div>
          </div>

          {/* Breakdown */}
          <div className="pt-2 border-t border-white/[0.06] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {retAccounts.length > 0 ? (
              retAccounts.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((acc: any) => {
                const bal = Math.max(0, Number(acc.balance) || 0);
                const pct = totalRetirement > 0 ? (bal / totalRetirement) * 100 : 0;
                return (
                  <div key={acc.id} className="flex items-center justify-between text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors py-1">
                    <div className="min-w-0 pr-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate font-medium text-[11px] sm:text-xs text-zinc-300">{acc.name}</span>
                      <span className="text-[10px] text-zinc-500 hidden sm:inline">({acc.orgName || 'Retirement'})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums text-[11px] sm:text-xs">
                      <span className="font-semibold text-[#F4F4F5]">
                        ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">
                        ({pct.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              isSimpleFinConnected ? (
                <div className="text-[11px] text-zinc-400 py-1 text-center">
                  No tax-advantaged retirement accounts connected in SimpleFIN.
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[#A1A1AA] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate">Fidelity 401(k) (Employer Match)</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[#F4F4F5]">$30,000.00</span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">(67%)</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate">Vanguard Roth IRA</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[#F4F4F5]">$15,000.00</span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">(33%)</span>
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
};

// =========================================================================
// 5. GROUPED CASH & LIQUIDITY CARD (ov_group_cash)
// Combines all checking, savings, HYSA, and depository accounts
// =========================================================================
export const GroupedCashCard: React.FC<GroupedCardProps> = ({
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  accounts = [],
  transactions = [],
  isSimpleFinConnected = false,
  classifications = {},
  setActiveTab,
}) => {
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
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-zinc-800/60 border border-white/[0.05] flex items-center justify-center shrink-0">
            <Landmark className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-medium text-[#F4F4F5] truncate">
              Liquid Cash & Reserves
            </h4>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-800/70 text-zinc-300 border border-white/[0.06]">
            {cashAccounts.length > 0 ? `${cashAccounts.length} Depository Accounts` : 'Liquid Funds'}
          </span>
          {setActiveTab && (
            <button
              type="button"
              onClick={() => setActiveTab('cash')}
              className="p-1 text-zinc-400 hover:text-zinc-200 transition-colors"
              title="View cash management"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isH1 ? (
        /* H1 View: Cohesive vertically centered metric */
        <div className="flex-1 flex flex-col justify-center min-h-0 py-0.5">
          <div className="text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-[#F4F4F5] leading-none">
            ${totalCash.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#71717A] tabular-nums mt-1 truncate">
            Liquid Cash: ${checkingTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} · Savings: ${savingsTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
        </div>
      ) : (
        <>
          {/* Main Metric */}
          <div className="space-y-1 my-1 shrink-0">
            <div>
              <div className={clsx(isH2 ? "text-2xl sm:text-3xl" : "text-3xl", "font-semibold tracking-tight tabular-nums text-[#F4F4F5]")}>
                ${totalCash.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#71717A] tabular-nums mt-0.5">
                Liquid Cash: ${checkingTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} · Savings: ${savingsTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
          </div>

          {/* Breakdown */}
          <div className="pt-2 border-t border-white/[0.06] divide-y divide-white/[0.04] text-xs overflow-hidden flex-1 min-h-0 pr-0.5 pb-1">
            {cashAccounts.length > 0 ? (
              cashAccounts.slice(0, effectiveHeight === 2 ? 2 : effectiveHeight === 3 ? 4 : 6).map((acc: any) => {
                const bal = Math.max(0, Number(acc.balance) || 0);
                const pct = totalCash > 0 ? (bal / totalCash) * 100 : 0;
                return (
                  <div key={acc.id} className="flex items-center justify-between text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors py-1">
                    <div className="min-w-0 pr-2 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate font-medium text-[11px] sm:text-xs text-zinc-300">{acc.name}</span>
                      <span className="text-[10px] text-zinc-500 hidden sm:inline">({acc.orgName || acc.type || 'Bank'})</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums text-[11px] sm:text-xs">
                      <span className="font-semibold text-[#F4F4F5]">
                        ${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">
                        ({pct.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              isSimpleFinConnected ? (
                <div className="text-[11px] text-zinc-400 py-1 text-center">
                  No liquid depository accounts linked in SimpleFIN.
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center text-[#A1A1AA] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate">Chase Premier Plus Checking</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[#F4F4F5]">$4,200.00</span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">(34%)</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[#A1A1AA] text-xs py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate">Ally Online Savings (HYSA 4.25%)</span>
                    </div>
                    <div className="tabular-nums text-right shrink-0">
                      <span className="font-medium text-[#F4F4F5]">$8,200.00</span>
                      <span className="text-[10px] text-zinc-500 ml-1.5 font-medium">(66%)</span>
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
};

