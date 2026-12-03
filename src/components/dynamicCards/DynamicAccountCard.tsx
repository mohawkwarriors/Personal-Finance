import React from 'react';
import {
  Wallet, Banknote, LineChart, PiggyBank, CreditCard, Scale,
  ArrowDownCircle, ArrowUpCircle, ExternalLink, ShieldCheck,
  Building2, Landmark
} from 'lucide-react';
import clsx from 'clsx';
import { CARD_DESIGN_RULES, CardHeight, CardSize, getCardPadding, getKpiAmountOffsetClass, getKpiHeroSizeClass } from '../../layoutConfig';
import { cleanTransactionName, formatSmartDate, isTransactionMatchForAccount } from '../../lib/transactionUtils';
import { AccountClassificationMap, AccountOwnership, OWNERSHIP_CONFIG, getAccountCategory } from '../../lib/accountClassification';
import { ContainerIcon } from '../ContainerIcon';
import { CurrencyDisplay } from '../CurrencyDisplay';

const ORG_STOP_WORDS = new Set([
  'bank', 'banking', 'investments', 'investment', 'financial', 'finance',
  'equity', 'account', 'accounts', 'center', 'services', 'service', 'group',
  'corp', 'corporation', 'inc', 'llc', 'co', 'company', 'na', 'national',
  'association', 'credit', 'union', 'fcu', 'brokerage', 'securities',
  'holdings', 'wealth', 'management', 'advisors', 'trust', 'usa', 'us',
  'the', 'of', 'and', 'for',
]);

/**
 * Returns true when the institution subtitle (orgName) repeats the brand already
 * shown in the account title (e.g. "Fidelity Individual (6359)" + "Fidelity Investments",
 * or "Charles Schwab Equity Awards" + "Charles Schwab Equity Account Center").
 */
function isInstitutionRedundantInTitle(title: string, orgName: string | null): boolean {
  if (!orgName || !title) return true;
  const normTitle = title.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const normOrg = orgName.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normOrg || normTitle === normOrg || normTitle.includes(normOrg)) return true;

  const brandTokens = normOrg.split(' ').filter((w) => w.length >= 2 && !ORG_STOP_WORDS.has(w));
  if (brandTokens.length === 0) return true;
  if (brandTokens.every((tok) => normTitle.includes(tok))) return true;

  if (normOrg.includes('schwab') && normTitle.includes('schwab')) return true;
  if (normOrg.includes('american express') && normTitle.includes('amex')) return true;
  if (normOrg.includes('jpmorgan') && normTitle.includes('chase')) return true;
  if (normOrg.includes('goldman') && normTitle.includes('marcus')) return true;

  return false;
}

export interface DynamicAccountCardProps {
  cardId: string;
  account: any;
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
  transactions?: any[];
  transactionsByAccount?: Map<string, any[]>;
  setActiveTab?: (tab: any) => void;
  customTitles?: Record<string, string>;
  customIcons?: Record<string, string>;
  classifications?: AccountClassificationMap;
}

export const DynamicAccountCard: React.FC<DynamicAccountCardProps> = React.memo(function DynamicAccountCard({
  cardId,
  account,
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  transactions = [],
  transactionsByAccount,
  setActiveTab,
  customTitles = {},
  customIcons = {},
  classifications = {},
}) {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;
  const isH3 = effectiveHeight === 3;
  const isH4 = effectiveHeight === 4;

  const accName = account?.name || 'Account';
  const customTitle = customTitles[cardId] || accName;

  // Skip transaction filtering entirely on H1 cards (recent activity is not rendered at H1)
  const accountTxs = React.useMemo(() => {
    if (!account || isH1) return [];
    if (transactionsByAccount && account.id != null) {
      const indexed = transactionsByAccount.get(String(account.id));
      if (indexed) return indexed;
    }
    return transactions.filter((tx) => isTransactionMatchForAccount(tx, account, customTitle));
  }, [account, isH1, transactionsByAccount, transactions, customTitle]);

  if (!account) return null;

  const accCategory = getAccountCategory(account, classifications);
  const orgName = account.orgName || null;
  const balance = Number(account.balance) || 0;
  const availBalance =
    account.availableBalance !== undefined && account.availableBalance !== null
      ? Number(account.availableBalance)
      : null;

  const isLiability = accCategory === 'credit_card' || accCategory === 'loan_debt' || balance < 0;
  const isRetirement = accCategory === 'investment_retirement';
  const isInvestment = accCategory === 'investment_taxable';

  // Pick Icon
  let Icon = Banknote;
  if (isLiability) {
    Icon = CreditCard;
  } else if (isRetirement) {
    Icon = PiggyBank;
  } else if (isInvestment) {
    Icon = LineChart;
  }

  const showOrgSubtitle = Boolean(orgName) && !isInstitutionRedundantInTitle(customTitle, orgName);
  const showUninvestedCash =
    CARD_DESIGN_RULES.accountCard.showUninvestedCashOnInvestmentAccounts &&
    (isInvestment || isRetirement) &&
    availBalance !== null &&
    Number.isFinite(availBalance) &&
    availBalance > 0.01 &&
    Math.abs(availBalance - balance) > 0.01;

  const displayBalance = isLiability && balance > 0 ? -balance : balance;
  const amountOffset = getKpiAmountOffsetClass(layoutDensity);
  const hasFooterMeta = showUninvestedCash || showOrgSubtitle;
  const heroSizeClass = getKpiHeroSizeClass(effectiveHeight, {
    standalone: isH1 && !hasFooterMeta,
  });

  return (
    <div
      className={clsx(
        "w-full h-full flex flex-col select-text",
        padding
      )}
    >
      {/* Band 1: Single-line Header */}
      <div className="h-5 sm:h-6 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center shrink-0">
            <ContainerIcon
              iconId={customIcons[cardId]}
              defaultIcon={Icon}
              className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[var(--pf-ink-muted)]"
            />
          </div>
          <span className="text-[11px] sm:text-xs md:text-sm font-medium text-[var(--pf-ink-sec)] block truncate whitespace-nowrap">
            {customTitle}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {(account.ownership === 'saahir' || account.ownership === 'yasmeen' || account.ownership === 'joint') && (
            <span
              className={clsx(
                "text-[10px] sm:text-[11px] font-medium px-1.5 sm:px-2 py-0.5 rounded-full border shrink-0 transition-colors",
                OWNERSHIP_CONFIG[account.ownership as AccountOwnership].badge
              )}
            >
              {OWNERSHIP_CONFIG[account.ownership as AccountOwnership].label}
            </span>
          )}
        </div>
      </div>

      {/* Band 2: Hero Balance (Vertically centered in empty H1 space when no footer metadata) */}
      <div
        className={clsx(
          isH1 && !hasFooterMeta
            ? "flex-1 flex items-center min-w-0 pt-1"
            : clsx(amountOffset, "flex items-baseline shrink-0 min-w-0")
        )}
      >
        <CurrencyDisplay
          value={displayBalance}
          animate
          className={clsx(heroSizeClass, "font-semibold text-[var(--pf-ink)] leading-none")}
        />
      </div>

      {/* Band 3: Uninvested Cash (Investment/Retirement only) & Institution Metadata */}
      {hasFooterMeta && (
        <div
          className={clsx(
            "flex items-center min-w-0 text-[10.5px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] tabular-nums font-normal shrink-0",
            isH1 ? "mt-auto pt-0.5" : "mt-1"
          )}
        >
          {showUninvestedCash && (
            <span className="shrink-0 whitespace-nowrap">
              Uninvested cash:{' '}
              <span className="font-medium text-[var(--pf-ink-sec)]">
                ${availBalance!.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </span>
          )}
          {showUninvestedCash && showOrgSubtitle && (
            <span className="mx-1.5 opacity-50 shrink-0" aria-hidden="true">·</span>
          )}
          {showOrgSubtitle && (
            <span className="truncate whitespace-nowrap">
              {orgName}
            </span>
          )}
        </div>
      )}

      {/* Detailed stats & recent activity for H2, H3, H4 */}
      {!isH1 && (
        <div className="mt-2 pt-2 border-t border-[var(--pf-border)] space-y-1.5 text-xs overflow-hidden min-h-0 flex-1 pr-0.5">
          {accountTxs.length > 0 ? (
            <div>
              <span className="text-[10px] uppercase tracking-wider font-medium text-[var(--pf-ink-muted)] block mb-1">Recent Activity</span>
              <div className="divide-y divide-white/[0.05]">
                {accountTxs.slice(0, isH4 ? 6 : isH3 ? 4 : 2).map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between text-[var(--pf-ink-sec)] py-1.5 first:pt-0.5 hover:text-[var(--pf-ink)] transition-colors">
                    <div className="min-w-0 pr-2">
                      <span className="text-sm md:text-xs truncate block font-medium text-[var(--pf-ink)]">{cleanTransactionName(tx.description)}</span>
                      <span className="text-xs md:text-[10px] text-[var(--pf-ink-muted)]">{formatSmartDate(tx.date)}</span>
                    </div>
                    <span className={clsx(
                      "text-sm md:text-xs font-semibold tabular-nums shrink-0",
                      tx.amount > 0 ? "text-[var(--pf-pos-ink)]" : "text-[var(--pf-ink)]"
                    )}>
                      {tx.amount > 0 ? '+' : ''}${Math.abs(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-xs md:text-[11px] text-[var(--pf-ink-muted)] py-1">
              <span>No recent transactions</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
