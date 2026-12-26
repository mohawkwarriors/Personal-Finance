#!/usr/bin/env node
/**
 * Static Card Consistency & Living Rules Checker (`npm run check:cards`)
 *
 * Reads the living rules from `src/cardDesignRules.ts` and audits every card file
 * under `src/components/dynamicCards/*.tsx` plus `src/components/CardRegistry.tsx`.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const RULES_FILE = path.join(ROOT, 'src', 'cardDesignRules.ts');
const DYNAMIC_DIR = path.join(ROOT, 'src', 'components', 'dynamicCards');
const CARD_REGISTRY = path.join(ROOT, 'src', 'components', 'CardRegistry.tsx');

const rulesSrc = fs.readFileSync(RULES_FILE, 'utf8');
const requirePortal = /requirePortalForFixedOverlays:\s*true/.test(rulesSrc);
const zeroNestedScroll = /zeroNestedVerticalScroll:\s*true/.test(rulesSrc);
const statStripShowDots = /showDots:\s*true/.test(rulesSrc);
const mobileSingleColumn = /singleColumnStack:\s*true/.test(rulesSrc);
const categoryPieMinHeight = Number(rulesSrc.match(/pieChartMinHeight:\s*(\d+)/)?.[1] || 3);
const showAccountAvailableBalance = /showAvailableBalance:\s*true/.test(rulesSrc);
const forbidTxRowDetailPopup = /forbidRowDetailPopup:\s*true/.test(rulesSrc);
const allowScrollableTxMonthList = /allowScrollableMonthList:\s*true/.test(rulesSrc);
const forbidTxPaginationArrows = /forbidPaginationArrows:\s*true/.test(rulesSrc);
const forbidAdHocSolidTogglePill = /forbidAdHocSolidPill:\s*true/.test(rulesSrc);
const forbidStretchedSankeyAspectRatio = /forbidStretchedSankeyAspectRatio:\s*true/.test(rulesSrc);
const topRightTimeframePlacement = /timeframePlacement:\s*['"]top-right['"]/.test(rulesSrc);
const requireSemanticH2Title = /requireSemanticH2Title:\s*true/.test(rulesSrc);

const CARD_BREAKDOWN_FILE = path.join(ROOT, 'src', 'components', 'cards', 'CardCategoryBreakdown.tsx');
const INLINE_PILL_RAIL_FILE = path.join(ROOT, 'src', 'components', 'cards', 'InlineCategoryPillRail.tsx');

const files = [
  ...fs
    .readdirSync(DYNAMIC_DIR)
    .filter((f) => f.endsWith('.tsx'))
    .sort()
    .map((f) => path.join(DYNAMIC_DIR, f)),
  CARD_REGISTRY,
  ...(fs.existsSync(CARD_BREAKDOWN_FILE) ? [CARD_BREAKDOWN_FILE] : []),
  ...(fs.existsSync(INLINE_PILL_RAIL_FILE) ? [INLINE_PILL_RAIL_FILE] : []),
];

const violations = [];
const warnings = [];

function addViolation(file, line, rule, message) {
  violations.push({
    file: path.relative(ROOT, file),
    line,
    rule,
    message,
  });
}

function addWarning(file, line, rule, message) {
  warnings.push({
    file: path.relative(ROOT, file),
    line,
    rule,
    message,
  });
}

/**
 * Heuristic to check if a line index sits inside a createPortal(...) modal/popover block.
 */
function isInsidePortalOrModal(lines, idx) {
  const lookbackStart = Math.max(0, idx - 120);
  const ctx = lines.slice(lookbackStart, idx + 1).join('\n');
  if (
    ctx.includes('createPortal(') ||
    ctx.includes('fixed inset-0') ||
    ctx.includes('max-h-[90vh]') ||
    ctx.includes('max-h-[calc(85vh') ||
    ctx.includes('role="dialog"') ||
    ctx.includes('aria-modal')
  ) {
    return true;
  }
  return false;
}

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  const rel = path.relative(ROOT, file);
  const isDynamicFile = file.startsWith(DYNAMIC_DIR);

  // Rule E: Every dynamic card file must use getCardPadding or CardFrame
  if (isDynamicFile && !content.includes('getCardPadding') && !content.includes('CardFrame')) {
    addViolation(file, 1, 'PADDING_HELPER', 'Dynamic card file must use getCardPadding() or <CardFrame> for density harmonization.');
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const ln = i + 1;

    // Rule A: Zero Nested Vertical Scroll in card bodies (outside portals/modals or explicit transaction lists)
    if (zeroNestedScroll && /\b(overflow-y-(?:auto|scroll)|overflow-auto|overflow-scroll)\b/.test(line)) {
      const tagCtx = lines.slice(Math.max(0, i - 10), Math.min(lines.length, i + 4)).join('\n');
      const isAllowedTxScroll =
        allowScrollableTxMonthList &&
        /data-allow-vertical-scroll=(?:"true"|\{[^}]*['"]true['"])/.test(tagCtx);
      if (!isInsidePortalOrModal(lines, i) && !isAllowedTxScroll) {
        addViolation(
          file,
          ln,
          'ZERO_NESTED_SCROLL',
          `Vertical scrolling inside a card body is forbidden: ${line.trim().slice(0, 100)}`
        );
      }
    }

    // Rule B: Mandatory createPortal for `fixed` overlays (required because .bento-card uses @container/card)
    if (requirePortal && /\bfixed\b/.test(line) && (/\binset-0\b/.test(line) || /\bz-50\b/.test(line))) {
      const lookback = lines.slice(Math.max(0, i - 18), i + 1).join('\n');
      if (!lookback.includes('createPortal')) {
        addViolation(
          file,
          ln,
          'PORTAL_REQUIRED',
          `position: fixed overlay inside a card file must be wrapped in createPortal(..., document.body) so @container/card does not trap it.`
        );
      }
    }

    // Rule C: No viewport multi-column grids inside card bodies (use @card-narrow / @card-std / @card-wide container queries instead)
    if (/\b(?:lg|xl|2xl):grid-cols-[23456]\b/.test(line)) {
      if (!isInsidePortalOrModal(lines, i)) {
        addViolation(
          file,
          ln,
          'CONTAINER_QUERY_GRID',
          `Use @card-narrow/@card-std/@card-wide container queries instead of viewport lg:/xl: multi-column grids inside cards: ${line.trim().slice(0, 100)}`
        );
      }
    }

    // Rule D: No mixed inline-flex + block label spans inside the same multi-column stat grid (Fixed Share bug)
    if (/\bgrid-cols-[2345]\b/.test(line)) {
      const block = lines.slice(i, Math.min(lines.length, i + 40)).join('\n');
      const hasInlineFlexLabel = /inline-flex[^"\n]*text-\[10px\]|text-\[10px\][^"\n]*inline-flex/.test(block);
      const hasBlockLabel = /<span[^>]*className="[^"]*\bblock\b[^"]*text-\[10px\]/.test(block);
      if (hasInlineFlexLabel && hasBlockLabel) {
        addViolation(
          file,
          ln,
          'UNIFORM_STAT_CELL_BOX',
          `Grid mixes inline-flex and block 10px labels (causes vertical baseline misalignment like the Fixed Share bug). Use <CardMetricStrip> or uniform flex-col cells.`
        );
      }
    }

    // Rule F: When CARD_DESIGN_RULES.statStrip.showDots === false, warn/flag raw divided stat strips with inline dots
    if (!statStripShowDots && /\bdivide-x\b/.test(line) && /\bgrid-cols-[2345]\b/.test(line)) {
      const block = lines.slice(i, Math.min(lines.length, i + 35)).join('\n');
      if (/w-(?:1\.5|2) h-(?:1\.5|2) rounded-full/.test(block) && !block.includes('CardMetricStrip')) {
        addViolation(
          file,
          ln,
          'STAT_STRIP_DOTS_RULE',
          `CARD_DESIGN_RULES.statStrip.showDots is false; migrate divided stat strip to <CardMetricStrip> instead of hardcoded dot indicators.`
        );
      }
    }
    // Rule H: When CARD_DESIGN_RULES.accountCard.showAvailableBalance === false, forbid Avail: labels on bank account cards
    if (
      !showAccountAvailableBalance &&
      /\bAvail:\s*\$/.test(line) &&
      !line.includes('availableCredit')
    ) {
      addViolation(
        file,
        ln,
        'ACCOUNT_CARD_NO_AVAILABLE_BALANCE',
        `CARD_DESIGN_RULES.accountCard.showAvailableBalance is false; bank account cards must not render "Avail: $..." labels.`
      );
    }

    // Rule I: When CARD_DESIGN_RULES.transactionTagging.forbidRowDetailPopup === true, forbid blocking Transaction Detail popups
    if (
      forbidTxRowDetailPopup &&
      /aria-label=["']Transaction Detail["']/.test(line)
    ) {
      addViolation(
        file,
        ln,
        'ZERO_POPUP_INLINE_TAGGING',
        `CARD_DESIGN_RULES.transactionTagging.forbidRowDetailPopup is true; use <InlineCategoryPillRail> inline morph instead of a blocking Transaction Detail popup.`
      );
    }

    // Rule J: When CARD_DESIGN_RULES.transactionTagging.zeroHorizontalScroll === true, forbid overflow-x-auto in InlineCategoryPillRail
    if (
      file === INLINE_PILL_RAIL_FILE &&
      /zeroHorizontalScroll:\s*true/.test(rulesSrc) &&
      /\boverflow-x-auto\b/.test(line)
    ) {
      addViolation(
        file,
        ln,
        'INLINE_TAGGING_NO_HSCROLL',
        `CARD_DESIGN_RULES.transactionTagging.zeroHorizontalScroll is true; InlineCategoryPillRail must use a responsive wrapping grid instead of overflow-x-auto.`
      );
    }

    // Rule K: When CARD_DESIGN_RULES.transactionList.forbidPaginationArrows === true, forbid page-stepping arrows on transaction lists
    if (
      forbidTxPaginationArrows &&
      /aria-label=["'](?:Previous|Next) (?:rental )?expenses page["']/.test(line)
    ) {
      addViolation(
        file,
        ln,
        'TX_LIST_NO_PAGINATION_ARROWS',
        `CARD_DESIGN_RULES.transactionList.forbidPaginationArrows is true; use a scrollable month container instead of pagination arrow buttons.`
      );
    }

    // Rule L: When CARD_DESIGN_RULES.graphControls.forbidAdHocSolidPill === true, forbid high-glare ad-hoc solid toggle pills
    if (
      forbidAdHocSolidTogglePill &&
      /\?\s*['"`][^'"`]*\bbg-emerald-500\s+text-black\b/.test(line) &&
      !isInsidePortalOrModal(lines, i)
    ) {
      addViolation(
        file,
        ln,
        'UNIFORM_GRAPH_CONTROLS',
        `CARD_DESIGN_RULES.graphControls.forbidAdHocSolidPill is true; use <SegmentedPillControl tone="..."> or <GraphToggleChip tone="..."> instead of ad-hoc solid bg-emerald-500 text-black toggle pills.`
      );
    }
    // Rule M: When CARD_DESIGN_RULES.mobile.forbidStretchedSankeyAspectRatio === true, forbid stretched preserveAspectRatio="none" on Sankey flow SVGs
    if (
      forbidStretchedSankeyAspectRatio &&
      rel.includes('Sankey') &&
      /preserveAspectRatio=["']none["']/.test(line)
    ) {
      addViolation(
        file,
        ln,
        'MOBILE_SANKEY_NO_STRETCH',
        `CARD_DESIGN_RULES.mobile.forbidStretchedSankeyAspectRatio is true; Sankey SVGs must use preserveAspectRatio="xMidYMid meet" instead of stretched preserveAspectRatio="none".`
      );
    }
    // Verify Sankey node bars keep ribbon-facing corners square (no <rect rx={...}> creating ribbon corner gaps)
    if (rel === 'src/components/dynamicCards/InflowOutflowSankeyCard.tsx' && /\brx=\{/.test(line)) {
      addViolation(
        file,
        ln,
        'SANKEY_FLUSH_BAR_JUNCTIONS',
        'Sankey node & hub bars must use flush ribbon-facing corners (makeSankeyNodeBarPath / sharp hub rect) rather than rounded <rect rx={...}>.'
      );
    }
  }
}

const sankeyCardPath = path.join(DYNAMIC_DIR, 'InflowOutflowSankeyCard.tsx');
if (fs.existsSync(sankeyCardPath) && !fs.readFileSync(sankeyCardPath, 'utf8').includes('makeSankeyNodeBarPath(')) {
  addViolation(
    sankeyCardPath,
    1,
    'SANKEY_FLUSH_BAR_JUNCTIONS',
    'InflowOutflowSankeyCard.tsx must use makeSankeyNodeBarPath() for flush ribbon-facing bar junctions.'
  );
}

// Rule G: Verify mobile single-column stack contract is wired in layoutConfig.ts & TabCardRenderer.tsx
if (mobileSingleColumn) {
  const layoutCfgPath = path.join(ROOT, 'src', 'layoutConfig.ts');
  const rendererPath = path.join(ROOT, 'src', 'components', 'TabCardRenderer.tsx');
  const layoutCfgSrc = fs.readFileSync(layoutCfgPath, 'utf8');
  const rendererSrc = fs.readFileSync(rendererPath, 'utf8');

  if (!layoutCfgSrc.includes('CARD_DESIGN_RULES.mobile.singleColumnStack')) {
    addViolation(
      layoutCfgPath,
      1,
      'MOBILE_SINGLE_COLUMN_CONTRACT',
      'getCardColSpanClass must guard mobile col-span-6 behind CARD_DESIGN_RULES.mobile.singleColumnStack.'
    );
  }
  if (!rendererSrc.includes('CARD_DESIGN_RULES.mobile.singleColumnStack')) {
    addViolation(
      rendererPath,
      1,
      'MOBILE_SINGLE_COLUMN_CONTRACT',
      'TabCardRenderer mobileTwoUpIndices must respect CARD_DESIGN_RULES.mobile.singleColumnStack.'
    );
  }
}

// Rule N: Verify spendingTrendChart contract is wired in SpendTrendOverlaysCard.tsx (or CardRegistry.tsx fallback)
const enableSpendTrendSpotlight = /enableLegendSpotlight:\s*true/.test(rulesSrc);
const hasProportionalBarGeometry = /barGeometry:\s*\{/.test(rulesSrc);
const spendTrendFile = path.join(DYNAMIC_DIR, 'SpendTrendOverlaysCard.tsx');
const spendRecentFile = path.join(DYNAMIC_DIR, 'SpendRecentExpensesCard.tsx');
const spendBreakdownFile = path.join(DYNAMIC_DIR, 'SpendCategoryBreakdownCard.tsx');
const readWithFallback = (primary, fallback) =>
  fs.existsSync(primary) ? { file: primary, src: fs.readFileSync(primary, 'utf8') } : { file: fallback, src: fs.readFileSync(fallback, 'utf8') };

if (enableSpendTrendSpotlight) {
  const trendTarget = readWithFallback(spendTrendFile, CARD_REGISTRY);
  if (!trendTarget.src.includes('CARD_DESIGN_RULES.spendingTrendChart')) {
    addViolation(
      trendTarget.file,
      1,
      'SPENDING_TREND_CHART_CONTRACT',
      'SpendTrendOverlaysCard must read topCategoryCount, excludedTopCategories, bar geometry, and spotlight fills from CARD_DESIGN_RULES.spendingTrendChart.'
    );
  }
}

// Rule O: Verify proportional bar radius scaling (`getBarSegmentRadiusPx`), unified `<CardSegmentedBar>` & `<CardProgressBar>`, and Nordic chartPalette
const hasChartPalette = /chartPalette:\s*\{/.test(rulesSrc);
if (hasProportionalBarGeometry) {
  const trendTarget = readWithFallback(spendTrendFile, CARD_REGISTRY);
  const spendCatTarget = readWithFallback(spendBreakdownFile, CARD_REGISTRY);
  const breakdownSrc = fs.readFileSync(CARD_BREAKDOWN_FILE, 'utf8');
  const primitivesFile = path.join(ROOT, 'src', 'components', 'cards', 'CardPrimitives.tsx');
  const primitivesSrc = fs.readFileSync(primitivesFile, 'utf8');
  const wealthStatFile = path.join(DYNAMIC_DIR, 'WealthStatTelemetryCard.tsx');
  const wealthStatSrc = fs.readFileSync(wealthStatFile, 'utf8');
  const overviewGroupedFile = path.join(DYNAMIC_DIR, 'OverviewGroupedCards.tsx');
  const overviewGroupedSrc = fs.readFileSync(overviewGroupedFile, 'utf8');
  const balanceCashFile = path.join(DYNAMIC_DIR, 'BalanceCashDynamicCards.tsx');
  const balanceCashSrc = fs.readFileSync(balanceCashFile, 'utf8');
  if (!trendTarget.src.includes('getBarSegmentRadiusPx')) {
    addViolation(
      trendTarget.file,
      1,
      'UNIFIED_BAR_RADIUS_SCALING',
      'Vertical bar charts in SpendTrendOverlaysCard/CardRegistry must compute proportional segment corner radii via getBarSegmentRadiusPx().'
    );
  }
  if (!primitivesSrc.includes('getBarSegmentRadiusPx') || !breakdownSrc.includes('CardSegmentedBar') || !wealthStatSrc.includes('CardSegmentedBar')) {
    addViolation(
      CARD_BREAKDOWN_FILE,
      1,
      'UNIFIED_BAR_RADIUS_SCALING',
      'Horizontal segmented bar cards (CardCategoryBreakdown, WealthStatTelemetryCard) must render via <CardSegmentedBar> backed by getBarSegmentRadiusPx().'
    );
  }
  if (
    !primitivesSrc.includes('export const CardProgressBar') ||
    !overviewGroupedSrc.includes('CardProgressBar') ||
    !balanceCashSrc.includes('CardProgressBar')
  ) {
    addViolation(
      primitivesFile,
      1,
      'UNIFIED_PROGRESS_BAR_CONTRACT',
      'Single-value progress/utilization meters (OverviewGroupedCards, BalanceCashDynamicCards, etc.) must render via <CardProgressBar> from CardPrimitives.tsx.'
    );
  }
  if (!spendCatTarget.src.includes('getPieSliceCornerRadiusPx') || !breakdownSrc.includes('getPieSliceCornerRadiusPx')) {
    addViolation(
      CARD_BREAKDOWN_FILE,
      1,
      'UNIFIED_PIE_CORNER_RADIUS',
      'Donut/pie charts in SpendCategoryBreakdownCard/CardRegistry and CardCategoryBreakdown.tsx must compute slice cornerRadius via getPieSliceCornerRadiusPx() from cardDesignRules.ts.'
    );
  }
  const zakatPath = path.join(DYNAMIC_DIR, 'ZakatCalculatorCards.tsx');
  const zakatSrc = fs.readFileSync(zakatPath, 'utf8');
  if (!spendCatTarget.src.includes('pf-donut-center-label') || !breakdownSrc.includes('pf-donut-center-label') || !zakatSrc.includes('pf-donut-center-label')) {
    addViolation(
      zakatPath,
      1,
      'DONUT_CENTER_MOBILE_CLEARANCE',
      'Donut center labels in SpendCategoryBreakdownCard/CardRegistry, CardCategoryBreakdown.tsx, and ZakatCalculatorCards.tsx must apply .pf-donut-center-label so mobile micro-font lifts never clip labels into the ring.'
    );
  }
  if (
    /promoteWealthTelemetryToPieAtMinHeight:\s*true/.test(rulesSrc) &&
    (!wealthStatSrc.includes('<CardCategoryBreakdown') ||
      !wealthStatSrc.includes('shouldRenderCategoryPieChart') ||
      !wealthStatSrc.includes('wealthTelemetryPieMinHeight') ||
      !breakdownSrc.includes('minPieHeight'))
  ) {
    addViolation(
      wealthStatFile,
      1,
      'WEALTH_TELEMETRY_PIE_PROMOTION',
      'CARD_DESIGN_RULES.categoryBreakdown.promoteWealthTelemetryToPieAtMinHeight is true; WealthStatTelemetryCard must promote H2–H4 breakdown views to <CardCategoryBreakdown minPieHeight={...}> via shouldRenderCategoryPieChart().'
    );
  }
  const assetsLiabFile = path.join(DYNAMIC_DIR, 'AssetsLiabilitiesBreakdownCards.tsx');
  const assetsLiabSrc = fs.readFileSync(assetsLiabFile, 'utf8');
  if (
    /assetsLiabilitiesPieMinHeight:\s*2/.test(rulesSrc) &&
    (!assetsLiabSrc.includes('assetsLiabilitiesPieMinHeight') ||
      !assetsLiabSrc.includes('minPieHeight') ||
      !assetsLiabSrc.includes('minPieCategories'))
  ) {
    addViolation(
      assetsLiabFile,
      1,
      'ASSETS_LIABILITIES_PIE_PROMOTION',
      'Total Assets and Total Liabilities in AssetsLiabilitiesBreakdownCards.tsx must promote H2–H4 breakdown views to <CardCategoryBreakdown minPieHeight={...} minPieCategories={...}> using assetsLiabilitiesPieMinHeight.'
    );
  }
  if (
    /tightLegendSubgrid:\s*true/.test(rulesSrc) &&
    (!breakdownSrc.includes('grid-cols-subgrid') ||
      !breakdownSrc.includes('CARD_DESIGN_RULES.categoryBreakdown.legendColumnGapClass'))
  ) {
    addViolation(
      CARD_BREAKDOWN_FILE,
      1,
      'TIGHT_LEGEND_SUBGRID',
      'CARD_DESIGN_RULES.categoryBreakdown.tightLegendSubgrid is true; CardCategoryBreakdown must align legend names and values using grid-cols-subgrid and CARD_DESIGN_RULES.categoryBreakdown.legendColumnGapClass.'
    );
  }
  const hasOwnerBadgeRule = /ownerBadge:\s*\{/.test(rulesSrc);
  if (hasOwnerBadgeRule) {
    const dynamicAccountFile = path.join(DYNAMIC_DIR, 'DynamicAccountCard.tsx');
    const dynamicAccountSrc = fs.readFileSync(dynamicAccountFile, 'utf8');
    if (!primitivesSrc.includes('export const OwnerBadge') || !dynamicAccountSrc.includes('<OwnerBadge')) {
      addViolation(
        dynamicAccountFile,
        1,
        'UNIFIED_OWNER_BADGE_CONTRACT',
        'Account ownership tags must render via Option D borderless <OwnerBadge> from CardPrimitives.tsx (CARD_DESIGN_RULES.ownerBadge).'
      );
    }
  }
}

// Rule P: Verify Unified Motion & Graphics Polish Contract (`CARD_DESIGN_RULES.motion`)
const hasMotionRules = /motion:\s*\{/.test(rulesSrc);
if (hasMotionRules) {
  const indexCssPath = path.join(ROOT, 'src', 'index.css');
  const indexCssSrc = fs.readFileSync(indexCssPath, 'utf8');
  const tabRendererPath = path.join(ROOT, 'src', 'components', 'TabCardRenderer.tsx');
  const tabRendererSrc = fs.readFileSync(tabRendererPath, 'utf8');
  const spendRecentTarget = readWithFallback(spendRecentFile, CARD_REGISTRY);
  const spendCatTarget = readWithFallback(spendBreakdownFile, CARD_REGISTRY);
  const breakdownSrc = fs.readFileSync(CARD_BREAKDOWN_FILE, 'utf8');
  const zakatPath = path.join(DYNAMIC_DIR, 'ZakatCalculatorCards.tsx');
  const zakatSrc = fs.readFileSync(zakatPath, 'utf8');
  const rentalTxPath = path.join(DYNAMIC_DIR, 'RentalTaggedExpensesCard.tsx');
  const rentalTxSrc = fs.readFileSync(rentalTxPath, 'utf8');
  const goalsPath = path.join(DYNAMIC_DIR, 'GoalsPlanningCards.tsx');
  const goalsSrc = fs.readFileSync(goalsPath, 'utf8');
  const sidebarPath = path.join(ROOT, 'src', 'components', 'DesktopSidebar.tsx');
  const sidebarSrc = fs.readFileSync(sidebarPath, 'utf8');
  const historyCardPath = path.join(DYNAMIC_DIR, 'AccountHistoryDeepDiveCard.tsx');
  const historyCardSrc = fs.readFileSync(historyCardPath, 'utf8');
  const overviewDynPath = path.join(DYNAMIC_DIR, 'OverviewDynamicCards.tsx');
  const overviewDynSrc = fs.readFileSync(overviewDynPath, 'utf8');

  if (/cardHoverLiftPx:\s*0/.test(rulesSrc) && /\.bento-card[^{]*:hover\s*\{[^}]*translateY\(-/.test(indexCssSrc)) {
    addViolation(
      indexCssPath,
      1,
      'GROUNDED_CARD_HOVER',
      'CARD_DESIGN_RULES.motion.cardHoverLiftPx is 0: passive .bento-card:hover must not apply vertical translateY jumps.'
    );
  }
  if (/useScrollEdgeFadeMasks:\s*true/.test(rulesSrc) && (!spendRecentTarget.src.includes('pf-scroll-fade-y') || !rentalTxSrc.includes('pf-scroll-fade-y'))) {
    addViolation(
      spendRecentTarget.file,
      1,
      'SCROLL_EDGE_FADE_MASK',
      'Scrollable monthly transaction list cards (SpendRecentExpensesCard/CardRegistry, RentalTaggedExpensesCard) must apply .pf-scroll-fade-y + useScrollEdgeMask().'
    );
  }
  if (/useShimmerSkeletons:\s*true/.test(rulesSrc) && /CardLazyFallback[\s\S]{0,220}animate-pulse/.test(tabRendererSrc)) {
    addViolation(
      tabRendererPath,
      65,
      'SHIMMER_SKELETON_CONTRACT',
      'CardLazyFallback must use directional .skeleton-shimmer blocks instead of generic animate-pulse.'
    );
  }
  if (/smoothDonutSliceHover:\s*true/.test(rulesSrc) && (!spendCatTarget.src.includes('pf-donut-slice') || !breakdownSrc.includes('pf-donut-slice') || !zakatSrc.includes('pf-donut-slice'))) {
    addViolation(
      CARD_BREAKDOWN_FILE,
      1,
      'SMOOTH_DONUT_RADIAL_HOVER',
      'All donut charts (SpendCategoryBreakdownCard/CardRegistry, CardCategoryBreakdown, ZakatCalculatorCards) must use .pf-donut-slice GPU radial scaling instead of 1-frame SVG outerRadius snaps.'
    );
  }
  if (/useCustomRangeSliders:\s*true/.test(rulesSrc) && (!goalsSrc.includes('pf-range-slider') || !indexCssSrc.includes('.pf-range-slider'))) {
    addViolation(
      goalsPath,
      1,
      'CUSTOM_RANGE_SLIDER_CONTRACT',
      'Range sliders (GoalsPlanningCards) must use the unified .pf-range-slider filled-track primitive.'
    );
  }
  if (/enableCollapsedRailTooltips:\s*true/.test(rulesSrc) && (!sidebarSrc.includes('createPortal') || !sidebarSrc.includes('data-pf-rail-tooltip'))) {
    addViolation(
      sidebarPath,
      1,
      'COLLAPSED_RAIL_PORTAL_TOOLTIP',
      'DesktopSidebar icon-rail tooltips must render via createPortal with data-pf-rail-tooltip="true".'
    );
  }
  if (/isolateCardPaint:\s*true/.test(rulesSrc)) {
    if (!/\.bento-card\s*\{[^}]*contain:\s*layout\s+style/.test(indexCssSrc)) {
      addViolation(
        indexCssPath,
        1,
        'CARD_PAINT_CONTAINMENT',
        '.bento-card must declare contain: layout style for per-card repaint isolation.'
      );
    }
    const undebouncedResp = goalsSrc.match(/<ResponsiveContainer(?![^>]*debounce=)[^>]*>/g);
    if (undebouncedResp && undebouncedResp.length > 0) {
      addViolation(
        goalsPath,
        1,
        'CHART_RESIZE_DEBOUNCE',
        'All Recharts <ResponsiveContainer> instances in GoalsPlanningCards.tsx must declare debounce={60}.'
      );
    }
  }
  if (/forbidMovingTooltipBackdropBlur:\s*true/.test(rulesSrc)) {
    if (/backdropFilter:\s*['"]blur\(/.test(historyCardSrc)) {
      addViolation(
        historyCardPath,
        1,
        'NO_MOVING_TOOLTIP_BLUR',
        'Cursor-tracking Recharts tooltips in AccountHistoryDeepDiveCard.tsx must not use backdropFilter blur.'
      );
    }
    if (/custom-chart-tooltip[^>]*backdrop-blur/.test(overviewDynSrc)) {
      addViolation(
        overviewDynPath,
        1,
        'NO_MOVING_TOOLTIP_BLUR',
        'Cursor-tracking CustomTooltip in OverviewDynamicCards.tsx must not use backdrop-blur.'
      );
    }
  }
}

// Rule Q: Verify Unified Area & Sparkline Charts (`CARD_DESIGN_RULES.areaChart` — Option D Minimalist Nordic Hairline)
const hasAreaChartRules = /areaChart:\s*\{/.test(rulesSrc);
if (hasAreaChartRules) {
  const areaFiles = [
    { name: 'WealthStatTelemetryCard.tsx', requireTimeframes: true, requireRechartsPrimitives: false },
    { name: 'TrendChartCards.tsx', requireTimeframes: true, requireRechartsPrimitives: true },
    { name: 'AccountHistoryDeepDiveCard.tsx', requireTimeframes: true, requireRechartsPrimitives: true },
    { name: 'AssetsLiabilitiesBreakdownCards.tsx', requireTimeframes: false, requireRechartsPrimitives: true },
    { name: 'MonthlyBurnRateCard.tsx', requireTimeframes: false, requireRechartsPrimitives: true },
    { name: 'OverviewDynamicCards.tsx', requireTimeframes: false, requireRechartsPrimitives: true },
    { name: 'RentalPropertyCards.tsx', requireTimeframes: false, requireRechartsPrimitives: true },
    { name: 'GoalsPlanningCards.tsx', requireTimeframes: false, requireRechartsPrimitives: true },
  ];
  for (const spec of areaFiles) {
    const filePath = path.join(DYNAMIC_DIR, spec.name);
    const src = fs.readFileSync(filePath, 'utf8');
    if (!src.includes('CARD_DESIGN_RULES.areaChart')) {
      addViolation(
        filePath,
        1,
        'NORDIC_AREA_CHART_CONTRACT',
        `${spec.name} must read stroke widths and gradient wash opacities from CARD_DESIGN_RULES.areaChart.`
      );
    }
    if (spec.requireTimeframes && !src.includes('STANDARD_TREND_TIMEFRAME_OPTIONS')) {
      addViolation(
        filePath,
        1,
        'UNIFORM_TREND_TIMEFRAMES',
        `${spec.name} must use STANDARD_TREND_TIMEFRAME_OPTIONS (3M | 6M | YTD | 1Y) from cardDesignRules.ts.`
      );
    }
    if (spec.requireRechartsPrimitives && (!src.includes('getNordicActiveDot') || !src.includes('ChartEdgeMinMaxTicks'))) {
      addViolation(
        filePath,
        1,
        'NORDIC_AREA_CHART_PRIMITIVES',
        `${spec.name} must render area/line charts with getNordicActiveDot() and <ChartEdgeMinMaxTicks>.`
      );
    }
    if (
      spec.requireRechartsPrimitives &&
      (!src.includes('NORDIC_AREA_CHART_MARGIN') ||
        !src.includes('NORDIC_AREA_YAXIS_PADDING') ||
        /margin=\{\{\s*top:\s*8,\s*right:\s*2\b/.test(src))
    ) {
      addViolation(
        filePath,
        1,
        'NORDIC_AREA_HEADROOM_MARGIN',
        `${spec.name} must use NORDIC_AREA_CHART_MARGIN (22px top headroom) and NORDIC_AREA_YAXIS_PADDING instead of legacy top: 8 margins.`
      );
    }
    if (/activeDot=\{\{[^}]*#09090B/i.test(src)) {
      addViolation(
        filePath,
        1,
        'NO_HARDCODED_ACTIVE_DOT_FILL',
        `${spec.name} must not hardcode dark #09090B in activeDot; use getNordicActiveDot().`
      );
    }
  }

  const inlineHeroDeltaPlacement = /deltaPlacement:\s*['"]inline-hero['"]/.test(rulesSrc);
  if (inlineHeroDeltaPlacement) {
    const primitivesPath = path.join(ROOT, 'src', 'components', 'cards', 'CardPrimitives.tsx');
    const primitivesSrc = fs.readFileSync(primitivesPath, 'utf8');
    if (
      !primitivesSrc.includes('export const ChartPeriodDelta') ||
      !primitivesSrc.includes('data-chart-period-delta') ||
      !primitivesSrc.includes('--pf-pos-ink') ||
      !primitivesSrc.includes('--pf-neg-ink')
    ) {
      addViolation(
        primitivesPath,
        1,
        'CHART_PERIOD_DELTA_PRIMITIVE',
        'CardPrimitives.tsx must export ChartPeriodDelta with data-chart-period-delta and Nordic --pf-pos-ink / --pf-neg-ink tokens.'
      );
    }

    for (const deltaCardFile of [
      'TrendChartCards.tsx',
      'AccountHistoryDeepDiveCard.tsx',
      'WealthStatTelemetryCard.tsx',
      'AssetsLiabilitiesBreakdownCards.tsx',
      'MonthlyBurnRateCard.tsx',
    ]) {
      const targetPath = path.join(DYNAMIC_DIR, deltaCardFile);
      const targetSrc = fs.readFileSync(targetPath, 'utf8');
      if (!targetSrc.includes('<ChartPeriodDelta') || !targetSrc.includes('data-chart-delta-placement')) {
        addViolation(
          targetPath,
          1,
          'INLINE_HERO_DELTA_PLACEMENT',
          `${deltaCardFile} must anchor period deltas inline beside the Band 2 hero balance using <ChartPeriodDelta> and data-chart-delta-placement.`
        );
      }
    }

    const histPath = path.join(DYNAMIC_DIR, 'AccountHistoryDeepDiveCard.tsx');
    const histSrc = fs.readFileSync(histPath, 'utf8');
    if (
      histSrc.includes('getKpiAmountOffsetClass(layoutDensity), "flex items-baseline justify-between') ||
      /isPositiveChange\s*\?\s*["']text-emerald-400["']/.test(histSrc)
    ) {
      addViolation(
        histPath,
        675,
        'INLINE_HERO_DELTA_PLACEMENT',
        'AccountHistoryDeepDiveCard.tsx H3/H4 period deltas must sit inline beside the hero balance via <ChartPeriodDelta> rather than justify-between or hardcoded text-emerald-400.'
      );
    }

    const assetsLiabPath = path.join(DYNAMIC_DIR, 'AssetsLiabilitiesBreakdownCards.tsx');
    const assetsLiabSrc = fs.readFileSync(assetsLiabPath, 'utf8');
    if (/bg-emerald-500\/10\s+text-emerald-400[\s\S]{0,160}totalGainPct/.test(assetsLiabSrc)) {
      addViolation(
        assetsLiabPath,
        920,
        'INLINE_HERO_DELTA_PLACEMENT',
        'NetWorthProjectionCard must render projected gain inline via <ChartPeriodDelta> instead of legacy bordered bg-emerald-500/10 pills.'
      );
    }

    const overviewDynPath = path.join(DYNAMIC_DIR, 'OverviewDynamicCards.tsx');
    const overviewDynSrc = fs.readFileSync(overviewDynPath, 'utf8');
    if (!overviewDynSrc.includes('data-chart-delta-placement')) {
      addViolation(
        overviewDynPath,
        382,
        'INLINE_HERO_DELTA_PLACEMENT',
        'OverviewDynamicCards.tsx H3/H4 Budget Pacing area chart must anchor its remaining allowance readout inline on the left via data-chart-delta-placement.'
      );
    }

    const nwProjSlice = assetsLiabSrc.slice(assetsLiabSrc.indexOf('export const NetWorthProjectionCard'));
    if (
      !nwProjSlice.includes('<CurrencyDisplay') ||
      !nwProjSlice.includes('getKpiHeroSizeClass') ||
      !nwProjSlice.includes('<SegmentedPillControl') ||
      /bg-\[#18181B\]|bg-zinc-800/.test(nwProjSlice)
    ) {
      addViolation(
        assetsLiabPath,
        898,
        'UNIFORM_GRAPH_CARD_SHELL',
        'NetWorthProjectionCard must use a 26px <CurrencyDisplay> hero, <SegmentedPillControl> tuning controls, and semantic --pf-* surfaces without dark-only bg-[#18181B]/bg-zinc-800 classes.'
      );
    }
  }

  const requireTightYDomain = /requireTightYDomainWithEdgeTicks:\s*true/.test(rulesSrc);
  if (requireTightYDomain) {
    if (!rulesSrc.includes('export function computeAreaYDomain')) {
      addViolation(
        RULES_FILE,
        850,
        'TIGHT_AREA_Y_DOMAIN_HELPER',
        'src/cardDesignRules.ts must export computeAreaYDomain() when requireTightYDomainWithEdgeTicks is true.'
      );
    }

    for (const domainFile of [
      'AssetsLiabilitiesBreakdownCards.tsx',
      'TrendChartCards.tsx',
      'AccountHistoryDeepDiveCard.tsx',
      'MonthlyBurnRateCard.tsx',
      'RentalPropertyCards.tsx',
      'GoalsPlanningCards.tsx',
    ]) {
      const fpath = path.join(DYNAMIC_DIR, domainFile);
      const fsrc = fs.readFileSync(fpath, 'utf8');
      if (!fsrc.includes('computeAreaYDomain(')) {
        addViolation(
          fpath,
          1,
          'TIGHT_AREA_Y_DOMAIN',
          `${domainFile} must bind tight Y-axis domains using computeAreaYDomain() on area/projection charts.`
        );
      }
    }

    for (const spec of areaFiles) {
      const fpath = path.join(DYNAMIC_DIR, spec.name);
      const fLines = fs.readFileSync(fpath, 'utf8').split('\n');
      for (let li = 0; li < fLines.length; li++) {
        const line = fLines[li];
        if (line.includes('<YAxis') && line.includes('NORDIC_AREA_YAXIS_PADDING') && !/\bdomain=/.test(line)) {
          addViolation(
            fpath,
            li + 1,
            'EXPLICIT_YAXIS_DOMAIN_REQUIRED',
            `${spec.name} <YAxis hide padding={NORDIC_AREA_YAXIS_PADDING} /> must declare an explicit domain={...} so curves align with <ChartEdgeMinMaxTicks>.`
          );
        }
      }
    }
  }

  for (const iconGraphFile of ['RentalPropertyCards.tsx', 'OverviewDynamicCards.tsx', 'InvestSpendIncomeCards.tsx', 'MonthlyBurnRateCard.tsx']) {
    const fpath = path.join(DYNAMIC_DIR, iconGraphFile);
    const fsrc = fs.readFileSync(fpath, 'utf8');
    if (!fsrc.includes('<CardIconBadge')) {
      addViolation(
        fpath,
        1,
        'UNIFORM_GRAPH_ICON_BADGE',
        `${iconGraphFile} graph cards must render monochrome <CardIconBadge> headers.`
      );
    }
  }

  for (const barGridFile of ['TrendChartCards.tsx', 'OverviewDynamicCards.tsx']) {
    const fpath = path.join(DYNAMIC_DIR, barGridFile);
    const fsrc = fs.readFileSync(fpath, 'utf8');
    if (!fsrc.includes('UNIFIED_CHART_GRID_PROPS')) {
      addViolation(
        fpath,
        1,
        'UNIFIED_BARCHART_GRIDLINES',
        `${barGridFile} BarCharts must use <CartesianGrid {...UNIFIED_CHART_GRID_PROPS} />.`
      );
    }
  }
}

// Rule R: Verify Uniform Single-Tier Typography & Semantic H2 Header Contract (`CARD_DESIGN_RULES.typography`, `CARD_DESIGN_RULES.header`)
const hasTypographyScaleRule = /typography:\s*\{/.test(rulesSrc);
const isUniformHeroScale = /mode:\s*'uniform-hero-scale'/.test(rulesSrc);
if (hasTypographyScaleRule) {
  const dynamicAccountFile = path.join(DYNAMIC_DIR, 'DynamicAccountCard.tsx');
  const dynamicAccountSrc = fs.readFileSync(dynamicAccountFile, 'utf8');
  const indexCssPath = path.join(ROOT, 'src', 'index.css');
  const indexCssSrc = fs.readFileSync(indexCssPath, 'utf8');
  const historyCardPath = path.join(DYNAMIC_DIR, 'AccountHistoryDeepDiveCard.tsx');
  const historyCardSrc = fs.readFileSync(historyCardPath, 'utf8');
  const trendChartPath = path.join(DYNAMIC_DIR, 'TrendChartCards.tsx');
  const trendChartSrc = fs.readFileSync(trendChartPath, 'utf8');
  const layoutCfgPath = path.join(ROOT, 'src', 'layoutConfig.ts');
  const layoutCfgSrc = fs.readFileSync(layoutCfgPath, 'utf8');

  if (/forbidFooterDrivenSizeJump:\s*true/.test(rulesSrc) && /standalone\s*:/.test(dynamicAccountSrc)) {
    addViolation(
      dynamicAccountFile,
      1,
      'NO_FOOTER_DRIVEN_VALUE_SIZE_JUMP',
      'DynamicAccountCard.tsx must lock all account values to 26px and never toggle `standalone:` based on footer presence.'
    );
  }
  if (!isUniformHeroScale || /summaryMobilePx:\s*30/.test(rulesSrc) || /summaryDesktopPx:\s*32/.test(rulesSrc)) {
    addViolation(
      RULES_FILE,
      110,
      'UNIFORM_HERO_TYPOGRAPHY_CONTRACT',
      'CARD_DESIGN_RULES.typography must lock mode to "uniform-hero-scale" at 26px across summary, account, and trend cards.'
    );
  }
  if (!/export function getKpiHeroSizeClass[\s\S]*?return CARD_DESIGN_RULES\.typography\.heroSizeClass/.test(layoutCfgSrc)) {
    addViolation(
      layoutCfgPath,
      62,
      'UNIFORM_HERO_TYPOGRAPHY_CONTRACT',
      'getKpiHeroSizeClass() in layoutConfig.ts must always return CARD_DESIGN_RULES.typography.heroSizeClass.'
    );
  }
  if (/@media \(max-width: 639px\)[\s\S]{0,900}\.bento-card h2\.text-xs/.test(indexCssSrc)) {
    addViolation(
      indexCssPath,
      1410,
      'UNIFORM_MOBILE_H2_RULE',
      'src/index.css under @media (max-width: 639px) must style `.bento-card h2` universally rather than gating on specific Tailwind class selectors.'
    );
  }
  if (historyCardSrc.includes('text-base @card-std:text-xl') || historyCardSrc.includes('text-lg sm:text-xl md:text-2xl')) {
    addViolation(
      historyCardPath,
      635,
      'UNIFORM_HERO_TYPOGRAPHY_CONTRACT',
      'AccountHistoryDeepDiveCard.tsx must use getKpiHeroSizeClass() across H1–H4 instead of hardcoded H1/H2 hero font overrides.'
    );
  }
  if (!trendChartSrc.includes('<CurrencyDisplay') || !trendChartSrc.includes('getKpiHeroSizeClass') || /`Total:\s*\$/.test(trendChartSrc)) {
    addViolation(
      trendChartPath,
      1,
      'UNIFORM_TREND_CARD_HERO_AMOUNT',
      'TrendChartCards.tsx must display portfolio totals using uniform 26px <CurrencyDisplay> (getKpiHeroSizeClass) instead of text-xs Total subtitles.'
    );
  }
  for (const fname of fs.readdirSync(DYNAMIC_DIR).filter(f => f.endsWith('.tsx')).map(f => path.join(DYNAMIC_DIR, f)).concat([CARD_REGISTRY])) {
    const fLines = fs.readFileSync(fname, 'utf8').split('\n');
    for (let li = 0; li < fLines.length; li++) {
      if (
        /<span[^>]*className=.*?(?:text-\[11px\]\s+sm:text-xs\s+md:text-sm|text-xs\s+md:text-sm\s+font-(?:medium|semibold))/.test(fLines[li]) &&
        !isInsidePortalOrModal(fLines, li)
      ) {
        addViolation(
          fname,
          li + 1,
          'SEMANTIC_CARD_H2_TITLE',
          'Card headers must render <h2 className={getCardHeaderTitleClass(...)}> instead of legacy responsive <span> card title styling.'
        );
      }
    }
  }
}

// Rule S: Verify top-right timeframe placement (`CARD_DESIGN_RULES.graphControls.timeframePlacement`), semantic h2 titles, and compact portaled account picker
if (topRightTimeframePlacement) {
  const topRightFiles = [
    'TrendChartCards.tsx',
    'AccountHistoryDeepDiveCard.tsx',
    'InflowOutflowSankeyCard.tsx',
    'AssetsLiabilitiesBreakdownCards.tsx',
    'MonthlyBurnRateCard.tsx',
  ];
  for (const fname of topRightFiles) {
    const fpath = path.join(DYNAMIC_DIR, fname);
    const fsrc = fs.readFileSync(fpath, 'utf8');
    if (/flex-col\s+@card-wide:flex-row/.test(fsrc) || /self-start\s+@card-wide:self-center/.test(fsrc)) {
      addViolation(
        fpath,
        1,
        'TOP_RIGHT_TIMEFRAME_PLACEMENT',
        `${fname} must keep chart timeframe/year controls pinned at Row 1 top-right instead of dropping below the title via flex-col @card-wide:flex-row.`
      );
    }
  }

  const historyPath = path.join(DYNAMIC_DIR, 'AccountHistoryDeepDiveCard.tsx');
  const historySrc = fs.readFileSync(historyPath, 'utf8');
  if (requireSemanticH2Title && (!historySrc.includes('<h2') || !historySrc.includes('getCardHeaderTitleClass'))) {
    addViolation(
      historyPath,
      1,
      'SEMANTIC_CARD_H2_TITLE',
      'AccountHistoryDeepDiveCard.tsx must render its card title as a semantic <h2> with getCardHeaderTitleClass().'
    );
  }
  if (!historySrc.includes('maxInlineSelectWidthPx') || !historySrc.includes('createPortal') || /<select\b/.test(historySrc)) {
    addViolation(
      historyPath,
      1,
      'COMPACT_PORTALED_ACCOUNT_PICKER',
      'AccountHistoryDeepDiveCard.tsx must use a compact portaled account picker capped by maxInlineSelectWidthPx instead of an uncapped native <select>.'
    );
  }
}

// Rule T: Verify Option B G2 Squircle & Full-Capsule Radius Contract (`CARD_DESIGN_RULES.radius`)
const hasRadiusRules = /radius:\s*\{/.test(rulesSrc);
const expectedCardRadiusPx = Number(rulesSrc.match(/cardPx:\s*(\d+)/)?.[1] || 16);
const expectedG2CardRadiusPx = Number(rulesSrc.match(/g2CardPx:\s*(\d+)/)?.[1] || 28);
const symmetricCardPadding = /symmetricCardPadding:\s*true/.test(rulesSrc);
if (hasRadiusRules) {
  const indexCssPath = path.join(ROOT, 'src', 'index.css');
  const indexCssSrc = fs.readFileSync(indexCssPath, 'utf8');
  const tabRendererPath = path.join(ROOT, 'src', 'components', 'TabCardRenderer.tsx');
  const tabRendererSrc = fs.readFileSync(tabRendererPath, 'utf8');
  const segCtrlPath = path.join(ROOT, 'src', 'components', 'SegmentedPillControl.tsx');
  const segCtrlSrc = fs.readFileSync(segCtrlPath, 'utf8');
  const primitivesPath = path.join(ROOT, 'src', 'components', 'cards', 'CardPrimitives.tsx');
  const primitivesSrc = fs.readFileSync(primitivesPath, 'utf8');
  const historyPath = path.join(DYNAMIC_DIR, 'AccountHistoryDeepDiveCard.tsx');
  const historySrc = fs.readFileSync(historyPath, 'utf8');
  const layoutCfgPath = path.join(ROOT, 'src', 'layoutConfig.ts');
  const layoutCfgSrc = fs.readFileSync(layoutCfgPath, 'utf8');

  if (!new RegExp(`--pf-radius-card:\\s*${expectedCardRadiusPx}px;`).test(indexCssSrc)) {
    addViolation(
      indexCssPath,
      1,
      'CARD_CAPSULE_RADIUS_CONTRACT',
      `src/index.css must declare base fallback --pf-radius-card: ${expectedCardRadiusPx}px; matching CARD_DESIGN_RULES.radius.cardPx.`
    );
  }
  const g2SupportBlock = indexCssSrc.match(/@supports\s*\(\s*corner-shape:\s*squircle\s*\)\s*\{[\s\S]*?\n\}/)?.[0] || '';
  if (
    !g2SupportBlock ||
    !new RegExp(`--pf-radius-card:\\s*${expectedG2CardRadiusPx}px;`).test(g2SupportBlock) ||
    !/corner-shape:\s*squircle;/.test(g2SupportBlock) ||
    !/\.rounded-full[\s\S]*corner-shape:\s*round/.test(g2SupportBlock)
  ) {
    addViolation(
      indexCssPath,
      1,
      'G2_SQUIRCLE_PROGRESSIVE_ENHANCEMENT',
      `src/index.css must declare @supports (corner-shape: squircle) with --pf-radius-card: ${expectedG2CardRadiusPx}px;, corner-shape: squircle;, and .rounded-full { corner-shape: round }.`
    );
  }
  if (!tabRendererSrc.includes('rounded-[var(--pf-radius-card)]') || /bento-card[^"\n]*rounded-\[10px\]/.test(tabRendererSrc)) {
    addViolation(
      tabRendererPath,
      1,
      'CARD_CAPSULE_RADIUS_CONTRACT',
      'TabCardRenderer.tsx must style .bento-card with rounded-[var(--pf-radius-card)] instead of hardcoded rounded-[10px].'
    );
  }
  if (!segCtrlSrc.includes('rounded-full') || /rounded-\[(?:6|8)px\]/.test(segCtrlSrc)) {
    addViolation(
      segCtrlPath,
      1,
      'CARD_CAPSULE_RADIUS_CONTRACT',
      'SegmentedPillControl.tsx and GraphToggleChip must use rounded-full capsule corners.'
    );
  }
  const ownerBadgeBlock = primitivesSrc.slice(primitivesSrc.indexOf('export const OwnerBadge'));
  if (!ownerBadgeBlock.includes('rounded-full') || /rounded-\[(?:6|7)px\]/.test(ownerBadgeBlock.slice(0, 900))) {
    addViolation(
      primitivesPath,
      1,
      'CARD_CAPSULE_RADIUS_CONTRACT',
      'OwnerBadge in CardPrimitives.tsx must use rounded-full borderless capsule corners.'
    );
  }
  const triggerBlock = historySrc.slice(
    historySrc.indexOf('const accountPickerTrigger'),
    historySrc.indexOf('const accountPickerTrigger') + 700
  );
  if (
    !triggerBlock.includes('rounded-full') ||
    !historySrc.includes('rounded-[var(--pf-radius-menu)]') ||
    !historySrc.includes('rounded-[var(--pf-radius-sm)]')
  ) {
    addViolation(
      historyPath,
      1,
      'CARD_CAPSULE_RADIUS_CONTRACT',
      'AccountHistoryDeepDiveCard.tsx must use rounded-full on accountPickerTrigger, rounded-[var(--pf-radius-menu)] on its portaled popover menu, and rounded-[var(--pf-radius-sm)] on option rows.'
    );
  }
  if (symmetricCardPadding) {
    const padFnMatch = layoutCfgSrc.match(/export function getCardPadding[\s\S]*?\n\}/)?.[0] || '';
    if (!padFnMatch.includes("'p-3.5'") || /sm:px-5\s+sm:pt-3\.5/.test(padFnMatch)) {
      addViolation(
        layoutCfgPath,
        24,
        'SYMMETRIC_CARD_PADDING',
        'CARD_DESIGN_RULES.radius.symmetricCardPadding is true: getCardPadding must return symmetric p-3.5 for default comfortable density without asymmetric sm:px-5 sm:pt-3.5 splits.'
      );
    }
  }
}

// Rule U: Verify Dynamic Historical Lookback Contract (`CARD_DESIGN_RULES.dynamicLookback`)
const hasDynamicLookbackRule = /dynamicLookback:\s*\{/.test(rulesSrc);
if (hasDynamicLookbackRule) {
  const dynamicLookbackTargets = [
    path.join(DYNAMIC_DIR, 'InflowOutflowSankeyCard.tsx'),
    path.join(DYNAMIC_DIR, 'MonthlyBurnRateCard.tsx'),
    path.join(DYNAMIC_DIR, 'BalanceCashDynamicCards.tsx'),
    path.join(DYNAMIC_DIR, 'TrendChartCards.tsx'),
    path.join(DYNAMIC_DIR, 'AccountHistoryDeepDiveCard.tsx'),
    path.join(DYNAMIC_DIR, 'WealthStatTelemetryCard.tsx'),
    CARD_REGISTRY,
  ];
  for (const targetFile of dynamicLookbackTargets) {
    const src = fs.readFileSync(targetFile, 'utf8');
    const usesDynamicHelper =
      src.includes('historyWindowUtils') ||
      src.includes('getDynamicTrendTimeframeOptions') ||
      src.includes('getDynamicLookbackPillOptions');
    if (!usesDynamicHelper) {
      addViolation(
        targetFile,
        1,
        'DYNAMIC_LOOKBACK_CONTRACT',
        `${path.relative(ROOT, targetFile)} must integrate historyWindowUtils / getDynamicTrendTimeframeOptions / getDynamicLookbackPillOptions per CARD_DESIGN_RULES.dynamicLookback.`
      );
    }
  }

  const sankeyFile = path.join(DYNAMIC_DIR, 'InflowOutflowSankeyCard.tsx');
  const sankeySrc = fs.readFileSync(sankeyFile, 'utf8');
  if (sankeySrc.includes("label: '12M Avg'") || sankeySrc.includes("label: '12M Total'")) {
    addViolation(
      sankeyFile,
      1,
      'NO_HARDCODED_12M_LABELS',
      'InflowOutflowSankeyCard.tsx must not hardcode static 12M Avg / 12M Total pill labels.'
    );
  }

  const burnCardFile = path.join(DYNAMIC_DIR, 'MonthlyBurnRateCard.tsx');
  const burnCardSrc = fs.readFileSync(burnCardFile, 'utf8');
  if (burnCardSrc.includes('<span>12M Avg</span>') || burnCardSrc.includes("'Monthly Burn Rate (12M)'")) {
    addViolation(
      burnCardFile,
      1,
      'NO_HARDCODED_12M_LABELS',
      'MonthlyBurnRateCard.tsx must not hardcode static 12M Avg or Monthly Burn Rate (12M) labels.'
    );
  }
  if (
    !burnCardSrc.includes('<CardCategoryBreakdown') ||
    !burnCardSrc.includes('<CardFooter') ||
    !burnCardSrc.includes('<CardMetricStrip') ||
    /bg-\[#18181B\]|border-\[#27272A\]|text-rose-400/.test(burnCardSrc)
  ) {
    addViolation(
      burnCardFile,
      1,
      'BURN_RATE_DUAL_MODE_CONTRACT',
      'MonthlyBurnRateCard.tsx must use <CardCategoryBreakdown>, <CardFooter>, and <CardMetricStrip> with semantic --pf-* tokens (zero hardcoded #18181B/#27272A/text-rose-400 regressions).'
    );
  }

  const balCashFile = path.join(DYNAMIC_DIR, 'BalanceCashDynamicCards.tsx');
  const balCashSrc = fs.readFileSync(balCashFile, 'utf8');
  if (
    balCashSrc.includes('1-yr avg burn') ||
    balCashSrc.includes('1-Year Monthly Avg') ||
    balCashSrc.includes('Trailing 1-year monthly avg')
  ) {
    addViolation(
      balCashFile,
      1,
      'NO_HARDCODED_12M_LABELS',
      'BalanceCashDynamicCards.tsx must not hardcode static 1-yr / 1-Year Monthly Avg strings on burn/runway cards.'
    );
  }
}

// Rule V: Verify Per-Graph Color Customization Contract (`CARD_DESIGN_RULES.chartPalette.graphColorCustomization`)
const hasGraphColorCustomization = /graphColorCustomization:\s*\{[\s\S]*?enabledInEditMode:\s*true/.test(rulesSrc);
if (hasGraphColorCustomization) {
  const colorUtilsPath = path.join(ROOT, 'src', 'lib', 'chartColorUtils.tsx');
  if (!fs.existsSync(colorUtilsPath)) {
    addViolation(
      RULES_FILE,
      1,
      'GRAPH_COLOR_CUSTOMIZATION',
      'CARD_DESIGN_RULES.chartPalette.graphColorCustomization is enabled, so src/lib/chartColorUtils.tsx must exist.'
    );
  } else {
    const colorUtilsSrc = fs.readFileSync(colorUtilsPath, 'utf8');
    const requiredUtilsTokens = [
      'createPortal(',
      'rounded-[var(--pf-radius-menu)]',
      'rounded-full',
      'finance_chart_colors',
      '/api/account-settings',
    ];
    for (const token of requiredUtilsTokens) {
      if (!colorUtilsSrc.includes(token)) {
        addViolation(
          colorUtilsPath,
          1,
          'GRAPH_COLOR_CUSTOMIZATION',
          `chartColorUtils.tsx must include "${token}" for portaled G2 popover and persistent color sync.`
        );
      }
    }
  }

  const themeCssPath = path.join(ROOT, 'src', 'index.css');
  const themeCssSrc = fs.readFileSync(themeCssPath, 'utf8');
  const chartColorTokens = [
    '--pf-chart-emerald',
    '--pf-chart-blue',
    '--pf-chart-indigo',
    '--pf-chart-purple',
    '--pf-chart-cyan',
    '--pf-chart-teal',
    '--pf-chart-ochre',
    '--pf-chart-coral',
  ];
  for (const cssVar of chartColorTokens) {
    const matches = themeCssSrc.match(new RegExp(`${cssVar}\\s*:`, 'g')) || [];
    if (matches.length < 2) {
      addViolation(
        themeCssPath,
        1,
        'GRAPH_COLOR_CUSTOMIZATION',
        `src/index.css must declare ${cssVar} in both dark and light theme blocks (found ${matches.length}).`
      );
    }
  }

  const plottingUtilsPath = path.join(ROOT, 'src', 'lib', 'chartPlottingUtils.tsx');
  const plottingUtilsSrc = fs.readFileSync(plottingUtilsPath, 'utf8');
  if (!plottingUtilsSrc.includes('ChartColorPicker')) {
    addViolation(
      plottingUtilsPath,
      1,
      'GRAPH_COLOR_CUSTOMIZATION',
      'chartPlottingUtils.tsx must render ChartColorPicker inside PlotGranularityBar.'
    );
  }

  for (const hookFile of ['TrendChartCards.tsx', 'AccountHistoryDeepDiveCard.tsx', 'WealthStatTelemetryCard.tsx', 'MonthlyBurnRateCard.tsx']) {
    const fullPath = path.join(DYNAMIC_DIR, hookFile);
    const src = fs.readFileSync(fullPath, 'utf8');
    if (!src.includes('useChartColor')) {
      addViolation(
        fullPath,
        1,
        'GRAPH_COLOR_CUSTOMIZATION',
        `${hookFile} must bind graph series colors via useChartColor.`
      );
    }
  }
}

// Rule W: Verify Uniform Circular Card Header Icon Badge Contract (`CARD_DESIGN_RULES.header.requireIconBadge`)
const requireHeaderIconBadge = /requireIconBadge:\s*true/.test(rulesSrc);
if (requireHeaderIconBadge) {
  const primitivesPath = path.join(ROOT, 'src', 'components', 'cards', 'CardPrimitives.tsx');
  const primitivesSrc = fs.readFileSync(primitivesPath, 'utf8');
  if (
    !primitivesSrc.includes('export const CardIconBadge') ||
    !primitivesSrc.includes('data-card-header-icon="true"') ||
    !primitivesSrc.includes('getCardIconBadgeClass')
  ) {
    addViolation(
      primitivesPath,
      1,
      'HEADER_ICON_BADGE_PRIMITIVE',
      'CardPrimitives.tsx must export CardIconBadge with data-card-header-icon="true" and getCardIconBadgeClass.'
    );
  }

  for (const relTarget of [
    path.join(DYNAMIC_DIR, 'TrendChartCards.tsx'),
    path.join(DYNAMIC_DIR, 'AssetsLiabilitiesBreakdownCards.tsx'),
    path.join(DYNAMIC_DIR, 'ZakatCalculatorCards.tsx'),
    CARD_REGISTRY,
  ]) {
    const src = fs.readFileSync(relTarget, 'utf8');
    if (!src.includes('CardIconBadge')) {
      addViolation(
        relTarget,
        1,
        'HEADER_ICON_BADGE_REQUIRED',
        `${path.relative(ROOT, relTarget)} must render uniform circular <CardIconBadge> badges in card headers.`
      );
    }
  }

  const homeCardPath = path.join(DYNAMIC_DIR, 'HomeResidenceSpendingCard.tsx');
  const homeCardSrc = fs.readFileSync(homeCardPath, 'utf8');
  if (/Home &amp; Residence[\s\S]{0,400}|rounded-\[6px\][^"\n]*bg-\[var\(--pf-surface-alt\)\][^"\n]*flex items-center justify-center/.test(homeCardSrc) && /w-5 h-5 sm:w-6 sm:h-6 rounded-\[6px\]/.test(homeCardSrc)) {
    addViolation(
      homeCardPath,
      1,
      'HEADER_ICON_BADGE_ROUND',
      'HomeResidenceSpendingCard.tsx Band 1 header icon badge must use rounded-full instead of rounded-[6px].'
    );
  }

  const rentalUpgradesPath = path.join(DYNAMIC_DIR, 'RentalUpgradesReceiptsCard.tsx');
  const rentalUpgradesSrc = fs.readFileSync(rentalUpgradesPath, 'utf8');
  if (/rounded-lg\s+bg-amber-500\/10[^"\n]*justify-center[^"\n]*\n\s*<Hammer/.test(rentalUpgradesSrc)) {
    addViolation(
      rentalUpgradesPath,
      1,
      'HEADER_ICON_BADGE_ROUND',
      'RentalUpgradesReceiptsCard.tsx Band 1 header icon badge must use rounded-full instead of rounded-lg.'
    );
  }

  const zakatPath = path.join(DYNAMIC_DIR, 'ZakatCalculatorCards.tsx');
  const zakatSrc = fs.readFileSync(zakatPath, 'utf8');
  if (
    /rounded-xl\s+bg-emerald-500\/10[^"\n]*\n[^\n]*\n\s*<Calculator/.test(zakatSrc) ||
    /rounded-lg\s+bg-\[var\(--pf-pos-bg\)\][^"\n]*\n[^\n]*\n\s*<HeartHandshake/.test(zakatSrc)
  ) {
    addViolation(
      zakatPath,
      1,
      'HEADER_ICON_BADGE_ROUND',
      'ZakatCalculatorCards.tsx Band 1 header icon badges must use rounded-full instead of rounded-lg/rounded-xl.'
    );
  }
}

// Rule X: Forbid UA SVG Focus Rectangles & Enforce Unified Pie Click/Hover Highlighting
const forbidChartSvgFocusBox = /forbidChartSvgFocusBox:\s*true/.test(rulesSrc);
const pieClickMatchesDesktopHover = /pieClickMatchesDesktopHover:\s*true/.test(rulesSrc);

if (forbidChartSvgFocusBox) {
  const indexCssPath = path.join(ROOT, 'src', 'index.css');
  const indexCssSrc = fs.readFileSync(indexCssPath, 'utf8');
  if (
    !indexCssSrc.includes('.recharts-surface:focus') ||
    !indexCssSrc.includes('.recharts-wrapper *:focus') ||
    !/outline:\s*none\s*!important/.test(indexCssSrc)
  ) {
    addViolation(
      indexCssPath,
      1,
      'PIE_NO_SVG_FOCUS_BOX',
      'src/index.css must suppress UA focus rectangles on .recharts-surface:focus and .recharts-wrapper *:focus (Recharts v3 zIndex portal layers) with outline: none !important.'
    );
  }

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const importsRechartsPie = /import\s*\{[^}]*\bPieChart\b[^}]*\}\s*from\s*['"]recharts['"]/s.test(content);
    if (!importsRechartsPie) continue;
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (/<PieChart\b/.test(lines[i])) {
        const tagWindow = lines.slice(i, Math.min(lines.length, i + 10)).join(' ');
        if (!tagWindow.includes('accessibilityLayer={false}')) {
          addViolation(
            file,
            i + 1,
            'PIE_NO_SVG_FOCUS_BOX',
            'Every <PieChart> must set accessibilityLayer={false} (and rootTabIndex={-1} on <Pie>) to prevent white SVG focus boxes on tap/click.'
          );
        }
      }
    }
  }
}

if (pieClickMatchesDesktopHover) {
  const hookPath = path.join(ROOT, 'src', 'hooks', 'usePieSliceInteraction.ts');
  if (!fs.existsSync(hookPath)) {
    addViolation(hookPath, 1, 'PIE_UNIFIED_INTERACTION', 'Missing src/hooks/usePieSliceInteraction.ts.');
  }
  const primitivesPath = path.join(ROOT, 'src', 'components', 'cards', 'CardPrimitives.tsx');
  const primitivesSrc = fs.readFileSync(primitivesPath, 'utf8');
  if (!primitivesSrc.includes('usePieSliceInteraction')) {
    addViolation(
      primitivesPath,
      1,
      'PIE_UNIFIED_INTERACTION',
      'CardPrimitives.tsx must re-export usePieSliceInteraction.'
    );
  }
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const importsRechartsPie = /import\s*\{[^}]*\bPieChart\b[^}]*\}\s*from\s*['"]recharts['"]/s.test(content);
    if (importsRechartsPie && /<PieChart\b/.test(content) && !content.includes('usePieSliceInteraction')) {
      addViolation(
        file,
        1,
        'PIE_UNIFIED_INTERACTION',
        `${path.relative(ROOT, file)} renders a <PieChart> and must use usePieSliceInteraction so touch tap matches desktop hover.`
      );
    }
  }
}

console.log(`\nCard Rules Check (${files.length} files scanned | showDots=${statStripShowDots} | mobileSingleColumn=${mobileSingleColumn} | categoryPieMinH=${categoryPieMinHeight} | accountAvail=${showAccountAvailableBalance} | inlineTagging=${forbidTxRowDetailPopup} | txScroll=${allowScrollableTxMonthList} | uniformGraphControls=${forbidAdHocSolidTogglePill} | sankeyNoStretch=${forbidStretchedSankeyAspectRatio} | spendTrendSpotlight=${enableSpendTrendSpotlight} | barGeometry=${hasProportionalBarGeometry} | chartPalette=${hasChartPalette} | areaChart=${hasAreaChartRules} | uniformType=${isUniformHeroScale} | topRightTimeframes=${topRightTimeframePlacement} | radius=${hasRadiusRules ? `G2-B(${expectedCardRadiusPx}->${expectedG2CardRadiusPx}/pill${symmetricCardPadding ? '|sym14' : ''})` : 'legacy'} | dynamicLookback=${hasDynamicLookbackRule} | motion=${hasMotionRules} | pieFocusClean=${forbidChartSvgFocusBox} | graphColorCustomization=${hasGraphColorCustomization} | headerIconBadge=${requireHeaderIconBadge})`);
console.log(`  Violations: ${violations.length}`);
if (warnings.length > 0) {
  console.log(`  Warnings:   ${warnings.length}`);
}

for (const v of violations) {
  console.error(`  [FAIL] ${v.file}:${v.line} [${v.rule}] ${v.message}`);
}
for (const w of warnings) {
  console.warn(`  [WARN] ${w.file}:${w.line} [${w.rule}] ${w.message}`);
}

if (violations.length > 0) {
  process.exit(1);
}
console.log('  All static card rules passed.\n');
