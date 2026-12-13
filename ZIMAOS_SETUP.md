# Hardened Hosting on ZimaOS / CasaOS NAS

This guide explains how to deploy your **Personal Finance Vault** on **ZimaOS** (or CasaOS) with **zero LAN/WAN ports exposed**, **Tailscale-only HTTPS**, **Biometric Passkeys (Face ID / Touch ID / Android Biometrics)**, and **AES-256-GCM encryption** at rest.

---

## Hardened Security Architecture

* **Zero Host / LAN Ports**: `personal-finance` runs inside the Tailscale sidecar's network namespace (`network_mode: "service:tailscale"`) bound strictly to `127.0.0.1:3000`. Port `3080` is **never exposed** on your home LAN or WAN.
* **Private Tailscale HTTPS**: `tailscale/tailscale` terminates TLS over your private Tailnet (`https://personal-finance.<your-tailnet>.ts.net`), enabling WebAuthn biometrics, Android WebAPK, and iOS standalone PWA without exposing anything to the public internet.
* **Biometric Passkeys + Master Password**: All `/api/*` routes fail closed behind HttpOnly `SameSite=Strict` sessions + CSRF tokens. Unlock once with your master password, then enroll Face ID / Touch ID / Android Biometrics from **Accounts → Security**.
* **AES-256-GCM Encryption at Rest**: SimpleFIN access URLs in SQLite and database backups (`backups/*.db.enc`) are encrypted with `DATABASE_ENCRYPTION_KEY` (scrypt + AES-256-GCM).
* **Non-Root Container & Separate Tailscale State**: The Node server drops privileges via `su-exec node`, `/app/db` & `/app/backups` are locked to `0700` / `0600`, and Tailscale state lives outside the app folder (`/DATA/AppData/personal-finance-tailscale/state`).
* **No Embedded Git PATs / No Blind Auto-Poll**: `GITHUB_TOKEN` is passed strictly via ephemeral `GIT_CONFIG_*` headers (never saved in `.git/config`), and background polling defaults to manual (`AUTO_UPDATE_POLL_MINUTES=0`).

---

## 1. Prerequisites (One-Time Setup)

### A. Generate Strong Secrets
On your laptop or NAS (using a non-root SSH account with SSH keys — avoid `ssh root@...`):

```bash
# Master login password (store in your password manager)
openssl rand -base64 24

# Database & backup AES-256-GCM encryption key (store in your password manager!)
openssl rand -base64 32
```

### B. Configure Tailscale MagicDNS, HTTPS & Tag ACLs
1. In **Tailscale Admin → DNS** (`https://login.tailscale.com/admin/dns`), enable **MagicDNS** and **HTTPS Certificates**.
2. In **Tailscale Admin → Access Controls**, add a tag owner and restrict `tag:personal-finance` so ONLY your personal devices can reach port `443`:
   ```json
   {
     "tagOwners": {
       "tag:personal-finance": ["autogroup:admin"]
     },
     "acls": [
       {
         "action": "accept",
         "src": ["autogroup:owner"],
         "dst": ["tag:personal-finance:443"]
       }
     ]
   }
   ```
3. In **Tailscale Admin → Settings → Keys**, click **Generate auth key**:
   * Check **Reusable** (or create a fresh key if redeploying)
   * Assign tag **`tag:personal-finance`**
   * Copy the `tskey-auth-...` key.
   * After first boot, open **Tailscale Admin → Machines**, locate `personal-finance`, and choose `...` → **Disable key expiry**.

---

## 2. Deploy on ZimaOS (Git-Based Hardened Compose)

### Option A: ZimaOS Web UI (Import Compose)
1. Clone this repository into `/DATA/AppData/personal-finance` (or let the compose container initialize from your private repo using a fine-grained **read-only Contents** GitHub PAT).
2. Create `/DATA/AppData/personal-finance/.env` (`chmod 600 .env`) from `.env.example` and fill in:
   ```bash
   APP_MASTER_PASSWORD=<your-strong-master-password>
   DATABASE_ENCRYPTION_KEY=<your-32-byte-base64-key>
   TS_AUTHKEY=tskey-auth-<your-tagged-key>
   ALLOWED_TAILSCALE_USERS=<your-tailscale-email@example.com>
   REQUIRE_TAILSCALE_USER=true
   GITHUB_REPO_URL=https://github.com/<your-username>/<your-private-repo>.git
   GITHUB_TOKEN=<your-readonly-fine-grained-pat>
   ```
3. Open **ZimaOS Dashboard → App Store → Custom Install → Import**, select `docker-compose.yml` from this repository, verify your environment variables, and click **Install**.

### Option B: CLI / SSH (`docker compose`)
Connect via SSH using a non-root user + Ed25519 SSH key (disable root password SSH on your NAS):

```bash
cd /DATA/AppData/personal-finance
chmod 600 .env
mkdir -p /DATA/AppData/personal-finance-tailscale/state
chmod 700 /DATA/AppData/personal-finance-tailscale/state
docker compose up -d
docker compose logs -f
```

Verify that **zero** ports are bound on the host:
```bash
docker compose ps
# personal-finance-app and personal-finance-https should show NO 0.0.0.0:3080 port mappings
```

---

## 3. First Unlock, Phone Biometrics & Local Profiles

1. Connect your phone/laptop to **Tailscale** and open:
   ```text
   https://personal-finance.<your-tailnet>.ts.net
   ```
2. Unlock the vault using your `APP_MASTER_PASSWORD`.
3. **Enroll Face ID / Touch ID / Android Biometrics**:
   * Open **Accounts → Security**.
   * Enter an optional device label (e.g., `My iPhone`) and tap **Enable Biometrics on This Device**.
   * Approve your phone's Face ID / Touch ID / fingerprint prompt.
   * From then on, the lock screen shows a 1-tap **Unlock with Biometrics** button.
4. **Configure Household Names Locally (SQLite Only)**:
   * Open **Accounts → Profiles**.
   * Set custom display names for `Primary`, `Partner`, and `Joint`, plus optional comma-separated payroll keywords for automatic salary attribution.
   * These names stay strictly in `/DATA/AppData/personal-finance/db/finance.db` and are never stored in source code or Git.
5. **Connect SimpleFIN Bridge**:
   * Open **Accounts → Bridge**, paste your SimpleFIN Setup Token (masked input), and click **Save & Connect**.
   * Your Access URL is immediately encrypted with AES-256-GCM before being saved to SQLite.

---

## 4. Installing on Mobile (Android WebAPK & iOS PWA)

Make sure the **Tailscale** app is active on your phone, then open `https://personal-finance.<your-tailnet>.ts.net`:
* **Android (Chrome):** Tap the **Install** icon in the header (or `⋮` → **Add to Home screen** → **Install**).
* **iOS (Safari):** Tap **Share** → **Add to Home Screen** → **Add**.

---

## 5. Updating Safely

Because blind 5-minute auto-polling is disabled by default (`AUTO_UPDATE_POLL_MINUTES=0`), you stay in full control of when code updates deploy:
* **In-App 1-Tap Update:** Open **Accounts → Updates** → **Check Now** → **Update & Restart**.
* **Or Container Restart:** Restart `personal-finance-app` in ZimaOS (or run `docker compose restart personal-finance`) to pull the latest `main` commit and rebuild cleanly.

---

## 6. Co-Hosting Note (Public Services like Jellyfin on the Same NAS)

If this same ZimaOS NAS also hosts any internet-facing service (such as Jellyfin):
* **Keep containers on separate Docker networks** and never mount `/DATA/AppData/personal-finance` or the Docker socket (`/var/run/docker.sock`) into public-facing containers.
* **Never proxy Personal Finance through your public reverse proxy** (keep it exclusively behind the Tailscale sidecar).
* **Lock down NAS host access**: disable UPnP on your router, keep SSH/ZimaOS UI off the public internet (LAN/Tailscale only), disable password SSH login, and run public media services with read-only media mounts and non-root UIDs.
