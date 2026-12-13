<div align="center">

<br />

<img src="public/icon.svg" alt="Personal Finance" width="64" height="64" />

<h1>Personal Finance</h1>

<p>
  <strong>A hardened, local-first personal wealth, cashflow, and financial planning vault.</strong><br />
  Built for desktop, mobile PWA, and self-hosted NAS infrastructure — with zero cloud lock-in, biometric passkey unlock, and AES-256-GCM encryption.
</p>

<p>
  <img src="https://img.shields.io/badge/React_19-18181B?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript_5.8-18181B?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_v4-18181B?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/SQLite_+_Drizzle-18181B?style=flat-square&logo=sqlite&logoColor=60A5FA" alt="SQLite + Drizzle" />
  <img src="https://img.shields.io/badge/WebAuthn_Biometrics-18181B?style=flat-square&logo=webauthn&logoColor=34D399" alt="WebAuthn Biometrics" />
  <img src="https://img.shields.io/badge/AES--256--GCM-18181B?style=flat-square&logo=letsencrypt&logoColor=60A5FA" alt="AES-256-GCM" />
  <img src="https://img.shields.io/badge/Tailscale_Zero--Port-18181B?style=flat-square&logo=tailscale&logoColor=FFFFFF" alt="Tailscale Zero-Port" />
  <img src="https://img.shields.io/badge/PWA_+_Android_TWA-18181B?style=flat-square&logo=android&logoColor=3DDC84" alt="PWA + Android TWA" />
</p>

<p>
  <a href="#features">Features</a> &nbsp;&middot;&nbsp;
  <a href="#ui--ux-craft">UI &amp; UX</a> &nbsp;&middot;&nbsp;
  <a href="#mobile--pwa">Mobile &amp; PWA</a> &nbsp;&middot;&nbsp;
  <a href="#security-architecture">Security</a> &nbsp;&middot;&nbsp;
  <a href="#keeping-it-secure-best-practices">Best Practices</a> &nbsp;&middot;&nbsp;
  <a href="#quick-start">Quick Start</a>
</p>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/web-overview-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/web-overview-light.png" />
  <img src="docs/screenshots/web-overview-dark.png" alt="Personal Finance — Executive Overview" width="100%" />
</picture>

<br />
<sub>All screenshots are captured directly from the live production build using synthetic demo data.</sub>

</div>

<br />

---

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>Adaptive Bento Workspace</h4>
      Drag-and-drop card reordering with GPU FLIP animations, per-card height (<code>H1–H4</code>) and width sizing, customizable sidebar navigation groups, per-graph color pickers in Settings mode, and instant zero-rerender Nordic Dark &amp; Light themes.
    </td>
    <td width="50%" valign="top">
      <h4>Biometric Vault &amp; Zero-Port NAS Isolation</h4>
      Unlock from your phone or laptop with 1-tap <strong>Face ID, Touch ID, or Android Biometrics</strong> (WebAuthn Passkeys) over private Tailscale HTTPS — with <strong>zero LAN/WAN ports exposed</strong>, fail-closed auth, and AES-256-GCM encrypted credentials &amp; backups.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>3-Mode Cashflow Sankey</h4>
      Maps household payroll, small business inflows, and passive dividend/interest yield directly into spending categories, investments, and net cash retained across <code>1M</code>, <code>Avg</code>, and <code>Total</code> with dynamic <code>3M–12M</code> lookback windows.
    </td>
    <td width="50%" valign="top">
      <h4>Zero-Popup Inline Tagging &amp; Rule Learning</h4>
      Tap any transaction inside the scrollable monthly ledger to re-categorize in place via a wrapping pill grid, type-to-filter search, automatic merchant rule creation, bulk tagging center, and inline <code>Undo</code>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>Goals &amp; Financial Planning Engine</h4>
      Waterfall priority roadmap for upcoming expenses, home purchases (All-Cash vs. Financing), vehicles, and sabbaticals — with synced holdings, RSU/investment liquidation &amp; tax modeling, and passive income FIRE projections.
    </td>
    <td width="50%" valign="top">
      <h4>Multi-Stream Wealth, Real Estate &amp; Zakat</h4>
      Tracks net worth asset/liability donuts, brokerage &amp; retirement compounding, rental property DSCR/cashflow/receipts, emergency runway, and opt-in Zakat calculations with live Nisab thresholds.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>Local SQLite Household Profiles</h4>
      Assign accounts and payroll streams to customizable <code>Primary</code>, <code>Partner</code>, and <code>Joint</code> roles with custom colors and payroll matching keywords stored strictly inside your local NAS SQLite database — never in Git.
    </td>
    <td width="50%" valign="top">
      <h4>Automated Local Bank Sync</h4>
      Hourly read-only synchronization and 18-month historical backfill across checking, savings, credit cards, brokerages, and retirement accounts via <a href="https://beta-bridge.simplefin.org/">SimpleFIN Bridge</a> with zero third-party telemetry.
    </td>
  </tr>
</table>

---

## UI & UX Craft

Personal Finance is governed by a centralized living design system ([`src/cardDesignRules.ts`](src/cardDesignRules.ts)) verified automatically on every build:

- **G2 Continuous Squircle Geometry**: Smooth squircle cards, popovers, and symmetric `14px` corner padding paired with circular Band 1 header icon badges and a unified `26px` KPI hero typography scale across every card height (`H1–H4`).
- **Option D2 Monochrome Elevated Capsules**: Borderless full-capsule segmented sliders and timeframe switches keep the chart ink as the sole focal accent across both Dark and Light themes.
- **Option D Minimalist Nordic Hairline Charts**: `1.75px` monotone curves, ultra-subtle vertical gradient washes, floating right-edge `$max`/`$min` labels, inline header scrub readouts, and per-graph 8-swatch Nordic color customization in Edit Mode.
- **Responsive Container Queries (`@container/card`)**: Cards adapt to their actual rendered container width (`@card-narrow`, `@card-std`, `@card-wide`) with zero nested vertical scrolling outside the dedicated scrollable monthly transaction ledger.

### Nordic Matte Dark & Crisp Light Themes

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/web-overview-dark.png" alt="Nordic Matte Dark Mode" />
      <p align="center"><sub><b>Dark Mode</b> &mdash; Executive KPIs, G2 squircle cards &amp; 3-Mode Cashflow Sankey</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/web-overview-light.png" alt="Nordic Crisp Light Mode" />
      <p align="center"><sub><b>Light Mode</b> &mdash; Calibrated surfaces, monochrome capsules &amp; semantic contrast</sub></p>
    </td>
  </tr>
</table>

<br />

### Spending Intelligence & Zero-Popup Inline Tagging

Dynamic `3M–12M` monthly burn rate (Fixed vs. Variable split), interactive category breakdown donuts, and focused Top-3 stacked monthly spending trends with legend spotlighting.

<img src="docs/screenshots/web-spending.png" alt="Spending Intelligence — Cashflow Sankey, Burn Rate & Category Breakdown" width="100%" />

<br />

**Frictionless categorization without modal fatigue.** Clicking any transaction morphs the row in place into a wrapping category pill grid with instant keyboard filtering, automatic rule learning, and inline undo.

<img src="docs/screenshots/web-inline-tagging.png" alt="Zero-Popup Inline Transaction Tagging" width="100%" />

<br />

### Wealth, Goals, Income Streams & Long-Term Projections

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-networth.png" alt="Net Worth & 10-Year Projection" />
      <p align="center"><sub><b>Net Worth</b> &mdash; Asset/liability donuts, hairline balance curves &amp; 10Y CAGR projection</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-goals.png" alt="Goals & Financial Planning Roadmap" />
      <p align="center"><sub><b>Goals &amp; Planning</b> &mdash; Waterfall priority ETAs, reserve floor &amp; passive income bridge</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-income.png" alt="Household Income Streams & Payroll Inflows" />
      <p align="center"><sub><b>Income Streams</b> &mdash; Local SQLite household payroll, cashflow Sankey &amp; passive yield</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-retirement.png" alt="Retirement & FIRE Trajectory" />
      <p align="center"><sub><b>Retirement &amp; FIRE</b> &mdash; Tax-advantaged growth &amp; target-year compound simulator</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/web-zakat.png" alt="Opt-In Zakat Calculator" width="70%" />
      <p align="center"><sub><b>Zakat (Opt-In)</b> &mdash; Live Gold/Silver Nisab thresholds, Hijri/Solar rates &amp; zakatable asset mix</sub></p>
    </td>
  </tr>
</table>

---

## Mobile & PWA

Built as a true mobile-first experience — not a compressed desktop layout. Below `768px`, cards promote to a single-column stack with `44px+` touch targets, a portrait left-to-right Cashflow Sankey, a pinned bottom navigation bar, and a thumb-friendly 2-column inline tagging grid.

Installable on **iOS Safari** (Standalone PWA) and **Android Chrome** (Native WebAPK) over your private Tailscale HTTPS URL, with optional manual Android TWA APK builds via GitHub Actions ([`build-apk.yml`](.github/workflows/build-apk.yml)).

<table>
  <tr>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-overview.png" alt="Mobile Overview" />
      <sub><b>Overview</b><br />Single-column KPIs &amp; bottom nav</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-spending.png" alt="Mobile Inline Tagging" />
      <sub><b>Inline Tagging</b><br />2-column thumb-friendly grid</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-income.png" alt="Mobile Income & Cashflow" />
      <sub><b>Income &amp; Flow</b><br />Portrait Sankey &amp; payroll</sub>
    </td>
    <td width="25%" align="center">
      <img src="docs/screenshots/mobile-networth-light.png" alt="Mobile Net Worth Light Mode" />
      <sub><b>Light Mode</b><br />Enlarged mobile donuts</sub>
    </td>
  </tr>
</table>

---

## Security Architecture

Personal Finance is engineered with **defense-in-depth** so your banking data stays locked down even when self-hosted on a multi-purpose home NAS.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-vault-lock.png" alt="Personal Finance Biometric Vault Lock Screen" />
      <p align="center"><sub><b>Fail-Closed Vault Lock Screen</b> &mdash; 1-tap Biometric Passkey unlock, Tailscale identity verification &amp; master password fallback</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/web-security-biometrics.png" alt="Accounts Security & Biometrics Management Drawer" />
      <p align="center"><sub><b>Accounts &rarr; Security</b> &mdash; Enroll/revoke Face ID &amp; fingerprint passkeys, AES-256-GCM status, encrypted backups &amp; instant Lock All Devices</sub></p>
    </td>
  </tr>
</table>

### How This App Protects Your Financial Information

| Security Layer | Implementation | Protection Provided |
|---|---|---|
| **Zero-Port Network Isolation** | App runs inside `network_mode: "service:tailscale"` bound strictly to `127.0.0.1:3000` (`docker-compose.yml`). Zero host ports (`3080` removed). | Completely invisible to your public IP, router, home Wi-Fi guests, and other containers on your NAS. Only reachable over private WireGuard-encrypted Tailscale HTTPS. |
| **Biometric Passkeys (WebAuthn) + Master Password** | Fail-closed `/api/*` auth middleware ([`src/server/auth.ts`](src/server/auth.ts)) using `@simplewebauthn/server` with `authenticatorAttachment: 'platform'` & `userVerification: 'required'`, plus scrypt + `timingSafeEqual` master password fallback. | Even on a trusted Tailnet device, nobody can open your finances without your Face ID, Touch ID, Android fingerprint, or master password. Production refuses to unlock (`503`) if `APP_MASTER_PASSWORD` is missing or a placeholder. |
| **Hardened Sessions & CSRF** | Opaque 32-byte session tokens stored as SHA-256 hashes in SQLite (`auth_sessions`), `HttpOnly; SameSite=Strict; Secure` cookies, double-submit `X-CSRF-Token` header, `Origin`/`Sec-Fetch-Site` validation, and per-route rate limiting. | Stops session hijacking, XSS cookie theft, cross-site request forgery, and brute-force login attempts. Supports instant **Lock App** and **Lock All Devices** session revocation. |
| **AES-256-GCM Encryption at Rest** | [`src/server/security.ts`](src/server/security.ts) encrypts stored SimpleFIN bank access URLs (`enc:v1:...`) and SQLite backups (`backups/*.db.enc`, `PFENC01\0` format) using per-secret random salts, `scrypt`, and authenticated AES-256-GCM. | Bank credentials in SQLite and exported `.db.enc` backup archives are cryptographically unreadable without `DATABASE_ENCRYPTION_KEY`. Automatically prunes backups to the newest 30 snapshots. |
| **Tailscale Identity Allowlist** | Optional `ALLOWED_TAILSCALE_USERS` & `REQUIRE_TAILSCALE_USER=true` check against the `Tailscale-User-Login` header injected by Tailscale Serve. | Restricts access strictly to your specific Tailscale email(s), blocking even other nodes or shared users on the same Tailnet. |
| **SSRF, Command Injection & Bundle Isolation** | Strict SimpleFIN URL allowlist (HTTPS-only, `*.simplefin.org`, DNS private/loopback/link-local IP blocking, `redirect: 'error'`); `execFile` (`shell: false`) with ephemeral `GIT_CONFIG_*` auth (never writes PATs to `.git/config`); compiled server isolated in `dist-server/server.cjs` (no sourcemaps); `/api/export/*` disabled by default. | Prevents server-side request forgery against co-hosted NAS services, shell injection, GitHub token leakage on disk, and accidental source/bundle disclosure. |
| **Client Privacy & Zero-PII Repo** | Household display names & payroll matching keywords live exclusively in local SQLite (`owner_profiles`); CSP/HSTS/COOP/CORP headers; `Cache-Control: no-store` on `/api/*`; Service Worker `NetworkOnly` denylist for `/api/*`; masked token inputs; strict receipt MIME allowlist (blocks SVG/HTML XSS) and CSV formula neutralization. | Personal names never touch Git; API responses are never cached in browser/PWA storage; uploaded receipts and CSV exports are protected against XSS and spreadsheet injection. |
| **Least-Privilege Container Runtime** | Non-root execution (`su-exec node` / `USER node`), `cap_drop: [ALL]`, `no-new-privileges:true`, PID/CPU/memory limits, `0700`/`0600` permissions on `db/` and `backups/`, and Tailscale state stored **outside** `/DATA/AppData/personal-finance`. | Minimizes container blast radius and prevents application code from reading Tailscale's private node keys. |

---

## Keeping It Secure: Best Practices

Follow these practices to keep your self-hosted financial vault locked down over time:

### 1. Secrets & Password Hygiene
- **Generate unique, high-entropy keys** and save them immediately in a password manager (1Password, Bitwarden, Apple Passwords):
  ```bash
  openssl rand -base64 24   # APP_MASTER_PASSWORD
  openssl rand -base64 32   # DATABASE_ENCRYPTION_KEY
  ```
- **Keep `.env` locked down (`chmod 600 .env`)** and never commit `.env`, `finance.db*`, or `backups/` to Git (all are excluded by `.gitignore` and `.dockerignore`).
- **Do not randomly change `DATABASE_ENCRYPTION_KEY`** without keeping a backup of the old key — you need the exact key to decrypt stored SimpleFIN credentials and `.db.enc` backups.

### 2. Lock Down Tailscale Access
- Enable **MagicDNS** and **HTTPS Certificates** in [Tailscale Admin → DNS](https://login.tailscale.com/admin/dns) (HTTPS on `*.ts.net` is required for Face ID / Touch ID / Android Biometrics and native mobile PWA install).
- Set **`ALLOWED_TAILSCALE_USERS=you@example.com`** and **`REQUIRE_TAILSCALE_USER=true`** in `.env` so only your own Tailscale identity can reach the API.
- Restrict your Tailscale node with **Tailscale ACLs** (tag `tag:personal-finance`) so only your personal phones/laptops can reach port `443` on the vault node, and **disable key expiry** on the `personal-finance` machine in Tailscale Admin so it stays reachable seamlessly.

### 3. Biometrics & Lost-Device Protocol
- Enroll Face ID / Touch ID / fingerprint on each of your personal devices via **Accounts → Security → Enable Biometrics on This Device** (give each device a clear label like `iPhone 16 Pro`).
- If a phone or laptop is ever lost or replaced:
  1. Open **Accounts → Security** from another device, click **Revoke** on the lost device's passkey, and click **Lock All Devices** (immediately invalidates every active SQLite session).
  2. Remove the lost device from your **Tailscale Admin → Machines** list.

### 4. Co-Hosting Safely on a Shared Home NAS (e.g., Alongside Jellyfin / Seerr / Cloudflare Tunnel)
If your NAS also runs public-facing services (such as Jellyfin, Overseerr/Seerr, or a Cloudflare Tunnel):
- **Never expose Personal Finance on a public reverse proxy or Cloudflare Tunnel** — keep it strictly behind its private Tailscale sidecar with zero host ports published.
- **Isolate public containers on their own Docker network**: Place `cloudflared`, `jellyfin`, and `seerr` on a dedicated bridge network (e.g., `media-public`) rather than `network_mode: host` or the shared default `bridge` network, so a public tunnel or media app physically cannot reach private NAS services (`Immich`, `Dockge`, `n8n`, `ZimaOS UI`).
- **Protect public endpoints at the edge**: Enable 2FA on your Cloudflare account, put **Cloudflare Access** in front of web-only apps (like Seerr), add free Cloudflare **WAF Country Geo-Blocking** and **Login Rate-Limiting** rules, mount media libraries read-only (`:ro`) where possible, and keep **UPnP disabled** on your home router.

### 5. Backups, Updates & Host Hardening
- **Backups**: Click **Accounts → Security → Create Encrypted Backup** periodically (and copy `/DATA/AppData/personal-finance/backups/*.db.enc` to an external drive or cloud storage — because each file is AES-256-GCM encrypted, storing `.db.enc` off-NAS is safe as long as your `DATABASE_ENCRYPTION_KEY` stays in your password manager).
- **Controlled Updates**: Keep `AUTO_UPDATE_POLL_MINUTES=0` and `AUTO_RESTART_ON_GIT_PUSH=false` (the hardened defaults). Update deliberately via **Accounts → Updates → Check Now → Update & Restart** or a manual container restart rather than blind background polling. If connecting a private GitHub repo, use a **fine-grained PAT scoped strictly to read-only Contents** on this single repo.
- **NAS Host Hygiene**: Keep ZimaOS/CasaOS UI and SSH off the public internet (LAN/Tailscale only), keep `PermitRootLogin no`, prefer SSH Ed25519 keys over SSH passwords, and never mount `/var/run/docker.sock` into internet-facing containers.

---

## Quick Start

### Local Development (Node.js 20+ / 22+)

```bash
git clone https://github.com/mohawkwarriors/Personal-Finance.git
cd Personal-Finance
npm install
npm run dev
```

Open `http://localhost:3000`. In local development (`NODE_ENV !== 'production'`), authentication is optional unless `APP_MASTER_PASSWORD` is set. Open **Accounts → Bridge** to connect a read-only setup token from [SimpleFIN Bridge](https://beta-bridge.simplefin.org/), or configure [`.env.example`](.env.example).

### Hardened Self-Hosted NAS / ZimaOS Deployment (Tailscale Zero-Port)

1. Copy `.env.example` to `.env` (`chmod 600 .env`) and set `APP_MASTER_PASSWORD`, `DATABASE_ENCRYPTION_KEY`, and `TS_AUTHKEY`:
   ```bash
   cp .env.example .env
   chmod 600 .env
   ```
2. Launch the hardened Tailscale sidecar + non-root app stack (exposes **zero** host ports):
   ```bash
   mkdir -p /DATA/AppData/personal-finance-tailscale/state
   chmod 700 /DATA/AppData/personal-finance-tailscale/state
   docker compose up -d
   ```
3. Open your private HTTPS URL (`https://personal-finance.<your-tailnet>.ts.net`), unlock with `APP_MASTER_PASSWORD`, enroll phone biometrics in **Accounts → Security**, and configure household display names locally in **Accounts → Profiles**.

For full step-by-step ZimaOS / CasaOS instructions and Tailscale ACL examples, see [`ZIMAOS_SETUP.md`](ZIMAOS_SETUP.md).

### Verification & Quality Gates

```bash
npx tsc --noEmit      # TypeScript strict check
npm run check:cards   # Static living design-rule verification
npm run audit:cards   # Full-matrix Playwright layout & geometry audit
npm run build         # Production Vite PWA + isolated dist-server/server.cjs build
```

---

<div align="center">
  <sub>React 19 &middot; TypeScript &middot; Tailwind CSS v4 &middot; Framer Motion &middot; Recharts &middot; Express &middot; Drizzle ORM &middot; SQLite &middot; SimpleWebAuthn &middot; Tailscale &middot; Vite PWA</sub>
</div>
