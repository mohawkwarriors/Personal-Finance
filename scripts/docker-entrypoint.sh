#!/bin/sh
set -e

cd /app

# 1. Install git and su-exec once if missing
if ! command -v git >/dev/null 2>&1 || ! command -v su-exec >/dev/null 2>&1; then
  apk add --no-cache git su-exec >/dev/null
fi

# 2. Enforce strict ownership & permissions on database and backup volumes
mkdir -p /app/db /app/backups
chmod 700 /app/db /app/backups
chown -R node:node /app/db /app/backups

# 3. Scrub any legacy credentials embedded in .git/config and configure safe git directory
git config --global --add safe.directory /app 2>/dev/null || true
if [ -d .git ]; then
  CURRENT_ORIGIN=$(git remote get-url origin 2>/dev/null || true)
  CLEAN_ORIGIN=$(printf '%s' "$CURRENT_ORIGIN" | sed -E 's#https://[^@]+@#https://#')
  if [ -n "$CLEAN_ORIGIN" ] && [ "$CLEAN_ORIGIN" != "$CURRENT_ORIGIN" ]; then
    echo "Scrubbing legacy embedded credentials from .git/config..."
    git remote set-url origin "$CLEAN_ORIGIN" 2>/dev/null || true
  fi
fi

# 4. Initialize git remote cleanly (URL only, NEVER embedding GITHUB_TOKEN)
if [ ! -d .git ] && [ -n "$GITHUB_REPO_URL" ]; then
  CLEAN_REPO=$(printf '%s' "$GITHUB_REPO_URL" | sed -E 's#https://[^@]+@#https://#')
  echo "Connecting folder to GitHub repository..."
  git init
  git remote add origin "$CLEAN_REPO" 2>/dev/null || git remote set-url origin "$CLEAN_REPO" 2>/dev/null || true
fi

# 5. Pull latest commits using ephemeral HTTP Authorization header (never touches .git/config or ps args)
if [ -d .git ] && [ "$AUTO_UPDATE_FROM_GIT" != "false" ]; then
  BRANCH="${AUTO_UPDATE_BRANCH:-main}"
  [ -z "$BRANCH" ] && BRANCH="main"
  case "$BRANCH" in
    -*|*..*|*"@{"*|*[!a-zA-Z0-9._/-]*)
      echo "ERROR: Invalid AUTO_UPDATE_BRANCH value; refusing to run git update." >&2
      exit 1
      ;;
  esac
  if [ "${#BRANCH}" -gt 128 ]; then
    echo "ERROR: AUTO_UPDATE_BRANCH exceeds 128 characters; refusing to run git update." >&2
    exit 1
  fi
  echo "=========================================="
  echo "Checking for latest updates from GitHub ($BRANCH)..."
  FETCH_OK=false
  if [ -n "$GITHUB_TOKEN" ]; then
    AUTH_B64=$(node -e 'process.stdout.write(Buffer.from("x-access-token:" + (process.env.GITHUB_TOKEN || "")).toString("base64"))')
    if GIT_CONFIG_COUNT=1 \
      GIT_CONFIG_KEY_0="http.https://github.com/.extraheader" \
      GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $AUTH_B64" \
      git fetch --prune origin -- "$BRANCH"; then
      FETCH_OK=true
    fi
    unset AUTH_B64
  fi
  # Fallback to unauthenticated fetch (works cleanly for public repos or if a stale token is present)
  if [ "$FETCH_OK" != "true" ]; then
    if git fetch --prune origin -- "$BRANCH"; then
      FETCH_OK=true
    else
      echo "Note: Git fetch skipped."
    fi
  fi
  if [ "$FETCH_OK" = "true" ]; then
    git reset --hard "origin/$BRANCH" 2>/dev/null || echo "Note: Git reset skipped."
  fi
  echo "Active Git Commit: $(git rev-parse --short HEAD 2>/dev/null || echo 'N/A')"
  echo "=========================================="
fi

# 6. Install dependencies if missing or lockfile changed (strip app secrets from npm lifecycle scripts)
LOCK_HASH=""
[ -f package-lock.json ] && LOCK_HASH=$(sha256sum package-lock.json | awk '{print $1}')
SAVED_LOCK_HASH=""
[ -f node_modules/.pf-lock-hash ] && SAVED_LOCK_HASH=$(cat node_modules/.pf-lock-hash 2>/dev/null || true)

if [ ! -d node_modules ] || [ ! -f node_modules/.bin/esbuild ] || [ "$LOCK_HASH" != "$SAVED_LOCK_HASH" ]; then
  echo "Installing dependencies..."
  (
    unset APP_MASTER_PASSWORD APP_MASTER_PASSWORD_HASH DATABASE_ENCRYPTION_KEY \
          SIMPLEFIN_ACCESS_URL SIMPLEFIN_SETUP_TOKEN WEBHOOK_SECRET GITHUB_TOKEN TS_AUTHKEY
    npm ci --include=dev || npm install --include=dev
  )
  [ -n "$LOCK_HASH" ] && printf '%s' "$LOCK_HASH" > node_modules/.pf-lock-hash
fi

# 7. Clean and build fresh production client (dist/) and server (dist-server/server.cjs)
echo "Compiling production bundle..."
rm -rf dist dist-server
(
  unset APP_MASTER_PASSWORD APP_MASTER_PASSWORD_HASH DATABASE_ENCRYPTION_KEY \
        SIMPLEFIN_ACCESS_URL SIMPLEFIN_SETUP_TOKEN WEBHOOK_SECRET GITHUB_TOKEN TS_AUTHKEY
  npm run build
)

# Ensure unprivileged node user owns workspace before dropping privileges
chown -R node:node /app
mkdir -p /app/db/receipts /app/backups
chmod 700 /app/db /app/db/receipts /app/backups
for f in /app/db/finance.db /app/db/finance.db-wal /app/db/finance.db-shm /app/db/*.json /app/db/receipts/*.bin.enc /app/backups/*.db.enc; do
  [ -f "$f" ] && chmod 600 "$f"
done

# 8. Drop root privileges permanently and launch server bound only to 127.0.0.1:3000
echo "Launching hardened Personal Finance server as non-root user on 127.0.0.1:3000..."
exec su-exec node node dist-server/server.cjs
