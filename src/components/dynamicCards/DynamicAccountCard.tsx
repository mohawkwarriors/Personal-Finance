import React from 'react';
import {
  Wallet, Banknote, LineChart, PiggyBank, CreditCard, Scale,
  ArrowDownCircle, ArrowUpCircle, ExternalLink, ShieldCheck,
  Building2, Landmark
} from 'lucide-react';
import clsx from 'clsx';
import { CardHeight, CardSize, getCardPadding } from '../../layoutConfig';
import { cleanTransactionName, formatSmartDate, isTransactionMatchForAccount } from '../../lib/transactionUtils';
import { ContainerIcon } from '../ContainerIcon';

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
  setActiveTab?: (tab: any) => void;
  customTitles?: Record<string, string>;
  customIcons?: Record<string, string>;
}

export const DynamicAccountCard: React.FC<DynamicAccountCardProps> = ({
  cardId,
  account,
  cardHeight = 2,
  cardWidth = 'medium',
  layoutDensity,
  THEME,
  transactions = [],
  setActiveTab,
  customTitles = {},
  customIcons = {},
}) => {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight, layoutDensity);
  const isH1 = effectiveHeight === 1;
  const isH2 = effectiveHeight === 2;
  const isH3 = effectiveHeight === 3;
  const isH4 = effectiveHeight === 4;

  if (!account) return null;

  const accType = (account.type || '').toLowerCase();
  const accName = account.name || 'Account';
  const customTitle = customTitles[cardId] || accName;
  const orgName = account.orgName || null;
  const balance = Number(account.balance) || 0;
  const availBalance = account.availableBalance !== undefined && account.availableBalance !== null
    ? Number(account.availableBalance)
    : null;

  const isLiability = accType.includes('credit') || accType.includes('loan') || accType.includes('mortgage') || balance < 0;
  const isRetirement = accType.includes('retirement') || accType.includes('401') || accType.includes('ira') || accType.includes('roth');
  const isInvestment = !isRetirement && (accType.includes('invest') || accType.includes('brokerage') || accType.includes('stock') || accType.includes('crypto'));
  const isCash = !isLiability && !isInvestment && !isRetirement;

  // Filter transactions for this specific account
  const accountTxs = transactions.filter((tx) => {
    return isTransactionMatchForAccount(tx, account, customTitle);
  });

  // Pick Icon
  let Icon = Banknote;
  if (isLiability) {
    Icon = CreditCard;
  } else if (isRetirement) {
    Icon = PiggyBank;
  } else if (isInvestment) {
    Icon = LineChart;
  }

  const showAvailableSubtitle =
    availBalance !== null &&
    Math.abs(availBalance - balance) > 0.005 &&
    (isCash || isLiability || availBalance > 0);

  return (
    <div
      className={clsx(
        "w-full h-full flex flex-col select-text",
        isH1 ? "justify-center gap-1.5" : "justify-between",
        padding
      )}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-zinc-800/60 border border-white/[0.05] flex items-center justify-center shrink-0">
            <ContainerIcon
              iconId={customIcons[cardId]}
              defaultIcon={Icon}
              className="w-3.5 h-3.5 text-zinc-400"
            />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm md:text-xs lg:text-sm font-semibold text-[#F4F4F5] truncate leading-tight">
              {customTitle}
            </h4>
            {orgName && orgName !== accName && (
              <span className="text-xs md:text-[10px] text-zinc-500 block truncate leading-tight mt-0.5">
                {orgName}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {account.ownership && account.ownership !== 'joint' && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0 text-zinc-400 bg-zinc-800/60 border-white/[0.06]">
              {account.ownership === 'saahir' ? 'Saahir' : 'Yasmeen'}
            </span>
          )}
          {account.ownership === 'joint' && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0 text-zinc-400 bg-zinc-800/60 border-white/[0.06]">
              Joint
            </span>
          )}
        </div>
      </div>

      {/* Main Balance */}
      <div className={clsx(isH1 ? "flex items-baseline justify-between gap-2 min-w-0" : "space-y-1 my-1")}>
        <div className={clsx(
          isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl",
          "font-semibold tracking-tight tabular-nums text-[#F4F4F5] leading-tight truncate"
        )}>
          {isLiability && balance > 0 ? '-' : balance < 0 ? '-' : ''}${Math.abs(balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
        {showAvailableSubtitle && (
          <div className={clsx(
            "text-[11px] text-zinc-400 tabular-nums font-normal shrink-0",
            isH1 ? "leading-tight" : "mt-0.5 leading-normal"
          )}>
            Available: ${Math.max(0, availBalance!).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        )}
      </div>

      {/* Detailed stats & recent activity for H2, H3, H4 */}
      {!isH1 && (
        <div className="pt-2 border-t border-white/[0.06] space-y-1.5 text-xs overflow-hidden min-h-0 flex-1 pr-0.5">
          {accountTxs.length > 0 ? (
            <div>
              <span className="text-[10px] uppercase tracking-wider font-medium text-zinc-500 block mb-1">Recent Activity</span>
              <div className="divide-y divide-white/[0.05]">
                {accountTxs.slice(0, isH4 ? 6 : isH3 ? 4 : 2).map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between text-zinc-300 py-1.5 first:pt-0.5 hover:text-white transition-colors">
                    <div className="min-w-0 pr-2">
                      <span className="text-sm md:text-xs truncate block font-medium text-[#F4F4F5]">{cleanTransactionName(tx.description)}</span>
                      <span className="text-xs md:text-[10px] text-zinc-500">{formatSmartDate(tx.date)}</span>
                    </div>
                    <span className={clsx(
                      "text-sm md:text-xs font-mono font-semibold tabular-nums shrink-0",
                      tx.amount > 0 ? "text-emerald-400" : "text-zinc-200"
                    )}>
                      {tx.amount > 0 ? '+' : ''}${Math.abs(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-xs md:text-[11px] text-zinc-500 py-1">
              <span>No recent transactions</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
