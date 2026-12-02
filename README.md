<div align="center">

<img src="public/icon.svg" alt="Personal Finance Dashboard Logo" width="72" height="72" />

# Personal Finance Dashboard

**A privacy-first, self-hosted personal finance, net worth, and real estate wealth command center — built for desktop browsers, mobile PWAs, and home NAS servers.**

[![React 19](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQLite + Drizzle](https://img.shields.io/badge/Storage-Local_SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://orm.drizzle.team/)
[![PWA & Android TWA](https://img.shields.io/badge/Mobile-PWA_%2B_Android_APK-3DDC84?style=flat-square&logo=android&logoColor=black)](#-mobile-app--pwa)
[![Docker Ready](https://img.shields.io/badge/Deploy-Docker_%2F_ZimaOS-2496ED?style=flat-square&logo=docker&logoColor=white)](#-quick-start)

[Features](#-core-features) · [Web App Tour](#-web-app-showcase) · [Mobile App](#-mobile-app--pwa) · [Quick Start](#-quick-start) · [Bank Sync](#-connecting-your-banks-simplefin) · [Architecture](#-architecture--engineering)

<br />

<img src="docs/screenshots/web-overview-dark.png" alt="Personal Finance Dashboard — Web Overview (Dark Mode)" width="100%" />

<sub><em>All screenshots in this README use 100% synthetic demo accounts, balances, and transactions.</em></sub>

</div>

---

## Why Personal Finance Dashboard?

Most finance apps force an uncomfortable trade-off: hand over your bank credentials and spending history to a third-party cloud for \$100+/year, or maintain brittle spreadsheets by hand.

**Personal Finance Dashboard** gives you the polish of a modern wealth platform with **zero cloud lock-in**:

- **100% Local-First Privacy**: Your accounts, balances, transactions, receipts, and layout preferences live in a local SQLite database (`finance.db`) on your machine or home NAS.
- **Automated Bank & Brokerage Sync**: Connects to thousands of institutions via [SimpleFIN Bridge](https://beta-bridge.simplefin.org/) with hourly background syncing—no Plaid subscription required.
- **Built for Households & Landlords**: Track joint and individual accounts side by side, analyze rental properties with Schedule E & 27.5-year MACRS depreciation, and project retirement/FIRE trajectories in one place.
- **Web + Mobile Everywhere**: Responsive desktop bento grid, installable **iOS & Android PWA** with offline caching, plus automated **Android APK (TWA)** builds via GitHub Actions.

---

## ✨ Core Features

| Area | Capabilities |
| :--- | :--- |
| **9 Dedicated Workspaces** | `Overview`, `Net Worth`, `Cash`, `Investments`, `Retirement`, `Spending`, `Income`, `Rental Property`, and opt-in `Zakat` |
| **Interactive Cashflow Sankey** | Real-time household money flow mapping income sources → expense categories, investments, and net cash retained (`Live (1M)`, `12M Avg`, and cumulative `12M Total`) |
| **Zero-Popup Inline Tagging & Scrollable Ledger** | Browse an entire month's expenses in a smooth scrollable ledger and click any row to re-tag in place via a smart wrapping category grid, instant type-to-filter, automatic rule learning, and 1-tap `Undo` |
| **Stacked Monthly Spend & Burn Rate** | Category-colored stacked monthly spending bars with interactive legend highlighting, YoY/average overlays, and Fixed vs. Variable burn rate tracking |
| **Real Estate & Schedule E** | Multi-property portfolio selector, NOI, Cap Rate, Cash-on-Cash, DSCR, LTV, tenant lease tracking, capital upgrade receipt vault, and auto-routed rental expenses |
| **Retirement & FIRE Simulator** | Interactive compounding curve with customizable CAGR and target retirement year, employer vs. Roth splits, and 4% safe withdrawal math |
| **Customizable Bento Grid & Tonal UI** | Drag-and-drop card reordering, per-card height (`H1–H4`) and width (`Small` / `Medium` / `Large`), 3 display densities (`Compact`, `Comfortable`, `Spacious`), chart-matched Soft Tonal Tint controls, and Dark/Light themes |
| **Household Ownership Tags** | Assign accounts to household members or Joint pools with customizable semantic color tokens across charts and badges |
| **Opt-In Zakat Calculator** | Automated Nisab threshold checks (`Gold 85g` / `Silver 595g`), Hijri (`2.50%`) vs. Solar (`2.577%`) rate toggle, live-synced liquid wealth, and Hawl pacing |

---

## 🖥️ Web App Showcase

### 1. Executive Overview — Dark & Light Nordic Themes
Get an instant pulse on Net Worth, Liquid Cash, Investments, Retirement, Monthly Inflow, and Monthly Spending, paired with an interactive **Household Cashflow Sankey** (`Live (1M)` | `12M Avg` | `12M Total`), chart-matched **Soft Tonal Tint** controls, and multi-account balance history. Switch between **Dark** and **Light** modes with zero layout shift.

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/web-overview-dark.png" alt="Web Overview — Dark Mode" />
      <p align="center"><sub><b>Nordic Matte Dark Mode</b> — KPIs, 3-Mode Cashflow Sankey & Soft Tonal Tint Controls</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/web-overview-light.png" alt="Web Overview — Light Mode" />
      <p align="center"><sub><b>Crisp Light Mode</b> — High-contrast semantic tokens across all charts</sub></p>
    </td>
  </tr>
</table>

---

### 2. Spending Analytics, Stacked Bars & Zero-Popup Inline Tagging
See exactly where your money goes with **Monthly Burn Rate** (Fixed vs. Variable split), an interactive **Category Donut Pie**, and a **Category-Stacked Monthly Spending Trend** bar chart with interactive category legend pills, recurring subscription detection, and credit card utilization tracking.

<img src="docs/screenshots/web-spending.png" alt="Spending Analytics — Monthly Burn Rate, Category Donut Pie, and Stacked Monthly Spend Bars" width="100%" />

**Browse the full month in a scrollable ledger and tag transactions in under a second—without modal popups.** Clicking any row morphs its metadata line in place into a smart-sorted category grid with instant type-to-filter (`Enter` selects top match), automatic keyword rule learning, and inline `Undo`:

<img src="docs/screenshots/web-inline-tagging.png" alt="Scrollable Monthly Transactions & Zero-Popup Inline Tagging" width="100%" />

---

### 3. Net Worth & Dynamic Asset/Liability Breakdowns
Track **Total Assets** vs. **Total Liabilities** with proportional stacked-bar and donut breakdowns, multi-account historical balance curves, and a **10-Year Compounding Net Worth Projection** (adjustable 5Y / 10Y / 15Y / 20Y horizons).

<img src="docs/screenshots/web-networth.png" alt="Net Worth & Asset Breakdown" width="100%" />

---

### 4. Real Estate Rental Portfolio & Schedule E Automation
Built for property owners who want institutional-grade analytics without separate landlord software:
- **Portfolio Metrics**: Net Monthly Cashflow, Equity, NOI, Cap Rate, Cash-on-Cash Return, DSCR, and Occupancy Rate.
- **Auto-Routed Expenses**: Any bank or card transaction tagged `Rental Property Expenses` automatically flows out of personal spending and into your property's **Schedule E** ledger.
- **Capital Upgrades & Tax Basis**: Track 27.5-year MACRS depreciation, cost-basis improvements, and attached contractor invoices/receipts.

<img src="docs/screenshots/web-rentals.png" alt="Rental Property Portfolio Dashboard" width="100%" />

---

### 5. Retirement & FIRE Trajectory
Monitor 401(k), Roth IRA, and pension balances by owner or combined household view, inspect historical tax-advantaged compounding, and model long-term retirement targets.

<img src="docs/screenshots/web-retirement.png" alt="Retirement & FIRE Trajectory" width="100%" />

---

### 6. Opt-In Zakat Calculator
Enable the **Zakat** tab in Edit Mode for automatic annual obligation tracking synced directly to your live cash, brokerage, and deductible liability balances—supporting Gold/Silver Nisab benchmarks, Hijri vs. Solar rates, optional retirement inclusion, and Hawl fulfillment tracking.

<img src="docs/screenshots/web-zakat.png" alt="Zakat Obligation Calculator" width="100%" />

---

## 📱 Mobile App & PWA

The dashboard is engineered from the ground up for phones as well as desktops—not squeezed desktop grids.

- **Option A Mobile Readability Scale**: Below `768px`, every card automatically stacks full-width with crisp `24px` hero balances, full decimal precision, touch-sized `44px+` controls, swipeable tabs, and a pinned **Mobile Bottom Navigation** bar.
- **2-Column Thumb-Friendly Inline Tagging**: Tap any transaction on mobile to reveal large `42px` category pills right under your thumb.
- **Installable Progressive Web App (PWA)**: Add to Home Screen on **iOS Safari** or **Android Chrome** with Workbox offline asset precaching (`manifest.json` + `sw.js`).
- **Native Android APK (TWA)**: Includes `twa-manifest.json`, a GitHub Actions workflow ([`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml)) using Bubblewrap CLI, and an in-app Android project exporter (`/api/export/android-project-zip`).

<table>
  <tr>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-overview.png" alt="Mobile App — Overview" />
      <sub><b>Overview</b><br/>Single-column KPIs & bottom nav</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-spending.png" alt="Mobile App — Inline Transaction Tagging" />
      <sub><b>Spending</b><br/>2-col thumb-friendly tagging</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-rentals.png" alt="Mobile App — Rental Properties" />
      <sub><b>Rentals</b><br/>Cashflow, equity & Schedule E</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-networth-light.png" alt="Mobile App — Net Worth Light Mode" />
      <sub><b>Net Worth (Light)</b><br/>Adaptive Light theme on mobile</sub>
    </td>
  </tr>
</table>

---

## 🚀 Quick Start

### Option 1: Run Locally (Node.js 20+)

```bash
# 1. Clone the repository
git clone https://github.com/mohawkwarriors/Personal-Finance.git
cd Personal-Finance

# 2. Install dependencies
npm install

# 3. (Optional) Configure environment variables
cp .env.example .env

# 4. Start the full-stack server (Express API + Vite frontend)
npm run dev
```

Open **`http://localhost:3000`** in your browser.

For a production build:

```bash
npm run build
npm run start
```

---

### Option 2: Docker & Docker Compose

```bash
# Build and start in detached mode
docker compose up -d --build
```

The app will be available at **`http://localhost:3080`** (mapped to container port `3000`) with persistent volumes for your SQLite database (`/app/db`) and backups (`/app/backups`).

---

### Option 3: ZimaOS / CasaOS Home NAS

This repository ships with native `x-casaos` metadata in [`docker-compose.yml`](docker-compose.yml) and supports 1-click UI updates, GitHub webhooks, and scheduled git auto-pulls on your home server.

👉 Follow the complete NAS guide in **[`ZIMAOS_SETUP.md`](ZIMAOS_SETUP.md)**.

---

## 🏦 Connecting Your Banks (SimpleFIN)

1. Create a read-only bridge token at **[SimpleFIN Bridge](https://beta-bridge.simplefin.org/)** and connect your checking, savings, credit card, brokerage, or retirement institutions.
2. Open the dashboard and click **Accounts** (bottom-left sidebar on desktop, shield icon on mobile).
3. Paste your **SimpleFIN Setup Token** (or Access URL) and click **Connect & Sync**.
4. Classify each synced account (`Cash`, `Investments`, `Retirement`, `Credit Card`, or `Loan / Debt`), assign household ownership, and toggle visibility—the server automatically syncs fresh balances and transactions every hour.

> **Prefer environment variables?** Set `SIMPLEFIN_SETUP_TOKEN` or `SIMPLEFIN_ACCESS_URL` in `.env` (see [`.env.example`](.env.example)).

---

## ⚙️ Environment Variables

| Variable | Description | Required |
| :--- | :--- | :--- |
| `PORT` | HTTP server port (defaults to `3000`) | No |
| `SIMPLEFIN_ACCESS_URL` | Pre-claimed SimpleFIN Bridge access URL | No |
| `SIMPLEFIN_SETUP_TOKEN` | One-time SimpleFIN setup token (claimed on startup) | No |
| `DATABASE_ENCRYPTION_KEY` | Passphrase used for database/backup protection | Recommended |
| `APP_MASTER_PASSWORD` | Optional master password for web login | No |
| `GEMINI_API_KEY` | Optional Gemini API key for server-side AI features | No |
| `AUTO_UPDATE_FROM_GIT` | Auto-pull `main` on Docker container restart (`true`/`false`) | No |

---

## 🏗️ Architecture & Engineering

```text
Personal-Finance/
├── server.ts                      # Express API, SimpleFIN sync, hourly cron, SQLite backups, PWA/APK export
├── src/
│   ├── App.tsx                    # Workspace shell, tab router, rollups, theme & layout hydration
│   ├── cardDesignRules.ts         # Single source of truth for card geometry, typography & mobile rules
│   ├── layoutConfig.ts            # Default 9-tab bento layouts, density & responsive sizing budgets
│   ├── db/                        # Drizzle ORM schema & local libSQL/SQLite initialization
│   ├── hooks/                     # Finance data persistence, modal behavior & online status hooks
│   ├── lib/                       # Transaction sanitization, categorization rules, rental & Zakat math
│   └── components/
│       ├── cards/                 # Shared card primitives (CardMetricStrip, CardCategoryBreakdown, InlineCategoryPillRail)
│       ├── dynamicCards/          # Sankey, Burn Rate, Trend Charts, Rentals, Zakat & Financial Awareness cards
│       └── modals/                # Accounts, Smart Rules, Rental Property & Transaction tagging modals
├── scripts/
│   ├── check-card-rules.mjs       # Static verifier enforcing src/cardDesignRules.ts across all card files
│   └── audit-cards.py             # Full-matrix Playwright geometry, overflow & alignment inspector
├── .github/workflows/
│   ├── build-apk.yml              # Automated Android TWA APK build via Bubblewrap
│   └── docker-publish.yml         # Multi-arch Docker image publishing to GHCR
└── docker-compose.yml             # Self-hosted & ZimaOS/CasaOS deployment config
```

### Tech Stack
- **UI**: React 19, TypeScript, Tailwind CSS v4, Framer Motion, Recharts, Lucide Icons
- **Backend & DB**: Express, Drizzle ORM, `@libsql/client` (local SQLite), `esbuild`, `tsx`
- **PWA & Mobile**: `vite-plugin-pwa`, Workbox Service Worker, Bubblewrap TWA (`twa-manifest.json`)

### Quality & Layout Verification
Every card adheres to a strict living design contract (`src/cardDesignRules.ts`) enforced automatically:

```bash
# TypeScript type-check
npx tsc --noEmit

# Static card design-rule verification (0 violations across all cards)
npm run check:cards

# Full-matrix Playwright visual/geometry audit across 9 tabs × 4 heights × 3 widths × 6 viewports
npm run audit:cards
```

---

## 🔒 Privacy & Security Notes

- **Zero Telemetry**: No analytics trackers, no third-party ad SDKs, and no external database writes.
- **Git-Safe Defaults**: `.gitignore` strictly excludes `*.db`, `*.sqlite`, `.env*`, `backups/`, and `*.enc` so personal financial data can never be accidentally committed.
- **Hardened HTTP**: Express disables `X-Powered-By` and sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, and `Permissions-Policy`.

---

<div align="center">
  <sub>Built for people who want clarity over their money—and full ownership of their data.</sub>
</div>
