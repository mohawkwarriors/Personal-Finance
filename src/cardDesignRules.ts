/**
 * Single Source of Truth for ALL Current and Future Dashboard Cards.
 *
 * LIVING RULES PROTOCOL:
 * Any visual, spacing, alignment, typography, dot/icon, height-budget, or width-tier
 * preference change MUST be made here (and/or in CardPrimitives.tsx / src/index.css)
 * first so that every existing card updates automatically and every future card inherits
 * the exact same contract. Both `scripts/check-card-rules.mjs` and `scripts/audit-cards.mjs`
 * enforce the rules defined here.
 */

import {
  type DynamicLookbackMonths,
  type DynamicLookbackPillId,
  type DynamicLookbackTimeframeId,
  type DynamicTimeframeId,
  type HistoryWindowProfile,
  monthsToTimeframeId,
} from './lib/historyWindowUtils';

export type CardHeightUnit = 1 | 2 | 3 | 4;
export type CardWidthTier = 'micro' | 'narrow' | 'standard' | 'wide';
export type NormalizedDensity = 'compact' | 'comfortable' | 'spacious';

export const CARD_DESIGN_RULES = {
  /**
   * Default card spacing and row cadence (halfway between compact and previous comfortable
   * spacing while keeping symmetric 14x14px card padding for Option B G2 squircle corners).
   */
  spacing: {
    defaultDensity: 'comfortable' as const,
    mobileGridGapPx: 11,
    desktopGridGapPx: 16,
    desktopBaseRowPx: 108,
    desktopEditBaseRowPx: 148,
    desktopHeightsPx: [108, 232, 356, 480] as const,
  },

  /**
   * Real rendered card width breakpoints (px) for `@container/card`:
   * - micro    (< 220px): Mobile 2-up H1 tiles (~168px on 375px iPhone)
   * - narrow   (220–339px): 1024px 1/3 (~226px), 1280px 1/3 (~312px), 768px 1/2 (~328px)
   * - standard (340–519px): 1440px 1/3 (~365px), 1024px/1280px 1/2 (~350–478px), mobile 1-up
   * - wide     (>= 520px): 1440px 1/2 (~558px), all `large` desktop/tablet cards
   */
  containerTiers: {
    narrowPx: 220,
    standardPx: 340,
    widePx: 520,
  },

  /**
   * Canonical Card & Nested Control Corner Radius System (Option B — G2 Apple Continuous Squircle + Full Capsules).
   * - Native progressive enhancement via `@supports (corner-shape: squircle)` in `src/index.css`:
   *   `28px` bento cards (`--pf-radius-card`), `24px` popover menus (`--pf-radius-menu`),
   *   `16px` menu rows (`--pf-radius-sm`), `14px` buttons (`--pf-radius-btn`), `11px` tags (`--pf-radius-tag`).
   * - Clean circular fallback (`16px` / `14px` / `10px` / `8px` / `6px`) for browsers without `corner-shape`.
   * - `9999` full-capsule (`rounded-full`) segmented tracks, sliding thumbs, toggle chips,
   *   borderless `<OwnerBadge>` tags, circular card header icon badges (`getCardIconBadgeClass`),
   *   and compact inline dropdown triggers ALWAYS remain `corner-shape: round`.
   * - Paired with symmetric `14x14px` (`p-3.5`) default card padding so Band 1 corner controls
   *   nest symmetrically inside G2 squircle corners.
   */
  radius: {
    style: 'g2-squircle-full-capsule' as const,
    cornerShape: 'squircle' as const,
    cardPx: 16,
    g2CardPx: 28,
    controlPx: 9999,
    thumbPx: 9999,
    badgePx: 9999,
    iconBadgePx: 9999,
    dropdownTriggerPx: 9999,
    popoverMenuPx: 14,
    g2PopoverMenuPx: 24,
    popoverItemPx: 10,
    g2PopoverItemPx: 16,
    buttonPx: 8,
    g2ButtonPx: 14,
    tagPx: 6,
    g2TagPx: 11,
    keepCapsulesRound: true,
    symmetricCardPadding: true,
    comfortableSymmetricPaddingPx: 14,
  },

  /**
   * Stat-strip / legend sub-section rules (applied globally across Breakdown & Summary cards).
   * - `showDots: false` matches the clean centered stat strip aesthetic (no category dots).
   * - `align: 'center'` centers labels, percentages, and values inside each grid cell.
   * - Even when `showDots` is toggled true in the future, labels always render inside a
   *   uniform `flex items-center justify-center min-h-[1.125rem]` container so sibling cells
   *   never suffer inline-flex vs. block baseline drift.
   */
  statStrip: {
    showDots: false,
    align: 'center' as 'center' | 'start',
    labelClass: 'text-[10px] leading-[1.3] font-medium text-[var(--pf-ink-muted)]',
    valueClass: 'text-sm md:text-[13px] font-semibold leading-tight tabular-nums',
  },

  /**
   * Canonical Uniform Hero Amount Font Scale:
   * - Single locked size (`26px`, `-0.022em`) across ALL flagship category/overview totals,
   *   individual account cards, group cards, detail KPI cards, and trend chart cards across all heights (H1–H4)
   *   and both mobile & desktop.
   * - `forbidFooterDrivenSizeJump: true` & `forbidHeightDrivenHeroSizeJump: true`: Cards MUST NEVER bump or shrink
   *   hero value font size based on card height (H1 vs H2+) or footer metadata presence.
   */
  typography: {
    mode: 'uniform-hero-scale' as const,
    heroSizeClass: 'text-[26px] tracking-[-0.022em]',
    summaryHeroSizeClass: 'text-[26px] tracking-[-0.022em]',
    accountHeroSizeClass: 'text-[26px] tracking-[-0.022em]',
    heroPx: 26,
    summaryMobilePx: 26,
    summaryDesktopPx: 26,
    accountMobilePx: 26,
    accountDesktopPx: 26,
    forbidFooterDrivenSizeJump: true,
    forbidHeightDrivenHeroSizeJump: true,
  },

  /**
   * Mobile-only (< 768px) Option A Readability & Uniformity Rules.
   * Desktop (>= 768px) layouts remain completely untouched.
   * - `singleColumnStack: true`: Every card (`small`, `medium`, `large`) spans full width
   *   (`col-span-12`) below `md:` so mobile never squeezes cards into ~170px 2-up tiles.
   * - `compactLargeCurrency: false`: Preserves full decimal precision (e.g. `.70`) on
   *   single-column mobile cards so balances match desktop formatting uniformly.
   * - `heroSizeClass` / `standaloneHeroSizeClass`: Match `CARD_DESIGN_RULES.typography` (`26px` locked).
   */
  mobile: {
    singleColumnStack: true,
    compactLargeCurrency: false,
    heroSizeClass: 'text-[26px] tracking-[-0.022em]',
    standaloneHeroSizeClass: 'text-[26px] tracking-[-0.022em]',
    sankeyOrientation: 'left-to-right' as const,
    forbidStretchedSankeyAspectRatio: true,
    h1MinHeightPx: {
      compact: 96,
      comfortable: 102,
      spacious: 124,
    },
  },

  /**
   * Canonical Band 1 (Card Header) typography & icon badge sizing.
   * Unified across H1–H4 so every card title renders with identical size (`14.5px` mobile / `13.5px` desktop),
   * medium weight, and secondary ink contrast while monetary figures lead visually.
   */
  header: {
    requireSemanticH2Title: true,
    requireIconBadge: true,
    titleClassH1: 'text-[14.5px] md:text-[13.5px] font-medium text-[var(--pf-ink-sec)] leading-tight truncate',
    titleClassDefault: 'text-[14.5px] md:text-[13.5px] font-medium text-[var(--pf-ink-sec)] leading-tight truncate',
    iconBadgeH1: 'w-6 h-6 rounded-full',
    iconBadgeDefault: 'w-6 h-6 rounded-full',
    iconBadgeSurfaceClass: 'bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] text-[var(--pf-ink-muted)] flex items-center justify-center shrink-0',
  },

  /**
   * Canonical Band 4 (Card Footer) typography & hairline divider.
   */
  footer: {
    containerClass:
      'pt-1 border-t border-[var(--pf-border)] flex items-center justify-between gap-2 text-[10px] sm:text-[11px] leading-tight text-[var(--pf-ink-muted)] shrink-0 min-w-0',
  },

  /**
   * Multi-category breakdown visualization rules (Total Assets, Total Liabilities,
   * Liquidity Distribution, 50/30/20 Budget, Income Diversification, Paycheck Flow,
   * Monthly Burn Rate, and Overview WealthStatTelemetryCard cards: Net Worth, Cash Balance,
   * Investments, Retirement).
   * - `pieChartMinHeight: 3` (height > 2 -> H3 & H4) + `pieChartMinCategories: 2` (> 1 category):
   *   automatically promotes general multi-category breakdown cards to an interactive Spending-style
   *   donut pie chart with hairline legend and center hover readout.
   * - `promoteWealthTelemetryToPieAtMinHeight: true` + `wealthTelemetryPieMinHeight: 2`:
   *   `WealthStatTelemetryCard` promotes H2–H4 cards with >= 2 positive accounts/buckets to
   *   `<CardCategoryBreakdown>` donut pie mode (compact horizontal side-by-side at H2; adaptive
   *   vertical/side-by-side at H3/H4) while keeping H1 as a clean KPI tile and falling back to
   *   sparkline + bar only when <= 1 active entry exists.
   * - `assetsLiabilitiesPieMinHeight: 2` + `assetsLiabilitiesAllowSingleSlicePie: true` +
   *   `drillDownSingleCategoryToAccounts: true`: `Total Assets` and `Total Liabilities` promote
   *   at H2–H4 to `<CardCategoryBreakdown>` donut pie mode; when all balances fall under a single
   *   coarse category (e.g., 3 credit card debts), drill down into individual accounts (top 4 +
   *   Other), or render a seamless 360-degree ring when only 1 balance exists.
   * - `burnRatePieMinHeight: 2` + `burnRateDefaultViewMode: 'breakdown'`:
   *   `MonthlyBurnRateCard` promotes H2–H4 Breakdown mode to `<CardCategoryBreakdown>` donut with
   *   an instant persisted toggle to Option D Minimalist Nordic Hairline Trend mode.
   * - `roundLegendValues: true` + `tightLegendSubgrid: true` + `legendColumnGapClass`: Breakdown donut
   *   cards round legend amounts cleanly (whole dollars on desktop/H3+, clean compact without trailing `.0`
   *   in donut centers & narrow H2), align category/account names and values via a 2-column CSS subgrid
   *   with balanced column breathing room (`24px` standard `360–519px` / `32px` `@card-wide` `>=520px`
   *   between the category/account label column and the value+`%` cluster, clearly wider than the
   *   value-to-`%` spacing while staying tightly anchored beside the donut), and allocate larger donut
   *   proportions across H2–H4 (`heroSlot` beside donut at wide H2).
   * - `alignLabelsToBarSegments: true`: at H2 on general breakdown cards (or when <= 1 category
   *   is active), aligns each category title + value directly to the horizontal center of its
   *   respective bar segment using proportional column tracks (with minimum readable pixel floor).
   */
  categoryBreakdown: {
    pieChartMinHeight: 3 as CardHeightUnit,
    pieChartMinCategories: 2,
    promoteWealthTelemetryToPieAtMinHeight: true,
    wealthTelemetryPieMinHeight: 2 as CardHeightUnit,
    assetsLiabilitiesPieMinHeight: 2 as CardHeightUnit,
    burnRatePieMinHeight: 2 as CardHeightUnit,
    burnRateDefaultViewMode: 'breakdown' as 'breakdown' | 'trend',
    assetsLiabilitiesAllowSingleSlicePie: true,
    drillDownSingleCategoryToAccounts: true,
    roundLegendValues: true,
    tightLegendSubgrid: true,
    legendColumnGapClass: 'gap-x-6 @card-wide:gap-x-8',
    legendColumnGapPx: { standard: 24, wide: 32 },
    alignLabelsToBarSegments: true,
    minSingleRowLabelPx: 76,
  },

  /**
   * Individual bank & brokerage account card rules (`DynamicAccountCard`, `AccountHistoryDeepDiveCard`,
   * and any future account balance cards).
   * - `showAvailableBalance: false`: Bank/checking/savings cards must NEVER show `Avail: $...`
   *   subtitles below the balance; show only the institution name when non-redundant.
   * - `showUninvestedCashOnInvestmentAccounts: true`: Investment & retirement brokerage cards
   *   show `Uninvested cash: $...` whenever the institution reports a distinct positive
   *   `availableBalance` (`> 0.01` and `!= balance`) so idle cash is immediately visible.
   */
  accountCard: {
    showAvailableBalance: false,
    showUninvestedCashOnInvestmentAccounts: true,
  },

  /**
   * Account ownership tag rules (`OwnerBadge` in `CardPrimitives.tsx`, used across
   * `DynamicAccountCard`, `AccountHistoryDeepDiveCard`, `AssetsLiabilitiesBreakdownCards`,
   * and `AccountsModal`).
   * - Option D2 (Soft Borderless Tonal Capsule): Larger `28px` (`h-7`) borderless matte tonal
   *   capsule (`rounded-full`, `9999px`) with `12.5px` semibold Nordic owner ink (`22px` compact on
   *   dense list rows) matching the dashboard's `28px` capsule graph controls and circular icon boxes.
   * - `forbidPillBorder: true`: Never render cramped bordered 10px oval stickers.
   */
  ownerBadge: {
    style: 'soft-borderless-tonal' as const,
    heightPx: 28,
    compactHeightPx: 22,
    radiusPx: 9999,
    fontSizePx: 12.5,
    forbidPillBorder: true,
  },

  /**
   * Inline zero-popup transaction tagging rules (`InlineCategoryPillRail` & `SpendRecentExpensesCard`).
   * - `mode: 'inline-wrapping-grid'`: Clicking a transaction row or category badge morphs that row's
   *   metadata sub-line in place into a responsive wrapping grid (zero horizontal scrolling, zero popups):
   *   - Mobile (<768px): 2-column 42px thumb-friendly grid (`grid-cols-2`) with 14px labels + 1-tap `All 15 tags`.
   *   - Desktop (>=768px): 3–4 column compact wrapping grid (`md:grid-cols-3 @card-wide:grid-cols-4`)
   *     with instant type-to-filter input (`Enter` picks first match) + `All 15` toggle.
   * - `forbidRowDetailPopup: true`: Never open a blocking `Transaction Detail` popup modal to tag a row.
   * - `mobileQuickGridCount: 6`: Smart-ordered top categories shown on mobile before `All 15 tags`.
   * - `desktopQuickGridCount: 8`: Smart-ordered top categories shown on desktop before `All 15`.
   * - `inlineUndoDurationMs: 5500`: Duration of the inline rule-learned + Undo subtitle confirmation.
   */
  transactionTagging: {
    mode: 'inline-wrapping-grid' as const,
    forbidRowDetailPopup: true,
    zeroHorizontalScroll: true,
    mobileQuickGridCount: 6,
    desktopQuickGridCount: 8,
    inlineUndoDurationMs: 5500,
  },

  /**
   * Monthly transaction list card rules (`SpendRecentExpensesCard`, `RentalTaggedExpensesCard`,
   * and any future transaction ledger cards).
   * - `allowScrollableMonthList: true`: Transaction list containers explicitly marked with
   *   `data-allow-vertical-scroll="true"` may vertically scroll (`.card-scroll-container`) so
   *   users can browse an entire month's transactions naturally without pagination.
   * - `forbidPaginationArrows: true`: Never render footer page-stepping `<` `>` arrow buttons
   *   on transaction list cards.
   */
  transactionList: {
    allowScrollableMonthList: true,
    forbidPaginationArrows: true,
  },

  /**
   * Uniform graph toggle & segmented slider rules (Option D2 — Monochrome Elevated Capsule).
   * Applied globally across all chart cards via `<SegmentedPillControl>` and `<GraphToggleChip>`.
   * - `style: 'monochrome-elevated-hairline'`: Borderless ghost capsule track (`--pf-control-track`)
   *   with a crisp elevated monochrome capsule thumb (`--pf-surface` / `--pf-border-strong` / `--pf-ink`).
   * - `heightDesktopPx: 28` / `heightMobilePx: 32`: Single locked height across segmented strips
   *   and adjacent boolean toggle chips (`Average`, `Options`, `Sliders`) so neighboring controls
   *   always align on the exact same baseline.
   * - `timeframePlacement: 'top-right'`: ALL timeframe, year, horizon, and period sliders (`3M | 6M | YTD | 1Y`,
   *   `2055 | 2060 | 2065`, `5Y | 10Y | 15Y | 20Y`, `6M | 1Y`, `Live (1M) | 12M Avg | 12M Total`, `Monthly | Annual`)
   *   stay pinned at the top-right of Band 1 (Header Row 1) across all card widths — never wrapping below
   *   the title onto the left edge.
   * - `maxInlineSelectWidthPx: 220`: Inline account/scope dropdown triggers use `rounded-full` capsules,
   *   hug their active label, cap width at `220px`, and open `14px` portaled option menus.
   * - `forbidAdHocSolidPill: true`: Never render high-glare solid pills (e.g. `bg-emerald-500 text-black`)
   *   or dark-only `bg-[#18181B]` toggle bars inside chart cards.
   */
  graphControls: {
    style: 'monochrome-elevated-hairline' as const,
    matchGraphPrimaryColor: false,
    timeframePlacement: 'top-right' as const,
    maxInlineSelectWidthPx: 220,
    heightDesktopPx: 28,
    heightMobilePx: 32,
    trackRadiusPx: 9999,
    thumbRadiusPx: 9999,
    dropdownTriggerRadiusPx: 9999,
    popoverMenuRadiusPx: 14,
    forbidAdHocSolidPill: true,
  },

  /**
   * Unified Area / Line / Sparkline Chart Contract (Option D — Minimalist Nordic Hairline).
   * Guarantees KPI sparklines (`WealthStatTelemetryCard`) and full trend charts (`TrendChartCards`,
   * `AccountHistoryDeepDiveCard`, `AssetsLiabilitiesBreakdownCards`, `MonthlyBurnRateCard`,
   * `RentalPropertyCards`, `GoalsPlanningCards`, `OverviewDynamicCards`) share one cohesive visual
   * language across Desktop & Mobile, Dark & Light modes:
   * - `primaryStrokeWidthPx: 1.75` / `secondaryStrokeWidthPx: 1.5`: Crisp editorial line weight.
   * - `gradientTopOpacity: 0.12` -> `0`: Subtle whisper wash instead of heavy gradient puddles.
   * - `showGridlines: false` + `edgeMinMaxTicks: true`: Zero background `<CartesianGrid>` clutter;
   *   full-bleed horizontal plot area with floating right-edge min/max ticks (`<ChartEdgeMinMaxTicks>`).
   * - `maxTickPlacement: 'top-headroom-band'` + `marginTopPx: 22` + `yAxisBottomPaddingPx: 8`:
   *   Dedicated top headroom band above peaks and subtle floor buffer so `$max`/`$min` labels never overlap series curves.
   * - `deltaPlacement: 'inline-hero'`: Period deltas and inline hover scrub dates anchor directly beside
   *   the Band 2 hero balance (`flex items-baseline justify-start flex-wrap gap-x-2.5 gap-y-1`) via
   *   `<ChartPeriodDelta>` using Nordic `--pf-pos-ink` / `--pf-neg-ink` tokens so the top-right stays
   *   clear above `<ChartEdgeMinMaxTicks>` and curve peaks.
   * - `requireTightYDomainWithEdgeTicks: true`: Every `<AreaChart>` / `<ComposedChart>` using
   *   `<ChartEdgeMinMaxTicks>` MUST bind an explicit tight `domain` via `computeAreaYDomain(...)`
   *   (or `['auto', 'auto']` / `[0, 'auto']` for zero-floored cumulative stacks) rather than
   *   Recharts' default `[0, auto]`, so curves span the full plot height between `$min` and `$max`.
   * - `activePinRadiusPx: 3.5` + `2px` `--pf-surface` halo: Solid ink-core active dot on every chart.
   * - `cursorStroke: 'var(--pf-border-strong)'` + `'3 3'` dashed vertical scrub hairline.
   * - `standardTimeframes: ['3M', '6M', 'YTD', '1Y']`: Identical chronological timeframe pills.
   */
  areaChart: {
    style: 'minimalist-nordic-hairline' as const,
    primaryStrokeWidthPx: 1.75,
    secondaryStrokeWidthPx: 1.5,
    gradientTopOpacity: 0.12,
    gradientBottomOpacity: 0,
    showGridlines: false,
    edgeMinMaxTicks: true,
    requireTightYDomainWithEdgeTicks: true,
    maxTickPlacement: 'top-headroom-band' as const,
    marginTopPx: 22,
    yAxisBottomPaddingPx: 12,
    deltaPlacement: 'inline-hero' as const,
    deltaGapClass: 'gap-x-2.5 gap-y-1',
    activePinRadiusPx: 3.5,
    activePinHaloWidthPx: 2,
    activePinHaloColor: 'var(--pf-surface)',
    cursorStroke: 'var(--pf-border-strong)',
    cursorDasharray: '3 3',
    standardTimeframes: ['3M', '6M', 'YTD', '1Y'] as const,
  },

  /**
   * Progressive Dynamic Historical Lookback Contract (`3M -> 6M -> 9M -> 12M`).
   * Applied strictly to scopes backed by transaction or cash balance history where linked
   * bank feeds may not span a full 12 months yet. Investments, Retirement, and Net Worth
   * remain untouched on `STANDARD_TREND_TIMEFRAME_OPTIONS`.
   */
  dynamicLookback: {
    enabled: true,
    milestoneTiers: [3, 6, 9, 12] as const,
    dynamicScopes: ['spending', 'burn_rate', 'cashflow', 'cash_accounts'] as const,
    staticFullRangeScopes: ['investments', 'retirement', 'net_worth'] as const,
    omitYtdOnDynamicCards: true,
    forbidHardcoded12MLabelsOnDynamicCards: true,
  },

  /**
   * Shared uniform bar & donut-slice corner geometry across ALL pie/donut charts, horizontal bars,
   * progress meters, and vertical bar charts (`SpendTrendOverlaysCard`, `CardCategoryBreakdown`,
   * `WealthStatTelemetryCard`, `MonthlyBurnRateCard`, `ZakatCalculatorCards`, and all `<CardSegmentedBar>`
   * / `<CardProgressBar>` / Recharts `<Bar>` & `<Sector>` instances).
   * - `unifiedCornerRadiusPx: 3.5` / `pieCornerRadiusPx: 3.5`: Single locked `3.5px` corner radius
   *   across pie/donut slices, `10–12px` horizontal segmented bars, `8px` micro/standard bars, and
   *   `24–36px` vertical bar charts so every graphic shares identical corner curvature.
   * - `maxShortestSideRatio: 0.45`: Safely clamps `3.5px` only on ultra-thin slices or `6px` micro
   *   meters (`2.7px`) / short stacked slivers so no shape ever clips or distorts.
   * - `segmentGapPx: 3`: Uniform breathing gap between adjacent stacked segments (`2.5px` for micro H1).
   * - `horizontalBarHeightPx`: Single locked thickness (`10px` compact / `12px` comfortable & spacious)
   *   for ALL H2–H4 horizontal segmented bars so every card shares the exact same visual weight.
   * - `microBarHeightPx`: Single locked thickness (`8px`) for compact H1 inline segmented bars.
   */
  barGeometry: {
    unifiedCornerRadiusPx: 3.5,
    pieCornerRadiusPx: 3.5,
    radiusRatio: 0.24,
    minRadiusPx: 2,
    maxRadiusPx: 3.5,
    maxShortestSideRatio: 0.45,
    segmentGapPx: 3,
    microGapPx: 2.5,
    horizontalBarHeightPx: {
      compact: 10,
      comfortable: 12,
      spacious: 12,
    },
    microBarHeightPx: 8,
    /** Single-value progress/utilization meter bars (`<CardProgressBar>`) */
    meterBarHeightPx: {
      micro: 6,
      standard: 8,
    },
  },

  /**
   * Canonical Nordic chart palette tokens shared across all Recharts area, bar, and donut cards.
   */
  chartPalette: {
    positive: 'var(--pf-pos)',
    accent: 'var(--pf-accent)',
    negative: 'var(--pf-neg)',
    ochre: 'var(--pf-ochre)',
    lavender: '#9B82C9',
    other: 'var(--pf-bar-other)',
    ghost: 'var(--pf-bar-ghost)',
    grid: 'var(--pf-border)',
    axisTick: 'var(--pf-ink-muted)',
    graphColorCustomization: {
      enabledInEditMode: true,
      storageKey: 'finance_chart_colors',
      paletteSize: 8,
      portalPopover: true,
    },
  },

  /**
   * Canonical visual elements shared across ALL Recharts area, line, and composed charts
   * (`TrendChartCards`, `AccountHistoryDeepDiveCard`, `GoalsPlanningCards`, `RentalPropertyCards`,
   * `AssetsLiabilitiesBreakdownCards`, `OverviewDynamicCards`).
   * - Dashed vertical hover crosshair (`3 3`, `1px`, `--pf-border-strong`) — never Recharts' default solid grey line.
   * - Hollow-ring hover active dot (`r=4.5`, `2px` series stroke, `--pf-surface` center) — never solid filled dots.
   * - Subtle horizontal-only dashed gridlines (`vertical={false}`) and `tickCount={4}` on Y-axes to prevent tick crowding.
   */
  chartElements: {
    cursorStroke: 'var(--pf-border-strong)',
    cursorStrokeWidth: 1,
    cursorDashArray: '3 3',
    gridStroke: 'var(--pf-border)',
    gridDashArray: '3 3',
    gridOpacity: 0.55,
    activeDotRadius: 4.5,
    activeDotStrokeWidth: 2,
    activeDotFill: 'var(--pf-surface)',
    lineStrokeWidth: 2.25,
    areaTopOpacity: 0.26,
    areaBottomOpacity: 0.01,
    yAxisTickCount: 4,
    /** Compact bar cards (e.g. Payroll Inflows) scrub directly into the card header row with zero floating tooltip box so cursors and bars are never obscured. */
    compactBarHeaderScrub: true,
  },

  /**
   * Monthly spending trend stacked-bar rules (`SpendTrendOverlaysCard` and any future
   * stacked monthly category bar charts).
   * - `perMonthTopCategories: true` + `topCategoryCount: 3`:
   *   At rest, each month independently renders its OWN top 3 categories (largest at bottom)
   *   in their canonical Nordic theme colors (`getCategoryPieColor`) plus a single neutral
   *   `Other` bucket (`var(--pf-bar-other)`) for any remaining categories in that month.
   * - `isolateHoveredMonth: true` + `expandOtherOnMonthHover: true`:
   *   Hovering (or tapping on touch) a month dims sibling months (`inactiveMonthOpacity: 0.36`),
   *   highlights ONLY the hovered bar stack (matching Payroll Inflows — no full-height background
   *   cursor column), and unpacks that month's `Other` segment in place into all remaining
   *   individual colored categories with unified `3.5px` corners (`getBarSegmentRadiusPx`).
   * - `enableLegendSpotlight: true`: Clicking any category in the colored-dot bottom legend
   *   ghosts the total bar (`var(--pf-bar-ghost)`) and spotlights only that category's monthly spend.
   * - `averageLineStroke: 'var(--pf-neg)'`: Matches the Nordic muted rose tone of the card's header controls.
   * - `obligationCategories`: Non-discretionary obligations (Taxes, Charity/Zakat) excluded from
   *   `Monthly Spending Trend` so lump-sum tax/giving payments don't distort lifestyle spend scale
   *   or averages, and surfaced instead inside the dedicated `ObligationsCard` (`spend_obligations_tracker`).
   */
  spendingTrendChart: {
    perMonthTopCategories: true,
    topCategoryCount: 3,
    excludedTopCategories: ['Other'] as readonly string[],
    obligationCategories: ['Taxes', 'Charity', 'Zakat'] as readonly string[],
    barRadiusPx: 3.5,
    segmentGapPx: 3,
    isolateHoveredMonth: true,
    expandOtherOnMonthHover: true,
    inactiveMonthOpacity: 0.36,
    enableLegendSpotlight: true,
    otherSegmentFill: 'var(--pf-bar-other)',
    ghostBarFill: 'var(--pf-bar-ghost)',
    averageLineStroke: 'var(--pf-neg)',
  },

  /**
   * Unified Motion & Micro-Interaction Rules (`CARD_DESIGN_RULES.motion`).
   * Guarantees identical animation speed, snap feel, spring damping, and easing across
   * Desktop and Mobile for every card, toolbar, list, and overlay.
   * - `cardHoverLiftPx: 0`: Passive bento cards use grounded hairline rim illumination +
   *   soft ambient depth rather than jumping vertically on hover; clickable drilldown rows
   *   use `.pf-interactive-row` + directional arrow nudges (`.pf-nudge-right` / `.pf-nudge-diag`).
   * - `replayShellOnWarmRevisit: false`: Cold tab visits run subtle 6px staggered card arrivals;
   *   warm tab revisits crossfade cleanly (`140ms`) without re-hiding/re-popping already-loaded shells.
   * - `useScrollEdgeFadeMasks: true`: Scrollable transaction/account lists apply dynamic top/bottom
   *   CSS `mask-image` vignettes (`useScrollEdgeMask` + `.pf-scroll-fade-y`) instead of hard clips.
   * - `useShimmerSkeletons: true`: Loading fallbacks use directional `.skeleton-shimmer` blocks
   *   instead of generic `animate-pulse` blinking boxes.
   * - `smoothDonutSliceHover: true`: Donut charts keep `outerRadius` constant and scale hovered/active
   *   slices radially via GPU `.pf-donut-slice` transforms around `(cx, cy)` rather than 1-frame SVG
   *   path radius jumps; all donut centers (including Zakat) apply `.pf-donut-center-*` protection.
   * - `forbidChartSvgFocusBox: true`: Recharts `<PieChart>` disables the polar SVG focus wrapper
   *   (`accessibilityLayer={false}` + `rootTabIndex={-1}` on `<Pie>`) and CSS suppresses UA focus
   *   rectangles globally across ALL charts (`.recharts-surface:focus`, `.recharts-wrapper *:focus`,
   *   Recharts v3 `recharts-zIndex-layer_*` `<g>` portals, and SVG graphics) so tapping or scrubbing
   *   any chart never draws a focus box.
   * - `pieClickMatchesDesktopHover: true`: All pie/donut charts use `usePieSliceInteraction` so
   *   touch taps and desktop clicks highlight/unhighlight slices identically to desktop hover without
   *   synthesized touch `mouseenter` + `click` self-cancellation, dismissing on outside tap.
   * - `useCustomRangeSliders: true`: Interactive range controls (Goals What-If Sandbox) render with
   *   `.pf-range-slider` live filled-track styling across Desktop and Mobile.
   * - `enableCollapsedRailTooltips: true`: Icon-only sidebar rail (`collapsed` or `md` tablet width)
   *   surfaces instant portaled Framer Motion tooltips with live balances instead of delayed OS `title`s.
   * - `isolateCardPaint: true` + `forbidMovingTooltipBackdropBlur: true`: `.bento-card` declares
   *   `contain: layout style`, Recharts `<ResponsiveContainer>` uses `debounce={60}`, SVG gradients use
   *   `useStableGradientId`, and cursor-tracking chart tooltips avoid per-frame `backdrop-filter: blur()`.
   * - `durationsMs`: Locked uniform duration scale across desktop & mobile (`micro` 140ms,
   *   `reveal` 200ms, `settle` 240ms, `exit` 100ms).
   */
  motion: {
    cardHoverLiftPx: 0,
    replayShellOnWarmRevisit: false,
    useScrollEdgeFadeMasks: true,
    useShimmerSkeletons: true,
    enableEditModeFlipReorder: true,
    enableThemeViewTransition: true,
    smoothDonutSliceHover: true,
    forbidChartSvgFocusBox: true,
    pieClickMatchesDesktopHover: true,
    useCustomRangeSliders: true,
    enableCollapsedRailTooltips: true,
    isolateCardPaint: true,
    forbidMovingTooltipBackdropBlur: true,
    durationsMs: {
      micro: 140,
      reveal: 200,
      settle: 240,
      exit: 100,
    },
  },

  /**
   * Credit Card Rewards, Perks & Expiration Reminder Rules (`CardRewardsCards`).
   * - Single source of truth for semantic urgency tones and default lead windows across
   *   `spend_rewards_perks`, `spend_rewards_points_roi`, `ov_card_perks_reminders`,
   *   and sidebar/overview alert badges.
   */
  rewards: {
    urgencyToneTokens: {
      critical: 'var(--pf-neg)',
      soon: 'var(--pf-ochre)',
      match: 'var(--pf-accent)',
      open: 'var(--pf-ink-sec)',
      done: 'var(--pf-pos)',
    },
    defaultLeadDays: {
      monthly: 7,
      quarterly: 14,
      semiannual: 14,
      annual: 30,
      oneTime: 14,
      renewal: 30,
    },
    criticalThresholdDays: 3,
    subCriticalThresholdDays: 7,
  },

  /**
   * Hard invariants enforced by automated checks (`check:cards` & `audit:cards`).
   */
  invariants: {
    zeroNestedVerticalScroll: true,
    requirePortalForFixedOverlays: true,
    maxSiblingStatDriftPx: 1.5,
    maxCrossCardBaselineDriftPx: 2.0,
    maxOverflowTolerancePx: 2.0,
  },
} as const;

export type GraphControlTone =
  | 'blue'
  | 'emerald'
  | 'rose'
  | 'indigo'
  | 'purple'
  | 'amber'
  | 'neutral';

/**
 * Resolves a chart's primary color token or hex stroke to a theme-aware AA+ GraphControlTone.
 */
export function resolveGraphControlTone(
  colorOrTone?: string | null,
  fallback: GraphControlTone = 'blue'
): GraphControlTone {
  if (!colorOrTone) return fallback;
  const raw = colorOrTone.trim().toLowerCase();
  if (
    raw === 'blue' ||
    raw === 'emerald' ||
    raw === 'rose' ||
    raw === 'indigo' ||
    raw === 'purple' ||
    raw === 'amber' ||
    raw === 'neutral'
  ) {
    return raw;
  }
  if (
    raw.includes('--pf-pos') ||
    raw.includes('emerald') ||
    raw.includes('green') ||
    raw.includes('#10b981') ||
    raw.includes('#34d399') ||
    raw.includes('#64b88e') ||
    raw.includes('#1e6b47')
  ) {
    return 'emerald';
  }
  if (
    raw.includes('--pf-neg') ||
    raw.includes('rose') ||
    raw.includes('red') ||
    raw.includes('#f43f5e') ||
    raw.includes('#e07a70') ||
    raw.includes('#ef4444')
  ) {
    return 'rose';
  }
  if (
    raw.includes('indigo') ||
    raw.includes('#6366f1') ||
    raw.includes('#818cf8')
  ) {
    return 'indigo';
  }
  if (
    raw.includes('purple') ||
    raw.includes('violet') ||
    raw.includes('#a855f7') ||
    raw.includes('#9b82c9')
  ) {
    return 'purple';
  }
  if (
    raw.includes('--pf-ochre') ||
    raw.includes('amber') ||
    raw.includes('orange') ||
    raw.includes('#f59e0b') ||
    raw.includes('#d9a760')
  ) {
    return 'amber';
  }
  if (
    raw.includes('--pf-accent') ||
    raw.includes('blue') ||
    raw.includes('cyan') ||
    raw.includes('#3b82f6') ||
    raw.includes('#5c9ce6') ||
    raw.includes('#2563eb')
  ) {
    return 'blue';
  }
  return fallback;
}

export function shouldRenderCategoryPieChart(
  height: CardHeightUnit,
  activeCategoryCount: number,
  minHeightOverride?: CardHeightUnit,
  minCategoriesOverride?: number
): boolean {
  const minHeight = minHeightOverride ?? CARD_DESIGN_RULES.categoryBreakdown.pieChartMinHeight;
  const minCategories = minCategoriesOverride ?? CARD_DESIGN_RULES.categoryBreakdown.pieChartMinCategories;
  return height >= minHeight && activeCategoryCount >= minCategories;
}

export function getCardHeaderTitleClass(height: CardHeightUnit): string {
  return height === 1
    ? CARD_DESIGN_RULES.header.titleClassH1
    : CARD_DESIGN_RULES.header.titleClassDefault;
}

export function getCardIconBadgeClass(height: CardHeightUnit): string {
  return height === 1
    ? CARD_DESIGN_RULES.header.iconBadgeH1
    : CARD_DESIGN_RULES.header.iconBadgeDefault;
}

/**
 * Deterministic row-clamping budget for list, breakdown, and ledger cards across
 * all heights (H1–H4) and densities (`compact | comfortable | spacious`) so rows
 * never clip at the bottom edge of a card or require internal vertical scrolling.
 */
export function getCardRowBudget(
  height: CardHeightUnit,
  density: NormalizedDensity,
  options?: {
    hasHero?: boolean;
    hasSummaryStrip?: boolean;
    hasFooter?: boolean;
    rowHeightPx?: number;
  }
): number {
  if (height === 1) return 0;

  // Approximate desktop card heights per (height, density) matching getCardHeightPx
  const totalHeight =
    density === 'compact'
      ? [100, 214, 328, 442][height - 1]
      : density === 'spacious'
        ? [130, 284, 438, 592][height - 1]
        : [108, 232, 356, 480][height - 1];

  const verticalPadding = density === 'compact' ? 24 : density === 'spacious' ? 36 : 28;
  const headerReserve = 32;
  const heroReserve = options?.hasHero ? (density === 'compact' ? 36 : density === 'spacious' ? 44 : 40) : 0;
  const stripReserve = options?.hasSummaryStrip ? (density === 'compact' ? 54 : density === 'spacious' ? 62 : 58) : 0;
  const footerReserve = options?.hasFooter ? 24 : 0;
  const rowStep = options?.rowHeightPx ?? (density === 'compact' ? 36 : density === 'spacious' ? 42 : 39);

  const available = totalHeight - verticalPadding - headerReserve - heroReserve - stripReserve - footerReserve;
  return Math.max(1, Math.floor(available / rowStep));
}

/**
 * Shared 4-corner Recharts `<Bar radius={...} />` tuple locked to `CARD_DESIGN_RULES.barGeometry.unifiedCornerRadiusPx` (`3.5px`).
 */
export const UNIFIED_BAR_RADIUS_TUPLE: [number, number, number, number] = [
  CARD_DESIGN_RULES.barGeometry.unifiedCornerRadiusPx,
  CARD_DESIGN_RULES.barGeometry.unifiedCornerRadiusPx,
  CARD_DESIGN_RULES.barGeometry.unifiedCornerRadiusPx,
  CARD_DESIGN_RULES.barGeometry.unifiedCornerRadiusPx,
];

/**
 * Deterministic uniform corner radius (`3.5px`) for horizontal bars, progress meters, and vertical bar segments.
 * Locks onto `CARD_DESIGN_RULES.barGeometry.unifiedCornerRadiusPx` and clamps cleanly only on ultra-thin
 * micro meters or tiny stacked slivers (`maxShortestSideRatio`).
 */
export function getBarSegmentRadiusPx(thicknessPx: number, lengthPx?: number): number {
  const { unifiedCornerRadiusPx, maxShortestSideRatio } =
    CARD_DESIGN_RULES.barGeometry;
  const safeThickness = Math.max(0, Number.isFinite(thicknessPx) ? thicknessPx : 0);
  if (safeThickness <= 0) return 0;
  const shortestSide =
    lengthPx !== undefined && Number.isFinite(lengthPx) && lengthPx > 0
      ? Math.min(safeThickness, lengthPx)
      : safeThickness;
  return Number(Math.min(unifiedCornerRadiusPx, shortestSide * maxShortestSideRatio).toFixed(2));
}

/**
 * Deterministic uniform corner radius (`3.5px`) for Recharts `<Pie>` / `<Sector>` donut slices.
 * Matches horizontal and vertical bar corner curvature while safely clamping on ultra-thin slices
 * and returning `0` on seamless single-slice 360° rings.
 */
export function getPieSliceCornerRadiusPx(
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number
): number {
  const spanDeg = Math.abs(endAngle - startAngle);
  if (!Number.isFinite(spanDeg) || spanDeg <= 0 || spanDeg >= 359.5) return 0;
  const ringThickness = Math.max(0, outerRadius - innerRadius);
  if (ringThickness <= 0) return 0;
  const innerArcLen = Math.max(0, innerRadius) * ((spanDeg * Math.PI) / 180);
  const { pieCornerRadiusPx, maxShortestSideRatio } = CARD_DESIGN_RULES.barGeometry;
  const maxSafe = Math.min(ringThickness * maxShortestSideRatio, innerArcLen * 0.44);
  return Number(Math.max(0, Math.min(pieCornerRadiusPx, maxSafe)).toFixed(2));
}

/**
 * Shared dashed vertical crosshair cursor for Recharts bar/composed tooltips.
 */
export const UNIFIED_CHART_CURSOR = {
  stroke: CARD_DESIGN_RULES.chartElements.cursorStroke,
  strokeWidth: CARD_DESIGN_RULES.chartElements.cursorStrokeWidth,
  strokeDasharray: CARD_DESIGN_RULES.chartElements.cursorDashArray,
} as const;

/**
 * Shared horizontal-only dashed gridlines for Recharts BarCharts (`CardRegistry`, `InvestSpendIncomeCards`, `RentalPropertyCards`).
 */
export const UNIFIED_CHART_GRID_PROPS = {
  stroke: CARD_DESIGN_RULES.chartElements.gridStroke,
  strokeDasharray: CARD_DESIGN_RULES.chartElements.gridDashArray,
  strokeOpacity: CARD_DESIGN_RULES.chartElements.gridOpacity,
  vertical: false,
} as const;

export type StandardTrendTimeframe = (typeof CARD_DESIGN_RULES.areaChart.standardTimeframes)[number];

/**
 * Canonical chronological timeframe selector options (`3M | 6M | YTD | 1Y`) shared across
 * KPI sparklines (`WealthStatTelemetryCard`), full trend cards (`TrendChartCards`), and
 * `AccountHistoryDeepDiveCard`.
 */
export const STANDARD_TREND_TIMEFRAME_OPTIONS: readonly {
  id: StandardTrendTimeframe;
  label: StandardTrendTimeframe;
}[] = [
  { id: '3M', label: '3M' },
  { id: '6M', label: '6M' },
  { id: 'YTD', label: 'YTD' },
  { id: '1Y', label: '1Y' },
];

export type DynamicTrendTimeframe = DynamicTimeframeId;

/**
 * Progressively builds dynamic trend timeframe selector options (`3M | 6M | 9M | 1Y`, omitting YTD)
 * from a computed `HistoryWindowProfile`.
 */
export function getDynamicTrendTimeframeOptions(
  profile: HistoryWindowProfile
): { id: DynamicLookbackTimeframeId; label: DynamicLookbackTimeframeId }[] {
  return profile.unlockedTiers.map((months: DynamicLookbackMonths) => {
    const id = monthsToTimeframeId(months);
    return { id, label: id };
  });
}

/**
 * Progressively builds trailing month lookback pill options (`3M | 6M | 9M | 12M`) for
 * Cashflow Sankey and Burn Rate controls using string IDs (`'3' | '6' | '9' | '12'`).
 */
export function getDynamicLookbackPillOptions(
  profile: HistoryWindowProfile
): { id: DynamicLookbackPillId; label: string; title: string }[] {
  return profile.unlockedTiers.map((months: DynamicLookbackMonths) => ({
    id: String(months) as DynamicLookbackPillId,
    label: `${months}M`,
    title: `Trailing ${months}-month window`,
  }));
}

/**
 * Canonical Option D dashed hairline vertical scrub cursor for Recharts `<Tooltip cursor={...} />`.
 */
export const NORDIC_AREA_CURSOR = {
  stroke: CARD_DESIGN_RULES.areaChart.cursorStroke,
  strokeWidth: 1,
  strokeDasharray: CARD_DESIGN_RULES.areaChart.cursorDasharray,
} as const;

/**
 * Shared chart margin reserving top headroom (`22px`) for floating `maxLabel` ticks so peaks never collide.
 */
export const NORDIC_AREA_CHART_MARGIN = {
  top: CARD_DESIGN_RULES.areaChart.marginTopPx,
  right: 2,
  left: 2,
  bottom: 0,
} as const;

/**
 * Shared Y-axis padding lifting low curves cleanly above bottom `minLabel` ticks and X-axis dates.
 */
export const NORDIC_AREA_YAXIS_PADDING = {
  top: 0,
  bottom: CARD_DESIGN_RULES.areaChart.yAxisBottomPaddingPx,
} as const;

/**
 * Canonical Option D solid ink-core active dot with crisp surface cutout halo
 * (`7px` diameter / `r=3.5` + `2px` `--pf-surface` ring), matching `WealthStatTelemetryCard`.
 */
export function getNordicActiveDot(
  color: string,
  radius = CARD_DESIGN_RULES.areaChart.activePinRadiusPx
) {
  return {
    r: radius,
    fill: color,
    stroke: CARD_DESIGN_RULES.areaChart.activePinHaloColor,
    strokeWidth: CARD_DESIGN_RULES.areaChart.activePinHaloWidthPx,
  };
}

/** Backwards-compatible alias delegating to Option D `getNordicActiveDot`. */
export function getUnifiedActiveDot(strokeColor: string) {
  return getNordicActiveDot(strokeColor);
}

/**
 * Computes formatted min/max edge tick strings for `<ChartEdgeMinMaxTicks>` from any series array.
 */
export function getEdgeMinMaxLabels(
  values: readonly (number | null | undefined)[],
  formatter: (val: number) => string
): { minLabel: string | null; maxLabel: string | null } {
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const raw of values) {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      if (raw < minVal) minVal = raw;
      if (raw > maxVal) maxVal = raw;
    }
  }
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
    return { minLabel: null, maxLabel: null };
  }
  return {
    minLabel: formatter(minVal),
    maxLabel: formatter(maxVal),
  };
}

/**
 * Computes a tight, padded Y-axis domain for `<AreaChart>` / `<ComposedChart>` cards using
 * `<ChartEdgeMinMaxTicks>` so curves span the full vertical canvas from `$min` to `$max`
 * instead of flattening into the upper band above an empty `[0..min]` gap.
 */
export function computeAreaYDomain(
  values: readonly (number | null | undefined)[],
  options?: { floorZero?: boolean; padRatio?: number; minPad?: number }
): [number, number] | ['auto', 'auto'] {
  const finite = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (finite.length === 0) return ['auto', 'auto'];
  const minVal = Math.min(...finite);
  const maxVal = Math.max(...finite);
  const range = maxVal - minVal;
  const padRatio = options?.padRatio ?? 0.04;
  const minPad = options?.minPad ?? 500;
  const pad = range > 0 ? range * padRatio : Math.max(Math.abs(maxVal) * 0.02, minPad);
  const rawMin = Math.floor(minVal - pad);
  const computedMin = options?.floorZero ? Math.max(0, rawMin) : rawMin;
  const computedMax = Math.ceil(maxVal + pad);
  if (computedMax <= computedMin) return ['auto', 'auto'];
  return [computedMin, computedMax];
}

