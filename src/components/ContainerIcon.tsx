import React from 'react';
import {
  Wallet, Banknote, LineChart, PiggyBank, CreditCard, ShieldCheck,
  Sparkles, Home, Landmark, Building2, Scale, Activity, Flame, Layers,
  Receipt, ArrowUpCircle, ArrowDownCircle, Briefcase, LucideIcon
} from 'lucide-react';
import { BrandIcon } from './BrandIcon';

export interface ContainerIconProps {
  iconId?: string; // 'app_icon' | 'wallet' | 'banknote' | 'line_chart' | 'piggy_bank' | 'credit_card' | 'shield' | 'sparkles' | 'home' | 'landmark' | 'building'
  defaultIcon?: LucideIcon;
  className?: string;
}

export interface ContainerIconOption {
  id: string;
  label: string;
  icon: any;
  isBrand?: boolean;
}

export const CONTAINER_ICON_OPTIONS: ContainerIconOption[] = [
  { id: 'app_icon', label: 'Application Icon (Brand Emblem)', icon: BrandIcon, isBrand: true },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'banknote', label: 'Banknote / Cash', icon: Banknote },
  { id: 'line_chart', label: 'Line Chart / Investment', icon: LineChart },
  { id: 'piggy_bank', label: 'Piggy Bank / Savings', icon: PiggyBank },
  { id: 'credit_card', label: 'Credit Card / Debt', icon: CreditCard },
  { id: 'shield', label: 'Shield Check / Protection', icon: ShieldCheck },
  { id: 'sparkles', label: 'Sparkles / AI Insights', icon: Sparkles },
  { id: 'home', label: 'Home & Primary Residence', icon: Home },
  { id: 'landmark', label: 'Landmark Bank', icon: Landmark },
  { id: 'building', label: 'Building / Real Estate', icon: Building2 },
  { id: 'briefcase', label: 'Briefcase / Income', icon: Briefcase },
  { id: 'receipt', label: 'Receipt / Expenses', icon: Receipt },
  { id: 'activity', label: 'Activity / Pulse', icon: Activity },
] as const;

export const ContainerIcon: React.FC<ContainerIconProps> = ({
  iconId,
  defaultIcon: DefaultIcon = Banknote,
  className = 'w-4 h-4 text-emerald-400',
}) => {
  if (iconId === 'app_icon' || iconId === 'brand' || iconId === 'currency_sigil' || iconId === 'application') {
    return <BrandIcon showContainer={false} className={className} />;
  }

  const option = CONTAINER_ICON_OPTIONS.find((opt) => opt.id === iconId);
  if (option && !option.isBrand) {
    const IconComponent = option.icon as LucideIcon;
    return <IconComponent className={className} />;
  }

  if (DefaultIcon) {
    return <DefaultIcon className={className} />;
  }

  return <BrandIcon showContainer={false} className={className} />;
};
