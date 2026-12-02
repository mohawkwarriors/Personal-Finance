# Hosting on ZimaOS / CasaOS NAS

This guide explains how to deploy and host your Personal Finance Dashboard on your **ZimaOS** (or CasaOS) NAS with persistent data storage and bank synchronization.

---

## Architecture & Storage Overview

* **Container Port**: `3000` (mapped to `3000` on your NAS)
* **Persistent Database**: `/app/db` (mapped to `/DATA/AppData/personal-finance/db`)
* **Encrypted Backups**: `/app/backups` (mapped to `/DATA/AppData/personal-finance/backups`)
* **Local SQLite DB**: Zero cloud reliance; all transactions and budgets stay inside your local NAS storage.

---

## Method 1: ZimaOS Web UI (Custom App / Import Compose) — *Easiest*

1. Open your **ZimaOS Dashboard** in your web browser (`http://zimaos.local` or your NAS IP).
2. Go to the **App Store**.
3. In the top right corner, click **"Custom Install"** (or click the **Import** icon at the top of the modal).
4. Paste the following Docker Compose configuration:

```yaml
version: '3.8'
services:
  personal-finance:
    image: node:20-alpine
    container_name: personal-finance-app
    restart: unless-stopped
    ports:
      - "3000:3000"
    working_dir: /app
    volumes:
      - /DATA/AppData/personal-finance/app:/app
      - /DATA/AppData/personal-finance/db:/app/db
      - /DATA/AppData/personal-finance/backups:/app/backups
    environment:
      - NODE_ENV=production
      - DATABASE_ENCRYPTION_KEY=choose_a_strong_password_here
    command: sh -c "npm install && npm run build && npm run start"
```

5. Click **Submit / Install**.
6. Once deployed, the app icon appears on your ZimaOS home dashboard. Click it to open `http://<your-nas-ip>:3000`!

---

## Method 2: Build & Run via SSH / Terminal — *Recommended for Best Performance*

If you have SSH access to your ZimaOS:

1. **Connect to your NAS**:
   ```bash
   ssh root@zimaos.local
   # or ssh <user>@<nas-ip>
   ```

2. **Create the application folder**:
   ```bash
   mkdir -p /DATA/AppData/personal-finance
   cd /DATA/AppData/personal-finance
   ```

3. **Copy your project files** into `/DATA/AppData/personal-finance` (via `scp`, `rsync`, or Git clone).

4. **Build and launch the container**:
   ```bash
   docker compose up -d --build
   ```

5. **Verify it is running**:
   ```bash
   docker compose ps
   # View logs if needed:
   docker compose logs -f
   ```

6. Open your browser and navigate to:
   ```text
   http://<your-zimaos-ip>:3000
   ```

---

## Method 3: Pre-building the Image Locally & Pushing

If you want fast deployments without compiling on the NAS:

1. On your development machine:
   ```bash
   docker build -t your-dockerhub-user/personal-finance:latest .
   docker push your-dockerhub-user/personal-finance:latest
   ```

2. In ZimaOS -> App Store -> **Custom Install**:
   * **App Name**: `Personal Finance`
   * **Image**: `your-dockerhub-user/personal-finance:latest`
   * **Port**: Host `3000` -> Container `3000` (TCP)
   * **Volumes**:
     * Host: `/DATA/AppData/personal-finance/db` -> Container: `/app/db`
     * Host: `/DATA/AppData/personal-finance/backups` -> Container: `/app/backups`
   * **Environment**:
     * `NODE_ENV` = `production`
     * `DATABASE_ENCRYPTION_KEY` = `your_secure_passphrase`
   * Click **Install**.

---

## Method 4: Private GitHub Repository Workflow (Recommended for Continuous Updates)

This allows you to push code changes to a **Private GitHub Repo** and update your NAS with a single command without ever leaking your financial data.

### 1. Why it's 100% Secure & Private:
* The `.gitignore` file strictly excludes all databases (`*.db`, `finance.db`), `.env` secrets, and backups (`backups/`).
* GitHub only ever stores the **clean source code** (React UI, Express server, Dockerfile).
* Your real banking data and passwords live **exclusively inside your NAS volume mount** (`/DATA/AppData/personal-finance/db`).

### 2. Initial Setup:
1. Create a **Private Repository** on GitHub (e.g. `https://github.com/your-username/my-finance`).
2. On your computer:
   ```bash
   git init
   git remote add origin git@github.com:your-username/my-finance.git
   git add .
   git commit -m "Initial commit of finance dashboard"
   git push -u origin main
   ```
3. Generate a read-only **Deploy Key** on your NAS so it can pull from your private repo:
   ```bash
   # On your NAS (via SSH):
   ssh-keygen -t ed25519 -C "zimaos-finance-deploy-key" -f ~/.ssh/id_finance
   cat ~/.ssh/id_finance.pub
   ```
4. In GitHub: go to your private repo -> **Settings** -> **Deploy keys** -> **Add deploy key** (paste public key, leave "Allow write access" unchecked).
5. Clone on your NAS:
   ```bash
   cd /DATA/AppData
   GIT_SSH_COMMAND="ssh -i ~/.ssh/id_finance" git clone git@github.com:your-username/my-finance.git personal-finance
   ```

### 3. Pushing Updates & Automated Restarts:
When you push code changes to GitHub, there are now four streamlined ways to update your NAS container:

#### Option A: In-App Update Alert & 1-Click Restart (Built-in Web UI)
* The dashboard constantly checks your GitHub repository for new commits in the background.
* When you push code to GitHub, a bright blue **"Update Available"** alert banner and header badge appear automatically in the UI.
* Click **"Update & Restart"**: The container pulls the latest code from GitHub, compiles `npm run build`, and restarts the Docker container. Once it boots up (~10-15 seconds), the webpage automatically reloads with the new update!
* You can also open the **Configure** modal &rarr; **Container & Git Updates** anytime to view your active Git commit and check for updates.

#### Option B: Instant Auto-Restart via GitHub Webhook (Push & Done)
If your NAS has an accessible IP or domain (or via Cloudflare Tunnel / Tailscale Funnel / port forward):
1. In your GitHub repository, go to **Settings** &rarr; **Webhooks** &rarr; **Add webhook**.
2. Set **Payload URL** to:
   ```text
   http://<your-nas-ip-or-domain>:3080/api/system/webhook
   ```
3. Set **Content type** to `application/json`.
4. Leave Secret empty (or set a secret and add `WEBHOOK_SECRET=your_secret` to `docker-compose.yml`).
5. Choose **"Just the push event"** and click **Add webhook**.
* **Result**: Every time you push a change to `main`, GitHub immediately triggers the webhook. The container automatically pulls the new code, rebuilds, and restarts itself within seconds!

#### Option C: Background Auto-Polling (Zero Config / Hands-Free)
If your NAS is behind a home firewall without port forwarding, you can let the container periodically check GitHub on a timer:
In your `docker-compose.yml`:
```yaml
environment:
  - AUTO_RESTART_ON_GIT_PUSH=true
  - AUTO_UPDATE_POLL_MINUTES=15
```
* Every 15 minutes, the container silently checks GitHub for new commits on `main`.
* If a new commit is detected, it automatically executes `git pull`, rebuilds the production bundle, and restarts the container!

#### Option D: Automatic on Manual Container Restart
Because `AUTO_UPDATE_FROM_GIT=true` is enabled in `docker-compose.yml`, every time you click **Restart** on your ZimaOS / CasaOS UI or run `docker compose restart`, the container automatically:
1. Performs `git pull` to fetch your latest GitHub commits.
2. Re-compiles `npm run build` so updated TypeScript & React components go live immediately.

#### Option E: Fast 1-Line Terminal Update
```bash
cd /DATA/AppData/personal-finance
git pull && docker compose restart
```

*(Note: If you are building a custom Docker image rather than volume mounting git, run `docker compose pull && docker compose up -d --build`)*

---

## Why Restarting Wasn't Updating (And How We Fixed It)
1. **Existing `dist/` was not being rebuilt**: Previously, the compose script checked `if [ ! -f dist/server.cjs ]` — so if an older build already existed on your NAS storage, restarting re-used the old cached JS bundle instead of compiling the new code from GitHub. We updated `docker-compose.yml` to always compile the latest bundle on startup.
2. **Git Auto-Pull**: Added automated `git pull` on container startup if `.git` is detected in the mounted app directory.

---

## SimpleFIN Bridge Configuration on your NAS

Once the app is running on your NAS:
1. Click the **Configure** button (top right header banner).
2. Paste your **SimpleFIN Setup Token** (e.g. `aHR0cHM6Ly9...`).
3. Click **Claim & Connect Bridge**.
4. Click **Synchronize Transactions** to pull your live bank accounts directly into your NAS SQLite database!

---

## Private HTTPS via Tailscale Serve (Android WebAPK & iOS PWA)

Android Chrome requires a valid **HTTPS** origin to mint a standalone **WebAPK** (over plain `http://100.x.y.z:3080`, Chrome disables **Install** and only offers **Create shortcut**). iOS Safari also requires **HTTPS** for full Service Worker offline caching and standalone PWA storage.

Using **Tailscale Serve** (not `funnel`) gives you a free, auto-renewing Let's Encrypt HTTPS URL that stays **100% private to your Tailnet**:

### Option A: Zero-Terminal Setup via ZimaOS Web UI (Easiest)
This repo includes `tailscale-config/serve.json` pre-configured for HTTPS on port `443` (private to your Tailnet, no terminal required):
1. In the **Tailscale Admin Console** (`https://login.tailscale.com/admin/dns`), enable **MagicDNS** and **HTTPS Certificates**.
2. In **Tailscale Admin → Settings → Keys** (`https://login.tailscale.com/admin/settings/keys`), click **Generate auth key** and copy your `tskey-auth-...` key.
3. Restart your **Personal Finance** app in ZimaOS (so it pulls `tailscale-config/serve.json` into `/DATA/AppData/personal-finance/tailscale-config/`).
4. In **ZimaOS Web UI** → **App Store** → **Custom Install** → click **Import** and paste:
   ```yaml
   name: personal-finance-https
   services:
     personal-finance-https:
       image: tailscale/tailscale:latest
       container_name: personal-finance-https
       hostname: personal-finance
       restart: unless-stopped
       extra_hosts:
         - "host.docker.internal:host-gateway"
       environment:
         - TS_AUTHKEY=tskey-auth-PASTE_YOUR_KEY_HERE
         - TS_STATE_DIR=/var/lib/tailscale
         - TS_SERVE_CONFIG=/config/serve.json
         - TS_USERSPACE=true
       volumes:
         - /DATA/AppData/personal-finance/tailscale-state:/var/lib/tailscale
         - /DATA/AppData/personal-finance/tailscale-config:/config:ro
   ```
5. Click **Install**. After ~30 seconds, open **Tailscale Admin → Machines** to see your new `personal-finance` node (click `...` → **Disable key expiry** so it stays connected permanently).
6. Your private HTTPS URL is `https://personal-finance.<your-tailnet>.ts.net` (no port number needed!).

### Option B: Use Existing Tailscale CLI on ZimaOS / NAS
1. In the **Tailscale Admin Console** (`https://login.tailscale.com/admin/dns`), enable **MagicDNS** and **HTTPS Certificates**.
2. On your NAS via SSH, expose port `3080` privately over HTTPS:
   ```bash
   # If Tailscale runs directly on the host:
   tailscale serve --bg --https=8443 http://127.0.0.1:3080

   # If Tailscale runs inside a ZimaOS Docker container (replace <tailscale-container>):
   docker exec <tailscale-container> tailscale serve --bg --https=8443 http://127.0.0.1:3080
   ```
   *(If your Tailscale container does not use `network_mode: host`, replace `127.0.0.1` with your NAS LAN IP. You can also use `--https=443` if nothing else on that Tailscale node uses port 443.)*
3. Check your private HTTPS URL:
   ```bash
   tailscale serve status
   # Example output: https://zimaos.tail12345.ts.net:8443 -> http://127.0.0.1:3080
   ```

### Installing the Web App on Android & iOS
Make sure the **Tailscale** app is connected on your phone, then open your new `https://` URL:
* **Android (Chrome — Native WebAPK):** Remove any old `http://100.x.y.z:3080` shortcut, open the `https://` URL in regular Chrome, and tap the **Install** icon in the dashboard header (or `⋮` → **Add to Home screen** → **Install**). Android installs a full-screen WebAPK in your App Drawer with automatic OTA updates.
* **iOS (Safari — Standalone PWA):** Open the same `https://` URL in **Safari**, tap **Share** (square with up arrow) → **Add to Home Screen** → **Add**. It runs fullscreen without Safari's address bar with full Service Worker support.

