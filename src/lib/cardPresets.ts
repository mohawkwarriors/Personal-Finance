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
 * Local curated US credit card preset library (zero external API calls).
 * Every benefit amount, cadence, and keyword is fully user-editable after adding.
 */
export const CREDIT_CARD_PRESETS: readonly CreditCardPreset[] = [
  {
    id: 'amex_platinum',
    name: 'Amex Platinum',
    issuer: 'American Express',
    annualFee: 695,
    pointsCurrency: 'amex_mr',
    defaultPoolName: 'Amex MR',
    defaultCpp: 2.0,
    colorToken: 'blue',
    matchPatterns: ['amex platinum', 'american express platinum', 'platinum card', 'the platinum'],
    perks: [
      { title: 'Uber Cash', category: 'rideshare', valueAmount: 15, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: ['uber'], notes: '$15/mo ($35 in Dec; manual wallet credit)' },
      { title: 'Digital Entertainment Credit', category: 'entertainment', valueAmount: 20, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['peacock', 'disney', 'hulu', 'nyt', 'new york times', 'wsj', 'espn', 'digital ent'] },
      { title: 'Walmart+ Credit', category: 'retail', valueAmount: 12.95, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['walmart+', 'walmart plus', 'walmart'] },
      { title: 'Saks Fifth Avenue Credit', category: 'retail', valueAmount: 50, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['saks', 'saks fifth'] },
      { title: 'Airline Incidental Fee Credit', category: 'travel', valueAmount: 200, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['airline', 'united', 'delta', 'american air', 'alaska', 'southwest', 'jetblue', 'travel bank'] },
      { title: 'Fine Hotels + Resorts / THC Credit', category: 'travel', valueAmount: 200, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['amex travel', 'fhr', 'hotel credit', 'fine hotels'] },
      { title: 'CLEAR Plus Credit', category: 'travel', valueAmount: 199, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['clear', 'clearme'] },
      { title: 'Global Entry / TSA PreCheck', category: 'fee_credit', valueAmount: 120, cadence: 'multi_year', multiYearInterval: 4, matchMode: 'credit', matchKeywords: ['global entry', 'tsa pre', 'cbp', 'trusted traveler'] },
      { title: 'Lounge Access (Centurion / Priority Pass)', kind: 'benefit', category: 'travel', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'amex_business_platinum',
    name: 'Amex Business Platinum',
    issuer: 'American Express',
    annualFee: 695,
    pointsCurrency: 'amex_mr',
    defaultPoolName: 'Amex MR',
    defaultCpp: 2.0,
    colorToken: 'indigo',
    matchPatterns: ['business platinum', 'biz plat', 'amex bus plat'],
    perks: [
      { title: 'Wireless Telephone Credit', category: 'fee_credit', valueAmount: 10, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['verizon', 'at&t', 't-mobile', 'wireless'] },
      { title: 'Dell Technologies Credit', category: 'retail', valueAmount: 200, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['dell'] },
      { title: 'Adobe Credit', category: 'retail', valueAmount: 150, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['adobe'] },
      { title: 'Indeed Hiring Credit', category: 'other', valueAmount: 90, cadence: 'quarterly', matchMode: 'credit', matchKeywords: ['indeed'] },
      { title: 'Airline Incidental Fee Credit', category: 'travel', valueAmount: 200, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['airline', 'united', 'delta', 'american air', 'alaska', 'southwest'] },
      { title: 'CLEAR Plus Credit', category: 'travel', valueAmount: 199, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['clear'] },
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
      { title: 'Dining Credit (Grubhub / Five Guys)', category: 'dining', valueAmount: 10, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['grubhub', 'cheesecake', 'goldbelly', 'wine.com', 'five guys', 'dining credit'] },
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
      { title: 'Disney Bundle Credit', category: 'entertainment', valueAmount: 7, cadence: 'monthly', matchMode: 'credit', matchKeywords: ['disney', 'hulu', 'espn+'] },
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
      { title: 'Flight Credit', category: 'travel', valueAmount: 50, cadence: 'quarterly', matchMode: 'credit', matchKeywords: ['airline', 'flight', 'delta', 'united', 'american air', 'alaska', 'southwest'] },
      { title: 'Hilton Resort Credit', category: 'travel', valueAmount: 200, cadence: 'semiannual', matchMode: 'credit', matchKeywords: ['hilton', 'resort', 'waldorf', 'conrad'] },
      { title: 'CLEAR Plus Credit', category: 'travel', valueAmount: 199, cadence: 'annual_calendar', matchMode: 'credit', matchKeywords: ['clear'] },
      { title: 'Free Night Reward Certificate', kind: 'benefit', category: 'certificate', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [] },
    ],
  },
  {
    id: 'chase_sapphire_reserve',
    name: 'Chase Sapphire Reserve',
    issuer: 'Chase',
    annualFee: 550,
    pointsCurrency: 'chase_ur',
    defaultPoolName: 'Chase UR',
    defaultCpp: 1.7,
    colorToken: 'purple',
    matchPatterns: ['sapphire reserve', 'csr'],
    perks: [
      { title: 'Annual Travel Credit', category: 'travel', valueAmount: 300, cadence: 'annual_cardmember', matchMode: 'credit', matchKeywords: ['travel credit', 'airline', 'hotel', 'uber', 'lyft', 'airbnb', 'parking', 'transit'] },
      { title: 'DoorDash Monthly Promo', category: 'dining', valueAmount: 5, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: ['doordash'] },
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
      { title: 'Chase Travel Hotel Credit', category: 'travel', valueAmount: 50, cadence: 'annual_cardmember', matchMode: 'credit', matchKeywords: ['chase travel', 'hotel credit', 'cl *chase'] },
      { title: 'DoorDash Non-Restaurant Credit', category: 'dining', valueAmount: 10, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: ['doordash'] },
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
    matchPatterns: ['freedom flex', 'cff'],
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
    matchPatterns: ['freedom unlimited', 'cfu', 'chase freedom'],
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
      { title: 'Cell Phone Protection Benefit', kind: 'benefit', category: 'fee_credit', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [], notes: 'Pay monthly wireless bill to keep coverage active' },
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
      { title: 'Category 1–4 Free Night Award', kind: 'benefit', category: 'certificate', valueAmount: 0, isMonetary: false, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [], notes: 'Issued after cardmember anniversary; expires 12 mo later' },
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
      { title: 'Anniversary 10,000 Bonus Miles', category: 'bonus', valueAmount: 170, cadence: 'annual_cardmember', matchMode: 'manual_only', matchKeywords: [], notes: 'Valued at ~$170 @ 1.7¢/mi; confirm miles posted' },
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
      { title: '$100 Annual Hotel Savings', category: 'travel', valueAmount: 100, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: ['citi travel'], notes: 'Single hotel stay of $500+ through Citi Travel' },
    ],
  },
  {
    id: 'citi_custom_cash',
    name: 'Citi Custom Cash',
    issuer: 'Citi',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'emerald',
    matchPatterns: ['custom cash'],
    perks: [
      { title: '5% Top Category ($500 cap)', kind: 'benefit', category: 'bonus', valueAmount: 25, isMonetary: true, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: [], notes: 'Max $25/mo cashback on top eligible category ($500 spend)' },
    ],
  },
  {
    id: 'bilt_mastercard',
    name: 'Bilt Mastercard',
    issuer: 'Bilt / Wells Fargo',
    annualFee: 0,
    pointsCurrency: 'bilt',
    defaultPoolName: 'Bilt Points',
    defaultCpp: 2.0,
    colorToken: 'neutral',
    matchPatterns: ['bilt'],
    perks: [
      { title: 'Monthly 5-Transaction Requirement', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: [], notes: 'Make 5+ posted purchases per statement cycle to earn rent points' },
      { title: 'Rent Day Bonus (1st of Month)', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'monthly', matchMode: 'manual_only', matchKeywords: [], notes: 'Double non-rent points on the 1st' },
    ],
  },
  {
    id: 'discover_it',
    name: 'Discover it',
    issuer: 'Discover',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'ochre',
    matchPatterns: ['discover it', 'discover card', 'discover'],
    perks: [
      { title: 'Quarterly 5% Bonus Category', kind: 'benefit', category: 'bonus', valueAmount: 0, isMonetary: false, cadence: 'quarterly', matchMode: 'manual_only', matchKeywords: [], notes: 'Activate rotating 5% calendar (up to $1,500 spend)' },
    ],
  },
  {
    id: 'wells_fargo_autograph',
    name: 'Wells Fargo Autograph',
    issuer: 'Wells Fargo',
    annualFee: 0,
    pointsCurrency: 'cash_back',
    defaultPoolName: 'Cash Back',
    defaultCpp: 1.0,
    colorToken: 'coral',
    matchPatterns: ['autograph'],
    perks: [
      { title: 'Cell Phone Protection', kind: 'benefit', category: 'fee_credit', valueAmount: 0, isMonetary: false, cadence: 'annual_calendar', matchMode: 'manual_only', matchKeywords: [] },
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
 * existing matching issuer points pool (so holding Sapphire + Freedom shares one UR pool).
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
  if (reuseMatchingPool) {
    const existing = existingPools.find(
      (p) => p.currency === preset.pointsCurrency && (preset.pointsCurrency !== 'airline' && preset.pointsCurrency !== 'hotel' ? true : p.name.toLowerCase() === preset.defaultPoolName.toLowerCase())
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
    matchMode: tpl.matchMode,
    matchKeywords: [...tpl.matchKeywords],
    reminderLeadDays: null,
    enabled: true,
    notes: tpl.notes,
  }));

  return { card, perks, newPool };
}
