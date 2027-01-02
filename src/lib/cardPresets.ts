import type { AccountOwnership } from './accountClassification';
import type {
  CardBenefitPerk,
  PerkCadence,
  PerkCategory,
  PerkKind,
  PerkMatchMode,
  RewardPointsCurrency,
  RewardPointsPool,
  TrackedRewardCard,
} from '../types/rewards';

export interface PresetPerkTemplate {
  title: string;
  kind?: PerkKind;
  category: PerkCategory;
  valueAmount: number;
  isMonetary?: boolean;
  cadence: PerkCadence;
  multiYearInterval?: number;
  dueDayOfMonth?: number;
  targetTransactionCount?: number;
  matchMode: PerkMatchMode;
  matchKeywords: string[];
  notes?: string;
}

export interface CreditCardPreset {
  id: string;
  name: string;
  issuer: string;
  annualFee: number;
  pointsCurrency: RewardPointsCurrency;
  defaultPoolName: string;
  defaultCpp: number;
  colorToken: string;
  matchPatterns: string[];
  perks: PresetPerkTemplate[];
}

export const PRESETS_LAST_UPDATED = 'January 2027';

export const POINTS_CURRENCY_META: Record<
  RewardPointsCurrency,
  { label: string; shortLabel: string; defaultCpp: number; defaultPoolName: string }
> = {
  amex_mr: { label: 'Amex Membership Rewards', shortLabel: 'Amex MR', defaultCpp: 2.0, defaultPoolName: 'Amex MR' },
  chase_ur: { label: 'Chase Ultimate Rewards', shortLabel: 'Chase UR', defaultCpp: 1.7, defaultPoolName: 'Chase UR' },
  capital_one: { label: 'Capital One Miles', shortLabel: 'Cap One', defaultCpp: 1.7, defaultPoolName: 'Capital One Miles' },
  citi_typ: { label: 'Citi ThankYou Points', shortLabel: 'Citi TYP', defaultCpp: 1.6, defaultPoolName: 'Citi ThankYou' },
  bilt: { label: 'Bilt Rewards', shortLabel: 'Bilt', defaultCpp: 2.0, defaultPoolName: 'Bilt Points' },
  cash_back: { label: 'Cash Back', shortLabel: 'Cash', defaultCpp: 1.0, defaultPoolName: 'Cash Back' },
  airline: { label: 'Airline Miles', shortLabel: 'Miles', defaultCpp: 1.3, defaultPoolName: 'Airline Miles' },
  hotel: { label: 'Hotel Points', shortLabel: 'Hotel', defaultCpp: 0.7, defaultPoolName: 'Hotel Points' },
  custom: { label: 'Custom Points', shortLabel: 'Pts', defaultCpp: 1.0, defaultPoolName: 'Custom Rewards' },
};

/**
 * Local curated US credit card preset library (updated January 2027, zero external API calls).
 * Every benefit amount, cadence, and keyword is fully user-editable after adding.
 */
export const CREDIT_CARD_PRESETS: readonly CreditCardPreset[] = [
  {
    id: 'amex_platinum',
    name: 'Amex Platinum',
    issuer: 'American Express',
    annualFee: 895,
    pointsCurrency: 'amex_mr',
    defaultPoolName: 'Amex MR',
    defaultCpp: 2.0,
    colorToken: 'blue',
    matchPatterns: ['amex platinum', 'american express platinum', 'platinum card', 'the platinum'],
    perks: [
      { title: 'Uber Cash', category: 'rideshare', valueAmount: 15, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: ['uber'], notes: '$15/mo ($35 in Dec; manual wallet credit)' },
      { title: 'Digital Entertainment Credit', category: 'entertainment', valueAmount: 25, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['peacock', 'disney', 'hulu', 'nyt', 'new york times', 'wsj', 'espn', 'paramount+', 'youtube tv', 'digital ent'], notes: 'Enroll required' },
      { title: 'Walmart+ Credit', category: 'retail', valueAmount: 12.95, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['walmart+', 'walmart plus', 'walmart'], notes: 'Plus applicable taxes' },
      { title: 'Resy Credit', category: 'dining', valueAmount: 100, cadence: 'quarterly', matchMode: 'credit', matchKeywords: ['resy'], notes: 'Enroll required; U.S. Resy restaurants' },
      { title: 'lululemon Credit', category: 'retail', valueAmount: 75, cadence: 'quarterly', matchMode: 'credit', matchKeywords: ['lululemon'], notes: 'Enroll required' },
      { title: 'Hotel Credit (FHR / THC)', category: 'travel', valueAmount: 300, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['amex travel', 'fhr', 'hotel credit', 'fine hotels'], notes: 'Prepaid Amex Travel FHR or THC (2+ nights)' },
      { title: 'Airline Incidental Fee Credit', category: 'travel', valueAmount: 200, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['airline', 'united', 'delta', 'american air', 'alaska', 'southwest', 'jetblue'], notes: 'Enroll selected airline annually' },
      { title: 'CLEAR Plus Credit', category: 'travel', valueAmount: 219, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['clear', 'clearme'] },
      { title: 'Uber One Membership Credit', category: 'rideshare', valueAmount: 120, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['uber one'] },
      { title: 'Oura Ring Credit', category: 'wellness', valueAmount: 200, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['oura'] },
      { title: 'Global Entry / TSA PreCheck', category: 'fee_credit', valueAmount: 120, cadence: 'multi_year', multiYearInterval: 4, matchMode: 'credit', matchKeywords: ['global entry', 'tsa pre', 'cbp', 'trusted traveler'] },
      { title: 'Equinox Credit', category: 'wellness', valueAmount: 300, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['equinox'], notes: 'Enroll required' },
      { title: 'Lounge Access (Centurion / Priority Pass)', kind: 'benefit', category: 'travel', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'amex_business_platinum',
    name: 'Amex Business Platinum',
    issuer: 'American Express',
    annualFee: 895,
    pointsCurrency: 'amex_mr',
    defaultPoolName: 'Amex MR',
    defaultCpp: 2.0,
    colorToken: 'indigo',
    matchPatterns: ['business platinum', 'biz plat', 'amex bus plat'],
    perks: [
      { title: 'Wireless Telephone Credit', category: 'fee_credit', valueAmount: 10, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['verizon', 'at&t', 't-mobile', 'wireless'] },
      { title: 'Hotel Credit (FHR / THC)', category: 'travel', valueAmount: 300, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['amex travel', 'fhr', 'hotel credit', 'fine hotels'] },
      { title: 'Hilton Business Credit', category: 'travel', valueAmount: 50, cadence: 'quarterly', matchMode: 'credit', matchKeywords: ['hilton'] },
      { title: 'Indeed Hiring Credit', category: 'other', valueAmount: 90, cadence: 'quarterly', matchMode: 'credit', matchKeywords: ['indeed'] },
      { title: 'Dell Technologies Credit', category: 'retail', valueAmount: 150, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['dell'], notes: 'Base $150/yr (+$1k after $5k Dell spend)' },
      { title: 'Adobe Credit', category: 'retail', valueAmount: 250, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['adobe'] },
      { title: 'Airline Incidental Fee Credit', category: 'travel', valueAmount: 200, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['airline', 'united', 'delta', 'american air', 'alaska', 'southwest'] },
      { title: 'CLEAR Plus Credit', category: 'travel', valueAmount: 219, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['clear', 'clearme'] },
    ],
  },
  {
    id: 'amex_gold',
    name: 'Amex Gold',
    issuer: 'American Express',
    annualFee: 325,
    pointsCurrency: 'amex_mr',
    defaultPoolName: 'Amex MR',
    defaultCpp: 2.0,
    colorToken: 'ochre',
    matchPatterns: ['amex gold', 'american express gold', 'gold card'],
    perks: [
      { title: 'Uber Cash', category: 'rideshare', valueAmount: 10, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: ['uber'] },
      { title: 'Dining Credit (Grubhub / Five Guys / BWW)', category: 'dining', valueAmount: 10, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['grubhub', 'cheesecake', 'goldbelly', 'wine.com', 'five guys', 'buffalo wild', 'wonder', 'dining credit'], notes: 'Enroll required' },
      { title: 'Dunkin’ Credit', category: 'dining', valueAmount: 7, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['dunkin'] },
      { title: 'Resy Credit', category: 'dining', valueAmount: 50, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['resy'] },
    ],
  },
  {
    id: 'amex_bcp',
    name: 'Amex Blue Cash Preferred',
    issuer: 'American Express',
    annualFee: 95,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'teal',
    matchPatterns: ['blue cash preferred', 'bcp'],
    perks: [
      { title: 'Disney Streaming Credit', category: 'entertainment', valueAmount: 10, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['disney', 'hulu', 'espn+'], notes: 'Enroll required; 6% groceries up to $6k/yr' },
    ],
  },
  {
    id: 'amex_bce',
    name: 'Amex Blue Cash Everyday',
    issuer: 'American Express',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'teal',
    matchPatterns: ['blue cash everyday', 'bce'],
    perks: [
      { title: 'Disney Streaming Credit', category: 'entertainment', valueAmount: 7, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['disney', 'hulu', 'espn+'] },
      { title: 'Home Chef Credit', category: 'dining', valueAmount: 15, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['home chef'] },
    ],
  },
  {
    id: 'amex_hilton_aspire',
    name: 'Hilton Honors Aspire',
    issuer: 'American Express',
    annualFee: 550,
    pointsCurrency: 'hotel',
    defaultPoolName: 'Hilton Points',
    defaultCpp: 0.6,
    colorToken: 'purple',
    matchPatterns: ['hilton aspire', 'aspire'],
    perks: [
      { title: 'Flight Credit', category: 'travel', valueAmount: 50, cadence: 'quarterly', matchMode: 'credit', matchKeywords: ['airline', 'delta', 'united', 'american air', 'alaska', 'southwest'] },
      { title: 'Hilton Resort Credit', category: 'travel', valueAmount: 200, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['hilton resort', 'waldorf', 'conrad', 'hilton'] },
      { title: 'CLEAR Plus Credit', category: 'travel', valueAmount: 219, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['clear', 'clearme'] },
      { title: 'Free Night Reward Certificate', kind: 'benefit', category: 'certificate', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'marriott_bonvoy_brilliant',
    name: 'Marriott Bonvoy Brilliant',
    issuer: 'American Express',
    annualFee: 650,
    pointsCurrency: 'hotel',
    defaultPoolName: 'Marriott Points',
    defaultCpp: 0.8,
    colorToken: 'indigo',
    matchPatterns: ['bonvoy brilliant', 'marriott brilliant'],
    perks: [
      { title: 'Dining Credit', category: 'dining', valueAmount: 25, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['dining credit'] },
      { title: '85k Free Night Award', kind: 'benefit', category: 'certificate', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'delta_skymiles_gold',
    name: 'Delta SkyMiles Gold',
    issuer: 'American Express',
    annualFee: 150,
    pointsCurrency: 'airline',
    defaultPoolName: 'Delta SkyMiles',
    defaultCpp: 1.2,
    colorToken: 'blue',
    matchPatterns: ['delta gold', 'skymiles gold'],
    perks: [
      { title: 'Delta Stays Credit', category: 'travel', valueAmount: 100, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['delta stays'] },
      { title: '$200 Flight Credit ($10k spend)', kind: 'benefit', category: 'travel', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'chase_sapphire_reserve',
    name: 'Chase Sapphire Reserve',
    issuer: 'Chase',
    annualFee: 795,
    pointsCurrency: 'chase_ur',
    defaultPoolName: 'Chase UR',
    defaultCpp: 1.7,
    colorToken: 'purple',
    matchPatterns: ['sapphire reserve', 'csr'],
    perks: [
      { title: 'Annual Travel Credit', category: 'travel', valueAmount: 300, cadence: 'annual_cardmember', matchMode: 'credit', matchKeywords: ['travel credit', 'chase travel'] },
      { title: 'The Edit Hotel Credit', category: 'travel', valueAmount: 250, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['the edit', 'edit credit'] },
      { title: 'Exclusive Tables Dining Credit', category: 'dining', valueAmount: 150, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['exclusive tables', 'opentable'] },
      { title: 'StubHub / viagogo Credit', category: 'entertainment', valueAmount: 150, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['stubhub', 'viagogo'] },
      { title: 'DoorDash Monthly Credits', category: 'dining', valueAmount: 35, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: ['doordash'] },
      { title: 'Lyft In-App Credit', category: 'rideshare', valueAmount: 10, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: ['lyft'] },
      { title: 'Peloton Membership Credit', category: 'wellness', valueAmount: 10, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['peloton'] },
      { title: 'Global Entry / TSA PreCheck', category: 'fee_credit', valueAmount: 120, cadence: 'multi_year', multiYearInterval: 4, matchMode: 'credit', matchKeywords: ['global entry', 'tsa pre', 'nexus'] },
      { title: 'Priority Pass / Sapphire Lounge', kind: 'benefit', category: 'travel', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'chase_sapphire_preferred',
    name: 'Chase Sapphire Preferred',
    issuer: 'Chase',
    annualFee: 95,
    pointsCurrency: 'chase_ur',
    defaultPoolName: 'Chase UR',
    defaultCpp: 1.7,
    colorToken: 'cyan',
    matchPatterns: ['sapphire preferred', 'csp'],
    perks: [
      { title: 'Chase Travel Hotel Credit', category: 'travel', valueAmount: 100, cadence: 'annual_cardmember', matchMode: 'credit', matchKeywords: ['chase travel', 'hotel credit'] },
      { title: 'DoorDash Non-Restaurant Credit', category: 'dining', valueAmount: 10, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: ['doordash'] },
      { title: 'Global Entry / TSA PreCheck', category: 'fee_credit', valueAmount: 120, cadence: 'multi_year', multiYearInterval: 4, matchMode: 'credit', matchKeywords: ['global entry', 'tsa pre'] },
    ],
  },
  {
    id: 'chase_freedom_flex',
    name: 'Chase Freedom Flex',
    issuer: 'Chase',
    annualFee: 0,
    pointsCurrency: 'chase_ur',
    defaultPoolName: 'Chase UR',
    defaultCpp: 1.7,
    colorToken: 'emerald',
    matchPatterns: ['freedom flex', 'chase freedom flex', 'cff'],
    perks: [
      { title: 'Quarterly 5% Bonus Category', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'quarterly', matchMode: 'manual_only', matchKeywords: [], notes: 'Activate quarterly bonus categories (up to $1,500 spend)' },
    ],
  },
  {
    id: 'chase_freedom_unlimited',
    name: 'Chase Freedom Unlimited',
    issuer: 'Chase',
    annualFee: 0,
    pointsCurrency: 'chase_ur',
    defaultPoolName: 'Chase UR',
    defaultCpp: 1.7,
    colorToken: 'emerald',
    matchPatterns: ['freedom unlimited', 'chase freedom unlimited', 'cfu'],
    perks: [
      { title: '1.5% Everyday Cash Back', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [], notes: 'Redeem or transfer to Sapphire UR pool anytime' },
    ],
  },
  {
    id: 'chase_ink_preferred',
    name: 'Chase Ink Business Preferred',
    issuer: 'Chase',
    annualFee: 95,
    pointsCurrency: 'chase_ur',
    defaultPoolName: 'Chase UR',
    defaultCpp: 1.7,
    colorToken: 'indigo',
    matchPatterns: ['ink preferred', 'ink business preferred', 'cip'],
    perks: [
      { title: 'Cell Phone Protection Benefit', kind: 'benefit', category: 'fee_credit', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [], notes: '3x on travel/shipping/internet/ads up to $150k/yr' },
    ],
  },
  {
    id: 'chase_ink_cash',
    name: 'Chase Ink Business Cash',
    issuer: 'Chase',
    annualFee: 0,
    pointsCurrency: 'chase_ur',
    defaultPoolName: 'Chase UR',
    defaultCpp: 1.7,
    colorToken: 'indigo',
    matchPatterns: ['ink cash', 'ink business cash', 'cic'],
    perks: [
      { title: '5% Office Supply / Internet ($25k cap)', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'chase_ink_unlimited',
    name: 'Chase Ink Business Unlimited',
    issuer: 'Chase',
    annualFee: 0,
    pointsCurrency: 'chase_ur',
    defaultPoolName: 'Chase UR',
    defaultCpp: 1.7,
    colorToken: 'indigo',
    matchPatterns: ['ink unlimited', 'ink business unlimited', 'ciu'],
    perks: [
      { title: '1.5% Unlimited Business Back', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'chase_hyatt',
    name: 'World of Hyatt',
    issuer: 'Chase',
    annualFee: 95,
    pointsCurrency: 'hotel',
    defaultPoolName: 'World of Hyatt',
    defaultCpp: 1.8,
    colorToken: 'teal',
    matchPatterns: ['world of hyatt', 'hyatt'],
    perks: [
      { title: 'Category 1–4 Free Night Award', kind: 'benefit', category: 'certificate', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [], notes: 'Issued after cardmember anniversary; +1 extra after $15k spend' },
    ],
  },
  {
    id: 'marriott_bonvoy_boundless',
    name: 'Marriott Bonvoy Boundless',
    issuer: 'Chase',
    annualFee: 95,
    pointsCurrency: 'hotel',
    defaultPoolName: 'Marriott Points',
    defaultCpp: 0.8,
    colorToken: 'teal',
    matchPatterns: ['bonvoy boundless', 'marriott boundless'],
    perks: [
      { title: '35k Free Night Award', kind: 'benefit', category: 'certificate', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'united_explorer',
    name: 'United Explorer',
    issuer: 'Chase',
    annualFee: 150,
    pointsCurrency: 'airline',
    defaultPoolName: 'United MileagePlus',
    defaultCpp: 1.3,
    colorToken: 'blue',
    matchPatterns: ['united explorer'],
    perks: [
      { title: 'United Club One-Time Passes (2)', kind: 'benefit', category: 'travel', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [] },
      { title: 'Global Entry / TSA PreCheck', category: 'fee_credit', valueAmount: 120, cadence: 'multi_year', multiYearInterval: 4, matchMode: 'credit', matchKeywords: ['global entry', 'tsa pre'] },
    ],
  },
  {
    id: 'chase_amazon_prime',
    name: 'Prime Visa',
    issuer: 'Chase',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Amazon Cash Back',
    defaultCpp: 1.0,
    colorToken: 'ochre',
    matchPatterns: ['prime visa', 'amazon prime'],
    perks: [
      { title: '5% Amazon / Whole Foods', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'capital_one_venture_x',
    name: 'Capital One Venture X',
    issuer: 'Capital One',
    annualFee: 395,
    pointsCurrency: 'capital_one',
    defaultPoolName: 'Capital One Miles',
    defaultCpp: 1.7,
    colorToken: 'blue',
    matchPatterns: ['venture x', 'venturex'],
    perks: [
      { title: 'Annual Travel Portal Credit', category: 'travel', valueAmount: 300, cadence: 'annual_cardmember', matchMode: 'credit', matchKeywords: ['capital one travel', 'c1 travel', 'travel credit'] },
      { title: 'Anniversary 10,000 Bonus Miles', kind: 'benefit', category: 'bonus', valueAmount: 170, isMonetary: true, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [], notes: 'Valued at ~$170 @ 1.7¢/mi; confirm miles posted' },
      { title: 'Global Entry / TSA PreCheck', category: 'fee_credit', valueAmount: 120, cadence: 'multi_year', multiYearInterval: 4, matchMode: 'credit', matchKeywords: ['global entry', 'tsa pre'] },
    ],
  },
  {
    id: 'capital_one_savor',
    name: 'Capital One Savor',
    issuer: 'Capital One',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'ochre',
    matchPatterns: ['savor', 'savorone'],
    perks: [
      { title: '3% Dining / Grocery Cash Back', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'citi_strata_elite',
    name: 'Citi Strata Elite',
    issuer: 'Citi',
    annualFee: 595,
    pointsCurrency: 'citi_typ',
    defaultPoolName: 'Citi ThankYou',
    defaultCpp: 1.6,
    colorToken: 'cyan',
    matchPatterns: ['strata elite'],
    perks: [
      { title: '$300 Annual Hotel Benefit', category: 'travel', valueAmount: 300, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['citi travel', 'hotel benefit'] },
      { title: '$200 Splurge Credit', category: 'retail', valueAmount: 200, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['splurge credit'] },
      { title: 'Global Entry / TSA PreCheck', category: 'fee_credit', valueAmount: 120, cadence: 'multi_year', multiYearInterval: 4, matchMode: 'credit', matchKeywords: ['global entry', 'tsa pre'] },
    ],
  },
  {
    id: 'citi_strata_premier',
    name: 'Citi Strata Premier',
    issuer: 'Citi',
    annualFee: 95,
    pointsCurrency: 'citi_typ',
    defaultPoolName: 'Citi ThankYou',
    defaultCpp: 1.6,
    colorToken: 'cyan',
    matchPatterns: ['strata premier', 'citi premier'],
    perks: [
      { title: '$100 Annual Hotel Savings', category: 'travel', valueAmount: 100, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [], notes: 'Single hotel stay of $500+ through Citi Travel' },
    ],
  },
  {
    id: 'citi_custom_cash',
    name: 'Citi Custom Cash',
    issuer: 'Citi',
    annualFee: 0,
    pointsCurrency: 'citi_typ',
    defaultPoolName: 'Citi ThankYou',
    defaultCpp: 1.6,
    colorToken: 'emerald',
    matchPatterns: ['custom cash'],
    perks: [
      { title: '5% Top Category ($500/mo cap)', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: [], notes: 'Earn 5% (up to $25/mo equiv TYP) on top eligible category ($500 spend)' },
    ],
  },
  {
    id: 'citi_double_cash',
    name: 'Citi Double Cash',
    issuer: 'Citi',
    annualFee: 0,
    pointsCurrency: 'citi_typ',
    defaultPoolName: 'Citi ThankYou',
    defaultCpp: 1.6,
    colorToken: 'emerald',
    matchPatterns: ['double cash'],
    perks: [
      { title: '2% Everyday Earnings', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'bilt_mastercard',
    name: 'Bilt Blue (Bilt 2.0)',
    issuer: 'Bilt / Column N.A.',
    annualFee: 0,
    pointsCurrency: 'bilt',
    defaultPoolName: 'Bilt Points',
    defaultCpp: 2.0,
    colorToken: 'neutral',
    matchPatterns: ['bilt blue', 'bilt mastercard', 'bilt rewards', 'bilt'],
    perks: [
      { title: 'Monthly 5-Transaction Requirement', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'monthly', targetTransactionCount: 5, matchMode: 'manual_only', matchKeywords: [], notes: 'Auto-counts posted purchases on linked card (5+ per month)' },
      { title: 'Rent Day Bonus (1st of Month)', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'monthly', dueDayOfMonth: 1, matchMode: 'manual_only', matchKeywords: [], notes: 'Double non-rent points on the 1st' },
    ],
  },
  {
    id: 'bilt_obsidian',
    name: 'Bilt Obsidian (Bilt 2.0)',
    issuer: 'Bilt / Column N.A.',
    annualFee: 95,
    pointsCurrency: 'bilt',
    defaultPoolName: 'Bilt Points',
    defaultCpp: 2.0,
    colorToken: 'neutral',
    matchPatterns: ['bilt obsidian'],
    perks: [
      { title: 'Bilt Travel Hotel Credit', category: 'travel', valueAmount: 50, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['bilt travel', 'hotel credit'] },
      { title: 'Rent Day Bonus (1st of Month)', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'monthly', dueDayOfMonth: 1, matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'bilt_palladium',
    name: 'Bilt Palladium (Bilt 2.0)',
    issuer: 'Bilt / Column N.A.',
    annualFee: 495,
    pointsCurrency: 'bilt',
    defaultPoolName: 'Bilt Points',
    defaultCpp: 2.0,
    colorToken: 'indigo',
    matchPatterns: ['bilt palladium'],
    perks: [
      { title: 'Bilt Travel Hotel Credit', category: 'travel', valueAmount: 200, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['bilt travel', 'hotel credit'] },
      { title: 'Rent Day Bonus (1st of Month)', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'monthly', dueDayOfMonth: 1, matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'discover_it',
    name: 'Discover it',
    issuer: 'Discover (Capital One)',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'ochre',
    matchPatterns: ['discover it', 'discover card'],
    perks: [
      { title: 'Activate Quarterly 5% Category', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'quarterly', matchMode: 'manual_only', matchKeywords: [], notes: 'Enroll rotating 5% calendar at start of quarter (up to $1,500 spend)' },
    ],
  },
  {
    id: 'bofa_customized_cash',
    name: 'BofA Customized Cash',
    issuer: 'Bank of America',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'coral',
    matchPatterns: ['customized cash', 'bofa customized'],
    perks: [
      { title: '3% Choice Category ($2,500/qtr cap)', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'quarterly', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'wells_fargo_autograph',
    name: 'Wells Fargo Autograph',
    issuer: 'Wells Fargo',
    annualFee: 0,
    pointsCurrency: 'custom',
    defaultPoolName: 'WF Rewards',
    defaultCpp: 1.0,
    colorToken: 'coral',
    matchPatterns: ['autograph'],
    perks: [
      { title: 'Cell Phone Protection', kind: 'benefit', category: 'fee_credit', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'wf_active_cash',
    name: 'Wells Fargo Active Cash',
    issuer: 'Wells Fargo',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'coral',
    matchPatterns: ['active cash'],
    perks: [
      { title: '2% Everyday Cash Rewards', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'apple_card',
    name: 'Apple Card',
    issuer: 'Goldman Sachs / Apple',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Daily Cash',
    defaultCpp: 1.0,
    colorToken: 'neutral',
    matchPatterns: ['apple card'],
    perks: [
      { title: 'Apple Daily Cash Review', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: [], notes: 'Verify 2% Apple Pay / 3% partner Daily Cash deposits' },
    ],
  },
  {
    id: 'custom',
    name: 'Custom Card',
    issuer: 'Custom Issuer',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'emerald',
    matchPatterns: [],
    perks: [],
  },
];

export function getCardPresetById(presetId?: string | null): CreditCardPreset | undefined {
  if (!presetId) return undefined;
  return CREDIT_CARD_PRESETS.find((p) => p.id === presetId);
}

/**
 * Scores synced account name + institution name against local card presets so
 * both casual 1-card users and super optimizers get instant 1-click onboarding.
 */
export function suggestCardPreset(
  accountName: string,
  orgName?: string | null
): { preset: CreditCardPreset; score: number } | null {
  const haystack = `${orgName || ''} ${accountName || ''}`.toLowerCase();
  if (!haystack.trim()) return null;

  let bestPreset: CreditCardPreset | null = null;
  let bestScore = 0;

  for (const preset of CREDIT_CARD_PRESETS) {
    if (preset.id === 'custom') continue;
    let score = 0;
    for (const pattern of preset.matchPatterns) {
      if (haystack.includes(pattern)) {
        score = Math.max(score, pattern.length * 2 + (haystack.includes(preset.issuer.toLowerCase()) ? 4 : 0));
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestPreset = preset;
    }
  }

  return bestPreset && bestScore > 0 ? { preset: bestPreset, score: bestScore } : null;
}

export function extractLast4Digits(accountName?: string | null): string | undefined {
  if (!accountName) return undefined;
  const m = accountName.match(/(?:x|•|\*|ending\s+in\s+|[-–\s])(\d{4})\b/i) || accountName.match(/\b(\d{4})$/);
  return m ? m[1] : undefined;
}

export interface CardBuildResult {
  card: TrackedRewardCard;
  perks: CardBenefitPerk[];
  newPool: RewardPointsPool | null;
}

function makeShortId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Builds a TrackedRewardCard + perks from a preset, intelligently reusing any
 * existing matching issuer points pool (so holding Sapphire + Freedom shares one UR pool,
 * while Apple Card's "Daily Cash" stays separate from general Cash Back).
 */
export function buildCardFromPreset(options: {
  preset: CreditCardPreset;
  linkedAccountId?: string | null;
  nickname?: string;
  ownerTag?: AccountOwnership;
  last4?: string;
  anniversaryDate?: string;
  annualFeeOverride?: number;
  existingPools?: RewardPointsPool[];
  reuseMatchingPool?: boolean;
  includePerkIndexes?: number[];
}): CardBuildResult {
  const {
    preset,
    linkedAccountId = null,
    nickname,
    ownerTag = 'primary',
    last4,
    anniversaryDate,
    annualFeeOverride,
    existingPools = [],
    reuseMatchingPool = true,
    includePerkIndexes,
  } = options;

  const now = Date.now();
  const cardId = makeShortId('cc');

  let poolId: string | null = null;
  let newPool: RewardPointsPool | null = null;
  const requirePoolNameMatch =
    preset.pointsCurrency === 'airline' ||
    preset.pointsCurrency === 'hotel' ||
    preset.pointsCurrency === 'cash_back' ||
    preset.pointsCurrency === 'custom';
  if (reuseMatchingPool) {
    const existing = existingPools.find(
      (p) =>
        p.currency === preset.pointsCurrency &&
        (!requirePoolNameMatch || p.name.toLowerCase() === preset.defaultPoolName.toLowerCase())
    );
    if (existing) {
      poolId = existing.id;
    }
  }
  if (!poolId && preset.id !== 'custom') {
    poolId = makeShortId('pool');
    newPool = {
      id: poolId,
      name: preset.defaultPoolName,
      currency: preset.pointsCurrency,
      balancePoints: 0,
      centsPerPoint: preset.defaultCpp,
      ownerTag,
      updatedAt: now,
    };
  }

  const card: TrackedRewardCard = {
    id: cardId,
    linkedAccountId,
    presetId: preset.id,
    nickname: (nickname || preset.name).trim().slice(0, 80),
    issuer: preset.issuer,
    last4: last4 ? last4.replace(/\D/g, '').slice(-4) : undefined,
    ownerTag,
    annualFee: annualFeeOverride !== undefined ? Math.max(0, annualFeeOverride) : preset.annualFee,
    anniversaryDate: anniversaryDate?.trim() || undefined,
    pointsPoolId: poolId,
    colorToken: preset.colorToken,
    active: true,
    createdAt: now,
  };

  const selectedTemplates = includePerkIndexes
    ? preset.perks.filter((_, idx) => includePerkIndexes.includes(idx))
    : preset.perks;

  const perks: CardBenefitPerk[] = selectedTemplates.map((tpl) => ({
    id: makeShortId('perk'),
    cardId,
    kind: tpl.kind ?? (tpl.isMonetary === false ? 'benefit' : 'credit'),
    title: tpl.title,
    category: tpl.category,
    valueAmount: tpl.valueAmount,
    isMonetary: tpl.isMonetary !== false,
    cadence: tpl.cadence,
    multiYearInterval: tpl.multiYearInterval,
    dueDayOfMonth: tpl.dueDayOfMonth,
    targetTransactionCount: tpl.targetTransactionCount,
    matchMode: tpl.matchMode,
    matchKeywords: [...tpl.matchKeywords],
    reminderLeadDays: null,
    enabled: true,
    notes: tpl.notes,
  }));

  return { card, perks, newPool };
}
