<div align="center">

<br />

<img src="public/icon.svg" alt="Personal Finance" width="64" height="64" />

<h1>Personal Finance</h1>

<p>
  <strong>A local-first personal wealth, cashflow, and spending intelligence platform.</strong><br />
  Designed for desktop, mobile PWA, and self-hosted infrastructure — with zero cloud lock-in.
</p>

<p>
  <img src="https://img.shields.io/badge/React_19-18181B?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript_5.8-18181B?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_v4-18181B?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/SQLite_+_Drizzle-18181B?style=flat-square&logo=sqlite&logoColor=60A5FA" alt="SQLite + Drizzle" />
  <img src="https://img.shields.io/badge/PWA_+_Android_TWA-18181B?style=flat-square&logo=android&logoColor=3DDC84" alt="PWA + Android TWA" />
  <img src="https://img.shields.io/badge/Docker-18181B?style=flat-square&logo=docker&logoColor=2496ED" alt="Docker" />
</p>

<p>
  <a href="#highlights">Highlights</a> &nbsp;&middot;&nbsp;
  <a href="#web-experience">Web Experience</a> &nbsp;&middot;&nbsp;
  <a href="#mobile--pwa">Mobile &amp; PWA</a> &nbsp;&middot;&nbsp;
  <a href="#engineering">Engineering</a> &nbsp;&middot;&nbsp;
  <a href="#quick-start">Quick Start</a>
</p>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/web-overview-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/web-overview-light.png" />
  <img src="docs/screenshots/web-overview-dark.png" alt="Personal Finance — Executive Overview" width="100%" />
</picture>

<br />
<sub>All screenshots are rendered directly from the live application using synthetic demo data.</sub>

</div>

<br />

---

## Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>Adaptive Bento Workspace</h4>
      Drag-and-drop card layouts with per-card height (<code>H1–H4</code>) and width sizing, three display densities (<code>Compact</code>, <code>Comfortable</code>, <code>Spacious</code>), and instant zero-rerender Dark &amp; Light themes.
    </td>
    <td width="50%" valign="top">
      <h4>3-Mode Cashflow Sankey</h4>
      Maps payroll, small business revenue, and passive dividend/interest inflows directly into spending categories, investments, and net savings across <code>Live (1M)</code>, <code>12M Avg</code>, and <code>12M Total</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>Zero-Popup Inline Tagging</h4>
      Tap any transaction inside the scrollable monthly ledger to re-categorize in place via a smart wrapping grid, instant type-to-filter, automatic keyword rule learning, and inline <code>Undo</code>.
    </td>
    <td width="50%" valign="top">
      <h4>Tonal Chart Controls</h4>
      Every visualization shares a unified <em>Soft Tonal Tint</em> control system automatically color-matched to its host chart series with AA+ contrast in both themes.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>Multi-Stream Wealth &amp; FIRE</h4>
      Tracks net worth composition, brokerage &amp; retirement compounding, small business inflows, passive yield, and opt-in Zakat obligations in one cohesive interface.
    </td>
    <td width="50%" valign="top">
      <h4>Local-First Privacy &amp; Sync</h4>
      Stores all financial data locally in SQLite (<code>finance.db</code>) with automated hourly bank &amp; brokerage sync via <a href="https://beta-bridge.simplefin.org/">SimpleFIN Bridge</a> and zero external telemetry.
    </td>
  </tr>
</table>

---

## Web Experience

### Nordic Dark & Light Design System
Calibrated matte charcoal and crisp light surfaces built on semantic CSS tokens for effortless readability across dense financial telemetry.

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/web-overview-dark.png" alt="Nordic Matte Dark Mode" />
      <p align="center"><sub><b>Dark Mode</b> &mdash; Executive KPIs &amp; 3-Mode Cashflow Sankey</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/web-overview-light.png" alt="Nordic Crisp Light Mode" />
      <p align="center"><sub><b>Light Mode</b> &mdash; Theme-matched tonal controls &amp; chart palettes</sub></p>
    </td>
  </tr>
</table>

<br />

### Spending Intelligence & Inline Ledger
Fixed vs. variable burn rate, interactive category donut breakdown, and category-stacked monthly spending bars with legend-linked hover states.

<img src="docs/screenshots/web-spending.png" alt="Spending Intelligence — Burn Rate, Donut & Stacked Monthly Bars" width="100%" />

<br />

**Frictionless categorization without modal fatigue.** Clicking any transaction expands a contextual category rail in place—complete with merchant-aware suggestions, keyboard filtering, and automatic rule creation.

<img src="docs/screenshots/web-inline-tagging.png" alt="Zero-Popup Inline Transaction Tagging" width="100%" />

<br />

### Wealth, Multi-Stream Income & Projections
Full-spectrum tracking across net worth, household payroll, small business revenue, passive yield, long-term retirement compounding, and opt-in Zakat calculations.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-networth.png" alt="Net Worth & 10-Year Projection" />
      <p align="center"><sub><b>Net Worth</b> &mdash; Asset/liability mix, balance curves &amp; 10Y CAGR projection</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-income.png" alt="Payroll, Small Business & Passive Yield" />
      <p align="center"><sub><b>Income Streams</b> &mdash; Household payroll, small business &amp; passive yield</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-retirement.png" alt="Retirement & FIRE Trajectory" />
      <p align="center"><sub><b>Retirement &amp; FIRE</b> &mdash; Tax-advantaged growth &amp; target-year simulator</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-zakat.png" alt="Opt-In Zakat Calculator" />
      <p align="center"><sub><b>Zakat (Opt-In)</b> &mdash; Live Nisab thresholds, Hijri/Solar rates &amp; Hawl pacing</sub></p>
    </td>
  </tr>
</table>

---

## Mobile & PWA

Built as a true mobile-first interface—not a compressed desktop layout. Below `768px`, cards promote to a single-column readability scale with `44px+` touch targets, swipeable tabs, a pinned bottom navigation bar, and a 2-column thumb-friendly tagging grid.

Installable on **iOS & Android** as an offline-cached PWA, with automated **Android APK (TWA)** builds via GitHub Actions ([`build-apk.yml`](.github/workflows/build-apk.yml)).

<table>
  <tr>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-overview.png" alt="Mobile Overview" />
      <sub><b>Overview</b><br />Single-column KPIs &amp; bottom nav</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-spending.png" alt="Mobile Inline Tagging" />
      <sub><b>Inline Tagging</b><br />Thumb-friendly 2-column grid</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-income.png" alt="Mobile Income & Passive Yield" />
      <sub><b>Income &amp; Yield</b><br />Payroll &amp; dividend telemetry</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-networth-light.png" alt="Mobile Net Worth Light Mode" />
      <sub><b>Light Mode</b><br />Adaptive mobile light theme</sub>
    </td>
  </tr>
</table>

---

## Engineering

- **Living Design System Guardrails**: Card geometry, typography, spacing budgets, and control tokens are centralized in [`src/cardDesignRules.ts`](src/cardDesignRules.ts) and verified automatically by a static rule checker (`npm run check:cards`) and a full-matrix Playwright visual/geometry auditor (`npm run audit:cards` across heights, widths, densities, themes, and viewports).
- **Container-Query Architecture**: Every card establishes `@container/card` breakpoints (`@card-narrow`, `@card-std`, `@card-wide`) with portalized modals so components adapt to their actual rendered container width rather than the browser viewport.
- **Zero-CLS Performance**: Single-roundtrip `/api/bootstrap` startup hydration, pre-compressed Brotli/Gzip production assets, and CSS custom-property theme switching with zero React card tree re-renders.
- **Deterministic Financial Engine**: Client-side sanitization, internal-transfer deduplication, merchant-rule learning, and exact unrounded intermediate math across all rollups and projections.

---

## Quick Start

### Local Development (Node.js 20+)

```bash
git clone https://github.com/mohawkwarriors/Personal-Finance.git
cd Personal-Finance
npm install
npm run dev
```

Open `http://localhost:3000`. To link live accounts, open **Accounts** and connect a read-only setup token from [SimpleFIN Bridge](https://beta-bridge.simplefin.org/) (or configure [`.env.example`](.env.example)).

### Self-Hosted Docker / Home NAS

```bash
docker compose up -d --build
```

Runs on `http://localhost:3080` with persistent volumes for SQLite (`/app/db`) and backups (`/app/backups`). For ZimaOS / CasaOS deployment and auto-updates, see [`ZIMAOS_SETUP.md`](ZIMAOS_SETUP.md).

### Verification

```bash
npx tsc --noEmit      # TypeScript strict check
npm run check:cards   # Static design-rule verification
npm run audit:cards   # Full-matrix Playwright layout audit
```

---

<div align="center">
  <sub>React 19 &middot; TypeScript &middot; Tailwind CSS v4 &middot; Framer Motion &middot; Recharts &middot; Express &middot; Drizzle ORM &middot; SQLite &middot; Vite PWA</sub>
</div>
