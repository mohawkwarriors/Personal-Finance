import type { AccountOwnership } from '../lib/accountClassification';

export type PerkCadence =
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'annual_calendar'
  | 'annual_cardmember'
  | 'multi_year'
  | 'one_time';

export type PerkMatchMode = 'credit' | 'spend' | 'manual_only';

export type PerkKind = 'credit' | 'benefit' | 'sub_tracker' | 'offer';

export type PerkCategory =
  | 'travel'
  | 'dining'
  | 'entertainment'
  | 'retail'
  | 'rideshare'
  | 'wellness'
  | 'fee_credit'
  | 'certificate'
  | 'offer'
  | 'bonus'
  | 'other';

export type RewardPointsCurrency =
  | 'amex_mr'
  | 'chase_ur'
  | 'capital_one'
  | 'citi_typ'
  | 'bilt'
  | 'cash_back'
  | 'airline'
  | 'hotel'
  | 'custom';

export type PerkStatus = 'used' | 'partially_used' | 'unused' | 'snoozed' | 'expired';

export type PerkUrgency = 'critical' | 'soon' | 'open' | 'done';

export interface TrackedRewardCard {
  id: string;
  /** Synced SimpleFIN or manual credit card account ID (null if tracked standalone) */
  linkedAccountId: string | null;
  presetId?: string;
  nickname: string;
  issuer: string;
  last4?: string;
  ownerTag: AccountOwnership;
  annualFee: number;
  /** Cardmember anniversary / renewal date (MM-DD or YYYY-MM-DD) */
  anniversaryDate?: string;
  /** Optional linked shared points/miles pool ID */
  pointsPoolId?: string | null;
  /** Optional accent token name matching Nordic palette */
  colorToken?: string;
  /** false when cancelled/archived — keeps historical YTD ROI & redemptions without nagging */
  active: boolean;
  /** Optional retention offer or renewal notes */
  notes?: string;
  createdAt: number;
}

export interface CardBenefitPerk {
  id: string;
  cardId: string;
  kind: PerkKind;
  title: string;
  category: PerkCategory;
  /** Dollar value per reset period (for SUB trackers: estimated bonus value in dollars) */
  valueAmount: number;
  /** For `sub_tracker` or spend-threshold offers: required cumulative qualifying spend */
  targetSpendAmount?: number;
  /** false for non-dollar perks like Lounge Access, Companion Pass, Status */
  isMonetary: boolean;
  cadence: PerkCadence;
  /** Interval in years for `multi_year` cadence (default 4, e.g. Global Entry / TSA PreCheck) */
  multiYearInterval?: number;
  /** Optional inclusive start date YYYY-MM-DD for `one_time` / `sub_tracker` */
  startDate?: string;
  /** Optional expiration date YYYY-MM-DD for `one_time` / `sub_tracker` / `offer` */
  expiresAt?: string;
  /** How synced card transactions are scanned for suggestions */
  matchMode: PerkMatchMode;
  /** Lowercase merchant/description keywords used for local matching */
  matchKeywords: string[];
  /** Optional per-perk reminder lead-days override */
  reminderLeadDays?: number | null;
  /** Optional day-of-month target (1..31) for monthly perks due on a specific day (e.g. 1 for Bilt Rent Day) */
  dueDayOfMonth?: number;
  /** Optional monthly/period qualifying transaction count target (e.g. 5 for Bilt) */
  targetTransactionCount?: number;
  /** Disabled perks stay hidden from reminders & open-unused value totals */
  enabled: boolean;
  notes?: string;
}

export interface PerkUsageRecord {
  id: string;
  perkId: string;
  cardId: string;
  /** Period identifier (e.g. '2026-12', '2026-Q4', '2026-H2', '2026', 'anniv-2026-04-28', 'multi-4y', 'once') */
  periodKey: string;
  /** Dollars captured (or spend added for manual SUB adjustments; 1 if non-monetary toggled used) */
  amountUsed: number;
  /** Local YYYY-MM-DD date */
  date: string;
  source: 'manual' | 'tx_match';
  transactionId?: string | null;
  note?: string;
  createdAt: number;
}

export interface PerkSnoozeRecord {
  /** Period during which snooze applies — auto-clears when perk resets to a new period */
  periodKey: string;
  /** Local YYYY-MM-DD inclusive snooze date */
  snoozedUntil: string;
}

export interface RewardPointsPool {
  id: string;
  name: string;
  currency: RewardPointsCurrency;
  balancePoints: number;
  /** Valuation in cents per point (e.g. 2.0 for Amex MR, 1.0 for Cash Back) */
  centsPerPoint: number;
  /** Optional owner scope label ('Household' / owner tag) */
  ownerTag?: AccountOwnership;
  updatedAt: number;
}

export interface RewardRedemptionRecord {
  id: string;
  poolId: string;
  /** Snapshot of pool name so deleting a pool preserves readable redemption history */
  poolNameSnapshot?: string;
  /** Local YYYY-MM-DD */
  date: string;
  pointsSpent: number;
  cashValueReceived: number;
  /** true when logging this redemption deducted pointsSpent from the pool balance */
  deductedFromPool?: boolean;
  partner?: string;
  note?: string;
  createdAt: number;
}

export interface RewardsReminderPrefs {
  leadDaysMonthly: number;
  leadDaysQuarterly: number;
  leadDaysSemiannual: number;
  leadDaysAnnual: number;
  leadDaysOneTime: number;
  renewalLeadDays: number;
  /** Local YYYY-MM-DD when user dismissed the critical expiring alert strip */
  dismissedBannerDate?: string | null;
}

export interface CardRewardsState {
  version: 1;
  cards: TrackedRewardCard[];
  perks: CardBenefitPerk[];
  usages: PerkUsageRecord[];
  /** Keyed by perkId */
  snoozes: Record<string, PerkSnoozeRecord>;
  /** Dismissed suggested tx match keys (`${perkId}::${transactionId}`) */
  dismissedTxMatchIds: string[];
  pointsPools: RewardPointsPool[];
  redemptions: RewardRedemptionRecord[];
  reminderPrefs: RewardsReminderPrefs;
  updatedAt: number;
}

export interface PerkPeriodWindow {
  periodKey: string;
  startDate: string;
  endDate: string;
  daysRemaining: number;
  label: string;
}

export interface EvaluatedPerk {
  perk: CardBenefitPerk;
  card: TrackedRewardCard;
  window: PerkPeriodWindow;
  status: PerkStatus;
  urgency: PerkUrgency;
  amountUsed: number;
  amountRemaining: number;
  /** For `sub_tracker`: auto-detected qualifying spend; for count-based perks: qualifying transaction count */
  autoSpendAmount: number;
  /** For `sub_tracker`: required daily spend pace to finish before expiration */
  spendPacePerDayNeeded: number | null;
  progressPct: number;
  effectiveLeadDays: number;
  periodUsages: PerkUsageRecord[];
  isSnoozed: boolean;
  snoozedUntil?: string;
}

export interface PerkTxMatchSuggestion {
  key: string;
  perkId: string;
  cardId: string;
  periodKey: string;
  transactionId: string;
  txDate: string;
  txDescription: string;
  txAmount: number;
  suggestedAmount: number;
  matchedKeyword: string;
  confidence: 'high' | 'medium';
}

export interface CardRoiSummary {
  card: TrackedRewardCard;
  creditsAvailableYtd: number;
  creditsCapturedYtd: number;
  /** Separate YTD earned SUB bonus value so credit coverage % stays exact */
  subBonusValueYtd: number;
  creditsRemainingOpen: number;
  expiringSoonValue: number;
  effectiveAnnualFee: number;
  netCreditsVsFee: number;
  coveragePct: number;
  daysUntilRenewal: number | null;
  nextRenewalDate: string | null;
  enabledPerkCount: number;
  openPerkCount: number;
}

export interface RewardsPortfolioSummary {
  activeCardCount: number;
  archivedCardCount: number;
  totalAnnualFees: number;
  archivedAnnualFeesYtd: number;
  hasAnyAnnualFeeCard: boolean;
  totalCreditsAvailableYtd: number;
  totalCreditsCapturedYtd: number;
  totalSubBonusYtd: number;
  totalCreditsRemainingOpen: number;
  totalExpiringSoonValue: number;
  totalCriticalValue: number;
  totalRedeemedValueYtd: number;
  totalPointsEstValue: number;
  totalPointsBalance: number;
  effectiveAnnualFees: number;
  netValueYtd: number;
  /** All-time realized cents/pt across all redemptions */
  avgRealizedCpp: number | null;
  /** YTD realized cents/pt scoped to the current calendar year */
  avgRealizedCppYtd: number | null;
  nextRenewalCard: { card: TrackedRewardCard; daysUntil: number; date: string } | null;
  cardSummaries: CardRoiSummary[];
}

export interface RewardsBadgeCounts {
  criticalCount: number;
  expiringSoonCount: number;
  unusedCount: number;
  partialCount: number;
  renewalSoonCount: number;
  matchSuggestionCount: number;
  sidebarBadgeCount: number;
  hasCriticalStrip: boolean;
}
