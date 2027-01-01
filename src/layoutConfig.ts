import { AccountClassificationMap, getAccountCategory, isAccountHidden } from './lib/accountClassification';
import { CARD_DESIGN_RULES } from './cardDesignRules';

export type CardId = string;

export interface CardDefinition {
  id: CardId;
  title: string;
  category: string;
  description: string;
}

export type CardSize = 'small' | 'medium' | 'large';
export type CardHeight = 1 | 2 | 3 | 4;
export type DisplayDensity = 'compact' | 'comfortable' | 'spacious';
export type LayoutDensity = DisplayDensity | 'dense' | 'standard';

export function normalizeDensity(density?: string): DisplayDensity {
  if (density === 'compact' || density === 'dense') return 'compact';
  if (density === 'spacious') return 'spacious';
  return 'comfortable';
}

/**
 * Canonical symmetric card padding per density (CARD_DESIGN_RULES.radius.symmetricCardPadding).
 * Equal horizontal and vertical insets keep Band 1 icon circles, <OwnerBadge> capsules,
 * <SegmentedPillControl> sliders, and square action buttons symmetrically nested inside
 * Option B G2 squircle card corners across all heights and viewports.
 */
export function getCardPadding(height: CardHeight, densityInput?: string): string {
  const density = normalizeDensity(densityInput);
  if (density === 'compact') {
    return height === 1 ? 'p-2.5' : 'p-2.5 sm:p-3';
  }
  if (density === 'spacious') {
    return 'p-4 sm:p-4.5';
  }
  // 'comfortable' (default): locked 14x14px symmetric padding
  return 'p-3.5';
}

/**
 * Shared top spacing between Band 1 (single-line card header) and Band 2 (hero amount)
 * so every KPI, stat, and account card aligns on the exact same horizontal baseline.
 */
export function getKpiAmountOffsetClass(densityInput?: string): string {
  const density = normalizeDensity(densityInput);
  if (density === 'compact') return 'mt-1.5 sm:mt-1.5';
  if (density === 'spacious') return 'mt-2.5 sm:mt-3';
  return 'mt-[7px] sm:mt-2';
}

export type KpiHeroTier = 'summary' | 'account';

/**
 * Shared canonical uniform hero amount typography scale (`26px`, `-0.022em`) across all card types
 * and all heights (H1–H4) on both mobile & desktop, regardless of footer metadata or card role.
 */
export function getKpiHeroSizeClass(
  _height?: CardHeight,
  _options?: { tier?: KpiHeroTier; standalone?: boolean }
): string {
  return CARD_DESIGN_RULES.typography.heroSizeClass;
}

export {
  CARD_DESIGN_RULES,
  getCardHeaderTitleClass,
  getCardIconBadgeClass,
  getCardRowBudget,
} from './cardDesignRules';

export interface TabCardsConfig {
  cardOrder: CardId[];
  hiddenCards: CardId[];
  cardSizes?: Record<CardId, CardSize>;
  cardHeights?: Record<CardId, CardHeight>;
  customTitles?: Record<CardId, string>;
  customIcons?: Record<CardId, string>;
  layoutDensity?: LayoutDensity;
}

export type LayoutConfig = Record<string, TabCardsConfig>;

// Default widths:
// 'small' = 4 cols (1/3 width)
// 'medium' = 6 cols (1/2 width)
// 'large' = 12 cols (Full width)
export const DEFAULT_CARD_SIZES: Record<CardId, CardSize> = {
  // Account History Deep Dive Inspector Cards (Per Tab)
  ov_account_balance_history: 'large',
  nw_account_balance_history: 'large',
  cash_account_balance_history: 'large',
  inv_account_balance_history: 'large',
  ret_account_balance_history: 'large',
  spend_account_balance_history: 'large',
  income_account_balance_history: 'large',
  rental_account_balance_history: 'large',
  zakat_account_balance_history: 'large',

  // Overview Tab Cards
  ov_stat_networth: 'small',
  ov_stat_cash: 'small',
  ov_stat_investments: 'small',
  ov_stat_retirement: 'small',
  ov_stat_inflow: 'small',
  ov_stat_spending: 'small',
  ov_inflow_outflow_sankey: 'large',
  ov_group_credit_cards: 'medium',
  ov_group_income: 'medium',
  ov_group_investments: 'medium',
  ov_group_retirement: 'medium',
  ov_group_cash: 'medium',
  ov_spending_category: 'medium',
  ov_recent_activity: 'medium',
  ov_financial_health_score: 'medium',
  ov_budget_pacing_meter: 'medium',
  ov_savings_rate_card: 'medium',
  ov_credit_score_monitor: 'medium',
  ov_card_perks_reminders: 'medium',
  ov_fire_milestone_tracker: 'medium',
  ov_metrics: 'large', // Legacy fallback

  // Net Worth Tab Cards
  nw_card_total_assets: 'medium',
  nw_card_total_liabilities: 'medium',
  nw_monthly_trend: 'medium',
  nw_projection_10yr: 'medium',
  nw_assets_liabilities_history: 'large',
  nw_debt_payoff_snowball: 'medium',
  nw_liquid_vs_illiquid_ratio: 'medium',
  nw_net_worth_velocity: 'medium',
  nw_assets_liabilities_summary: 'large', // Legacy fallback

  // Cash Tab Cards
  cash_stat_total_balance: 'small',
  cash_group_combined: 'medium',
  cash_card_chase_checking: 'medium',
  cash_card_ally_savings: 'medium',
  cash_monthly_trend: 'medium',
  cash_recent_transactions: 'large',
  cash_runway_emergency_fund: 'medium',
  cash_burn_breakdown_detail: 'large',
  cash_inflow_vs_burn_mini: 'medium',
  cash_hysa_yield_calculator: 'medium',
  cash_accounts_summary: 'large', // Legacy fallback

  // Investments Tab Cards
  inv_stat_total_balance: 'small',
  inv_group_combined: 'medium',
  inv_card_vanguard: 'medium',
  inv_card_fidelity: 'medium',
  inv_portfolio_trend: 'large',
  inv_asset_allocation_targets: 'medium',
  inv_dividend_calendar: 'medium',
  inv_capital_gains_tax_loss: 'medium',
  inv_taxable_quick_cards: 'large', // Legacy fallback

  // Retirement Tab Cards
  ret_stat_total_balance: 'small',
  ret_group_combined: 'medium',
  ret_stat_projected_fire: 'small',
  ret_stat_annual_contributions: 'small',
  ret_portfolio_trend: 'large',
  ret_projection_calculator: 'large',
  ret_withdrawal_4percent_rule: 'medium',
  ret_accounts_list: 'medium',

  // Spending Tab Cards
  spend_kpi_anomalous: 'medium',
  spend_kpi_top_category: 'medium',
  spend_inflow_outflow_sankey: 'large',
  spend_monthly_burn_rate: 'large',
  spend_category_pie: 'medium',
  spend_trend_overlays: 'medium',
  spend_obligations_tracker: 'medium',
  spend_credit_card_snapshot: 'medium',
  spend_rewards_perks: 'medium',
  spend_rewards_points_roi: 'medium',
  spend_recurring_expenses: 'medium',
  spend_home_residence_spending: 'medium',
  spend_recent_expenses: 'large',
  spend_subscriptions_optimizer: 'medium',
  spend_discretionary_allowance: 'medium',
  spend_merchant_leaderboard: 'medium',
  spend_category_budget_guard: 'large',
  spend_50_30_20_diagnostic: 'medium',
  spend_micro_transactions_radar: 'medium',
  spend_sinking_funds_planner: 'large',
  spend_weekend_velocity_meter: 'medium',
  spend_kpi_cards: 'large', // Legacy fallback

  // Income Tab Cards
  income_inflow_outflow_sankey: 'large',
  income_card_salary_primary: 'medium',
  income_card_salary_partner: 'medium',
  income_card_salary: 'large',
  income_card_dividends: 'medium',
  income_recent_inflows: 'medium',
  income_tax_withholding_tracker: 'medium',
  income_streams_diversification: 'medium',
  income_paycheck_splitter: 'medium',
  income_sources_summary: 'large', // Legacy fallback

  // Rental Property Tab Cards
  rental_stat_cashflow: 'small',
  rental_stat_equity: 'small',
  rental_stat_occupancy: 'small',
  rental_stat_gross_income: 'small',
  rental_stat_upgrades_tax: 'small',
  rental_property_overview: 'medium',
  rental_cashflow_pnl: 'medium',
  rental_cashflow_trend: 'medium',
  rental_equity_over_time: 'medium',
  rental_investment_metrics: 'medium',
  rental_tenant_leases: 'medium',
  rental_maintenance_capex: 'medium',
  rental_tax_depreciation: 'medium',
  rental_upgrades_receipts: 'large',
  rental_tagged_expenses: 'large',
  ov_stat_rental_cashflow: 'small',

  // Zakat Tab Cards & Overview Stat
  zakat_stat_obligation: 'small',
  zakat_stat_net_zakatable: 'small',
  zakat_stat_nisab: 'small',
  zakat_stat_pacing: 'small',
  zakat_calculator_card: 'large',
  zakat_distribution_planner: 'medium',
  zakat_gold_silver_card: 'medium',
  zakat_history_card: 'large',
  zakat_asset_breakdown_chart: 'medium',
  ov_stat_zakat: 'small',

  // Goals & Financial Planning Tab Cards
  goals_account_balance_history: 'large',
  goals_stat_monthly_surplus: 'small',
  goals_stat_next_milestone: 'small',
  goals_stat_long_term_target: 'small',
  goals_milestone_roadmap: 'large',
  goals_freedom_target: 'large',
  goals_cashflow_projection_chart: 'medium',
  goals_whatif_levers: 'medium',
  goals_goal_breakdown: 'medium',
  goals_income_events_timeline: 'medium',
  ov_stat_goals_next: 'small',
};

// Default heights:
// 1 = ~108px (matches the basic net worth stat card)
// 2 = ~232px (2x unit + 16px grid gap)
// 3 = ~356px (3x unit + 2x 16px grid gaps)
// 4 = ~480px (4x unit + 3x 16px grid gaps)
export const DEFAULT_CARD_HEIGHTS: Record<CardId, CardHeight> = {
  // Overview Tab Cards
  ov_stat_networth: 1,
  ov_stat_cash: 1,
  ov_stat_investments: 1,
  ov_stat_retirement: 1,
  ov_stat_inflow: 1,
  ov_stat_spending: 1,
  ov_inflow_outflow_sankey: 3,
  ov_group_credit_cards: 2,
  ov_group_income: 2,
  ov_group_investments: 2,
  ov_group_retirement: 2,
  ov_group_cash: 2,
  ov_spending_category: 3,
  ov_recent_activity: 3,
  ov_financial_health_score: 2,
  ov_budget_pacing_meter: 2,
  ov_savings_rate_card: 2,
  ov_credit_score_monitor: 2,
  ov_card_perks_reminders: 2,
  ov_fire_milestone_tracker: 2,
  ov_metrics: 1,

  // Net Worth Tab Cards
  nw_card_total_assets: 2,
  nw_card_total_liabilities: 2,
  nw_monthly_trend: 3,
  nw_projection_10yr: 3,
  nw_assets_liabilities_history: 3,
  nw_debt_payoff_snowball: 2,
  nw_liquid_vs_illiquid_ratio: 2,
  nw_net_worth_velocity: 2,
  nw_assets_liabilities_summary: 2,

  // Cash Tab Cards
  cash_stat_total_balance: 1,
  cash_group_combined: 2,
  cash_card_chase_checking: 1,
  cash_card_ally_savings: 1,
  cash_monthly_trend: 3,
  cash_recent_transactions: 3,
  cash_runway_emergency_fund: 2,
  cash_burn_breakdown_detail: 3,
  cash_inflow_vs_burn_mini: 2,
  cash_hysa_yield_calculator: 2,
  cash_accounts_summary: 1,

  // Investments Tab Cards
  inv_stat_total_balance: 1,
  inv_group_combined: 2,
  inv_card_vanguard: 1,
  inv_card_fidelity: 1,
  inv_portfolio_trend: 3,
  inv_asset_allocation_targets: 2,
  inv_dividend_calendar: 2,
  inv_capital_gains_tax_loss: 2,

  // Retirement Tab Cards
  ret_stat_total_balance: 1,
  ret_group_combined: 2,
  ret_stat_projected_fire: 1,
  ret_stat_annual_contributions: 1,
  ret_portfolio_trend: 3,
  ret_projection_calculator: 3,
  ret_withdrawal_4percent_rule: 2,
  ret_accounts_list: 2,

  // Spending Tab Cards
  spend_kpi_anomalous: 1,
  spend_kpi_top_category: 1,
  spend_inflow_outflow_sankey: 3,
  spend_monthly_burn_rate: 3,
  spend_category_pie: 3,
  spend_trend_overlays: 3,
  spend_obligations_tracker: 3,
  spend_credit_card_snapshot: 2,
  spend_rewards_perks: 3,
  spend_rewards_points_roi: 3,
  spend_recurring_expenses: 3,
  spend_home_residence_spending: 3,
  spend_recent_expenses: 3,
  spend_subscriptions_optimizer: 3,
  spend_discretionary_allowance: 2,
  spend_merchant_leaderboard: 2,
  spend_category_budget_guard: 3,
  spend_50_30_20_diagnostic: 2,
  spend_micro_transactions_radar: 2,
  spend_sinking_funds_planner: 3,
  spend_weekend_velocity_meter: 2,

  // Income Tab Cards
  income_inflow_outflow_sankey: 3,
  income_card_salary_primary: 2,
  income_card_salary_partner: 2,
  income_card_salary: 2,
  income_card_dividends: 1,
  income_recent_inflows: 2,
  income_tax_withholding_tracker: 2,
  income_streams_diversification: 2,
  income_paycheck_splitter: 2,

  // Rental Property Tab Cards
  rental_stat_cashflow: 1,
  rental_stat_equity: 1,
  rental_stat_occupancy: 1,
  rental_stat_gross_income: 1,
  rental_stat_upgrades_tax: 1,
  rental_property_overview: 2,
  rental_cashflow_pnl: 2,
  rental_cashflow_trend: 2,
  rental_equity_over_time: 2,
  rental_investment_metrics: 2,
  rental_tenant_leases: 2,
  rental_maintenance_capex: 2,
  rental_tax_depreciation: 2,
  rental_upgrades_receipts: 3,
  rental_tagged_expenses: 3,
  ov_stat_rental_cashflow: 1,

  // Zakat Tab Cards
  zakat_stat_obligation: 1,
  zakat_stat_net_zakatable: 1,
  zakat_stat_nisab: 1,
  zakat_stat_pacing: 1,
  zakat_calculator_card: 3,
  zakat_distribution_planner: 3,
  zakat_gold_silver_card: 3,
  zakat_history_card: 3,
  zakat_asset_breakdown_chart: 3,
  ov_stat_zakat: 1,
  goals_account_balance_history: 3,
  goals_stat_monthly_surplus: 1,
  goals_stat_next_milestone: 1,
  goals_stat_long_term_target: 1,
  goals_milestone_roadmap: 3,
  goals_freedom_target: 3,
  goals_cashflow_projection_chart: 3,
  goals_whatif_levers: 3,
  goals_goal_breakdown: 3,
  goals_income_events_timeline: 3,
  ov_stat_goals_next: 1,
  inv_taxable_quick_cards: 1,
  spend_kpi_cards: 1,
};

export function getCardSize(tabConfig: TabCardsConfig | undefined, cardId: CardId): CardSize {
  if (tabConfig?.cardSizes && tabConfig.cardSizes[cardId]) {
    return tabConfig.cardSizes[cardId];
  }
  return DEFAULT_CARD_SIZES[cardId] || 'medium';
}

export function getCardHeight(tabConfig: TabCardsConfig | undefined, cardId: CardId): CardHeight {
  if (tabConfig?.cardHeights && tabConfig.cardHeights[cardId]) {
    return tabConfig.cardHeights[cardId];
  }
  return DEFAULT_CARD_HEIGHTS[cardId] || 3;
}

export function getCardHeightPx(height: CardHeight, densityInput?: string): number {
  const density = normalizeDensity(densityInput);
  if (density === 'compact') {
    // 100px base row + 14px gap (sm:gap-3.5)
    switch (height) {
      case 1:
        return 100;
      case 2:
        return 214;
      case 3:
        return 328;
      case 4:
        return 442;
      default:
        return 328;
    }
  }
  if (density === 'spacious') {
    // 130px base row + 24px gap (sm:gap-6)
    switch (height) {
      case 1:
        return 130;
      case 2:
        return 284;
      case 3:
        return 438;
      case 4:
        return 592;
      default:
        return 438;
    }
  }
  // 'comfortable' (default): 108px base row + 16px gap (sm:gap-4)
  switch (height) {
    case 1:
      return 108;
    case 2:
      return 232;
    case 3:
      return 356;
    case 4:
      return 480;
    default:
      return 356;
  }
}

export function getCardColSpanClass(
  size: CardSize,
  options?: { mobileTwoUp?: boolean }
): string {
  switch (size) {
    case 'small':
      return !CARD_DESIGN_RULES.mobile.singleColumnStack && options?.mobileTwoUp
        ? 'col-span-6 md:col-span-6 lg:col-span-4'
        : 'col-span-12 md:col-span-6 lg:col-span-4'; // Option A full-width stack on mobile, 1/2 on tablet, 1/3 on desktop
    case 'medium':
      return 'col-span-12 lg:col-span-6'; // full width on mobile & narrow tablet (with sidebar), half width on desktop
    case 'large':
    default:
      return 'col-span-12'; // full width
  }
}

export const DEFAULT_LAYOUT: LayoutConfig = {
  overview: {
    cardOrder: [
      'ov_stat_networth',
      'ov_stat_cash',
      'ov_stat_investments',
      'ov_stat_retirement',
      'ov_stat_inflow',
      'ov_stat_spending',
      'ov_inflow_outflow_sankey',
      'ov_account_balance_history',
      'ov_spending_category',
      'ov_recent_activity',
      'ov_group_credit_cards',
      'ov_group_income',
      'ov_group_cash',
      'ov_group_investments',
      'ov_group_retirement',
      'ov_financial_health_score',
      'ov_budget_pacing_meter',
      'ov_savings_rate_card',
      'ov_credit_score_monitor',
      'ov_card_perks_reminders',
      'ov_fire_milestone_tracker',
      'ov_stat_rental_cashflow',
      'ov_stat_zakat',
    ],
    hiddenCards: [
      'ov_group_cash',
      'ov_group_investments',
      'ov_group_retirement',
      'ov_stat_zakat',
      'ov_financial_health_score',
      'ov_budget_pacing_meter',
      'ov_savings_rate_card',
      'ov_credit_score_monitor',
      'ov_card_perks_reminders',
      'ov_fire_milestone_tracker',
      'ov_stat_rental_cashflow',
    ],
    cardSizes: {
      ov_stat_networth: 'small',
      ov_stat_cash: 'small',
      ov_stat_investments: 'small',
      ov_stat_retirement: 'small',
      ov_stat_zakat: 'small',
      ov_stat_inflow: 'small',
      ov_stat_spending: 'small',
      ov_inflow_outflow_sankey: 'large',
      ov_group_credit_cards: 'medium',
      ov_group_income: 'medium',
      ov_group_investments: 'medium',
      ov_group_retirement: 'medium',
      ov_group_cash: 'medium',
      ov_spending_category: 'medium',
      ov_recent_activity: 'medium',
      ov_financial_health_score: 'medium',
      ov_budget_pacing_meter: 'medium',
      ov_savings_rate_card: 'medium',
      ov_credit_score_monitor: 'medium',
      ov_card_perks_reminders: 'medium',
      ov_fire_milestone_tracker: 'medium',
      ov_stat_rental_cashflow: 'small',
    },
    cardHeights: {
      ov_stat_networth: 1,
      ov_stat_cash: 1,
      ov_stat_investments: 1,
      ov_stat_retirement: 1,
      ov_stat_zakat: 1,
      ov_stat_inflow: 1,
      ov_stat_spending: 1,
      ov_inflow_outflow_sankey: 3,
      ov_group_credit_cards: 2,
      ov_group_income: 2,
      ov_group_investments: 2,
      ov_group_retirement: 2,
      ov_group_cash: 2,
      ov_spending_category: 3,
      ov_recent_activity: 3,
      ov_financial_health_score: 2,
      ov_budget_pacing_meter: 2,
      ov_savings_rate_card: 2,
      ov_credit_score_monitor: 2,
      ov_card_perks_reminders: 2,
      ov_fire_milestone_tracker: 2,
      ov_stat_rental_cashflow: 1,
    },
  },
  networth: {
    cardOrder: [
      'nw_card_total_assets',
      'nw_card_total_liabilities',
      'nw_monthly_trend',
      'nw_account_balance_history',
      'nw_projection_10yr',
      'nw_assets_liabilities_history',
      'nw_debt_payoff_snowball',
      'nw_liquid_vs_illiquid_ratio',
      'nw_net_worth_velocity',
    ],
    hiddenCards: [
      'nw_debt_payoff_snowball',
      'nw_liquid_vs_illiquid_ratio',
      'nw_net_worth_velocity',
    ],
    cardSizes: {
      nw_card_total_assets: 'medium',
      nw_card_total_liabilities: 'medium',
      nw_monthly_trend: 'medium',
      nw_account_balance_history: 'large',
      nw_projection_10yr: 'medium',
      nw_assets_liabilities_history: 'large',
      nw_debt_payoff_snowball: 'medium',
      nw_liquid_vs_illiquid_ratio: 'medium',
      nw_net_worth_velocity: 'medium',
    },
    cardHeights: {
      nw_card_total_assets: 2,
      nw_card_total_liabilities: 2,
      nw_monthly_trend: 3,
      nw_account_balance_history: 3,
      nw_projection_10yr: 3,
      nw_assets_liabilities_history: 3,
      nw_debt_payoff_snowball: 2,
      nw_liquid_vs_illiquid_ratio: 2,
      nw_net_worth_velocity: 2,
    },
  },
  cash: {
    cardOrder: [
      'cash_stat_total_balance',
      'cash_account_balance_history',
      'cash_card_chase_checking',
      'cash_card_ally_savings',
      'cash_monthly_trend',
      'cash_recent_transactions',
      'cash_runway_emergency_fund',
      'cash_inflow_vs_burn_mini',
      'cash_burn_breakdown_detail',
      'cash_hysa_yield_calculator',
    ],
    hiddenCards: [
      'cash_runway_emergency_fund',
      'cash_inflow_vs_burn_mini',
      'cash_hysa_yield_calculator',
    ],
    cardSizes: {
      cash_stat_total_balance: 'small',
      cash_account_balance_history: 'large',
      cash_card_chase_checking: 'medium',
      cash_card_ally_savings: 'medium',
      cash_monthly_trend: 'medium',
      cash_recent_transactions: 'large',
      cash_runway_emergency_fund: 'medium',
      cash_inflow_vs_burn_mini: 'medium',
      cash_burn_breakdown_detail: 'large',
      cash_hysa_yield_calculator: 'medium',
    },
    cardHeights: {
      cash_stat_total_balance: 1,
      cash_account_balance_history: 3,
      cash_card_chase_checking: 1,
      cash_card_ally_savings: 1,
      cash_monthly_trend: 3,
      cash_recent_transactions: 3,
      cash_runway_emergency_fund: 2,
      cash_inflow_vs_burn_mini: 2,
      cash_burn_breakdown_detail: 3,
      cash_hysa_yield_calculator: 2,
    },
  },
  investments: {
    cardOrder: [
      'inv_stat_total_balance',
      'inv_account_balance_history',
      'inv_card_vanguard',
      'inv_card_fidelity',
      'inv_portfolio_trend',
      'inv_asset_allocation_targets',
      'inv_dividend_calendar',
      'inv_capital_gains_tax_loss',
    ],
    hiddenCards: [
      'inv_asset_allocation_targets',
      'inv_dividend_calendar',
      'inv_capital_gains_tax_loss',
    ],
    cardSizes: {
      inv_stat_total_balance: 'small',
      inv_account_balance_history: 'large',
      inv_card_vanguard: 'medium',
      inv_card_fidelity: 'medium',
      inv_portfolio_trend: 'large',
      inv_asset_allocation_targets: 'medium',
      inv_dividend_calendar: 'medium',
      inv_capital_gains_tax_loss: 'medium',
    },
    cardHeights: {
      inv_stat_total_balance: 1,
      inv_account_balance_history: 3,
      inv_card_vanguard: 1,
      inv_card_fidelity: 1,
      inv_portfolio_trend: 3,
      inv_asset_allocation_targets: 2,
      inv_dividend_calendar: 2,
      inv_capital_gains_tax_loss: 2,
    },
  },
  retirement: {
    cardOrder: [
      'ret_stat_total_balance',
      'ret_stat_projected_fire',
      'ret_stat_annual_contributions',
      'ret_account_balance_history',
      'ret_portfolio_trend',
      'ret_projection_calculator',
      'ret_withdrawal_4percent_rule',
    ],
    hiddenCards: [
      'ret_withdrawal_4percent_rule',
    ],
    cardSizes: {
      ret_stat_total_balance: 'small',
      ret_stat_projected_fire: 'small',
      ret_stat_annual_contributions: 'small',
      ret_account_balance_history: 'large',
      ret_portfolio_trend: 'large',
      ret_projection_calculator: 'large',
      ret_withdrawal_4percent_rule: 'medium',
    },
    cardHeights: {
      ret_stat_total_balance: 1,
      ret_stat_projected_fire: 1,
      ret_stat_annual_contributions: 1,
      ret_account_balance_history: 3,
      ret_portfolio_trend: 3,
      ret_projection_calculator: 3,
      ret_withdrawal_4percent_rule: 2,
    },
  },
  spending: {
    cardOrder: [
      'spend_account_balance_history',
      'spend_kpi_anomalous',
      'spend_kpi_top_category',
      'spend_inflow_outflow_sankey',
      'spend_monthly_burn_rate',
      'spend_category_pie',
      'spend_trend_overlays',
      'spend_rewards_perks',
      'spend_rewards_points_roi',
      'spend_obligations_tracker',
      'spend_credit_card_snapshot',
      'spend_recurring_expenses',
      'spend_home_residence_spending',
      'spend_recent_expenses',
      'spend_subscriptions_optimizer',
      'spend_discretionary_allowance',
      'spend_merchant_leaderboard',
      'spend_category_budget_guard',
      'spend_50_30_20_diagnostic',
      'spend_micro_transactions_radar',
      'spend_sinking_funds_planner',
      'spend_weekend_velocity_meter',
    ],
    hiddenCards: [
      'spend_subscriptions_optimizer',
      'spend_discretionary_allowance',
      'spend_merchant_leaderboard',
      'spend_category_budget_guard',
      'spend_50_30_20_diagnostic',
      'spend_micro_transactions_radar',
      'spend_sinking_funds_planner',
      'spend_weekend_velocity_meter',
    ],
    cardSizes: {
      spend_account_balance_history: 'large',
      spend_kpi_anomalous: 'medium',
      spend_kpi_top_category: 'medium',
      spend_inflow_outflow_sankey: 'large',
      spend_monthly_burn_rate: 'large',
      spend_category_pie: 'medium',
      spend_trend_overlays: 'medium',
      spend_obligations_tracker: 'medium',
      spend_credit_card_snapshot: 'medium',
      spend_rewards_perks: 'medium',
      spend_rewards_points_roi: 'medium',
      spend_recurring_expenses: 'medium',
      spend_home_residence_spending: 'medium',
      spend_recent_expenses: 'large',
      spend_subscriptions_optimizer: 'medium',
      spend_discretionary_allowance: 'medium',
      spend_merchant_leaderboard: 'medium',
      spend_category_budget_guard: 'large',
      spend_50_30_20_diagnostic: 'medium',
      spend_micro_transactions_radar: 'medium',
      spend_sinking_funds_planner: 'large',
      spend_weekend_velocity_meter: 'medium',
    },
    cardHeights: {
      spend_account_balance_history: 3,
      spend_kpi_anomalous: 1,
      spend_kpi_top_category: 1,
      spend_inflow_outflow_sankey: 3,
      spend_monthly_burn_rate: 3,
      spend_category_pie: 3,
      spend_trend_overlays: 3,
      spend_obligations_tracker: 3,
      spend_credit_card_snapshot: 2,
      spend_rewards_perks: 3,
      spend_rewards_points_roi: 3,
      spend_recurring_expenses: 3,
      spend_home_residence_spending: 3,
      spend_recent_expenses: 3,
      spend_subscriptions_optimizer: 2,
      spend_discretionary_allowance: 2,
      spend_merchant_leaderboard: 2,
      spend_category_budget_guard: 3,
      spend_50_30_20_diagnostic: 3,
      spend_micro_transactions_radar: 3,
      spend_sinking_funds_planner: 3,
      spend_weekend_velocity_meter: 2,
    },
  },
  income: {
    cardOrder: [
      'income_inflow_outflow_sankey',
      'income_account_balance_history',
      'income_card_salary_primary',
      'income_card_salary_partner',
      'income_card_dividends',
      'income_recent_inflows',
      'income_tax_withholding_tracker',
      'income_streams_diversification',
      'income_paycheck_splitter',
    ],
    hiddenCards: [
      'income_card_salary',
      'income_tax_withholding_tracker',
      'income_streams_diversification',
      'income_paycheck_splitter',
    ],
    cardSizes: {
      income_inflow_outflow_sankey: 'large',
      income_account_balance_history: 'large',
      income_card_salary_primary: 'medium',
      income_card_salary_partner: 'medium',
      income_card_salary: 'large',
      income_card_dividends: 'medium',
      income_recent_inflows: 'medium',
      income_tax_withholding_tracker: 'medium',
      income_streams_diversification: 'medium',
      income_paycheck_splitter: 'medium',
    },
    cardHeights: {
      income_inflow_outflow_sankey: 3,
      income_account_balance_history: 3,
      income_card_salary_primary: 2,
      income_card_salary_partner: 2,
      income_card_salary: 2,
      income_card_dividends: 1,
      income_recent_inflows: 3,
      income_tax_withholding_tracker: 2,
      income_streams_diversification: 2,
      income_paycheck_splitter: 2,
    },
  },
  rentals: {
    cardOrder: [
      'rental_account_balance_history',
      'rental_stat_cashflow',
      'rental_stat_equity',
      'rental_stat_upgrades_tax',
      'rental_stat_occupancy',
      'rental_tagged_expenses',
      'rental_cashflow_trend',
      'rental_equity_over_time',
      'rental_upgrades_receipts',
      'rental_property_overview',
      'rental_cashflow_pnl',
      'rental_investment_metrics',
      'rental_tenant_leases',
      'rental_maintenance_capex',
      'rental_tax_depreciation',
      'rental_stat_gross_income',
    ],
    hiddenCards: [
      'rental_stat_gross_income',
      'rental_tax_depreciation',
    ],
    cardSizes: {
      rental_account_balance_history: 'large',
      rental_stat_cashflow: 'small',
      rental_stat_equity: 'small',
      rental_stat_upgrades_tax: 'small',
      rental_stat_occupancy: 'small',
      rental_stat_gross_income: 'small',
      rental_tagged_expenses: 'large',
      rental_cashflow_trend: 'medium',
      rental_equity_over_time: 'medium',
      rental_upgrades_receipts: 'large',
      rental_property_overview: 'medium',
      rental_cashflow_pnl: 'medium',
      rental_investment_metrics: 'medium',
      rental_tenant_leases: 'medium',
      rental_maintenance_capex: 'medium',
      rental_tax_depreciation: 'medium',
    },
    cardHeights: {
      rental_account_balance_history: 3,
      rental_stat_cashflow: 1,
      rental_stat_equity: 1,
      rental_stat_upgrades_tax: 1,
      rental_stat_occupancy: 1,
      rental_stat_gross_income: 1,
      rental_tagged_expenses: 3,
      rental_cashflow_trend: 3,
      rental_equity_over_time: 3,
      rental_upgrades_receipts: 3,
      rental_property_overview: 3,
      rental_cashflow_pnl: 3,
      rental_investment_metrics: 2,
      rental_tenant_leases: 3,
      rental_maintenance_capex: 3,
      rental_tax_depreciation: 2,
    },
  },
  zakat: {
    cardOrder: [
      'zakat_calculator_card',
      'zakat_distribution_planner',
      'zakat_gold_silver_card',
      'zakat_history_card',
      'zakat_stat_obligation',
      'zakat_stat_net_zakatable',
      'zakat_stat_nisab',
      'zakat_stat_pacing',
      'zakat_asset_breakdown_chart',
      'zakat_account_balance_history',
    ],
    hiddenCards: [
      'zakat_stat_obligation',
      'zakat_stat_net_zakatable',
      'zakat_stat_nisab',
      'zakat_stat_pacing',
      'zakat_asset_breakdown_chart',
      'zakat_account_balance_history',
    ],
    cardSizes: {
      zakat_account_balance_history: 'large',
      zakat_stat_obligation: 'small',
      zakat_stat_net_zakatable: 'small',
      zakat_stat_nisab: 'small',
      zakat_stat_pacing: 'small',
      zakat_calculator_card: 'large',
      zakat_distribution_planner: 'medium',
      zakat_gold_silver_card: 'medium',
      zakat_history_card: 'large',
      zakat_asset_breakdown_chart: 'medium',
    },
    cardHeights: {
      zakat_account_balance_history: 3,
      zakat_stat_obligation: 1,
      zakat_stat_net_zakatable: 1,
      zakat_stat_nisab: 1,
      zakat_stat_pacing: 1,
      zakat_calculator_card: 3,
      zakat_distribution_planner: 3,
      zakat_gold_silver_card: 3,
      zakat_history_card: 3,
      zakat_asset_breakdown_chart: 3,
    },
  },
  goals: {
    cardOrder: [
      'goals_stat_monthly_surplus',
      'goals_stat_next_milestone',
      'goals_stat_long_term_target',
      'goals_milestone_roadmap',
      'goals_freedom_target',
      'goals_cashflow_projection_chart',
      'goals_whatif_levers',
      'goals_goal_breakdown',
      'goals_income_events_timeline',
      'goals_account_balance_history',
    ],
    hiddenCards: ['goals_account_balance_history'],
    cardSizes: {
      goals_stat_monthly_surplus: 'small',
      goals_stat_next_milestone: 'small',
      goals_stat_long_term_target: 'small',
      goals_milestone_roadmap: 'large',
      goals_freedom_target: 'large',
      goals_cashflow_projection_chart: 'medium',
      goals_whatif_levers: 'medium',
      goals_goal_breakdown: 'medium',
      goals_income_events_timeline: 'medium',
      goals_account_balance_history: 'large',
    },
    cardHeights: {
      goals_stat_monthly_surplus: 1,
      goals_stat_next_milestone: 1,
      goals_stat_long_term_target: 1,
      goals_milestone_roadmap: 3,
      goals_freedom_target: 3,
      goals_cashflow_projection_chart: 3,
      goals_whatif_levers: 3,
      goals_goal_breakdown: 3,
      goals_income_events_timeline: 3,
      goals_account_balance_history: 3,
    },
  },
};

export const TAB_CARD_DEFINITIONS: Record<string, CardDefinition[]> = {
  overview: [
    {
      id: 'ov_account_balance_history',
      title: 'Account Balance & Performance Inspector',
      category: 'Account Deep Dive',
      description: 'Select any linked account via dropdown with YTD, 3M, 6M, 1Y timeframe buttons and clean graph plotting controls',
    },
    {
      id: 'ov_stat_networth',
      title: 'Net Worth Stat Card',
      category: 'Metrics',
      description: 'Quick top card showing current estimated net worth ($144,500.00)',
    },
    {
      id: 'ov_stat_cash',
      title: 'Cash Stat Card',
      category: 'Metrics',
      description: 'Quick top card showing liquid cash balance ($12,400.00)',
    },
    {
      id: 'ov_stat_investments',
      title: 'Investments Stat Card',
      category: 'Metrics',
      description: 'Quick top card showing taxable brokerage investments ($85,100.00)',
    },
    {
      id: 'ov_stat_retirement',
      title: 'Retirement Stat Card',
      category: 'Metrics',
      description: 'Quick top card showing retirement accounts balance ($45,000.00)',
    },
    {
      id: 'ov_stat_zakat',
      title: 'Annual Zakat Obligation Stat Card',
      category: 'Metrics',
      description: 'Quick top card estimating 2.5% annual Zakat on cash + investments - liabilities ($2,362.50)',
    },
    {
      id: 'ov_stat_inflow',
      title: 'Monthly Inflow Stat Card',
      category: 'Metrics',
      description: 'Quick top card showing positive inflows this month (+$6,200.00)',
    },
    {
      id: 'ov_stat_spending',
      title: 'Spending Stat Card',
      category: 'Metrics',
      description: 'Quick top card showing month-to-date expenses (-$3,750.00)',
    },
    {
      id: 'ov_inflow_outflow_sankey',
      title: 'Household Cashflow Sankey',
      category: 'Cashflow Diagram',
      description: 'Interactive Sankey diagram combining household member inflows into category outflows and net savings, with 1M and dynamic 3M–12M Avg/Total controls',
    },
    {
      id: 'ov_group_credit_cards',
      title: 'Combined Credit Cards & Limits',
      category: 'Grouped Accounts',
      description: 'Aggregates all connected credit card accounts, total revolving debt, credit limits, and overall utilization',
    },
    {
      id: 'ov_group_income',
      title: 'Combined Earned & Passive Income',
      category: 'Grouped Accounts',
      description: 'Aggregates verified payroll direct deposits, salary, dividends, and yields while strictly filtering out Zelle and transfers',
    },
    {
      id: 'ov_group_investments',
      title: 'Combined Taxable Brokerage Portfolios',
      category: 'Grouped Accounts',
      description: 'Aggregates all taxable investment accounts (Vanguard, Fidelity, Schwab, Robinhood, etc.) with portfolio shares',
    },
    {
      id: 'ov_group_retirement',
      title: 'Combined Retirement Nest Egg',
      category: 'Grouped Accounts',
      description: 'Aggregates all 401(k), 403(b), Roth IRAs, Traditional IRAs, and HSAs with annual contribution tracking',
    },
    {
      id: 'ov_group_cash',
      title: 'Combined Liquid Cash & Reserves',
      category: 'Grouped Accounts',
      description: 'Aggregates all checking and savings accounts with combined liquid reserves and checking vs savings split',
    },
    {
      id: 'ov_spending_category',
      title: 'Spending by Category Breakdown',
      category: 'Spending',
      description: 'Interactive category proportion list and donut pie visualization',
    },
    {
      id: 'ov_recent_activity',
      title: 'Recent Activity Feed',
      category: 'Transactions',
      description: 'Latest cleared and pending debits and deposits',
    },
    {
      id: 'ov_financial_health_score',
      title: 'Financial Health Score',
      category: 'Analytics',
      description: 'Comprehensive financial wellness score (88/100) based on savings, debt ratio, and emergency runway',
    },
    {
      id: 'ov_budget_pacing_meter',
      title: 'Monthly Budget Pacing Meter',
      category: 'Budgeting',
      description: 'Month progression vs spend rate gauge to keep spending on track before month end',
    },
    {
      id: 'ov_savings_rate_card',
      title: 'Savings & Investment Rate',
      category: 'Metrics',
      description: 'Tracks monthly savings rate percentage (39.5%) and capital invested',
    },
    {
      id: 'ov_credit_score_monitor',
      title: 'Credit Score & FICO 8 Monitor',
      category: 'Credit Health',
      description: 'Real-time FICO score (785 Excellent) with 6-month historical trend and key bureau factors',
    },
    {
      id: 'ov_card_perks_reminders',
      title: 'Card Perks & Reminders',
      category: 'Rewards',
      description: 'Compact alert summary of expiring or unused credit card perks with jump-to-review link',
    },
    {
      id: 'ov_fire_milestone_tracker',
      title: 'FIRE Freedom Milestone Meter',
      category: 'Independence',
      description: 'Financial independence countdown ($142.5k / $1.2M goal, 11.9% achieved) and target retirement projection',
    },
    {
      id: 'ov_stat_rental_cashflow',
      title: 'Rental Property Cashflow Stat Card',
      category: 'Real Estate',
      description: 'Quick top card showing net monthly rental cash flow (+$975.00/mo)',
    },
    {
      id: 'cash_runway_emergency_fund',
      title: 'Emergency Fund & Runway Gauge',
      category: 'Runway & Cash',
      description: 'Configurable emergency savings account runway gauge against monthly burn rate',
    },
  ],
  networth: [
    {
      id: 'nw_account_balance_history',
      title: 'Net Worth Account Balance Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for all net worth accounts with YTD, 3M, 6M, 1Y timeframe buttons and plot controls',
    },
    {
      id: 'nw_card_total_assets',
      title: 'Total Assets Breakdown',
      category: 'Balance Sheet',
      description: 'Detailed assets balance card ($147,500.00) with cash, investments & properties',
    },
    {
      id: 'nw_card_total_liabilities',
      title: 'Total Liabilities Breakdown',
      category: 'Balance Sheet',
      description: 'Detailed liabilities card (-$3,000.00) with credit cards',
    },
    {
      id: 'nw_projection_10yr',
      title: '10-Year Net Worth Projection',
      category: 'Forecast',
      description: 'Compound growth trajectory chart at 7% CAGR across 10 years',
    },
    {
      id: 'nw_monthly_trend',
      title: 'Monthly Net Worth',
      category: 'Historical',
      description: 'Monthly net worth trend chart across assets, liabilities, and rental equity with 3M, 6M, YTD, 1Y views and account filtering',
    },
    {
      id: 'nw_assets_liabilities_history',
      title: 'Assets & Liabilities History',
      category: 'Historical',
      description: 'Monthly historical progression chart for asset and debt categories',
    },
    {
      id: 'nw_debt_payoff_snowball',
      title: 'Debt Payoff & Snowball Tracker',
      category: 'Debt Strategy',
      description: 'Remaining liabilities payoff timeline, interest saved, and target debt-free date',
    },
    {
      id: 'nw_liquid_vs_illiquid_ratio',
      title: 'Liquidity Distribution Ratio',
      category: 'Balance Sheet',
      description: 'Visual breakdown between liquid cash, liquid investments, and locked retirement accounts',
    },
    {
      id: 'nw_net_worth_velocity',
      title: 'Net Worth Compounding Velocity',
      category: 'Velocity',
      description: 'Tracks MoM and YoY wealth accumulation speed, savings vs market return breakdown, and Rule of 72 doubling pace',
    },
  ],
  cash: [
    {
      id: 'cash_account_balance_history',
      title: 'Cash Account Balance & Performance Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for checking & savings accounts with YTD, 3M, 6M, 1Y timeframe buttons and plot controls',
    },
    {
      id: 'cash_stat_total_balance',
      title: 'Total Cash Balance Stat Card',
      category: 'Metrics',
      description: 'Top stat showing total liquid depository cash across all checking and savings accounts',
    },
    {
      id: 'ov_group_cash',
      title: 'Liquid Cash & Reserves Combined',
      category: 'Accounts',
      description: 'Consolidated summary of all checking, savings, and depository cash holdings with breakdown',
    },
    {
      id: 'cash_card_chase_checking',
      title: 'Primary Cash Account',
      category: 'Accounts',
      description: 'Primary checking and depository liquidity card',
    },
    {
      id: 'cash_card_ally_savings',
      title: 'Secondary Savings Account',
      category: 'Accounts',
      description: 'Savings, high-yield, or emergency liquidity card',
    },
    {
      id: 'cash_monthly_trend',
      title: 'Cash Trend & Checking/Savings Split',
      category: 'Trend',
      description: 'Multi-month cash growth bar chart with area distribution layer',
    },
    {
      id: 'cash_recent_transactions',
      title: 'Recent Cash Activity',
      category: 'Transactions',
      description: 'Chronological feed of deposit and withdrawal activities with search & filter',
    },
    {
      id: 'cash_runway_emergency_fund',
      title: 'Emergency Fund & Runway Gauge',
      category: 'Runway',
      description: 'Liquid cash reserve coverage in months (3.3 mo) against current average burn',
    },
    {
      id: 'cash_burn_breakdown_detail',
      title: 'Monthly Burn Rate & Expense Breakdown',
      category: 'Cash Flow',
      description: 'Granular breakdown of average monthly living expenses, recurring investments, and spending categories factoring into your burn rate',
    },
    {
      id: 'cash_inflow_vs_burn_mini',
      title: 'Net Cash Flow & Burn Velocity',
      category: 'Cash Flow',
      description: 'Direct comparison of monthly cash in vs cash out with net positive delta',
    },
    {
      id: 'cash_hysa_yield_calculator',
      title: 'Savings Yield & Interest Calculator',
      category: 'Passive Yield',
      description: 'Accrued interest, APY compounding, and yield comparison on connected savings balances',
    },
  ],
  investments: [
    {
      id: 'inv_account_balance_history',
      title: 'Investment Account Balance Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for taxable brokerage & investment accounts with YTD, 3M, 6M, 1Y timeframe buttons and plot controls',
    },
    {
      id: 'inv_stat_total_balance',
      title: 'Total Taxable Investments Stat Card',
      category: 'Metrics',
      description: 'Top stat showing total taxable brokerage holdings and equities across all non-retirement accounts',
    },
    {
      id: 'ov_group_investments',
      title: 'Taxable Brokerage Investments Combined',
      category: 'Holdings',
      description: 'Consolidated summary of all taxable brokerage portfolios with breakdown',
    },
    {
      id: 'inv_card_vanguard',
      title: 'Primary Brokerage Holding',
      category: 'Holdings',
      description: 'Primary taxable investment or brokerage account holding',
    },
    {
      id: 'inv_card_fidelity',
      title: 'Secondary Investment Account',
      category: 'Holdings',
      description: 'Secondary investment or taxable brokerage holding',
    },
    {
      id: 'inv_portfolio_trend',
      title: 'Taxable Investments Trend',
      category: 'Performance',
      description: 'Taxable investment accounts performance trend with breakout & total views',
    },
    {
      id: 'inv_asset_allocation_targets',
      title: 'Asset Allocation vs Target Model',
      category: 'Portfolio',
      description: 'Equities, Fixed Income, and Cash percentage allocation against ideal target profile',
    },
    {
      id: 'inv_dividend_calendar',
      title: 'Dividend Income Schedule',
      category: 'Passive Income',
      description: 'Projected quarterly distribution schedule and annualized dividend yield tracking',
    },
    {
      id: 'inv_capital_gains_tax_loss',
      title: 'Capital Gains & Tax-Loss Harvesting',
      category: 'Tax Efficiency',
      description: 'Unrealized gains ($18,420), long vs short-term holding lots, and identified tax-loss harvesting opportunities',
    },
  ],
  retirement: [
    {
      id: 'ret_account_balance_history',
      title: 'Retirement Account Balance Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for 401(k), Roth IRA, & retirement accounts with YTD, 3M, 6M, 1Y timeframe buttons and plot controls',
    },
    {
      id: 'ret_stat_total_balance',
      title: 'Total Retirement Balance Stat Card',
      category: 'Metrics',
      description: 'Top stat showing total accumulated tax-sheltered retirement balances across 401(k)s & IRAs',
    },
    {
      id: 'ret_stat_projected_fire',
      title: 'Target Retirement Forecast Card',
      category: 'Metrics',
      description: 'Shows projected retirement balance and coast FIRE progress based on contribution pacing',
    },
    {
      id: 'ret_stat_annual_contributions',
      title: 'Annual Savings & Match Pace',
      category: 'Metrics',
      description: 'Tracks annual employee contributions and employer matches against IRS limit caps',
    },
    {
      id: 'ret_portfolio_trend',
      title: 'Retirement Growth & Tax-Advantaged Breakdown',
      category: 'Charts',
      description: 'Consolidated historical growth curve and tax-advantaged account breakdown for 401(k)s & IRAs',
    },
    {
      id: 'ret_projection_calculator',
      title: 'Interactive Compound Projection Calculator',
      category: 'Calculators',
      description: 'Adjust monthly contributions, expected returns, and target retirement horizon',
    },
    {
      id: 'ret_withdrawal_4percent_rule',
      title: '4% Safe Withdrawal Rate Planner',
      category: 'Analysis',
      description: 'Calculates sustainable annual and monthly passive income in retirement',
    },
  ],
  spending: [
    {
      id: 'spend_account_balance_history',
      title: 'Spending Account Balance Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for checking & credit card accounts with YTD, 3M, 6M, 1Y timeframe buttons and plot controls',
    },
    {
      id: 'spend_kpi_anomalous',
      title: 'Anomalous Spend KPI',
      category: 'KPIs',
      description: 'Surge notification card (Restaurants +42% vs 3mo average)',
    },
    {
      id: 'spend_kpi_top_category',
      title: 'Top Spending Category KPI',
      category: 'KPIs',
      description: 'Top expenditure category card (Rent: $2,100.00 this month)',
    },
    {
      id: 'spend_inflow_outflow_sankey',
      title: 'Household Cashflow Sankey',
      category: 'Cashflow Diagram',
      description: 'Interactive Sankey diagram combining household member inflows into category outflows and net savings, with 1M and dynamic 3M–12M Avg/Total controls',
    },
    {
      id: 'spend_monthly_burn_rate',
      title: 'Monthly Burn Rate',
      category: 'Burn Rate',
      description: 'Dynamic 3M–12M trailing monthly burn rate with Fixed vs. Variable split and per-category spending breakdown',
    },
    {
      id: 'spend_category_pie',
      title: 'Monthly Spending by Category',
      category: 'Categories',
      description: 'Detailed category breakdown with hover-sync pie chart',
    },
    {
      id: 'spend_trend_overlays',
      title: 'Monthly Spending Trend & Overlays',
      category: 'Trends',
      description: 'Historical core spending bar chart (excludes Taxes, Zakat & Charity) with benchmark average and category spotlight',
    },
    {
      id: 'spend_obligations_tracker',
      title: 'Taxes, Zakat & Charity',
      category: 'Obligations',
      description: 'Dedicated tracker for non-discretionary obligations (Taxes, Zakat & Charity) separated from core spending trends',
    },
    {
      id: 'spend_credit_card_snapshot',
      title: 'Credit Cards Snapshot Carousel',
      category: 'Credit Cards',
      description: 'Centered ISO credit card carousel with flanking arrows and dropdown details',
    },
    {
      id: 'spend_rewards_perks',
      title: 'Card Perks & Reminders',
      category: 'Rewards',
      description: 'Track expiring and unused credit card credits, SUB spend targets, and transaction matches with 1-tap claim & snooze',
    },
    {
      id: 'spend_rewards_points_roi',
      title: 'Rewards Value & Fee ROI',
      category: 'Rewards',
      description: 'Annual fee coverage ROI per card, shared points/miles pools, custom valuations, and redemption ¢/pt log',
    },
    {
      id: 'spend_recurring_expenses',
      title: 'Recurring & Subscriptions',
      category: 'Fixed Costs',
      description: 'Subscriptions, pet insurance, car insurance, car payments, mobile & streaming services',
    },
    {
      id: 'spend_home_residence_spending',
      title: 'Home & Primary Residence Spending',
      category: 'Housing',
      description: 'Primary residence obligations: HOA fees, home insurance, rent/mortgage, lawn guy, pest control & utilities',
    },
    {
      id: 'spend_recent_expenses',
      title: 'Recent Expenses Feed',
      category: 'Transactions',
      description: 'Detailed list of recent outgoing expense transactions with show more/less',
    },
    {
      id: 'spend_subscriptions_optimizer',
      title: 'Subscriptions & Recurring Auditor',
      category: 'Optimization',
      description: 'Breakdown of active digital subscriptions with cost impact and unused service alerts',
    },
    {
      id: 'spend_discretionary_allowance',
      title: 'Discretionary Safe-to-Spend Gauge',
      category: 'Budgeting',
      description: 'Daily safe-to-spend allowance remaining after accounting for all bills and commitments',
    },
    {
      id: 'spend_merchant_leaderboard',
      title: 'Top Merchants Spend & Frequency',
      category: 'Merchants',
      description: 'Spend distribution ranked by top merchants (Amazon, Whole Foods, Uber, Apple) with average order volume',
    },
    {
      id: 'spend_category_budget_guard',
      title: 'Category Budget Caps & Pacing',
      category: 'Budgeting',
      description: 'Proactive category spending caps with day-of-month velocity tracking, pacing alarms, and daily remaining burn buffer',
    },
    {
      id: 'spend_50_30_20_diagnostic',
      title: '50 / 30 / 20 Budget Rule Diagnostic',
      category: 'Awareness',
      description: 'Monthly income split benchmark: Needs (50% max), Wants (30% max), and Savings & Investments (20% min)',
    },
    {
      id: 'spend_micro_transactions_radar',
      title: 'Micro-Transactions & Leakage Radar',
      category: 'Awareness',
      description: 'Tracks death-by-a-thousand-cuts purchases under $30 (artisan coffees, delivery fees, app add-ons) and annual leakage drain',
    },
    {
      id: 'spend_sinking_funds_planner',
      title: 'Sinking Funds & Irregular Expenses',
      category: 'Planning',
      description: 'Earmarked monthly envelopes for non-monthly irregular expenses (car maintenance, holiday gifts, vacations, tech replacements)',
    },
    {
      id: 'spend_weekend_velocity_meter',
      title: 'Weekend vs. Weekday Velocity Meter',
      category: 'Habits',
      description: 'Behavioral analysis comparing Monday–Thursday routine spending against Friday–Sunday lifestyle surge and weekend budget pacing',
    },
  ],
  income: [
    {
      id: 'income_inflow_outflow_sankey',
      title: 'Household Cashflow Sankey',
      category: 'Cashflow Diagram',
      description: 'Interactive Sankey diagram combining household inflows into category outflows and net savings, with 1M and dynamic 3M–12M Avg/Total controls',
    },
    {
      id: 'income_account_balance_history',
      title: 'Income Account Balance Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for income direct deposit accounts with YTD, 3M, 6M, 1Y timeframe buttons and plot controls',
    },
    {
      id: 'income_card_salary_primary',
      title: 'Primary Payroll Inflows',
      category: 'Inflow',
      description: 'Direct deposit payroll inflow card for the Primary household earner',
    },
    {
      id: 'income_card_salary_partner',
      title: 'Partner Payroll Inflows',
      category: 'Inflow',
      description: 'Direct deposit payroll inflow card for the Partner household earner',
    },
    {
      id: 'income_card_salary',
      title: 'Household Payroll Inflows',
      category: 'Inflow',
      description: 'Combined household payroll direct deposit inflow card',
    },
    {
      id: 'income_card_dividends',
      title: 'Dividends & Passive Income',
      category: 'Inflow',
      description: 'Investment dividends & high-yield yield card ($400.00/mo)',
    },
    {
      id: 'income_recent_inflows',
      title: 'Recent Inflows List',
      category: 'Transactions',
      description: 'Chronological feed of paycheck and dividend deposits',
    },
    {
      id: 'income_tax_withholding_tracker',
      title: 'Tax Deductions & Withholding Tracker',
      category: 'Taxes',
      description: 'Effective tax rate breakdown (22.7%), Federal/State withholding and net take-home pay',
    },
    {
      id: 'income_streams_diversification',
      title: 'Income Diversification Index',
      category: 'Diversification',
      description: 'Earned active salary vs passive capital yields and side income distribution',
    },
    {
      id: 'income_paycheck_splitter',
      title: '50/30/20 Paycheck Flow Allocator',
      category: 'Budget Flow',
      description: 'Automated 50/30/20 allocation gauge (Needs vs Wants vs Savings) with direct deposit split routing',
    },
  ],
  rentals: [
    {
      id: 'rental_account_balance_history',
      title: 'Rental Property Account Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for rental property accounts with YTD, 3M, 6M, 1Y timeframe buttons and plot controls',
    },
    {
      id: 'rental_stat_cashflow',
      title: 'Net Rental Cashflow Stat Card',
      category: 'KPIs',
      description: 'Quick top card showing monthly net cash flow (+$975.00/mo) after mortgage & expenses',
    },
    {
      id: 'rental_stat_equity',
      title: 'Real Estate Equity Stat Card',
      category: 'KPIs',
      description: 'Quick top card showing real estate equity ($148,600.00) and LTV ratio (65.8%)',
    },
    {
      id: 'rental_stat_occupancy',
      title: 'Occupancy Rate Stat Card',
      category: 'KPIs',
      description: 'Quick top card showing 100% active unit lease occupancy',
    },
    {
      id: 'rental_stat_gross_income',
      title: 'Gross Rental Income Stat Card',
      category: 'KPIs',
      description: 'Quick top card showing total monthly gross rent inflows ($3,050.00/mo)',
    },
    {
      id: 'rental_tagged_expenses',
      title: 'Rental Property Expenses (Synced)',
      category: 'Operating Statement',
      description: 'Live Schedule E ledger of bank and card transactions tagged as Rental Property Expenses, moved out of personal Spending with inline re-tagging',
    },
    {
      id: 'rental_property_overview',
      title: 'Property Profile & Valuation Snapshot',
      category: 'Asset Overview',
      description: 'Comprehensive property profile with market valuation, mortgage balance, LTV, and in-place property editor',
    },
    {
      id: 'rental_cashflow_pnl',
      title: 'Rental Cash Flow & P&L Statement',
      category: 'Operating Statement',
      description: 'Monthly and annual breakdown of gross rents vs mortgage P&I, property taxes, insurance, and maintenance',
    },
    {
      id: 'rental_investment_metrics',
      title: 'Key Investment Metrics & Cap Rate',
      category: 'Returns & Solvency',
      description: 'Institutional real estate metrics: Cap Rate (6.58%), Cash-on-Cash (13.76%), DSCR (1.69x), and GRM (11.9x)',
    },
    {
      id: 'rental_tenant_leases',
      title: 'Tenant & Lease Tracker',
      category: 'Tenant Management',
      description: 'Active tenant roster, lease end countdowns, rent payment status toggle, and security deposits held',
    },
    {
      id: 'rental_maintenance_capex',
      title: 'Maintenance Fund & CapEx Repairs Log',
      category: 'Property Management',
      description: 'Reserve escrow progress meter and repair log with IRS tax categorization (immediate vs depreciable)',
    },
    {
      id: 'rental_tax_depreciation',
      title: 'Schedule E Tax Shield & Depreciation',
      category: 'Tax Advantages',
      description: '27.5-year residential depreciation schedule and paper loss shielding rental cash flow from income tax',
    },
    {
      id: 'rental_upgrades_receipts',
      title: 'Rental Expenses',
      category: 'Tax & CapEx',
      description: 'Capital improvements and rental expense tracker with receipt attachments, adjusted cost basis, and Schedule E export packet for CPA',
    },
    {
      id: 'rental_cashflow_trend',
      title: 'Rental Cash Flow Trend Chart',
      category: 'Performance Graphs',
      description: '12-month trailing and forward cash flow run-rate visualization showing gross rent inflows vs operating outflows & net margins',
    },
    {
      id: 'rental_equity_over_time',
      title: 'Property Equity Over Time Chart',
      category: 'Performance Graphs',
      description: 'Interactive 5, 10, and 30-year equity accumulation chart combining conservative asset appreciation with principal loan paydown',
    },
    {
      id: 'rental_stat_upgrades_tax',
      title: 'Upgrades & Tax Basis Stat Card',
      category: 'KPIs',
      description: 'Quick top card showing total capital upgrades spent (+$17,200) and cost basis increase',
    },
  ],
  zakat: [
    {
      id: 'zakat_account_balance_history',
      title: 'Zakat Portfolio Account Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for zakatable accounts with YTD, 3M, 6M, 1Y timeframe buttons and plot controls',
    },
    {
      id: 'zakat_stat_obligation',
      title: 'Zakat Target Stat',
      category: 'KPIs',
      description: 'Total Zakat target rounded up to $50 plus selected extra float ($0/$50/$100/$200) and exact 2.5% owed',
    },
    {
      id: 'zakat_stat_net_zakatable',
      title: 'Net Zakatable Wealth Stat',
      category: 'KPIs',
      description: 'Total net zakatable wealth across Savings, after-tax Stocks & Retirement, and Gold & Silver',
    },
    {
      id: 'zakat_stat_nisab',
      title: 'Live Nisab Threshold',
      category: 'KPIs',
      description: 'Live Gold (85g/87.48g) and Silver (595g/612.36g) Nisab benchmark updated from live metal spot prices',
    },
    {
      id: 'zakat_stat_pacing',
      title: 'Zakat Distribution Progress',
      category: 'KPIs',
      description: 'Checked-off distributions vs. total target with remaining to send and remaining unallocated amounts',
    },
    {
      id: 'zakat_calculator_card',
      title: 'Interactive Zakat Calculator',
      category: 'Calculators',
      description: 'Full Zakat calculator with live synced accounts, capital gains & retirement tax deductions, payroll accrual, extra float pills, and multi-year snapshots',
    },
    {
      id: 'zakat_distribution_planner',
      title: 'Distributions & Verification Checklist',
      category: 'Planning',
      description: 'Checkable recipient distribution list with live Remaining Unallocated and Remaining to Send verification',
    },
    {
      id: 'zakat_gold_silver_card',
      title: 'Gold & Silver Live Tracker',
      category: 'Assets',
      description: 'Itemized Gold (karat purity) and Silver (fineness) tracker valued automatically with live USD/gram spot prices',
    },
    {
      id: 'zakat_history_card',
      title: 'Zakat History & Year-over-Year Giving',
      category: 'History',
      description: 'Multi-year Zakat ledger and bar chart comparing target vs. paid giving across lunar years, with quick snapshot switching and past-year logging',
    },
    {
      id: 'zakat_asset_breakdown_chart',
      title: 'Zakatable Composition Chart',
      category: 'Visualizations',
      description: 'Interactive donut chart of net zakatable buckets (Savings, Stocks, Retirement, Gold & Silver) and tax/debt offsets',
    },
  ],
  goals: [
    {
      id: 'goals_stat_monthly_surplus',
      title: 'Monthly Plan Surplus',
      category: 'KPIs',
      description: 'Live or modeled monthly free cashflow available for goals and investing, with savings rate',
    },
    {
      id: 'goals_stat_next_milestone',
      title: 'Next Milestone ETA',
      category: 'KPIs',
      description: 'Highest-priority active goal with exact projected or target date and on-track status',
    },
    {
      id: 'goals_stat_long_term_target',
      title: 'Long-Term Target Readiness',
      category: 'KPIs',
      description: 'Projected monthly passive income or portfolio corpus at your target age or year',
    },
    {
      id: 'goals_milestone_roadmap',
      title: 'Goals & Upcoming Expenses Roadmap',
      category: 'Milestones',
      description: 'Priority-ordered roadmap of all goals and big expenses with waterfall progress bars, projected ETAs, and shortfall diagnostics',
    },
    {
      id: 'goals_freedom_target',
      title: 'Long-Term Target & Passive Income Bridge',
      category: 'Long-Term Planning',
      description: 'Interactive trajectory for passive income (SWR) or target corpus by age or year, with real/nominal toggle, gap solver, and 59.5 bridge check',
    },
    {
      id: 'goals_cashflow_projection_chart',
      title: 'Wealth, Cashflow & Scenario Trajectory',
      category: 'Projections',
      description: 'Multi-horizon chart plotting Cash/Taxable/Retirement balances, Income vs Spending, or Conservative/Baseline/Stretch scenarios',
    },
    {
      id: 'goals_whatif_levers',
      title: 'What-If Scenario Lab',
      category: 'Scenarios',
      description: 'Live sliders for extra monthly savings, spend trim, investment returns, and inflation with instant ETA and target deltas',
    },
    {
      id: 'goals_goal_breakdown',
      title: 'Goal Cost & Funding Breakdown',
      category: 'Milestones',
      description: 'Polymorphic breakdown for any selected goal showing itemized upfront costs, reserve floor, funding bucket advisory, and post-goal cashflow impact',
    },
    {
      id: 'goals_income_events_timeline',
      title: 'Income Streams & Life Events',
      category: 'Cashflow Assumptions',
      description: 'Dynamic household income streams with independent annual growth schedules plus dated promotions, inflows, and recurring expense shifts',
    },
    {
      id: 'goals_account_balance_history',
      title: 'Goals Account Inspector',
      category: 'Account Deep Dive',
      description: 'Dropdown inspector for linked accounts with YTD, 3M, 6M, 1Y timeframe controls',
    },
  ],
};

// Automatic migration map for legacy grouped card IDs
const LEGACY_GROUP_MIGRATION: Record<string, string[]> = {
  ov_metrics: [
    'ov_stat_networth',
    'ov_stat_cash',
    'ov_stat_investments',
    'ov_stat_retirement',
    'ov_stat_inflow',
    'ov_stat_spending',
  ],
  spend_kpi_cards: ['spend_kpi_anomalous', 'spend_kpi_top_category'],
  nw_assets_liabilities_summary: ['nw_card_total_assets', 'nw_card_total_liabilities'],
  cash_accounts_summary: ['cash_card_chase_checking', 'cash_card_ally_savings'],
  inv_taxable_quick_cards: ['inv_card_vanguard', 'inv_card_fidelity'],
  income_sources_summary: ['income_card_salary_primary', 'income_card_salary_partner', 'income_card_dividends'],
  income_card_salary: ['income_card_salary_primary', 'income_card_salary_partner'],
};

function createLegacyCardIdRemapper() {
  const legacySalaryMap = new Map<string, string>();
  const targets = ['income_card_salary_primary', 'income_card_salary_partner'];
  return (id: string): string => {
    if (
      id.startsWith('income_card_salary_') &&
      id !== 'income_card_salary_primary' &&
      id !== 'income_card_salary_partner'
    ) {
      if (!legacySalaryMap.has(id)) {
        const nextTarget = targets[Math.min(legacySalaryMap.size, targets.length - 1)];
        legacySalaryMap.set(id, nextTarget);
      }
      return legacySalaryMap.get(id)!;
    }
    return id;
  };
}

export function parseLayoutConfigObject(parsed: any): LayoutConfig {
  if (!parsed || typeof parsed !== 'object') return DEFAULT_LAYOUT;
  const merged: LayoutConfig = { ...DEFAULT_LAYOUT };

  // Check all known tabs from DEFAULT_LAYOUT as well as any custom/saved tabs in parsed
  const allTabs = Array.from(new Set([...Object.keys(DEFAULT_LAYOUT), ...Object.keys(parsed)]));

  for (const tabKey of allTabs) {
    if (parsed[tabKey] && typeof parsed[tabKey] === 'object') {
      const remapCardId = createLegacyCardIdRemapper();
      const defaultCards = DEFAULT_LAYOUT[tabKey]?.cardOrder || [];
      const defaultHidden = DEFAULT_LAYOUT[tabKey]?.hiddenCards || [];
      const rawSavedOrder = Array.isArray(parsed[tabKey].cardOrder)
        ? parsed[tabKey].cardOrder
        : defaultCards;

      // Migrate any legacy grouped or personalized salary IDs into their canonical constituent cards
      const expandedSavedOrder: string[] = [];
      for (const rawId of rawSavedOrder) {
        if (typeof rawId !== 'string') continue;
        const id = remapCardId(rawId);
        if (LEGACY_GROUP_MIGRATION[id]) {
          expandedSavedOrder.push(...LEGACY_GROUP_MIGRATION[id]);
        } else {
          expandedSavedOrder.push(id);
        }
      }

      // Preserve all saved cards (including dynamic acc_ cards and custom cards)
      const validSavedOrder: string[] = [];
      for (const id of expandedSavedOrder) {
        if (typeof id === 'string' && id.trim() && !validSavedOrder.includes(id)) {
          validSavedOrder.push(id);
        }
      }
      // Ensure any default cards not in saved order are appended without disturbing saved order
      for (const cardId of defaultCards) {
        if (!validSavedOrder.includes(cardId)) {
          validSavedOrder.push(cardId);
        }
      }

      const rawSavedHidden = Array.isArray(parsed[tabKey].hiddenCards)
        ? parsed[tabKey].hiddenCards
        : defaultHidden;
      const expandedHidden: string[] = [];
      for (const rawId of rawSavedHidden) {
        if (typeof rawId !== 'string') continue;
        const id = remapCardId(rawId);
        if (id === 'income_card_salary') {
          expandedHidden.push(id);
        } else if (LEGACY_GROUP_MIGRATION[id]) {
          expandedHidden.push(...LEGACY_GROUP_MIGRATION[id]);
        } else {
          expandedHidden.push(id);
        }
      }
      const validHidden: string[] = [];
      for (const id of expandedHidden) {
        if (typeof id === 'string' && id.trim() && !validHidden.includes(id)) {
          validHidden.push(id);
        }
      }
      // Keep legacy combined income_card_salary hidden when individual Primary/Partner payroll cards are present
      if (
        tabKey === 'income' &&
        (validSavedOrder.includes('income_card_salary_primary') || validSavedOrder.includes('income_card_salary_partner')) &&
        !rawSavedOrder.includes('income_card_salary') &&
        !validHidden.includes('income_card_salary')
      ) {
        validHidden.push('income_card_salary');
      }

      // Merge sizes for all cards (including dynamic cards)
      const savedSizes =
        typeof parsed[tabKey].cardSizes === 'object' && parsed[tabKey].cardSizes !== null
          ? parsed[tabKey].cardSizes
          : {};
      const mergedSizes: Record<CardId, CardSize> = { ...(DEFAULT_LAYOUT[tabKey]?.cardSizes || {}) };
      for (const [rawCardId, sz] of Object.entries(savedSizes)) {
        const cardId = remapCardId(rawCardId);
        if (typeof sz === 'string' && ['small', 'medium', 'large'].includes(sz)) {
          mergedSizes[cardId] = sz as CardSize;
        }
      }

      // Merge heights for all cards (including dynamic cards)
      const savedHeights =
        typeof parsed[tabKey].cardHeights === 'object' && parsed[tabKey].cardHeights !== null
          ? parsed[tabKey].cardHeights
          : {};
      const mergedHeights: Record<CardId, CardHeight> = {
        ...(DEFAULT_LAYOUT[tabKey]?.cardHeights || {}),
      };
      for (const [rawCardId, ht] of Object.entries(savedHeights)) {
        const cardId = remapCardId(rawCardId);
        if ([1, 2, 3, 4].includes(Number(ht))) {
          mergedHeights[cardId] = Number(ht) as CardHeight;
        }
      }

      // Merge custom titles (strictly sanitize values to strings so corrupt storage cannot throw on .trim())
      const rawSavedTitles =
        typeof parsed[tabKey].customTitles === 'object' && parsed[tabKey].customTitles !== null && !Array.isArray(parsed[tabKey].customTitles)
          ? parsed[tabKey].customTitles
          : {};
      const savedTitles: Record<CardId, string> = {};
      for (const [cardId, titleVal] of Object.entries(rawSavedTitles)) {
        if (typeof titleVal === 'string') {
          savedTitles[cardId] = titleVal;
        }
      }

      // Merge custom icons (strictly sanitize values to strings)
      const rawSavedIcons =
        typeof parsed[tabKey].customIcons === 'object' && parsed[tabKey].customIcons !== null && !Array.isArray(parsed[tabKey].customIcons)
          ? parsed[tabKey].customIcons
          : {};
      const savedIcons: Record<CardId, string> = {};
      for (const [cardId, iconVal] of Object.entries(rawSavedIcons)) {
        if (typeof iconVal === 'string') {
          savedIcons[cardId] = iconVal;
        }
      }

      // Unify persisted layout density onto the default comfortable spacing
      const layoutDensity: DisplayDensity = 'comfortable';

      merged[tabKey] = {
        cardOrder: validSavedOrder,
        hiddenCards: validHidden,
        cardSizes: mergedSizes,
        cardHeights: mergedHeights,
        customTitles: savedTitles,
        customIcons: savedIcons,
        layoutDensity,
      };
    }
  }

  // One-time migration to streamlined Overview & Zakat layouts (without overwriting custom card choices)
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const migratedV2 = localStorage.getItem('finance_overview_curated_v2');
      if (migratedV2 !== 'true' && merged.overview) {
        const redundantGroups = ['ov_group_cash', 'ov_group_investments', 'ov_group_retirement'];
        const nextHidden = Array.from(new Set([...(merged.overview.hiddenCards || []), ...redundantGroups]));
        merged.overview = {
          ...merged.overview,
          hiddenCards: nextHidden,
        };
        localStorage.setItem('finance_overview_curated_v2', 'true');
      }

      const migratedZakatV1 = localStorage.getItem('finance_zakat_curated_v1');
      if (migratedZakatV1 !== 'true' && merged.zakat) {
        const secondaryZakatCards = [
          'zakat_stat_obligation',
          'zakat_stat_net_zakatable',
          'zakat_stat_nisab',
          'zakat_stat_pacing',
          'zakat_asset_breakdown_chart',
          'zakat_account_balance_history',
        ];
        if ((merged.zakat.hiddenCards || []).length === 0) {
          merged.zakat = {
            ...merged.zakat,
            cardOrder: [
              'zakat_calculator_card',
              'zakat_distribution_planner',
              'zakat_gold_silver_card',
              'zakat_history_card',
              ...merged.zakat.cardOrder.filter(
                (id) =>
                  ![
                    'zakat_calculator_card',
                    'zakat_distribution_planner',
                    'zakat_gold_silver_card',
                    'zakat_history_card',
                  ].includes(id)
              ),
            ],
            hiddenCards: secondaryZakatCards,
          };
        }
        localStorage.setItem('finance_zakat_curated_v1', 'true');
      }
    } catch {}
  }

  return merged;
}

export const STABLE_LAYOUT_STORAGE_KEY = 'finance_dashboard_tab_layouts_stable';
export const STORAGE_KEY = 'finance_dashboard_tab_layouts_v9';
export const LAYOUT_TIMESTAMP_KEY = 'finance_layout_last_updated_at';

/**
 * Returns true only when localStorage contains valid, parseable persisted layout JSON.
 * Used by the zero-CLS boot gate so a fresh browser waits ~15-25ms for /api/bootstrap
 * instead of painting DEFAULT_LAYOUT and shifting cards when server layout resolves.
 */
export function hasPersistedLayoutConfig(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  const candidateKeys = [STABLE_LAYOUT_STORAGE_KEY, STORAGE_KEY];
  for (const key of candidateKeys) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return true;
      }
    } catch {}
  }
  return false;
}

export function loadLayoutConfig(): LayoutConfig {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_LAYOUT;
  try {
    // 1. Try stable persistent key first
    const stableRaw = localStorage.getItem(STABLE_LAYOUT_STORAGE_KEY);
    if (stableRaw) {
      try {
        const parsed = JSON.parse(stableRaw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.layoutConfig) return parseLayoutConfigObject(parsed.layoutConfig);
          return parseLayoutConfigObject(parsed);
        }
      } catch {}
    }

    // 2. Fall back to any legacy versioned keys or general keys
    const legacyKeys = [
      STORAGE_KEY,
      'finance_dashboard_tab_layouts_v8',
      'finance_dashboard_tab_layouts_v7',
      'finance_dashboard_tab_layouts_v6',
      'finance_dashboard_tab_layouts_v5',
      'finance_dashboard_tab_layouts_v4',
      'finance_dashboard_tab_layouts_v3',
      'finance_dashboard_tab_layouts_v2',
      'finance_dashboard_tab_layouts_v1',
      'finance_dashboard_tab_layouts',
    ];

    for (const k of legacyKeys) {
      const raw = localStorage.getItem(k);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            const cfg = parseLayoutConfigObject(parsed.layoutConfig || parsed);
            // Immediately preserve to stable key
            try {
              localStorage.setItem(
                STABLE_LAYOUT_STORAGE_KEY,
                JSON.stringify({ updatedAt: Date.now(), layoutConfig: cfg })
              );
            } catch {}
            return cfg;
          }
        } catch {}
      }
    }

    // 3. Scan any other localStorage keys containing layout
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.includes('layout') && key.includes('finance')) {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              const cfg = parseLayoutConfigObject(parsed.layoutConfig || parsed);
              try {
                localStorage.setItem(
                  STABLE_LAYOUT_STORAGE_KEY,
                  JSON.stringify({ updatedAt: Date.now(), layoutConfig: cfg })
                );
              } catch {}
              return cfg;
            }
          } catch {}
        }
      }
    }

    return DEFAULT_LAYOUT;
  } catch (e) {
    console.error('Failed to parse layout config, falling back to default', e);
    return DEFAULT_LAYOUT;
  }
}

let pendingLayoutLocalTimer: ReturnType<typeof setTimeout> | null = null;
let pendingLayoutServerTimer: ReturnType<typeof setTimeout> | null = null;
let latestPendingLayout: { config: LayoutConfig; timestamp: number } | null = null;

function persistLayoutToLocalStorage(config: LayoutConfig, timestamp: number) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const configJson = JSON.stringify(config);
    localStorage.setItem(
      STABLE_LAYOUT_STORAGE_KEY,
      `{"updatedAt":${timestamp},"layoutConfig":${configJson}}`
    );
    localStorage.setItem(STORAGE_KEY, configJson);
    localStorage.setItem(LAYOUT_TIMESTAMP_KEY, String(timestamp));
  } catch (e) {
    console.error('Failed to save layout config to localStorage', e);
  }
}

function persistLayoutToServer(config: LayoutConfig, timestamp: number, keepalive = false) {
  if (typeof fetch === 'undefined') return;
  fetch('/api/layout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ layoutConfig: config, updatedAt: timestamp }),
    keepalive,
  }).catch((e) => {
    console.warn('Failed to save layout config to database API', e);
  });
}

export function flushPendingLayoutSave(keepalive = false) {
  if (pendingLayoutLocalTimer) {
    clearTimeout(pendingLayoutLocalTimer);
    pendingLayoutLocalTimer = null;
  }
  if (pendingLayoutServerTimer) {
    clearTimeout(pendingLayoutServerTimer);
    pendingLayoutServerTimer = null;
  }
  if (latestPendingLayout) {
    const { config, timestamp } = latestPendingLayout;
    latestPendingLayout = null;
    persistLayoutToLocalStorage(config, timestamp);
    persistLayoutToServer(config, timestamp, keepalive);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => flushPendingLayoutSave(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushPendingLayoutSave(true);
    }
  });
}

export function saveLayoutConfig(
  config: LayoutConfig,
  customTimestamp?: number,
  options?: { immediate?: boolean }
) {
  const timestamp = customTimestamp || Date.now();
  latestPendingLayout = { config, timestamp };

  if (options?.immediate) {
    flushPendingLayoutSave(false);
    return;
  }

  // Defer localStorage serialization slightly so click/resize paints immediately on the next frame
  if (pendingLayoutLocalTimer) clearTimeout(pendingLayoutLocalTimer);
  pendingLayoutLocalTimer = setTimeout(() => {
    pendingLayoutLocalTimer = null;
    if (latestPendingLayout) {
      persistLayoutToLocalStorage(latestPendingLayout.config, latestPendingLayout.timestamp);
    }
  }, 120);

  // Coalesce rapid resize/rename/reorder updates into a single /api/layout write
  if (pendingLayoutServerTimer) clearTimeout(pendingLayoutServerTimer);
  pendingLayoutServerTimer = setTimeout(() => {
    pendingLayoutServerTimer = null;
    if (latestPendingLayout) {
      const { config: latestCfg, timestamp: latestTs } = latestPendingLayout;
      latestPendingLayout = null;
      persistLayoutToLocalStorage(latestCfg, latestTs);
      persistLayoutToServer(latestCfg, latestTs, false);
    }
  }, 450);
}

/**
 * Automatically discovers and constructs dynamic cards for individual connected accounts
 * in their respective sections/tabs (Cash, Investments, Retirement, Spending, Net Worth).
 */
export function getDynamicAccountCardsForTab(
  tab: string,
  accounts: any[] = [],
  customClassifications: AccountClassificationMap = {}
): CardDefinition[] {
  if (!accounts || !Array.isArray(accounts) || accounts.length === 0) return [];

  const results: CardDefinition[] = [];

  for (const acc of accounts) {
    if (acc.isHidden || isAccountHidden(acc)) continue;

    const category = getAccountCategory(acc, customClassifications);
    const bal = Number(acc.balance) || 0;

    if (tab === 'cash' && category === 'cash') {
      results.push({
        id: `acc_cash_${acc.id}`,
        title: acc.name || 'Cash Account',
        category: 'Live Account',
        description: `${acc.orgName ? acc.orgName + ' ' : ''}Liquid cash holding ($${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
      });
    } else if (tab === 'investments' && category === 'investment_taxable') {
      results.push({
        id: `acc_inv_${acc.id}`,
        title: acc.name || 'Brokerage Portfolio',
        category: 'Live Account',
        description: `${acc.orgName ? acc.orgName + ' ' : ''}Taxable brokerage holding ($${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
      });
    } else if (tab === 'retirement' && category === 'investment_retirement') {
      results.push({
        id: `acc_ret_${acc.id}`,
        title: acc.name || 'Retirement Plan',
        category: 'Live Account',
        description: `${acc.orgName ? acc.orgName + ' ' : ''}Tax-sheltered retirement account ($${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
      });
    } else if (tab === 'spending' && category === 'credit_card') {
      results.push({
        id: `acc_credit_${acc.id}`,
        title: acc.name || 'Credit Card',
        category: 'Live Account',
        description: `${acc.orgName ? acc.orgName + ' ' : ''}Credit card account ($${Math.abs(bal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
      });
    } else if (tab === 'networth' && category === 'loan_debt') {
      results.push({
        id: `acc_debt_${acc.id}`,
        title: acc.name || 'Loan / Liability',
        category: 'Live Account',
        description: `${acc.orgName ? acc.orgName + ' ' : ''}Liability balance ($${Math.abs(bal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
      });
    }
  }

  return results;
}

/**
 * Combines base tab card definitions with any dynamic account cards discovered for that tab.
 */
export function getCardDefinitionsWithDynamicAccounts(
  tab: string,
  accounts: any[] = [],
  customClassifications: AccountClassificationMap = {}
): CardDefinition[] {
  const baseDefs = TAB_CARD_DEFINITIONS[tab] || [];
  const dynamicDefs = getDynamicAccountCardsForTab(tab, accounts, customClassifications);
  
  if (dynamicDefs.length > 0) {
    if (tab === 'cash') {
      const staticAccountCardIds = new Set(['cash_card_chase_checking', 'cash_card_ally_savings']);
      const filteredBaseDefs = baseDefs.filter((d) => !staticAccountCardIds.has(d.id));
      return [...dynamicDefs, ...filteredBaseDefs];
    }
    if (tab === 'investments') {
      const staticAccountCardIds = new Set(['inv_card_vanguard', 'inv_card_fidelity']);
      const filteredBaseDefs = baseDefs.filter((d) => !staticAccountCardIds.has(d.id));
      return [...dynamicDefs, ...filteredBaseDefs];
    }
  }

  // Merge without duplicates
  const existingIds = new Set(baseDefs.map((d) => d.id));
  const newCards = dynamicDefs.filter((d) => !existingIds.has(d.id));
  return [...baseDefs, ...newCards];
}

