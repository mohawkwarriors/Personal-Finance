# Project Architectural & UI Guidelines: Personal Finance Dashboard

## 0. Living Design Rules Protocol (Auto-Propagation Mandate)
Whenever the user requests a visual, spacing, alignment, typography, dot/badge, or layout change to any card or dashboard pattern:
1. **Update the Single Source of Truth first** in `src/cardDesignRules.ts` (and shared primitives in `src/components/cards/CardPrimitives.tsx`) so **all current cards** inherit the change automatically rather than patching one card in isolation.
2. **Sync the Guardrails**: If the change introduces a new structural rule or preference (e.g., `statStrip.showDots`, `statStrip.align`, container tiers, spacing budgets), update `AGENTS.md` and `scripts/check-card-rules.mjs` (which reads `src/cardDesignRules.ts` directly) so **all future cards** are automatically bound and verified against it.
3. **Verify Globally**: Run `npm run check:cards` and `npx tsc --noEmit` (plus `npm run audit:cards` for structural layout changes) before finishing.

## 1. Dynamic Card Layout & Density Rules
- **Zero Nested Scrolling Rule**: Cards must dynamically scale their content based on their `CardHeight (1 | 2 | 3 | 4)`. Never introduce internal vertical scrollbars (`overflow-y-scroll` / `overflow-y-auto`) inside a card body. Content must adaptively fit, truncate, or switch density instead of scrolling.
- **Density Harmonization**: Respect `normalizeDensity` (`compact` | `comfortable` | `spacious`) and use `getCardPadding(height, density)` from `src/layoutConfig.ts` for uniform padding.
- **Container-Query Breakpoints (`@container/card`)**: Card shells declare `@container/card`. Inside card bodies, size multi-column grids, badges, and long labels using container tiers (`@card-narrow:` `>=220px`, `@card-std:` `>=340px`, `@card-wide:` `>=520px`) instead of viewport breakpoints (`md:`, `lg:`, `xl:`) so `small` cards on `1024px`/`1280px` desktop collapse cleanly.
- **Mandatory Portals for Overlays**: Because cards establish `@container/card` (`container-type: inline-size`), any modal, dialog, or `fixed inset-0` overlay triggered from inside a card MUST render via `createPortal(..., document.body)`.
- **Uniform Stat-Strip Box Model (`CardMetricStrip`)**: All multi-column metric/KPI strips MUST use `CardMetricStrip` from `src/components/cards/CardPrimitives.tsx` (uniform `flex flex-col` cells with `min-h-[1.125rem]` label rows compatible with `<640px` mobile font scaling). Never mix `inline-flex` and `block` labels across sibling columns. Honor `CARD_DESIGN_RULES.statStrip.showDots` and `CARD_DESIGN_RULES.statStrip.align`.
- **Dynamic Multi-Category Breakdown (`CardCategoryBreakdown`)**: Multi-category breakdown cards (e.g., Total Assets, Total Liabilities, Liquidity Distribution, 50/30/20, Income Mix) MUST use `CardCategoryBreakdown` from `src/components/cards/CardCategoryBreakdown.tsx` governed by `CARD_DESIGN_RULES.categoryBreakdown`. When `height > 2` (H3/H4) AND `activeCategories > 1`, they automatically render an interactive Spending-style donut pie chart; at `height <= 2` (or `<= 1` active category), they render a proportional stacked bar with each category label aligned directly beneath the horizontal center of its respective bar segment.
- **Overflow & Truncation Discipline**: Always pair `min-w-0` on flex/grid containers with `truncate` on text children, and wrap horizontal pill/timeframe controls in `overflow-x-auto no-scrollbar max-w-full`. Use `getCardRowBudget` to clamp list rows per height so footers never clip and Recharts containers maintain `>= 72px` height at H2+.
- **Mobile Single-Column & Readability Scale (`CARD_DESIGN_RULES.mobile`)**: Below `md` (`< 768px`), all dashboard cards (`small`, `medium`, `large`) MUST render full-width (`col-span-12`) in a single-column stack (`singleColumnStack: true`) with Option A mobile readability typography (`24px` hero amounts via `getKpiHeroSizeClass`, uniform `15px` Band 1 headers, `24px` icon badges, full currency precision, and generous padding via `getCardPadding`), while keeping tablet (`md:`) and desktop (`lg:`+) layouts untouched.
- **Drag-and-Drop Integrity**: Preserve drag handles and reorder state in local storage/database; never hardcode card positions that override user preferences.

## 2. Financial Calculations & Data Discipline
- **Deterministic Math**: Financial metrics (DSCR, Loan-to-Value, equity, annual depreciation, tax-shielded income, Zakat) must use exact mathematical formulas. Never round intermediate calculations; only round final displayed currency or percentage values.
- **Local Data Privacy**: Sensitive bank account balances, Plaid access tokens, and transaction amounts must remain strictly local. Offload bulk transaction categorization to the local worker (`bionic_worker.py`).
- **Plaid Categorization Mapping**: Transaction categorization must follow the established map in `useFinanceData.ts` (Dining, Rent, Subscriptions, Car, Travel, Health/Beauty, Taxes, Transfers, Shopping).

## 3. Pre-Commit Verification
- Run `npx tsc --noEmit` before committing to ensure complete TypeScript interface compliance.
- Run `npm run check:cards` (`node scripts/check-card-rules.mjs`) before committing to verify 0 card rule violations against `src/cardDesignRules.ts`.
- Run `npm run audit:cards` (`python3 scripts/audit-cards.py`) after structural card layout changes to verify 0 visual clipping/alignment defects across heights, widths, densities, and viewports.
- Run `uv run python "C:\Users\Saahir - PC\.gemini\antigravity\scripts\bionic_worker.py" --mode diff-check` before `git commit` to verify zero regression in card layouts or calculation logic.
