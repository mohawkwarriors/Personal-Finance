# Project Architectural & UI Guidelines: Personal Finance Dashboard

## 1. Dynamic Card Layout & Density Rules
- **Zero Nested Scrolling Rule**: Cards must dynamically scale their content based on their `CardHeight (1 | 2 | 3 | 4)`. Never introduce internal vertical scrollbars (`overflow-y-scroll` / `overflow-y-auto`) inside a card body. Content must adaptively fit, truncate, or switch density instead of scrolling.
- **Density Harmonization**: Respect `normalizeDensity` (`compact` | `comfortable` | `spacious`) and use `getCardPadding(height, density)` from `src/layoutConfig.ts` for uniform padding.
- **Drag-and-Drop Integrity**: Preserve drag handles and reorder state in local storage/database; never hardcode card positions that override user preferences.

## 2. Financial Calculations & Data Discipline
- **Deterministic Math**: Financial metrics (DSCR, Loan-to-Value, equity, annual depreciation, tax-shielded income, Zakat) must use exact mathematical formulas. Never round intermediate calculations; only round final displayed currency or percentage values.
- **Local Data Privacy**: Sensitive bank account balances, Plaid access tokens, and transaction amounts must remain strictly local. Offload bulk transaction categorization to the local worker (`bionic_worker.py`).
- **Plaid Categorization Mapping**: Transaction categorization must follow the established map in `useFinanceData.ts` (Dining, Rent, Subscriptions, Car, Travel, Health/Beauty, Taxes, Transfers, Shopping).

## 3. Pre-Commit Verification
- Run `npx tsc --noEmit` before committing to ensure complete TypeScript interface compliance.
- Run `uv run python "C:\Users\Saahir - PC\.gemini\antigravity\scripts\bionic_worker.py" --mode diff-check` before `git commit` to verify zero regression in card layouts or calculation logic.
