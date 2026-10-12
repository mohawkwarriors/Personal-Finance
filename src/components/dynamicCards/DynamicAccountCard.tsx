import React from 'react';
import {
  Wallet, Banknote, LineChart, PiggyBank, CreditCard, Scale,
  ArrowDownCircle, ArrowUpCircle, ExternalLink, ShieldCheck,
  Building2, Landmark, CheckCircle2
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
  THEME,
  transactions = [],
  setActiveTab,
  customTitles = {},
  customIcons = {},
}) => {
  const effectiveHeight: CardHeight = (Number(cardHeight) >= 1 && Number(cardHeight) <= 4) ? (Number(cardHeight) as CardHeight) : 2;
  const padding = getCardPadding(effectiveHeight);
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

  // Pick Icon & Color scheme
  let Icon = Banknote;
  let iconColor = 'text-emerald-400';
  let iconBg = 'bg-emerald-500/10';
  let badgeText = isCash ? (accType.includes('sav') ? 'Savings' : 'Cash') : 'Account';
  let badgeColor = 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';

  if (isLiability) {
    Icon = CreditCard;
    iconColor = 'text-rose-400';
    iconBg = 'bg-rose-500/10';
    badgeText = accType.includes('mortgage') ? 'Mortgage' : accType.includes('loan') ? 'Loan' : 'Credit Card';
    badgeColor = 'text-rose-400 bg-rose-500/10 border-rose-500/20';
  } else if (isRetirement) {
    Icon = PiggyBank;
    iconColor = 'text-purple-400';
    iconBg = 'bg-purple-500/10';
    badgeText = 'Retirement';
    badgeColor = 'text-purple-400 bg-purple-500/10 border-purple-500/20';
  } else if (isInvestment) {
    Icon = LineChart;
    iconColor = 'text-blue-400';
    iconBg = 'bg-blue-500/10';
    badgeText = 'Brokerage';
    badgeColor = 'text-blue-400 bg-blue-500/10 border-blue-500/20';
  }

  return (
    <div className={clsx("w-full h-full flex flex-col justify-between select-text", padding)}>
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className={clsx("w-6 h-6 rounded-lg flex items-center justify-center shrink-0", iconBg)}>
            <ContainerIcon
              iconId={customIcons[cardId]}
              defaultIcon={Icon}
              className={clsx("w-3.5 h-3.5", iconColor)}
            />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm md:text-xs lg:text-sm font-semibold text-[#F4F4F5] truncate">
              {customTitle}
            </h4>
            {orgName && orgName !== accName && (
              <span className="text-xs md:text-[10px] text-zinc-500 block truncate leading-none mt-0.5">
                {orgName}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {account.ownership && account.ownership !== 'joint' && (
            <span
              className={clsx(
                "text-xs md:text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0",
                account.ownership === 'saahir'
                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                  : 'text-purple-400 bg-purple-500/10 border-purple-500/20'
              )}
            >
              {account.ownership === 'saahir' ? 'Saahir' : 'Yasmeen'}
            </span>
          )}
          {account.ownership === 'joint' && (
            <span className="text-xs md:text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 text-indigo-400 bg-indigo-500/10 border-indigo-500/20">
              Joint
            </span>
          )}
        </div>
      </div>

      {/* Main Balance */}
      <div className={clsx(isH1 ? "flex items-baseline justify-between gap-2" : "space-y-1 my-1")}>
        <div>
          <div className={clsx(
            isH1 ? "text-xl sm:text-2xl" : isH2 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl",
            "font-semibold tracking-tight",
            isLiability ? "text-rose-400" : "text-[#F4F4F5]"
          )}>
            {isLiability ? '-' : ''}${Math.abs(balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          {availBalance !== null && availBalance !== balance && (
            <div className="text-xs md:text-[11px] text-[#71717A] mt-0.5">
              Available: ${Math.max(0, availBalance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          )}
        </div>
      </div>

      {/* Detailed stats & recent activity for H2, H3, H4 */}
      {!isH1 && (
        <div className="pt-2 border-t border-[#27272A]/80 space-y-1.5 text-xs overflow-hidden min-h-0 flex-1 pr-0.5">
          {accountTxs.length > 0 ? (
            <div className="space-y-1">
              <span className="text-xs md:text-[10px] uppercase font-bold text-zinc-500 block">Recent Activity</span>
              {accountTxs.slice(0, isH4 ? 6 : isH3 ? 4 : 2).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between text-zinc-300 py-0.5 hover:text-white transition-colors">
                  <div className="min-w-0 pr-2">
                    <span className="text-sm md:text-xs truncate block font-semibold">{cleanTransactionName(tx.description)}</span>
                    <span className="text-xs md:text-[10px] text-zinc-500">{formatSmartDate(tx.date)}</span>
                  </div>
                  <span className={clsx(
                    "text-sm md:text-xs font-mono font-bold shrink-0",
                    tx.amount > 0 ? "text-emerald-400" : "text-zinc-300"
                  )}>
                    {tx.amount > 0 ? '+' : ''}${Math.abs(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs md:text-[11px] text-zinc-400 py-1 flex items-center justify-between">
              <span>Account Status</span>
              <span className="text-emerald-400 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Active & Synced
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
